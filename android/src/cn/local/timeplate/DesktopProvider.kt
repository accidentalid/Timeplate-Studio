package cn.local.timeplate

import android.content.ContentProvider
import android.content.ContentValues
import android.content.pm.PackageManager
import android.database.Cursor
import android.net.Uri
import android.os.Binder
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.Process
import android.os.SystemClock
import android.util.Base64
import org.json.JSONObject
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit

/** Calls from the paired desktop via Android's authorized shell only.
 * This is a separate endpoint from the read-only file provider. No arbitrary
 * paths, executable commands, secrets or app preferences cross this interface. */
class DesktopProvider : ContentProvider() {
    companion object {
        internal val jobs=DesktopJobs(SystemClock::elapsedRealtime)
        // Access only on the main thread, between onResume and onPause.
        internal var foreground:MainActivity?=null
        private val main=Handler(Looper.getMainLooper())
        internal fun json(e:DesktopEvent)=JSONObject().put("ok",true)
            .put("sha256",e.key.hash).put("jobId",e.key.jobId).put("state",e.state)
            .put("progress",e.progress).put("message",e.message).put("ts",System.currentTimeMillis())
    }
    override fun onCreate()=true
    private fun reply(value:JSONObject)=Bundle().apply{
        putString("reply",Base64.encodeToString(value.toString().toByteArray(Charsets.UTF_8), Base64.NO_WRAP))
    }
    private fun reject(reason:String)=reply(JSONObject().put("ok",false).put("error",reason))

    // Runs on a Binder thread. The preview may still be decoding when the PC
    // asks for a check, so wait briefly without blocking Android's UI thread.
    private fun checkPreview(key:DesktopKey):Bundle{
        if(!jobs.checked(key,false))return reject("预览任务已失效，请从电脑重新发送。")
        val result=CompletableFuture<DesktopEvent>()
        val deadline=SystemClock.elapsedRealtime()+4000
        main.post(object:Runnable{
            override fun run(){
                if(result.isDone)return
                val screen=foreground
                if(!jobs.valid(key) || SystemClock.elapsedRealtime()>=deadline){
                    result.complete(DesktopEvent(key,"error",0,"请解锁手机，在时盘中打开电脑刚传来的预览。"))
                }else if(screen==null || !screen.preflight(key,result))main.postDelayed(this,100)
            }
        })
        return try{reply(json(result.get(12,TimeUnit.SECONDS)))}
        catch(_:Exception){result.cancel(false);reject("应用授权检查超时，未发送到手表。")}
    }

    override fun call(method:String,arg:String?,extras:Bundle?):Bundle{
        if(Binder.getCallingUid()!=Process.SHELL_UID ||
            context?.checkCallingPermission(android.Manifest.permission.DUMP)!=PackageManager.PERMISSION_GRANTED)
            throw SecurityException("Desktop connection required")
        val key=DesktopKey.parse(arg)?:return reject("任务标识无效，请从电脑重新传入预览。")
        if(method=="check")return checkPreview(key)
        if(method=="status")return jobs.status(key)?.let{reply(json(it))}
            ?:reject("找不到该任务。请先检查手表列表，避免重复安装。")
        if(method!="install")return reject("不支持的操作")
        val first=jobs.start(key)?:return reject("请确认预览有效，且已在电脑通过应用授权检查。")
        val deadline=SystemClock.elapsedRealtime()+4500
        main.post(object:Runnable{
            override fun run(){
                if(jobs.status(key)?.state!="starting")return
                val screen=foreground
                when {
                    SystemClock.elapsedRealtime()>=deadline -> jobs.update(key,"error",0,"手机预览未就绪。请解锁手机，保持时盘在前台，从电脑重新发送预览。")
                    screen==null -> main.postDelayed(this,100)
                    !screen.acceptDesktop(key) -> main.postDelayed(this,100)
                }
            }
        })
        return reply(json(first))
    }

    override fun getType(uri:Uri):String?=null
    override fun query(uri:Uri,projection:Array<out String>?,selection:String?,selectionArgs:Array<out String>?,sortOrder:String?):Cursor?=null
    override fun insert(uri:Uri,values:ContentValues?):Uri?=throw UnsupportedOperationException()
    override fun update(uri:Uri,values:ContentValues?,selection:String?,selectionArgs:Array<out String>?):Int=throw UnsupportedOperationException()
    override fun delete(uri:Uri,selection:String?,selectionArgs:Array<out String>?):Int=throw UnsupportedOperationException()
}
