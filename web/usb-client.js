'use strict';
// Only the native, loopback-bound launcher injects a session token in this page.
const UsbClient=(()=>{
 const token=window.TimeplateToken;
 const local=location.protocol==='http:'&&location.hostname==='127.0.0.1'&&!!location.port&&typeof token==='string'&&token.length>0;
 const limit=32*1024*1024;
 const phone='<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2v-2M13 19h2M2 12h12m-4-4 4 4-4 4"/></svg>';
 const modal=document.getElementById('phoneTransfer');
 let current=null;
 async function request(task,route,device,bytes){
   if(!local||!['device','send','check','install','status'].includes(route))throw Error('请用 TimeplateStudio.exe 打开设计器。');
   const headers={'X-Timeplate-Token':token};
   if(device)headers['X-Timeplate-Device']=device.deviceId;
   if(route==='send')headers['Content-Type']='application/octet-stream';
   if(['check','install','status'].includes(route)){
     headers['X-Timeplate-Job']=task.jobId;
     headers['X-Timeplate-Sha256']=task.sha256
   }
   const controller=task.fetching=new AbortController();
   const timeout=setTimeout(()=>controller.abort(),bytes?125000:route==='check'?45000:30000);
   let data,response;
   try{
     response=await fetch('/api/'+route,{method:'POST',headers,body:bytes,signal:controller.signal,cache:'no-store',mode:'same-origin',credentials:'omit',redirect:'error',referrerPolicy:'strict-origin'});
     data=await response.json()
   }catch(e){
     throw Error((e.name==='AbortError'?'连接超时。':'无法连接本机传输服务。')+'请检查启动器和 USB 连接。'+(bytes?'先查看手机收件箱，避免重复传输。':''))
   }finally{clearTimeout(timeout);task.fetching=null}
   if(!response.ok||data?.ok!==true)throw Error(String(data?.error||'传输服务没有返回有效结果。').slice(0,280));
   return data
 }
 async function digest(bytes){
   const d=await crypto.subtle.digest('SHA-256',bytes);
   return Array.from(new Uint8Array(d),n=>n.toString(16).padStart(2,'0')).join('')
 }
 const watchStages=new Map([
   ['starting','检查表盘文件'],['connecting','连接配件服务'],['handshake','等待手表响应'],
   ['transferring','正在向手表传输'],['installing','传输完成，正在收尾']
 ]);
 function open({title,build,thumbnail,secondary,imported=false}){
   if(current||modal.open)return;
   const task=current={fetching:null,checked:false,started:false};
   const alive=()=>current===task&&modal.open;
   modal.innerHTML='<div class="spaced"><h2 id="usbTitle">传输与安装</h2><button id="usbClose" aria-label="关闭" class="square">'+ico('cross')+'</button></div>'+
     '<div class="usbFile"><div id="usbArt">'+ico('box',24)+'</div><div><strong id="usbName"></strong><small id="usbMeta"></small></div></div>'+
     '<div id="usbRoute"><div id="usbDevice">'+phone+'<span><small>手机预览</small><b id="usbModel"></b></span></div>'+
       '<span id="usbLink" aria-hidden="true">'+ico('arrow',17)+'</span>'+
       '<div id="usbWatch">'+ico('watch',20)+'<span><small>安装目标</small><b>OPPO Watch S2</b></span></div></div>'+
     '<div role="status" aria-live="polite" aria-atomic="true"><div class="spaced"><h3 id="usbStatus"></h3><span id="usbPercent"></span></div><p id="usbHint"></p></div>'+
     '<progress id="usbProgress" max="100" aria-label="手表传输进度" hidden></progress>'+
     '<div id="usbRisk" hidden><code id="usbPackage"></code><label><input type="checkbox" id="usbConsent">我已核对手机预览，允许覆盖同 ID 的表盘</label></div>'+
     '<div class="usbActions"><button id="usbBack"></button><button id="usbGo" class="fire"></button></div>';
   const $=k=>modal.querySelector('#usb'+k),text=(k,s)=>$(k).textContent=s;
   let packet=null,device=null,canInstall=false;
   const stop=()=>{
     if(current!==task)return;
     current=null;task.fetching?.abort();modal.oncancel=null;modal.close();modal.replaceChildren();
   };
   $('Close').onclick=stop;
   function render(state,status,hint,button,job,back=''){
     if(!alive())return;
     const locked=state==='sending'||state==='watch';
     modal.dataset.stage=state;modal.oncancel=e=>{e.preventDefault();if(!locked)stop()};
     $('Close').disabled=locked;
     $('Back').hidden=!back;$('Back').onclick=stop;text('Back',back);
     text('Status',status);text('Hint',hint);text('Percent','');
     $('Progress').hidden=true;$('Risk').hidden=state!=='confirm';
     $('Go').hidden=!button;$('Go').disabled=!job;text('Go',button||'');$('Go').onclick=job||null
   }
   function failure(e){
     render('failed','传输尚未确认',e.message||'请重新检查文件或连接。','重新检测',detect,'返回')
   }
   function preview(){
     if(!alive()||task.started)return;
     if(!canInstall){
       render('done','已传到手机 · 仅供预览','文件校验通过。表盘缺少可核对的包标识，暂时无法安装到手表。','完成',stop);
       return
     }
     render('done','已传到手机 · SHA-256 一致','请保持手机预览打开。点击安装会由电脑临时打开手机的配件认证开关检查时盘授权，查完立即还原；电脑确认后才会发送到手表。本次安装请求 10 分钟内有效。','安装到手表',checkWatch,'仅预览')
   }
   function watchFailure(message,preflight=false){
   if(/\b1004\b|AUTHCODE_EXPECTED/.test(message)){
     render('error','时盘未获应用授权 · 1004','电脑已临时打开配件认证开关，OPPO 配件框架仍要求时盘的应用授权码，可能是系统升级后该开关失效。手机已保留预览，未向手表发送文件，无需重复传输。','关闭',stop);
     return
   }
     if(preflight&&/预览(?:任务)?已失效|预览已切换/.test(message)){
       render('error','手机预览已失效','手机预览已过期、切换或删除。请重新传到手机，核对后再在电脑上确认。尚未向手表发送文件。','关闭',stop,'重新检测手机');
       $('Back').onclick=detect;
       return
     }
     const detail=message.slice(0,280)||'请核对手机上的错误提示。';
     render('error',preflight?'未通过安装前检查':'安装未完成',preflight?detail+' 尚未向手表发送文件。':detail,'关闭',stop)
   }
   async function checkWatch(){
     if(!alive()||modal.dataset.stage!=='done'||!canInstall||task.started)return;
     task.checked=false;
     render('preflight','正在检查时盘的应用授权','请保持手机解锁并打开当前预览。检查期间由电脑临时打开配件认证开关，结束后立即还原；这一步不会向手表发送文件。',null,null,'关闭');
     try{
       const result=await request(task,'check',device);
       if(!alive())return;
       validateReply(result);
       if(result.state==='error')return watchFailure(result.message,true);
       if(result.state!=='checked'||result.progress!==0)throw Error('无法确认配件框架的认证结果。');
       task.checked=true
     }catch(e){
       if(alive())watchFailure(e.message,true);
       return
     }
     render('confirm','确认安装到 OPPO Watch S2？','时盘已通过应用认证。发送前会暂时停止手机上的 OPPO 健康，任务结束后还原认证开关。请保持手机解锁、时盘在前台，手表亮屏并连接蓝牙。','确认安装',install,'返回预览');
     $('Back').onclick=preview;
     $('Consent').checked=false;$('Go').disabled=true;
     $('Consent').onchange=()=>{if(modal.dataset.stage==='confirm')$('Go').disabled=!$('Consent').checked};
     $('Consent').focus()
   }
   function validateReply({sha256,jobId,progress,message}){
     if(sha256!==task.sha256||jobId!==task.jobId)throw Error('任务或表盘校验值不一致，已停止查询。');
     if(!Number.isInteger(progress)||progress<0||progress>100||typeof message!=='string')throw Error('手机返回的进度无效。');
   }
   function updateWatch(reply){
     validateReply(reply);
     const {state,progress,message}=reply;
     if(watchStages.has(state)){
       render('watch',watchStages.get(state),message.slice(0,280)||'请保持 USB 连接，并在手机上查看进度。');
       $('Progress').hidden=false;$('Progress').value=progress;text('Percent',progress+'%');
       return true
     }
     // The watch sends no installation receipt: the framework only confirms the
     // whole file arrived, so the end state is a completed transfer.
     if(state==='unconfirmed'){
       render('unconfirmed','传输成功','表盘已完整发送到手表。请长按手表表盘，在列表中查看并选用。','完成',stop)
     }else if(state==='cancelled'){
       render('cancelled','已停止等待','若已开始传输，请先在手表列表核对结果。','关闭',stop)
     }else if(state==='error'){
       watchFailure(message)
     }else throw Error('无法识别手机返回的安装状态。');
     return false
   }
   async function install(){
     if(!alive()||modal.dataset.stage!=='confirm'||!canInstall||!task.checked||task.started||!$('Consent').checked)return;
     task.started=true;
     render('watch','已请求安装','等待手机响应，请保持 USB 连接。');
     try{
       // A lost response must never resubmit the watch command. Only poll this job.
       let reply=await request(task,'install',device);
       const deadline=Date.now()+180000;
       while(alive()&&updateWatch(reply)){
         await new Promise(resolve=>setTimeout(resolve,1500));
         if(!alive())return;
         if(Date.now()>=deadline)throw Error('等待手机返回进度超时。');
         reply=await request(task,'status',device)
       }
     }catch(e){
       render('unknown','未能确认安装结果',e.message+' 请先检查手机提示和手表列表，避免重复安装。','关闭',stop)
     }
   }
   async function send(){
     if(!alive()||modal.dataset.stage!=='ready'||!packet||!device)return;
     render('sending','正在传入手机并核对文件','请保持手机解锁，暂时不要拔出 USB 数据线。','传输中…');
     try{
       const reply=await request(task,'send',device,packet);
       if(!alive())return;
       if(reply.sha256!==task.sha256||reply.model!==device.model)throw Error('设备或 SHA-256 与确认信息不一致。请勿安装本次收到的文件。');
       if(!reply.opened||typeof reply.jobId!=='string'||!/^[a-f0-9]{32}$/.test(reply.jobId))throw Error('文件已校验，未能确认预览任务。请核对手机端和电脑端版本。');
       task.jobId=reply.jobId;
       preview()
     }catch(e){failure(e)}
   }
   async function detect(){
     if(!alive())return;
     device=null;text('Model','查找 USB 设备…');
     render('checking','检测手机','请连接一部已授权 USB 调试的手机，并保持解锁。',null,null,'取消');
     try{
       const target=await request(task,'device');
       if(!alive())return;
       if(typeof target.model!=='string'||!target.model.trim()||typeof target.deviceId!=='string'||!target.deviceId.trim())throw Error('没有收到有效的设备标识，请重启本机启动器。');
       if(!Number.isSafeInteger(target.versionCode)||target.versionCode<8)throw Error('请更新手机时盘至构建号 8 或更高版本，再重新检测。');
       device=target;text('Model',target.model+' · USB');
       $('Model').title='时盘构建号 '+target.versionCode;
       if(!packet){
         render('building','正在准备表盘','打包并检查表盘结构，尚未向手机传输文件。',null,null,'取消');
         const bytes=await build(n=>{if(alive())text('Meta','正在打包 · '+Math.round(n)+'%')});
         if(!alive())return;
         if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>limit)throw Error('仅能传输 32 MB 以内的 BIN 文件。');
         const report=Engine.inspect(bytes);
         if(!report.id||report.issues.length)throw Error('表盘结构未通过检查。'+(report.issues[0]||'缺少表盘 ID。'));
         task.sha256=await digest(bytes);
         if(!alive())return;
         packet=bytes;canInstall=report.oronReady;
         if(imported&&report.title){
           text('Name',report.title);$('Name').title=title;
         }
         text('Package',report.packageName+'.bin');
         text('Meta',(packet.length/1048576).toFixed(2)+' MB  ·  SHA-256  '+task.sha256.slice(0,12)+'…');
         $('Meta').title=task.sha256
       }
       render('ready','先传到手机预览',(imported?'请确认导入包的来源可信。':'')+(canInstall?'这一步只传文件。预览后，可在电脑上确认安装到手表。':'表盘缺少可核对的包标识，仅支持预览。'),'传到手机',send,'取消')
     }catch(e){
       if(!alive())return;
       if(!device)text('Model','未连接');
       if(!packet)text('Meta','S2 表盘包 · BIN');
       failure(e)
     }
   }
   text('Name',title);$('Name').title=title;text('Meta','S2 表盘包 · BIN');
   if(thumbnail){
     const pic=document.createElement('canvas');pic.width=pic.height=118;
     pic.getContext('2d').drawImage(thumbnail,0,0,118,118);$('Art').replaceChildren(pic)
   }
   modal.showModal();
   if(local)detect();
   else{
     text('Model','离线编辑');
     render('offline','请通过电脑启动器连接手机','保存当前工程，双击 TimeplateStudio.exe，重新打开工程或 BIN。单独打开网页可离线编辑与导出。',secondary?'离线导出':'知道了',()=>{stop();secondary?.()},'返回')
   }
 }
 return Object.freeze({open,phone,isOpen:()=>modal.open});
})();
