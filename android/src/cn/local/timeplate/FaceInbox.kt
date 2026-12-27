package cn.local.timeplate

import java.io.File
import java.io.FileOutputStream
import java.io.InputStream
import java.io.RandomAccessFile
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.file.AtomicMoveNotSupportedException
import java.nio.file.Files
import java.nio.file.LinkOption
import java.nio.file.StandardCopyOption
import java.nio.file.attribute.BasicFileAttributes
import java.nio.file.attribute.FileTime
import java.security.MessageDigest
import java.util.Locale

/** Display names never become paths. Only whole, content-addressed BIN files enter the list. */
internal class FaceInbox(private val media: File, private val local: File) {
    companion object {
        const val LIMIT = 32 * 1024 * 1024
        const val PAGE_SIZE = 60
        private val id = Regex("[0-9a-f]{64}")
        fun isId(value: String) = id.matches(value)
        private fun commit(part:File,target:File) {
            val from=part.toPath()
            val to=target.toPath()
            try {
                Files.move(from,to,StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING)
            }catch(_:AtomicMoveNotSupportedException){
                Files.move(from,to,StandardCopyOption.REPLACE_EXISTING)
            }
        }
        fun digest(data: ByteArray): String = MessageDigest.getInstance("SHA-256").digest(data)
            .joinToString("") { "%02x".format(Locale.ROOT, it) }

        // Same enginewf directory, block CRC and entry CRC as web/engine.js.
        private val crcTable = IntArray(256) {
            var v = it shl 8
            repeat(8) { v = (v shl 1) xor (if (v and 0x8000 != 0) 0x1021 else 0) }
            v and 0xffff
        }
        private fun validateCrc(b:ByteArray, start:Int, end:Int, expected:Int) {
            var crc=65535
            for (i in start until end) crc=((crc shl 8) and 65535) xor
                crcTable[(crc ushr 8) xor (b[i].toInt() and 255)]
            require(crc==expected) { "表盘资源校验失败，文件可能已损坏" }
        }
        private fun requireFace(ok:Boolean) { require(ok) { "文件不是完整的 OPPO 表盘包" } }
        fun validate(b:ByteArray) {
            requireFace(b.size in 106..LIMIT)
            val view=ByteBuffer.wrap(b).order(ByteOrder.LITTLE_ENDIAN)
            fun small(p:Int) = view.getShort(p).toInt() and 65535
            var at=0
            var blocks=0
            val names=HashSet<String>()
            while (at<b.size) {
                requireFace(++blocks<=32 && at<=b.size-32 && view.getInt(at)==0x6f70706f)
                val n=view.getInt(at+12)
                val size=view.getInt(at+8)
                val base=at+32
                requireFace(n in 1..(4096-names.size) && size in (74*n)..(b.size-base))
                val end=base+size
                validateCrc(b,base,end,small(at+16))
                var cursor=base+74*n
                for(i in 0 until n) {
                    val p=base+74*i
                    val name=String(b,p,64,Charsets.UTF_8).trimEnd('\u0000')
                    requireFace(name.isNotEmpty() && name.none{ it.isISOControl() || it=='\\' || it==':' } &&
                        name.split('/').none{ it=="" || it=="." || it==".." } && names.add(name))
                    val length=view.getInt(p+68)
                    requireFace(view.getInt(p+64)==cursor-at && length in 0..(end-cursor))
                    validateCrc(b,cursor,cursor+length,small(p+72))
                    cursor+=length
                }
                requireFace(cursor==end)
                at=end
            }
        }
        private fun boundedRead(file:File):ByteArray = RandomAccessFile(file,"r").use {
            require(it.length() in 106L..LIMIT.toLong()) { "请选择 32 MB 以内的有效表盘" }
            val data=ByteArray(it.length().toInt())
            it.readFully(data)
            require(it.read()==-1) { "文件正在变化，请稍后再试" }
            data
        }
        // Metadata only. Actual reads verify the entire file before preview and installation.
        private fun title(file:File):String? = runCatching {
            RandomAccessFile(file,"r").use { f ->
                fun le(p:Long):Int { f.seek(p);return Integer.reverseBytes(f.readInt()) }
                val count=le(12)
                require(count in 1..4096)
                val key=ByteArray(64)
                for(i in 0 until count) {
                    val p=32L+74L*i
                    f.seek(p);f.readFully(key)
                    if(String(key,Charsets.US_ASCII).trimEnd('\u0000')!="bin/font_cn0.bin") continue
                    val at=le(p+64).toLong()
                    require(at>=0 && le(at)==0x12345678)
                    val length=le(at+24)
                    val off=le(at+28)
                    require(length in 1..128 && off>=40 && off.toLong()+length<=le(p+68) && at+off+length<=f.length())
                    val name=ByteArray(length)
                    f.seek(at+off);f.readFully(name)
                    return@use String(name,Charsets.UTF_8).filterNot {
                        it.isISOControl() || it in "\u202a\u202b\u202c\u202d\u202e\u2066\u2067\u2068\u2069/\\"
                    }.trim().take(38).takeIf { it.isNotEmpty() }
                }
                null
            }
        }.getOrNull()
    }
    data class Entry(val sha256:String,val name:String,val size:Long,val ts:Long,val source:String)
    private val usb=File(media,"inbox")
    private val folders=listOf(usb to "usb",local to "file")
    private fun record(f:File,source:String):Entry? {
        if(!f.name.endsWith(".bin")||!isId(f.nameWithoutExtension)||!f.isFile||
            f.canonicalFile!=File(f.parentFile!!.canonicalFile,f.name)||f.length() !in 106L..LIMIT.toLong())return null
        val hash=f.nameWithoutExtension
        return Entry(hash,(title(f)?:("S2 · "+hash.take(8)))+".bin",f.length(),f.lastModified(),source)
    }
    // One row may represent a USB copy and a document imported into private storage.
    // Snapshot both at display time, including any duplicate older than the visible page.
    // All operations on this inbox run on the activity's single I/O executor.
    private data class Version(val key:Any?,val modified:FileTime,val size:Long)
    private var listed=emptyMap<String,Map<File,Version>>()
    private fun version(file:File):Version? {
        if(!Files.isDirectory(file.parentFile!!.toPath(),LinkOption.NOFOLLOW_LINKS))return null
        val attr=Files.readAttributes(file.toPath(),BasicFileAttributes::class.java,LinkOption.NOFOLLOW_LINKS)
        if(!attr.isRegularFile || attr.size() !in 106L..LIMIT.toLong())return null
        return Version(attr.fileKey(),attr.lastModifiedTime(),attr.size())
    }
    private fun copies(hash:String):Map<File,Version> {
        val result=mutableMapOf<File,Version>()
        for((dir,_) in folders){
            val file=File(dir,"$hash.bin")
            if(file.exists())result[file]=version(file)?:return emptyMap()
        }
        return result
    }
    fun items():List<Entry> {
        val visible=folders.flatMap { (dir,source) ->
            dir.listFiles().orEmpty().asSequence().filter { it.name.endsWith(".bin") && isId(it.nameWithoutExtension) }
                .sortedByDescending { it.lastModified() }.take(PAGE_SIZE).mapNotNull { record(it,source) }.toList()
        }.sortedByDescending { it.ts }.distinctBy { it.sha256 }.take(PAGE_SIZE)
        listed=visible.associate { it.sha256 to runCatching { copies(it.sha256) }.getOrDefault(emptyMap()) }
        return visible
    }
    fun remove(hashes:List<String>):List<String> {
        require(hashes.size in 1..PAGE_SIZE && hashes.distinct().size==hashes.size &&
            hashes.all { isId(it) && it in listed }) { "收件箱已变化，请刷新后重新选择" }
        return hashes.filter { hash ->
            val expected=listed.getValue(hash)
            runCatching {
                expected.isNotEmpty() && copies(hash)==expected &&
                    expected.all { (file,stamp) -> version(file)==stamp && file.delete() }
            }.getOrDefault(false)
        }
    }
    fun retained(entry:Entry):Boolean {
        val dir=if(entry.source=="usb")usb else local
        return runCatching { record(File(dir,entry.sha256+".bin"),entry.source)==entry }.getOrDefault(false)
    }

