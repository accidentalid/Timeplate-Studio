using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;

// Fixed USB operations only. The browser never supplies paths, command lines,
// device serials, an APK to install or an intent action.
internal sealed class Phone
{
#if MOCK_BRIDGE
    static readonly string Adb = Path.Combine(TimeplateStudio.Root, "mock-adb.exe");
#else
    static readonly string Adb = PlatformTool();
    static string PlatformTool()
    {
        // Only an explicit absolute path, a standard SDK or the app's own
        // platform-tools folder. Never search the current project or PATH.
        string custom=Environment.GetEnvironmentVariable("TIMEPLATE_ADB");
        if(!String.IsNullOrEmpty(custom))
            return Regex.IsMatch(custom,@"\A[a-zA-Z]:[\\/]")&&
                String.Equals(Path.GetFileName(custom),"adb.exe",StringComparison.OrdinalIgnoreCase)?custom:null;
        foreach(var folder in new[]{Environment.GetEnvironmentVariable("ANDROID_HOME"),
            Environment.GetEnvironmentVariable("ANDROID_SDK_ROOT"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Android","Sdk"),
            TimeplateStudio.Root}) {
            if(String.IsNullOrEmpty(folder)||!Regex.IsMatch(folder,@"\A[a-zA-Z]:[\\/]"))continue;
            string path=Path.Combine(folder,@"platform-tools\adb.exe");
            if(File.Exists(path))return path;
        }
        return null;
    }
#endif
    const string Inbox = "/sdcard/Android/media/cn.local.timeplate/inbox";
    const string App = "cn.local.timeplate";
    const int MinimumVersion = 8;
    public string Model;
    public int VersionCode;
    public string Key;
    string selector;
    internal string Selector { get { return selector; } }
    internal string Serial { get { return Key.Substring(0,Key.IndexOf('|')); } }

    static ProcessStartInfo Start(string args)
    {
        if (!File.Exists(Adb)) throw new DeviceProblem("找不到 ADB。请从 Android 官网下载 Windows 版 SDK Platform-Tools，把解压出的 platform-tools 文件夹放到 TimeplateStudio.exe 旁边，重启时盘。");
        var start = new ProcessStartInfo(Adb,args) {
            UseShellExecute=false, RedirectStandardOutput=true, RedirectStandardError=true,
            RedirectStandardInput=true, CreateNoWindow=true, StandardOutputEncoding=Encoding.UTF8,
            StandardErrorEncoding=Encoding.UTF8, WorkingDirectory=Path.GetDirectoryName(Adb)
        };
        foreach (var key in new[]{"ANDROID_SERIAL","ADB_SERVER_SOCKET","ANDROID_ADB_SERVER_ADDRESS","ANDROID_ADB_SERVER_PORT","ADB_SERVER_HOST","ADB_TRACE","ADB_VENDOR_KEYS"})
            start.EnvironmentVariables.Remove(key);
        return start;
    }
    // Blocking form for the exit path, where no asynchronous reader is serviced.
    internal static string RunSync(string args,int seconds)
    {
        ProcessStartInfo start;
        try { start=Start(args); } catch { return null; }
        try
        {
            using (var p = new Process {StartInfo=start})
            {
                p.Start(); p.StandardInput.Close();
                var output=p.StandardOutput.ReadToEndAsync(); var errors=p.StandardError.ReadToEndAsync();
                if (!p.WaitForExit(seconds*1000)) { try { p.Kill(); } catch {} return null; }
                return output.Result.Trim();
            }
        }
        catch { return null; }
    }
    static string Run(string args, int seconds, string failure)
    {
        using (var p = new Process {StartInfo=Start(args)})
        {
            var output = new StringBuilder();
            var errors = new StringBuilder();
            p.OutputDataReceived += delegate(object sender, DataReceivedEventArgs e) {
                if (e.Data!=null && output.Length<2097152) output.AppendLine(e.Data);
            };
            p.ErrorDataReceived += delegate(object sender, DataReceivedEventArgs e) {
                if (e.Data!=null && errors.Length<16384) errors.AppendLine(e.Data);
            };
            try { p.Start(); }
            catch (Exception) { throw new DeviceProblem("无法启动 USB 工具，请检查本机 Android SDK。"); }
            p.StandardInput.Close();
            p.BeginOutputReadLine(); p.BeginErrorReadLine();
            if (!p.WaitForExit(seconds*1000))
            {
                try { p.Kill(); } catch {}
                throw new DeviceProblem(failure+" USB 响应超时。");
            }
            p.WaitForExit();
            var text = output.ToString().Trim();
            if (p.ExitCode!=0 || Regex.IsMatch(errors.ToString(), @"(?im)^(adb(\.exe)?:\s*(error:)?|error:|exception occurred|securityexception)"))
                throw new DeviceProblem(failure);
            return text;
        }
    }
    string Device(string args, string failure, int seconds=12)
    {
        return Run(selector + args,seconds,failure);
    }
    internal static Phone Probe(bool requireApp = true)
    {
        string lines = Run("devices -l",20,"无法检测 Android 手机，请检查 USB 调试和数据线。");
        var devices = new List<string>();
        foreach (var line in Regex.Split(lines, @"\r?\n"))
        {
            string row=line.Trim();
            if (row.Length==0 || row.StartsWith("*") || row.StartsWith("List of devices attached")) continue;
            devices.Add(row);
        }
        if (devices.Count==0) throw new DeviceProblem("未检测到手机。请连接 USB 数据线，并在手机上启用 USB 调试。");
        if (devices.Count!=1) throw new DeviceProblem("检测到多个设备。请只保留一部 USB 手机，断开无线连接和模拟器。");
        string[] fields=Regex.Split(devices[0],@"\s+");
        if (fields.Length<2) throw new DeviceProblem("无法识别设备信息，请重新连接手机。");
        if (fields[1]=="unauthorized") throw new DeviceProblem("请解锁手机并在手机上确认 USB 调试授权。");
        if (fields[1]!="device") throw new DeviceProblem("手机离线或尚未就绪，请解锁手机并重新连接。");
        string serial=fields[0];
        const string usbOnly="仅支持一部通过 USB 连接的实体手机。请断开无线连接或模拟器。";
        if (!Regex.IsMatch(serial,@"^[a-zA-Z0-9_-]{1,128}$") || serial.StartsWith("emulator-")) throw new DeviceProblem(usbOnly);
        if (Run("-d get-serialno",12,usbOnly)!=serial) throw new DeviceProblem(usbOnly);
        var id=Regex.Match(devices[0],@"\btransport_id:(\d{1,16})\b");
        // The installed platform-tools supports transport IDs. Bind every
        // subsequent command to the same connection, including after a replug.
        if (!id.Success) throw new DeviceProblem("无法锁定本次 USB 连接，请更新 Android 平台工具后重试。");
        var device=new Phone{ Key=serial+"|"+id.Groups[1].Value, selector="-t "+id.Groups[1].Value+" " };
        if (device.Device("get-serialno",usbOnly)!=serial || device.Device("shell getprop ro.kernel.qemu",usbOnly)=="1")
            throw new DeviceProblem(usbOnly);
        device.Model=device.Device("shell getprop ro.product.model","无法读取手机型号。");
        if (device.Model.Length==0 || device.Model.Length>96 || device.Model.IndexOfAny(new[]{'\r','\n'})>=0) device.Model="Android 手机";
        if(!requireApp)return device;
        const string update="请先更新手机端时盘至 0.4.0（构建号 8）或更高版本，再重新检测。";
        if (!device.Device("shell pm path "+App,update).StartsWith("package:")) throw new DeviceProblem(update);
        var m=Regex.Match(device.Device("shell dumpsys package "+App,update),@"(?m)^\s*versionCode=(\d+)\b");
        if (!m.Success || !int.TryParse(m.Groups[1].Value,out device.VersionCode) || device.VersionCode<MinimumVersion)
            throw new DeviceProblem(update);
        return device;
    }
    // Explicit local update for the adjacent, digest-pinned companion APK.
    // No browser route can trigger an app install or supply an APK path.
    internal static int Setup() {
        string path=Path.Combine(TimeplateStudio.Root,"Timeplate-Android.apk");
        string manifest=Path.Combine(TimeplateStudio.Root,"app.sha256");
        if(!File.Exists(path)||!File.Exists(manifest)) throw new DeviceProblem("请完整解压电脑版，再从发布页下载配套的 Timeplate-Android.apk，放到 TimeplateStudio.exe 旁边。也可在手机上直接安装 APK。");
        string expected=File.ReadAllText(manifest).Trim();
        using (var locked=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.Read))
        using (var sha=SHA256.Create()) {
            if (!String.Equals(TimeplateStudio.Hex(sha.ComputeHash(locked)),expected,StringComparison.OrdinalIgnoreCase))
                throw new DeviceProblem("APK 与此版本的校验值不符。已停止。");
            var phone=Probe(false);
#if DESKTOP_APP
            if(System.Windows.Forms.MessageBox.Show("手机 "+phone.Model+" · 时盘 Android 配套版\n"+
                "保留应用数据，仅更新手机端时盘。不会向手表传输。\n确认继续吗？","更新手机端时盘",
                System.Windows.Forms.MessageBoxButtons.YesNo,System.Windows.Forms.MessageBoxIcon.Question,
                System.Windows.Forms.MessageBoxDefaultButton.Button2)!=System.Windows.Forms.DialogResult.Yes)return 2;
#else
            Console.WriteLine("USB 手机 " + phone.Model + " · 时盘 Android 配套版");
            Console.WriteLine("仅安装或覆盖更新时盘应用，保留应用数据。请先保存当前编辑。不会向手表传输。");
            Console.Write("确认更新请输入 Y，其他输入退出 > ");
            if (!String.Equals((Console.ReadLine()??"").Trim(),"Y",StringComparison.OrdinalIgnoreCase))return 2;
#endif
            if(Probe(false).Key!=phone.Key)throw new DeviceProblem("手机连接已变化，请重新启动更新。");
            string response=phone.Device("install -r \""+path+"\"","更新失败，请检查手机上的确认提示和签名。不建议卸载旧版。",150);
            if(!Regex.IsMatch(response,@"(?m)^Success\s*$")||Probe().Key!=phone.Key)
                throw new DeviceProblem("未能确认更新成功，请从手机应用详情核对版本。");
            Console.WriteLine("已核对时盘版本。现在可以打开 TimeplateStudio.exe。");
            return 0;
        }
    }
    internal string CopyAndReview(byte[] data, string jobId)
    {
        string digest;
        using (var hash=SHA256.Create()) digest=TimeplateStudio.Hex(hash.ComputeHash(data));
        string id=Guid.NewGuid().ToString("N");
        string local=Path.Combine(TimeplateStudio.Root,".timeplate-"+id+".tmp");
        string upload=Inbox+"/."+id+".part";
        string final=Inbox+"/"+digest+".bin";
        bool created=false,started=false;
        try
        {
            using (var file=new FileStream(local,FileMode.CreateNew,FileAccess.Write,FileShare.None))
            { created=true;file.Write(data,0,data.Length); }
            Device("shell mkdir -p "+Inbox,"无法创建时盘收件箱。请确认已安装并打开新版「时盘」。");
            started=true;
            Device("push \""+local+"\" "+upload,"文件发送失败，请检查手机存储空间和 USB 连接。",90);
            var response=Device("shell sha256sum "+upload,"无法核对手机上的文件，请重新发送。",25);
            string[] parts=Regex.Split(response,@"\s+");
            if (parts.Length!=2 || parts[0]!=digest || parts[1]!=upload) throw new DeviceProblem("手机端文件 SHA-256 不一致，未提交。请重新发送。");
            Device("shell mv -f "+upload+" "+final,"无法保存到手机收件箱，请重新发送。");
            started=false;
        }
        finally
        {
            if (created) { try { File.Delete(local); } catch {} }
            if (started)
            {
                // Remove only the unique unpublished temporary file from this request.
                try { Device("shell rm -f "+upload,"",5); } catch {}
            }
        }
        const string openFailure="文件已校验并保存到手机，未能自动打开预览。请在手机上打开「时盘」查看收件箱。";
        string launch=Device("shell am start -W -n "+App+"/.MainActivity --es action review --es sha256 "+digest+" --es jobId "+jobId,openFailure,20);
        if (!Regex.IsMatch(launch,@"(?im)^Status:\s*ok\s*$") || Regex.IsMatch(launch,@"(?im)^(Error|Exception|SecurityException)\b"))
            throw new DeviceProblem(openFailure);
        return digest;
    }

