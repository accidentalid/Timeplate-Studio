#if MOCK_BRIDGE
using System;
using System.IO;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.Core;

// Only compiled into a hidden, mock-only WebView2 test window.
internal static class DesktopChecks
{
    static async Task Until(CoreWebView2 page,string expression)
    {
        for(int i=0;i<300;i++) {
            if(await page.ExecuteScriptAsync("!!("+expression+")")=="true")return;
            await Task.Delay(100);
        }
        string status=await page.ExecuteScriptAsync("JSON.stringify({modal:document.querySelector('#st-modal')?.innerText?.slice(-400),status:document.querySelector('#st-status')?.innerText,progress:document.querySelector('#st-progress')?.value,close:TimeplateCloseState(),notice:document.querySelector('#notice')?.innerText})");
        throw new InvalidOperationException("Timeout: "+expression+"; editor "+status);
    }
    internal static async Task Run(CoreWebView2 page)
    {
        await Until(page,"window.TimeplateDesktop && window.TimeplateToken && window.TimeplateCloseState?.()==='clean' && document.querySelectorAll('.tpl').length===8");
        using(var output=File.Create(Path.Combine(TimeplateStudio.Root,"editor.png")))
            await page.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,output);
        await Until(page,"!document.getElementById('studio').hidden && document.querySelector('#st-title').textContent==='远航计时'");
        // Exercise installed font enumeration through the real native WebMessage channel.
        await page.ExecuteScriptAsync("StudioWorkspace.select([StudioWorkspace.s.doc.layers.find(a=>a.type==='text').id]);document.querySelector('#st-props [data-cmd=font-system]').click()");
        await Until(page,"document.querySelectorAll('#st-font-list button').length>2");
        using(var output=File.Create(Path.Combine(TimeplateStudio.Root,"fonts.png")))
            await page.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,output);
        await page.ExecuteScriptAsync("window.checkedFace=document.querySelector('#st-font-list button').title;document.querySelector('#st-font-list button').click()");
        await Until(page,"window.checkedFace.length>0 && StudioWorkspace.selected()[0].systemFont===window.checkedFace");
        await page.ExecuteScriptAsync("StudioWorkspace.undo();StudioWorkspace.select([])");
        // Exercise the native library, including search and reopening by ID.
        await page.ExecuteScriptAsync("document.querySelector('#st-rename').click();document.querySelector('#st-name').value='远航窗体测试';document.querySelector('[data-cmd=rename-ok]').click()");
        await Until(page,"TimeplateCloseState()==='dirty'");
        await page.ExecuteScriptAsync("document.querySelector('#st-save').click()");
        await Until(page,"TimeplateCloseState()==='clean' && document.querySelector('#st-status').textContent==='已存入项目库'");
        if(new FileInfo(Path.Combine(TimeplateStudio.Root,"saved.s2face")).Length<1000||
           Directory.GetFiles(Path.Combine(TimeplateStudio.Root,"mock-projects"),"*.studio").Length==0)
            throw new InvalidDataException("Missing layered project");
        await page.ExecuteScriptAsync("window.savedUid=StudioWorkspace.s.doc.uid;document.querySelector('#st-projects').click()");
        await Until(page,"document.querySelector('#st-query')");
        await page.ExecuteScriptAsync("const search=document.querySelector('#st-query');search.value='远航窗体测试';search.dispatchEvent(new Event('input'))");
        await Until(page,"document.querySelector('[data-cmd=recent][data-id=\"'+window.savedUid+'\"]')");
        await page.ExecuteScriptAsync("document.querySelector('[data-cmd=recent][data-id=\"'+window.savedUid+'\"]').click()");
        await Until(page,"!document.querySelector('#st-modal').open && StudioWorkspace.s.doc.uid===window.savedUid && StudioWorkspace.s.doc.layers.length>=19");
        await page.ExecuteScriptAsync("(async()=>{const d=StudioWorkspace.clone(StudioWorkspace.s.doc);d.uid=StudioModel.uuid();d.name='归档回归';await StudioFiles.storeDoc(d,new Map());await StudioFiles.hide(d.uid);if(!(await StudioFiles.list(true)).some(o=>o.uid===d.uid))throw Error('Not archived');await StudioFiles.hide(d.uid,true);const r=await StudioFiles.load(d.uid);window.restoreOK=r.design.uid===d.uid && r.design.suffix===d.suffix && r.design.name===d.name})().catch(e=>window.restoreError=e.message)");
        await Until(page,"window.restoreOK");
        // Persist real native checkpoints and annotations, not browser storage.
        await page.ExecuteScriptAsync(@"(async()=>{
          const F=StudioFiles,H=StudioHistory,M=StudioModel,d=M.make('digital','本地第一版'),media=new Map();
          const id=d.uid;await F.storeDoc(d,media);const orig=await F.raw(id);
          await F.annotate(id,{folder:'联调作品',favorite:true,note:'仅在本机'});
          if(Packager.crc(orig)!==Packager.crc(await F.raw(id)))throw Error('Changed payload');
          const v=await H.save(id,'备份初稿');
          d.name='另一版';await F.storeDoc(d,media);
          await F.hide(id);
          let rejected=false;
          try{await F.storeDoc(d,media)}catch(_){rejected=true}
          if(!rejected)throw Error('Revived an archived record');
          await F.hide(id,true);
          const recovered=await H.recover(id,v.key);
          const annotation=await F.info(id),before=(await H.list(id))[0];
          if(recovered.design.name!=='本地第一版'||recovered.design.suffix!==d.suffix||
            annotation.folder!=='联调作品'||!annotation.favorite||annotation.note!=='仅在本机'||
            before.kind!=='safety'||F.parse(await H.read(id,before.key)).design.name!=='另一版')
            throw Error('Incorrect recovery');
          await H.forget(id,before.key);
          if((await H.list(id)).length!==1)throw Error('Unexpected version count');
          // Exercise the extra page of the native 40-record directory listing.
          const ids=new Set();
          for(let j=0;j<41;j++){
            const blank=M.make('blank','窗口回归 '+j);
            await F.storeDoc(blank,media);ids.add(blank.uid);
          }
          const listed=await F.list();
          if(listed.filter(x=>ids.has(x.uid)).length!==41)throw Error('Native paging');
          window.nativeHistory='PASS';
        })().catch(e=>window.nativeHistory=String(e))");
        await Until(page,"window.nativeHistory");
        var history=await page.ExecuteScriptAsync("window.nativeHistory");
        if(history!="\"PASS\"")throw new InvalidDataException(history);
        // Simulate an older project by relocating a fresh test fixture inside
        // the mock root. Read, archive, restore, and update must leave it intact.
        string key=await page.ExecuteScriptAsync("window.savedUid");
        string dir=Path.Combine(TimeplateStudio.Root,"mock-projects-050");
        Directory.CreateDirectory(dir);
        string name=key.Trim('"')+".studio";
        string oldPath=Path.Combine(dir,name);
        File.Move(Path.Combine(TimeplateStudio.Root,"mock-projects",name),oldPath);
        string snapshot=Convert.ToBase64String(File.ReadAllBytes(oldPath));
        await page.ExecuteScriptAsync("(async()=>{const id=window.savedUid;const old=await StudioFiles.load(id);if(old.design.uid!==id)throw Error('missing');await StudioFiles.hide(id);if((await StudioFiles.list()).some(o=>o.uid===id))throw Error('shadow');await StudioFiles.hide(id,true);old.design.name='新版本的项目';await StudioFiles.storeDoc(old.design,old.assets);window.shadowOK=(await StudioFiles.load(id)).design.name===old.design.name&&(await StudioFiles.list()).filter(x=>x.uid===id).length===1})()");
        await Until(page,"window.shadowOK");
        if(snapshot!=Convert.ToBase64String(File.ReadAllBytes(oldPath)))throw new InvalidDataException("The older file was modified");
        await page.ExecuteScriptAsync("document.querySelector('[data-st-tab=colors]').click();document.querySelector('[data-cmd=new-variant]').click();document.querySelector('[data-cmd=add-variant][data-id=\"1\"]').click();StudioWorkspace.mutate(()=>StudioWorkspace.s.doc.layers.find(o=>o.hand==='sec').motion='sweep')");
        await Until(page,"StudioWorkspace.s.doc.variants.length===2 && !document.querySelector('#st-modal').open");
        await page.ExecuteScriptAsync("document.querySelector('#st-export').click()");
        await Until(page,"document.querySelector('#st-modal[open] [data-cmd=export-bin]:enabled')");
        await page.ExecuteScriptAsync("document.querySelector('[data-cmd=export-bin]').click()");
        await Until(page,"document.querySelector('#st-modal-title').textContent==='BIN 校验通过' && document.querySelector('[data-cmd=review]')");
        if(new FileInfo(Path.Combine(TimeplateStudio.Root,"saved.bin")).Length<100000)
            throw new InvalidDataException("Missing layered BIN");
        await page.ExecuteScriptAsync("document.querySelector('#st-modal-close').click();document.querySelector('#st-classic').click()");
        await Until(page,"document.getElementById('studio').hidden");
        await page.ExecuteScriptAsync("document.getElementById('rename').click();document.getElementById('newTitle').value='窗体测试';document.getElementById('applyName').click()");
        await Until(page,"TimeplateCloseState()==='dirty'");
        await page.ExecuteScriptAsync("document.getElementById('save').click()");
        await Until(page,"TimeplateCloseState()==='clean'");
        if(new FileInfo(Path.Combine(TimeplateStudio.Root,"saved.s2face")).Length<100)
            throw new InvalidDataException("Empty project");
        await page.ExecuteScriptAsync("document.getElementById('sendUsb').click()");
        await Until(page,"document.querySelector('#phoneTransfer[data-stage=ready]')");
        await page.ExecuteScriptAsync("document.getElementById('usbGo').click()");
        await Until(page,"document.querySelector('#phoneTransfer[data-stage=done]')");
        if(File.ReadAllText(Path.Combine(TimeplateStudio.Root,"mock.log")).Contains("--method install"))
            throw new InvalidOperationException("Preview alone must not start a transfer");
        await page.ExecuteScriptAsync("document.getElementById('usbGo').click()");
        await Until(page,"document.querySelector('#phoneTransfer[data-stage=confirm]') && document.getElementById('usbGo').disabled");
        await page.ExecuteScriptAsync("document.getElementById('usbConsent').click();document.getElementById('usbGo').click()");
        await Until(page,"document.querySelector('#phoneTransfer[data-stage=unconfirmed]') && document.getElementById('usbStatus').textContent==='传输成功'");
    }
}
#endif
