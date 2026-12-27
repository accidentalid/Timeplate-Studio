// Front view in physical coordinates. The bezel ends just outside the 468 px dial.
(() => {
  'use strict';
  const seq = Symbol.for('timeplate.s2case.sequence');
  window.s2Case = function s2Case(color = '#f87538') {
    const uid = 'tpS2_' + (window[seq] = (window[seq] || 0) + 1) + '_';
    if (typeof color !== 'string') color = '';
    if (/^#[a-f\d]{3}$/i.test(color)) color = color.replace(/[^#]/g, ch => ch + ch);
    if (!/^#[a-f\d]{6}$/i.test(color)) color = '#f87538';
    const rgb = color.slice(1).match(/../g).map(v => parseInt(v, 16));
    const tone = n => '#' + rgb.map(c => {
      const value = n < 0 ? c * (1 + n) : c + n * (255 - c);
      return Math.round(value).toString(16).padStart(2, '0');
    }).join('');
    const p = key => `url(#${uid}${key})`;
    const use = (key, attrs = '') => `<use href="#${uid}${key}" ${attrs}/>`;
    const stops = list => list.map(([pos, v, opacity = 1]) =>
      `<stop offset="${pos}%" stop-color="${typeof v === 'number' ? tone(v) : v}" stop-opacity="${opacity}"/>`
    ).join('');
    const linear = (key, list, x1 = 0, y1 = 0, x2 = 1, y2 = 0) =>
      `<linearGradient id="${uid}${key}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops(list)}</linearGradient>`;
    const vert = (key, list) => linear(key, list, 0, 0, 0, 1);
    const radial = (key, list, cx = .5, cy = .5, r = .5) =>
      `<radialGradient id="${uid}${key}" cx="${cx}" cy="${cy}" r="${r}">${stops(list)}</radialGradient>`;
    const material = name => name.startsWith('#') ? name : p(name);
    const disk = (r, fill, attrs = '') => `<circle cx="300" cy="410" r="${r}" fill="${material(fill)}" ${attrs}/>`;
    const ring = (r, paint, size, opacity = 1, extra = '') =>
      `<circle cx="300" cy="410" r="${r}" fill="none" stroke="${material(paint)}" stroke-width="${size}" opacity="${opacity}" ${extra}/>`;
    const rect = (x, y, width, height, radius, fill, attrs = '') =>
      `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" fill="${material(fill)}" ${attrs}/>`;
    const blur = (id, s) => `<filter id="${uid}${id}" x="-35%" y="-55%" width="170%" height="210%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="${s}"/></filter>`;

    // Curvature of the band, separate from the longitudinal bend around the wrist.
    const band = 'M173 -8 C172 43 168 89 167 127 Q166 143 161 181 L161 630 Q167 671 168 706 C169 746 172 792 173 828 H427 C428 792 431 746 432 706 Q433 671 439 630 V181 Q434 143 433 127 C432 89 428 43 427 -8 Z';
    const lug = 'M173 127 Q167 125 158 130 Q148 134 143 147 L115 211 Q105 233 83 266 L169 249 Q174 164 173 127Z';
    const grad = [
      linear('band', [[0,-.59],[1.1,-.28],[2.1,.06],[3.4,.3],[4.7,.24],[6.9,.095],[11,.036],[30,.076],[60,.011],[82,-.034],[92,-.08],[95.2,-.18],[96.7,-.23],[97.6,.07],[98.8,-.26],[100,-.66]]),
      vert('bend', [[0,-.82,.18],[4,-.8,.02],[10,.92,.055],[16,-.83,.11],[21,-.95,.62],[72,-.93,.65],[80,-.9,.4],[86,-.8,.02],[93,.87,.07],[100,-.81,.23]]),
      vert('rib', [[0,-.75,0],[32,-.8,.075],[43,-.87,.2],[49,-.79,.31],[56,.83,.24],[64,.88,.14],[100,.8,0]]),
      linear('ear', [[0,'#42413f'],[5,'#a7abb0'],[10,'#e4e5df'],[20,'#f8f8f6'],[34,'#b7b8ba'],[41,'#797c7e'],[52,'#545559'],[65,'#77797b'],[90,'#dad8d4'],[100,'#4e4c4a']],.15,.2,.99,.64),
      linear('lugEdge', [[0,'#fff'],[29,'#dadcdb'],[44,'#acaeae'],[61,'#fefefc'],[73,'#747679'],[91,'#252424'],[100,'#3a3b3d']],.05,.23,.86,.70),
      linear('lugPlate', [[0,'#3c3d3d'],[22,'#909296'],[43,'#dadad7'],[63,'#f9f6ee'],[78,'#c9c8c6'],[100,'#696866']],.38,0,.8,.75),
      linear('lugShade', [[0,'#ffffff',.47],[35,'#ffffff',0],[60,'#332b23',.09],[94,'#050606',.47],[100,'#141011',.5]],.1,.16,.89,.78),
      linear('outer', [[0,'#5b5b5b'],[7,'#d3d2ce'],[11,'#f3f0e9'],[15,'#5e605e'],[40,'#292827'],[65,'#959490'],[72,'#ebebe9'],[85,'#3f4041'],[98,'#17181a'],[100,'#6a6c6c']],.03,.39,.98,.66),
      // The polished outer edge reflects the softbox and the dark flags in narrower strips.
      linear('chamfer', [[0,'#fcfcfb'],[3,'#e4e5e1'],[12,'#bababa'],[17,'#696b6c'],[20,'#46474a'],[25,'#9c9d9c'],[28,'#fdfdfc'],[34,'#ebeae6'],[38,'#777979'],[42,'#2b2b2b'],[52,'#454444'],[61,'#b6b8b8'],[63,'#fafafa'],[70,'#d3d3d3'],[74,'#757579'],[76,'#535556'],[82,'#9e9f9e'],[90,'#fbfbfa'],[97,'#8a8987'],[100,'#444340']],.092,.216,.911,.784),
      linear('metal', [[0,'#e4e4e2'],[6,'#cfd1d1'],[13,'#a9acac'],[18,'#a4a4a4'],[23,'#d9d9d8'],[28,'#f6f5f1'],[32,'#e5e5e2'],[43,'#a3a5a6'],[53,'#77797c'],[58,'#949799'],[68,'#e6e5e1'],[75,'#fbfaf6'],[82,'#c5c5c1'],[92,'#aaabae'],[100,'#878989']],.186,.11,.82,.884),
      linear('polish', [[0,'#535459'],[9,'#858587'],[17,'#fefefd'],[24,'#e0ddd5'],[32,'#898989'],[36,'#303235'],[47,'#dfdfdd'],[55,'#fff'],[69,'#515051'],[78,'#242526'],[82,'#c6c9ca'],[90,'#fff'],[96,'#ece9e3'],[100,'#a4a7ab']],.22,.09,.78,.91),
      linear('gasket', [[0,'#c3c2be'],[12,'#3f4141'],[34,'#1a1b1e'],[50,'#7c8084'],[59,'#07090b'],[84,'#202224'],[95,'#e7e6e0'],[98,'#66676b'],[100,'#242728']],.12,.832,.87,.165),
      linear('glassEdge', [[0,'#474e56'],[8,'#2a3036'],[18,'#151616'],[29,'#040407'],[41,'#17191c'],[51,'#090a0c'],[78,'#090a0d'],[85,'#262728'],[97,'#111214'],[100,'#030304']],.18,.12,.84,.87),
      radial('turn', [[90,'#111217',0],[93.6,'#19191d',.38],[94.2,'#fff',.23],[95.1,'#fff',0],[98.1,'#333131',0],[99,'#121315',.19],[99.6,'#fff',.32],[100,'#fff',.1]]),
      vert('knob', [[0,'#3f403e'],[4,'#e4e5e2'],[10,'#fdfcf8'],[17,'#9a9c9c'],[25,'#5c5f61'],[40,'#bfc0bf'],[48,'#fffefc'],[57,'#e8e8e5'],[72,'#a1a3a6'],[82,'#6b6c6b'],[94,'#4b4845'],[100,'#1b1d1d']]),
      vert('seal', [[0,'#7c3414'],[19,'#fd9e5a'],[30,'#f76f22'],[53,'#ff9e49'],[72,'#eb570d'],[95,'#77351d'],[100,'#5f2b16']]),
      linear('teeth', [[0,'#4c4e51'],[11,'#d6d7d7'],[26,'#fff'],[42,'#fff'],[61,'#bebfbd'],[78,'#7e8082'],[90,'#5d6061'],[100,'#27282a']]),
      vert('button', [[0,'#434340'],[7,'#a2a19f'],[14,'#e8e8e8'],[23,'#ededed'],[35,'#c4c5c6'],[60,'#aaabae'],[78,'#989a99'],[89,'#dadad8'],[95,'#82817f'],[100,'#373633']]),
      blur('soft', 9), blur('tight', 2.7),
      `<filter id="${uid}noise" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency=".83" numOctaves="3" stitchTiles="stitch"/>
        <feColorMatrix type="saturate" values="0"/>
      </filter>
      <pattern id="${uid}grain" width="110" height="110" patternUnits="userSpaceOnUse">
        <rect width="110" height="110" filter="${p('noise')}"/>
      </pattern>
      <clipPath id="${uid}strap"><path d="${band}"/></clipPath>
      <path id="${uid}lug" d="${lug}"/>
      <path id="${uid}flex" d="M166 -11 Q300 -8 434 -11 V11 Q300 14 166 11Z" fill="${p('rib')}"/>
      <path id="${uid}crease" d="M168 -.5 Q300 2.5 432 -.5" fill="none" stroke="${tone(-.8)}" stroke-width=".65" opacity=".29"/>`
    ].join('');
    function ear(right, lower) {
      const tr = `translate(${right?600:0} ${lower?820:0}) scale(${right?-1:1} ${lower?-1:1})`;
      return `<g transform="${tr}">
        ${use('lug', `transform="translate(${right?-2:2} ${lower?-3:3})" fill="#100d0b" opacity=".47" filter="${p('tight')}"`)}
        ${use('lug', 'fill="#424442" stroke="#292a2d" stroke-width=".95"')}
        <path d="M171 128 Q161 127 151 135 Q147 139 143 149 L116 212 Q106 234 84 266 L169 249Z" fill="${p('ear')}"/>
        <path d="M171 128.2 L171.5 204 99 260 Q121 222 143 167 Q152 140 161 133 Q166 129 171 128.2" fill="${p('lugPlate')}"/>
        <path d="M153 135 Q162 127 171 128.2 Q160 132 154 143 Q146 162 132 190 L119 216 Q136 170 146 145 Q149 138 153 135Z" fill="${p('lugEdge')}"/>
        <path d="M142 155 Q151 126 171.5 128.2 L172.7 188" fill="none" stroke="#fffef8" stroke-width="1.05" opacity=".86"/>
        <path d="M170 129 L166.6 188 176 196 173.8 131Z" fill="#222223" opacity=".45"/>
        ${use('lug',`fill="${p('grain')}" opacity=".24"`)}
        ${use('lug',`fill="${p('lugShade')}" opacity="${right && lower ? .74 : right || lower ? .33 : .11}"`)}
      </g>`;
    }
    const strap = `<path d="${band}" fill="#160d0a" opacity=".2" transform="translate(3 8)" filter="${p('soft')}"/>
      <g clip-path="${p('strap')}">
        <path d="${band}" fill="${p('band')}"/>
        ${[7,62,116,164,656,704,758,813].map(y=>`<g transform="translate(0 ${y})">${use('flex')}${use('crease')}</g>`).join('')}
        ${rect(156,-4,288,828,0,'bend')}
        ${rect(156,-4,288,828,0,'grain','opacity=".115"')}
        ${disk(266,'#130a02',`transform="translate(0 8)" opacity=".5" filter="${p('soft')}"`)}
        ${disk(263,'#120900',`opacity=".68" filter="${p('tight')}"`)}
      </g>`;
    // The crown's knurl is projected around a cylinder. Teeth bunch up at the silhouette.
    let teeth = '';
    for (let i=-13;i<=13;i++) {
      const a = i*Math.PI/27, y = +(29.7*Math.sin(a)).toFixed(2);
      const height = +(3.32*Math.cos(a)).toFixed(2);
      teeth += `<g transform="translate(0 ${y}) scale(1 ${height})">
        <path d="M15 .48V-.4L16.3 -.48H30L31.3 -.31V.43Z" fill="#121416" opacity=".74"/>
        <path d="M15 -.39L16 -.46H30L31.2 -.29V.28H15Z" fill="${p('teeth')}" opacity=".61"/>
        <path d="M15.8 -.4H30.3L31.2 -.25" fill="none" stroke="#fff" opacity=".74" stroke-width=".13"/>
      </g>`;
    }
    const crown = `<g transform="translate(300 410) rotate(-29) translate(254 0)">
        ${rect(2,-27,33,61,5,'#000',`opacity=".28" filter="${p('tight')}"`)}
        ${rect(-4,-31,16,62,4,'#27282a')}
        ${rect(-3,-30,14,60,4,'knob')}
        ${rect(10,-26,6,52,1.4,'#171714')}
        ${rect(11,-28,3.8,56,.95,'seal')}
        ${rect(14,-30,19,60,2,'knob')}
        ${teeth}
        ${rect(14.2,-29.6,18.6,59.2,1.5,'knob','opacity=".34"')}
        ${rect(31,-29,2.5,58,1.2,'knob')}
        ${rect(33.1,-26,.8,52,.4,'#777878')}
      </g>
      <g transform="translate(300 410) rotate(25) translate(252 0)">
        ${rect(0,-32,25,69,10,'#070707',`opacity=".3" filter="${p('tight')}"`)}
        ${rect(-3,-36,18,72,8,'#262629')}
        ${rect(3,-34,14,68,6,'knob')}
        ${rect(10,-32.8,9,65.6,4.5,'button')}
        ${rect(16.8,-29,.9,57,.44,'#ffffff','opacity=".72"')}
      </g>`;
    let brush = '', ticks = '';
    for(let i=0;i<22;i++) {
      const alpha = .042 + .072 * Math.abs(Math.sin(i*1.07));
      brush += ring((246.8+.49*i).toFixed(2), i%2?'#fff':'#1b2732', .31, alpha.toFixed(3));
    }
    for(let i=0;i<60;i++) {
      const main = i%5===0;
      ticks += `<path transform="rotate(${i*6} 300 410)" d="M300 169.3v${main?4.55:2.35}"
         stroke="${main?'#ff9257':'#d5dadb'}" stroke-width="${main?1.45:.85}" opacity="${main ? .86 : .53}"/>`;
    }
    const caseMetal = `
      ${disk(262,'outer')}
      ${disk(261.2,'chamfer')}
      ${ring(260.5,'#fefefe',.6,.5)}
      ${ring(258.5,'outer',.8,.78)}
      ${disk(257.85,'metal')}
      ${disk(257.8,'grain','opacity=".25"')}
      ${brush}
      ${disk(262,'turn')}
      ${ring(247.45,'#f8fafb',.64,.6)}
      ${disk(246.95,'polish')}
      ${ring(245.1,'outer',.9,.8)}
      ${disk(244.6,'gasket')}
      ${disk(243.3,'#080a0b')}
      ${disk(242.55,'glassEdge')}
      ${ring(242.35,'polish',.54,.52)}
      ${ticks}
      ${disk(235.35,'#040506')}
      ${ring(235,'#404143',.45,.43)}
      ${disk(234.55,'#020203')}`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 820" overflow="hidden" style="display:block;width:100%;height:100%" aria-hidden="true" focusable="false">
      <defs>${grad}</defs>
      ${disk(261,'#1c1712',`transform="translate(4 11)" opacity=".24" filter="${p('soft')}"`)}
      ${strap}
      ${ear(false,false)}${ear(true,false)}${ear(false,true)}${ear(true,true)}
      ${crown}
      ${caseMetal}
    </svg>`;
  };
})();