    // The provider accepts a fixed method plus server-created hex identifiers.
    // Never forward HTTP fields, file paths or an arbitrary shell command here.
    internal WatchReply Watch(WatchAction action, string digest, string jobId)
    {
        if (!Regex.IsMatch(digest,@"\A[0-9a-f]{64}\z") || !Regex.IsMatch(jobId,@"\A[0-9a-f]{32}\z"))
            throw new DeviceProblem("预览标识失效，请重新发送表盘。");
        bool check=action==WatchAction.Check;
        string failed=check?"无法完成应用授权检查，请查看手机预览页面及 USB 连接。尚未安装。":
            "无法确认手机上的安装进度。请检查 USB 和时盘预览页面，先核对手表列表，避免重复安装。";
        string line=Device("shell content call --uri content://cn.local.timeplate.desktop --method "+
            (check?"check":action==WatchAction.Install?"install":"status")+" --arg "+digest+"."+jobId,failed,15);
        var match=Regex.Match(line,@"\AResult:\s*Bundle\[\{reply=([a-zA-Z0-9+/]{1,16384}={0,2})\}\]\z");
        if (!match.Success) throw new DeviceProblem(failed);
        try
        {
            var raw=Convert.FromBase64String(match.Groups[1].Value);
            var parser=new JavaScriptSerializer {MaxJsonLength=12288,RecursionLimit=4};
            var fields=(Dictionary<string,object>)parser.DeserializeObject(new UTF8Encoding(false,true).GetString(raw));
            if (!(bool)fields["ok"]) {
                string reason=(string)fields["error"];
                if (String.IsNullOrWhiteSpace(reason) || reason.Length>512) throw new DeviceProblem(failed);
                return new WatchReply {error=reason};
            }
            var result=new WatchReply {
                ok=true, jobId=(string)fields["jobId"], sha256=(string)fields["sha256"],
                state=(string)fields["state"], progress=(int)fields["progress"], message=(string)fields["message"]
            };
            if (result.jobId!=jobId || result.sha256!=digest)
                throw new DeviceProblem("手机返回的任务与本次预览不一致。请在手机上查看进度，核对手表列表。");
            if (result.progress<0 || result.progress>100 || result.message==null || result.message.Length>512 ||
                (check ? result.progress!=0 || (result.state!="checked" && result.state!="error") :
                !Regex.IsMatch(result.state,@"\A(starting|connecting|handshake|transferring|installing|error|cancelled|unconfirmed)\z")))
                throw new DeviceProblem(failed);
            return result;
        }
        catch(DeviceProblem) { throw; }
        catch(Exception) { throw new DeviceProblem(failed); }
    }

