// Two self-contained previews. No timers, network requests or watch code.
;(function () {
  'use strict';

  const tau = 2 * Math.PI, deg = Math.PI / 180;
  const days = ['SUN','MON','TUE','WED','THU','FRI','SAT'];
  const pad = n => String(n).padStart(2,'0');
  const clamp = n => Math.max(0, Math.min(1, n));
  const sans = '"Arial", "Helvetica Neue", sans-serif';
  const mono = '"Consolas", "SFMono-Regular", "Liberation Mono", monospace';

  // Custom display cut. Each glyph has a 70 by 108 em box, including counters.
  const race = [
    'M20 0H50Q70 0 70 21V87Q70 108 50 108H20Q0 108 0 87V21Q0 0 20 0ZM27 19Q22 19 22 25V83Q22 89 27 89H43Q48 89 48 83V25Q48 19 43 19Z',
    'M9 17L33 0H53V108H30V27L9 41Z',
    'M0 32V20Q0 0 21 0H50Q70 0 70 20V40Q70 52 58 58L27 74Q22 77 22 81V88H70V108H0V79Q0 65 14 57L44 42Q48 40 48 35V25Q48 19 42 19H28Q22 19 22 25V32Z',
    'M0 0H50Q70 0 70 20V36Q70 49 59 53Q70 56 70 69V88Q70 108 50 108H0V88H42Q48 88 48 83V69Q48 63 42 63H13V44H42Q48 44 48 38V25Q48 20 42 20H0Z',
    'M34 0H60V63H70V82H60V108H39V82H0V63ZM39 27L19 63H39Z',
    'M2 0H69V20H23V42H49Q70 42 70 63V87Q70 108 49 108H0V88H42Q48 88 48 82V67Q48 61 42 61H2Z',
    'M69 0V19H28Q22 19 22 25V42H50Q70 42 70 62V87Q70 108 49 108H21Q0 108 0 87V22Q0 0 22 0ZM22 60V83Q22 89 28 89H42Q48 89 48 83V66Q48 60 42 60Z',
    'M0 0H70V18L37 108H12L47 20H0Z',
    'M20 0H50Q70 0 70 20V36Q70 49 60 53Q70 57 70 70V88Q70 108 50 108H20Q0 108 0 88V70Q0 57 10 53Q0 49 0 36V20Q0 0 20 0ZM27 18Q21 18 21 24V38Q21 44 27 44H43Q49 44 49 38V24Q49 18 43 18ZM27 62Q21 62 21 68V84Q21 90 27 90H43Q49 90 49 84V68Q49 62 43 62Z',
    'M1 108V89H42Q48 89 48 83V66H20Q0 66 0 46V21Q0 0 21 0H49Q70 0 70 21V86Q70 108 48 108ZM48 48V25Q48 19 42 19H28Q22 19 22 25V42Q22 48 28 48Z'
  ];
  const paths = [];
  // Seven columns, eleven rows. Two-pixel stems keep the display legible at half size.
  const bits = [
    [62,127,99,99,99,99,99,99,99,127,62],
    [12,28,60,108,12,12,12,12,12,63,63],
    [62,127,99,3,7,14,28,56,112,127,127],
    [126,127,3,3,7,30,7,3,3,127,126],
    [7,15,31,59,115,99,127,127,3,3,3],
    [127,127,96,96,126,127,3,3,99,127,62],
    [30,62,112,96,126,127,99,99,99,127,62],
    [127,127,3,6,6,12,12,24,24,48,48],
    [62,127,99,99,119,62,119,99,99,127,62],
    [62,127,99,99,99,127,63,3,7,62,60]
  ];

  function mix(a, b, t) {
    const x = parseInt(a.slice(1),16), y = parseInt(b.slice(1),16);
    let out = '#';
    for (const shift of [16,8,0]) {
      const u = (x >>> shift) & 255;
      out += Math.round(u + (((y >>> shift) & 255) - u) * t).toString(16).padStart(2,'0');
    }
    return out;
  }
  function number(value, precision = 0) {
    if (value == null || value === '' || !Number.isFinite(Number(value))) return '–';
    return Number(value).toFixed(precision);
  }

  window.sportDial = function (canvas, mode, time, data, dim, accent) {
    const g = canvas.getContext('2d'), track = mode === 'track';
    const a = /^#[0-9a-f]{6}$/i.test(accent) ? accent : (track ? '#c5f542' : '#ff9941');
    const light = mix(a,'#ffffff',.29), muted = '#a8b2b8';
    const ink = '#f3f7f6', cyan = '#79e1ee', red = '#ff7167';
    const t = time instanceof Date && !Number.isNaN(+time) ? time : new Date();
    const hh = pad(t.getHours()), mm = pad(t.getMinutes()), ss = t.getSeconds();
    const date = pad(t.getMonth() + 1) + '.' + pad(t.getDate());
    const day = days[t.getDay()];
    const d = data || {};
    const stats = [number(d.heart), number(d.steps), number(d.kcal)];
    const ratios = [d.heart / 200, d.steps / 10000, d.kcal / 600].map(v => clamp(Number(v) || 0));
    const battery = Math.round(clamp((Number(d.battery) || 0) / 100) * 100);
    const temp = number(d.temp) + '°';
    const distance = number(d.distance, 2);
    const digits = hh + mm;

    function label(text, x, y, size, color, weight = 700, font = sans, max = 300) {
      g.font = weight + ' ' + size + 'px ' + font;
      g.fillStyle = color;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, x, y, max);
    }
    function rect(x,y,w,h,r,fill,stroke) {
      const k = Math.min(r,w/2,h/2);
      g.beginPath();
      g.moveTo(x+k,y);
      g.arcTo(x+w,y,x+w,y+h,k);
      g.arcTo(x+w,y+h,x,y+h,k);
      g.arcTo(x,y+h,x,y,k);
      g.arcTo(x,y,x+w,y,k);
      g.closePath();
      if (fill) {g.fillStyle=fill;g.fill();}
      if (stroke) {g.strokeStyle=stroke;g.lineWidth=1;g.stroke();}
    }
    function line(x0,y0,x1,y1,color,w=1) {
      g.strokeStyle=color;g.lineWidth=w;
      g.beginPath();g.moveTo(x0,y0);g.lineTo(x1,y1);g.stroke();
    }
    function arc(x,y,r,from,to,color,w=1) {
      g.strokeStyle=color;g.lineWidth=w;
      g.beginPath();g.arc(x,y,r,from*deg,to*deg);g.stroke();
    }
    function dot(x,y,r,color) {
      g.fillStyle=color;g.beginPath();g.arc(x,y,r,0,tau);g.fill();
    }
    function tick(x,y,r0,r1,angle,color,w) {
      const cos=Math.cos(angle*deg),sin=Math.sin(angle*deg);
      line(x+r0*cos,y+r0*sin,x+r1*cos,y+r1*sin,color,w);
    }
    function gradient(y, end, stops) {
      const grad=g.createLinearGradient(0,y,0,end);
      for(const [pos,c] of stops)grad.addColorStop(pos,c);
      return grad;
    }
    function weather(x,y,size,color) {
      g.save();g.translate(x,y);g.scale(size/30,size/30);
      g.lineCap='round';g.lineJoin='round';
      const kind=Number(d.weather)||0;
      if (kind===0) {
        arc(0,0,7,0,360,color,2.8);
        for(let i=0;i<8;i++)tick(0,0,11,14,i*45,color,2.6);
      } else if(kind===3) {
        for(let i=0;i<6;i++){
          g.rotate(Math.PI/3);line(0,0,0,-14,color,2.3);
          line(0,-7,4,-11,color,2);line(0,-7,-4,-11,color,2);
        }
      } else {
        if(kind===1){
          arc(-5,-3,7,160,307,color,2.3);
          for(let i=0;i<4;i++)tick(-5,-3,10,13,168+i*42,color,2);
        }
        g.translate(kind===1?2:0,kind===1?2:-4);
        g.beginPath();g.moveTo(-8,7);
        g.bezierCurveTo(-16,7,-16,-4,-8,-4);
        g.bezierCurveTo(-6,-14,7,-14,9,-4);
        g.bezierCurveTo(16,-4,16,7,9,7);
        g.closePath();g.strokeStyle=color;g.lineWidth=2.7;g.stroke();
        if(kind===2)for(let j=-6;j<=7;j+=6)line(j,11,j-2,16,color,2.6);
      }
      g.restore();
    }
    function batteryGlyph(x,y,color) {
      g.save();g.translate(x,y);
      rect(-14,-7,26,14,3,null,color);
      rect(14,-3,2,6,1,color);
      if(battery>0)rect(-11.5,-4.5,21*battery/100,9,1.5,battery<=15?red:color);
      g.restore();
    }
    function icon(which,x,y,color) {
      g.save();g.translate(x,y);
      g.lineJoin='round';g.lineCap='round';
      if (which===0) {
        g.fillStyle=color;g.beginPath();g.moveTo(0,10);
        g.bezierCurveTo(-19,-2,-9,-15,0,-7);
        g.bezierCurveTo(9,-15,19,-2,0,10);g.fill();
        g.strokeStyle='#111719';g.lineWidth=1.5;
        g.beginPath();g.moveTo(-10,0);g.lineTo(-4,0);g.lineTo(-2,-3);
        g.lineTo(1,3);g.lineTo(3,0);g.lineTo(9,0);g.stroke();
      } else if(which===1) {
        g.rotate(.33);g.fillStyle=color;
        for(let i=0;i<2;i++) {
          const px=i===0?-5:5,py=i===0?1:-6;
          g.beginPath();g.ellipse(px,py,3.9,6.7,i?-.12:.12,0,tau);g.fill();
          dot(px,py+10,3,color);
        }
      } else {
        g.fillStyle=color;g.beginPath();g.moveTo(-2,-13);
        g.bezierCurveTo(1,-3,-10,-5,-10,3);
        g.bezierCurveTo(-10,15,10,15,10,2);
        g.quadraticCurveTo(10,-4,6,-7);
        g.quadraticCurveTo(7,-2,4,-2);
        g.quadraticCurveTo(4,-9,-2,-13);g.fill();
        g.fillStyle='#111719';g.beginPath();g.moveTo(0,0);
        g.bezierCurveTo(2,5,7,5,0,10);
        g.quadraticCurveTo(-6,7,0,0);g.fill();
      }
      g.restore();
    }

    function racingClock(y, low) {
      const color = low ? mix(a,'#000000',.48) : gradient(0,108,[[0,light],[.8,a],[1,mix(a,'#000000',.11)]]);
      const bright = low ? '#737f84' : gradient(0,108,[[0,'#ffffff'],[1,'#d6dfdf']]);
      g.save();
      g.translate(74,y);
      g.transform(1,0,-.106,1,5.724,0);
      const xs=[0,76,174,250];
      for(let i=0;i<4;i++){
        const n=Number(digits[i]);
        if(!paths[n])paths[n]=new Path2D(race[n]);
        g.save();g.translate(xs[i],0);
        if(low) {
          g.strokeStyle=i<2?bright:color;g.lineWidth=2.7;
          g.lineJoin='round';g.stroke(paths[n]);
        } else {
          g.fillStyle=i<2?bright:color;
          g.fill(paths[n],'evenodd');
        }
        g.restore();
      }
      for (const p of [28,68])rect(154,p,12,12,2,low?'#586262':ink);
      g.restore();
    }
    function renderTrack() {
      // A pair of beveled meters, with fine divisions on their outer edges.
      for (const side of [-1,1]) {
        const from = side===-1 ? 120 : 420;
        const span = -side*139;
        const color = side===-1 ? a : cyan;
        const ratio = side===-1 ? ratios[1] : ratios[2];
        const start=Math.min(from,from+span), end=Math.max(from,from+span);
        arc(234,234,210,start,end,'#222b2e',12);
        if(ratio>0){
          arc(234,234,210,Math.min(from,from+span*ratio),Math.max(from,from+span*ratio),color,12);
          arc(234,234,214,Math.min(from,from+span*ratio),Math.max(from,from+span*ratio),'rgba(255,255,255,.25)',1.6);
        }
        for(let i=0;i<=60;i++){
          const angle=from+span*i/60;
          const major=i%5===0;
          tick(234,234,219,major?225:222,angle,i<=60*ratio?color:'#596168',major?2.3:1);
          if(major&&i&&i<60)tick(234,234,203,217,angle,'#0a0d0e',2.2);
        }
        if(ratio>0&&ratio<1) {
          const alpha=(from+span*ratio)*deg;
          const x=234+210*Math.cos(alpha),y=234+210*Math.sin(alpha);
          dot(x,y,7,color);dot(x,y,3.8,'#121819');
        }
        for(let j=0;j<3;j++) {
          const offset=side*(36+j*8);
          line(234+offset-3,39,234+offset+2,28,j===0?color:'#435053',3.5);
        }
      }
      batteryGlyph(211,36,battery<=15?red:ink);
      label(battery+'%',250,37,18,ink,700,sans,43);
      rect(118,75,53,27,6,a);
      label(day,144.5,89,18,'#101508',900,sans,45);
      label(date,213,90,25,ink,800,sans,72);
      line(263,78,263,100,'#485159',1.5);
      weather(291,89,29,cyan);
      label(temp,332,90,25,ink,800,sans,48);

      racingClock(133,false);
      for(let i=0;i<60;i++){
        const x=(i<30?61:270)+(i%30)*4.72;
        const h=i%5===0?16:9;
        line(x-1.3,280+h/2,x+1.3,280-h/2,i<=ss?a:'#343d40',2.8);
      }
      label(pad(ss),234,281,33,light,900,mono);
      const xs=[133,234,335], cols=[red,a,cyan];
      for(let j=0;j<3;j++){
        const x=xs[j];
        icon(j,x,319,cols[j]);
        label(stats[j],x,351,32,ink,900,sans,j===1?93:76);
        label(['BPM','STEPS','KCAL'][j],x,377,15,muted,800,sans,68);
      }
      for(const x of [182,286])line(x-3,366,x+3,331,'#364244',1.4);
      const dist=distance+' KM';
      label(dist,234,408,19,ink,800,mono,100);
      line(151,408,174,408,a,2.5);line(294,408,317,408,cyan,2.5);
      for(let j=-2;j<=2;j++)line(232+j*9,449,238+j*9,437,j===0?ink:'#495456',4);
    }

    function lcdClock(y, low) {
      const hi = mix(a,'#ffffe9',.28), lo = mix(a,'#100c03',.2);
      const lcdInk = low ? mix(a,'#000000',.50) : gradient(y,y+108,[[0,hi],[.52,a],[1,lo]]);
      const dark = mix(a,'#040607',.91);
      function cell(x,cy,active) {
        if(low && !active)return;
        g.fillStyle=active?lcdInk:dark;g.fillRect(x,cy,8,8);
        if(active&&!low) {
          g.fillStyle='rgba(255,251,213,.50)';g.fillRect(x,cy,8,1);
          g.fillStyle='rgba(38,14,5,.27)';g.fillRect(x,cy+7,8,1);
        }
      }
      for(let n=0;n<4;n++) {
        const glyph=bits[+digits[n]], x0=[72,150,250,328][n];
        for(let row=0;row<11;row++){
          const value=glyph[row];
          for(let col=0;col<7;col++){
            cell(x0+10*col,y+row*10,value & (64>>col));
          }
        }
      }
      for(const row of [2,3,7,8]) {
        cell(225,y+row*10,true);
        cell(235,y+row*10,true);
      }
    }
    function renderMatrix() {
      // Knurled, recessed perimeter. Small isolating cuts mark quarter turns.
      arc(234,234,224,0,360,'#475154',1);
      arc(234,234,211,0,360,'#252c2f',1.3);
      for(let i=0;i<120;i++){
        const major=i%10===0, mid=i%5===0;
        tick(234,234,major?209:mid?214:217,222,i*3,major?light:mid?'#849292':'#465356',major?3:1.5);
      }

      // Live 60-second arch, independent of the two lower progress bars.
      arc(234,222,186,219,321,'#253335',1.5);
      arc(234,222,170,219,321,'#263135');
      for(let i=0;i<=60;i++) {
        const theta=220+i*100/60;
        tick(234,222,i%5===0?169:174,183,theta,i<=ss?a:'#3c484b',i%5===0?3.1:2.3);
      }
      const pointer=(220+100*ss/60)*deg;
      g.save();
      g.translate(234,222);g.rotate(pointer);
      g.fillStyle=light;g.beginPath();g.moveTo(184,0);g.lineTo(196,-5);
      g.lineTo(196,5);g.closePath();g.fill();g.restore();
      for(let i=0;i<=4;i++) {
        const ang = (220+i*25)*deg;
        label(pad(i*15),234+156*Math.cos(ang),222+156*Math.sin(ang),13,'#9ca19f',600,mono);
      }
      line(208,96,208,128,'#3f4a48');line(260,96,260,128,'#3f4a48');
      label(day,163,98,16,cyan,700,mono,50);
      label(date,163,120,20,ink,700,mono,68);
      label(pad(ss),234,105,34,light,800,mono,44);
      label('SEC',234,128,12,muted,700,mono);
      weather(306,98,23,cyan);
      label(temp,306,123,20,ink,700,mono,60);

      // A machined display bezel that follows the available circular envelope.
      function bevel(inset, fill, stroke) {
        const l=38+inset,r=468-l,top=143+inset,bottom=279-inset;
        const cut=20-inset/2;
        g.beginPath();
        g.moveTo(l+cut,top);g.lineTo(r-cut,top);
        g.lineTo(r,top+cut);g.lineTo(r,bottom-cut+5);
        g.lineTo(r-cut+5,bottom);g.lineTo(l+cut-5,bottom);
        g.lineTo(l,bottom-cut+5);g.lineTo(l,top+cut);g.closePath();
        g.fillStyle=fill;g.fill();g.lineWidth=1;g.strokeStyle=stroke;g.stroke();
      }
      bevel(0,gradient(143,279,[[0,'#424949'],[.2,'#232b2d'],[.9,'#1f2629'],[1,'#383c3a']]),'#111618');
      bevel(3,'#080b0b','#101111');
      bevel(6,gradient(149,273,[[0,mix(a,'#050605',.94)],[.6,'#0c0d0c'],[1,mix(a,'#060908',.95)]]),'#29312d');
      for(const x of [55,413]) {
        for(let j=-2;j<=2;j++)line(x-3,211+j*8,x+3,211+j*8,j===0?light:'#4b4940',2);
      }
      lcdClock(157,false);
      const xs=[128,234,340], colors=[red,cyan,light];
      for(let i=0;i<3;i++){
        const x=xs[i],color=colors[i];
        label(['BPM','STEPS','KCAL'][i],x,301,16,color,700,mono);
        const half=i===1?32:24;
        line(x-43,301,x-half,301,color,1.25);line(x+half,301,x+43,301,color,1.25);
        label(stats[i],x,330,30,ink,700,mono,i===1?93:78);
        for(let j=0;j<13;j++){
          g.fillStyle=j<Math.round(13*ratios[i])?color:'#283236';
          g.fillRect(x-38+j*6,351,4,8);
        }
      }
      for(const x of [181,287])line(x,293,x,361,'#384446',1);
      line(116,371,352,371,'#344548',1.3);
      batteryGlyph(158,393,battery<=15?red:cyan);
      label(battery+'%',199,394,18,ink,700,mono,48);
      line(234,382,234,404,'#455455');
      label(distance+' KM',283,394,18,ink,700,mono,86);
      for(let j=0;j<20;j++) {
        g.fillStyle=(j+.5)*5<=battery?cyan:'#2b373a';
        g.fillRect(175+j*6,417,4,5);
      }
    }

    g.save();
    try {
      g.setTransform(1,0,0,1,0,0);
      g.clearRect(0,0,468,468);
      g.globalAlpha=1;g.globalCompositeOperation='source-over';
      g.lineCap='butt';g.lineJoin='round';g.setLineDash([]);
      g.shadowBlur=0;g.shadowColor='transparent';
      g.beginPath();g.arc(234,234,229,0,tau);g.clip();
      g.fillStyle='#000000';g.fillRect(0,0,468,468);
      if(dim) {
        if(track) {
          racingClock(177,true);
          label(day+'   '+date,234,328,21,'#788285',700,mono);
          line(133,328,149,328,'#4c5557',2);
          line(319,328,335,328,'#4c5557',2);
        } else {
          lcdClock(177,true);
          label(day+'  /  '+date,234,326,20,'#858686',700,mono);
          for(let i=0;i<12;i++)tick(234,234,211,217,i*30,'#454d4c',2);
        }
        return;
      }
      const base=g.createRadialGradient(213,150,15,234,234,230);
      base.addColorStop(0,track?'#171e23':'#161d1e');
      base.addColorStop(.70,track?'#0d1215':'#0d1214');
      base.addColorStop(1,track?'#06090b':'#080b0c');
      g.fillStyle=base;g.fillRect(0,0,468,468);
      if(track)renderTrack();else renderMatrix();
    } finally {
      g.restore();
    }
  };
})();
