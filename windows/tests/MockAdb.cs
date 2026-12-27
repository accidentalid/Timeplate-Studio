using System;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

// Test double only. Never imports or starts adb.
class MockAdb
{
    const string Inbox="/sdcard/Android/media/cn.local.timeplate/inbox";
    const string Name="cn.local.timeplate";
    static int Main(string[] args)
    {
        string line=string.Join(" ",args);
        File.AppendAllText("mock.log",line+"\n");
        string mode=File.ReadAllText("mode.txt").Trim();
        string id=mode=="replug"?"88":"15";
        string serial=mode=="wifi"?"192.168.0.10:5555":mode=="otherphone"?"OTHER123":"ONEPLUS9";
        // The framework's authentication switch, as the launcher leaves it.
        Func<string> switched=()=>File.Exists("switch.txt")?File.ReadAllText("switch.txt").Trim():"null";
        if (line=="devices -l")
        {
            Console.WriteLine("List of devices attached");
            if(mode!="empty") Console.WriteLine(serial+"   "+(mode=="unauthorized"?mode:"device")+" product:OPPO model:PLK110 transport_id:"+id);
            if(mode=="multi") Console.WriteLine("EXTRA device transport_id:55");
            return 0;
        }
        if (line=="-d get-serialno") { Console.WriteLine(serial);return 0; }
        if (args.Length<3 || args[0]!="-t" || args[1]!=id) return 2;
        string cmd=string.Join(" ",args,2,args.Length-2);
        if(mode=="lostread" && switched()=="1" && cmd.StartsWith("shell settings "))return 3;
        if(args[2]=="install"&&args.Length==5&&args[3]=="-r"&&Path.GetFileName(args[4])=="Timeplate-Android.apk")Console.WriteLine("Success");
        else if(cmd=="get-serialno") Console.WriteLine(serial);
        else if(cmd=="shell getprop ro.kernel.qemu") Console.WriteLine(mode=="emulator"?"1":"");
        else if(cmd=="shell getprop ro.product.model") Console.WriteLine("PLK110");
        else if(cmd=="shell pm path "+Name) { if(mode=="missing")return 1; Console.WriteLine("package:/data/local/dummy/base.apk"); }
        else if(cmd=="shell dumpsys package "+Name) Console.WriteLine("  versionCode="+(mode=="old"?"7":"8")+" minSdk=28 targetSdk=36");
        else if(cmd=="shell mkdir -p "+Inbox) return 0;
        else if(args[2]=="push" && args.Length==5 && Regex.IsMatch(args[4],@"^"+Inbox+@"/\.[a-f0-9]{32}\.part$"))
        {
            if(mode=="interrupted")return 3;
            File.Copy(args[3],"packet.bin",true);
        }
        else if(cmd.StartsWith("shell sha256sum "))
        {
            using(var sha=SHA256.Create())Console.WriteLine((mode=="checksum"?"bad":BitConverter.ToString(sha.ComputeHash(File.ReadAllBytes("packet.bin"))).Replace("-","").ToLowerInvariant())+"  "+args[4]);
        }
        else if(Regex.IsMatch(cmd,@"^shell mv -f "+Inbox+@"/\.[a-f0-9]{32}\.part "+Inbox+@"/[a-f0-9]{64}\.bin$"))return 0;
        else if(Regex.IsMatch(cmd,@"^shell rm -f "+Inbox+@"/\.[a-f0-9]{32}\.part$"))return 0;
        else if(Regex.IsMatch(cmd,@"^shell am start -W -n cn\.local\.timeplate/\.MainActivity --es action review --es sha256 [a-f0-9]{64} --es jobId [a-f0-9]{32}$"))
        {
            File.WriteAllText("preview.txt",args[args.Length-4]+"."+args[args.Length-1]);
            Console.WriteLine(mode=="launch"?"Error: Activity not found":"Starting: ...\nStatus: ok\nComplete");
        }
        else if(cmd=="shell am force-stop com.heytap.health") return 0;
        else if(cmd=="shell settings get secure authentication_state") Console.WriteLine(mode=="switchstuck"?"1":switched());
        else if(Regex.IsMatch(cmd,@"^shell settings put secure authentication_state [0-9A-Za-z]{1,8}$"))
            File.WriteAllText("switch.txt",cmd.Substring(cmd.LastIndexOf(' ')+1));
        else if(cmd=="shell settings delete secure authentication_state") { File.WriteAllText("switch.txt","null");Console.WriteLine("Deleted 1 rows"); }
        else if(Regex.IsMatch(cmd,@"^shell content call --uri content://cn\.local\.timeplate\.desktop --method (check|install|status) --arg [a-f0-9]{64}\.[a-f0-9]{32}$"))
        {
            string key=args[args.Length-1];
            bool install=args[args.Length-3]=="install";
            bool check=args[args.Length-3]=="check";
            if(key!=File.ReadAllText("preview.txt"))return 9;
            if(mode=="interrupted")return 3;
            // A hung install request; later status calls answer at once.
            if(mode=="timeout"&&install)System.Threading.Thread.Sleep(18000);
            if(mode=="malformed"){Console.WriteLine("Result: Bundle[{reply=AAAA}]");return 0;}
            var fields=key.Split('.');
            string task=mode=="mismatch"?new string('0',32):fields[1];
            string state=install?"starting":mode=="auth"?"error":check?"checked":mode=="lateauth"?"error":mode=="pending"?"transferring":mode=="cancelled"?"cancelled":"unconfirmed";
            string progress=install||check?"0":mode=="pending"?"55":"95";
            string message=state=="error"?"1004 · AUTHCODE_EXPECTED · 系统需要时盘的应用授权码":"模拟进度";
            string payload=mode=="notready"?"{\"ok\":false,\"error\":\"手机预览尚未就绪，请重新发送。\"}":
                "{\"ok\":true,\"sha256\":\""+fields[0]+"\",\"jobId\":\""+task+"\",\"state\":\""+state+"\",\"progress\":"+progress+",\"message\":\""+message+"\"}";
            Console.WriteLine("Result: Bundle[{reply="+Convert.ToBase64String(Encoding.UTF8.GetBytes(payload))+"}]");
        }
        else return 7;
        return 0;
    }
}
