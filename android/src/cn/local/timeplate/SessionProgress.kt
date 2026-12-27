package cn.local.timeplate

/** One task, one final event. Ignore late callbacks from a released service. */
internal class SessionProgress(private val accept:(String,Int,String)->Unit) {
    private var finished=false
    private var stage=0
    private var percent=0
    private val steps=listOf("starting","connecting","handshake","transferring","installing")
    @Synchronized fun update(key:String,p:Int,text:String){
        if(finished)return
        val terminal=key=="unconfirmed"||key=="cancelled"||key=="error"
        if(terminal)finished=true else {
            val order=steps.indexOf(key)
            if(order<stage)return
            stage=order
        }
        percent=maxOf(percent,p.coerceIn(0,100))
        accept(key,percent,text)
    }
    @Synchronized fun finishIfNeeded(){
        if(!finished)update("error",0,"连接意外结束，请检查手表列表")
    }
}