    fun find(hash:String,usbOnly:Boolean=false):Entry {
        require(isId(hash)) { "表盘标识无效" }
        val candidates=if(usbOnly)folders.take(1) else folders
        return candidates.mapNotNull { (dir,source)->record(File(dir,"$hash.bin"),source) }.maxByOrNull { it.ts }
            ?:throw IllegalArgumentException("找不到这份表盘，请刷新收件箱或重新传入")
    }
    fun read(entry:Entry):ByteArray {
        require(isId(entry.sha256))
        val f=File(if(entry.source=="usb") usb else local,entry.sha256+".bin")
        require(f.canonicalFile==File(f.parentFile!!.canonicalFile,f.name))
        val data=boundedRead(f)
        require(digest(data)==entry.sha256) { "文件与原始 SHA-256 不一致，请重新传入" }
        validate(data)
        return data
    }
    fun importDocument(input:InputStream):Entry {
        check(local.mkdirs()||local.isDirectory)
        val part=File.createTempFile("read-", ".part",local)
        try {
            FileOutputStream(part).use { out ->
                var size=0
                val buf=ByteArray(65536)
                while(true){
                    val n=input.read(buf)
                    if(n<0)break
                    require(n>0 && n<=LIMIT-size) { "文件过大或不可读，最大 32 MB" }
                    out.write(buf,0,n);size+=n
                }
                out.fd.sync()
            }
            val data=boundedRead(part)
            validate(data)
            val hash=digest(data)
            val dst=File(local,"$hash.bin")
            commit(part,dst)
            return checkNotNull(record(dst,"file"))
        } finally { if(part.exists())part.delete() }
    }

    fun stage(entry:Entry,target:File) {
        val data=read(entry)
        val folder=target.parentFile!!
        check(folder.mkdirs()||folder.isDirectory)
        val part=File.createTempFile("face-", ".part",folder)
        try {
            FileOutputStream(part).use { out->out.write(data);out.fd.sync() }
            commit(part,target)
        } finally { if(part.exists())part.delete() }
    }
}
