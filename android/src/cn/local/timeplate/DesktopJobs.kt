package cn.local.timeplate

/** An inbox item alone never grants an install. Both a fresh computer request
 * and an exact, foreground USB preview are required. No tickets survive restart. */
@ConsistentCopyVisibility
internal data class DesktopKey private constructor(val hash:String, val jobId:String) {
    companion object {
        private val format = Regex("([0-9a-f]{64})[.]([0-9a-f]{32})")
        fun parse(value:String?):DesktopKey? {
            if(value?.length!=97)return null
            val m=format.matchEntire(value)?:return null
            return DesktopKey(m.groupValues[1],m.groupValues[2])
        }
    }
}

internal data class DesktopEvent(val key:DesktopKey,val state:String,val progress:Int,val message:String){
    val terminal get()=state in setOf("error","cancelled","unconfirmed")
}

internal class DesktopJobs(private val clock:()->Long){
    private var offer:DesktopKey?=null
    private var verified:DesktopKey?=null
    private var offeredAt=0L
    private val recent=LinkedHashSet<String>()
    private var current:DesktopEvent?=null

    @Synchronized fun preview(key:DesktopKey?){
        offer=null
        verified=null
        if(key==null || recent.contains(key.jobId) || current?.terminal==false)return
        offer=key
        offeredAt=clock()
    }

    // null means unavailable. The original ten-minute window includes its last millisecond.
    @Synchronized fun remainingMs(key:DesktopKey):Long? {
        if(key!=offer || current?.terminal==false)return null
        val elapsed=clock()-offeredAt
        return if(elapsed in 0L..600000L)600000L-elapsed else null
    }
    fun valid(key:DesktopKey)=remainingMs(key)!=null
    @Synchronized fun checked(key:DesktopKey,passed:Boolean):Boolean{
        if(!valid(key))return false
        verified=if(passed)key else null
        return true
    }
    @Synchronized fun start(key:DesktopKey):DesktopEvent?{
        if(!valid(key) || verified!=key)return null
        offer=null
        verified=null
        recent.add(key.jobId)
        if(recent.size>64)recent.remove(recent.first())
        return DesktopEvent(key,"starting",0,"正在核对手机预览").also { current=it }
    }

    @Synchronized fun status(key:DesktopKey)=current?.takeIf{it.key==key}

    @Synchronized fun update(key:DesktopKey,state:String,progress:Int,message:String):DesktopEvent?{
        val event=status(key)?:return null
        if(event.terminal)return null
        return DesktopEvent(key,state,progress.coerceIn(0,100),message.take(350)).also { current=it }
    }

    companion object {
        fun eligible(key:DesktopKey,entry:FaceInbox.Entry?,ready:String?)=
            entry?.source=="usb" && entry.sha256==key.hash && ready==key.hash
    }
}
