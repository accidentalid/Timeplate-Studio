using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;

// Desktop bridge for the offline S2 editor. A fresh, loopback-only endpoint
// lives for the lifetime of the desktop window. No HTTP file server or shell API.
internal static class TimeplateStudio
{
    internal static readonly string Root = AppDomain.CurrentDomain.BaseDirectory;
    internal const int MaxBytes = 32 * 1024 * 1024;
    static readonly UTF8Encoding Utf8 = new UTF8Encoding(false);
    static readonly string Token = RandomToken();
    static readonly SemaphoreSlim Clients = new SemaphoreSlim(12);
    static readonly SemaphoreSlim Operation = new SemaphoreSlim(1);
    // Access to the last reviewed packet and the pinned USB connection is
    // serialized by Operation. A second preview replaces the previous ticket.
    static string DeviceKey, DeviceId;
    static Ticket Latest;
    sealed class Ticket
    {
        internal readonly string Job = RandomToken().Substring(0,32);
        internal string Digest;
        internal bool Consumed;
        internal WatchReply Final;

        // Check and Install open the framework's authentication switch on the
        // phone themselves (see Phone.cs). A final reply releases it.
        internal WatchReply Execute(Phone phone,WatchAction action)
        {
            if(action!=WatchAction.Status && Consumed)
                throw new DeviceProblem("此预览的安装请求已经提交。请查看手机进度，重试前需重新发送预览。");
            // An authorization check never consumes or completes a preview.
            if(action==WatchAction.Check) return phone.Check(Digest,Job);
            if(action==WatchAction.Status && !Consumed)
                throw new DeviceProblem("尚未在电脑上确认安装。");
            if(Final!=null) return Final;
            // Consume first. A lost response must not result in a second install.
            Consumed=true;
            var result=action==WatchAction.Install?phone.Install(Digest,Job):phone.Watch(action,Digest,Job);
            if(result.IsFinal()) Final=result;
            return result;
        }
    }
    static byte[] Page;
    static string Host;
    internal static string Hex(byte[] data) { return BitConverter.ToString(data).Replace("-", "").ToLowerInvariant(); }
    internal static string RandomToken()
    {
        byte[] data = new byte[24];
        using (var rng = RandomNumberGenerator.Create()) rng.GetBytes(data);
        return Hex(data);
    }
    internal static bool UsbBusy { get { return Operation.CurrentCount==0; } }
    [STAThread]
    static int Main(string[] args)
    {
        bool headless=args.Length==1 && args[0]=="--no-open";
        try
        {
#if DESKTOP_APP
            if (!headless) DesktopApp.Initialize();
#else
            Console.OutputEncoding=Utf8;
            Console.CancelKeyPress+=delegate(object sender,ConsoleCancelEventArgs e) {
                e.Cancel=true; FrameworkSwitch.EmergencyRestore(); Environment.Exit(0); };
#endif
            FrameworkSwitch.Load();
            AppDomain.CurrentDomain.ProcessExit+=delegate { FrameworkSwitch.EmergencyRestore(); };
            if(args.Length==1 && args[0]=="--install-app"){
#if DESKTOP_APP
                return DesktopApp.UpdatePhone();
#else
                try { return Phone.Setup(); }
                catch(Exception e){Console.Error.WriteLine("更新未完成。"+e.Message);return 1;}
#endif
            }
#if DESKTOP_APP
            string html;
            using(var file=typeof(TimeplateStudio).Assembly.GetManifestResourceStream("Timeplate.index.html"))
            using(var reader=new StreamReader(file,Utf8))html=reader.ReadToEnd();
#else
            string html=File.ReadAllText(Path.Combine(Root,"index.html"),Utf8);
#endif
            const string tag="/*TIMEPLATE_TOKEN*/";
            if(!html.Contains(tag))throw new InvalidDataException("请重新构建时盘编辑器。");
            Page=Utf8.GetBytes(html.Replace(tag,"window.TimeplateToken=\""+Token+"\";"));
            var server=new TcpListener(IPAddress.Loopback,0);
            server.ExclusiveAddressUse=true;
            server.Start(12);
            Host="127.0.0.1:"+((IPEndPoint)server.LocalEndpoint).Port;
            string url="http://"+Host+"/";
#if DESKTOP_APP
            if(!headless)
            {
                var thread=new Thread(new ThreadStart(delegate { Serve(server); })) { IsBackground=true };
                thread.Start();
                try { return DesktopApp.ShowEditor(url); }
                finally { server.Stop(); }
            }
#endif
            Console.WriteLine(url);
            Serve(server);
            return 0;
        }
        catch(Exception e)
        {
#if DESKTOP_APP
            if(!headless) { DesktopApp.Error("启动失败",e.Message); return 1; }
#endif
            Console.Error.WriteLine("启动失败。"+e.Message);
            return 1;
        }
    }
    static void Serve(TcpListener server)
    {
        while(true)
        {
            TcpClient client;
            try { client=server.AcceptTcpClient(); }
            catch(ObjectDisposedException) { return; }
            catch(SocketException) { return; }
            if(!Clients.Wait(0)) { client.Close(); continue; }
            ThreadPool.QueueUserWorkItem(delegate {
                try { using(client) Handle(client); }
                catch(Exception) { /* The window closed or the request was cancelled. */ }
                finally { Clients.Release(); }
            });
        }
    }
    sealed class Request
    {
        public string Path;
        public string Method;
        public int Length;
        public readonly Dictionary<string,string> Headers = new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
        public string Header(string key) { string val; return Headers.TryGetValue(key, out val) ? val : ""; }
        public Request(Stream stream)
        {
            byte[] b = new byte[16384];
            int n = 0;
            do
            {
                int v = stream.ReadByte();
                if (n >= b.Length || v < 0 || v > 126 || (v < 32 && v != 10 && v != 13)) throw new InvalidDataException();
                b[n++] = (byte)v;
            } while (n < 4 || b[n-4] != 13 || b[n-3] != 10 || b[n-2] != 13 || b[n-1] != 10);
            string[] lines = Encoding.ASCII.GetString(b,0,n-4).Split(new[]{"\r\n"},StringSplitOptions.None);
            string[] line = lines[0].Split(' ');
            if (line.Length != 3 || line[2] != "HTTP/1.1") throw new InvalidDataException();
            Method = line[0]; Path = line[1];
            for (int i=1;i<lines.Length;i++)
            {
                int k = lines[i].IndexOf(':');
                if (k < 1) throw new InvalidDataException();
                var name = lines[i].Substring(0,k);
                if (!Regex.IsMatch(name, @"^[a-zA-Z0-9_-]+$") || Headers.ContainsKey(name)) throw new InvalidDataException();
                Headers.Add(name,lines[i].Substring(k+1).Trim());
            }
            if (Headers.ContainsKey("Transfer-Encoding") || Headers.ContainsKey("Expect") ||
                (Headers.ContainsKey("Content-Length") && !int.TryParse(Header("Content-Length"), NumberStyles.None,
                CultureInfo.InvariantCulture, out Length))) throw new InvalidDataException();
        }
    }
    static void Write(Stream s, string status, string mime, byte[] data)
    {
        string h = "HTTP/1.1 " + status + "\r\nContent-Type: " + mime + "; charset=utf-8\r\nContent-Length: " + data.Length +
            "\r\nConnection: close\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\n" +
            "X-Content-Type-Options: nosniff\r\nX-Frame-Options: DENY\r\nCross-Origin-Resource-Policy: same-origin\r\n" +
            "Content-Security-Policy: frame-ancestors 'none'; base-uri 'none'; object-src 'none'; connect-src 'self'\r\n\r\n";
        var header = Encoding.ASCII.GetBytes(h);
        s.Write(header,0,header.Length);
        s.Write(data,0,data.Length);
    }
    static void Json(Stream stream, string status, object result)
    {
        Write(stream, status, "application/json", Utf8.GetBytes(new JavaScriptSerializer().Serialize(result)));
    }
    static void Reject(Stream stream, string status, string msg) { Json(stream, status, new {ok=false,error=msg}); }
    static void Handle(TcpClient client)
    {
        if (!((IPEndPoint)client.Client.RemoteEndPoint).Address.Equals(IPAddress.Loopback)) return;
        client.ReceiveTimeout = 10000; client.SendTimeout = 10000;
        using (var s = client.GetStream())
        {
            var input = new BufferedStream(s,16384);
            Request req;
            try { req = new Request(input); }
            catch(InvalidDataException) { Reject(s,"400 Bad Request","请求格式错误。"); return; }
            if (req.Header("Host") != Host) { Reject(s,"403 Forbidden","请求地址无效。"); return; }
            if (req.Method=="GET" && (req.Path=="/" || req.Path=="/index.html") && req.Length==0)
            {
                Write(s,"200 OK","text/html",Page);return;
            }
            WatchAction? operation=null;
            if (req.Path=="/api/check") operation=WatchAction.Check;
            if (req.Path=="/api/install") operation=WatchAction.Install;
            if (req.Path=="/api/status") operation=WatchAction.Status;
            if (req.Method!="POST" || (req.Path!="/api/device" && req.Path!="/api/send" && !operation.HasValue))
            { Reject(s,"404 Not Found","没有这个操作。");return; }
            if (req.Header("Origin")!="http://"+Host || req.Header("X-Timeplate-Token")!=Token)
            { Reject(s,"403 Forbidden","本次会话已失效，请重新打开启动器。");return; }
            bool send = req.Path=="/api/send";
            if (!send && req.Length!=0)
            { Reject(s,"400 Bad Request","此操作不接收文件或参数正文。");return; }
            if (send && (req.Length<106 || req.Length>MaxBytes))
            { Reject(s,"400 Bad Request","请选择完整且不超过 32 MB 的 BIN 表盘。");return; }
            if (!Operation.Wait(0)) { Reject(s,"409 Conflict","正在处理其他 USB 操作，请稍后重试。");return; }
            try
            {
                if (operation.HasValue && (Latest==null || req.Header("X-Timeplate-Job")!=Latest.Job ||
                    req.Header("X-Timeplate-Sha256")!=Latest.Digest || req.Header("X-Timeplate-Device")!=DeviceId))
                    throw new DeviceProblem("预览任务已失效或文件不一致，请在电脑重新发送预览。");
                byte[] payload = null;
                if (send)
                {
                    payload = new byte[req.Length];
                    int p=0;
                    while (p<payload.Length)
                    {
                        int got = input.Read(payload,p,payload.Length-p);
                        if (got==0) throw new EndOfStreamException();
                        p+=got;
                    }
                    if (Encoding.ASCII.GetString(payload,0,4)!="oppo")
                        throw new DeviceProblem("没有识别到 OPPO 表盘文件头，请重新选择文件。");
                }
                Phone usb;
                try { usb=Phone.Probe(); }
                catch
                {
                    Latest=null; DeviceKey=DeviceId=null;
                    throw;
                }
                if (DeviceKey!=usb.Key)
                {
                    Latest=null;
                    DeviceKey=usb.Key; DeviceId=RandomToken();
                }
                // Before new activity, a job left behind by a lost reply or a
                // closed console must be over and the switch restored.
                if (operation!=WatchAction.Install && operation!=WatchAction.Status)FrameworkSwitch.Recover(usb);
                if (req.Path=="/api/device")
                {
                    Json(s,"200 OK",new {ok=true,model=usb.Model,versionCode=usb.VersionCode,deviceId=DeviceId});
                    return;
                }
                if (req.Header("X-Timeplate-Device")!=DeviceId)
                    throw new DeviceProblem("USB 设备已变化，请重新检测后再发送。");
                if (operation.HasValue)
                {
                    var reply=Latest.Execute(usb,operation.Value);
                    if(reply.IsFinal())FrameworkSwitch.Release(usb);
                    if (!reply.ok) throw new DeviceProblem(reply.error);
                    Json(s,"200 OK",new {ok=true,reply.jobId,reply.sha256,reply.state,reply.progress,reply.message});
                    return;
                }
                // Re-check after a browser reload if the last status was lost.
                if (Latest!=null && Latest.Consumed && Latest.Final==null)
                {
                    var last=Latest.Execute(usb,WatchAction.Status);
                    if(last.IsFinal())FrameworkSwitch.Release(usb);
                    if(!last.IsFinal())throw new DeviceProblem("手表安装仍在进行，请等待当前任务结束后再传输。");
                }
                Latest=null;
                var ticket=new Ticket();
                ticket.Digest=usb.CopyAndReview(payload,ticket.Job);
                Latest=ticket;
                Json(s,"200 OK",new {ok=true,model=usb.Model,sha256=ticket.Digest,opened=true,jobId=ticket.Job});
            }
            catch(DeviceProblem e)
            {
                Reject(s,"409 Conflict",e.Message);
            }
            catch(Exception)
            {
                Reject(s,"500 Internal Server Error","USB 操作未完成。请确认启动器文件夹可写，且 USB 连接正常。");
            }
            finally { Operation.Release(); }
        }
    }
}
internal sealed class DeviceProblem : Exception { public DeviceProblem(string reason) : base(reason) {} }
