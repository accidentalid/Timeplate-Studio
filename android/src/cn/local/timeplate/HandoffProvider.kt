package cn.local.timeplate

import android.content.ContentProvider
import android.content.ContentValues
import android.content.Context
import android.database.Cursor
import android.database.MatrixCursor
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.provider.OpenableColumns
import java.io.File
import java.io.FileNotFoundException
import java.util.UUID

/**
 * Only a system-granted, exact read URI can reach this non-exported provider.
 * The displayed filename is metadata. It is never used to resolve a disk path.
 * One fixed location serves the staged watch-face package to the accessory
 * framework, which asks for its disk path and reads that path directly.
 */
class HandoffProvider : ContentProvider() {
    companion object {
        const val AUTHORITY = "cn.local.timeplate.handoff"
        const val MIME = "application/octet-stream"
        const val INCOMING = "incoming.bin"
        val INCOMING_URI = Uri.parse("content://$AUTHORITY/$INCOMING")
        private const val LIFE = 60L * 60 * 1000
        private val ticketPattern = Regex("[a-f0-9]{32}")

        private fun folder(context: Context) = File(context.cacheDir, "handoff")

        // Our own media directory: writable by the computer through ADB and
        // readable by the framework without any storage permission on this APK.
        @Suppress("DEPRECATION")
        fun media(context: Context): File = context.externalMediaDirs?.firstOrNull { it != null }
            ?: File("/sdcard/Android/media/${context.packageName}")
        fun incoming(context:Context):File = File(media(context),"sending/$INCOMING")

        fun expire(context: Context) {
            val threshold = System.currentTimeMillis() - LIFE
            folder(context).listFiles()?.filter { it.isFile && it.lastModified() < threshold }
                ?.forEach { it.delete() }
        }

        fun prepare(context: Context, displayName: String, data: ByteArray): Uri {
            expire(context)
            val dir = folder(context)
            check(dir.isDirectory || dir.mkdirs())
            val ticket = UUID.randomUUID().toString().replace("-", "")
            File(dir, ticket).writeBytes(data)
            return Uri.Builder().scheme("content").authority(AUTHORITY)
                .appendPath(ticket).appendPath(displayName).build()
        }
    }

    override fun onCreate() = true

    private fun resolve(uri: Uri): File {
        val segments = uri.pathSegments
        if (uri.authority != AUTHORITY || segments.size != 2 ||
            !ticketPattern.matches(segments[0]) || !segments[1].endsWith(".bin", true) ||
            segments[1].any { it == '/' || it == '\\' || it.isISOControl() }
        ) throw FileNotFoundException()
        val file = File(folder(requireNotNull(context)), segments[0])
        if (!file.isFile || file.lastModified() < System.currentTimeMillis() - LIFE)
            throw FileNotFoundException()
        return file
    }

    private fun staged(uri: Uri) = uri.authority == AUTHORITY && uri.pathSegments == listOf(INCOMING)

    override fun getType(uri: Uri) = MIME

    override fun openFile(uri: Uri, mode: String): ParcelFileDescriptor {
        if (mode != "r") throw FileNotFoundException()
        val file = if (staged(uri)) incoming(requireNotNull(context)) else resolve(uri)
        return ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
    }

    override fun query(
        uri: Uri, projection: Array<out String>?, selection: String?,
        selectionArgs: Array<out String>?, sortOrder: String?
    ): Cursor {
        if (staged(uri)) {
            // The framework requests "_data" and then opens that path itself.
            val file = incoming(requireNotNull(context))
            val columns = projection ?: arrayOf("_data", "_display_name", "_size")
            return MatrixCursor(columns, 1).apply {
                val row = newRow()
                for (column in columns) row.add(when (column) {
                    "_data" -> file.absolutePath
                    "_display_name" -> INCOMING
                    "_size" -> file.length()
                    else -> null
                })
            }
        }
        val file = resolve(uri)
        val supported = listOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE)
        val columns = (projection?.filter { it in supported } ?: supported).toTypedArray()
        return MatrixCursor(columns, 1).apply {
            val row = newRow()
            for (column in columns) {
                if (column == OpenableColumns.DISPLAY_NAME) row.add(uri.lastPathSegment)
                else row.add(file.length())
            }
        }
    }

    override fun insert(uri: Uri, values: ContentValues?): Uri? = throw UnsupportedOperationException()
    override fun update(uri: Uri, values: ContentValues?, where: String?, args: Array<out String>?): Int =
        throw UnsupportedOperationException()
    override fun delete(uri: Uri, where: String?, args: Array<out String>?): Int =
        throw UnsupportedOperationException()
}
