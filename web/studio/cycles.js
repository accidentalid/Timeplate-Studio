'use strict';
const StudioCycles=(()=>{
 // Built from the same ES5 function as the exported watch program.
 /* WATCH_INDEX */
 const periods={day:'一天 · 按时刻',week:'每周 · 按星期',moon:'月相 · 朔望月',month:'每月 · 按日期',year:'每年 · 按月份'};
 const limits={day:32,week:7,moon:32,month:31,year:12};
 const count=a=>a.preset==='moon'?30:a.preset==='sun'?24:a.frames.length;
 const selector=a=>a.period==='week'?'weekday':a.period==='year'&&count(a)===12?'month':'';
 function valid(period,n,times){
   if(typeof period!=='string'||!Object.hasOwn(periods,period)||!Number.isInteger(n)||n<2||n>limits[period]||!Array.isArray(times))return false;
   if(period==='week')return n===7&&!times.length;
   return !times.length||period==='day'&&times.length===n&&times[0]===0&&
      times.every((v,i)=>Number.isInteger(v)&&v<1440&&(!i||v>times[i-1]));
 }
 function index(a,t){
   if(a.period==='week')return t.getDay();
   return cycleIndex(a.period,count(a),a.times,t.getFullYear(),t.getMonth()+1,t.getDate(),t.getHours(),t.getMinutes());
 }
 const start=(a,i)=>a.times[i]??Math.ceil(i*1440/count(a));
 const clock=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
 function preview(a,i,current){
   const t=new Date(current);
   if(a.period==='day')t.setHours(0,start(a,i),0,0);
   if(a.period==='week')t.setDate(t.getDate()+i-t.getDay());
   if(a.period==='year')t.setMonth(Math.ceil(i*12/count(a)),1);
   if(a.period==='month'){
     const end=new Date(current);end.setMonth(t.getMonth()+1,0);
     // A short month can skip a picture in a 29–31 frame set.
     if(end.getDate()<count(a))end.setMonth(t.getMonth()+2,0);
     t.setFullYear(end.getFullYear(),end.getMonth(),1+Math.ceil(i*end.getDate()/count(a)));
   }
   if(a.period==='moon'){
     // Move in either direction within the same lunation as the slider.
     // Favour the current time of day so comparisons keep the hands aligned.
     const days=(i-index(a,t))*29.530589/count(a);
     t.setDate(t.getDate()+Math.round(days));
     if(index(a,t)!==i)t.setMinutes(t.getMinutes()+Math.round((days-Math.round(days))*1440));
     if(index(a,t)!==i)t.setMinutes(t.getMinutes()+Math.sign(days-Math.round(days))*60);
   }
   return t;
 }
 return {periods,limits,count,selector,valid,index,start,clock,preview};
})();
