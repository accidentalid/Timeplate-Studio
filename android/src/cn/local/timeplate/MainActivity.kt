@file:Suppress("DEPRECATION")
package cn.local.timeplate

import android.annotation.SuppressLint
import android.app.Activity
import android.app.KeyguardManager
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Process
import android.os.PowerManager
import android.util.Base64
import android.view.WindowInsets
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.File
import java.util.concurrent.CountDownLatch
import java.util.concurrent.CompletableFuture
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

/** Only the packaged mobile renderer is connected to this bridge.
 * Intents enqueue a preview. A separate, shell-only desktop request starts transfer.
 */
class MainActivity: Activity() {
    companion object {
        private const val CHOOSE = 100
        private const val ORIGIN = "https://timeplate.invalid/"
        private const val READ = Intent.FLAG_GRANT_READ_URI_PERMISSION
        private val sending = AtomicBoolean(false)
    }
    private lateinit var browser: WebView
    private val io = Executors.newSingleThreadExecutor()
    private val inbox by lazy { FaceInbox(HandoffProvider.media(this),File(filesDir,"library")) }
    private var loaded=false
    private var visible=false
    private var opening=false
    private var choosing=false
    private var selected:FaceInbox.Entry?=null
    private var desktopKey:DesktopKey?=null
    private var readyHash:String?=null
    private var checking=false
    private var pending:Intent?=null
    @Volatile private var disposed=false
    @Volatile private var running:DialSession?=null
    @Volatile private var runner:Thread?=null
    @Volatile private var stopRequested=false
    private var latestPhase=""

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(state:Bundle?){
        super.onCreate(state)
        val host=FrameLayout(this)
        host.setBackgroundColor(Color.rgb(19,20,22))
        if(Build.VERSION.SDK_INT>=30){
            window.setDecorFitsSystemWindows(false)
            host.setOnApplyWindowInsetsListener { view,metrics->
                val insets=metrics.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout() or WindowInsets.Type.ime())
                view.setPadding(insets.left,insets.top,insets.right,insets.bottom)
                WindowInsets.CONSUMED
            }
        }
        WebView.setWebContentsDebuggingEnabled(false)
        browser=WebView(this)
        browser.setBackgroundColor(Color.rgb(19,20,22))
        host.addView(browser,FrameLayout.LayoutParams(-1,-1))
        setContentView(host)
        host.requestApplyInsets()
        browser.settings.apply{
            javaScriptEnabled=true
            allowFileAccess=false
            allowContentAccess=false
            allowFileAccessFromFileURLs=false
            allowUniversalAccessFromFileURLs=false
            blockNetworkLoads=true
            mixedContentMode=WebSettings.MIXED_CONTENT_NEVER_ALLOW
            javaScriptCanOpenWindowsAutomatically=false
            setSupportMultipleWindows(false)
            setGeolocationEnabled(false)
            domStorageEnabled=false
        }
        browser.webViewClient=object:WebViewClient(){
            override fun shouldOverrideUrlLoading(view:WebView,req:WebResourceRequest)=true
            override fun shouldInterceptRequest(view:WebView,req:WebResourceRequest):WebResourceResponse?{
                if(req.url.scheme=="data"||req.url.scheme=="blob")return null
                return WebResourceResponse("text/plain","UTF-8",403,"Offline",emptyMap(),ByteArrayInputStream(byteArrayOf()))
            }
        }
        pending=if(state==null)intent else null
        bindReview(pending)
        browser.addJavascriptInterface(Bridge(),"Timeplate")
        val html=assets.open("index.html").bufferedReader(Charsets.UTF_8).use{it.readText()}
        browser.loadDataWithBaseURL(ORIGIN,html,"text/html","UTF-8",null)
    }

    override fun onNewIntent(intent:Intent){
        super.onNewIntent(intent)
        setIntent(intent)
        if(intent.action==Intent.ACTION_MAIN)return
        bindReview(intent)
        pending=intent
        drain()
    }

    private fun bindReview(request:Intent?) {
        desktopKey=runCatching {
            if(request?.getStringExtra("action")=="review" && request.action!=Intent.ACTION_SEND){
                DesktopKey.parse(request.getStringExtra("sha256")+"."+request.getStringExtra("jobId"))
            }else null
        }.getOrNull()
        readyHash=null
        DesktopProvider.jobs.preview(desktopKey)
    }
    private fun drain(initial:Boolean=false){
        if(!loaded||disposed||opening||choosing||running!=null)return
        val next=pending
        pending=null
        val req=runCatching{next?.getStringExtra("action")}.getOrNull()
        when{
            next?.action==Intent.ACTION_SEND->{
                val uri=runCatching{next.getParcelableExtra<Uri>(Intent.EXTRA_STREAM)}.getOrNull()
                if(uri==null)errorUI("没有收到可用的表盘文件") else receive(uri)
            }
            req=="review"->{
                val id=runCatching{next?.getStringExtra("sha256")}.getOrNull().orEmpty()
                if(FaceInbox.isId(id))library(hash=id,usbOnly=desktopKey!=null) else errorUI("收件标识无效，请重新发送")
            }
            initial->library(first=true)
        }
    }

    private fun ui(fn:()->Unit){
        runOnUiThread { if(!disposed&&!isFinishing&&!isDestroyed)fn() }
    }
    private fun call(name:String,arg:String=""){
        if(!disposed&&loaded)browser.evaluateJavascript("window.TimeplateUI.$name($arg)",null)
    }
    private fun errorUI(text:String){
        selected=null
        bindReview(null)
        call("error",JSONObject.quote(text))
    }
    private fun json(e:FaceInbox.Entry)=JSONObject().put("sha256",e.sha256).put("name",e.name)
        .put("size",e.size).put("ts",e.ts).put("source",e.source)
    private fun inboxJson(items:List<FaceInbox.Entry>)=JSONArray().apply {
        items.forEach { put(json(it)) }
    }
    private fun previewJson(entry:FaceInbox.Entry):JSONObject {
        val remaining=desktopKey?.takeIf { entry.source=="usb" && it.hash==entry.sha256 }
            ?.let { DesktopProvider.jobs.remainingMs(it) }
        return json(entry).put("desktopActive",remaining!=null).put("desktopExpiresIn",remaining?:0L)
    }

    // Limit the amount crossing the WebView queue. Each chunk has its own Base64 padding.
    private fun emit(bytes:ByteArray){
        var offset=0
        while(offset<bytes.size){
            if(disposed||Thread.currentThread().isInterrupted)throw InterruptedException()
            val len=minOf(144*1024,bytes.size-offset)
            val b64=Base64.encodeToString(bytes,offset,len,Base64.NO_WRAP)
            val ack=CountDownLatch(1)
            ui { browser.evaluateJavascript("window.TimeplateUI.chunk('$b64')"){ack.countDown()} }
            check(ack.await(12,TimeUnit.SECONDS)) { "表盘预览加载超时，请重试" }
            offset+=len
        }
    }

    private fun library(hash:String?=null, first:Boolean=false, picked:Uri?=null,usbOnly:Boolean=false){
        if(disposed||opening||choosing||running!=null)return
        if(!usbOnly && (picked!=null || (hash!=null && hash!=desktopKey?.hash)))bindReview(null)
        opening=true
        if(hash!=null||first||picked!=null)selected=null
        io.execute {
            try{
                val imported=picked?.let {
                    requireNotNull(contentResolver.openInputStream(it)) { "文件无法打开" }.use(inbox::importDocument)
                }
                val list=inbox.items()
                val array=inboxJson(list)
                ui { call("inbox",array.toString()) }
                val entry=imported ?: if(hash!=null)inbox.find(hash,usbOnly) else if(first)list.firstOrNull() else null
                if(entry!=null){
                    val data=inbox.read(entry)
                    ui { call("begin",previewJson(entry).toString()) }
                    emit(data)
                    ui { selected=entry; call("end") }
                }
            }catch(e:Exception){
                val msg=when(e){
                    is IllegalArgumentException -> e.message?:"表盘包无效"
                    is SecurityException -> "无法访问文件，请用系统文件选择器重新选择"
                    else -> "无法读取表盘。请检查文件和可用空间，再重新打开。"
                }
                ui{errorUI(msg)}
            }finally{
                ui{opening=false;drain()}
            }
        }
    }
    private fun removed(message:String,ids:List<String> = emptyList(),clear:Boolean=false,items:JSONArray?=null){
        val reply=JSONObject().put("removed",JSONArray(ids)).put("clearPreview",clear).put("message",message)
        if(items!=null)reply.put("items",items)
        call("removed",reply.toString())
    }
    private fun removeItems(raw:String){
        val key=desktopKey
        if(!visible || opening || choosing || checking || pending!=null || running!=null || sending.get() ||
            key?.let { DesktopProvider.jobs.status(it)?.terminal }==false){
            removed("正在处理表盘，请稍后再清理")
            return
        }
        val ids=try{
            require(raw.length<=FaceInbox.PAGE_SIZE*70)
            val selection=JSONArray(raw)
            require(selection.length() in 1..FaceInbox.PAGE_SIZE)
            List(selection.length()){ selection.getString(it) }
        }catch(_:Exception){
            removed("请选择要清理的表盘")
            return
        }
        val current=selected?.takeIf { it.sha256 in ids }
        opening=true
        io.execute {
            val deleted=runCatching { inbox.remove(ids) }.getOrDefault(emptyList())
            val clear=current!=null && (current.sha256 in deleted || !inbox.retained(current))
            val list=runCatching { inboxJson(inbox.items()) }.getOrNull()
            val message=when{
                list==null -> "无法更新收件箱，请刷新后查看"
                deleted.size!=ids.size -> "部分文件已变化或无法清理，请核对收件箱后重试"
                else -> ""
            }
            ui {
                if(clear){
                    selected=null
                    // A USB preview may have arrived while the old selection was being removed.
                    if(pending==null && key==desktopKey)bindReview(null)
                }
                opening=false
                removed(message,deleted,clear,list)
                drain()
            }
        }
    }
    private fun receive(uri:Uri){
        if(uri.scheme!="content"||uri.authority.isNullOrEmpty()||
            uri.authority?.substringAfterLast('@')==HandoffProvider.AUTHORITY||
            checkUriPermission(uri,Process.myPid(),Process.myUid(),READ)!=PackageManager.PERMISSION_GRANTED){
            errorUI("没有文件读取权限，请点「选择 BIN」从系统文件管理器打开")
            return
        }
        library(picked=uri)
    }
    private fun choose(){
        if(opening||choosing||running!=null||!visible)return
        val picker=Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
            .setType("*/*").addFlags(READ)
        try{
            choosing=true
            startActivityForResult(picker,CHOOSE)
        }catch(_:Exception){choosing=false;errorUI("无法打开系统文件选择器")}
    }
    override fun onActivityResult(code:Int,result:Int,data:Intent?){
        super.onActivityResult(code,result,data)
        if(code!=CHOOSE)return
        choosing=false
        val uri=data?.data
        if(result==RESULT_OK&&uri!=null)receive(uri)
        drain()
    }

    private inner class Bridge{
        @JavascriptInterface fun ready(){ui{if(!loaded){loaded=true;drain(true)}}}
        @JavascriptInterface fun refresh(){ui{library()}}
        @JavascriptInterface fun choose(){ui{this@MainActivity.choose()}}
        @JavascriptInterface fun open(hash:String){ui{if(FaceInbox.isId(hash))library(hash=hash)}}
        @JavascriptInterface fun remove(selection:String){ui{removeItems(selection)}}
        @JavascriptInterface fun previewReady(hash:String){ui{
            if(selected?.source=="usb" && selected?.sha256==hash && desktopKey?.hash==hash)readyHash=hash
        }}
        @JavascriptInterface fun previewInvalid(){ui{readyHash=null}}
        @JavascriptInterface fun cancel(){ui{stop()}}
    }
    private fun previewVisible(key:DesktopKey)=desktopKey==key && loaded && visible &&
        !disposed && !isFinishing && !isDestroyed && !opening && !choosing && !checking &&
        running==null && pending==null && hasWindowFocus() &&
        !getSystemService(KeyguardManager::class.java).isKeyguardLocked &&
        getSystemService(PowerManager::class.java).isInteractive &&
        DesktopJobs.eligible(key,selected,readyHash)

    // No watch session, file staging, URI grants or installation in this path.
    internal fun preflight(key:DesktopKey,result:CompletableFuture<DesktopEvent>):Boolean{
        if(!previewVisible(key))return false
        checking=true
        val app=applicationContext
        call("preflight",DesktopProvider.json(DesktopEvent(key,"checking",0,"正在检查应用授权")).toString())
        io.execute{
            val reason=DialSession(app,progress={}).checkAuthorization()
            ui{
                checking=false
                val valid=!result.isDone && previewVisible(key) && DesktopProvider.jobs.checked(key,reason==null)
                val event=when{
                    !valid->DesktopEvent(key,"error",0,"手机预览已关闭或切换，未发送到手表。")
                    reason!=null->DesktopEvent(key,"error",0,reason)
                    else->DesktopEvent(key,"checked",0,"应用授权检查通过，请在电脑确认安装")
                }
                if(desktopKey==key)call("preflight",DesktopProvider.json(event).toString())
                result.complete(event)
            }
        }
        return true
    }
    // Main thread only. A false result allows a short grace for WebView decoding.
    internal fun acceptDesktop(key:DesktopKey):Boolean{
        if(desktopKey!=key || disposed || isFinishing || isDestroyed || choosing || running!=null){
            DesktopProvider.jobs.update(key,"error",0,"预览已切换或手机正在处理其他任务，请从电脑重新传入。")
            return true
        }
        if(!previewVisible(key))return false
        val entry=selected?:return false
        if(DesktopProvider.jobs.status(key)?.state!="starting")return true
        if(!sending.compareAndSet(false,true)){
            DesktopProvider.jobs.update(key,"error",0,"上次传输仍在释放连接，请稍后从电脑重新发送预览。")
            return true
        }
        desktopKey=null
        readyHash=null
        val app=applicationContext
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        stopRequested=false
        latestPhase="starting"
        val events=SessionProgress { phase,percent,msg ->
            val event=DesktopProvider.jobs.update(key,phase,percent,msg)?:return@SessionProgress
            val payload=DesktopProvider.json(event).toString()
            ui {
                latestPhase=phase
                call("status",payload)
            }
        }
        val link=DialSession(app,{state,p,text->
            if(stopRequested&&state!="unconfirmed"){
                events.update("cancelled",0,"已停止本次等待。若已开始传输，请先在手表列表核对结果。")
            }else events.update(state,p,text)
        },{ _ -> })
        running=link
        events.update("starting",0,"正在复核收件文件")
        io.execute {
            runner=Thread.currentThread()
            try {
                if(stopRequested)throw InterruptedException()
                val target=HandoffProvider.incoming(app)
                inbox.stage(entry,target)
                if(stopRequested)throw InterruptedException()
                link.push(target,HandoffProvider.INCOMING_URI,entry.sha256)
            }catch(e:Exception){
                if(stopRequested)events.update("cancelled",0,"已取消本次发送")
                else events.update("error",0,if(e is IllegalArgumentException)e.message?:"文件校验失败" else "无法准备待发送的文件，请检查手机存储空间")
            }finally{
                events.finishIfNeeded()
                runner=null
                Thread.interrupted()
                sending.set(false)
                ui{
                    running=null
                    window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                    if(pending!=null)Toast.makeText(this,"有新文件到达，请返回收件箱刷新查看",Toast.LENGTH_LONG).show()
                    pending=null
                }
            }
        }
        return true
    }
    private fun stop(){
        val link=running?:return
        if(latestPhase=="installing"||latestPhase=="unconfirmed")return
        stopRequested=true
        link.cancelled=true
        runner?.interrupt()
    }
    override fun onStart(){super.onStart();visible=true}
    override fun onResume(){super.onResume();DesktopProvider.foreground=this}
    override fun onPause(){
        if(DesktopProvider.foreground===this)DesktopProvider.foreground=null
        super.onPause()
    }
    override fun onStop(){
        visible=false
        stop()
        super.onStop()
    }
    override fun onDestroy(){
        disposed=true
        stop()
        io.shutdown()
        browser.removeJavascriptInterface("Timeplate")
        (browser.parent as? FrameLayout)?.removeView(browser)
        browser.destroy()
        super.onDestroy()
    }
}
