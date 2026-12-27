@file:Suppress("DEPRECATION")
package cn.local.timeplate

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.ServiceConnection
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Binder
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.Parcel
import android.os.ResultReceiver
import dalvik.system.PathClassLoader
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.lang.reflect.InvocationTargetException
import java.lang.reflect.Proxy
import java.util.UUID
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

// Own foreground-only consumer identifiers, also declared in accessoryservices.xml.
internal class DialFiles
internal class DialControl

/**
 * Standard exported Android service binding and public client interface methods.
 * Derived in part from AndAgent (Copyright 2026 congduan, Apache-2.0).
 * No third-party identity, private field access or system setting changes.
 */
internal class DialSession(private val app:Context, private val status:(String,Int,String)->Unit={_,_,_->},
    private val progress:(String)->Unit) {
    private companion object {
        const val OAF="com.heytap.accessory"
        const val API="com.heytap.accessory.api."
        const val FW=API+"IFrameworkManager"
        const val FILE="com.heytap.accessory.core.IFileManager"
        const val ACCESS=OAF+".permission.ACCESSORY_FRAMEWORK"
        const val HEALTH="com.heytap.health"
        // Profile name of the watch-face file agent that receives packages on the watch.
        const val HEALTH_FT="com.heytap.health.watch.oaf.LauncherFtAgent"
        const val EDGE=32
        val INT=Int::class.javaPrimitiveType!!
        val LONG=Long::class.javaPrimitiveType!!
        val STR=String::class.java
        val BOOL=Boolean::class.javaPrimitiveType!!
        val BYTES=ByteArray::class.java
        // The package name inside the package and its OPPO_WF unique id.
        val PACKET=Regex("com\\.heytap\\.wearable\\.enginewf\\.[A-Za-z0-9_]+")
        val UNIQUE=Regex("OPPO_WF\u0000{5}xV4\u0012([0-9a-fA-F]{32})")
    }
    private class Peer(val agent:Any,val id:Int,val accessory:Long)
    private var ownerUid=-1
    private lateinit var loader:ClassLoader
    private val connections=mutableListOf<ServiceConnection>()
    @Volatile var cancelled=false
    private var manager:Any?=null
    private var files:Any?=null
    private var client=-1L
    private var svcLink:String?=null
    private var ftLink:String?=null
    private var step="检查系统组件"
    private fun stage(s:String) {
        if(cancelled||Thread.currentThread().isInterrupted) throw InterruptedException()
        step=s
        progress(s)
    }
    private fun type(name:String)=Class.forName(name,false,loader)
    private fun bind(action:String,serviceName:String,api:String):Any {
        val name=ComponentName(OAF,"com.oplus.pantaconnect.datatrans.platform.services."+serviceName)
        val info=app.packageManager.getServiceInfo(name,0)
        check(info.enabled && info.exported && info.applicationInfo.uid==ownerUid)
        if(!info.permission.isNullOrEmpty() && app.checkSelfPermission(info.permission)!=PackageManager.PERMISSION_GRANTED)
            throw SecurityException()
        val latch=CountDownLatch(1)
        var channel:IBinder?=null
        val c=object:ServiceConnection{
            override fun onServiceConnected(n:ComponentName,service:IBinder){
                if(n==name) channel=service
                latch.countDown()
            }
            override fun onNullBinding(n:ComponentName){latch.countDown()}
            override fun onBindingDied(n:ComponentName){latch.countDown()}
            override fun onServiceDisconnected(n:ComponentName){cancelled=true;latch.countDown()}
        }
        val bound=app.bindService(Intent(action).setComponent(name),c,Context.BIND_AUTO_CREATE)
        connections.add(c)
        check(bound && latch.await(7,TimeUnit.SECONDS))
        val binder=checkNotNull(channel)
        check(binder.interfaceDescriptor==api && binder.isBinderAlive)
        return checkNotNull(type(api+"\$Stub").getMethod("asInterface",IBinder::class.java).invoke(null,binder))
    }
    private fun invoke(name:String,sig:Array<Class<*>>,vararg values:Any?):Any? =
        type(FW).getMethod(name,*sig).invoke(manager,*values)
    private fun command(name:String,sig:Array<Class<*>>,vararg values:Any?):Any? =
        type(FILE).getMethod(name,*sig).invoke(files,*values)
    // Receive only callbacks from the installed system framework.
    private fun callback(iface:Class<*>,death:Boolean=false,receive:((Int,Bundle?)->Unit)?=null):Any {
        val endpoint=object:Binder(){
            init { attachInterface(null,iface.name) }
            override fun onTransact(code:Int,data:Parcel,reply:Parcel?,flags:Int):Boolean {
                if(code==IBinder.INTERFACE_TRANSACTION) return super.onTransact(code,data,reply,flags)
                if(getCallingUid()!=ownerUid||code !in 1..2) return false
                data.enforceInterface(iface.name)
                if(death){
                    if(code!=1)return false
                    reply?.writeNoException()
                    reply?.writeString(app.packageName)
                } else{
                    if(receive!=null && !cancelled){
                        runCatching {
                            val b=if(data.readInt()!=0) Bundle.CREATOR.createFromParcel(data) else null
                            b?.classLoader=loader
                            receive(code,b)
                        }
                    }
                    reply?.writeNoException()
                }
                return true
            }
        }
        return Proxy.newProxyInstance(loader,arrayOf(iface)){p,m,a->when(m.name){
            "asBinder"->endpoint
            "hashCode"->System.identityHashCode(p)
            "equals"->p===a?.firstOrNull()
            "toString"->iface.simpleName
            else->null
        }}
    }
    // Application authentication only. Does not request a session, look up
    // the watch or grant a file URI. A transfer always authenticates again.
    private fun authenticate():String? {
        stage("验证时盘身份与基础权限")
        val info=app.packageManager.getApplicationInfo(OAF,0)
        if((info.flags and (ApplicationInfo.FLAG_SYSTEM or ApplicationInfo.FLAG_UPDATED_SYSTEM_APP))==0)
            return "配件框架不是预装系统组件，已停止"
        if(app.checkSelfPermission(ACCESS)!=PackageManager.PERMISSION_GRANTED) return "未授予配件基础权限"
        ownerUid=info.uid
        loader=PathClassLoader(info.sourceDir,app.classLoader)
        stage("连接系统配件服务")
        manager=bind(OAF+".action.FRAMEWORK_MANAGER","FrameworkService",FW)
        // Use the system framework's own client authentication request before
        // asking for a client session. Never override an error or change policy.
        stage("向系统提交时盘应用认证请求")
        status("connecting",6,"正在验证时盘的配件服务授权")
        val auth=invoke("handleAuthentication",arrayOf(INT),0)
        when(auth){
            is Boolean -> if(!auth) return "框架应用认证未通过"
            is Number -> when(auth.toInt()){
                1001,0 -> Unit
                1004 -> return "1004 · AUTHCODE_EXPECTED · 系统需要时盘的应用授权码"
                1002 -> return "1002 · AUTHCODE_INVALID · 时盘的应用授权码无效"
                1003 -> return "1003 · TIME_EXPIRED · 时盘的应用授权码已过期"
                1005 -> return "1005 · VERSION_INCOMPATIBLE · 授权码与系统版本不匹配"
                1006 -> return "1006 · AUTHCODE_RECYCLE · 时盘的应用授权码已收回"
                else -> return "框架应用认证未确认，返回码 "+auth.toInt()
            }
            null -> if(type(FW).getMethod("handleAuthentication",INT).returnType!=Void.TYPE)
                return "框架应用认证未返回结果"
            else -> return "无法识别框架的认证响应，已停止"
        }
        return null
    }
    fun checkAuthorization():String? {
        return try { authenticate() }
        catch(_:Exception){ "无法完成时盘应用认证，请检查系统配件服务" }
        catch(_:LinkageError){ "系统配件框架接口不可用" }
        finally { close() }
    }
    private fun enter():String? {
        authenticate()?.let { return it }
        val death=type(API+"IDeathCallback")
        val indication=type(API+"IServiceConnectionIndicationCallback")
        progress("已请求应用认证，等待系统分配会话")
        stage("用时盘包名申请框架会话")
        val response=invoke("makeFrameworkConnection",arrayOf(INT,STR,death,INT,indication),
            0,app.packageName,callback(death,true),0,callback(indication)) as? Bundle
            ?:return "配件框架未返回有效会话"
        val error=listOf("errorCode","resultCode","errCode").firstNotNullOfOrNull{(response.get(it) as? Number)?.toInt()}
        if(error!=null && error!=0)return "框架会话未通过，返回码 "+error
        client=(response.get("clientId") as? Number)?.toLong() ?: -1
        if(client<0)return "没有有效的时盘客户端编号，返回值 "+client
        return null
    }
    private fun agent(pkg:String,cls:String):Int =
        invoke("getAgentId",arrayOf(LONG,STR,STR),client,pkg,cls)?.toString()?.trim()?.toIntOrNull() ?: -1
    private fun profile(cls:Class<*>):Int {
        require(cls.name.startsWith(app.packageName+"."))
        return agent(app.packageName,cls.name)
    }
    // Peers that answered the search for one of our consumer profiles.
    private fun scan(agent:Int):List<*>? {
        require(agent>0)
        val ready=CountDownLatch(1)
        var found:List<*>?=null
        val cb=type(API+"IPeerAgentCallback")
        val observer=callback(cb){_,b->
            if(b!=null) {
                val list=b.keySet().flatMap { b.get(it) as? List<*> ?: emptyList<Nothing>() }
                if(list.isNotEmpty()) found=list
            }
            ready.countDown()
        }
        val rc=invoke("findPeerAgents",arrayOf(LONG,LONG,STR,cb),client,-1L,agent.toString(),observer)
        if(rc!=0) return null
        return if(ready.await(8,TimeUnit.SECONDS)) found else null
    }
    // Public accessors of the framework's peer record only.
    private fun peer(obj:Any):Peer? {
        val id=obj.javaClass.getMethod("getAgentId").invoke(obj)?.toString()?.trim()?.toIntOrNull() ?: return null
        val accessory=(obj.javaClass.getMethod("getAccessoryId").invoke(obj) as? Number)?.toLong() ?: return null
        return Peer(obj,id,accessory)
    }
    // Opens one service channel: agent is our own profile, peer the watch's matching one.
    private fun link(agent:Int,peer:Peer,wait:Int):String? {
        val ready=CountDownLatch(1)
        var held:String?=null
        val conn=type(API+"IServiceConnectionCallback")
        val channel=type(API+"IServiceChannelCallback")
        val observer=callback(conn){_,b-> held=b?.get("connectionId")?.toString(); ready.countDown() }
        val rc=invoke("requestServiceConnection",arrayOf(LONG,STR,peer.agent.javaClass,conn,channel),
            client,agent.toString(),peer.agent,observer,callback(channel))
        progress("通道请求已提交，本机 "+agent+" 对端 "+peer.id+"，返回码 "+rc)
        // The watch may take a while to accept while it wakes up.
        return if(ready.await(wait.toLong(),TimeUnit.SECONDS)) held else null
    }
    // AskStatus frame (cid 15): announces a package of this size and unique id to the watch.
    private fun askStatus(link:String,unique:String,size:Int) {
        val nonce=UUID.randomUUID().toString().replace("-","").take(8).toByteArray(Charsets.US_ASCII)
        val head=message(bytes(1,nonce),number(2,15),number(4,1))
        val body=message(number(1,size),bytes(3,unique.toByteArray(Charsets.UTF_8)))
        val proto=message(bytes(1,head),bytes(3,bytes(7,body)))
        val frame=ByteArray(EDGE+proto.size+1+EDGE)
        frame[EDGE]=15
        System.arraycopy(proto,0,frame,EDGE+1,proto.size)
        val rc=invoke("send",arrayOf(LONG,STR,LONG,BYTES,BOOL,INT,INT,INT),
            client,link,1L,frame,false,proto.size+1,EDGE,3)
        progress("握手请求已提交，返回码 "+rc)
    }
    private fun varint(v:Int):ByteArray {
        val out=ByteArrayOutputStream()
        var x=v
        while((x and -128)!=0){ out.write((x and 127) or 128); x=x ushr 7 }
        out.write(x and 127)
        return out.toByteArray()
    }
    private fun message(vararg parts:ByteArray):ByteArray {
        val out=ByteArrayOutputStream()
        parts.forEach { out.write(it) }
        return out.toByteArray()
    }
    private fun number(field:Int,value:Int)=message(byteArrayOf(field.toByte()),varint(value))
    private fun bytes(field:Int,value:ByteArray)=message(byteArrayOf(field.toByte()),varint(value.size),value)
    private fun transfer(uri:Uri,size:Long,wire:String,peer:Peer,vararg containers:Int):Boolean {
        val address=uri.toString()
        for(container in containers.filter { it>0 }.distinct()) {
            val order=JSONObject().put("OpCode",4).put("Parameters",JSONObject()
                .put("SourcePath",address).put("DestinationPath","").put("PeerId",peer.id.toString())
                .put("ContainerId",container.toString()).put("AccessoryId",peer.accessory)
                .put("FileSize",size).put("FileName",wire).put("FileURI",address)
                .put("PackageName",app.packageName).put("AgentClassName",HEALTH_FT).put("FileInfo","WF://wf/add"))
            val id=((command("sendCommand",arrayOf(STR),order.toString()) as? Bundle)?.get("ID") as? Number)?.toInt() ?: -1
            if(id<=0) { progress("容器 "+container+" 未返回有效事务编号"); continue }
            val done=CountDownLatch(1)
            val ok=booleanArrayOf(false)
            val receiver=object:ResultReceiver(Handler(Looper.getMainLooper())){
                override fun onReceiveResult(code:Int,data:Bundle?) {
                    if(done.count==0L || cancelled) return
                    if(code==100) {
                        val percent=Regex("\"progress\"\\s*:\\s*(\\d+)").find(data?.getString("CallBackJson").orEmpty())
                            ?.groupValues?.get(1)?.toIntOrNull()
                        if(percent!=null) status("transferring",32+percent.coerceIn(0,100)*60/100,"正在通过蓝牙推送表盘")
                    } else { ok[0]=code==101; done.countDown() }
                }
            }
            command("registerCallbackFacilitator",arrayOf(INT,ResultReceiver::class.java),id,receiver)
            if(!done.await(180,TimeUnit.SECONDS)) { progress("传输等待超时"); return false }
            if(ok[0]) return true
        }
        return false
    }
    private fun close() {
        if(client>=0) {
            listOfNotNull(svcLink,ftLink).forEach { runCatching { invoke("closeServiceConnection",arrayOf(LONG,STR),client,it) } }
            runCatching { invoke("tearFrameworkConnection",arrayOf(LONG),client) }
        }
        connections.forEach { runCatching { app.unbindService(it) } }
        connections.clear()
    }
    private fun failure(text:String) { status("error",0,text) }
    /** Sends the package staged in our media directory to the connected watch. */
    fun push(file:File,uri:Uri, expectedHash:String) {
        try{
            status("starting",2,"正在校验待推送表盘文件...")
            stage("校验待发送的表盘文件")
            require(file.length() in 106L..FaceInbox.LIMIT.toLong())
            val bytes=file.readBytes()
            if(FaceInbox.digest(bytes)!=expectedHash) return failure("待发送文件与预览版本不一致，请重新选择")
            if(bytes.size<64 || String(bytes,0,4,Charsets.US_ASCII)!="oppo") throw IllegalArgumentException()
            val text=String(bytes,Charsets.ISO_8859_1)
            val packet=PACKET.find(text)?.value
            val unique=UNIQUE.find(text)?.groupValues?.get(1)?.lowercase()
            if(packet==null || unique==null) return failure("表盘文件缺少时盘包名或表盘标识，请从时盘重新导出")
            stage("授权系统配件框架读取表盘文件")
            app.grantUriPermission(OAF,uri,Intent.FLAG_GRANT_READ_URI_PERMISSION)
            enter()?.let { return failure(it) }
            stage("连接系统文件传输服务")
            files=bind(OAF+".IAfFtManager","FileService",FILE)
            status("connecting",15,"正在发现已连接的手表...")
            stage("查找手表通道")
            val own=profile(DialFiles::class.java)
            val mine=profile(DialControl::class.java)
            val watch=scan(own)?.singleOrNull()?.let(::peer)
            val panel=scan(mine)?.singleOrNull()?.let(::peer)
            if(watch==null || panel==null) return failure("未发现已连接的手表，请确认手表蓝牙在线并唤醒亮屏")
            if(watch.accessory!=panel.accessory) return failure("控制与文件通道的目标不一致，已停止发送")
            stage("建立手表表盘传输通道")
            status("connecting",22,"正在建立手表表盘传输通道...")
            svcLink=link(mine,panel,25)
            ftLink=link(own,watch,15)
            val path=svcLink ?: return failure("表盘控制通道建立失败（手表可能在深睡，请抬腕亮屏后重试）")
            stage("与手表握手")
            status("handshake",28,"正在与手表握手校验表盘...")
            askStatus(path,unique,bytes.size)
            Thread.sleep(2000)
            stage("通过蓝牙推送表盘")
            status("transferring",32,"正在通过蓝牙推送表盘...")
            if(!transfer(uri,bytes.size.toLong(),packet+".bin",watch,own,agent(HEALTH,HEALTH_FT)))
                return failure("表盘文件传输失败，请唤醒手表并靠近手机后重试")
            // The watch returns no installation receipt: the framework only
            // confirms the whole file arrived. Keep the channel briefly, then
            // report a completed transfer, never a verified installation.
            progress("传输完成，正在收尾")
            status("installing",95,"文件已全部发送到手表，正在完成收尾...")
            Thread.sleep(8000)
            status("unconfirmed",95,"表盘已完整发送到手表。请在手表表盘列表中查看。")
        }catch(e:Exception){
            val cause=if(e is InvocationTargetException)e.cause?:e else e
            val reason=when(cause){
                is SecurityException ->"系统未授权"
                is InterruptedException ->"任务已取消"
                is IllegalArgumentException ->"表盘文件无效"
                is ClassNotFoundException,is NoSuchMethodException ->"系统接口版本不匹配"
                else -> cause.javaClass.simpleName
            }
            failure(step+"失败 · "+reason)
        }catch(_:LinkageError){ failure(step+"失败 · 配件框架接口不可用") }
        finally{ close(); runCatching { app.revokeUriPermission(uri,Intent.FLAG_GRANT_READ_URI_PERMISSION) } }
    }
    fun checkChannels():String {
        try {
            enter()?.let { return it }
            stage("检查时盘声明的控制和文件通道")
            val ctrl=profile(DialControl::class.java)
            val ft=profile(DialFiles::class.java)
            fun state(code:Int)=if(code>0) "已分配" else "未分配("+code+")"
            val summary="时盘会话已建立，控制通道"+state(ctrl)+"，文件通道"+state(ft)
            progress(summary)
            if(ctrl<=0 || ft<=0)return summary
            stage("查找属于时盘的对应手表通道")
            val svcCount=scan(ctrl)?.size
            val ftCount=scan(ft)?.size
            fun number(v:Int?)=v?.toString()?:"无有效响应"
            val pair="可见的表端通道数量 · 控制 "+number(svcCount)+" / 文件 "+number(ftCount)
            return if(svcCount==1 && ftCount==1) pair+"。需要核对目标型号与授权" else pair+"。无法唯一确定目标"
        }catch(e:Exception){
            val cause=if(e is InvocationTargetException)e.cause?:e else e
            val reason=when(cause){
                is SecurityException ->"系统未授权"
                is InterruptedException ->"任务已取消"
                is ClassNotFoundException,is NoSuchMethodException ->"系统接口版本不匹配"
                else -> cause.javaClass.simpleName
            }
            return step+"失败 · "+reason
        }catch(_:LinkageError){return step+"失败 · 配件框架接口不可用"}
        finally{ close() }
    }
}
