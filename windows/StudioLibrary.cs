using System;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.Core;

// Only the embedded, top-level editor may address these app-owned documents.
// No path or extension passes through from the WebView.
internal sealed class StudioLibrary
{
    readonly string root;
    readonly string legacy;
    readonly string origin;
    readonly CoreWebView2 page;
    readonly System.Threading.SemaphoreSlim gate = new System.Threading.SemaphoreSlim(1,1);
    const int MetaLimit = 180000;
    const int FileLimit = 32 * 1024 * 1024;
    internal StudioLibrary(CoreWebView2 core, string address)
    {
        page=core;
        origin=address;
#if MOCK_BRIDGE
        root=Path.Combine(TimeplateStudio.Root,"mock-projects");
        legacy=Path.Combine(TimeplateStudio.Root,"mock-projects-050");
#else
        string dir=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Timeplate","Studio");
        root=Path.Combine(dir,"Projects-v3");
        legacy=Path.Combine(dir,"Projects");
#endif
        page.WebMessageReceived+=OnMessage;
    }
    static string FontNames()
    {
        // Return display names only. No registry values, paths or font bytes.
        var names=new System.Collections.Generic.SortedSet<string>(StringComparer.CurrentCultureIgnoreCase);
        using(var catalog=new System.Drawing.Text.InstalledFontCollection()) {
            foreach(var family in catalog.Families) {
                using(family) {
                    try {
                        string name=family.Name.Trim();
                        if(name.Length>0&&name.Length<=120&&!name.StartsWith("@")&&!name.Any(Char.IsControl))names.Add(name);
                    } catch(ArgumentException) {}
                }
            }
        }
        return Convert.ToBase64String(Encoding.UTF8.GetBytes(String.Join("\n",names.Take(8192))));
    }
    // Untouched 0.5 projects are visible in the new library. An edit, hide or
    // restore shadows that ID here and leaves the older version byte-for-byte intact.
    System.Collections.Generic.IEnumerable<FileInfo> Documents()
    {
        var seen=new System.Collections.Generic.HashSet<string>(StringComparer.OrdinalIgnoreCase);
        const string filter=@"\A[0-9a-f]{24}\.studio(?:\.[0-9a-f]{32}\.archived)?\z";
        foreach(string folder in new[]{root,legacy}) {
            if(!Directory.Exists(folder))continue;
            foreach(var f in new DirectoryInfo(folder).EnumerateFiles("*.studio*")
                .Where(x=>Regex.IsMatch(x.Name,filter)&&(x.Attributes&FileAttributes.ReparsePoint)==0)
                .OrderByDescending(x=>x.LastWriteTimeUtc)) {
                if(seen.Add(f.Name.Substring(0,24)))yield return f;
            }
        }
    }
    async void OnMessage(object sender,CoreWebView2WebMessageReceivedEventArgs e)
    {
        if(e.Source!=origin)return;
        string message;
        try {message=e.TryGetWebMessageAsString();} catch {return;}
        if(message==null||!message.StartsWith("studio:",StringComparison.Ordinal)||message.Length>46000000)return;
        string[] args=message.Split(new[]{':'},6);
        if(args.Length!=6||!Regex.IsMatch(args[1],@"\A[0-9]{1,10}\z"))return;
        string reply;
        await gate.WaitAsync();
        try {reply="ok:"+await Task.Run(()=>Process(args));}
        catch {reply="error:";}
        finally {gate.Release();}
        try {page.PostWebMessageAsString("studio:"+args[1]+":"+reply);}catch(InvalidOperationException){}
    }
    static string Metadata(string file)
    {
        try {
            using(var stream=new BinaryReader(File.OpenRead(file))) {
                int count=stream.ReadInt32();
                if(count<1||count>MetaLimit)return "";
                byte[] data=stream.ReadBytes(count);
                if(data.Length!=count)return "";
                return Convert.ToBase64String(data);
            }
        } catch(IOException){return "";}
    }
    // Versions are copies of the stored engineering file, never filenames
    // supplied by the page. 0.5/0.6 still see their original project format.
    static long Payload(BinaryReader reader)
    {
        int count=reader.ReadInt32();
        long length=reader.BaseStream.Length-4-count;
        if(count<1||count>MetaLimit||length<30||length>FileLimit)throw new InvalidDataException();
        reader.BaseStream.Position=4+count;
        return length;
    }
    static string Contents(string path)
    {
        using(var reader=new BinaryReader(File.OpenRead(path))) {
            int length=(int)Payload(reader);
            var bytes=reader.ReadBytes(length);
            if(bytes.Length!=length)throw new EndOfStreamException();
            return Convert.ToBase64String(bytes);
        }
    }
    // A metadata-only edit and a checkpoint copy the old payload server-side.
    // Write through a sibling temporary file so a failed write keeps the original.
    static void WriteRecord(string path,string metadata,string from,byte[] bytes,bool create)
    {
        if(metadata.Length>MetaLimit*2)throw new InvalidDataException();
        byte[] meta=Convert.FromBase64String(metadata);
        if(meta.Length<1||meta.Length>MetaLimit)throw new InvalidDataException();
        if(from==null&&(bytes==null||bytes.Length>FileLimit||bytes.Length<30||
            bytes[0]!=80||bytes[1]!=75||bytes[2]!=3||bytes[3]!=4))throw new InvalidDataException();
        string temp=path+"."+Guid.NewGuid().ToString("N")+".tmp";
        try{
            using(var output=new BinaryWriter(new FileStream(temp,FileMode.CreateNew,FileAccess.Write,FileShare.None))){
                output.Write(meta.Length);
                output.Write(meta);
                if(from==null)output.Write(bytes);
                else using(var input=new BinaryReader(File.OpenRead(from))){
                    Payload(input);
                    input.BaseStream.CopyTo(output.BaseStream);
                }
            }
            if(!create&&File.Exists(path))File.Replace(temp,path,null);
            else File.Move(temp,path);
        }finally{if(File.Exists(temp))File.Delete(temp);}
    }
    FileInfo Locate(string id)
    {
        string local=Path.Combine(root,id+".studio");
        if(File.Exists(local)){
            var f=new FileInfo(local);
            if((f.Attributes&FileAttributes.ReparsePoint)!=0)throw new InvalidDataException();
            return f;
        }
        return Documents().FirstOrDefault(x=>x.Name.StartsWith(id+".studio",StringComparison.Ordinal));
    }
    string Revisions(string[] args)
    {
        string[] ids=args[3].Split('.');
        if(ids.Length!=(args[2]=="versions"?1:2)||ids.Any(id=>!Regex.IsMatch(id,@"\A[0-9a-f]{24}\z")))throw new ArgumentException();
        var source=Locate(ids[0]);
        if(source==null||source.Name.EndsWith(".archived",StringComparison.Ordinal))throw new InvalidDataException();
        string parent=Path.Combine(root,"history"),folder=Path.Combine(parent,ids[0]);
        foreach(string dir in new[]{parent,folder}){
            if(!Directory.Exists(dir)){
                if(args[2]=="versions")return "";
                if(args[2]!="snapshot")throw new FileNotFoundException();
                Directory.CreateDirectory(dir);
            }
            if((File.GetAttributes(dir)&FileAttributes.ReparsePoint)!=0)throw new InvalidDataException();
        }
        var files=new DirectoryInfo(folder).EnumerateFiles("*.version")
            .Where(f=>Regex.IsMatch(f.Name,@"\A[0-9a-f]{24}\.version\z")&&(f.Attributes&FileAttributes.ReparsePoint)==0)
            .Take(25).ToArray();
        if(args[2]=="versions")return String.Join(",",files.Select(f=>f.Name.Substring(0,24)+"."+Metadata(f.FullName)));
        string path=Path.Combine(folder,ids[1]+".version");
        if(args[2]=="snapshot"){
            if(files.Length>=24)throw new InvalidDataException();
            WriteRecord(path,args[4],source.FullName,null,true);
        }else{
            if(!files.Any(f=>f.Name==ids[1]+".version"))throw new FileNotFoundException();
            if(args[2]=="past")return Contents(path);
            if(args[2]!="forget")throw new ArgumentException();
            File.Delete(path);
        }
        return "";
    }
    string Process(string[] args)
    {
        if(args[2]=="fonts"&&args[3]==""&&args[4]==""&&args[5]=="")return FontNames();
        Directory.CreateDirectory(root);
        if(args[2]=="versions"||args[2]=="snapshot"||args[2]=="past"||args[2]=="forget")return Revisions(args);
        if(args[2]=="list"||args[2]=="archived") {
            bool archive=args[2]=="archived";
            int offset;
            if(!Int32.TryParse(args[3],out offset)||offset<0)throw new InvalidDataException();
            var files=Documents()
                .Where(x=>x.Name.EndsWith(".archived",StringComparison.Ordinal)==archive)
                .OrderByDescending(x=>x.LastWriteTimeUtc).ThenBy(x=>x.Name).Skip(offset).Take(40);
            return String.Join(",",files.Select(x=>x.Name.Substring(0,24)+"."+Metadata(x.FullName)));
        }
        if(!Regex.IsMatch(args[3],@"\A[0-9a-f]{24}\z"))throw new ArgumentException();
        string path=Path.Combine(root,args[3]+".studio");
        var source=Locate(args[3]);
        if(source==null&&args[2]=="meta")return "";
        if(source==null&&args[2]!="put")throw new FileNotFoundException();
        if(source!=null&&(source.Name.EndsWith(".archived",StringComparison.Ordinal)!=(args[2]=="restore")
            ||source.Length>4+MetaLimit+FileLimit))throw new InvalidDataException();
        if(args[2]=="meta")return Metadata(source.FullName);
        if(args[2]=="read")return Contents(source.FullName);
        if(args[2]=="annotate"){
            WriteRecord(path,args[4],source.FullName,null,false);
            return "";
        }
        if(args[2]=="hide"||args[2]=="restore") {
            string dest=args[2]=="hide"?path+"."+Guid.NewGuid().ToString("N")+".archived":path;
            if(String.Equals(source.DirectoryName,legacy,StringComparison.OrdinalIgnoreCase))File.Copy(source.FullName,dest,false);
            else File.Move(source.FullName,dest);
            return "";
        }
        if(args[2]!="put")throw new ArgumentException();
        WriteRecord(path,args[4],null,Convert.FromBase64String(args[5]),false);
        return "";
    }
}