    // --- Accessory-framework authentication switch --------------------------
    // Same step as the reference site's USB flow. The framework skips its
    // application authentication while this undocumented secure setting is
    // non-zero, so the computer opens it around one operation and always
    // restores the value read before. Every app holding the accessory
    // permission passes while it is open, hence it is never left open. The
    // APK itself never writes settings.
    internal const string Switch = "secure authentication_state";
    const string Health = "com.heytap.health";
    internal string ReadSwitch() {
        string value=Device("shell settings get "+Switch,"无法读取手机的配件认证设置，未做任何修改。",10);
        if(value=="0"||value=="null")return value;
        string shown=Regex.Replace(value,@"[^0-9A-Za-z_-]","");
        if(shown.Length>24)shown=shown.Substring(0,24);
        throw new DeviceProblem("手机的配件认证开关当前未关闭"+(shown.Length>0?"（"+shown+"）":"")+
            "，可能是上次推送被中断，或有另一工具正在推送。为避免相互干扰，本次未做任何修改。若没有其他工具在推送，可执行 "+
            Adb+" shell settings delete "+Switch+" 后重试。");
    }
    internal void OpenSwitch() {
        Device("shell settings put "+Switch+" 1","无法临时打开手机的配件认证开关，未发送到手表。",10);
        if(Device("shell settings get "+Switch,"无法确认手机的配件认证开关状态。",10)!="1")
            throw new DeviceProblem("手机的配件认证开关未能打开，未发送到手表。");
    }
    internal void RestoreSwitch(string original) {
        Device("shell settings "+(original=="null"?"delete "+Switch:"put "+Switch+" "+original),RestoreProblem(original),10);
        if(Device("shell settings get "+Switch,RestoreProblem(original),10)!=original)
            throw new DeviceProblem(RestoreProblem(original));
    }
    static string RestoreProblem(string original) {
        return "未能还原手机的配件认证开关，请立即在命令行执行："+Adb+" shell settings "+
            (original=="null"?"delete "+Switch:"put "+Switch+" "+original);
    }
    // Persist the original value BEFORE the first write. A lost read-back is
    // not proof that the write failed. No watch request has been made yet.
    void BeginWithRecovery(string original,string digest,string jobId) {
        FrameworkSwitch.Hold(this,original,digest,jobId);
        try { OpenSwitch(); }
        catch {
            FrameworkSwitch.Release(this);
            throw;
        }
    }
    // One authorization preflight. The switch is open only for this call and is
    // restored afterwards whether the check passed, failed or lost its reply.
    internal WatchReply Check(string digest,string jobId) {
        string original=ReadSwitch();
        BeginWithRecovery(original,digest,jobId);
        try { return Watch(WatchAction.Check,digest,jobId); }
        finally { FrameworkSwitch.Release(this); }
    }
    // Starts one transfer. Reference order: stop the vendor health app so it
    // holds no watch channel, open the switch, then call the phone. The switch
    // stays open until the started job ends; the caller releases it.
    internal WatchReply Install(string digest,string jobId) {
        string original=ReadSwitch();
        Device("shell am force-stop "+Health,"无法停止手机上的 OPPO 健康，未发送到手表。",10);
        BeginWithRecovery(original,digest,jobId);
        WatchReply reply;
        try { reply=Watch(WatchAction.Install,digest,jobId); }
        // A lost reply may still have started the job: ask the phone, then decide.
        catch { FrameworkSwitch.Settle(this); throw; }
        if(reply.IsFinal())FrameworkSwitch.Release(this);
        return reply;
    }
}

