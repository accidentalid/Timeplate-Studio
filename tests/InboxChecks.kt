package cn.local.timeplate

import java.io.File
import java.nio.file.Files

// JVM-only tests for the exact inbox and event classes embedded in the APK.
// Input is confined to a fresh temporary directory. No Android runtime involved.
fun main(args:Array<String>) {
    val home=Files.createTempDirectory("test-inbox-").toFile()
    val media=File(home,"media")
    val inbox=File(media,"inbox").apply{mkdirs()}
    val local=File(home,"internal")
    val store=FaceInbox(media,local)
    val dest=File(media,"sending/incoming.bin")
    fun expectReject(f:()->Unit){check(runCatching{f()}.isFailure)}
    check(store.items().isEmpty())
    check(!FaceInbox.isId("../incoming.bin"))
    expectReject{store.find("../incoming.bin")}
    expectReject{store.importDocument("oppo".byteInputStream())}
    check(store.items().isEmpty())
    for (path in args) {
        val bytes=File(path).readBytes()
        val sha=FaceInbox.digest(bytes)
        val tmp=File(inbox,".$sha.part")
        tmp.writeBytes(bytes)
        check(store.items().none{it.sha256==sha})
        val usb=File(inbox,"$sha.bin")
        check(tmp.renameTo(usb))
        val e=store.find(sha)
        check(e.source=="usb" && e.size==bytes.size.toLong())
        check(store.items().any{it.sha256==sha})
        check(store.read(e).contentEquals(bytes))
        store.stage(e,dest)
        check(dest.readBytes().contentEquals(bytes))
        val broken=bytes.copyOf()
        broken[broken.lastIndex]=(broken.last().toInt() xor 1).toByte()
        usb.writeBytes(broken)
        expectReject{store.stage(e,dest)}
        check(dest.readBytes().contentEquals(bytes))
        expectReject{store.importDocument(broken.inputStream())}
        usb.writeBytes(bytes)
        val internal=store.importDocument(bytes.inputStream())
        check(internal.source=="file"&&internal.sha256==sha&&store.items().count{it.sha256==sha}==1)
        check(store.find(sha,true).source=="usb")
        val request=checkNotNull(DesktopKey.parse(sha+"."+"a".repeat(32)))
        check(DesktopJobs.eligible(request,e,sha))
        check(!DesktopJobs.eligible(request,e,null))
        check(!DesktopJobs.eligible(request,internal,sha))
        check(!DesktopJobs.eligible(request,e,"f".repeat(64)))
        check(!DesktopJobs.eligible(request,e.copy(sha256="f".repeat(64)),sha))
        check(store.read(internal).contentEquals(bytes))
        check(store.importDocument(bytes.inputStream()).sha256==sha)
        store.stage(internal,dest)
        check(dest.readBytes().contentEquals(bytes))
        check(local.listFiles()!!.none{it.name.endsWith(".part")})
        println("PASS "+e.name+" / "+e.size+" / "+sha.take(12)+" / USB+local+stage+corruption")
    }
    if(args.isNotEmpty()){
        val listed=store.items()
        val first=listed.first()
        val ids=listed.map { it.sha256 }
        val usb=File(inbox,first.sha256+".bin")
        val internal=File(local,first.sha256+".bin")
        val before=store.find(first.sha256,true)
        val stage=dest.readBytes()
        val part=File(inbox,".receiving.part").apply { writeText("pending") }
        val other=File(inbox,"original.bin").apply { writeText("not an inbox ID") }
        expectReject { store.remove(emptyList()) }
        expectReject { store.remove(listOf(first.sha256,"../sending/incoming")) }
        expectReject { store.remove(listOf(first.sha256,first.sha256)) }
        expectReject { store.remove(listOf(first.sha256,"0".repeat(64))) }
        check(usb.exists() && internal.exists())
        // A freshly replaced USB copy of a displayed hash requires another confirmation.
        check(usb.setLastModified(usb.lastModified()+10000))
        check(store.remove(ids).toSet()==ids.drop(1).toSet())
        check(usb.exists() && internal.exists() && !store.retained(before))
        check(store.items().map { it.sha256 }==listOf(first.sha256))
        val newEntry=store.find(first.sha256,true)
        // A new inbox row cannot be included by a stale "select all" confirmation.
        val later=File(inbox,"1".repeat(64)+".bin").apply { writeBytes(usb.readBytes()) }
        expectReject { store.remove(listOf(first.sha256,later.nameWithoutExtension)) }
        check(store.remove(listOf(first.sha256))==listOf(first.sha256))
        check(!usb.exists() && !internal.exists() && !store.retained(newEntry))
        check(store.items().single().sha256==later.nameWithoutExtension)
        check(part.readText()=="pending" && other.readText()=="not an inbox ID")
        check(stage.contentEquals(dest.readBytes()))
        val again=File(args.first()).inputStream().use(store::importDocument)
        val all=store.items().map { it.sha256 }
        check(again.sha256 in all && all.size==2)
        check(store.remove(all)==all && store.items().isEmpty())
        check(File(args.first()).isFile)
        println("PASS selected removal, duplicates, stale selection, new arrivals, local originals and staging")
    }
    val data=mutableListOf<String>()
    val sink=SessionProgress{k,p,_->data.add("$k-$p")}
    sink.update("starting",0,"")
    sink.update("handshake",28,"")
    sink.update("transferring",45,"")
    sink.update("connecting",22,"")
    sink.update("transferring",39,"")
    sink.update("installing",95,"")
    sink.update("unconfirmed",95,"")
    sink.update("error",0,"late")
    sink.finishIfNeeded()
    check(data==listOf("starting-0","handshake-28","transferring-45","transferring-45","installing-95","unconfirmed-95"))
    for(k in listOf("cancelled","error")){
        val got=mutableListOf<String>()
        val v=SessionProgress{s,_,_->got.add(s)}
        v.update("starting",2,"")
        v.update(k,0,"")
        v.update("transferring",98,"late")
        v.finishIfNeeded()
        check(got==listOf("starting",k))
    }
    println("PASS progress ordering, cancel, refusal and terminal callbacks")
    var now=100L
    val jobs=DesktopJobs { now }
    val hash="f".repeat(64)
    val key=checkNotNull(DesktopKey.parse(hash+"."+"1".repeat(32)))
    val next=checkNotNull(DesktopKey.parse(hash+"."+"2".repeat(32)))
    val changed=checkNotNull(DesktopKey.parse("b".repeat(64)+"."+key.jobId))
    for (bad in listOf(null,"",hash,hash+"."+key.jobId+"\n",hash+"/"+key.jobId,hash+"."+"x".repeat(32))) {
        check(DesktopKey.parse(bad)==null)
    }
    check(jobs.start(key)==null)
    jobs.preview(key)
    check(jobs.remainingMs(key)==600000L && jobs.remainingMs(next)==null)
    check(jobs.status(key)==null && jobs.start(next)==null && jobs.start(changed)==null)
    check(jobs.start(key)==null && jobs.checked(key,false) && jobs.start(key)==null)
    check(!jobs.checked(changed,true) && !jobs.checked(next,true))
    check(jobs.checked(key,true))
    jobs.preview(null)
    check(jobs.start(key)==null && jobs.remainingMs(key)==null)
    jobs.preview(key)
    check(jobs.checked(key,true))
    now+=600000
    check(jobs.valid(key) && jobs.remainingMs(key)==0L)
    now++
    check(jobs.remainingMs(key)==null && jobs.start(key)==null && !jobs.checked(key,true))
    jobs.preview(key)
    check(jobs.checked(key,true))
    val starts=java.util.concurrent.atomic.AtomicInteger()
    val callers=List(12){Thread{ if(jobs.start(key)!=null) starts.incrementAndGet() }}
    callers.forEach{it.start()};callers.forEach{it.join()}
    check(starts.get()==1 && jobs.status(key)?.state=="starting" && jobs.remainingMs(key)==null)
    jobs.preview(next)
    check(jobs.start(next)==null && jobs.status(next)==null)
    val watch=SessionProgress{s,p,m->jobs.update(key,s,p,m)}
    watch.update("connecting",6,"认证")
    watch.update("error",0,"1004 · AUTHCODE_EXPECTED")
    watch.update("transferring",35,"late")
    check(jobs.status(key)?.message?.startsWith("1004")==true)
    check(jobs.update(key,"unconfirmed",95,"late")==null)
    jobs.preview(key)
    check(jobs.start(key)==null)
    jobs.preview(next)
    check(jobs.checked(next,true))
    check(jobs.start(next)?.state=="starting" && jobs.status(key)==null)
    check(jobs.update(key,"transferring",32,"late")==null)
    check(jobs.update(next,"unconfirmed",95,"待核对")?.terminal==true)
    check(jobs.start(next)==null)
    println("PASS desktop job binding, expiry, preview-only, single-use, late results and auth refusal")
}
