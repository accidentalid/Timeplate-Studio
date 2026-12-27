using System;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("时盘 Studio")]
[assembly: AssemblyProduct("时盘 Studio")]

internal static class DesktopApp
{
    internal static void Initialize()
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
    }
    internal static void Error(string title,string message)
    {
        MessageBox.Show(message,"时盘 Studio · "+title,MessageBoxButtons.OK,MessageBoxIcon.Error);
    }
    internal static int UpdatePhone()
    {
        try {
            int code=Phone.Setup();
            if(code==0)MessageBox.Show("已更新手机端时盘。可以打开时盘 Studio 了。","时盘 · 更新完成");
            return code;
        } catch(Exception e) { Error("更新未完成",e.Message);return 1; }
    }
    internal static int ShowEditor(string url)
    {
        bool first;
        using(var mutex=new Mutex(true,@"Local\Timeplate.Studio.040"
#if MOCK_BRIDGE
            +".Mock"
#endif
            ,out first))
        {
            if(!first) { MessageBox.Show("已打开时盘 Studio。切换版本前，请先保存并关闭已有窗口。","时盘 Studio");return 0; }
            using(var window=new EditorWindow(url)) {
                Application.Run(window);
                return window.Result;
            }
        }
    }
}

internal sealed class EditorWindow : Form
{
    readonly WebView2 view;
    readonly string url;
    bool ready,closing,allowClose,saving;
    internal int Result;
    internal EditorWindow(string address)
    {
        url=address;
        Text="时盘 Studio "+Application.ProductVersion+" · 表盘设计器 · OPPO Watch S2";
        Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        BackColor=Color.FromArgb(19,20,22);
        StartPosition=FormStartPosition.CenterScreen;
        AutoScaleMode=AutoScaleMode.Dpi;
        MinimumSize=new Size(820,560);
        ClientSize=new Size(1440,900);
#if MOCK_BRIDGE
        Opacity=0;ShowInTaskbar=false;
#else
        WindowState=FormWindowState.Maximized;
#endif
        CoreWebView2Environment.SetLoaderDllFolderPath(Path.Combine(TimeplateStudio.Root,@"sdk\webview2"));
        view=new WebView2 { Dock=DockStyle.Fill, DefaultBackgroundColor=BackColor };
        Controls.Add(view);
        Shown+=Open;
        FormClosing+=ConfirmClose;
    }
    async void Open(object sender,EventArgs args)
    {
        try
        {
#if MOCK_BRIDGE
            string profile=Path.Combine(TimeplateStudio.Root,"test-profile");
#else
            string profile=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "Timeplate","Studio","WebView2");
#endif
            var env=await CoreWebView2Environment.CreateAsync(null,profile);
            if(IsDisposed)return;
            await view.EnsureCoreWebView2Async(env);
            if(IsDisposed)return;
            var core=view.CoreWebView2;
            core.Settings.AreBrowserAcceleratorKeysEnabled=false;
            core.Settings.AreDefaultContextMenusEnabled=false;
            core.Settings.AreDevToolsEnabled=false;
            core.Settings.IsStatusBarEnabled=false;
            core.Settings.IsZoomControlEnabled=false;
            core.Settings.AreHostObjectsAllowed=false;
            core.NewWindowRequested+=(s,e)=>e.Handled=true;
            core.PermissionRequested+=(s,e)=>{
                // WebView can classify a second export as an automatic download
                // after a long render. SaveAs still vets every Blob and prompts
                // the user for an individual path, including overwrite consent.
                bool localExport=e.Uri==url && core.Source==url &&
                    e.PermissionKind==CoreWebView2PermissionKind.MultipleAutomaticDownloads;
                e.SavesInProfile=false;
                e.State=localExport ? CoreWebView2PermissionState.Allow : CoreWebView2PermissionState.Deny;
#if MOCK_BRIDGE
                File.AppendAllText(Path.Combine(TimeplateStudio.Root,"export.log"),e.PermissionKind+" "+e.State+Environment.NewLine);
#endif
            };
            core.NavigationStarting+=(s,e)=>{if(e.Uri!=url || ready)e.Cancel=true;};
            core.DownloadStarting+=SaveAs;
            new StudioLibrary(core,url);
            core.NavigationCompleted+=(s,e)=>{
                if(ready)return;
                if(!e.IsSuccess) { Fail("无法加载本机编辑器。"+e.WebErrorStatus);return; }
                ready=true;
                view.Focus();
#if MOCK_BRIDGE
                RunChecks();
#endif
            };
            await core.AddScriptToExecuteOnDocumentCreatedAsync("window.TimeplateDesktop=true;");
            core.Navigate(url);
        }
        catch(Exception e) { if(!IsDisposed)Fail("请检查 WebView2 运行时及应用目录是否完整。\n"+e.Message); }
    }
    void Fail(string reason)
    {
        Result=1;
#if MOCK_BRIDGE
        File.WriteAllText(Path.Combine(TimeplateStudio.Root,"result.txt"),reason);
#else
        DesktopApp.Error("无法打开编辑器",reason);
#endif
        allowClose=true;
        Close();
    }
    // The editor can only offer its own generated Blob. The native picker
    // chooses the destination and confirms overwrites outside the page.
    void SaveAs(object sender,CoreWebView2DownloadStartingEventArgs e)
    {
        var operation=e.DownloadOperation;
        string name=Path.GetFileName(e.ResultFilePath);
        string ext=Path.GetExtension(name).ToLowerInvariant();
        e.Handled=true;
        if(saving) {e.Cancel=true;return;}
        if(!operation.Uri.StartsWith("blob:"+url,StringComparison.Ordinal) ||
            (ext!=".bin" && ext!=".png" && ext!=".s2face")) {e.Cancel=true;Saved("error");return;}
        saving=true;
        var pending=e.GetDeferral();
        BeginInvoke(new Action(delegate {
            try {
#if MOCK_BRIDGE
                e.ResultFilePath=Path.Combine(TimeplateStudio.Root,"saved"+ext);
#else
                using(var dialog=new SaveFileDialog {FileName=name,DefaultExt=ext.Substring(1),
                    Filter=ext.Substring(1).ToUpperInvariant()+" 文件|*"+ext,RestoreDirectory=true,
                    OverwritePrompt=true,Title="保存到电脑"}) {
                    if(dialog.ShowDialog(this)!=DialogResult.OK){e.Cancel=true;Saved("cancel");return;}
                    e.ResultFilePath=dialog.FileName;
                }
#endif
                operation.StateChanged+=delegate {
                    if(operation.State==CoreWebView2DownloadState.Completed)Saved("ok");
                    else if(operation.State==CoreWebView2DownloadState.Interrupted)Saved("error");
                };
            } catch(Exception) { e.Cancel=true;Saved("error"); }
            finally { pending.Complete(); }
        }));
    }
    void Saved(string status)
    {
        saving=false;
        if(!IsDisposed)view.CoreWebView2.PostWebMessageAsString("saved:"+status);
    }
    async void ConfirmClose(object sender,FormClosingEventArgs e)
    {
        if(allowClose || !ready || e.CloseReason!=CloseReason.UserClosing)return;
        e.Cancel=true;
        if(closing)return;
        closing=true;
        try {
            string state=await view.CoreWebView2.ExecuteScriptAsync("window.TimeplateCloseState?.()");
            if(saving || TimeplateStudio.UsbBusy || state=="\"busy\"") {
                MessageBox.Show(this,"正在保存、打包或传输，请等待当前操作结束。","时盘 Studio");return;
            }
            if((state!="\"clean\"" || FrameworkSwitch.IsHeld) &&
                MessageBox.Show(this,(FrameworkSwitch.IsHeld?"仍有未确认的传输，请检查手机和 USB 连接。\n":"")+
                   (state=="\"dirty\""?"还有未保存的编辑，关闭后将丢失。\n":"")+"确定要关闭时盘 Studio 吗？",
                   "关闭时盘 Studio",MessageBoxButtons.YesNo,MessageBoxIcon.Warning,
                   MessageBoxDefaultButton.Button2)!=DialogResult.Yes)return;
        } catch(Exception) {
            if(MessageBox.Show(this,"无法读取编辑器状态，仍要关闭吗？","时盘 Studio",
                MessageBoxButtons.YesNo,MessageBoxIcon.Warning)!=DialogResult.Yes)return;
        } finally { closing=false; }
        allowClose=true;Close();
    }
#if MOCK_BRIDGE
    async void RunChecks()
    {
        try {
            await DesktopChecks.Run(view.CoreWebView2);
            File.WriteAllText(Path.Combine(TimeplateStudio.Root,"result.txt"),"PASS");
            allowClose=true;Close();
        } catch(Exception e) {Fail(e.ToString());}
    }
#endif
}