internal enum WatchAction { Check, Install, Status }

internal sealed class WatchReply
{
    public bool ok;
    public string sha256, jobId, state, message, error;
    public int progress;
    internal bool IsFinal() { return !ok || state=="error" || state=="cancelled" || state=="unconfirmed"; }
}

// The authentication switch is held open only while one started job runs on
// the phone. The hold is recorded next to the launcher, so a closed console or
// a lost USB connection is restored at the next start instead of staying open.
internal static class FrameworkSwitch
{
    sealed class Held
    {
        internal string Original, Serial, Selector, Digest, Job;
        internal DateTime Since;
    }
    // The phone ends every job well before this; after it the switch is restored regardless.
    const int Limit = 300;
    static Held held;
    static string Marker { get { return Path.Combine(TimeplateStudio.Root,".authentication-state"); } }
    internal static bool IsHeld { get { return held!=null; } }

    // A marker can only come from an interrupted earlier run of this launcher.
    internal static void Load() {
        held=null;
        try {
            string[] parts=File.ReadAllLines(Marker,Encoding.UTF8);
            DateTime since;
            if(parts.Length==3 && (parts[0]=="null" || parts[0]=="0") &&
                DateTime.TryParse(parts[2],CultureInfo.InvariantCulture,DateTimeStyles.RoundtripKind,out since))
                held=new Held{Original=parts[0],Serial=parts[1],Since=since.ToUniversalTime()};
        } catch {}
    }
    static void Clear() {
        held=null;
        try { File.Delete(Marker); }
        catch { throw new DeviceProblem("已还原手机设置，但无法清除还原记录。请检查应用目录写入权限。"); }
    }
    internal static void Hold(Phone phone,string original,string digest,string job) {
        if(held!=null)throw new DeviceProblem("请先连接上次使用的手机，完成设置还原。");
        var record=new Held{Original=original,Serial=phone.Serial,Selector=phone.Selector,Digest=digest,Job=job,Since=DateTime.UtcNow};
        string temp=Marker+"."+Guid.NewGuid().ToString("N")+".tmp";
        try {
            File.WriteAllLines(temp,new[]{original,phone.Serial,record.Since.ToString("O")},new UTF8Encoding(false));
            File.Move(temp,Marker);
            held=record;
        } catch {
            try { File.Delete(temp); } catch {}
            throw new DeviceProblem("无法保存手机设置还原记录。请检查应用目录权限和上次传输状态。未修改手机设置。");
        }
    }
    // Restores the recorded value on the same phone once it answers again.
    internal static void Release(Phone phone) {
        if(held==null)return;
        if(held.Serial!=phone.Serial)throw new DeviceProblem("请连接上次使用的手机，完成设置还原。");
        phone.RestoreSwitch(held.Original);
        Clear();
    }
    // True when nothing is held any more. A started job is asked once whether it is over.
    internal static bool Settle(Phone phone) {
        if(held==null)return true;
        if(held.Serial!=phone.Serial)throw new DeviceProblem("请连接上次使用的手机，完成设置还原。");
        bool over=held.Job==null || (DateTime.UtcNow-held.Since).TotalSeconds>Limit;
        if(!over)try { over=phone.Watch(WatchAction.Status,held.Digest,held.Job).IsFinal(); }
            catch(DeviceProblem) { over=true; } // unreadable job: restore rather than stay open
        if(over)Release(phone);
        return held==null;
    }
    internal static void Recover(Phone phone) {
        if(!Settle(phone))throw new DeviceProblem("手表安装仍在进行，请等待当前任务结束后再传输。");
    }
    // Best effort while the console closes. Uses only this process's own
    // connection and the blocking runner: asynchronous readers are no longer
    // serviced on exit.
    internal static bool EmergencyRestore() {
        if(held==null||held.Selector==null)return false;
        string selector=held.Selector, original=held.Original;
        string command=original=="null"?"delete "+Phone.Switch:"put "+Phone.Switch+" "+original;
        if(Phone.RunSync(selector+"shell settings "+command,4)==null)return false;
        if(Phone.RunSync(selector+"shell settings get "+Phone.Switch,4)!=original)return false;
        try { Clear(); } catch(DeviceProblem) { return false; }
        return true;
    }
}
