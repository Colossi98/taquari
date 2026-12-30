/* Mapa 3D de Lajeado: imagem aérea, prédios, árvores, busca, rotas, modo rua e chuva por radar */
(() => {
'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = (v, d = 1) => (+v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const LOW = matchMedia('(max-width:900px)').matches || (navigator.hardwareConcurrency || 8) <= 4;
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const SUN = new THREE.Vector3(-0.492, 0.643, -0.587).normalize(); // mesma direção do sol na foto aérea (sombras para sudeste)
const FOGC = new THREE.Color(0xc9d6de), FOGD = 1 / 7000;
const UBPAL = [-10,6512985,-9,6710106,-8,6907484,-7,7104605,-6,7301983,-5,7499361,-4,7696482,-3,7893860,-2,8156517,-1,8353895,0,8551273,1,8748394,2,8945772,3,9142893,4,9340271,5,9603185,6,10392437,7,11181689,8,11970942,9,12760194,10,13549703,11,13812875,12,14076047,13,14339219,14,14602391,15,8969710,16,7131627,17,5359080,18,3586789,19,1814242,20,41952,21,39637,22,37322,23,35007,24,32692,25,30634,26,28835,27,27036,28,25237,29,23438,30,21896,31,20864,32,20088,33,19056,34,18280,35,16772608,36,16769024,37,16765440,38,16762112,39,16758528,40,16755200,41,16752384,42,16749824,43,16747264,44,16744704,45,16729088,46,15873536,47,15083520,48,14228224,49,13438208,50,12648448,51,11010048,52,9371648,53,7733248,54,6094848,55,16755455,56,16752639,57,16750079,58,16747519,59,16744959,60,16742399,61,16739583,62,16737023,63,16734463,64,16731903,65,16777215,66,16777215,67,16777215,68,16777215,69,16777215,70,16777215,71,16777215,72,16777215,73,16777215,74,16777215,75,65280,76,65280,77,65280,78,65280,79,65280,80,65280,-9,13565951,-8,13500415,-7,13434879,-6,13369343,-5,13369343,-4,13303807,-3,13238271,-2,13172735,-1,13107199,0,13107199,1,13041663,2,12976127,3,12910591,4,12845055,5,12845055,6,12779519,7,12713983,8,12648447,9,12582911,10,12582911,11,12122367,12,11727615,13,11267071,14,10872319,15,10477567,16,10017023,17,9622271,18,9161727,19,8766975,20,8372223,21,7911679,22,7516927,23,7056383,24,6661631,25,6266879,26,6003711,27,5806335,28,5608959,29,5411583,30,5214207,31,4951039,32,4753663,33,4556287,34,4358911,35,4161535,36,3898367,37,3700991,38,3503615,39,3306239,40,3108863,41,2845695,42,2648319,43,2450943,44,2253567,45,2056191,46,1793023,47,1595647,48,1398271,49,1200895,50,1003519,51,805887,52,608511,53,411135,54,148223,55,16383,56,15359,57,14591,58,13823,59,13055,60,12287,61,11263,62,10495,63,9727,64,8959,65,8191,66,7167,67,6399,68,5631,69,4863,70,4095,71,3327,72,2559,73,1791,74,767,75,255,76,255,77,255,78,255,79,255,80,255];

/* ---------- interface ---------- */
const css = `
#mapa{position:relative;grid-row:2;min-height:0;overflow:hidden;background:linear-gradient(180deg,#7fa9c9 0%,#b7cfdf 38%,#d6e1e7 62%,#c9d6de 100%);color:#1d2327}
#mapa canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;outline:none}
#mlab{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.ml{position:absolute;transform:translate(-50%,-50%);white-space:nowrap;font:600 12px Barlow,system-ui,sans-serif;color:#fff;text-shadow:0 0 3px #000,0 0 6px rgba(0,0,0,.8);pointer-events:none}
.ml.st{font-weight:500;color:#fff8e6;font-size:12px;letter-spacing:.2px}
.ml.br{font:700 14px "Barlow Condensed",sans-serif;text-transform:uppercase;letter-spacing:1.5px;color:#fff;opacity:.92}
.ml.city{font:700 20px "Barlow Condensed",sans-serif;color:#fff}
.ml.poi{transform:translate(-7px,-50%);display:flex;align-items:center;gap:4px;pointer-events:auto;cursor:pointer}
.ml.poi i{width:14px;height:14px;border-radius:50%;border:2px solid #fff;box-shadow:0 1px 3px rgba(0,0,0,.6);flex:none}
.ml.pin{transform:translate(-50%,-100%);font-size:0}
.ml.pin b{display:block;width:26px;height:26px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:#ea4335;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.5)}
.ml.pin.s b{background:#1a73e8}
.mbox{position:absolute;background:#fff;color:#1d2327;border-radius:12px;box-shadow:0 2px 10px rgba(0,0,0,.28)}
#msearch{left:12px;top:12px;width:min(400px,calc(100% - 24px));z-index:4;display:flex;align-items:center;padding:0 6px 0 14px;min-height:48px}
#msearch input{flex:1;border:0;outline:0;font:16px Barlow,sans-serif;background:none;color:#1d2327;min-height:46px}
#msearch button{background:none;border:0;min-width:40px;min-height:40px;font-size:18px;color:#5f6368;border-radius:50%}
#msug{left:12px;top:64px;width:min(400px,calc(100% - 24px));z-index:5;max-height:min(60vh,420px);overflow:auto;padding:4px 0}
#msug button{display:flex;gap:10px;width:100%;text-align:left;background:none;border:0;padding:9px 14px;min-height:48px;align-items:center;color:#1d2327}
#msug button:hover,#msug button.on{background:#f1f3f4}
#msug small{display:block;color:#5f6368;font-size:13px}
#msug .ic{width:28px;height:28px;border-radius:50%;flex:none;display:grid;place-items:center;color:#fff;font-size:13px}
#mcard{left:12px;top:72px;width:min(400px,calc(100% - 24px));z-index:3;max-height:calc(100% - 160px);overflow:auto;padding:16px 16px 12px}
#mcard h2{font:700 24px/1.1 "Barlow Condensed",sans-serif;margin:0 30px 2px 0;color:#1d2327}
#mcard .sub{color:#5f6368;font-size:14px;margin:0 0 10px}
#mcard .x{position:absolute;right:8px;top:8px;background:none;border:0;font-size:20px;min-width:40px;min-height:40px;color:#5f6368;border-radius:50%}
#mcard .acts{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0 12px}
#mcard .acts button{border:1px solid #dadce0;background:#fff;color:#1a73e8;border-radius:20px;padding:6px 14px;min-height:40px;font-weight:600}
#mcard .acts button.pri{background:#1a73e8;color:#fff;border-color:#1a73e8}
#mcard .row{display:flex;gap:10px;padding:7px 0;border-top:1px solid #eceff1;font-size:14px;align-items:baseline}
#mcard .row span:first-child{color:#5f6368;min-width:92px}
.fl{border-radius:10px;padding:10px 12px;margin:6px 0 4px;font-size:15px;line-height:1.35}
.fl b{font-family:"Barlow Condensed",sans-serif;font-size:19px}
.fl.ok{background:#e6f4ea;color:#14532d}.fl.at{background:#fef7e0;color:#7a4b00}.fl.bad{background:#fce8e6;color:#8c1d18}
.prec{font-size:13px;line-height:1.35;color:#3c4043;background:#f1f3f4;border-radius:8px;padding:7px 10px;margin:6px 0}.prec b{font-family:inherit;font-size:13px}.prec.warn{background:#fef7e0;color:#7a4b00}
.fdays{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:6px 0}
.fdays div{border-radius:8px;padding:6px 8px;font-size:13px;background:#f1f3f4;text-align:center}
.fdays div b{display:block;font:700 16px "Barlow Condensed",sans-serif}
.fdays .wet{background:#fce8e6;color:#8c1d18}.fdays .dry{background:#e6f4ea;color:#14532d}
#mctrl{position:absolute;right:12px;top:12px;z-index:3;display:flex;flex-direction:column;gap:8px}
#mctrl button,#mlayers button{background:#fff;border:0;min-width:44px;min-height:44px;border-radius:10px;box-shadow:0 2px 8px rgba(0,0,0,.25);font-size:18px;color:#3c4043}
#mctrl .grp{display:flex;flex-direction:column;border-radius:10px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,.25)}
#mctrl .grp button{box-shadow:none;border-radius:0;border-bottom:1px solid #eee}
#mcomp{font-size:20px!important}
#mcomp i{display:inline-block;font-style:normal;line-height:0}
#mlayers{position:absolute;right:66px;top:12px;z-index:4;padding:10px 12px;display:grid;gap:4px;font-size:14px;min-width:210px}
#mlayers label{display:flex;gap:8px;align-items:center;min-height:32px;cursor:pointer}
#mlayers h4{margin:2px 0 4px;font:700 15px "Barlow Condensed",sans-serif}
#mlevel{left:12px;bottom:28px;z-index:3;padding:10px 12px;width:min(400px,calc(100% - 24px))}
#mlevel .top{display:flex;justify-content:space-between;align-items:baseline;gap:8px}
#mlevel .top b{font:700 22px "Barlow Condensed",sans-serif}
#mlevel .seg{display:flex;gap:4px;margin:6px 0}
#mlevel .seg button{flex:1;border:1px solid #dadce0;background:#fff;border-radius:8px;min-height:36px;font-size:14px;color:#3c4043}
#mlevel .seg button[aria-pressed=true]{background:#1a73e8;color:#fff;border-color:#1a73e8}
#mlevel input{width:100%;accent-color:#1a73e8}
#mlevel small{color:#5f6368;font-size:12px}
#mchip{right:66px;top:12px;z-index:3;border:0;padding:0 14px;min-height:44px;font:600 14px Barlow,sans-serif;color:#1d2327;display:flex;align-items:center;gap:6px;cursor:pointer}
#mchip i{font-style:normal;font-size:17px}
#mbasin{right:12px;top:66px;z-index:5;width:min(560px,calc(100% - 24px));max-height:calc(100% - 90px);overflow:auto;padding:0 0 10px}
#mbasin .hd{display:flex;align-items:center;padding:10px 8px 6px 14px}#mbasin .hd b{flex:1;font:700 18px "Barlow Condensed",sans-serif}
#mbasin .hd button{background:none;border:0;font-size:18px;min-width:40px;min-height:40px;color:#5f6368;border-radius:50%}
#mbasin .seg,#mlevel .seg{display:flex;gap:4px;margin:6px 0}#mbasin .seg{padding:0 12px}
#mbasin .seg button{flex:1;border:1px solid #dadce0;background:#fff;border-radius:8px;min-height:36px;font-size:13px;color:#3c4043}
#mbasin .seg button[aria-pressed=true]{background:#1a73e8;color:#fff;border-color:#1a73e8}
#mbasin canvas{position:static;display:block;width:100%;height:auto;background:#26333a}
#mbasin .bl{display:flex;flex-wrap:wrap;gap:4px 10px;padding:6px 12px 0;font-size:12px;color:#3c4043}#mbasin .bl i{display:inline-block;width:12px;height:12px;border-radius:3px;vertical-align:-1px;margin-right:4px}
#mbasin .st{padding:6px 12px 0;font-size:13px;color:#3c4043}#mbasin .st table{width:100%;border-collapse:collapse}#mbasin .st td{padding:4px 0;border-top:1px solid #eceff1}#mbasin .st td.n{text-align:right;font-variant-numeric:tabular-nums}
#msim{margin-top:6px;border-top:1px solid #eceff1;padding-top:6px}
#msim .slab{font-size:13px;font-weight:600;color:#3c4043}#msim .hint{font-weight:400;color:#5f6368}
#msim .chips{display:flex;flex-wrap:nowrap;gap:6px;overflow-x:auto;overflow-y:hidden;padding:6px 0 8px;scrollbar-width:thin}
#msim .chips button{flex:none;border:1px solid #dadce0;background:#fff;border-radius:16px;min-height:34px;padding:0 12px;font-size:13px;color:#3c4043;white-space:nowrap}
#msim .chips button[aria-pressed=true]{background:#e8f0fe;border-color:#1a73e8;color:#1a73e8;font-weight:600}
#msim .row2{display:flex;justify-content:space-between;font-size:13px;color:#3c4043;margin-top:4px}#msim .row2 b{font:700 16px "Barlow Condensed",sans-serif}
#msim input[type=range]{width:100%;accent-color:#1a73e8}
#mlevel .seg.sm button{min-height:32px;font-size:12px}
#msim .res{border-radius:10px;padding:8px 10px;margin:6px 0;font-size:13.5px;line-height:1.35;background:#f1f3f4}
#msim .res b.big{display:block;font:700 19px "Barlow Condensed",sans-serif}
#msim .res .k{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;margin-top:6px}#msim .res .k span{background:#fff;border-radius:6px;padding:4px 6px;font-size:12px;text-align:center}#msim .res .k b{display:block;font:700 14px "Barlow Condensed",sans-serif}
#msim .tl{display:flex;align-items:center;gap:8px}#msim .tl button{border:0;background:#1a73e8;color:#fff;border-radius:50%;min-width:38px;min-height:38px;font-size:14px}#msim .tl input{flex:1}#msim .tl span{font-size:13px;min-width:92px;text-align:right;color:#3c4043}
#msc{position:static!important;display:block;width:100%!important;height:72px!important;margin-top:4px}
#mlevel{max-height:calc(100% - 90px);overflow:auto}
#mroute{left:12px;top:72px;width:min(400px,calc(100% - 24px));z-index:3;padding:14px 16px;max-height:calc(100% - 160px);overflow:auto}
#mroute h3{margin:0 0 8px;font:700 21px "Barlow Condensed",sans-serif}
#mroute .fld{display:flex;gap:6px;align-items:center;margin:4px 0}
#mroute .fld i{width:12px;height:12px;border-radius:50%;flex:none}
#mroute input[type=text]{flex:1;border:1px solid #dadce0;border-radius:8px;padding:8px 10px;min-height:40px;font:15px Barlow,sans-serif;color:#1d2327;background:#fff}
#mroute .modes{display:flex;gap:6px;margin:8px 0}
#mroute .modes button{flex:1;border:1px solid #dadce0;background:#fff;border-radius:18px;min-height:38px;color:#3c4043}
#mroute .modes button[aria-pressed=true]{background:#e8f0fe;border-color:#1a73e8;color:#1a73e8;font-weight:600}
#mroute label{display:flex;gap:8px;align-items:center;font-size:14px;margin:4px 0;min-height:32px}
#mroute .res{margin-top:8px;font-size:14px}
#mroute .res b.big{font:700 26px "Barlow Condensed",sans-serif;color:#188038}
#mroute ol{padding-left:20px;margin:8px 0;font-size:14px}
#mroute ol li{padding:3px 0}
#mroute .warn{background:#fce8e6;color:#8c1d18;border-radius:8px;padding:8px 10px;margin-top:6px}
#mrsug{position:absolute;z-index:6;left:28px;right:16px;max-height:240px;overflow:auto;padding:4px 0}
#mrsug button{display:block;width:100%;text-align:left;background:none;border:0;padding:8px 12px;min-height:40px;color:#1d2327}
#mrsug button:hover{background:#f1f3f4}
#mstreet{left:50%;top:12px;transform:translateX(-50%);z-index:4;padding:6px 8px 6px 14px;display:flex;align-items:center;gap:10px}
#mstreet b{font:700 16px "Barlow Condensed",sans-serif}
#mstph{background:#fff!important;color:#1a73e8!important;border:1px solid #1a73e8!important}
#mlyv{position:absolute;inset:0;z-index:7;background:#111;display:flex;flex-direction:column}#mlyv[hidden]{display:none}#mlyh{display:flex;align-items:center;gap:10px;padding:8px 12px;background:#fff;color:#202124;font-size:14px;box-shadow:0 1px 4px rgba(0,0,0,.25);z-index:2}#mlyh b{font:700 17px "Barlow Condensed",sans-serif}#mlyh span{color:#5f6368;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#mlyh button{background:#1a73e8;color:#fff;border:0;border-radius:18px;min-height:36px;padding:0 14px;font-weight:600}#mlyh button.sec{background:#fff;color:#1a73e8;border:1px solid #dadce0}#mlyc{flex:1;position:relative;min-height:0}#mlyw{position:absolute;left:12px;bottom:12px;z-index:3;background:rgba(255,255,255,.95);border-radius:10px;padding:8px 12px;font-size:14px;max-width:min(420px,calc(100% - 24px));display:none}
#mstreet button{background:#1a73e8;color:#fff;border:0;border-radius:18px;min-height:38px;padding:0 14px;font-weight:600}
#mapa .chev{position:absolute;z-index:3;background:none;border:0;padding:0;min-width:70px;min-height:70px;cursor:pointer;filter:drop-shadow(0 2px 3px rgba(0,0,0,.5))}
#mapa .chev:hover svg path{fill:#d2e3fc}
#mpad{position:absolute;right:16px;bottom:40px;z-index:4;display:grid;grid-template-columns:repeat(3,52px);gap:6px}
#mpad button{min-height:52px;border-radius:12px;border:0;background:rgba(255,255,255,.92);font-size:20px;box-shadow:0 2px 8px rgba(0,0,0,.3);color:#3c4043}
#mload{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:8;padding:16px 22px;text-align:center;min-width:240px}
#mload b{font:700 20px "Barlow Condensed",sans-serif}
#mload .bar{height:6px;background:#e8eaed;border-radius:3px;overflow:hidden;margin-top:10px}
#mload .bar i{display:block;height:100%;width:0;background:#1a73e8;transition:width .2s}
#mmsg{left:50%;bottom:120px;transform:translateX(-50%);z-index:6;padding:10px 16px;font-size:14px;max-width:min(520px,90%)}
#mattr{position:absolute;left:12px;bottom:4px;font-size:10.5px;color:rgba(20,28,32,.78);z-index:2;max-width:calc(100% - 24px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 0 3px rgba(255,255,255,.9)}
#mattr:hover{white-space:normal}
body.mapa nav button[aria-selected=true]:not(#t-mapa){background:none;border-color:var(--line);color:inherit;font-weight:400}
body.mapa main.app,body.mapa #mtop{display:none!important}
@media(max-width:900px){#mapa{height:calc(100dvh - var(--hh,120px));min-height:420px}body.mapa header p{display:none}#mlevel{bottom:22px;width:calc(100% - 24px);padding:8px 10px}#mlevel .seg button{font-size:13px;padding:0 2px}#mchip{right:auto;left:12px;top:68px}#mbasin{top:68px;left:12px;right:12px;width:auto;max-height:calc(100% - 300px)}#mlevel{max-height:62%}#mcard,#mroute{top:auto;bottom:0;left:0;width:100%;max-height:58%;border-radius:16px 16px 0 0;z-index:6}#mctrl{top:68px;bottom:auto}#mctrl .grp,#mtilt{display:none}#mlayers{right:66px;top:68px;bottom:auto}#mpad{bottom:150px}}
`;
const html = `
<canvas id="mgl" tabindex="0" aria-label="Mapa 3D de Lajeado com prédios e imagem aérea"></canvas>
<div id="mlab"></div>
<div class="mbox" id="msearch" role="search"><input id="mq" type="search" placeholder="Pesquise rua, número, lugar ou bairro" aria-label="Pesquisar no mapa" autocomplete="off"><button id="mqx" aria-label="Limpar busca" hidden>✕</button><button id="mrbtn" aria-label="Rotas" title="Rotas">⤴</button></div>
<div class="mbox" id="msug" hidden role="listbox"></div>
<div class="mbox" id="mcard" hidden></div>
<div class="mbox" id="mroute" hidden></div>
<div id="mctrl">
  <button id="mlay" aria-label="Camadas do mapa" title="Camadas">▦</button>
  <button id="mbtnb" aria-label="Bacia: onde está chovendo" title="Bacia: onde chove" style="font-size:20px">🌧</button>
  <div class="grp"><button id="mzin" aria-label="Aproximar">+</button><button id="mzout" aria-label="Afastar">−</button></div>
  <button id="mcomp" aria-label="Apontar para o norte" title="Norte"><i><svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><path d="M11 2 L15 11 L7 11 Z" fill="#ea4335"/><path d="M11 20 L15 11 L7 11 Z" fill="#9aa0a6"/></svg></i></button>
  <button id="mtilt" aria-label="Alternar vista 2D e 3D" title="2D / 3D" style="font-size:14px;font-weight:700">2D</button>
  <button id="mhome" aria-label="Voltar ao centro de Lajeado" title="Centro">⌂</button>
  <button id="mbase" aria-label="Trocar entre satélite e mapa" title="Satélite / Mapa" style="font-size:12px;font-weight:700;line-height:1.1">Mapa</button>
</div>
<div class="mbox" id="mlayers" hidden>
  <h4>Fundo</h4>
  <label><input type="radio" name="lyb" id="ly-sat" checked> Satélite (foto aérea)</label>
  <label><input type="radio" name="lyb" id="ly-map"> Mapa desenhado</label>
  <h4>Mostrar no mapa</h4>
  <label><input type="checkbox" id="ly-b" checked> Prédios 3D</label>
  <label><input type="checkbox" id="ly-t" checked> Árvores</label>
  <label><input type="checkbox" id="ly-c" checked> Carros</label>
  <label><input type="checkbox" id="ly-w" checked> Água do rio</label>
  <label><input type="checkbox" id="ly-n" checked> Nomes de ruas</label>
  <label><input type="checkbox" id="ly-p" checked> Comércios e serviços</label>
  <label><input type="checkbox" id="ly-r" checked> Chuva caindo no mapa</label>
</div>
<div class="mbox" id="mlevel">
  <div class="top"><span id="mlt2">Rio Taquari em Lajeado</span><b id="mlv">—</b></div>
  <div class="seg" id="mlseg"><button data-v="0" aria-pressed="true">Agora</button><button data-v="3" aria-pressed="false">Em 3 dias</button><button data-v="6" aria-pressed="false">Em 6 dias</button><button data-v="sim" aria-pressed="false">Simular</button></div>
  <small id="mlinfo">—</small>
  <div id="msim" hidden>
    <div class="slab">Onde chove <span class="hint">toque em uma ou mais cidades</span></div>
    <div class="chips" id="mscity"></div>
    <div class="row2"><label for="msmm">Quanto chove</label><b id="msmmv">120 mm</b></div>
    <input type="range" id="msmm" min="10" max="400" step="10" value="120" aria-label="Quanto chove, em milímetros">
    <div class="seg sm" id="msdur"><button data-v="6" aria-pressed="false">6 h</button><button data-v="12" aria-pressed="false">12 h</button><button data-v="24" aria-pressed="true">24 h</button><button data-v="48" aria-pressed="false">48 h</button><button data-v="72" aria-pressed="false">72 h</button></div>
    <div class="row2"><label for="msh0">Rio no começo</label><b id="msh0v">13,0 m</b></div>
    <input type="range" id="msh0" min="12.6" max="30" step="0.1" value="13" aria-label="Nível do rio no começo da chuva">
    <div class="res" id="msres"></div>
    <div class="tl"><button id="msplay" aria-label="Reproduzir a subida da água">▶</button><input type="range" id="mst" min="0" max="239" step="1" value="0" aria-label="Horas depois do início da chuva"><span id="mstl">0 h</span></div>
    <canvas id="msc" width="720" height="150" aria-label="Gráfico do nível do rio em Lajeado na simulação"></canvas>
  </div>
</div>
<button class="mbox" id="mchip" hidden aria-label="Abrir mapa da bacia com a chuva"></button>
<div class="mbox" id="mbasin" hidden role="dialog" aria-label="Bacia do Taquari: onde chove">
  <div class="hd"><b>Bacia do Taquari · onde chove</b><button id="mbx" aria-label="Fechar mapa da bacia">✕</button></div>
  <div class="seg" id="mbseg"><button data-v="r" aria-pressed="true">Agora (radar)</button><button data-v="24" aria-pressed="false">Próximas 24 h</button><button data-v="72" aria-pressed="false">Próximos 3 dias</button></div>
  <canvas id="mbc" width="1024" height="594" aria-label="Mapa da bacia com a chuva"></canvas>
  <div class="bl" id="mbl"></div>
  <div class="st" id="mbst"></div>
</div>
<div class="mbox" id="mstreet" hidden><b id="mstn">Nível da rua</b><button id="mstph" hidden>Fotos reais</button><button id="mstx">Sair</button></div>
<div id="mlyv" hidden><div id="mlyh"><b>Fotos da rua</b><span id="mlyi">procurando fotos…</span><button class="sec" id="mly3d">Ver em 3D</button><button id="mlyx">Fechar</button></div><div id="mlyc"></div><div id="mlyw"></div></div>
<div id="mpad" hidden><span></span><button data-k="f" aria-label="Andar para frente">▲</button><span></span><button data-k="l" aria-label="Virar à esquerda">↶</button><button data-k="b" aria-label="Andar para trás">▼</button><button data-k="r" aria-label="Virar à direita">↷</button></div>
<div class="mbox" id="mload"><b>Montando o mapa de Lajeado</b><div id="mlt" style="font-size:13px;color:#5f6368">Relevo e imagem aérea…</div><div class="bar"><i id="mlb"></i></div></div>
<div class="mbox" id="mmsg" hidden></div>
<div id="mattr"><span id="mpow"></span>Imagem: Esri, Vantor (set/2025) · Texturas (asfalto, calçada, grama, terra, telhas, reboco, folhas e casca das árvores): Poly Haven e ambientCG (CC0) · Veículos 3D: Quaternius e Rgsdev (CC0) · Postes, luzes, placas, semáforos, lixeiras, cor das fachadas e alturas corrigidas no Centro e na Montanha: Mapillary (dados ODbL; fotos CC BY-SA) · Mapa desenhado e detalhes das ruas (mão única, faixas, calçamento, faixas de pedestre, semáforos, paradas): © colaboradores do OpenStreetMap (ODbL), Overture Maps Foundation · Prédios: GlobalBuildingAtlas (TU Munique), Google/Microsoft Open Buildings, OpenStreetMap; alturas das torres pela sombra na foto · Lugares, endereços e ruas: Overture Maps Foundation, OpenStreetMap · Relevo: ANADEM (IPH/UFRGS e ANA) · Radar: RainViewer · Previsão: MET Norway · Rio: ANA/SGB</div>
`;

let built = false, active = false;
let R, scene, cam, META, DEM, GA, GB, Gthr, Grel, SEARCH = null, ROADS = null, LIVE = null, HTHR = null, HM = null, LJ = null;
const tiles = new Map(), blocks = new Map();
let farTex = null, level = 13, levelMode = '0', waterOn = true;
const texLoader = new THREE.TextureLoader();
// Imagem licenciada ao vivo (ArcGIS Location Platform) quando o site está hospedado e há chave em config.js
const ESRI_KEY = (window.TAQ_CONFIG && window.TAQ_CONFIG.esriKey) || '';
const LIVE_IMG = location.protocol.startsWith('http') && !/(claude|anthropic|claudeusercontent)/.test(location.hostname) && ESRI_KEY.length > 20;
let liveBad = 0, liveOk = 0;
const esriTile = (z, y, x) => `https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}?token=${encodeURIComponent(ESRI_KEY)}`;
// Monta uma textura com blocos 256 px do nível z; (ox, oy) = deslocamento em px do nível z, sc = escala
function liveCompose(z, tx0, ty0, nx, ny, W, H, ox, oy, sc, partial) {
  return new Promise(res => {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.fillStyle = '#5b6650'; g.fillRect(0, 0, W, H);
    let left = nx * ny, bad = 0, tm = 0; const tex = new THREE.Texture(c); tex.flipY = false; tex.format = THREE.RGBFormat; tex.minFilter = THREE.LinearMipMapLinearFilter;
    const done = () => { tex.needsUpdate = true; res({ tex, bad, n: nx * ny }); };
    const tick = () => { if (partial && !tm) tm = setTimeout(() => { tm = 0; tex.needsUpdate = true; refreshTiles(); }, 400); };
    for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++) {
      const im = new Image(); im.crossOrigin = 'anonymous'; im.decoding = 'async';
      im.onload = () => { g.drawImage(im, ((tx0 + a) * 256 - ox) * sc, ((ty0 + b) * 256 - oy) * sc, 256 * sc + .5, 256 * sc + .5); liveOk++; tick(); if (--left === 0) done(); };
      im.onerror = () => { bad++; liveBad++; if (--left === 0) done(); };
      im.src = esriTile(z, ty0 + b, tx0 + a);
    }
  });
}
function liveFar() {  // grade inteira (mesma área do mt_far) com blocos z15, escala 2/3
  const ox = 23853472 / 8, oy = 39289424 / 8, Wz = 873 * 4, Hz = 1070 * 4, sc = 2 / 3;
  const tx0 = Math.floor(ox / 256), ty0 = Math.floor(oy / 256), nx = Math.ceil((ox + Wz) / 256) - tx0, ny = Math.ceil((oy + Hz) / 256) - ty0;
  const p = liveCompose(15, tx0, ty0, nx, ny, Math.round(Wz * sc), Math.round(Hz * sc), ox, oy, sc, true);
  return Promise.race([p, new Promise(r => setTimeout(() => r(null), 9000))]).then(v => v || p);
}

function boot() {
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const sec = document.createElement('section'); sec.id = 'mapa'; sec.hidden = true; sec.innerHTML = html;
  document.querySelector('.shell').appendChild(sec);
  const btn = document.createElement('button'); btn.setAttribute('role', 'tab'); btn.id = 't-mapa'; btn.setAttribute('aria-selected', 'false'); btn.textContent = 'Mapa';
  const nav = document.querySelector('header nav'); nav.insertBefore(btn, nav.firstChild);
  btn.addEventListener('click', open);
  ['t-prev', 't-sim', 't-metodo'].forEach(id => $(id).addEventListener('click', close, true));
  const hd = window.claude?.hot?.data; if (!hd || hd.mapa !== false) setTimeout(open, 30);
}
function setHH() { const h = document.querySelector('header').offsetHeight; document.documentElement.style.setProperty('--hh', h + 'px'); }
function open() {
  document.body.classList.add('mapa'); $('mapa').hidden = false; setHH(); active = true;
  ['t-prev', 't-sim', 't-metodo'].forEach(id => $(id).setAttribute('aria-selected', 'false')); $('t-mapa').setAttribute('aria-selected', 'true');
  if (!open.obs) { open.obs = new MutationObserver(() => { if (active) ['t-prev', 't-sim', 't-metodo'].forEach(id => { const b = $(id); if (b && b.getAttribute('aria-selected') === 'true') b.setAttribute('aria-selected', 'false'); }); }); ['t-prev', 't-sim', 't-metodo'].forEach(id => $(id) && open.obs.observe($(id), { attributes: true, attributeFilter: ['aria-selected'] })); }
  if (!built) { built = true; init().catch(e => { console.error(e); $('mlt').textContent = 'Não foi possível montar o mapa. Recarregue a página.'; }); }
  else { resize(); last = performance.now(); requestAnimationFrame(loop); }
  window.TAQ_MAPA_OPEN = true;
}
function close() {
  if (!active) return; active = false; document.body.classList.remove('mapa'); $('mapa').hidden = true; $('t-mapa').setAttribute('aria-selected', 'false'); window.TAQ_MAPA_OPEN = false;
  if (street) exitStreet();
}

/* ---------- utilidades de dados ---------- */
const loadJSON = f => fetch(f).then(r => { if (!r.ok) throw new Error(f); return r.json(); });
const loadImg = f => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error(f)); im.src = f; });
function px(im) { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); return x.getImageData(0, 0, im.width, im.height).data; }
function prog(f, t) { $('mlb').style.width = Math.round(f * 100) + '%'; if (t) $('mlt').textContent = t; }
let G = null; // grade do relevo
function gij(x, z) { return [(x - G.x0) / G.px - 0.5, (z - G.z0) / G.px - 0.5]; }
function sampleGrid(A, x, z) {
  let [u, v] = gij(x, z); u = cl(u, 0, G.W - 1.001); v = cl(v, 0, G.H - 1.001);
  const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, k = j * G.W + i;
  return (A[k] * (1 - fu) + A[k + 1] * fu) * (1 - fv) + (A[k + G.W] * (1 - fu) + A[k + G.W + 1] * fu) * fv;
}
const hAt = (x, z) => sampleGrid(DEM, x, z);
// Cota de inundação no ponto: grade de 4 m dos mapas oficiais (IPH/UFRGS) em Lajeado; fora dela, grade de 16,6 m
function thrAt(x, z) {
  const ue = (x - G.x0) / G.px, ve = (z - G.z0) / G.px;
  if (HTHR) { const u = ue * HM.s - .5 - HM.c0, v = ve * HM.s - .5 - HM.r0;
    if (u >= 0 && v >= 0 && u < HM.W - 1 && v < HM.H - 1) { const a = u | 0, b = v | 0, k = b * HM.W + a, q00 = HTHR[k], q10 = HTHR[k + 1], q01 = HTHR[k + HM.W], q11 = HTHR[k + HM.W + 1];
      if (q00 > 0 && q10 > 0 && q01 > 0 && q11 > 0) { const fu = u - a, fv = v - b; return (q00 * (1 - fu) + q10 * fu) * (1 - fv) + (q01 * (1 - fu) + q11 * fu) * fv; } } }
  const k = cl(Math.floor(ve), 0, G.H - 1) * G.W + cl(Math.floor(ue), 0, G.W - 1); return Gthr[k];
}
function inLajeado(x, z) { if (!LJ) return false; let c = false; for (let i = 0, j = LJ.length - 1; i < LJ.length; j = i++) { const [xi, zi] = LJ[i], [xj, zj] = LJ[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; }
function relAt(x, z) { const k = cl(Math.floor((z - G.z0) / G.px), 0, G.H - 1) * G.W + cl(Math.floor((x - G.x0) / G.px), 0, G.W - 1); return Grel[k]; }
function inDomain(x, z) { return x > G.x0 + 40 && z > G.z0 + 40 && x < G.x0 + G.W * G.px - 40 && z < G.z0 + G.H * G.px - 40; }
const ll2m = (lon, lat) => { const N = 2 ** 18 * 256, X = (lon + 180) / 360 * N, Y = (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * N; return [(X - X0m) * META.mpp, (Y - Y0m) * META.mpp]; };
let X0m = 0, Y0m = 0;

/* ---------- shaders ---------- */
/* bowls da Pista de Skate Negretti (contorno lido da foto aérea; profundidades estimadas pelos vídeos). O terreno some dentro deles. */
const BOWLS = [
  { a: [16.3, -125, 9.8], b: [7, -125.5, 7.3], k: 4, D: 2.7, R: 2.4, sh: [3.5, -125.5, 5.5], shIn: 1, Dsh: 1.4, W2: 1.6 }, // bowl grande: fundo redondo a leste, rasa a oeste com a curva em S
  { a: [6.5, -96, 9], b: [0.5, -100, 5], k: 3, D: 2.4, R: 2.1, sh: [0.8, -100.2, 4.2], shIn: -1, Dsh: 1.7, W2: 1.4 } ]; // bowl sul: bolso mais fundo no canto noroeste
const smx = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * .25; };
function bowlS(B, x, z) { return smx(B.a[2] - Math.hypot(x - B.a[0], z - B.a[1]), B.b[2] - Math.hypot(x - B.b[0], z - B.b[1]), B.k); }
function bowlY(B, x, z) { const s = bowlS(B, x, z); if (s <= 0) return 0; const V = B.D - B.R, e = .07; let yw; if (s < e) yw = -V * s / e; else { const t = s - e; yw = t < B.R ? -V - Math.sqrt(Math.max(0, B.R * B.R - (B.R - t) * (B.R - t))) : -B.D; }
  const si = B.shIn * (B.sh[2] - Math.hypot(x - B.sh[0], z - B.sh[1])), t2 = Math.min(Math.max(-si, 0) / B.W2, 1), ys = -B.Dsh - (B.D - B.Dsh) * (1 - Math.cos(Math.PI * t2)) / 2; return Math.min(0, smx(yw, ys, .5)); }
const glf = v => (+v).toFixed(3);
const BOWLGL = `float smx(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return max(a,b)+h*h*k*.25; }
bool inBowl(vec2 p){ ${BOWLS.map(B => `if(smx(${glf(B.a[2])}-length(p-vec2(${glf(B.a[0])},${glf(B.a[1])})),${glf(B.b[2])}-length(p-vec2(${glf(B.b[0])},${glf(B.b[1])})),${glf(B.k)})>-.03) return true;`).join(' ')} return false; }`;
const FOGF = `float fogF(float d){ return 1.0-exp(-fogD*fogD*d*d); }`;
const LIGHT = `uniform sampler2D sMap; uniform mat4 sM; uniform float sOn; uniform vec2 sTex;
float shadowAt(vec3 wp, vec3 n){ if(sOn<.5) return 1.; vec4 p=sM*vec4(wp+n*.3,1.); vec3 q=p.xyz/p.w; if(q.x<.001||q.x>.999||q.y<.001||q.y>.999||q.z>.999) return 1.;
 vec2 o=1./sTex; float s=0.; float z=q.z-.00012;
#ifdef SH5
 s=step(z,texture2D(sMap,q.xy).r)*2.+step(z,texture2D(sMap,q.xy+vec2(o.x*1.3,o.y*.5)).r)+step(z,texture2D(sMap,q.xy+vec2(-o.x*.5,o.y*1.3)).r)+step(z,texture2D(sMap,q.xy+vec2(-o.x*1.3,-o.y*.5)).r)+step(z,texture2D(sMap,q.xy+vec2(o.x*.5,-o.y*1.3)).r); s/=6.;
#else
 for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++){ s+=step(z,texture2D(sMap,q.xy+vec2(float(i),float(j))*o*1.2).r); }
 s/=9.;
#endif
 vec2 e=min(q.xy,1.-q.xy); return mix(1.,s,smoothstep(0.,.08,min(e.x,e.y))); }
vec3 amb(vec3 n){ return mix(vec3(.47,.44,.40),vec3(.60,.67,.78),n.y*.5+.5); }
const vec3 SUNC=vec3(1.04,.97,.86);
vec3 grade(vec3 c){ c=max(c,0.); float l=dot(c,vec3(.299,.587,.114)); c=mix(vec3(l),c,1.14); c=(c-.5)*1.07+.5; c=c*1.06+.01; return clamp(c,0.,1.); }`;
/* texturas de detalhe inventadas (geradas aqui no navegador, sem foto): R grama, G copa de árvore, B terra, A asfalto/concreto.
   A foto de satélite dá a cor; estas dão o detalhe fino que a foto (0,5 m por pixel) não tem. */
const DTEX = { value: null };
function makeDetailTex() {
  const N = LOW ? 256 : 512, sc = N / 512, rnd = (() => { let a = 1234567; return () => ((a = (a * 1103515245 + 12345) >>> 0) / 4294967296); })();
  const layer = draw => { const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); g.fillStyle = '#808080'; g.fillRect(0, 0, N, N);
    for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { g.save(); g.translate(ox, oy); draw(g, ox === 0 && oy === 0); g.restore(); } return g.getImageData(0, 0, N, N).data; };
  const rs = n => { const a = []; for (let i = 0; i < n; i++) a.push([rnd(), rnd(), rnd(), rnd(), rnd()]); return a; };
  const grassP = rs(14000 * sc * sc), leafP = rs(900 * sc * sc), soilP = rs(9000 * sc * sc), asphP = rs(22000 * sc * sc);
  const grass = layer(g => { for (const [x, y, a, l, w] of grassP) { const L = (3 + w * 6) * sc, an = a * 6.283, v = 60 + l * 150 | 0; g.strokeStyle = `rgba(${v},${v},${v},.55)`; g.lineWidth = (.8 + w) * sc; g.beginPath(); g.moveTo(x * N, y * N); g.lineTo(x * N + Math.cos(an) * L, y * N + Math.sin(an) * L); g.stroke(); } });
  const leaf = layer(g => { for (const [x, y, r, l, w] of leafP) { const rad = (5 + r * 16) * sc, cx = x * N, cy = y * N; const gr = g.createRadialGradient(cx - rad * .3, cy - rad * .3, rad * .1, cx, cy, rad); const v = 120 + l * 90 | 0; gr.addColorStop(0, `rgba(${v + 40},${v + 40},${v + 40},.9)`); gr.addColorStop(.7, `rgba(${v - 30},${v - 30},${v - 30},.8)`); gr.addColorStop(1, 'rgba(25,25,25,.0)'); g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, rad, 0, 6.283); g.fill();
      for (let k = 0; k < 6; k++) { const a = w * 6.283 + k, d = rad * (.3 + .6 * ((k * 37 % 10) / 10)); g.fillStyle = `rgba(${v + 60},${v + 60},${v + 60},.35)`; g.fillRect(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 2 * sc, 2 * sc); } } });
  const soil = layer(g => { for (const [x, y, r, l] of soilP) { const v = 50 + l * 160 | 0, rad = (.6 + r * r * 3.2) * sc; g.fillStyle = `rgba(${v},${v},${v},.6)`; g.beginPath(); g.arc(x * N, y * N, rad, 0, 6.283); g.fill(); } });
  const asph = layer(g => { for (const [x, y, r, l] of asphP) { const v = 85 + l * 90 | 0, rad = (.5 + r * r * 1.3) * sc; g.fillStyle = `rgba(${v},${v},${v},.5)`; g.beginPath(); g.arc(x * N, y * N, rad, 0, 6.283); g.fill(); } });
  const d = new Uint8Array(N * N * 4); for (let i = 0; i < N * N; i++) { d[i * 4] = grass[i * 4]; d[i * 4 + 1] = leaf[i * 4]; d[i * 4 + 2] = soil[i * 4]; d[i * 4 + 3] = asph[i * 4]; }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipMapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = Math.min(LOW ? 2 : 8, R.capabilities.getMaxAnisotropy()); t.needsUpdate = true; DTEX.value = t;
}
const SU = { sMap: { value: null }, sM: { value: new THREE.Matrix4() }, sOn: { value: 0 }, sTex: { value: new THREE.Vector2(1, 1) } };
/* texturas fotográficas de uso livre (CC0, Poly Haven e ambientCG): asfalto, calçadas, grama, terra, concreto, telha, fibrocimento, zinco e reboco.
   Enquanto o arquivo não chega, cada uma vale a sua cor média (1 pixel). */
const TXDEF = { asph: ['tx_asphalt', [69, 70, 70]], macro: ['tx_macro', [127, 127, 127]], walk: ['tx_walk', [134, 123, 111]], walk2: ['tx_walk2', [121, 120, 121]], grass: ['tx_grass', [96, 109, 48]], soil: ['tx_soil', [115, 91, 62]],
  conc: ['tx_concrete', [106, 99, 88]], tile: ['tx_rooftile', [145, 80, 43]], fibro: ['tx_fibro', [116, 107, 100]], metal: ['tx_metal', [170, 179, 174]], plast: ['tx_plaster', [171, 163, 160]],
  leaf: ['tx_leaf', [0, 0, 0], 0, 1], canopy: ['tx_canopy', [59, 75, 34]], bark: ['tx_bark', [111, 102, 91]] }; // leaf: ramos de folhas com transparência (RGB já multiplicado pelo alfa; não reduzir no navegador)
const MATON = { value: 1 }; // 1 = imagem de satélite (materiais valem); 0 = mapa desenhado
const TX = {}; for (const k in TXDEF) { const c = TXDEF[k][1], t = new THREE.DataTexture(new Uint8Array([c[0], c[1], c[2], TXDEF[k][2] === 0 ? 0 : 255]), 1, 1, THREE.RGBAFormat); t.needsUpdate = true; TX[k] = { value: t }; }
const MATC = `const vec3 M_ASPH=vec3(.269,.275,.275), M_WALK=vec3(.526,.482,.434), M_WALK2=vec3(.473,.469,.474), M_GRASS=vec3(.378,.426,.19), M_SOIL=vec3(.452,.355,.242), M_CONC=vec3(.417,.388,.345), M_TILE=vec3(.57,.313,.168), M_FIBRO=vec3(.454,.42,.391), M_METAL=vec3(.666,.701,.684), M_PLAST=vec3(.67,.638,.626);`;
function loadTX() { const an = Math.min(LOW ? 4 : 8, R.capabilities.getMaxAnisotropy());
  for (const k in TXDEF) loadImg(TXDEF[k][0] + '.webp').then(im => { let src = im; if (LOW && im.width > 512 && !TXDEF[k][3]) { const c = document.createElement('canvas'); c.width = c.height = 512; c.getContext('2d').drawImage(im, 0, 0, 512, 512); src = c; }
    const t = new THREE.Texture(src); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipMapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = an; t.needsUpdate = true; const old = TX[k].value; TX[k].value = t; old.dispose(); dirty = true; }).catch(() => { }); }

const terrVS = `attribute vec2 loc; uniform vec4 rect; varying vec2 vUv; varying vec3 vN; varying float vD; varying vec3 vW;
void main(){ vUv=rect.xy+loc*rect.zw; vN=normal; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vec4 mv=viewMatrix*w; vD=-mv.z; gl_Position=projectionMatrix*mv; }`;
const terrFS = `uniform sampler2D tex; uniform sampler2D dtex; uniform sampler2D tGrass; uniform sampler2D tSoil; uniform sampler2D tConc; uniform sampler2D tAsph; uniform sampler2D tMacro; uniform float matOn; uniform vec3 sun; uniform vec3 fogC; uniform float fogD; uniform float wet; varying vec2 vUv; varying vec3 vN; varying float vD; varying vec3 vW; ${FOGF} ${LIGHT} ${BOWLGL} ${MATC}
void main(){ if(inBowl(vW.xz)) discard; vec3 c=texture2D(tex,vUv).rgb; vec3 bl=c; vec2 w=mod(vW.xz,2000.);
#ifdef TLOW
 float nearM=smoothstep(150.,50.,vD)*matOn;
#else
 float nearM=smoothstep(210.,70.,vD)*matOn;
#endif
 float rel=0.; vec3 lowr=texture2D(tex,vUv,2.3).rgb;
 if(nearM<.999){ // longe: a foto de satélite, com nitidez, clareza e relevo aparente
  vec2 du=fwidth(vUv)*.9; vec3 px=texture2D(tex,vUv+vec2(du.x,0.)).rgb, mx=texture2D(tex,vUv-vec2(du.x,0.)).rgb, py=texture2D(tex,vUv+vec2(0.,du.y)).rgb, my=texture2D(tex,vUv-vec2(0.,du.y)).rgb;
  bl=(px+mx+py+my)*.25; c=clamp(c+(c-bl)*mix(.6,.3,smoothstep(.5,.8,dot(c,vec3(.3,.59,.11)))),0.,1.);
  c=clamp(c+(c-lowr)*.26,0.,1.);
  float lx=dot(px-mx,vec3(.3,.59,.11)), lz=dot(py-my,vec3(.3,.59,.11)); rel=clamp(-(lx*sun.x+lz*sun.z)*2.4,-.16,.16)*smoothstep(1200.,200.,vD); }
 c=pow(c,vec3(.9))*1.03; c=.05+c*.95; float lu0=dot(c,vec3(.3,.59,.11)); c*=1.+rel*(1.-smoothstep(.5,.75,lu0));
 float mxc=max(c.r,max(c.g,c.b)), mnc=min(c.r,min(c.g,c.b)), sat=(mxc-mnc)/max(mxc,.01), lum=dot(c,vec3(.3,.59,.11)), lv=length(c-(.05+.95*pow(bl,vec3(.9))*1.03));
 float veg=smoothstep(.0,.05,c.g-max(c.r,c.b)*.98)*smoothstep(.06,.16,sat), can=veg*clamp(smoothstep(.42,.25,lum)+smoothstep(.03,.09,lv),0.,1.), lawn=veg-can;
 float soil=smoothstep(.02,.08,c.r-c.g)*smoothstep(.1,.25,sat)*(1.-veg), gray=(1.-smoothstep(.08,.16,sat))*(1.-veg)*smoothstep(.72,.5,lum);
 if(nearM<.999){ // textura fina sobre a foto (some aos poucos com a distância)
  vec4 d1=texture2D(dtex,w/3.), d2=texture2D(dtex,w/23.+.37); vec4 dd=(d1*.62+d2*.38)-.5; float fade=smoothstep(1600.,100.,vD);
  c*=1.+fade*(1.-nearM)*(lawn*dd.r*1.1+can*dd.g*1.3+soil*dd.b*1.0+gray*dd.a*.3); }
 if(nearM>.001){ // perto: materiais de verdade (grama, terra, concreto, asfalto), com a cor média da foto por baixo
  vec3 lowc=.05+.95*pow(lowr,vec3(.9))*1.03; float lumL=dot(lowc,vec3(.3,.59,.11));
  float mac=texture2D(tMacro,w/31.).r*2.;
  vec3 gr=texture2D(tGrass,w/2.6).rgb*(.72+.28*mac); vec3 so=texture2D(tSoil,w/2.9).rgb; vec3 co=texture2D(tConc,w/3.7).rgb*mix(1.,mac,.5); vec3 as=texture2D(tAsph,w/2.1).rgb*mix(1.,mac,.6);
  vec3 mG=gr*mix(vec3(1.),clamp(lowc/vec3(.30,.37,.22),.5,1.45),.62); mG=mix(mG,so*vec3(.62,.6,.5),can*.22*smoothstep(1.02,1.3,mac));
  vec3 mS=so*mix(vec3(1.),clamp(lowc/vec3(.55,.42,.32),.6,1.5),.6);
  vec3 mC=co*clamp(lowc/vec3(.56,.55,.53),.5,1.7);
  vec3 mA=as*clamp(lumL/.36,.7,1.5);
  float ws=soil*(1.-veg), wA=(1.-smoothstep(.08,.18,sat))*(1.-veg)*smoothstep(.5,.34,lum);
  vec3 mat=mG*veg+mS*ws+mix(mC,mA,wA)*(1.-veg)*(1.-soil);
  c=mix(c,mat,nearM); }
 vec3 tn_=normalize(vN); float d=dot(tn_,sun); c*=.9+.22*d; c*=mix(1.,mix(.62,1.,shadowAt(vW,tn_)),mix(.5,.95,nearM)*smoothstep(700.,150.,vD)); c*=1.-.22*wet; gl_FragColor=vec4(mix(grade(c),fogC,fogF(vD)),1.); }`;
const roofVS = `attribute float aP; uniform vec4 rect; uniform vec2 org; uniform float T; varying vec2 vUv; varying vec3 vN; varying float vD; varying float vP; varying vec3 vW;
void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vec2 l=(w.xz-org)/T; vUv=rect.xy+l*rect.zw; vN=normal; vP=aP; vec4 mv=viewMatrix*w; vD=-mv.z; gl_Position=projectionMatrix*mv; }`;
const roofFS = `uniform sampler2D tex; uniform sampler2D tTile; uniform sampler2D tFibro; uniform sampler2D tMetal; uniform sampler2D tConc; uniform float matOn; uniform vec3 sun; uniform vec3 fogC; uniform float fogD; uniform float wet; varying vec2 vUv; varying vec3 vN; varying float vD; varying float vP; varying vec3 vW; ${FOGF} ${LIGHT} ${MATC}
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){ vec3 c=texture2D(tex,clamp(vUv,0.001,.999)).rgb; c=pow(c,vec3(.92))*1.06; c=.06+c*.94;
 float kq=floor(vP/2.+.25), pr=step(.5,vP-2.*kq), ang=kq/99.*3.14159; vec3 nn0=normalize(vN);
 {
  vec2 ax=vec2(cos(ang),sin(ang)); if(nn0.y<.97) ax=normalize(nn0.xz+1e-4); vec2 wq=mod(vW.xz,256.); vec2 q=vec2(dot(wq,ax),dot(wq,vec2(-ax.y,ax.x)));
  float nearR=smoothstep(380.,150.,vD)*matOn;
  if(nearR>.001){
  vec3 cm=texture2D(tex,clamp(vUv,0.002,.998),3.).rgb; cm=pow(cm,vec3(.92))*1.06; cm=.06+cm*.94;
  float mxc=max(cm.r,max(cm.g,cm.b)), mnc=min(cm.r,min(cm.g,cm.b)), sat=(mxc-mnc)/max(mxc,.01), lum=dot(cm,vec3(.3,.59,.11));
  float clay=smoothstep(.04,.12,cm.r-cm.g*1.1)*smoothstep(.15,.3,sat), gray=(1.-smoothstep(.1,.2,sat))*(1.-clay), zinc=gray*smoothstep(.56,.7,lum), fib=gray-zinc, slab=1.-clay-gray;
  vec2 uv=vec2(q.y,q.x);
  vec3 lap=vec3(1.-.1*smoothstep(.95,1.,fract(q.x/2.44))); vec3 det=vec3(0.);
  if(clay>.01) det+=texture2D(tTile,uv/2.5).rgb/M_TILE*clay;
  if(fib>.01) det+=texture2D(tFibro,uv/1.8).rgb/M_FIBRO*lap*fib;
  if(zinc>.01) det+=texture2D(tMetal,uv/1.12).rgb/M_METAL*lap*zinc;
  if(slab>.01) det+=texture2D(tConc,wq/3.7).rgb/M_CONC*slab;
  float ltyp=clay*.42+fib*.47+zinc*.72+slab*lum; vec3 tint=mix(cm,c,.2)*mix(1.,ltyp/max(lum,.08),.6); tint=mix(tint,vec3(.62,.34,.2)*(ltyp/.42),clay*.35);
  c=mix(c,clamp(tint*det,0.,1.),nearR); }
 }
 if(pr>.5){ vec3 con=texture2D(tConc,mod(vW.xz,256.)/3.7).rgb*1.5; c=mix(con,c,.12); }
 vec3 nn=normalize(vN); float d=max(dot(nn,sun),0.); float flat_=step(.97,nn.y); float sw_=shadowAt(vW,nn); c*= flat_>.5? (.86+.14*d)*mix(.66,1.,sw_) : (.5*amb(nn).g*1.6+.62*d*sw_); c*=1.-.25*wet; c=grade(c);
 gl_FragColor=vec4(mix(c,fogC,fogF(vD)),1.); }`;
const wallVS = `attribute vec4 aW; attribute vec2 aB; varying vec4 vW4; varying vec2 vB; varying vec3 vN; varying float vD; varying vec3 vWp;
void main(){ vW4=aW; vB=aB; vN=normal; vec4 w=modelMatrix*vec4(position,1.); vWp=w.xyz; vec4 mv=viewMatrix*w; vD=-mv.z; gl_Position=projectionMatrix*mv; }`;
const wallFS = `uniform sampler2D dtex; uniform sampler2D tPlast; uniform vec3 sun; uniform vec3 fogC; uniform float fogD; uniform float wet; uniform vec3 cam; uniform float plain; varying vec4 vW4; varying vec2 vB; varying vec3 vN; varying float vD; varying vec3 vWp; ${FOGF} ${LIGHT}
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
vec3 pal(float i){
 if(i>31.5){ float c=i-32.; return vec3(floor(c/1024.),floor(mod(c,1024.)/32.),mod(c,32.))/31.; } // cor tirada das fotos 360° (Mapillary)
 if(i<.5)return vec3(.94,.93,.90); if(i<1.5)return vec3(.91,.87,.78); if(i<2.5)return vec3(.84,.84,.82); if(i<3.5)return vec3(.88,.80,.67);
 if(i<4.5)return vec3(.93,.86,.63); if(i<5.5)return vec3(.70,.41,.30); if(i<6.5)return vec3(.90,.73,.63); if(i<7.5)return vec3(.80,.84,.86);
 if(i<8.5)return vec3(.63,.64,.64); if(i<9.5)return vec3(.79,.75,.69); if(i<10.5)return vec3(.81,.86,.77); return vec3(.62,.37,.28); }
vec3 signc(float r){ if(r<.18)return vec3(.80,.12,.12); if(r<.32)return vec3(.95,.78,.15); if(r<.46)return vec3(.12,.32,.68); if(r<.58)return vec3(.12,.52,.30);
 if(r<.70)return vec3(.95,.95,.93); if(r<.80)return vec3(.92,.45,.12); if(r<.90)return vec3(.15,.15,.17); return vec3(.55,.15,.45); }
float bx(vec2 p,vec2 a,vec2 b,float w){ vec2 s=smoothstep(a-w,a+w,p)-smoothstep(b-w,b+w,p); return s.x*s.y; }
void main(){
 float u=vW4.x, v=vW4.y, ci=floor(vW4.z+.5), fl=max(floor(vW4.w+.5),1.), H=vB.x, kb=floor(vB.y+.5), kind=mod(kb,2.), sty=floor(kb/2.+.01);
 vec3 base=pal(ci); vec3 nn=normalize(vN); vec3 vd=normalize(cam-vWp);
 float fw=max(max(fwidth(u),fwidth(v)),1e-4); float aa=fw*.9; float lod=smoothstep(.2,.85,fw);
 vec3 rf=reflect(-vd,nn); float fr=pow(1.-max(dot(nn,vd),0.),4.);
 vec3 sky=mix(vec3(.60,.69,.76),vec3(.86,.91,.96),clamp(rf.y*1.6,0.,1.)); sky=mix(vec3(.36,.38,.37),sky,smoothstep(-.06,.10,rf.y));
 float n1=vn(vec2(u,v)*1.9), n2=vn(vec2(u*.21,v*.33)), n3=vn(vec2(u*7.,v*7.));
 vec3 wall=base*(.92+.05*n1+.08*n2+.03*n3);
 vec3 wdt=texture2D(tPlast,vec2(u,v)/2.6).rgb/vec3(.67,.638,.626); wall*=mix(vec3(1.),wdt,1.-lod); // reboco de verdade (foto), some com a distância
 wall*=1.-.10*vn(vec2(u*1.4,v*.07))*smoothstep(H-3.5,H,v)*(1.-lod); // manchas de chuva escorrendo da platibanda
 vec3 c=wall; float wr=.16; vec3 gavg=mix(vec3(.34,.38,.42),sky,.4);
 bool tall=kind>.5; bool special=v>90.; // casa de máquinas e oitões
 float d=max(dot(nn,sun),0.); float occ=1.;
 if(!special && plain<.5){
  float g0= tall? 4.3 : 0.;
  bool ground= tall && v<g0;
  float fh= tall? clamp((H-g0-.6)/max(fl-1.,1.),2.75,3.4) : clamp(H/fl,2.7,3.5);
  float vv= tall? v-g0 : v; float fi=floor(vv/fh); float fv=fract(vv/fh)*fh;
  float roofband=smoothstep(H-.75-aa,H-.75+aa,v);
  if(sty>9.5){ // igreja: janelões em arco com vitrais (nave) ou aberturas do campanário (torres)
   bool tw=sty>10.5; float bw=tw?2.6:4.6; float cu=floor(u/bw), bu=fract(u/bw)*bw; float x0=tw?.85:1.35, x1=bw-x0; float cx_=(x0+x1)*.5, rr=(x1-x0)*.5;
   float y0=tw?H-9.:3.2, y1=tw?H-4.2:H-4.8; float a1=step(abs(bu-cx_),rr)*step(y0,v)*step(v,y1-rr); float a2=step(length(vec2(bu-cx_,v-(y1-rr))),rr)*step(y1-rr,v);
   float win=clamp(a1+a2,0.,1.); if(tw&&v<H-9.5){ win=bx(vec2(bu,v),vec2(cx_-.18,fract(v/7.)*0.+0.),vec2(cx_+.18,0.),aa); win=step(abs(bu-cx_),.18)*step(.3,fract(v/6.5))*step(fract(v/6.5),.75)*step(4.,v); }
   vec2 gq=floor(vec2(bu*3.2,v*2.4)); vec3 vit=mix(vec3(.12,.2,.5),vec3(.6,.12,.1),step(.5,h(gq+ci)))*(.6+.6*h(gq*1.7)); vit=mix(vit,vec3(.85,.7,.2),step(.82,h(gq*2.3)));
   float lead=step(.86,max(fract(bu*3.2),fract(v*2.4))); vec3 gc=tw&&v>H-9.5?vec3(.06,.06,.07):mix(vit,vec3(.1),lead*(1.-lod)); gc=mix(gc,sky,.12+.3*fr);
   c=mix(wall,gc,win); c=mix(c,base*.82,bx(vec2(fract(u/bw)*bw,v),vec2(-.01,-9.),vec2(.32,H+1.),aa)*.8); // contrafortes
   c=mix(c,vec3(.62,.6,.56),bx(vec2(u,v),vec2(-1e5,-9.),vec2(1e5,.9),aa)); c=mix(c,base*.9,bx(vec2(u,v),vec2(-1e5,H-.7),vec2(1e5,H),aa));
   wr=.15;
  } else if(ground){
   // térreo comercial: lojas de ~6 m, pilares, vitrines, letreiros, portas de enrolar
   float uw=6.; float uid=floor(u/uw), lu=fract(u/uw)*uw; float t=h(vec2(uid,ci*3.1+sty));
   vec3 pil=base*.86*(.95+.05*n3); c=pil;
   float inU=bx(vec2(lu,v),vec2(.35,.45),vec2(uw-.35,3.05),aa);
   if(t<.16){ // porta de enrolar fechada
    float rib=.5+.5*sin(v*55.); vec3 st=vec3(.58,.6,.6)*(.9+.08*rib*(1.-lod)); c=mix(c,st,inU);
   } else if(t<.26){ // entrada do prédio: porta de vidro escura e marquise
    vec3 gd=mix(vec3(.10,.11,.12),sky,.25+.5*fr); c=mix(c,gd,inU);
    float mq=bx(vec2(lu,v),vec2(.1,3.1),vec2(uw-.1,3.35),aa); c=mix(c,vec3(.80,.80,.78),mq);
   } else { // loja com vitrine iluminada
    float shelf=step(.5,fract(v*2.2))*.12+vn(vec2(lu*3.,v*4.))*.12;
    vec3 inside=vec3(.78,.72,.62)*(.55+shelf); vec3 vit=mix(inside,sky,.18+.55*fr);
    float mull=1.-bx(vec2(fract(lu/2.)*2.,v),vec2(.04,0.),vec2(1.96,9.),aa); vec3 frm=t>.6?vec3(.18,.18,.19):vec3(.75,.76,.76);
    c=mix(c,mix(vit,frm,mull*(1.-lod)),inU);
    float sg=bx(vec2(lu,v),vec2(.3,3.2),vec2(uw-.3,4.0),aa); vec3 scol=signc(h(vec2(uid,ci+7.)));
    float tw=.2,tg=.07,tx=lu-1.1; float li=floor(tx/(tw+tg)), lx=fract(tx/(tw+tg))*(tw+tg); float ty=v-3.42;
    float gl=bx(vec2(lx,ty),vec2(0.,0.),vec2(tw,.36),aa); float hole=bx(vec2(lx,ty),vec2(.055,.08),vec2(tw-.055,.28),aa)*step(.35,h(vec2(li,uid+9.)));
    float bar=bx(vec2(lx,ty),vec2(.055,.15),vec2(tw+.01,.21),aa)*step(.65,h(vec2(li,uid+3.))); float cut=bx(vec2(lx,ty),vec2(-.01,.08),vec2(.055,.28),aa)*step(.8,h(vec2(li,uid+4.)));
    float letters=clamp(gl-hole-bar-cut,0.,1.)*step(.17,h(vec2(li,uid+5.)))*bx(vec2(lu,v),vec2(1.,3.3),vec2(uw-1.,3.9),aa);
    vec3 sgl=mix(scol,dot(scol,vec3(.33))>.5?vec3(.12):vec3(.97),letters*(1.-lod));
    c=mix(c,sgl,sg*step(.35,t));
    if(t>.82){ float aw=bx(vec2(lu,v),vec2(.2,2.75),vec2(uw-.2,3.2),aa); vec3 ac=signc(h(vec2(uid,9.)))*(.8+.2*step(.5,fract(lu*1.4))); c=mix(c,ac,aw); occ*=1.-.25*bx(vec2(lu,v),vec2(.2,2.2),vec2(uw-.2,2.75),.3); }
   }
   c=mix(c,vec3(.30,.30,.31),bx(vec2(lu,v),vec2(-1.,-3.),vec2(99.,.38),aa)); // rodapé de granito
   wr=.45; gavg=mix(vec3(.55,.5,.44),sky,.3);
  } else if(roofband<.99){
   float sx, wx0, wx1, wy0, wy1; float bal=0.;
   if(!tall){ sx=3.3; wx0=.95; wx1=2.35; wy0=1.0; wy1=2.15; }
   else if(sty<.5){ sx=3.0; wx0=.45; wx1=2.55; wy0=.9; wy1=2.35; bal=step(.55,h(vec2(floor(u/sx),ci))); }
   else if(sty<1.5){ sx=1.5; wx0=.08; wx1=1.42; wy0=1.0; wy1=2.3; }
   else if(sty<2.5){ sx=3.2; wx0=.25; wx1=2.95; wy0=.25; wy1=2.4; bal=1.; }
   else { sx=1.5; wx0=.04; wx1=1.46; wy0=.04; wy1=fh-.04; }
   float cu=floor(u/sx), bu=fract(u/sx)*sx; float r=h(vec2(cu,fi)+ci*7.13);
   bool door=!tall && fi<.5 && h(vec2(cu,ci+2.))>.72;
   vec2 a=vec2(wx0,wy0), b=vec2(wx1,wy1); if(door){ a=vec2(1.2,0.); b=vec2(2.1,2.15); }
   bool skip=!tall && r<.22 && !door;
   float win=skip?0.:bx(vec2(bu,fv),a,b,aa);
   float frame=win-bx(vec2(bu,fv),a+.06,b-.06,aa);
   float mull=sty>2.5?0.:bx(vec2(bu,fv),vec2((a.x+b.x)*.5-.03,a.y),vec2((a.x+b.x)*.5+.03,b.y),aa);
   vec3 inside=mix(vec3(.10,.11,.13),vec3(.20,.17,.14),h(vec2(cu*3.,fi)));
   if(r>.62&&r<.86&&!door){ float cur=smoothstep(b.y-.9,b.y-.6,fv); inside=mix(inside,vec3(.80,.76,.68),.75*cur); } // cortina
   if(door) inside=vec3(.35,.24,.16)*(.85+.15*vn(vec2(bu*9.,fv*.5)));
   vec3 gl=door?inside:mix(inside,sky,.22+.62*fr); if(sty>2.5) gl=mix(vec3(.14,.24,.27),sky,.3+.55*fr);
   vec3 frc=(h(vec2(ci,fl))>.5)?vec3(.86,.86,.85):vec3(.22,.22,.23);
   c=mix(c,gl,win); c=mix(c,frc,clamp(frame+mull,0.,1.)*(1.-lod));
   if(!door&&!skip&&sty<2.5){ float sill=bx(vec2(bu,fv),vec2(a.x-.08,a.y-.09),vec2(b.x+.08,a.y),aa); c=mix(c,base*1.08+.04,sill); occ*=1.-.18*bx(vec2(bu,fv),vec2(a.x-.08,a.y-.25),vec2(b.x+.08,a.y-.09),.08); }
   // sujeira escorrida abaixo das janelas
   if(!skip) c*=1.-.07*bx(vec2(bu,fv),vec2(a.x,a.y-1.2),vec2(b.x,a.y-.09),.3)*vn(vec2(u*6.,v*.6));
   if(tall&&(sty>.5&&sty<1.5||sty>2.5)){ float sl=bx(vec2(bu,fv),vec2(-1.,-.01),vec2(9.,.32),aa); c=mix(c,sty>2.5?vec3(.55,.58,.6):base*.9,sl); }
   if(bal>.5){ // varanda: laje, guarda-corpo e sombra
    float slab=bx(vec2(bu,fv),vec2(-.01,-.02),vec2(sx+.01,.2),aa); float rail=bx(vec2(bu,fv),vec2(.05,.2),vec2(sx-.05,1.12),aa);
    vec3 rg=mix(vec3(.30,.38,.40),sky,.4+.4*fr); float bars=step(.5,fract(bu*7.));
    vec3 rc=(h(vec2(ci,3.))>.5)?rg:mix(vec3(.2),c,.35+.4*bars*(1.-lod));
    c=mix(c,rc,rail*.85); c=mix(c,vec3(.86,.86,.84),slab); occ*=1.-.28*smoothstep(fh-.45,fh,fv);
   }
   wr= tall? (sty>2.5?.85:.3) : .16;
  }
  // platibanda
  c=mix(c,base*1.04,roofband); c=mix(c,vec3(.55,.55,.54),smoothstep(H-.1-aa,H-.1+aa,v));
  // pé da parede mais escuro (respingo)
  occ*=mix(.72,1.,smoothstep(0.,1.1,v))*(1.-.12*(1.-smoothstep(0.,.25,v)));
  vec3 avgc=mix(wall,gavg,wr); c=mix(c,avgc,lod);
 }
 if(plain>.5){ c=vec3(.89,.875,.85)*(.97+.05*h(vec2(ci,fl))); }
 float swl=shadowAt(vWp,nn); vec3 lit=amb(nn)*1.08+SUNC*(.58*d*swl); c*=lit*occ; c*=1.-.22*wet;
 gl_FragColor=vec4(mix(grade(c),fogC,fogF(vD)),1.); }`;
const waterVS = `attribute float aE; attribute float aT; attribute float aR; uniform float level; varying float vDep; varying float vK; varying vec3 vW; varying float vD;
void main(){ float dep=level-aR; vK=(level>=aT && dep>0.)?1.:0.; float y=vK>.5? aE+dep : aE-3.; vDep=dep; vec3 p=position; p.y=y+.15; vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; vec4 mv=viewMatrix*w; vD=-mv.z; gl_Position=projectionMatrix*mv; }`;
const waterFS = `uniform float time; uniform vec3 sun; uniform vec3 cam; uniform vec3 fogC; uniform float fogD; varying float vDep; varying float vK; varying vec3 vW; varying float vD; ${FOGF}
float hh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float no(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}
void main(){ if(vK<.5) discard; vec2 q=vW.xz*.08; float t=time; float n1=no(q+vec2(t*.3,t*.5)),n2=no(q*2.3-vec2(t*.6,t*.15)),n3=no(q*4.+vec2(t,-t*.8));
 float fd=smoothstep(900.,120.,vD); vec3 n=normalize(vec3(((n1-.5)*.35+(n3-.5)*.12)*fd,1.,((n2-.5)*.35+(n3-.5)*.12)*fd));
 vec3 c=mix(vec3(.60,.49,.34),vec3(.36,.27,.17),clamp(vDep/4.,0.,1.)); vec3 v=normalize(cam-vW); vec3 hv=normalize(v+sun);
 float sp=pow(max(dot(n,hv),0.),90.)*.5; float fr=pow(1.-max(dot(n,v),0.),4.); vec3 sky=vec3(.78,.85,.9);
 c=mix(c*(.8+.3*max(dot(n,sun),0.)),sky,fr*.5)+sp; float foam=smoothstep(.25,0.,vDep)*(.5+.5*n1); c=mix(c,vec3(.74,.66,.54),foam*.35);
 gl_FragColor=vec4(mix(c,fogC,fogF(vD)),clamp(.55+vDep*.3,0.,.93)); }`;

const common = () => ({ sun: { value: SUN }, fogC: { value: FOGC }, fogD: { value: FOGD }, wet: { value: 0 } });
let wallMat, waterMat;

/* ---------- inicialização ---------- */
async function init() {
  prog(.05, 'Relevo e imagem aérea…');
  const [meta, imD, imA, imB, far] = await Promise.all([loadJSON('m_meta.json'), loadImg('m_dem.webp'), loadImg('city_a.webp'), loadImg('city_b.webp'), LIVE_IMG ? liveFar() : loadImg('mt_far.webp')]);
  META = meta; G = meta.grid; const N18 = 2 ** 18 * 256; X0m = (meta.lon0 + 180) / 360 * N18; Y0m = (1 - Math.asinh(Math.tan(meta.lat0 * Math.PI / 180)) / Math.PI) / 2 * N18;
  prog(.3, 'Preparando o terreno…');
  const n = G.W * G.H, d = px(imD), a = px(imA), b = px(imB);
  DEM = new Float32Array(n); Gthr = new Float32Array(n); Grel = new Float32Array(n);
  for (let i = 0; i < n; i++) { const j = i * 4; DEM[i] = (d[j] * 256 + d[j + 1]) / 50 - 20; const CE = (a[j] * 256 + a[j + 1]) / 50 - 20; Gthr[i] = (b[j] * 256 + b[j + 1]) / 50; Grel[i] = CE - (b[j + 2] - 128) / 20; }
  LJ = meta.lj || null; if (LIVE_IMG) $('mpow').textContent = 'Powered by Esri · ';
  if (meta.hi) { try { const ih = await loadImg('thr_hi.webp'), h = px(ih); HM = meta.hi; const m = HM.W * HM.H, A = new Float32Array(m); for (let i = 0; i < m; i++) A[i] = (h[i * 4] * 256 + h[i * 4 + 1]) / 50; HTHR = A; } catch (e) { HTHR = null; } }
  // renderizador
  const canvas = $('mgl');
  R = new THREE.WebGLRenderer({ canvas, antialias: !LOW, alpha: true, powerPreference: 'high-performance' });
  R.setPixelRatio(Math.min(LOW ? 1.5 : 2, devicePixelRatio || 1)); R.setClearColor(0x000000, 0);
  scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(FOGC, FOGD); initShadow(); initSky();
  cam = new THREE.PerspectiveCamera(45, 1, 1, 60000);
  setupNav(canvas); applyView();
  scene.add(new THREE.HemisphereLight(0xe8f1ff, 0x5a5040, .78)); const dl = new THREE.DirectionalLight(0xffffff, .75); dl.position.copy(SUN).multiplyScalar(1000); scene.add(dl);
  if (LIVE_IMG) { farTex = far.tex; farTex.anisotropy = Math.min(LOW ? 4 : 8, R.capabilities.getMaxAnisotropy()); if (far.bad > far.n / 2) setTimeout(() => { setBase('map'); msg('A imagem de satélite não respondeu (chave da Esri inválida ou limite do mês). Mostrando o mapa desenhado.'); }, 500); } else farTex = mkTex(far);
  wallMat = new THREE.ShaderMaterial({ extensions: { derivatives: true }, vertexShader: wallVS, fragmentShader: wallFS, uniforms: { dtex: DTEX, tPlast: TX.plast, ...common(), ...SU, cam: { value: new THREE.Vector3() }, plain: { value: 0 } } });
  waterMat = new THREE.ShaderMaterial({ vertexShader: waterVS, fragmentShader: waterFS, transparent: true, depthWrite: false, uniforms: { level: { value: 13 }, time: { value: 0 }, sun: { value: SUN }, cam: { value: new THREE.Vector3() }, fogC: { value: FOGC }, fogD: { value: FOGD } } });
  treesInit();
  buildTiles();
  prog(.55, 'Prédios e árvores do centro…');
  window.addEventListener('resize', () => { if (active) { setHH(); resize(); } });
  new ResizeObserver(() => active && resize()).observe($('mapa'));
  resize(); wire();
  (window.TAQ_LIVEP || fetch('live.json').then(r => r.ok ? r.json() : null)).then(l => { LIVE = l; setLevelMode('0'); initRain(); }).catch(() => { setLevelMode('0'); showChip(); });
  window.addEventListener('taq-live', e => { LIVE = e.detail; if (levelMode !== 'sim') { level = levelFor(levelMode); showLevel(); } }); // chegaram dados novos com a página aberta (site)
  updateLOD(true);
  await ensureBlocksNear(true);
  prog(1, 'Pronto'); setTimeout(() => $('mload').hidden = true, 250);
  last = performance.now(); requestAnimationFrame(loop);
  setTimeout(() => loadJSON('m_search.json').then(s => { SEARCH = s; buildIndex(); }).catch(() => { $('mq').placeholder = 'Busca indisponível'; }), 400);
}
function mkTex(im, rgb = true) { const t = new THREE.Texture(im); t.flipY = false; if (rgb) t.format = THREE.RGBFormat; t.anisotropy = Math.min(LOW ? 4 : 8, R.capabilities.getMaxAnisotropy()); t.minFilter = THREE.LinearMipMapLinearFilter; t.needsUpdate = true; return t; }
function resize() { if (!R) return; const r = $('mapa').getBoundingClientRect(); R.setSize(r.width, r.height, false); cam.aspect = r.width / Math.max(1, r.height); cam.updateProjectionMatrix(); }

/* ---------- navegação estilo Google Maps ----------
   arrastar = mover (o ponto sob o dedo/mouse acompanha), roda/pinça = zoom em direção ao cursor,
   botão direito, Ctrl+arrastar ou dois dedos girando = girar, Shift+arrastar ou dois dedos para cima/baixo = inclinar,
   duplo clique/toque = aproximar, inércia ao soltar, setas e +/− no teclado */
const V = { tx: -200, tz: 150, ty: 30, dist: 2600, head: .35, tilt: .78 };
const Vg = { ...V };
let anim = null, dirty = true, interacting = 0;
const ctl = { target: new THREE.Vector3(), enabled: true, minDistance: 30, maxDistance: 26000, update: applyView };
const TMAX = 1.22;
function applyView() {
  const g = hAt(V.tx, V.tz); V.ty += (g - V.ty) * (Math.abs(g - V.ty) > 60 ? 1 : .25);
  const st = Math.sin(V.tilt), ct = Math.cos(V.tilt);
  cam.position.set(V.tx + V.dist * st * Math.sin(V.head), V.ty + V.dist * ct, V.tz + V.dist * st * Math.cos(V.head));
  const floor = hAt(cam.position.x, cam.position.z) + 6; if (cam.position.y < floor) cam.position.y = floor;
  ctl.target.set(V.tx, V.ty, V.tz); cam.up.set(0, 1, 0);
  if (V.tilt < .02) { cam.up.set(-Math.sin(V.head), 0, -Math.cos(V.head)); }
  cam.lookAt(ctl.target);
  cam.near = cl(V.dist / 400, .8, 20); cam.far = Math.max(9000, V.dist * 10); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  $('mcomp').firstChild.style.transform = `rotate(${V.head}rad)`;
}
const sync = () => { Object.assign(Vg, { tx: V.tx, tz: V.tz, dist: V.dist, head: V.head, tilt: V.tilt }); };
const groundRay = new THREE.Raycaster(), gp = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), gv = new THREE.Vector2(), gout = new THREE.Vector3();
function groundAt(cx, cy) { const r = $('mgl').getBoundingClientRect(); gv.set((cx - r.left) / r.width * 2 - 1, -(cy - r.top) / r.height * 2 + 1); groundRay.setFromCamera(gv, cam); gp.constant = -V.ty; const p = groundRay.ray.intersectPlane(gp, gout); if (!p) return null; if (p.distanceTo(cam.position) > V.dist * 8) return null; return p.clone(); }
function zoomAt(cx, cy, f, smooth = true) {
  const base = smooth ? Vg : V; const P = cx == null ? null : groundAt(cx, cy);
  const nd = cl(base.dist * f, ctl.minDistance, ctl.maxDistance), k = nd / base.dist;
  if (P) { base.tx = P.x + (base.tx - P.x) * k; base.tz = P.z + (base.tz - P.z) * k; }
  base.dist = nd; if (!smooth) sync(); anim = null; dirty = true;
}
function animTo(to, dur) {
  const from = { tx: V.tx, tz: V.tz, dist: V.dist, head: V.head, tilt: V.tilt };
  let dh = (to.head ?? from.head) - from.head; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
  const T = { tx: to.tx ?? from.tx, tz: to.tz ?? from.tz, dist: to.dist ?? from.dist, head: from.head + dh, tilt: to.tilt ?? from.tilt };
  const travel = Math.hypot(T.tx - from.tx, T.tz - from.tz); const peak = Math.max(from.dist, T.dist, travel * .9);
  anim = { from, to: T, k: 0, dur: dur || cl(.7 + travel / 4000, .8, 2.2), peak: peak > Math.max(from.dist, T.dist) * 1.15 ? peak : 0 }; dirty = true;
}
function stepNav(dt) {
  if (anim) {
    anim.k = Math.min(1, anim.k + dt / anim.dur); const e = anim.k < .5 ? 4 * anim.k ** 3 : 1 - (-2 * anim.k + 2) ** 3 / 2; const a = anim.from, b = anim.to;
    V.tx = a.tx + (b.tx - a.tx) * e; V.tz = a.tz + (b.tz - a.tz) * e; V.head = a.head + (b.head - a.head) * e; V.tilt = a.tilt + (b.tilt - a.tilt) * e;
    const ld = Math.log(a.dist) + (Math.log(b.dist) - Math.log(a.dist)) * e; V.dist = Math.exp(ld) + (anim.peak ? (anim.peak - Math.exp(ld)) * Math.sin(Math.PI * e) * .8 : 0);
    if (anim.k >= 1) { anim = null; sync(); } dirty = true; applyView(); return;
  }
  const k = 1 - Math.exp(-dt * 12); let moved = false;
  if (inertia && !interacting) { V.tx += inertia.vx * dt; V.tz += inertia.vz * dt; Vg.tx = V.tx; Vg.tz = V.tz; const f = Math.exp(-dt * 3.2); inertia.vx *= f; inertia.vz *= f; if (Math.hypot(inertia.vx, inertia.vz) < V.dist * .01) inertia = null; moved = true; }
  for (const key of ['tx', 'tz', 'dist', 'head', 'tilt']) { const d = Vg[key] - V[key]; if (Math.abs(d) > (key === 'dist' ? V.dist * 1e-4 : key === 'tx' || key === 'tz' ? .01 : 1e-4)) { V[key] += d * k; moved = true; } else V[key] = Vg[key]; }
  if (moved) dirty = true; applyView();
}
let inertia = null; const ptrs = new Map(); let gest = null, track = [];
function setupNav(cv) {
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('wheel', e => { if (street || !ctl.enabled) return; e.preventDefault(); const dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY; zoomAt(e.clientX, e.clientY, Math.exp(cl(dy, -250, 250) * .0022)); inertia = null; }, { passive: false });
  cv.addEventListener('pointerdown', e => {
    if (street || !ctl.enabled) return; cv.setPointerCapture(e.pointerId); cv.focus({ preventScroll: true }); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); anim = null; inertia = null; interacting++; sync();
    if (ptrs.size === 1) { const mode = e.button === 2 || e.ctrlKey || e.metaKey ? 'rot' : e.shiftKey ? 'tilt' : 'pan'; gest = { mode, x: e.clientX, y: e.clientY, P: mode === 'pan' ? groundAt(e.clientX, e.clientY) : null }; track = [[performance.now(), V.tx, V.tz]]; }
    else if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; gest = { mode: 'two', d: Math.hypot(b.x - a.x, b.y - a.y), ang: Math.atan2(b.y - a.y, b.x - a.x), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, P: groundAt((a.x + b.x) / 2, (a.y + b.y) / 2), sub: null, acc: 0 }; }
  });
  cv.addEventListener('pointermove', e => {
    if (!ptrs.has(e.pointerId) || street) return; const p = ptrs.get(e.pointerId); const ox = p.x, oy = p.y; p.x = e.clientX; p.y = e.clientY; if (!gest) return;
    if (gest.mode === 'pan' && ptrs.size === 1) { if (!gest.P) { gest.P = groundAt(p.x, p.y); return; } const Q = groundAt(p.x, p.y); if (Q) { V.tx += gest.P.x - Q.x; V.tz += gest.P.z - Q.z; sync(); applyView(); track.push([performance.now(), V.tx, V.tz]); if (track.length > 6) track.shift(); } }
    else if ((gest.mode === 'rot' || gest.mode === 'tilt') && ptrs.size === 1) { const dx = p.x - ox, dy = p.y - oy; if (gest.mode === 'rot') { V.head -= dx * .006; V.tilt = cl(V.tilt + dy * .005, 0, TMAX); } else V.tilt = cl(V.tilt + dy * .005, 0, TMAX); sync(); applyView(); }
    else if (gest.mode === 'two' && ptrs.size === 2) {
      const [a, b] = [...ptrs.values()]; const d = Math.hypot(b.x - a.x, b.y - a.y), ang = Math.atan2(b.y - a.y, b.x - a.x), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const dmy = my - gest.my, dd = d - gest.d, horiz = Math.abs(Math.sin(ang)) < .5;
      if (!gest.sub) { gest.acc += Math.abs(dmy); if (gest.acc > 12) gest.sub = horiz && Math.abs(dd) < 10 && Math.abs(dmy) > Math.abs(dd) ? 'tilt' : 'zr'; }
      if (gest.sub === 'tilt') { V.tilt = cl(V.tilt - dmy * .006, 0, TMAX); }
      else { zoomAt(mx, my, gest.d / Math.max(20, d), false); let da = ang - gest.ang; da = Math.atan2(Math.sin(da), Math.cos(da)); V.head -= da;
        const Q = groundAt(mx, my); if (gest.P && Q) { V.tx += gest.P.x - Q.x; V.tz += gest.P.z - Q.z; } }
      sync(); applyView(); Object.assign(gest, { d, ang, mx, my });
    }
  });
  const up = e => {
    if (!ptrs.has(e.pointerId)) return; ptrs.delete(e.pointerId); interacting = Math.max(0, interacting - 1);
    if (gest && gest.mode === 'pan' && ptrs.size === 0 && track.length > 2) { const a = track[0], b = track[track.length - 1], t = (b[0] - a[0]) / 1000; if (t > 0 && performance.now() - b[0] < 80) { inertia = { vx: (b[1] - a[1]) / t, vz: (b[2] - a[2]) / t }; } }
    if (ptrs.size === 1) { const [q] = [...ptrs.values()]; gest = { mode: 'pan', x: q.x, y: q.y, P: groundAt(q.x, q.y) }; track = []; } else if (!ptrs.size) gest = null;
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('dblclick', e => { if (street) return; const P = groundAt(e.clientX, e.clientY); if (!P) return; animTo({ tx: V.tx + (P.x - V.tx) * .5, tz: V.tz + (P.z - V.tz) * .5, dist: Math.max(ctl.minDistance, V.dist * .5) }, .55); });
  addEventListener('keydown', e => {
    if (!active || street || e.target.tagName === 'INPUT') return; const k = e.key, s = V.dist * .25; let hit = true;
    const fx = -Math.sin(V.head), fz = -Math.cos(V.head);
    if (e.shiftKey && k === 'ArrowLeft') Vg.head += .25; else if (e.shiftKey && k === 'ArrowRight') Vg.head -= .25; else if (e.shiftKey && k === 'ArrowUp') Vg.tilt = cl(Vg.tilt + .15, 0, TMAX); else if (e.shiftKey && k === 'ArrowDown') Vg.tilt = cl(Vg.tilt - .15, 0, TMAX);
    else if (k === 'ArrowUp') { Vg.tx += fx * s; Vg.tz += fz * s; } else if (k === 'ArrowDown') { Vg.tx -= fx * s; Vg.tz -= fz * s; } else if (k === 'ArrowLeft') { Vg.tx += fz * s; Vg.tz -= fx * s; } else if (k === 'ArrowRight') { Vg.tx -= fz * s; Vg.tz += fx * s; }
    else if (k === '+' || k === '=') zoomAt(null, null, .6); else if (k === '-' || k === '_') zoomAt(null, null, 1.6); else hit = false;
    if (hit) { e.preventDefault(); anim = null; dirty = true; }
  });
}

/* ---------- terreno em ladrilhos (~1 km) com 3 níveis de imagem ---------- */
function farRect(tx, tz) { const W = G.W * G.px, H = G.H * G.px; return new THREE.Vector4((tx - G.x0) / W, (tz - G.z0) / H, META.tile / W, META.tile / H); }
function buildTiles() {
  const T = META.tile, [i0, i1, j0, j1] = META.tiles, NV = LOW ? 17 : 33;
  for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) {
    const tx = META.mx + i * T, tz = META.mz + j * T;
    if (tx + T < G.x0 || tz + T < G.z0 || tx > G.x0 + G.W * G.px || tz > G.z0 + G.H * G.px) continue;
    const pos = new Float32Array(NV * NV * 3), loc = new Float32Array(NV * NV * 2);
    for (let b = 0; b < NV; b++) for (let a = 0; a < NV; a++) { const k = b * NV + a, x = tx + a / (NV - 1) * T, z = tz + b / (NV - 1) * T; pos[k * 3] = x; pos[k * 3 + 1] = hAt(x, z); pos[k * 3 + 2] = z; loc[k * 2] = a / (NV - 1); loc[k * 2 + 1] = b / (NV - 1); }
    const idx = []; for (let b = 0; b < NV - 1; b++) for (let a = 0; a < NV - 1; a++) { const p = b * NV + a; idx.push(p, p + NV, p + 1, p + 1, p + NV, p + NV + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('loc', new THREE.BufferAttribute(loc, 2)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
    const u = { ...common(), tex: { value: farTex }, rect: { value: farRect(tx, tz) } };
    const m = new THREE.ShaderMaterial({ extensions: { derivatives: true }, vertexShader: terrVS, fragmentShader: (LOW ? "#define TLOW\n" : "") + terrFS, uniforms: { ...u, ...SU, dtex: DTEX, tGrass: TX.grass, tSoil: TX.soil, tConc: TX.conc, tAsph: TX.asph, tMacro: TX.macro, matOn: MATON } });
    const mesh = new THREE.Mesh(g, m); scene.add(mesh);
    const t = { i, j, tx, tz, mesh, u, lvl: 0, want: 0, in18: LIVE_IMG || (i >= META.mos[0] && i < META.mos[1] && j >= META.mos[2] && j < META.mos[3]), water: null };
    tiles.set(i + ',' + j, t); buildWater(t);
  }
}
function buildWater(t) {
  const T = META.tile, NV = LOW ? 33 : 65; let any = false;
  const pos = new Float32Array(NV * NV * 3), aE = new Float32Array(NV * NV), aT = new Float32Array(NV * NV), aR = new Float32Array(NV * NV);
  for (let b = 0; b < NV; b++) for (let a = 0; a < NV; a++) { const k = b * NV + a, x = t.tx + a / (NV - 1) * T, z = t.tz + b / (NV - 1) * T; pos[k * 3] = x; pos[k * 3 + 2] = z; aE[k] = hAt(x, z); aT[k] = thrAt(x, z); aR[k] = relAt(x, z); if (aT[k] < 34) any = true; }
  if (!any) return; let mt = 99; for (let k = 0; k < aT.length; k++) if (aT[k] < mt) mt = aT[k]; t.minThr = mt;
  const idx = []; for (let b = 0; b < NV - 1; b++) for (let a = 0; a < NV - 1; a++) { const p = b * NV + a; idx.push(p, p + NV, p + 1, p + 1, p + NV, p + NV + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aE', new THREE.BufferAttribute(aE, 1)); g.setAttribute('aT', new THREE.BufferAttribute(aT, 1)); g.setAttribute('aR', new THREE.BufferAttribute(aR, 1)); g.setIndex(idx);
  const w = new THREE.Mesh(g, waterMat); w.frustumCulled = false; w.renderOrder = 3; w.visible = false; scene.add(w); t.water = w;
}
const cache18 = new Map(), cache16 = new Map(); const MAX18 = LOW ? 5 : 12, MAX16 = LOW ? 4 : 9, D16 = LOW ? 3500 : 6500;
function tex18(i, j) {
  const k = i + ',' + j; let e = cache18.get(k);
  if (!e) { e = { tex: null, used: 0, loading: true }; cache18.set(k, e);
    if (LIVE_IMG) liveCompose(18, 93212 + i * 8, 153516 + j * 8, 8, 8, 2048, 2048, (93212 + i * 8) * 256, (153516 + j * 8) * 256, 1).then(r => { if (r.bad > 8) { e.loading = false; e.fail = true; r.tex.dispose(); return; } r.tex.anisotropy = Math.min(LOW ? 4 : 8, R.capabilities.getMaxAnisotropy()); e.tex = r.tex; e.loading = false; refreshTiles(); });
    else loadImg(`mt18_${i}_${j}.webp`).then(im => { e.tex = mkTex(im); e.loading = false; refreshTiles(); }).catch(() => { e.loading = false; e.fail = true; }); }
  e.used = performance.now(); return e.tex;
}
function tex16(bi, bj) {
  const k = bi + ',' + bj; let e = cache16.get(k);
  if (e) e.used = performance.now(); if (!e) { e = { tex: null, loading: true, used: performance.now() }; cache16.set(k, e);
    if (LIVE_IMG) liveCompose(16, 23303 + 8 * bi, 38379 + 8 * bj, 8, 8, 2048, 2048, (23303 + 8 * bi) * 256, (38379 + 8 * bj) * 256, 1).then(r => { r.tex.anisotropy = Math.min(LOW ? 4 : 8, R.capabilities.getMaxAnisotropy()); e.tex = r.tex; e.loading = false; refreshTiles(); });
    else loadImg(`mt16_${bi}_${bj}.webp`).then(im => { e.tex = mkTex(im); e.loading = false; refreshTiles(); }).catch(() => { e.loading = false; }); }
  return e.tex;
}
let BASE = 'sat', farMapTex = null; const cacheM = new Map(), MAXM = LOW ? 10 : 28;
function texMap(i, j) { const k = i + ',' + j; let e = cacheM.get(k); if (e) e.used = performance.now(); else { e = { tex: null, used: performance.now() }; cacheM.set(k, e); loadImg(`mm_${i}_${j}.webp`).then(im => { e.tex = mkTex(im); refreshTiles(); }).catch(() => { }); } return e.tex; }
function setBase(b) { BASE = b; $('mbase').textContent = b === 'sat' ? 'Mapa' : 'Satélite'; $('ly-sat').checked = b === 'sat'; $('ly-map').checked = b === 'map'; wallMat.uniforms.plain.value = b === 'map' ? 1 : 0; MATON.value = b === 'sat' ? 1 : 0;
  if (b === 'map' && !farMapTex) loadImg('mm_far.webp').then(im => { farMapTex = mkTex(im); refreshTiles(); }).catch(() => { });
  for (const r of roadTiles.values()) if (r.mesh) r.mesh.visible = false; updateLOD(); dirty = true; }
let pendingRefresh = false; function refreshTiles() { pendingRefresh = true; dirty = true; }
function applyTile(t) {
  const bi = Math.floor(t.i / 4), bj = Math.floor(t.j / 4);
  if (BASE === 'map') {
    if (t.want >= 1) { const tx = texMap(t.i, t.j); if (tx) { if (t.u.tex.value !== tx) { t.u.tex.value = tx; t.u.rect.value.set(0, 0, 1, 1); } t.lvl = 3; return; } }
    if (farMapTex) { if (t.u.tex.value !== farMapTex) { t.u.tex.value = farMapTex; t.u.rect.value.copy(farRect(t.tx, t.tz)); } t.lvl = 4; return; }
  }
  if (t.want >= 2 && t.in18) { const tx = tex18(t.i, t.j); if (tx) { if (t.u.tex.value !== tx) { t.u.tex.value = tx; t.u.rect.value.set(0, 0, 1, 1); } t.lvl = 2; return; } }
  if (t.want >= 1) { const tx = tex16(bi, bj); if (tx) { if (t.u.tex.value !== tx) { t.u.tex.value = tx; t.u.rect.value.set((t.i - bi * 4) / 4, (t.j - bj * 4) / 4, .25, .25); } t.lvl = 1; return; } }
  if (t.u.tex.value !== farTex) { t.u.tex.value = farTex; t.u.rect.value.copy(farRect(t.tx, t.tz)); } t.lvl = 0;
}
const tv = new THREE.Vector3();
function tileDist(t) { const T = META.tile, p = cam.position; const dx = Math.max(t.tx - p.x, 0, p.x - (t.tx + T)), dz = Math.max(t.tz - p.z, 0, p.z - (t.tz + T)); const dy = Math.max(0, p.y - hAt(cl(p.x, t.tx, t.tx + T), cl(p.z, t.tz, t.tz + T))); return Math.hypot(dx, dz, dy); }
const frustum = new THREE.Frustum(), pm = new THREE.Matrix4(), tmpS = new THREE.Sphere();
function updateLOD(force) {
  pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); frustum.setFromProjectionMatrix(pm);
  const want18 = [];
  for (const t of tiles.values()) {
    const d = tileDist(t), bs = t.mesh.geometry.boundingSphere; tmpS.copy(bs); tmpS.radius += 120; const vis = frustum.intersectsSphere(tmpS); t.d = d; t.vis = vis;
    if (t.water) t.water.visible = waterOn && vis && level >= t.minThr - .05;
    let w = d < D16 ? 1 : 0; if (BASE === 'sat' && t.in18 && d < (LOW ? 1100 : 1700) && vis) { w = 2; want18.push([d, t]); }
    t.want = w;
  }
  want18.sort((a, b) => a[0] - b[0]); for (let k = MAX18; k < want18.length; k++) want18[k][1].want = 1;
  for (const t of tiles.values()) applyTile(t);
  applyLayerVis(); if (META && tiles.size) roadsNear(); treesDyn();
  // libera texturas antigas
  if (cacheM.size > MAXM) { const inUse = new Set([...tiles.values()].filter(t => t.lvl === 3).map(t => t.u.tex.value)); const old = [...cacheM.entries()].filter(([k, e]) => e.tex && !inUse.has(e.tex)).sort((a, b) => a[1].used - b[1].used); while (cacheM.size > MAXM && old.length) { const [k, e] = old.shift(); e.tex.dispose(); cacheM.delete(k); } }
  if (cache16.size > MAX16) { const inUse = new Set([...tiles.values()].filter(t => t.lvl === 1).map(t => t.u.tex.value)); const old = [...cache16.entries()].filter(([k, e]) => e.tex && !inUse.has(e.tex)).sort((a, b) => a[1].used - b[1].used); while (cache16.size > MAX16 && old.length) { const [k, e] = old.shift(); e.tex.dispose(); cache16.delete(k); } }
  if (cache18.size > MAX18 + 2) { const inUse = new Set([...tiles.values()].filter(t => t.lvl === 2).map(t => t.u.tex.value)); const old = [...cache18.entries()].filter(([k, e]) => e.tex && !inUse.has(e.tex)).sort((a, b) => a[1].used - b[1].used); while (cache18.size > MAX18 + 2 && old.length) { const [k, e] = old.shift(); e.tex.dispose(); cache18.delete(k); } }
}


/* ---------- ruas: asfalto, faixas e meio-fio vistos de perto (sobre a foto aérea real) ---------- */
const roadVS = `attribute vec4 aR; attribute float aL; attribute vec3 aO; attribute vec2 aC; uniform vec4 rect; uniform vec2 org; uniform float T; varying vec2 vUv; varying vec4 vR; varying float vL; varying float vD; varying vec3 vW; varying vec3 vO; varying vec2 vC;
void main(){ vR=aR; vL=aL; vO=aO; vC=aC; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vUv=rect.xy+((w.xz-org)/T)*rect.zw; vec4 mv=viewMatrix*w; vD=-mv.z; gl_Position=projectionMatrix*mv; }`;
const ROADN = `float hh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float nz(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}
float ln(float x,float c,float w,float a){ return 1.-smoothstep(w*.5-a,w*.5+a,abs(x-c)); }`;
// pista: asfalto, faixas pintadas (sem serrilhado), sarjeta e faixas de pedestres nas esquinas
const roadFS = `#define SH5
uniform sampler2D tex; uniform sampler2D dtex; uniform sampler2D tAsph; uniform sampler2D tMacro; uniform sampler2D tSoil; uniform vec3 fogC; uniform float fogD; uniform float wet; uniform float osm; varying vec2 vUv; varying vec4 vR; varying float vL; varying float vD; varying vec3 vW; varying vec3 vO; varying vec2 vC; ${FOGF} ${ROADN} ${LIGHT}
void main(){ float fade=smoothstep(1300.,450.,vD); if(fade<.01) discard;
 float kind=floor(vR.z+.5), halfW=vR.w>0.?abs(vR.w):3.; float ac=vR.x*halfW, al=vR.y; float A=max(fwidth(ac),.003)*.8, B=max(fwidth(al),.003)*.8;
 vec3 img=texture2D(tex,clamp(vUv,.001,.999)).rgb; float g=dot(img,vec3(.3,.59,.11));
 float near=smoothstep(900.,160.,vD); float det=1.-smoothstep(.04,.25,A);
 vec2 p=mod(vW.xz,4096.); float big=nz(p*.12); float patch_=step(.9,nz(floor(p/3.)*.71+vec2(kind)));
 float ow=floor(vO.x+.5), lnN=floor(vO.y+.5), sf=floor(vO.z+.5);
 float mac=texture2D(tMacro,p/31.).r*2.; vec3 ta=texture2D(tAsph,p/2.1).rgb;
 vec3 asf=ta*(.9+.18*big)*mix(1.,mac,.8); asf*=1.-.06*patch_;
 float crk=(1.-smoothstep(.0,.018+A*.4,abs(nz(p*.55)-.5)))*smoothstep(.62,.8,nz(p*.11+3.)); asf*=1.-.32*crk*det;
 if(sf>1.5){ asf=texture2D(tSoil,p/2.9).rgb*vec3(1.06,.98,.9)*(.85+.2*big); }
 float lane=halfW*.5; float trk=ln(abs(ac),lane-.85,.5,.25)+ln(abs(ac),lane+.85,.5,.25); asf*=1.-.06*trk; asf*=1.+.05*ln(abs(ac),lane,.9,.3);
 asf*=1.-.32*wet;
 vec3 c=mix(mix(img,vec3(g),.45)*.85, asf, mix(kind>=30.?.7:.55, .97, near));
 float gut=smoothstep(halfW-.5,halfW-.12,abs(ac))*step(sf,1.5)*step(vC.x,al)*step(vC.y,vL-al); c=mix(c,c*.72+vec3(.03),gut*near);
 float mk=0.; vec3 mc=vec3(.93,.93,.9); float wear=(.66+.34*nz(p*3.))*(.8+.2*smoothstep(.2,.3,ta.r));
 float dash=1.-smoothstep(.45-B*.1,.45+B*.1,fract(al/7.));
 if(sf>.5){ }
 else if(ow>.5||ow<-.5){ float nl=max(lnN,halfW>=4.4?2.:1.); for(int i=1;i<4;i++){ if(float(i)<nl) mk=max(mk,ln(ac,-halfW+2.*halfW*float(i)/nl,.12,A)*dash); } if(kind>=40.) mk=max(mk,ln(abs(ac),halfW-.55,.12,A)); }
 else if(kind>=40.||lnN>=2.){ float y=max(ln(ac,.16,.12,A),ln(ac,-.16,.12,A)); if(y>0.){ mk=y; mc=vec3(.93,.74,.16); } if(lnN>=4.){ mk=max(mk,ln(abs(ac),halfW*.5,.12,A)*dash); } if(kind>=45.) mk=max(mk,ln(abs(ac),halfW-.55,.12,A)); }
 else if(kind>=30.&&halfW>=3.4&&osm<.5){ mk=ln(ac,0.,.12,A)*dash; }
 if(osm<.5&&kind>=30.&&kind<70.&&vL>30.){ float e=min(al,vL-al); float zb=step(2.5,e)*step(e,6.)*step(abs(ac),halfW-.5); float st=1.-smoothstep(.45-A,.45+A,abs(fract(ac/1.0)-.5)*2.); if(zb>.5){ mk=max(mk,st); mc=vec3(.94,.94,.92); } }
 float clr=step(vC.x,al)*step(vC.y,vL-al); mk*=clr;
 c=mix(c,mc,mk*wear*near*mix(.55,.92,det)); c*=mix(.56,1.08,shadowAt(vW,vec3(0,1,0)));
 gl_FragColor=vec4(mix(grade(c),fogC,fogF(vD)),fade*(1.-smoothstep(halfW-.02,halfW+.04,abs(ac)))); }`;
// calçada elevada: piso (bloco de concreto ou pedra irregular, conforme a rua), meio-fio de concreto com a face iluminada
const walkFS = `#define SH5
uniform sampler2D tex; uniform sampler2D tWalk; uniform sampler2D tWalk2; uniform sampler2D tConc; uniform vec3 fogC; uniform float fogD; uniform float wet; varying vec2 vUv; varying vec4 vR; varying float vL; varying float vD; varying vec3 vW; varying vec3 vO; varying vec2 vC; ${FOGF} ${ROADN} ${LIGHT}
void main(){ float fade=smoothstep(900.,300.,vD); if(fade<.01) discard;
 float x=vR.x, al=vR.y, sw=vR.w; float A=max(fwidth(x),.003)*.8; float near=smoothstep(520.,90.,vD);
 vec3 img=texture2D(tex,clamp(vUv,.001,.999)).rgb;
 float typ=vR.z;
 vec2 pw=mod(vW.xz,4096.); vec2 q=mix(vec2(al,x),pw,step(.5,vO.x));
 vec3 pc; if(typ>.5) pc=texture2D(tWalk2,pw/2.4).rgb*1.05; else pc=texture2D(tWalk,q/1.8).rgb;
 pc*=.93+.12*nz(pw*.45);
 float curb=1.-smoothstep(.15-A,.15+A,x);
 if(x<.3){ vec3 cb=texture2D(tConc,pw/1.3).rgb*1.7*(.95+.08*nz(vec2(al*.9,3.))); pc=mix(pc,cb,curb); pc*=1.-.2*(1.-smoothstep(.15,.27,x))*(1.-curb); }
 pc*=mix(1.,.8,step(x,-.001)); 
 pc*=1.-.3*wet;
 vec3 c=mix(img,pc,mix(.5,.97,near)); c*=mix(.56,1.08,shadowAt(vW+vec3(0.,.1,0.),vec3(0,1,0)));
 float aw=fade*(1.-smoothstep(sw-.22,sw,x)); if(aw<.04) discard;
 gl_FragColor=vec4(mix(grade(c),fogC,fogF(vD)),aw); }`;
let roadsReq = false; const roadTiles = new Map(); let roadMat0 = null;
const RW = sp => sp >= 70 ? 6.5 : sp >= 55 ? 5.5 : sp >= 45 ? 5 : sp >= 40 ? 4.5 : sp >= 30 ? 3.6 : sp >= 25 ? 3 : sp >= 15 ? 2.4 : 0;
function tY(x, z) { // altura igual à da malha do terreno (que é mais grossa que o relevo)
  const T = META.tile, NV = LOW ? 17 : 33, st = T / (NV - 1); const i = Math.floor((x - META.mx) / T), j = Math.floor((z - META.mz) / T); const tx = META.mx + i * T, tz = META.mz + j * T;
  const u = (x - tx) / st, v = (z - tz) / st, a = Math.floor(u), b = Math.floor(v), fu = u - a, fv = v - b; const X = c => tx + c * st, Z = c => tz + c * st;
  const h00 = hAt(X(a), Z(b)), h10 = hAt(X(a + 1), Z(b)), h01 = hAt(X(a), Z(b + 1)), h11 = hAt(X(a + 1), Z(b + 1)); // mesma triangulação da malha
  return fu + fv <= 1 ? h00 + fu * (h10 - h00) + fv * (h01 - h00) : h11 + (1 - fu) * (h01 - h11) + (1 - fv) * (h10 - h11);
}
let roadQueue = [], roadBusy = false;
function roadsNear() {
  if (!ROADS) { if (!roadsReq) { roadsReq = true; loadRoads().then(() => { dirty = true; }).catch(() => { }); } return; }
  if (!ROADS._byTile) { const m = new Map(), T = META.tile; ROADS.edges.forEach((e, ei) => { if (RW(e[3]) <= 0) return; const g = e[6], ks = new Set(); for (let i = 0; i < g.length; i += 2) { ks.add(Math.floor((g[i] - META.mx) / T) + ',' + Math.floor((g[i + 1] - META.mz) / T)); if (i + 2 < g.length) ks.add(Math.floor(((g[i] + g[i + 2]) / 2 - META.mx) / T) + ',' + Math.floor(((g[i + 1] + g[i + 3]) / 2 - META.mz) / T)); } for (const k of ks) { let a = m.get(k); if (!a) { a = []; m.set(k, a); } a.push(ei); } }); ROADS._byTile = m; }
  for (const t of tiles.values()) { const k = t.i + ',' + t.j; const want = BASE === 'sat' && t.vis && t.d < (LOW ? 700 : 1300) && (street || V.dist < 1800); const r = roadTiles.get(k);
    if (want && !r) { roadTiles.set(k, { mesh: null }); roadQueue.push(t); } else if (r && r.mesh) r.mesh.visible = BASE === 'sat' && (want || (t.d < 1600 && t.vis)); }
  if (!roadBusy && roadQueue.length) buildRoadTile(roadQueue.shift());
}
async function buildRoadTile(t) {
  roadBusy = true; const k = t.i + ',' + t.j, list = ROADS._byTile.get(k) || []; const pos = [], ar = [], al = [], ao = [], ac = [], idx = [], wpos = [], war = [], wal = [], wao = [], widx = []; let n = 0, wn = 0, t0 = performance.now();
  const inTile = (x, z) => x - t.tx >= 0 && x - t.tx < META.tile && z - t.tz >= 0 && z - t.tz < META.tile, HC = .15; // HC: altura do meio-fio
  // grade com os trechos de pista deste quadro: a calçada de uma rua não pode cair em cima do asfalto de outra (avenidas de pista dupla, alças)
  const SG = new Map(), CS = 24; for (const ej of list) { const p = edgeGeom(ej)._p, h2 = RW(ROADS.edges[ej][3]); for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i]; for (let cx = Math.floor((Math.min(a[0], b[0]) - h2) / CS); cx <= Math.floor((Math.max(a[0], b[0]) + h2) / CS); cx++) for (let cz = Math.floor((Math.min(a[1], b[1]) - h2) / CS); cz <= Math.floor((Math.max(a[1], b[1]) + h2) / CS); cz++) { const kk = cx + ',' + cz; let L = SG.get(kk); if (!L) SG.set(kk, L = []); L.push([ej, a[0], a[1], b[0], b[1], h2 - .25]); } } }
  const onRoad = (x, z, self) => { const L = SG.get(Math.floor(x / CS) + ',' + Math.floor(z / CS)); if (!L) return false; for (const [ej, ax, az, bx, bz, h2] of L) { if (ej === self) continue; const ux = bx - ax, uz = bz - az, tt = cl(((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz || 1), 0, 1); if (Math.hypot(x - ax - ux * tt, z - az - uz * tt) < h2) return true; } return false; };
  const wtyp = ei => ((ROADS.edges[ei][3] >= 40) !== (hsh(ei, 7.3) < .22)) ? 1 : 0;
  const wv = (x, z, dy, xx, alg, ei, sw, tot, world) => { wpos.push(x, tY(x, z) + dy, z); war.push(xx, alg, wtyp(ei), sw); wal.push(tot); wao.push(world, 0, 0); return wn++; };
  for (const ei of list) {
    if (performance.now() - t0 > 8) { await new Promise(r => setTimeout(r, 0)); t0 = performance.now(); }
    const e = ROADS.edges[ei], hw = RW(e[3]), g = e[6], P = []; for (let i = 0; i < g.length; i += 2) P.push([g[i], g[i + 1]]);
    const Q = [P[0]]; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.ceil(L / (LOW ? 14 : 11)); for (let s = 1; s <= m; s++) Q.push([a[0] + (b[0] - a[0]) * s / m, a[1] + (b[1] - a[1]) * s / m]); }
    let along = 0; const base = n; let tot = 0; for (let i = 1; i < Q.length; i++) tot += Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]);
    const oi = ROADS._osm && ROADS._osm.get(ei) || [0, 0, -1], sf = SURF(ei), sw = SWOF(ei);
    for (let i = 0; i < Q.length; i++) { const a = Q[Math.max(0, i - 1)], b = Q[Math.min(Q.length - 1, i + 1)]; let dx = b[0] - a[0], dz = b[1] - a[1]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L; if (i) along += Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]);
      const w = hw + .4; for (const sg of [-1, 1]) { const x = Q[i][0] - dz * w * sg, z = Q[i][1] + dx * w * sg; pos.push(x, tY(x, z) + .35, z); ar.push(sg * w / hw, along, e[3], hw); al.push(tot); ao.push(oi[0], oi[1], sf); ac.push(e._c0 || 0, e._c1 || 0); n++; }
      if (i && inTile((Q[i][0] + Q[i - 1][0]) / 2, (Q[i][1] + Q[i - 1][1]) / 2)) { const q = base + i * 2; idx.push(q - 2, q - 1, q, q - 1, q + 1, q); } }
    // calçada elevada dos dois lados, do fim de uma esquina ao começo da outra: face do meio-fio, piso e borda de fora
    if (sw) { const c0 = e._c0 || 0, c1 = e._c1 || 0, span = tot - c0 - c1; if (span > .8) { const m = Math.max(1, Math.ceil(span / (LOW ? 16 : 11))); let prev = null, pm = null, pb = null;
      for (let j = 0; j <= m; j++) { const sd = c0 + span * j / m, [px, pz, dx, dz] = endAt(ei, 0, sd), row = [], blk = [];
        for (const sg of [-1, 1]) { const nx = -dz * sg, nz = dx * sg, at = (ww, dy, xx) => wv(px + nx * ww, pz + nz * ww, dy, xx, sd, ei, sw, tot, 0); row.push(at(hw, .33, -HC), at(hw, .35 + HC, 0), at(hw + sw, .35 + HC, sw));
          blk.push(onRoad(px + nx * (hw + .15), pz + nz * (hw + .15), ei) || onRoad(px + nx * (hw + sw * .6), pz + nz * (hw + sw * .6), ei) || onRoad(px + nx * (hw + sw), pz + nz * (hw + sw), ei)); }
        if (prev && inTile((px + pm[0]) / 2, (pz + pm[1]) / 2)) for (const o of [0, 3]) { if (blk[o / 3] || pb[o / 3]) continue; for (let q = 0; q < 2; q++) { const a0 = prev[o + q], a1 = prev[o + q + 1], b0 = row[o + q], b1 = row[o + q + 1]; widx.push(a0, a1, b0, a1, b1, b0); } }
        prev = row; pm = [px, pz]; pb = blk; } } }
  }
  // cantos das esquinas (cruzamentos dentro deste quadro)
  for (const [nd, cs] of ROADS._corn) { const nx = ROADS.nodes[nd * 2], nz = ROADS.nodes[nd * 2 + 1]; if (!inTile(nx, nz)) continue;
    for (const { a, b, K, M } of cs) { const [ea, enda, hwa, swa, ca] = a, [eb, endb, hwb, swb, cb] = b; if (!swa && !swb) continue;
      const A = endAt(ea, enda, ca), B = endAt(eb, endb, cb), an = [-A[3], A[2]], bn = [B[3], -B[2]], tot = edgeGeom(ea)._c[ROADS.edges[ea]._c.length - 1], swm = Math.max(swa, swb);
      const top = (x, z, xx) => wv(x, z, .35 + HC, xx, 0, ea, swm, tot, 1), low = (x, z) => wv(x, z, .33, -HC, 0, ea, swm, tot, 1);
      const A1 = [A[0] + an[0] * hwa, A[1] + an[1] * hwa], A2 = [A[0] + an[0] * (hwa + swa), A[1] + an[1] * (hwa + swa)], B1 = [B[0] + bn[0] * hwb, B[1] + bn[1] * hwb], B2 = [B[0] + bn[0] * (hwb + swb), B[1] + bn[1] * (hwb + swb)];
      const curb = K ? [A1, K, B1] : [A1, B1], outer = K ? [A2, M, B2] : [A2, B2];
      const ct = curb.map(p => top(p[0], p[1], 0)), cl_ = curb.map(p => low(p[0], p[1])), ot = outer.map((p, i) => top(p[0], p[1], i === 0 ? swa : i === outer.length - 1 ? swb : swm));
      for (let i = 0; i + 1 < ct.length; i++) widx.push(cl_[i], ct[i], cl_[i + 1], ct[i], ct[i + 1], cl_[i + 1]); // face do meio-fio
      if (K) { widx.push(ct[1], ct[0], ot[0], ct[1], ot[0], ot[1], ct[1], ot[1], ot[2], ct[1], ot[2], ct[2]); } else widx.push(ct[0], ot[0], ot[1], ct[0], ot[1], ct[1]); } }
  if (n) { const U = { tex: t.u.tex, rect: t.u.rect, fogC: t.u.fogC, fogD: t.u.fogD, wet: t.u.wet, org: { value: new THREE.Vector2(t.tx, t.tz) }, T: { value: META.tile }, osm: { value: ROADS._pts ? 1 : 0 }, dtex: DTEX, tAsph: TX.asph, tMacro: TX.macro, tSoil: TX.soil, tWalk: TX.walk, tWalk2: TX.walk2, tConc: TX.conc, ...SU };
    const mk = (P, AR, AL, AO, AC, I, fs, ro, side) => { const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); gg.setAttribute('aR', new THREE.Float32BufferAttribute(AR, 4)); gg.setAttribute('aL', new THREE.Float32BufferAttribute(AL, 1)); gg.setAttribute('aO', new THREE.Float32BufferAttribute(AO, 3)); gg.setAttribute('aC', new THREE.Float32BufferAttribute(AC, 2)); gg.setIndex(I); gg.computeBoundingSphere();
      const mat = new THREE.ShaderMaterial({ extensions: { derivatives: true }, vertexShader: roadVS, fragmentShader: fs, transparent: true, depthWrite: side === THREE.DoubleSide, side, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: U });
      const m = new THREE.Mesh(gg, mat); m.renderOrder = ro; return m; };
    const m = mk(pos, ar, al, ao, ac, idx, roadFS, 2, THREE.FrontSide); if (widx.length) m.add(mk(wpos, war, wal, wao, new Float32Array(wn * 2), widx, walkFS, 1, THREE.DoubleSide)); const zb = zebraMesh(t, U); if (zb) m.add(zb); scene.add(m); roadTiles.set(k, { mesh: m }); dirty = true; }
  roadBusy = false;
}



/* ---------- árvores ----------
   Longe (por ladrilho, fixo): copa simples de 20 triângulos. Perto da câmera (conjunto dinâmico, refeito quando a câmera anda):
   até TREES.RM metros a copa tem gomos e folhagem; até TREES.RN metros a árvore é completa: tronco com casca, galhos e ramos de folhas
   (cartões com foto de folhas, recortados) em volta de um miolo mais escuro. Folhas e casca: fotos de uso livre (Poly Haven, CC0).
   A cor de cada árvore vem da foto de satélite. Há 2 formas-base; cada árvore ganha tamanho, giro, achatamento, tipo de folha e
   3 deformações misturadas por um número tirado da posição, então nenhuma fica igual à vizinha. */
const TLOB = [[[0, .12, 0, .80], [.50, -.02, .16, .50], [-.26, -.04, .50, .50], [-.48, .02, -.30, .52], [.20, -.05, -.52, .48], [.06, .44, -.04, .52]],
  [[0, .10, 0, .74], [.56, -.04, .10, .44], [.22, -.02, .56, .42], [-.36, -.04, .46, .44], [-.58, 0, -.08, .42], [-.24, -.03, -.54, .42], [.34, -.04, -.48, .44], [.22, .40, .10, .42], [-.20, .38, -.14, .44]]];
const v3x = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], v3n = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
function crownFn(L) { // superfície da copa = união suave de esferas (gomos), vista do centro; devolve ponto e normal para uma direção
  const O = [0, .05, 0], K = 12;
  const P = (dx, dy, dz) => { const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; let s = 0, best = 0, bi = 0;
    for (let i = 0; i < L.length; i++) { const c = L[i], ox = O[0] - c[0], oy = O[1] - c[1], oz = O[2] - c[2], b = dx * ox + dy * oy + dz * oz, disc = b * b - (ox * ox + oy * oy + oz * oz - c[3] * c[3]); if (disc <= 0) continue; const t = -b + Math.sqrt(disc); if (t <= 0) continue; s += Math.exp(K * t); if (t > best) { best = t; bi = i; } }
    const t = Math.log(s) / K; let x = O[0] + dx * t, y = O[1] + dy * t, z = O[2] + dz * t; if (y < -.56) { const k = -.56 - y; y = -.56 - k * .4; x *= 1 - k * .4; z *= 1 - k * .4; } return [x, y, z, t, bi]; };
  const Nf = (dx, dy, dz) => { const d = v3n([dx, dy, dz]), p = P(d[0], d[1], d[2]), e1 = v3n(v3x(d, Math.abs(d[1]) < .9 ? [0, 1, 0] : [1, 0, 0])), e2 = v3x(d, e1), h = .07;
    const p1 = P(d[0] + h * e1[0], d[1] + h * e1[1], d[2] + h * e1[2]), p2 = P(d[0] + h * e2[0], d[1] + h * e2[1], d[2] + h * e2[2]);
    let n = v3n(v3x([p1[0] - p[0], p1[1] - p[1], p1[2] - p[2]], [p2[0] - p[0], p2[1] - p[1], p2[2] - p[2]])); if (n[0] * d[0] + n[1] * d[1] + n[2] * d[2] < 0) n = [-n[0], -n[1], -n[2]];
    const c = L[p[4]], cn = v3n([p[0] - c[0], p[1] - c[1], p[2] - c[2]]); return [p, v3n([n[0] * .55 + cn[0] * .45, n[1] * .55 + cn[1] * .45, n[2] * .55 + cn[2] * .45])]; };
  return { P, Nf, L };
}
const trnd = s => { let a = s >>> 0; return () => ((a = (a * 1103515245 + 12345) >>> 0) / 4294967296); };
const TFLD = (() => { const r = trnd(4242), F = []; for (let j = 0; j < 3; j++) { const T = []; for (let m = 0; m < 3; m++) { const th = r() * 6.283, y = r() * 2 - 1, q = Math.sqrt(1 - y * y); T.push([q * Math.cos(th), y, q * Math.sin(th), 2.2 + r() * 2.2, r() * 6.283]); } F.push(T); }
  return (dx, dy, dz) => F.map(T => { let s = 0; for (const t of T) s += Math.sin((dx * t[0] + dy * t[1] + dz * t[2]) * t[3] + t[4]); return s * .04; }); })();
function icoIdx(det) { const g = new THREE.IcosahedronGeometry(1, det), p = g.attributes.position, map = new Map(), dirs = [], idx = [];
  for (let i = 0; i < p.count; i++) { const k = Math.round(p.getX(i) * 1e4) + ',' + Math.round(p.getY(i) * 1e4) + ',' + Math.round(p.getZ(i) * 1e4); let j = map.get(k); if (j === undefined) { j = dirs.length; map.set(k, j); dirs.push([p.getX(i), p.getY(i), p.getZ(i)]); } idx.push(j); }
  g.dispose(); return { dirs, idx }; }
const tgNew = () => ({ p: [], n: [], d: [], o: [], u: [], k: [], i: [] });
function tgBlob(G, C, det, sc, kind, aoMul) { const { dirs, idx } = icoIdx(det), b = G.p.length / 3;
  for (const d of dirs) { const [p, n] = C.Nf(d[0], d[1], d[2]), f = TFLD(d[0], d[1], d[2]); G.p.push(p[0] * sc, p[1] * sc, p[2] * sc); G.n.push(n[0], n[1], n[2]); G.d.push(f[0] * sc, f[1] * sc, f[2] * sc);
    G.o.push((.58 + .42 * cl((p[3] - .66) / .32)) * (.68 + .32 * cl((p[1] + .55) / .55)) * aoMul); G.u.push(0, 0); G.k.push(kind); }
  for (const j of idx) G.i.push(b + j); }
function tgTube(G, cen, rad, ns, kind, uRep, vRep) { // tubo ao longo dos centros "cen" com raios "rad"
  const b = G.p.length / 3, m = cen.length, ov = [cen[m - 1][0] - cen[0][0], 0, cen[m - 1][2] - cen[0][2]], ax = Math.hypot(ov[0], ov[2]) < 1e-3 ? [1, 0, 0] : v3n([-ov[2], 0, ov[0]]);
  for (let j = 0; j < m; j++) { const a = cen[Math.max(0, j - 1)], c = cen[Math.min(m - 1, j + 1)], t = v3n([c[0] - a[0], c[1] - a[1], c[2] - a[2]]), k = ax[0] * t[0] + ax[1] * t[1] + ax[2] * t[2], e1 = v3n([ax[0] - t[0] * k, ax[1] - t[1] * k, ax[2] - t[2] * k]), e2 = v3x(t, e1);
    for (let s = 0; s <= ns; s++) { const an = s / ns * 6.2832, cs = Math.cos(an), sn = Math.sin(an), nx = e1[0] * cs + e2[0] * sn, ny = e1[1] * cs + e2[1] * sn, nz = e1[2] * cs + e2[2] * sn;
      G.p.push(cen[j][0] + nx * rad[j], cen[j][1] + ny * rad[j], cen[j][2] + nz * rad[j]); G.n.push(nx, ny, nz); G.d.push(0, 0, 0); G.o.push(1); G.u.push(s / ns * uRep, j / (m - 1) * vRep); G.k.push(kind); } }
  for (let j = 0; j < m - 1; j++) for (let s = 0; s < ns; s++) { const a = b + j * (ns + 1) + s, c = a + ns + 1; G.i.push(a, a + 1, c, a + 1, c + 1, c); } }
function tgCards(G, C, n, s0, s1, seed) { const r = trnd(seed), O = [0, .05, 0];
  for (const [part, f0, f1, szm, aom, tilt] of [[.62, .86, 1.04, 1.05, 1, .34], [.38, .56, .76, 1.12, .7, .55]]) { const m = Math.round(n * part); // camada de fora (a que se vê) e camada de dentro (dá profundidade e fecha os vãos)
    for (let k = 0; k < m; k++) { const y = 1 - (k + .5) / m * 1.56, q = Math.sqrt(Math.max(0, 1 - y * y)), th = k * 2.39996 + r() * .5 + part * 9, d = [q * Math.cos(th), y, q * Math.sin(th)];
      const [p, nl] = C.Nf(d[0], d[1], d[2]), f = f0 + r() * (f1 - f0), c = [O[0] + (p[0] - O[0]) * f, O[1] + (p[1] - O[1]) * f, O[2] + (p[2] - O[2]) * f];
      const nn = v3n([nl[0] * .7 + (r() * 2 - 1) * tilt, nl[1] * .7 + (r() * 2 - 1) * tilt, nl[2] * .7 + (r() * 2 - 1) * tilt]); // quase tangente à copa, com inclinação ao acaso
      const t1 = v3n(v3x(nn, Math.abs(nn[1]) < .9 ? [0, 1, 0] : [1, 0, 0])), t2 = v3x(nn, t1), a = r() * 6.283, ca = Math.cos(a), sa = Math.sin(a);
      const U = [t1[0] * ca + t2[0] * sa, t1[1] * ca + t2[1] * sa, t1[2] * ca + t2[2] * sa], V = [t2[0] * ca - t1[0] * sa, t2[1] * ca - t1[1] * sa, t2[2] * ca - t1[2] * sa], s = (s0 + r() * (s1 - s0)) * szm, cell = k & 1, fl = TFLD(d[0], d[1], d[2]);
      const ao = (.62 + .38 * cl((p[3] - .66) / .32)) * (.7 + .3 * cl((c[1] + .55) / .6)) * (.88 + r() * .24) * aom, b = G.p.length / 3;
      for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const x = c[0] + (U[0] * su + V[0] * sv) * s, yy = c[1] + (U[1] * su + V[1] * sv) * s, z = c[2] + (U[2] * su + V[2] * sv) * s; G.p.push(x, yy, z);
        const sn = v3n([x * .5 + c[0] * .5 - O[0], yy * .5 + c[1] * .5 - O[1], z * .5 + c[2] * .5 - O[2]]), mm = v3n([sn[0] * .75 + nl[0] * .25, sn[1] * .75 + nl[1] * .25, sn[2] * .75 + nl[2] * .25]); // normal "de esfera": a luz varia suave pela copa toda
        G.n.push(mm[0], mm[1], mm[2]); G.d.push(fl[0], fl[1], fl[2]); G.o.push(ao); G.u.push(cell * .5 + (su > 0 ? .47 : .03), .5 + (sv > 0 ? .47 : .03)); G.k.push(.5); }
      G.i.push(b, b + 1, b + 2, b, b + 2, b + 3); } } }
function tgGeo(G, near) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(G.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(G.n, 3)); g.setAttribute('aD', new THREE.Float32BufferAttribute(G.d, 3)); g.setAttribute('aO', new THREE.Float32BufferAttribute(G.o, 1));
  if (near) { g.setAttribute('uv', new THREE.Float32BufferAttribute(G.u, 2)); g.setAttribute('aLeafCard', new THREE.Float32BufferAttribute(G.k, 1)); }
  g.setIndex(G.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(G.i, 1) : new THREE.Uint16BufferAttribute(G.i, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2); return g; }
function crownNearGeo(C, nCards, s0, s1, seed) { const G = tgNew(); tgBlob(G, C, 1, TCORE, .1, .8);
  for (let i = 1; i < C.L.length; i++) { const c = C.L[i], B0 = [0, -.74, 0], Q = [c[0] * .22, -.36, c[2] * .22], E = [c[0] * .92, c[1] + .06, c[2] * .92], m = LOW ? 3 : 4, cen = [], rad = []; // galho: do topo do tronco até dentro do gomo
    for (let j = 0; j < m; j++) { const u = j / (m - 1), w = 1 - u; cen.push([w * w * B0[0] + 2 * w * u * Q[0] + u * u * E[0], w * w * B0[1] + 2 * w * u * Q[1] + u * u * E[1], w * w * B0[2] + 2 * w * u * Q[2] + u * u * E[2]]); rad.push((.062 * w + .016 * u) * (c[3] / .5)); }
    tgTube(G, cen, rad, LOW ? 3 : 4, 1, 1, 2.2); }
  tgCards(G, C, nCards, s0, s1, seed); return tgGeo(G, true); }
function trunkGeo(ns, ts) { const G = tgNew(), cen = [], rad = []; for (const t of ts) { cen.push([2.6 * t * (1 - t) * Math.sin(t * 4.1 + 1), t, 2.2 * t * (1 - t) * Math.cos(t * 3.3)]); rad.push(.6 + .4 * (1 - t) + (ts.length > 2 ? .9 * Math.exp(-t * 16) : .2 * (1 - t))); }
  tgTube(G, cen, rad, ns, 1, 2, 1); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(G.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(G.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(G.u, 2)); g.setIndex(G.i); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2); return g; }
const TCORE = .64; // miolo da copa de perto (escuro, por trás das folhas); na sombra ele é desenhado maior, do tamanho da copa
const TREEC = `const vec3 CANM=vec3(.232,.295,.135); const vec3 LFM=vec3(.292,.369,.171); const vec3 LFM2=vec3(.312,.392,.191);`;
const treeVS = `attribute vec3 aD; attribute float aO; uniform vec4 dyn; uniform float wind; uniform float time;
varying vec3 vC; varying vec3 vN; varying vec3 vWp; varying float vD; varying vec3 vQ; varying float vA; varying float vR;
#ifdef NEAR
attribute float aLeafCard; varying float vM; varying vec2 vUv;
#endif
void main(){ mat4 im=instanceMatrix;
#ifdef FAR
 vec3 dl=im[3].xyz-dyn.xyz; if(dot(dl,dl)<dyn.w){ gl_Position=vec4(2.,2.,2.,1.); return; }
 im[0][3]=0.;
#endif
 vec3 o=im[3].xyz; float seed=fract(sin(dot(o.xz,vec2(12.9898,78.233)))*43758.5453);
 vec3 wg=vec3(fract(seed*7.13),fract(seed*13.71),fract(seed*29.37))*2.-1.;
 vec3 p=position; p+=normalize(p-vec3(0.,.05,0.))*dot(aD,wg);
 vec4 w=modelMatrix*im*vec4(p,1.);
#ifndef FAR
 float sw=wind*(p.y+.8); w.x+=sin(time*1.9+seed*40.+p.y*1.7)*sw*.07+sin(time*5.3+p.x*9.+seed*17.)*wind*.025; w.z+=cos(time*1.6+seed*31.+p.y*1.3)*sw*.05;
#endif
 vWp=w.xyz; vN=normalize(mat3(im)*normal); vQ=(w.xyz-o)*.5; vA=aO; vR=length(im[2].xyz);
 vec3 ic=vec3(1.);
#ifdef USE_INSTANCING_COLOR
 ic=instanceColor;
#endif
 vC=ic;
#ifdef NEAR
 vM=aLeafCard; vUv=uv; if(aLeafCard>.25&&aLeafCard<.75) vUv.y-=.5*step(.68,fract(seed*91.7));
#endif
 vec4 mv=viewMatrix*w; vD=-mv.z; gl_Position=projectionMatrix*mv; }`;
const treeFS = `uniform sampler2D tLeaf; uniform sampler2D tCanopy; uniform sampler2D tBark; uniform vec3 sun; uniform vec3 fogC; uniform float fogD; uniform float wet; uniform vec3 camP; uniform float matOn;
varying vec3 vC; varying vec3 vN; varying vec3 vWp; varying float vD; varying vec3 vQ; varying float vA; varying float vR;
#ifdef NEAR
varying float vM; varying vec2 vUv;
#endif
${FOGF} ${LIGHT} ${TREEC}
vec3 canopy(vec3 n){ vec3 an=abs(n); vec2 u=an.y>max(an.x,an.z)?vQ.xz:(an.x>an.z?vQ.zy:vQ.xy); return texture2D(tCanopy,u).rgb; }
void main(){ vec3 n=normalize(vN); vec3 V=normalize(camP-vWp); vec3 base=vC; float ao=vA; float leafy=1.; float off=0.;
#ifdef NEAR
 if(vM>.75){ base=texture2D(tBark,vUv).rgb*.9; leafy=0.; ao=1.; off=.3*vR; }
 else if(vM>.25){ vec4 t=texture2D(tLeaf,vUv); float lod=clamp(log2(max(length(dFdx(vUv)),length(dFdy(vUv)))*1024.+.0001),0.,5.); float eo=abs(dot(normalize(cross(dFdx(vWp),dFdy(vWp))),V));
  if(t.a<mix(.45,.2,lod*.2)+smoothstep(.36,.12,eo)) discard; base=vC*(t.rgb/max(t.a,.05))/(vUv.y>.5?LFM:LFM2); off=.3*vR; }
 else { base=vC*canopy(n)/CANM*.6; off=.3*vR; }
#endif
#ifdef MID
 vec3 tc=canopy(n); float ndv=abs(dot(n,V)); if(ndv<.4&&dot(tc,vec3(.3,.6,.1))<(1.3-ndv*2.6)*.26) discard;
 base=vC*pow(tc/CANM,vec3(1.25))*.84;
#endif
#ifdef FAR
 base=vC*.84;
#endif
 base=mix(base,vec3(dot(base,vec3(.3,.59,.11))),.1*leafy);
 float wrap=clamp(dot(n,sun)*.62+.38,0.,1.); float s=shadowAt(vWp+n*off,n);
 vec3 c=base*(amb(n)*(.46+.46*ao)+SUNC*(.6*wrap*s)*ao);
 c+=base*vec3(.5,.62,.2)*(pow(max(dot(-V,sun),0.),3.)*s*.3*leafy);
 c*=(1.-.15*wet)*mix(1.3,1.,matOn); gl_FragColor=vec4(mix(grade(c),fogC,fogF(vD)),1.); }`;
const trunkVS = `varying vec3 vN; varying vec3 vWp; varying float vD; varying vec2 vUv; varying float vH;
void main(){ mat4 im=instanceMatrix; float L=length(im[1].xyz); vec4 w=modelMatrix*im*vec4(position,1.); vWp=w.xyz; vN=normalize(mat3(im)*vec3(normal.x,0.,normal.z)+vec3(0.,.0001,0.)); vUv=vec2(uv.x,uv.y*L/1.3); vH=position.y*L; vec4 mv=viewMatrix*w; vD=-mv.z; gl_Position=projectionMatrix*mv; }`;
const trunkFS = `uniform sampler2D tBark; uniform vec3 sun; uniform vec3 fogC; uniform float fogD; uniform float wet; varying vec3 vN; varying vec3 vWp; varying float vD; varying vec2 vUv; varying float vH; ${FOGF} ${LIGHT}
void main(){ vec3 n=normalize(vN); vec3 base=texture2D(tBark,vUv).rgb*mix(.68,.95,smoothstep(.3,1.5,vH)); float d=max(dot(n,sun),0.); float s=shadowAt(vWp,n);
 vec3 c=base*(amb(n)*.85+SUNC*.6*d*s); c*=1.-.25*wet; gl_FragColor=vec4(mix(grade(c),fogC,fogF(vD)),1.); }`;
/* sombra: tudo que faz sombra é desenhado com este material só de profundidade. Ele some com as copas simples que já estão no
   conjunto dinâmico (marcadas no 4º número da 1ª coluna da matriz) e com os cartões de folhas (a sombra da árvore de perto vem do miolo e do tronco). */
const depthVS = `attribute float aLeafCard; uniform vec4 dyn;
void main(){ vec4 p=vec4(position,1.); if(aLeafCard>.05&&aLeafCard<.15) p.xyz*=${(.9 / TCORE).toFixed(3)};
#ifdef USE_INSTANCING
 mat4 im=instanceMatrix;
 if(im[0][3]>.5){ vec3 dl=im[3].xyz-dyn.xyz; if(dot(dl,dl)<dyn.w){ gl_Position=vec4(2.,2.,2.,1.); return; } im[0][3]=0.; }
 p=im*p;
#endif
 if(aLeafCard>.25&&aLeafCard<.75){ gl_Position=vec4(2.,2.,2.,1.); return; }
 gl_Position=projectionMatrix*modelViewMatrix*p; }`;
const TDYN = { value: new THREE.Vector4(0, 0, 0, 0) }, TWIND = { value: 0 }, TTIME = { value: 0 }, TWET = { value: 0 }, TCAM = { value: new THREE.Vector3() };
const TREES = { blk: new Map(), ready: false, at: null, dir: new THREE.Vector3(), ver: 0, verAt: -1, minD: 0, on: true, RN: LOW ? 110 : 150, RM: LOW ? 300 : 440, NN: LOW ? 170 : 380, NM: LOW ? 520 : 1500, nN: 0, nM: 0 };
function treesInit() {
  const uni = () => ({ sun: { value: SUN }, fogC: { value: FOGC }, fogD: { value: FOGD }, wet: TWET, ...SU, dyn: TDYN, wind: TWIND, time: TTIME, camP: TCAM, matOn: MATON, tLeaf: TX.leaf, tCanopy: TX.canopy, tBark: TX.bark });
  const mat = (def, side) => new THREE.ShaderMaterial({ defines: { [def]: 1 }, extensions: { derivatives: true }, side: side || THREE.FrontSide, vertexShader: treeVS, fragmentShader: treeFS, uniforms: uni() });
  const C0 = crownFn(TLOB[0]), C1 = crownFn(TLOB[1]), blob = (C, det) => { const G = tgNew(); tgBlob(G, C, det, 1, 0, 1); return tgGeo(G, false); };
  TREES.gFar = blob(C0, 0); TREES.gMid = [blob(C0, LOW ? 1 : 2), blob(C1, LOW ? 1 : 2)];
  TREES.gNear = [crownNearGeo(C0, LOW ? 52 : 72, .24, .34, 7), crownNearGeo(C1, LOW ? 90 : 128, .17, .245, 9)];
  TREES.gTrunk = [trunkGeo(LOW ? 5 : 7, LOW ? [0, .06, .3, 1] : [0, .04, .12, .3, .62, 1]), trunkGeo(LOW ? 4 : 5, [0, 1])];
  TREES.mFar = mat('FAR'); TREES.mMid = mat('MID'); TREES.mNear = mat('NEAR', THREE.DoubleSide);
  TREES.mTrunk = new THREE.ShaderMaterial({ vertexShader: trunkVS, fragmentShader: trunkFS, uniforms: { sun: { value: SUN }, fogC: { value: FOGC }, fogD: { value: FOGD }, wet: TWET, ...SU, tBark: TX.bark } });
  const im = (g, m, n, col = true) => { const o = new THREE.InstancedMesh(g, m, n); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (col) { o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); o.instanceColor.setUsage(THREE.DynamicDrawUsage); } o.count = 0; o.frustumCulled = false; o.layers.enable(1); o.userData.kind = 'td'; scene.add(o); return o; };
  TREES.near = [im(TREES.gNear[0], TREES.mNear, TREES.NN), im(TREES.gNear[1], TREES.mNear, TREES.NN)]; TREES.mid = [im(TREES.gMid[0], TREES.mMid, TREES.NM), im(TREES.gMid[1], TREES.mMid, TREES.NM)];
  TREES.tNear = im(TREES.gTrunk[0], TREES.mTrunk, TREES.NN, false); TREES.tMid = im(TREES.gTrunk[1], TREES.mTrunk, TREES.NM, false); TREES.ready = true;
}
// medidas de uma árvore a partir da posição e do raio da copa (iguais em todos os níveis de detalhe)
function treeDims(x, z, r) { const h1 = hsh(x * .37, z * .53), h2 = hsh(z * .71 + 3.1, x * .29 - 1.7), rr = r * 1.08, sy = r * .95 * cl(1.1 - r * .05, .66, 1) * (.88 + h1 * .24), th = 1.5 + r * .36 + h2 * .9; return [rr, sy, th + sy * .74, ((x * 13.1 + z * 7.7) % 6.28 + 6.28) % 6.28, 1.2 + h2 * .22, r >= 4.3 ? 1 : 0]; } // [raio, meia-altura, altura do centro da copa sobre o chão, giro, brilho, forma]
function treeMat(a, o, x, y, z, rot, sx, sy, mark) { const c = Math.cos(rot), s = Math.sin(rot); a[o] = c * sx; a[o + 1] = 0; a[o + 2] = -s * sx; a[o + 3] = mark; a[o + 4] = 0; a[o + 5] = sy; a[o + 6] = 0; a[o + 7] = 0; a[o + 8] = s * sx; a[o + 9] = 0; a[o + 10] = c * sx; a[o + 11] = 0; a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1; }
function treesAdd(key, list) { // list: [x, z, r, cr, cg, cb, y] de um bloco; guarda para o conjunto dinâmico
  const n = list.length, arr = new Float32Array(n * 8), cells = new Map(); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < n; i++) { const t = list[i], o = i * 8, D = treeDims(t[0], t[1], t[2]); arr[o] = t[0]; arr[o + 1] = t[6]; arr[o + 2] = t[1]; arr[o + 3] = t[2]; arr[o + 4] = t[3] / 255 * D[4]; arr[o + 5] = t[4] / 255 * D[4] * 1.04; arr[o + 6] = t[5] / 255 * D[4]; arr[o + 7] = t[6] + D[2];
    const k = (Math.floor(t[0] / 64) + 512) * 1024 + Math.floor(t[1] / 64) + 512; let c = cells.get(k); if (!c) { c = []; cells.set(k, c); } c.push(i); x0 = Math.min(x0, t[0]); x1 = Math.max(x1, t[0]); z0 = Math.min(z0, t[1]); z1 = Math.max(z1, t[1]); }
  TREES.blk.set(key, { arr, cells, x0, x1, z0, z1 }); TREES.ver++; }
function treesDrop(key) { if (TREES.blk.delete(key)) TREES.ver++; }
const _tv = new THREE.Vector3();
function treesDyn(force) {
  if (!TREES.ready) return; const cp = cam.position, fw = cam.getWorldDirection(_tv), on = tOn;
  TCAM.value.copy(cp);
  if (!force && TREES.at && TREES.ver === TREES.verAt && TREES.on === on) { const mv = Math.hypot(cp.x - TREES.at[0], cp.y - TREES.at[1], cp.z - TREES.at[2]); if (mv < Math.max(5, TREES.minD * .07) && fw.dot(TREES.dir) > .985) return; }
  TREES.at = [cp.x, cp.y, cp.z]; TREES.dir.copy(fw); TREES.verAt = TREES.ver; TREES.on = on;
  const RM = TREES.RM, RM2 = RM * RM, RN2 = TREES.RN * TREES.RN, L = [];
  if (on) for (const B of TREES.blk.values()) { if (cp.x + RM < B.x0 || cp.x - RM > B.x1 || cp.z + RM < B.z0 || cp.z - RM > B.z1) continue; const a = B.arr;
    for (let cx = Math.floor((cp.x - RM) / 64); cx <= Math.floor((cp.x + RM) / 64); cx++) for (let cz = Math.floor((cp.z - RM) / 64); cz <= Math.floor((cp.z + RM) / 64); cz++) { const c = B.cells.get((cx + 512) * 1024 + cz + 512); if (!c) continue;
      for (const i of c) { const o = i * 8, dx = a[o] - cp.x, dy = a[o + 7] - cp.y, dz = a[o + 2] - cp.z, d2 = dx * dx + dy * dy + dz * dz; if (d2 >= RM2) continue; if (d2 > RN2 && dx * fw.x + dy * fw.y + dz * fw.z < -60) continue; L.push([d2, a, o]); } } }
  L.sort((p, q) => p[0] - q[0]); TREES.minD = L.length ? Math.sqrt(L[0][0]) : RM;
  let R2 = RM2; const cap = TREES.NM; if (L.length > cap) { R2 = L[cap][0]; L.length = cap; }
  const cnt = [0, 0, 0, 0]; let nt = 0, mt = 0, nNear = 0;
  const put = (M, k, a, o, D, mark) => { treeMat(M.instanceMatrix.array, k * 16, a[o], a[o + 7], a[o + 2], D[3], D[0], D[1], mark); const c = M.instanceColor.array; c[k * 3] = Math.min(1, a[o + 4]); c[k * 3 + 1] = Math.min(1, a[o + 5]); c[k * 3 + 2] = Math.min(1, a[o + 6]); };
  for (const [d2, a, o] of L) { const r = a[o + 3], D = treeDims(a[o], a[o + 2], r), f = D[5], near = d2 < RN2 && nNear < TREES.NN && cnt[f] < TREES.NN, yb = a[o + 1] - .4, top = a[o + 7] - .74 * D[1] + .06, tk = .12 + .045 * r;
    if (near) { put(TREES.near[f], cnt[f]++, a, o, D, 0); treeMat(TREES.tNear.instanceMatrix.array, nt++ * 16, a[o], yb, a[o + 2], D[3], tk, top - yb, 0); nNear++; }
    else { if (cnt[2 + f] >= TREES.NM || mt >= TREES.NM) continue; put(TREES.mid[f], cnt[2 + f]++, a, o, D, 0); treeMat(TREES.tMid.instanceMatrix.array, mt++ * 16, a[o], yb, a[o + 2], D[3], tk, top - yb + .25 * D[1], 0); } }
  const set = (M, n) => { M.count = n; M.visible = n > 0; M.instanceMatrix.needsUpdate = true; if (M.instanceColor) M.instanceColor.needsUpdate = true; };
  set(TREES.near[0], cnt[0]); set(TREES.near[1], cnt[1]); set(TREES.mid[0], cnt[2]); set(TREES.mid[1], cnt[3]); set(TREES.tNear, nt); set(TREES.tMid, mt);
  TREES.nN = nNear; TREES.nM = cnt[2] + cnt[3]; TDYN.value.set(cp.x, cp.y, cp.z, on ? R2 : 0); dirty = true;
}

/* ---------- sombras do sol (mapa de profundidade visto do sol, perto da câmera) e céu ---------- */
let SHD = null, sky = null;
function initShadow() { if (!DTEX.value) { makeDetailTex(); loadTX(); }
  const S = LOW ? 1536 : 3072; const rt = new THREE.WebGLRenderTarget(S, S, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  rt.depthTexture = new THREE.DepthTexture(S, S); rt.depthTexture.type = THREE.UnsignedIntType;
  const c = new THREE.OrthographicCamera(-1, 1, 1, -1, 10, 6000); c.layers.set(1);
  SHD = { rt, cam: c, S, mat: new THREE.ShaderMaterial({ index0AttributeName: 'position', vertexShader: depthVS, fragmentShader: 'void main(){ gl_FragColor=vec4(1.); }', uniforms: { dyn: TDYN } }), at: null, r: 0, t: 0 }; SU.sMap.value = rt.depthTexture; SU.sTex.value.set(S, S);
}
const BIAS = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
function updateShadow(dt, moving) {
  if (!SHD) return false; const alt = street ? 2 : V.dist;
  if (alt > 3200 || BASE !== 'sat') { if (SU.sOn.value) { SU.sOn.value = 0; return true; } return false; }
  const cx = street ? street.x : ctl.target.x, cz = street ? street.z : ctl.target.z, r = street ? 260 : cl(V.dist * 1.05, 180, 1500);
  SHD.t += dt; const moved = !SHD.at || Math.hypot(SHD.at[0] - cx, SHD.at[1] - cz) > r * .06 || Math.abs(SHD.r - r) / r > .12;
  if (!moved && !(moving && SHD.t > .2) && SU.sOn.value) return false;
  SHD.t = 0; SHD.at = [cx, cz]; SHD.r = r; const cy = hAt(cx, cz);
  const tex = (2 * r) / SHD.S; // alinha ao texel para a sombra não tremer
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), SUN).normalize(), upv = new THREE.Vector3().crossVectors(SUN, right).normalize();
  const ctr = new THREE.Vector3(cx, cy, cz); const a = Math.round(ctr.dot(right) / tex) * tex - ctr.dot(right), b = Math.round(ctr.dot(upv) / tex) * tex - ctr.dot(upv); ctr.addScaledVector(right, a).addScaledVector(upv, b);
  const c = SHD.cam; c.left = -r; c.right = r; c.top = r; c.bottom = -r; c.near = 10; c.far = 6000; c.position.copy(ctr).addScaledVector(SUN, 3000); c.up.copy(upv); c.lookAt(ctr); c.updateProjectionMatrix(); c.updateMatrixWorld();
  const sv = [sky && sky.visible, rainLines && rainLines.visible]; if (sky) sky.visible = false; if (rainLines) rainLines.visible = false;
  scene.overrideMaterial = SHD.mat; const cc = R.getClearAlpha(); R.setRenderTarget(SHD.rt); R.clear(true, true, false); R.render(scene, c); R.setRenderTarget(null); scene.overrideMaterial = null;
  if (sky) sky.visible = sv[0]; if (rainLines) rainLines.visible = sv[1];
  SU.sM.value.copy(BIAS).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse); SU.sOn.value = 1; return true;
}
const skyFS = `uniform vec3 sun; uniform vec3 fogC; varying vec3 vDir;
float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*ns(p);p*=2.03;a*=.5;}return s;}
void main(){ vec3 d=normalize(vDir); float y=d.y; vec3 zen=vec3(.30,.50,.78), hor=vec3(.74,.83,.90);
 vec3 c=mix(hor,zen,pow(clamp(y,0.,1.),.55)); float sd=max(dot(d,sun),0.); c+=vec3(1.,.92,.75)*(pow(sd,700.)*2.2+pow(sd,24.)*.22+pow(sd,4.)*.07);
 if(y>.02){ vec2 q=d.xz/(y+.12)*1.4; float cl=smoothstep(.52,.78,fbm(q*.9+vec2(3.1,1.7))); float lit=.86+.14*smoothstep(.4,1.,sd); c=mix(c,vec3(.97,.97,.96)*lit-vec3(.09)*smoothstep(.62,.95,fbm(q*.9+vec2(3.3,1.9))),cl*smoothstep(.02,.22,y)*.9); }
 c=mix(c,fogC,smoothstep(.12,-.02,y)); gl_FragColor=vec4(c,1.); }`;
function initSky() {
  const g = new THREE.SphereGeometry(5000, 32, 16);
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: { sun: { value: SUN }, fogC: { value: FOGC } },
    vertexShader: `varying vec3 vDir; void main(){ vDir=position; vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position=p.xyww; }`, fragmentShader: skyFS });
  sky = new THREE.Mesh(g, m); sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);
}


// faixas de pedestre nos lugares reais (OpenStreetMap)
const zebraFS = `uniform vec3 fogC; uniform float fogD; uniform float wet; varying vec4 vR; varying float vD; varying vec3 vW; ${FOGF} ${LIGHT} ${ROADN}
void main(){ float fade=smoothstep(900.,250.,vD); if(fade<.01) discard; float x=vR.x, y=vR.y; float A=max(fwidth(x),.003)*.8;
 float st=1.-smoothstep(.25-A,.25+A,abs(fract(x/1.0)-.5)); float wear=.7+.3*nz(vW.xz*2.5); float edge=1.-smoothstep(1.55-A,1.6+A,abs(y));
 vec3 c=vec3(.93,.93,.9)*mix(.56,1.08,shadowAt(vW,vec3(0,1,0))); c*=1.-.25*wet; float a=st*wear*edge*fade; if(a<.02) discard;
 gl_FragColor=vec4(mix(grade(c),fogC,fogF(vD)),a); }`;
function zebraMesh(t, U) {
  if (!ROADS._pts) return null; const P = [], A = [], AL = [], AO = [], I = []; let n = 0;
  for (const [x, z, ei, d] of ROADS._pts.cx) { if (x < t.tx || x >= t.tx + META.tile || z < t.tz || z >= t.tz + META.tile) continue;
    const e = ROADS.edges[ei], hw = RW(e[3]); if (hw < 2.4) continue; const a = ptAt(ei, d - 1), b = ptAt(ei, d + 1); let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const W = hw - .3; for (const [u, v] of [[-W, -1.7], [W, -1.7], [-W, 1.7], [W, 1.7]]) { const px = x - dz * u + dx * v, pz = z + dx * u + dz * v; P.push(px, tY(px, pz) + .37, pz); A.push(u, v, 0, hw); AL.push(0); AO.push(0, 0, 0); }
    I.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); n += 4; }
  if (!n) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(A, 4)); g.setAttribute('aL', new THREE.Float32BufferAttribute(AL, 1)); g.setAttribute('aO', new THREE.Float32BufferAttribute(AO, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(new Float32Array(AO.length / 3 * 2), 2)); g.setIndex(I); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ extensions: { derivatives: true }, vertexShader: roadVS, fragmentShader: zebraFS, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: U })); m.renderOrder = 3; return m;
}
function mergeCol(list) { // [[geometria, [r,g,b]], ...] -> uma geometria com cor por vértice
  let n = 0; const G = list.map(([g, c]) => { const q = g.toNonIndexed(); n += q.attributes.position.count; return [q, c]; });
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3); let o = 0;
  for (const [g, c] of G) { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); for (let i = 0; i < g.attributes.position.count; i++) C.set(c, (o + i) * 3); o += g.attributes.position.count; }
  const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.BufferAttribute(P, 3)); m.setAttribute('normal', new THREE.BufferAttribute(N, 3)); m.setAttribute('color', new THREE.BufferAttribute(C, 3)); return m;
}


const POLE_W = [[-.4, 10.17], [.45, 10.17], [1.3, 10.17], [.24, 8.4], [.24, 8.0], [.24, 7.6], [-.16, 6.35], [.16, 6.1]]; // pontos dos fios no poste: 3 de média tensão, 3 de baixa, 2 de telefonia/internet
/* ---------- letreiros com o nome real das lojas (lugares do Overture/OSM), na fachada voltada para a rua ---------- */
let SIGNS = null;
const SIGN_COL = { food: ['#c62828', '#f2b705', '#d84315', '#6d1b1b'], shop: ['#1f4e9e', '#202124', '#7b1fa2', '#00796b', '#e65100', '#ad1457', '#f5f5f5'], health: ['#1b8a4b', '#0b6e4f', '#ffffff'], car: ['#0d47a1', '#263238', '#b71c1c'], svc: ['#37474f', '#5d4037', '#283593', '#f5f5f5'] };
function nearRoadPt(x, z) { let best = null; const T = META.tile, k = Math.floor((x - META.mx) / T) + ',' + Math.floor((z - META.mz) / T); const list = ROADS._byTile ? (ROADS._byTile.get(k) || []) : [];
  for (const ei of list) { const e = ROADS.edges[ei]; if (e[3] < 25) continue; const g = e[6]; for (let i = 0; i + 3 < g.length; i += 2) { const ax = g[i], az = g[i + 1], vx = g[i + 2] - ax, vz = g[i + 3] - az, l2 = vx * vx + vz * vz || 1e-9, t = cl(((x - ax) * vx + (z - az) * vz) / l2, 0, 1), px = ax + t * vx, pz = az + t * vz, d = Math.hypot(x - px, z - pz); if (!best || d < best[2]) best = [px, pz, d]; } }
  return best; }
function signCanvas() { const c = document.createElement('canvas'); c.width = 2048; c.height = 2048; return c; }
function buildSigns(cx, cz) {
  if (!SEARCH || !ROADS || !ROADS._byTile) return; const R0 = 420;
  if (SIGNS) { for (const m of SIGNS.meshes) { m.geometry.dispose(); m.material.map.dispose(); m.material.dispose(); scene.remove(m); } }
  SIGNS = { at: [cx, cz], meshes: [] };
  const groups = { food: 1, shop: 1, health: 1, car: 1, svc: 1 };
  const cand = SEARCH.places.filter(p => groups[p.g] && (p.q || 0) >= .5 && Math.hypot(p.x - cx, p.z - cz) < R0 && !/^Lugar$/.test(p.c) && !/^JamRock Skateboarding$/i.test(p.n));
  cand.sort((a, b) => Math.hypot(a.x - cx, a.z - cz) - Math.hypot(b.x - cx, b.z - cz));
  const used = new Map(); const signs = [];
  for (const p of cand) { if (signs.length >= (LOW ? 84 : 252)) break;
    let bb = null, bd = 22; for (const b of BLDS) { if (Math.abs(b.x - p.x) > 60 || Math.abs(b.z - p.z) > 60) continue; let dmin = 1e9; const P = b.P, n = P.length;
      let inside = false; for (let i = 0, j = n - 1; i < n; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > p.z) !== (zj > p.z) && p.x < (xj - xi) * (p.z - zi) / (zj - zi) + xi) inside = !inside; }
      if (inside) dmin = 0; else for (let i = 0; i < n; i++) { const a = P[i], c = P[(i + 1) % n], vx = c[0] - a[0], vz = c[1] - a[1], l2 = vx * vx + vz * vz || 1e-9, t = cl(((p.x - a[0]) * vx + (p.z - a[1]) * vz) / l2, 0, 1); dmin = Math.min(dmin, Math.hypot(p.x - a[0] - t * vx, p.z - a[1] - t * vz)); }
      if (dmin < bd) { bd = dmin; bb = b; } }
    if (!bb) continue; const rp = nearRoadPt(p.x, p.z); if (!rp || rp[2] > 45) continue;
    const P = bb.P, n = P.length, ccw = bb.A2 > 0; let be = -1, bs = -1e9;
    for (let i = 0; i < n; i++) { const a = P[i], c = P[(i + 1) % n], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 2.6) continue; let nx = (c[1] - a[1]) / L, nz = -(c[0] - a[0]) / L; if (!ccw) { nx = -nx; nz = -nz; }
      const mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2, tx = rp[0] - mx, tz = rp[1] - mz, tl = Math.hypot(tx, tz) || 1; const sc = (nx * tx + nz * tz) / tl * 2 - tl / 20 - Math.hypot(mx - p.x, mz - p.z) / 30; if (sc > bs) { bs = sc; be = i; } }
    if (be < 0 || bs < .6) continue; const k = bb.x + ',' + bb.z + ',' + be, slot = used.get(k) || 0; used.set(k, slot + 1); if (slot > 2) continue;
    const a = P[be], c = P[(be + 1) % n], L = Math.hypot(c[0] - a[0], c[1] - a[1]); let nx = (c[1] - a[1]) / L, nz = -(c[0] - a[0]) / L; if (!ccw) { nx = -nx; nz = -nz; }
    const ux = (c[0] - a[0]) / L, uz = (c[1] - a[1]) / L; const name = p.n.length > 26 ? p.n.slice(0, 25) + '…' : p.n;
    const w = Math.min(L - .5, cl(name.length * .3 + 1, 2.4, 9)), t0 = cl((p.x - a[0]) * ux + (p.z - a[1]) * uz, w / 2 + .25, L - w / 2 - .25) + (slot ? (slot % 2 ? 1 : -1) * Math.min(w + .4, L / 3) : 0);
    if (t0 - w / 2 < .1 || t0 + w / 2 > L - .1) continue;
    const tall = bb.floors >= 3, y0 = bb.base + .2 + (tall ? 3.15 : 2.35), hh = tall ? .78 : .6;
    signs.push({ name, g: p.g, cxs: a[0] + ux * t0 + nx * .07, czs: a[1] + uz * t0 + nz * .07, ux, uz, nx, nz, w, y0, hh }); }
  // atlas: 4 x 21 letreiros por textura
  for (let ai = 0; ai * 84 < signs.length; ai++) {
    const cv = signCanvas(), g = cv.getContext('2d'), part = signs.slice(ai * 84, ai * 84 + 84), P = [], UV = [], C = [];
    part.forEach((sg, i) => { const col = i % 4, row = Math.floor(i / 4), X = col * 512, Y = row * 97; const pal = SIGN_COL[sg.g] || SIGN_COL.svc; let h = 0; for (const ch of sg.name) h = (h * 31 + ch.charCodeAt(0)) >>> 0; const bg = pal[h % pal.length];
      g.fillStyle = bg; g.fillRect(X, Y, 512, 96); const lum = parseInt(bg.slice(1, 3), 16) * .3 + parseInt(bg.slice(3, 5), 16) * .59 + parseInt(bg.slice(5, 7), 16) * .11;
      g.fillStyle = lum > 150 ? '#1a1a1a' : '#ffffff'; let fs = 64; g.font = `700 ${fs}px "Barlow Condensed", Barlow, Arial Narrow, sans-serif`; const txt = sg.name.toUpperCase(); const maxW = 512 * .92 * Math.min(1, (sg.w / sg.hh) / (512 / 96)); while (g.measureText(txt).width > maxW && fs > 24) { fs -= 2; g.font = `700 ${fs}px "Barlow Condensed", Barlow, Arial Narrow, sans-serif`; }
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, X + 256, Y + 50); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(X, Y + 90, 512, 6);
      const u0 = X / 2048, u1 = (X + 512) / 2048, v0 = 1 - (Y + 96) / 2048, v1 = 1 - Y / 2048;
      const fl = (-sg.uz * sg.nx + sg.ux * sg.nz) < 0 ? -1 : 1, hx = sg.ux * sg.w / 2 * fl, hz = sg.uz * sg.w / 2 * fl, by = sg.y0, ty = sg.y0 + sg.hh, sh = .72 + .38 * Math.max(0, sg.nx * SUN.x + sg.nz * SUN.z);
      const q = [[sg.cxs - hx, by, sg.czs - hz, u0, v0], [sg.cxs + hx, by, sg.czs + hz, u1, v0], [sg.cxs + hx, ty, sg.czs + hz, u1, v1], [sg.cxs - hx, ty, sg.czs - hz, u0, v1]];
      for (const ix of [0, 1, 2, 0, 2, 3]) { const v = q[ix]; P.push(v[0], v[1], v[2]); UV.push(v[3], v[4]); C.push(sh, sh, sh); } });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); geo.computeBoundingSphere();
    const tex = new THREE.CanvasTexture(cv); tex.anisotropy = Math.min(8, R.capabilities.getMaxAnisotropy()); tex.minFilter = THREE.LinearMipMapLinearFilter;
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, side: THREE.FrontSide, fog: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); m.layers.enable(1); scene.add(m); SIGNS.meshes.push(m); }
  dirty = true;
}
function signsStep() { const show = (street || V.dist < 650) && BASE === 'sat' && bOn; if (SIGNS) for (const m of SIGNS.meshes) m.visible = show; if (!show) return;
  const cx = street ? street.x : ctl.target.x, cz = street ? street.z : ctl.target.z; if (!SIGNS || Math.hypot(SIGNS.at[0] - cx, SIGNS.at[1] - cz) > 180) { if (!SEARCH || !ROADS) { if (!ROADS) roadsNear(); return; } buildSigns(cx, cz); } }

/* ---------- carros: estacionados junto ao meio-fio e andando nas vias principais ---------- */
const carNVS = `attribute float aM; varying vec3 vL; varying vec3 vNl; varying vec3 vN; varying vec3 vC; varying vec3 vWp; varying float vD; varying float vM;
void main(){ vL=position; vNl=normal; vM=aM; vec4 w=modelMatrix*instanceMatrix*vec4(position,1.); vWp=w.xyz; vN=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal);
 #ifdef USE_INSTANCING_COLOR
 vC=instanceColor;
 #else
 vC=vec3(.8);
 #endif
 vec4 mv=viewMatrix*w; vD=-mv.z; gl_Position=projectionMatrix*mv; }`;
const CARENV = `float h1(float x){return fract(sin(x*12.9898)*43758.5453);}
vec3 envB(vec3 r){ vec3 skc=mix(fogC,vec3(.4,.55,.8),smoothstep(.1,.8,r.y)); return mix(mix(vec3(.12,.12,.115),vec3(.36,.37,.37),smoothstep(-.1,.03,r.y)),skc,smoothstep(.0,.35,r.y)); }
vec3 envR(vec3 r){ float a=atan(r.z,r.x)*.15915+.5, cl=floor(a*44.), hb=.03+.16*h1(cl)*h1(cl+.37), tr=.055+.03*sin(a*195.)+.02*sin(a*77.), sk=max(hb,tr);
 vec3 skc=mix(fogC,vec3(.38,.53,.78),smoothstep(.06,.75,r.y)); vec3 bc=tr>hb?vec3(.1,.13,.09):mix(vec3(.14,.15,.16),vec3(.36,.35,.33),h1(cl+.71));
 vec3 e=mix(vec3(.1,.1,.095),bc,smoothstep(-.03,.01,r.y)); return mix(e,skc,smoothstep(sk-.012,sk+.012,r.y)); }`;
// modelo de perto: cada face tem o seu material; a pintura reflete o céu, os vidros refletem a rua, faróis e lanternas brilham
const carNFS = `uniform vec3 sun; uniform vec3 fogC; uniform float fogD; uniform float wet; uniform vec3 cam; uniform vec4 shape; uniform float liv; varying vec3 vL; varying vec3 vNl; varying vec3 vN; varying vec3 vC; varying vec3 vWp; varying float vD; varying float vM; ${FOGF} ${LIGHT} ${CARENV}
void main(){ float m=floor(vM+.5), lv=floor(liv+.5), belt=shape.x; vec3 n=normalize(vN); vec3 v=normalize(cam-vWp); if(dot(n,v)<0.) n=-n; vec3 r=reflect(-v,n);
 float fr=.04+.96*pow(1.-max(dot(n,v),0.),5.); float swc=shadowAt(vWp,n); float nl=max(dot(n,sun),0.), rs=max(dot(r,sun),0.); float sp1=pow(rs,160.)*swc, sp2=pow(rs,14.)*swc;
 vec3 lit=amb(n)+SUNC*.62*nl*swc; bool side=abs(vNl.z)>.55; vec3 col;
 if(m<.5){ vec3 c=vC;
  if(lv>.5&&lv<1.5){ c=vec3(.9,.9,.89); if(side&&vL.y>belt-.40&&vL.y<belt-.10){ c=vec3(.93,.74,.08); if(vL.y>belt-.14||vL.y<belt-.36) c=vec3(.07,.09,.08); } }
  if(lv>1.5&&lv<2.5){ c=vec3(.9,.9,.89); if(side&&vL.y>belt-.40&&vL.y<belt-.16) c=vec3(.05,.27,.66); if(side&&vL.y>belt-.16&&vL.y<belt-.10) c=vec3(.95,.74,.1); }
  if(lv>2.5&&lv<3.5) c=vec3(.91,.91,.9);
  if(lv>3.5){ c=vL.y<1.3?vec3(.07,.27,.63):vec3(.9,.9,.89); if(side&&vL.y>1.18&&vL.y<1.3) c=vec3(.95,.76,.12); }
  float lum=dot(c,vec3(.33)); vec3 base=c*lit; col=mix(base,envB(r)*mix(vec3(.5+.5*lum),c*1.1,.25),fr*.5)+vec3(1.,.97,.9)*(sp1*1.5+sp2*.1);
  col*=mix(.84,1.,smoothstep(.2,.75,vL.y)); }
 else if(m<1.5){ col=mix(vec3(.02,.026,.032),envR(r)+vec3(.05)*exp(-abs(r.y)*30.),.16+.72*fr)+vec3(1.,.97,.9)*(sp1*2.4+sp2*.12); }
 else if(m<2.5){ col=vec3(.055,.055,.06)*(lit+.1)+envB(r)*fr*.2; }
 else if(m<3.5){ col=vec3(.03,.03,.034)*(lit+.15); }
 else if(m<4.5){ col=vec3(.5,.51,.54)*lit*.85+envB(r)*(.12+.4*fr)+vec3(1.,.97,.9)*sp2*.35; }
 else if(m<5.5){ col=mix(vec3(.7,.72,.74),envB(r),.3)*(.75+.35*lit.g)+vec3(1.,.97,.9)*(sp1*2.+.12); }
 else if(m<6.5){ col=vec3(.5,.035,.03)*(lit+.3)+envB(r)*fr*.3+vec3(1.,.3,.2)*sp1; }
 else if(m<7.9){ float t=(vM-7.)/.4; col=(t>.74?vec3(.05,.2,.6):vec3(.9,.9,.88))*(lit*.9+.1); }
 else if(m<8.5){ col=vec3(1.5,.14,.1); }
 else if(m<9.5){ col=(lv>.5&&lv<1.5)?vec3(1.5,.14,.1):vec3(.14,.33,1.5); }
 else if(m<11.5){ col=vec3(.74,.07,.05)*lit+envB(r)*fr*.3; }
 else { col=vec3(.4,.4,.42)*lit; }
 col*=mix(.74,1.,swc); col*=1.-.18*wet; gl_FragColor=vec4(mix(grade(col),fogC,fogF(vD)),1.); }`;
const carVS = `varying vec3 vL; varying vec3 vNl; varying vec3 vN; varying vec3 vC; varying vec3 vWp; varying float vD;
void main(){ vL=position; vNl=normal; vec4 w=modelMatrix*instanceMatrix*vec4(position,1.); vWp=w.xyz; vN=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal);
 #ifdef USE_INSTANCING_COLOR
 vC=instanceColor;
 #else
 vC=vec3(.8);
 #endif
 vec4 mv=viewMatrix*w; vD=-mv.z; gl_Position=projectionMatrix*mv; }`;
const carFS = `uniform vec3 sun; uniform vec3 fogC; uniform float fogD; uniform float wet; uniform vec3 cam; uniform vec4 shape; uniform float liv; uniform float kd; uniform vec3 whl; varying vec3 vL; varying vec3 vNl; varying vec3 vN; varying vec3 vC; varying vec3 vWp; varying float vD; ${FOGF} ${LIGHT}
float ch(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}
float h1(float x){return fract(sin(x*12.9898)*43758.5453);}
vec3 envB(vec3 r){ vec3 skc=mix(fogC,vec3(.4,.55,.8),smoothstep(.1,.8,r.y)); return mix(mix(vec3(.12,.12,.115),vec3(.36,.37,.37),smoothstep(-.1,.03,r.y)),skc,smoothstep(.0,.35,r.y)); } // reflexo borrado (verniz)
vec3 envR(vec3 r,float det){ // o que a lataria e os vidros refletem: céu (azul no alto, claro no horizonte), prédios e árvores na linha do horizonte, asfalto embaixo
 float a=atan(r.z,r.x)*.15915+.5, cl=floor(a*44.), hb=.03+.16*h1(cl)*h1(cl+.37), tr=.055+.03*sin(a*195.)+.02*sin(a*77.), sk=max(hb,tr)*det;
 vec3 skc=mix(fogC,vec3(.38,.53,.78),smoothstep(.06,.75,r.y));
 vec3 bc=tr>hb?vec3(.1,.13,.09):mix(vec3(.14,.15,.16),vec3(.36,.35,.33),h1(cl+.71));
 vec3 e=mix(vec3(.1,.1,.095),bc,smoothstep(-.03,.01,r.y)); return mix(e,skc,smoothstep(sk-.012,sk+.012,r.y)); }
void main(){ float belt=shape.x, roof=shape.y, L2=shape.z, bp=shape.w; vec3 n=normalize(vN); vec3 v=normalize(cam-vWp); vec3 r=reflect(-v,n); float lv=floor(liv+.5), kk=floor(kd+.5);
 float fw=max(fwidth(vL.x),fwidth(vL.y)); float det=1.-smoothstep(.012,.06,fw); // detalhe fino só de perto
 vec3 env=envB(r); // reflexo suave (barato); o nítido com prédios e árvores só nos vidros
 float fr=.04+.96*pow(1.-max(dot(n,v),0.),5.);
 vec3 c=vC; float swc=shadowAt(vWp,n); float rs=max(dot(r,sun),0.); float sp1=pow(rs,220.)*swc, sp2=pow(rs,16.)*swc;
 float az=abs(vL.z); bool side=abs(vNl.z)>.5;
 bool glass=false;
 if(vL.y>belt+.02 && vL.y<roof-.04 && vNl.y<.8){ glass=true; if(abs(vNl.z)>.5 && abs(vL.x-bp)<.07) glass=false; if(abs(vNl.z)>.6 && (vL.x>L2-.55||vL.x<-L2+.4)) glass=abs(vNl.x)>.2; }
 if(lv>2.5&&lv<3.5&&vL.x<1.15) glass=false; // ambulância: janela só na cabine
 if(lv>3.5){ glass=vL.y>1.3&&vL.y<2.6&&abs(vNl.y)<.8&&!(abs(vNl.z)>.6&&fract(vL.x/1.6)<.06); if(abs(vNl.x)>.6&&vL.x<0.) glass=vL.y>1.6&&vL.y<2.6; if(vNl.x>.6) glass=vL.y>1.05&&vL.y<2.5; } // ônibus: faixa de janelas e para-brisa grande
 // pinturas: ônibus azul e branco; viaturas brancas com faixas; ambulância branca com faixa vermelha
 if(lv>3.5) c=vL.y<1.25?vec3(.06,.26,.62):vec3(.9,.9,.89);
 if(lv>3.5&&vL.y>1.05&&vL.y<1.25&&abs(vNl.z)>.5) c=vec3(.95,.75,.1);
 if(lv>.5&&lv<1.5&&abs(vNl.z)>.5){ if(vL.y>belt-.40&&vL.y<belt-.10) c=vec3(.93,.74,.08); }
 if(lv>1.5&&lv<2.5&&abs(vNl.z)>.5){ if(vL.y>belt-.40&&vL.y<belt-.16) c=vec3(.05,.27,.66); if(vL.y>belt-.16&&vL.y<belt-.10) c=vec3(.95,.74,.1); }
 if(lv>2.5&&lv<3.5&&abs(vNl.z)>.5&&vL.y>.95&&vL.y<1.12) c=vec3(.75,.06,.05);
 bool bar=(lv>.5&&lv<3.5)&&vL.y>shape.y+.02&&(lv<2.5||vL.y>2.52);
 if(bar){ vec3 bc=(vL.z>0.||lv>2.5)?vec3(1.6,.15,.12):vec3(.15,.35,1.6); gl_FragColor=vec4(mix(bc,fogC,fogF(vD)),1.); return; }
 float wd=min(length(vec2(vL.x-whl.x,vL.y-whl.z)),length(vec2(vL.x-whl.y,vL.y-whl.z))); bool well=wd<whl.z+.09&&vL.y<whl.z*2.05+.04; // caixa de roda funda (escura por dentro)
 bool modern=(kk>.5&&kk<2.5)||(kk>4.5&&kk<5.5)||kk>7.5; // para-choque na cor do carro
 vec3 plast=vec3(.06,.06,.065)*(amb(n)+.45)+env*fr*.22;
 vec3 col;
 if(well){ col=vec3(.022,.022,.026)*(amb(n)+.25); }
 else if(glass){ col=mix(vec3(.02,.026,.03),envR(r,det)+vec3(.06)*exp(-abs(r.y)*30.),.14+.74*fr)+vec3(1.,.97,.9)*(sp1*2.4+sp2*.14);
  float trim=max(1.-smoothstep(0.,.045,vL.y-belt-.02),(1.-smoothstep(0.,.04,roof-.04-vL.y))*step(.5,abs(vNl.z))); col=mix(col,vec3(.025),trim*.9); } // borracha preta em volta do vidro
 else if(vL.y<.37){ col=vec3(.05,.05,.055)*(amb(n)+.3); }
 else { vec3 base=c*(amb(n)+SUNC*.55*max(dot(n,sun),0.)*swc); float lum=dot(c,vec3(.33)); base*=1.+(ch(floor(vL.xy*95.)+floor(vL.z*95.))-.5)*.05*det*(1.-lum); // flocado metálico (não no branco, que é tinta sólida)
  col=mix(base,env*mix(vec3(.5+.5*lum),c*1.1,.2),fr*.55)+vec3(1.,.97,.9)*(sp1*1.7+sp2*.12); // verniz: reflexo do entorno pelo ângulo (Fresnel) e brilho do sol
  if(lv<3.5){ // para-choques e plásticos conforme o modelo
   if(side){ if(kk>1.5&&kk<2.5&&(vL.y<.56||wd<whl.z+.17)) col=plast; } // SUV com moldura preta nas caixas de roda e embaixo
   else if(vL.y<.5){ if(kk>3.5&&kk<4.5){ if(vL.y>.37&&vL.y<.46) col=env*.85+vec3(1.)*sp1*3.; } // Fusca: para-choque cromado
    else if(!modern) col=mix(col,vec3(.14,.14,.15)*(amb(n)+.4)+env*fr*.3,.92); // para-choque cinza (carros mais antigos e picape)
    else if(vL.y<.41||(vNl.x>.55&&az<.5)) col=plast; } } // moderno: na cor do carro, com entrada de ar preta
  if(kk>2.5&&kk<3.5&&vNl.y>.7&&vL.y>1.&&vL.x<-.32&&vL.x>-2.36&&az<.72) col=vec3(.07,.07,.075)*(amb(n)+.3)*(1.+.3*step(.5,fract(vL.z*5.))); // picape: caçamba aberta com frisos
  if(side&&lv<2.5&&vL.y>.47&&vL.y<belt-.01){ float e=.004+fw*.8, g=max(1.-smoothstep(e,e+.008,abs(vL.x-bp)),1.-smoothstep(e,e+.008,abs(vL.x-(bp+1.02)))); if(bp-.92>-L2+.75) g=max(g,1.-smoothstep(e,e+.008,abs(vL.x-(bp-.92)))); col*=1.-.6*g*det; // frisos das portas
   float hd=step(abs(vL.y-(belt-.11)),.022)*(step(abs(vL.x-(bp+.66)),.085)+step(abs(vL.x-(bp-.4)),.085)*step(-L2+.75,bp-.92)); col=mix(col,col*.55+env*.25,hd*det); } // maçanetas
  col*=mix(.8,1.,smoothstep(.37,.75,vL.y)); } // poeira perto do chão
 // frente: faróis, grade e placa Mercosul; traseira: lanternas e placa
 if(!glass&&!well){
  if((vNl.x>.55||(kk>3.5&&kk<4.5&&vNl.x>.3))&&vL.x>L2*.6){ if(lv>3.5){ if(vL.y>2.5&&vL.y<2.85&&az<1.) col=vec3(1.,.55,.08)*(.6+.4*step(.5,fract(vL.z*9.))); if(vL.y>.65&&vL.y<.9&&az>.75) col=env*.4+vec3(.75); }
   else if(kk>3.5&&kk<4.5){ float d=length(vec2(vL.y-.74,az-.5)); if(d<.085){ vec3 hl=mix(vec3(.2,.22,.25),env,.6)+vec3(1.,.97,.9)*sp1*2.; col=mix(vec3(.62)+env*.3,hl,1.-smoothstep(.066,.078,d)); } } // Fusca: faróis redondos com aro cromado, sem grade
   else { if(vL.y>.6&&vL.y<.79&&az>.4){ col=mix(vec3(.2,.22,.25),env,.55)+vec3(1.,.97,.9)*sp1*2.; float edge=min(min(vL.y-.6,.79-vL.y),az-.4); col=mix(vec3(.04),col,smoothstep(.0,.025,edge)); col=mix(col,vec3(1.25,1.22,1.12),(1.-smoothstep(.0,.018,abs(vL.y-.755)))*step(.47,az)*.85); } if(vL.y>.47&&vL.y<.6&&az<.38) col=vec3(.04)*(1.+.8*step(.5,fract(vL.y*40.))); } } // farol: lente, contorno escuro e LED diurno; grade
  if(vNl.x<-.55&&vL.x<-L2*.6&&lv<3.5){ float y0=kk>3.5&&kk<4.5?.6:.66, y1=kk>3.5&&kk<4.5?.8:.9; if(vL.y>y0&&vL.y<y1&&az>.42){ float e=min(min(vL.y-y0,y1-vL.y),az-.42); // lanterna: lente vermelha em gomos, luz de ré branca e contorno escuro
    vec3 tl=vec3(.5,.03,.03)*(1.+.35*step(.5,fract((vL.y-y0)/.06)))+env*fr*.35+vec3(1.,.3,.2)*sp1*1.5; if(az<.5&&vL.y<y0+.09&&kk!=4.) tl=vec3(.78,.78,.76)+env*.12;
    col=mix(vec3(.03),tl,mix(1.,smoothstep(0.,.016,e),det)); } }
  if(vNl.x<-.55&&vL.x<-L2*.6&&lv>3.5&&vL.y>.65&&vL.y<.95&&az>.85) col=vec3(.55,.04,.03)+env*fr*.3; // ônibus: lanternas
  if(abs(vNl.x)>.55&&abs(vL.x)>L2*.6&&az<.2&&lv<3.5){ float y0=vNl.x>0.?.42:.58; if(vL.y>y0&&vL.y<y0+.13){ col=vec3(.92,.92,.9)*(amb(n)+.3); if(vL.y>y0+.105) col=vec3(.05,.2,.6); } } } // placa Mercosul
 col*=mix(.72,1.,swc); col*=1.-.2*wet; gl_FragColor=vec4(mix(grade(col),fogC,fogF(vD)),1.); }`;
/* Veículos: modelos low-poly de uso livre (CC0) — Quaternius "Cars Pack" e Rgsdev "Free Low Poly Vehicles Pack" —
   reescalados para medidas de carros daqui (m_cars.json). Cada tipo traz o modelo detalhado (de perto) e um perfil lateral para o modelo simples (de longe). */
let CARK = [], CARM = null, carsReq = false; const CK = { AMB: 0, BUS: 0, POL: 0, GM: 0 };
const CARSTY = { hatch: 5, hatchq: 0, sedan: 1, suv: 2, suvq: 2, pickup: 3, hatchm: 5, van: 6, sedanq: 1, fusca: 4, amb: 6, bus: 7, pol: 8, gm: 9 }; // estilo usado pelo desenho simples de longe
function b64arr(str, T) { const bin = atob(str), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new T(u.buffer); }
function setCarModels(j) { CARM = j; CARK = j.kinds.map(k => ({ ...k, sty: CARSTY[k.id] === undefined ? 5 : CARSTY[k.id] })); const ix = id => Math.max(0, CARK.findIndex(k => k.id === id)); CK.AMB = ix('amb'); CK.BUS = ix('bus'); CK.POL = ix('pol'); CK.GM = ix('gm'); }
const CARCOL = [[.86, .86, .85], [.86, .86, .85], [.86, .86, .85], [.86, .86, .85], [.64, .65, .67], [.64, .65, .67], [.64, .65, .67], [.45, .46, .48], [.45, .46, .48], [.45, .46, .48], [.08, .08, .09], [.08, .08, .09], [.08, .08, .09], [.55, .07, .06], [.55, .07, .06], [.12, .2, .4], [.6, .55, .45]]; // como a frota brasileira: muito branco, prata, cinza e preto
let CARS = null, carsOn = true, carMovT = 0, MLY = null; // MLY: objetos de rua detectados nas fotos do Mapillary (ODbL)
function carGeoms() {
  return CARK.map(k => {
    // de longe: perfil lateral extrudado + discos das rodas
    const sh = new THREE.Shape(k.p.map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ExtrudeGeometry(sh, { depth: k.w - .04, bevelEnabled: false, curveSegments: 1 });
    g.translate(0, 0, -(k.w - .04) / 2); g.computeVertexNormals();
    const wr = k.wr, wl = [], axl = k.axl;
    for (const sx of axl) for (const sz of [-1, 1]) { const c = new THREE.CircleGeometry(wr, LOW ? 6 : 8); if (sz < 0) c.rotateY(Math.PI); c.translate(sx, wr, sz * (k.w / 2 - .06 + .005)); wl.push(c); }
    // de perto: o modelo 3D (faces planas), com o material de cada face (0 pintura, 1 vidro, 2 plástico, 3 pneu, 4 aro, 5 farol, 6 lanterna, 7 placa, 8/9 giroflex, 11 faixa vermelha)
    const V = b64arr(k.v, Int16Array), T = b64arr(k.t, Uint16Array), M = b64arr(k.m, Uint8Array), nt = M.length, P = new Float32Array(nt * 9), N = new Float32Array(nt * 9), A = new Float32Array(nt * 3);
    let pf = [9, -9], pr = [9, -9]; for (let t = 0; t < nt; t++) if (M[t] === 7) for (let c = 0; c < 3; c++) { const i = T[t * 3 + c], x = V[i * 3] / 1000, y = V[i * 3 + 1] / 1000, q = x > 0 ? pf : pr; q[0] = Math.min(q[0], y); q[1] = Math.max(q[1], y); }
    for (let t = 0; t < nt; t++) { const p = []; for (let c = 0; c < 3; c++) { const i = T[t * 3 + c]; p.push(V[i * 3] / 1000, V[i * 3 + 1] / 1000, V[i * 3 + 2] / 1000); }
      const ux = p[3] - p[0], uy = p[4] - p[1], uz = p[5] - p[2], vx = p[6] - p[0], vy = p[7] - p[1], vz = p[8] - p[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      for (let c = 0; c < 3; c++) { const o = t * 9 + c * 3; P[o] = p[c * 3]; P[o + 1] = p[c * 3 + 1]; P[o + 2] = p[c * 3 + 2]; N[o] = nx; N[o + 1] = ny; N[o + 2] = nz;
        let m = M[t]; if (m === 7) { const q = p[c * 3] > 0 ? pf : pr; m = 7 + .4 * cl((p[c * 3 + 1] - q[0]) / Math.max(.01, q[1] - q[0]), 0, 1); } A[t * 3 + c] = m; } } // placa: a fração guarda a altura dentro da placa (faixa azul em cima)
    const gN = new THREE.BufferGeometry(); gN.setAttribute('position', new THREE.BufferAttribute(P, 3)); gN.setAttribute('normal', new THREE.BufferAttribute(N, 3)); gN.setAttribute('aM', new THREE.BufferAttribute(A, 1));
    return { g, wg: mergeGeo(wl), k, gN, axl, wr };
  });
}
function mergeGeo(list) { let n = 0; for (const g of list) n += g.toNonIndexed().attributes.position.count; const P = new Float32Array(n * 3), N = new Float32Array(n * 3); let o = 0;
  for (const g0 of list) { const g = g0.toNonIndexed(); P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; }
  const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.BufferAttribute(P, 3)); m.setAttribute('normal', new THREE.BufferAttribute(N, 3)); return m; }
function initCars() {
  if (CARS) return; const G = carGeoms(); const MAXP = LOW ? 600 : 1500, MAXM = LOW ? 50 : 130;
  const wheelMat = new THREE.MeshLambertMaterial({ color: 0x1b1b1c });
  const NN = LOW ? 24 : 60;
  CARS = { kinds: G.map(({ g, wg, k, gN, axl, wr }, ki) => {
    const U = { ...common(), ...SU, cam: { value: new THREE.Vector3() }, shape: { value: new THREE.Vector4(k.belt, k.roof, k.L, k.bp) }, liv: { value: k.liv || 0 }, kd: { value: k.sty }, whl: { value: new THREE.Vector3(axl[0], axl[axl.length - 1], wr) } };
    const mat = new THREE.ShaderMaterial({ extensions: { derivatives: true }, vertexShader: carVS, fragmentShader: carFS, uniforms: U }), matN = new THREE.ShaderMaterial({ vertexShader: carNVS, fragmentShader: carNFS, uniforms: U });
    const NK = k.liv ? 80 : MAXP + MAXM, NKN = k.liv ? 16 : NN; const body = new THREE.InstancedMesh(g, mat, NK), wh = new THREE.InstancedMesh(wg, wheelMat, NK), bodyN = new THREE.InstancedMesh(gN, matN, NKN);
    for (const m of [body, bodyN]) m.setColorAt(0, new THREE.Color(1, 1, 1)); for (const m of [body, wh, bodyN]) { m.layers.enable(1); m.count = 0; m.frustumCulled = false; scene.add(m); }
    return { body, wh, bodyN, mat, k, list: [], npF: 0, npN: 0 }; }), at: null, lodAt: null, mov: [], MAXM };
  { const bc = document.createElement('canvas'); bc.width = bc.height = 64; const bg = bc.getContext('2d'), gr = bg.createRadialGradient(32, 32, 3, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.78)'); gr.addColorStop(.5, 'rgba(0,0,0,.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); bg.fillStyle = gr; bg.fillRect(0, 0, 64, 64);
    CARS.blob = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(bc), color: 0xffffff, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), MAXP + MAXM + 200);
    CARS.blob.count = 0; CARS.blob.frustumCulled = false; CARS.blob.renderOrder = 3; scene.add(CARS.blob); } // sombra suave no chão embaixo de cada carro
  const B = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), Cy = (r, h, x, y, z, s = 8) => new THREE.CylinderGeometry(r, r, h, s).translate(x, y, z);
  const vm = new THREE.MeshLambertMaterial({ vertexColors: true });
  // poste de concreto da rede elétrica (padrão das ruas gaúchas): cruzeta com isoladores, armação da baixa tensão, luminária LED; x local aponta para a rua
  const conc = [.63, .62, .59], porc = [.80, .80, .77], dk = [.16, .16, .17];
  const poleG = mergeCol([[new THREE.CylinderGeometry(.085, .15, 10.5, 6).translate(0, 5.25, 0), conc], [B(2.3, .11, .1, .45, 10.0, 0), [.56, .55, .52]],
    ...POLE_W.slice(0, 3).map(([x, y]) => [Cy(.045, .17, x, y - .03, 0, 4), porc]), [B(.06, 1.15, .08, .12, 8.0, 0), dk], ...[8.4, 8.0, 7.6].map(y => [Cy(.04, .07, .19, y, 0, 4), porc]),
    [B(.2, .32, .14, -.12, 5.9, 0), dk]]);
  const lampG = mergeCol([[B(1.9, .06, .06, .95, 8.95, 0), [.5, .51, .53]], [B(.58, .13, .26, 1.85, 8.9, 0), [.42, .43, .45]], [B(.5, .02, .2, 1.85, 8.83, 0), [1.05, 1.03, .95]]]);
  CARS.poles = new THREE.InstancedMesh(poleG, vm, LOW ? 350 : 900);
  CARS.lamps = new THREE.InstancedMesh(lampG, vm, LOW ? 350 : 900); CARS.lamps.count = 0; CARS.lamps.frustumCulled = false; scene.add(CARS.lamps);
  // poste de luz de metal (luzes do Mapillary que não estão num poste da rede)
  CARS.lpole = new THREE.InstancedMesh(mergeCol([[new THREE.CylinderGeometry(.07, .11, 8, 8).translate(0, 4, 0), [.55, .57, .59]], [B(1.7, .08, .08, .8, 7.9, 0), [.55, .57, .59]], [B(.55, .13, .26, 1.6, 7.84, 0), [.42, .43, .45]], [B(.48, .02, .2, 1.6, 7.77, 0), [1.05, 1.03, .95]]]), vm, LOW ? 150 : 400);
  CARS.lpole.count = 0; CARS.lpole.frustumCulled = false; scene.add(CARS.lpole);
  // placas de trânsito: poste + chapa (verso cinza) e a face desenhada por tipo
  const signFace = t => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const ring = (fill) => { g.fillStyle = '#c8102e'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.fillStyle = fill || '#f6f6f2'; g.beginPath(); g.arc(64, 64, 47, 0, 7); g.fill(); };
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (t === 1) { g.fillStyle = '#c8102e'; g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * 6.2832; g.lineTo(64 + Math.cos(a) * 63, 64 + Math.sin(a) * 63); } g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 5; g.stroke(); g.fillStyle = '#fff'; g.font = '900 40px Arial, sans-serif'; g.fillText('PARE', 64, 66); }
    else if (t === 2) { g.fillStyle = '#f2c500'; g.beginPath(); g.moveTo(64, 2); g.lineTo(126, 64); g.lineTo(64, 126); g.lineTo(2, 64); g.closePath(); g.fill(); g.strokeStyle = '#111'; g.lineWidth = 6; g.stroke(); g.fillStyle = '#111'; g.font = '900 64px Arial, sans-serif'; g.fillText('!', 64, 68); }
    else if (t === 3) { g.fillStyle = '#0b6e3a'; g.fillRect(4, 22, 120, 84); g.strokeStyle = '#fff'; g.lineWidth = 4; g.strokeRect(9, 27, 110, 74); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(96, 64); g.lineTo(74, 44); g.lineTo(74, 56); g.lineTo(30, 56); g.lineTo(30, 72); g.lineTo(74, 72); g.lineTo(74, 84); g.closePath(); g.fill(); }
    else if (t === 4) { ring('#1f4fa0'); g.strokeStyle = '#c8102e'; g.lineWidth = 12; g.beginPath(); g.moveTo(32, 32); g.lineTo(96, 96); g.stroke(); }
    else if (t === 5) { ring(); g.fillStyle = '#111'; g.font = '900 46px Arial, sans-serif'; g.fillText('40', 64, 67); }
    else { ring(); g.fillStyle = '#111'; g.beginPath(); g.moveTo(64, 30); g.lineTo(86, 56); g.lineTo(72, 56); g.lineTo(72, 96); g.lineTo(56, 96); g.lineTo(56, 56); g.lineTo(42, 56); g.closePath(); g.fill(); }
    const tx = new THREE.CanvasTexture(c); tx.anisotropy = 4; return tx; };
  const postG = mergeCol([[Cy(.035, 2.6, 0, 1.3, 0, 6), [.55, .56, .58]], [B(.6, .6, .02, 0, 2.3, -.015), [.6, .61, .62]]]);
  CARS.spost = new THREE.InstancedMesh(postG, vm, LOW ? 300 : 900); CARS.spost.count = 0; CARS.spost.frustumCulled = false; scene.add(CARS.spost);
  CARS.sface = [0, 1, 2, 3, 4, 5].map(t => { const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(.6, .6).translate(0, 2.3, .002), new THREE.MeshLambertMaterial({ map: signFace(t), alphaTest: .5 }), LOW ? 150 : 400); m.count = 0; m.frustumCulled = false; scene.add(m); return m; });
  CARS.misc = { c: [mergeCol([[Cy(.24, .85, 0, .43, 0, 10), [.78, .42, .10]], [Cy(.26, .06, 0, .88, 0, 10), [.2, .2, .2]]]), 60], b: [mergeCol([[B(1.6, .06, .42, 0, .45, 0), [.42, .30, .18]], [B(1.6, .4, .05, 0, .7, -.2), [.42, .30, .18]], [B(.06, .45, .4, -.7, .22, 0), [.2, .2, .2]], [B(.06, .45, .4, .7, .22, 0), [.2, .2, .2]]]), 40], j: [mergeCol([[B(.6, 1.2, .3, 0, .6, 0), [.55, .57, .55]]]), 40] };
  for (const k of ['c', 'b', 'j']) { const [g, n] = CARS.misc[k]; const m = new THREE.InstancedMesh(g, vm, n); m.count = 0; m.frustumCulled = false; scene.add(m); CARS.misc[k] = m; } CARS.poles.count = 0; CARS.poles.frustumCulled = false; CARS.poles.layers.enable(1); scene.add(CARS.poles);
  const trafoG = mergeCol([[Cy(.33, .95, -.5, 8.95, 0, 8), [.52, .54, .56]], [Cy(.34, .06, -.5, 9.45, 0, 8), [.45, .47, .49]], [B(.4, .08, .08, -.2, 9.2, 0), dk], ...[-.62, -.5, -.38].map(x => [Cy(.03, .25, x, 9.6, 0, 6), porc])]);
  CARS.trafo = new THREE.InstancedMesh(trafoG, vm, LOW ? 80 : 240); CARS.trafo.count = 0; CARS.trafo.frustumCulled = false; scene.add(CARS.trafo);
  CARS.wires = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x1c1c1d, fog: true })); CARS.wires.frustumCulled = false; scene.add(CARS.wires);
  const sigG = mergeCol([[Cy(.07, 4.3, 0, 2.15, 0), [.2, .21, .22]], [B(.28, 1.0, .34, 0, 3.75, 0), [.06, .06, .06]], [B(.04, .2, .2, .17, 4.05, 0), [1.4, .15, .1]], [B(.04, .2, .2, .17, 3.75, 0), [.35, .25, .05]], [B(.04, .2, .2, .17, 3.45, 0), [.05, .25, .1]], [B(.34, .06, .4, 0, 4.28, 0), [.06, .06, .06]]]);
  const busG = mergeCol([[B(3.4, .08, 1.7, 0, 2.55, 0), [.55, .57, .6]], [B(3.3, 1.75, .04, 0, 1.45, -.75), [.45, .55, .6]], [Cy(.05, 2.5, -1.6, 1.25, -.75), [.3, .3, .32]], [Cy(.05, 2.5, 1.6, 1.25, -.75), [.3, .3, .32]], [B(2.6, .08, .4, 0, .48, -.45), [.5, .38, .25]], [B(.9, 1.6, .05, 1.2, 1.4, .72), [.2, .45, .75]]]);
  const stopG = mergeCol([[Cy(.04, 2.3, 0, 1.15, 0, 6), [.6, .6, .6]], [new THREE.CylinderGeometry(.38, .38, .03, 8).rotateX(Math.PI / 2).rotateY(Math.PI / 2).translate(.03, 2.25, 0), [.75, .08, .07]]]);
  const mk = (g, nmax) => { const m = new THREE.InstancedMesh(g, vm, nmax); m.count = 0; m.frustumCulled = false; m.layers.enable(1); scene.add(m); return m; };
  CARS.sig = mk(sigG, 300); CARS.sig2 = mk(sigG, 200); CARS.bus = mk(busG, 120); CARS.stop = mk(stopG, 80);
}
const hsh = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
function carKind(r) { let acc = 0; for (let i = 0; i < CARK.length; i++) { acc += CARK[i].n; if (r < acc) return i; } return 0; }
function nodeAdj() { if (ROADS._adj) return ROADS._adj; const m = new Map(); ROADS.edges.forEach((e, ei) => { if (RW(e[3]) < 3) return; for (const nd of [e[0], e[1]]) { let a = m.get(nd); if (!a) { a = []; m.set(nd, a); } a.push(ei); } }); return ROADS._adj = m; }
function placeCars(cx, cz) { // carros estacionados e em movimento perto do centro da vista
  const R0 = 650, Mt = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), s1 = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3(), col = new THREE.Color();
  for (const K of CARS.kinds) K.list = [];
  const mov = [];
  for (let ei = 0; ei < ROADS.edges.length; ei++) { const e = ROADS.edges[ei], g = e[6]; if (Math.abs(g[0] - cx) > R0 + 400 || Math.abs(g[1] - cz) > R0 + 400) continue;
    const hw = RW(e[3]); if (hw < 3 || e[3] >= 70) continue; const E = edgeGeom(ei), L = E._c[E._c.length - 1]; if (L < 14) continue;
    const mid = ptAt(ei, L / 2); if (Math.hypot(mid[0] - cx, mid[1] - cz) > R0 + L / 2) continue;
    if (e[3] <= 50) for (const sg of (hw >= 4.5 ? [-1, 1] : [-1])) for (let d = 9; d < L - 9; d += 5.9) { // estacionados
      const r = hsh(ei * 1.3 + sg, d); if (r > .6) continue; const a = ptAt(ei, d - 1), b = ptAt(ei, d + 1); let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const off = hw - 1.0, x = (a[0] + b[0]) / 2 - dz * off * sg, z = (a[1] + b[1]) / 2 + dx * off * sg; if (Math.hypot(x - cx, z - cz) > R0) continue;
      const rp = hsh(d * 7, ei), k = rp < .002 ? CK.POL : rp < .004 ? CK.GM : carKind(hsh(d, ei)); const yaw = Math.atan2(-dz, dx) + (sg < 0 ? Math.PI : 0); CARS.kinds[k].list.push([x, z, yaw, CARK[k].liv ? 0 : Math.floor(hsh(ei, d * 3) * CARCOL.length), tY(x, z) + .33]); }
    const owE = (ROADS._osm && ROADS._osm.get(ei) || [0])[0], sfE = (ROADS._osm && ROADS._osm.get(ei) || [0, 0, -1])[2];
    if (e[3] >= 30 && mov.length < CARS.MAXM) { const nC = Math.floor(L / 70 + hsh(ei, 7) * 1.5); for (let c = 0; c < nC && mov.length < CARS.MAXM; c++) { const rs = hsh(c + 21, ei * 3), kk = e[3] >= 40 && rs < .13 ? CK.BUS : rs < .15 ? CK.POL : rs < .17 ? CK.GM : rs < .182 ? CK.AMB : carKind(hsh(c + 9, ei)); mov.push({ e: ei, s: hsh(ei, c) * L, dir: owE ? owE : (hsh(c, ei) > .5 ? 1 : -1), v: kk === CK.BUS ? 6 + hsh(ei, c + 3) * 3 : 7 + hsh(ei, c + 3) * 6, k: kk, col: CARK[kk].liv ? 0 : Math.floor(hsh(c, ei * 2) * CARCOL.length) }); } }
  }
  CARS.mov = mov; CARS.at = [cx, cz];
  // postes de concreto de um lado da rua, a cada ~36 m, com fios entre eles (padrão urbano; não é a posição real de cada poste)
  let np = 0, nt = 0, nl = 0; const WV = [], nW = LOW ? 5 : POLE_W.length, sub = LOW ? 3 : 4;
  const wire = (A0, B0) => { const span = Math.hypot(A0.x - B0.x, A0.z - B0.z); for (let w = 0; w < nW; w++) { const A = A0.at[w], Bp = B0.at[w], sag = span * (w < 3 ? .011 : w < 6 ? .016 : .024);
      for (let i = 0; i < sub; i++) { const t0 = i / sub, t1 = (i + 1) / sub; for (const t of [t0, t1]) WV.push(A[0] + (Bp[0] - A[0]) * t, A[1] + (Bp[1] - A[1]) * t - sag * 4 * t * (1 - t), A[2] + (Bp[2] - A[2]) * t); } } };
  const PO = [], PW = []; // postes candidatos (reais do Mapillary e de padrão nas ruas sem foto); os mais perto da câmera entram primeiro
  const cover = new Map(); if (MLY) { // postes reais: posição detectada nas fotos; fios ligando um ao próximo na direção da rua
    MLY.p.forEach(([x, z, th, lamp], i) => { const k = Math.floor(x / 30) + ',' + Math.floor(z / 30); if (!cover.has(k)) cover.set(k, []); cover.get(k).push([x, z]); const d = Math.hypot(x - cx, z - cz); PO.push(d < 340 ? { x, z, th, lamp, tr: hsh(i, 31) < .2, d } : null); });
    for (const w of MLY.w) PW.push(w);
    let k = 0; for (const [x, z, th] of MLY.l) { if (k >= CARS.lpole.instanceMatrix.count) break; if (Math.hypot(x - cx, z - cz) > R0) continue; q.setFromAxisAngle(up, th); Mt.compose(p.set(x, tY(x, z) + .33, z), q, s1); CARS.lpole.setMatrixAt(k++, Mt); } CARS.lpole.count = k; CARS.lpole.instanceMatrix.needsUpdate = true;
    const cnt = [0, 0, 0, 0, 0, 0]; k = 0; for (const [x, z, th, t] of MLY.s) { if (Math.hypot(x - cx, z - cz) > R0 || k >= CARS.spost.instanceMatrix.count) continue; q.setFromAxisAngle(up, th); Mt.compose(p.set(x, tY(x, z) + .33, z), q, s1); CARS.spost.setMatrixAt(k++, Mt);
      if (t < 6 && cnt[t] < CARS.sface[t].instanceMatrix.count) CARS.sface[t].setMatrixAt(cnt[t]++, Mt); } CARS.spost.count = k; CARS.spost.instanceMatrix.needsUpdate = true; CARS.sface.forEach((m, t) => { m.count = cnt[t]; m.instanceMatrix.needsUpdate = true; });
    k = 0; for (const [x, z, th] of MLY.t) { if (Math.hypot(x - cx, z - cz) > R0 || k >= CARS.sig2.instanceMatrix.count) continue; q.setFromAxisAngle(up, Math.atan2(-Math.cos(th), Math.sin(th))); Mt.compose(p.set(x, tY(x, z) + .33, z), q, s1); CARS.sig2.setMatrixAt(k++, Mt); } CARS.sig2.count = k; CARS.sig2.instanceMatrix.needsUpdate = true;
    for (const key of ['c', 'b', 'j']) { const m = CARS.misc[key]; k = 0; for (const [x, z, th] of MLY[key]) { if (Math.hypot(x - cx, z - cz) > R0 || k >= m.instanceMatrix.count) continue; q.setFromAxisAngle(up, th); Mt.compose(p.set(x, tY(x, z) + .33, z), q, s1); m.setMatrixAt(k++, Mt); } m.count = k; m.instanceMatrix.needsUpdate = true; } }
  const covered = (x, z) => { const i = Math.floor(x / 30), j = Math.floor(z / 30); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of (cover.get((i + a) + ',' + (j + b)) || [])) if (Math.hypot(q[0] - x, q[1] - z) < 26) return true; return false; };
  for (let ei = 0; ei < ROADS.edges.length; ei++) { const e = ROADS.edges[ei], g = e[6]; if (e[3] < 30 || e[3] >= 70) continue; let dm = 1e9; for (let i = 0; i < g.length; i += 2) dm = Math.min(dm, Math.hypot(g[i] - cx, g[i + 1] - cz)); if (dm > 340) continue;
    const hw = RW(e[3]), E = edgeGeom(ei), L = E._c[E._c.length - 1], sg = hsh(ei, 11) > .5 ? 1 : -1, n = Math.max(1, Math.round((L - 10) / 36)), st = (L - 10) / n; let prev = -1, pp = null;
    for (let k = 0; k <= n; k++) { const d = 5 + k * st, a = ptAt(ei, Math.max(0, d - 1)), b = ptAt(ei, Math.min(L, d + 1)); let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const off = hw + .6, x = (a[0] + b[0]) / 2 - dz * off * sg, z = (a[1] + b[1]) / 2 + dx * off * sg, dd = Math.hypot(x - cx, z - cz); if (dd > 340 || (typeof SKATE !== 'undefined' && inPolyP(SKATE.poly, x, z)) || covered(x, z)) { prev = -1; continue; }
      const id = PO.length; PO.push({ x, z, th: Math.atan2(dx * sg, dz * sg), lamp: 1, tr: hsh(ei, k + 31) < .22, d: dd }); if (prev >= 0 && Math.hypot(x - pp[0], z - pp[1]) < 60) PW.push([prev, id]); prev = id; pp = [x, z]; } }
  const order = []; PO.forEach((o, i) => { if (o) order.push([o.d, i]); }); order.sort((a, b) => a[0] - b[0]); const placed = new Map();
  for (const [, i] of order) { if (np >= CARS.poles.instanceMatrix.count) break; const o = PO[i], y0 = tY(o.x, o.z) + .33; q.setFromAxisAngle(up, o.th); Mt.compose(p.set(o.x, y0, o.z), q, s1); CARS.poles.setMatrixAt(np++, Mt);
    if (o.lamp && nl < CARS.lamps.instanceMatrix.count) CARS.lamps.setMatrixAt(nl++, Mt); if (o.tr && nt < CARS.trafo.instanceMatrix.count) CARS.trafo.setMatrixAt(nt++, Mt);
    const ux = Math.cos(o.th), uz = -Math.sin(o.th); placed.set(i, { x: o.x, z: o.z, at: POLE_W.slice(0, nW).map(([lx, ly]) => [o.x + ux * lx, y0 + ly, o.z + uz * lx]) }); }
  for (const [a, b] of PW) { const A = placed.get(a), Bq = placed.get(b); if (A && Bq) wire(A, Bq); }
  CARS.poles.count = np; CARS.poles.instanceMatrix.needsUpdate = true; CARS.lamps.count = nl; CARS.lamps.instanceMatrix.needsUpdate = true; CARS.trafo.count = nt; CARS.trafo.instanceMatrix.needsUpdate = true;
  CARS.wires.geometry.dispose(); const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(WV, 3)); CARS.wires.geometry = wg;
  if (ROADS._pts) { const put = (mesh, list, fn) => { let k = 0; for (const it of list) { if (k >= mesh.instanceMatrix.count) break; if (Math.hypot(it[0] - cx, it[1] - cz) > R0) continue; for (const [x, z, yaw] of fn(it)) { if (k >= mesh.instanceMatrix.count) break; q.setFromAxisAngle(up, yaw); Mt.compose(p.set(x, tY(x, z) + .33, z), q, s1); mesh.setMatrixAt(k++, Mt); } } mesh.count = k; mesh.instanceMatrix.needsUpdate = true; };
    const frame = (ei, d) => { const a = ptAt(ei, d - 1), b = ptAt(ei, d + 1); let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; };
    put(CARS.sig, ROADS._pts.sg, ([x, z, ei, d]) => { const [dx, dz] = frame(ei, d), hw = RW(ROADS.edges[ei][3]), ow = (ROADS._osm.get(ei) || [0])[0], out = [];
      for (const s of (ow ? [ow] : [1, -1])) { const o = hw + .5, px = x - dz * s * o, pz = z + dx * s * o; out.push([px, pz, Math.atan2(dz * s, -dx * s)]); } return out; });
    put(CARS.bus, ROADS._pts.bs, ([x, z, ei, d, side]) => { const [dx, dz] = frame(ei, d), hw = RW(ROADS.edges[ei][3]), o = hw + 1.7; return [[x - dz * side * o, z + dx * side * o, Math.atan2(dz * side, -dx * side)]]; });
    put(CARS.stop, ROADS._pts.st, ([x, z, ei, d]) => { const [dx, dz] = frame(ei, d), hw = RW(ROADS.edges[ei][3]), o = hw + .4; return [[x - dz * o, z + dx * o, Math.atan2(dz, -dx)]]; }); }
  for (const K of CARS.kinds) K.list.sort((a, b) => Math.hypot(a[0] - cx, a[1] - cz) - Math.hypot(b[0] - cx, b[1] - cz)); // os mais perto primeiro
  carLOD(cam.position.x, cam.position.z);
  moveCars(0, true);
}
function carLOD(px, pz, py = 0) { // estacionados perto da câmera usam o modelo detalhado; todos ganham sombra no chão
  const Mt = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), s1 = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3(), col = new THREE.Color(), sb = new THREE.Vector3(); let nb = 0; const ND = LOW ? 70 : 115;
  for (const K of CARS.kinds) { let iF = 0, iN = 0; const capF = K.body.instanceMatrix.count - (K.k.liv ? 40 : CARS.MAXM), capN = K.bodyN.instanceMatrix.count - (K.k.liv ? 6 : 14);
    for (const [x, z, yaw, ci, y] of K.list) { const near = iN < capN && Math.hypot(x - px, z - pz, y - py) < ND; // distância 3D: vista do alto não usa o modelo detalhado if (!near && iF >= capF) continue;
      q.setFromAxisAngle(up, yaw); Mt.compose(p.set(x, y, z), q, s1); const cc = CARCOL[ci]; col.setRGB(cc[0], cc[1], cc[2]);
      if (near) { K.bodyN.setMatrixAt(iN, Mt); K.bodyN.setColorAt(iN, col); iN++; } else { K.body.setMatrixAt(iF, Mt); K.wh.setMatrixAt(iF, Mt); K.body.setColorAt(iF, col); iF++; }
      if (nb < CARS.blob.instanceMatrix.count - CARS.MAXM) { sb.set(K.k.L * 2 + .8, 1, K.k.w + .6); Mt.compose(p.set(x, y + .04, z), q, sb); CARS.blob.setMatrixAt(nb++, Mt); } }
    K.npF = iF; K.npN = iN; }
  CARS.nbP = nb; CARS.lodAt = [px, pz, py];
}
function moveCars(dt, force) {
  const Mt = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), s1 = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3(), col = new THREE.Color(); const adj = nodeAdj();
  const cntF = CARS.kinds.map(K => K.npF), cntN = CARS.kinds.map(K => K.npN), cpx = cam.position.x, cpz = cam.position.z, cpy = cam.position.y, ND = LOW ? 70 : 115, sb = new THREE.Vector3(); let nb = CARS.nbP || 0;
  for (const m of CARS.mov) { const E = edgeGeom(m.e), L = E._c[E._c.length - 1]; m.s += m.v * dt * m.dir;
    if (m.s > L || m.s < 0) { const e = ROADS.edges[m.e], nd = m.s > L ? e[1] : e[0]; const owOf = x => (ROADS._osm && ROADS._osm.get(x) || [0])[0]; const opts = (adj.get(nd) || []).filter(x => { if (x === m.e) return false; const o = owOf(x), ee = ROADS.edges[x]; return !o || (ee[0] === nd ? o > 0 : o < 0); }); if (opts.length) { const ne = opts[Math.floor(hsh(m.s, nd) * opts.length) % opts.length], ee = ROADS.edges[ne]; const NL = edgeGeom(ne)._c[edgeGeom(ne)._c.length - 1]; m.e = ne; if (ee[0] === nd) { m.dir = 1; m.s = 0; } else { m.dir = -1; m.s = NL; } } else { m.dir = -m.dir; m.s = cl(m.s, 0, L); } }
    const hw = RW(ROADS.edges[m.e][3]); const a = ptAt(m.e, m.s - 1.2), b = ptAt(m.e, m.s + 1.2); let dx = (b[0] - a[0]) * m.dir, dz = (b[1] - a[1]) * m.dir; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const owM = (ROADS._osm && ROADS._osm.get(m.e) || [0])[0]; const off = owM ? (hw >= 5 ? (hsh(m.k, m.col) > .5 ? 1.7 : -1.7) : 0) : hw < 4.5 ? .9 : ROADS.edges[m.e][3] <= 50 ? hw - 3.6 : hw * .5; const x = (a[0] + b[0]) / 2 - dz * off, z = (a[1] + b[1]) / 2 + dx * off;
    const K = CARS.kinds[m.k], y = tY(x, z) + .33; q.setFromAxisAngle(up, Math.atan2(-dz, dx)); Mt.compose(p.set(x, y, z), q, s1); const cc = CARCOL[m.col]; col.setRGB(cc[0], cc[1], cc[2]);
    if (cntN[m.k] < K.bodyN.instanceMatrix.count && Math.hypot(x - cpx, z - cpz, y - cpy) < ND) { const i = cntN[m.k]++; K.bodyN.setMatrixAt(i, Mt); K.bodyN.setColorAt(i, col); }
    else { const i = cntF[m.k]++; if (i >= K.body.instanceMatrix.count) continue; K.body.setMatrixAt(i, Mt); K.wh.setMatrixAt(i, Mt); K.body.setColorAt(i, col); }
    if (nb < CARS.blob.instanceMatrix.count) { sb.set(K.k.L * 2 + .8, 1, K.k.w + .6); Mt.compose(p.set(x, y + .04, z), q, sb); CARS.blob.setMatrixAt(nb++, Mt); } }
  CARS.kinds.forEach((K, k) => { K.body.count = K.wh.count = cntF[k]; K.bodyN.count = cntN[k]; for (const mm of [K.body, K.wh, K.bodyN]) mm.instanceMatrix.needsUpdate = true; for (const mm of [K.body, K.bodyN]) if (mm.instanceColor) mm.instanceColor.needsUpdate = true; });
  CARS.blob.count = nb; CARS.blob.instanceMatrix.needsUpdate = true;
}
function carsStep(dt) { // devolve true se precisa redesenhar
  const close = street || V.dist < 900; if (CARS) { const fv = !!(street || V.dist < 500) && BASE === 'sat'; CARS.poles.visible = fv; if (CARS.wires) CARS.wires.visible = !!(street || V.dist < 170) && BASE === 'sat'; for (const k of ['trafo', 'lamps', 'lpole', 'spost', 'sig', 'sig2', 'bus', 'stop']) if (CARS[k]) CARS[k].visible = fv; if (CARS.sface) for (const m of CARS.sface) m.visible = fv; if (CARS.misc) for (const k in CARS.misc) CARS.misc[k].visible = fv; } if (!carsOn || !close || BASE !== 'sat') { if (CARS) { for (const K of CARS.kinds) { K.body.visible = K.wh.visible = K.bodyN.visible = false; } CARS.blob.visible = false; } return false; }
  if (!ROADS) { roadsNear(); return false; }
  if (!CARM) { if (!carsReq) { carsReq = true; loadJSON('m_cars.json').then(j => { setCarModels(j); dirty = true; }).catch(() => { }); } return false; }
  if (!CARS) initCars();
  const cx = street ? street.x : ctl.target.x, cz = street ? street.z : ctl.target.z;
  if (!CARS.at || Math.hypot(CARS.at[0] - cx, CARS.at[1] - cz) > 220) placeCars(cx, cz);
  if (!CARS.lodAt || Math.hypot(CARS.lodAt[0] - cam.position.x, CARS.lodAt[1] - cam.position.z, CARS.lodAt[2] - cam.position.y) > 12) carLOD(cam.position.x, cam.position.z, cam.position.y);
  for (const K of CARS.kinds) { K.body.visible = K.wh.visible = K.bodyN.visible = true; K.mat.uniforms.cam.value.copy(cam.position); } CARS.blob.visible = true;
  if (reduce) return false; carMovT += dt; if (carMovT < 1 / 30) return false; moveCars(carMovT); carMovT = 0; return true;
}

/* ---------- prédios e árvores por blocos (~4 km) ---------- */
function blockOf(x, z) { return [Math.floor((x - META.mx) / META.bs), Math.floor((z - META.mz) / META.bs)]; }
function blockDist(bi, bj) { const p = ctl.target, x0 = META.mx + bi * META.bs, z0 = META.mz + bj * META.bs, x1 = x0 + META.bs, z1 = z0 + META.bs; return Math.hypot(Math.max(x0 - p.x, 0, p.x - x1), Math.max(z0 - p.z, 0, p.z - z1)); }
const META_BLK = () => META.blocks;
let blkBusy = false, bOn = true, tOn = true;
async function ensureBlocksNear(first) {
  if (blkBusy) return; blkBusy = true;
  try {
    const alt = cam.position.y - hAt(ctl.target.x, ctl.target.z); const R0 = alt > 6000 ? 0 : LOW ? 1200 : 2600;
    const list = META_BLK().map(([bi, bj, nb]) => [blockDist(bi, bj), bi, bj, nb]).filter(b => b[0] <= R0 && b[3] > 0).sort((a, b) => a[0] - b[0]);
    for (const [dd, bi, bj] of list) { const k = bi + ',' + bj; if (blocks.has(k)) continue; await loadBlock(bi, bj, first); if (first) prog(.6 + .35 * Math.min(1, blocks.size / Math.max(1, list.length))); }
    for (const [k, b] of blocks) { const [bi, bj] = k.split(',').map(Number); if (blockDist(bi, bj) > R0 + 2500 && b.group) { disposeBlock(b); blocks.delete(k); treesDrop(k); } }
  } finally { blkBusy = false; }
}
function disposeBlock(b) { b.group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); scene.remove(b.group); }
async function loadBlock(bi, bj) {
  const k = bi + ',' + bj; blocks.set(k, { group: null, loading: true });
  let j; try { j = await loadJSON(`mb_${bi}_${bj}.json`); } catch (e) { blocks.set(k, { group: null }); return; }
  const s = atob(j.b64), u8 = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
  await new Promise(r => setTimeout(r, 0));
  if (!WCOL) [WCOL, WBH] = await Promise.all([loadJSON('m_wcol.json').catch(() => ({})), loadJSON('m_bh.json').catch(() => ({}))]); const grp = await buildBlock(u8.buffer, k); scene.add(grp); if (bi === Math.floor((MATRIZ.mid[0] - META.mx) / META.bs) && bj === Math.floor((MATRIZ.mid[1] - META.mz) / META.bs)) { buildMatriz(); buildSkate(); } dirty = true; updateLOD(); grp.visible = true; blocks.set(k, { group: grp });
  applyLayerVis();
}


/* ---------- Pista de Skate Negretti e JamRock Skateboarding ----------
   Contorno da pista: OpenStreetMap. Posição e forma dos bowls, rampas, caixotes e corrimãos: foto aérea.
   Alturas, profundidades e acabamento (concreto, coping de aço, bordas verde-limão): fotos e vídeos do local.
   JamRock: containers verdes com o letreiro vermelho, como nas fotos (a cobertura branca da foto aérea). */
const SKATE = {"poly": [[-32.89, -128.92], [3.24, -73.03], [9.22, -81.35], [19.35, -93.82], [24.3, -105.01], [27.42, -119.56], [24.82, -139.32], [24.3, -144.78], [21.44, -147.12], [17.54, -147.37]], "mid": [-4.66, -112.96], "ax": [-0.1677, 0.9858], "L": 76.1, "W": 61.03};
const JAM = { f0: [-40.9, -119.7], d: [0.53, 0.848], L: 20, dep: 2.44 }; // frente (lado da pista) começa no canto norte
let skateGrp = null;
function inPolyP(P, x, z) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; }
function skateBusy(x, z) { // nem árvore nem prédio genérico dentro dos bowls ou do container
  for (const B of BOWLS) if (bowlS(B, x, z) > -1.2) return true;
  const rx = x - JAM.f0[0], rz = z - JAM.f0[1], s = rx * JAM.d[0] + rz * JAM.d[1], n = rx * JAM.d[1] - rz * JAM.d[0];
  return s > -1 && s < JAM.L + 1 && n > -JAM.dep - 1.5 && n < 1;
}
function skatePlane() { // piso da pista: plano ajustado ao relevo, sempre acima do terreno (a pista é elevada, com mureta)
  const P = SKATE.poly; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const pts = []; for (let x = x0; x <= x1; x += 2) for (let z = z0; z <= z1; z += 2) if (inPolyP(P, x, z)) pts.push([x, z, tY(x, z)]); for (const [x, z] of P) pts.push([x, z, tY(x, z)]);
  const mx = SKATE.mid[0], mz = SKATE.mid[1]; let S = [0, 0, 0, 0, 0, 0, 0, 0, 0], R3 = [0, 0, 0];
  for (const [x, z, y] of pts) { const v = [1, x - mx, z - mz]; for (let i = 0; i < 3; i++) { R3[i] += v[i] * y; for (let j = 0; j < 3; j++) S[i * 3 + j] += v[i] * v[j]; } }
  const det = m => m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
  const D = det(S) || 1, sol = [0, 1, 2].map(k => { const m = S.slice(); for (let i = 0; i < 3; i++) m[i * 3 + k] = R3[i]; return det(m) / D; });
  let mr = 0; for (const [x, z, y] of pts) mr = Math.max(mr, y - (sol[0] + sol[1] * (x - mx) + sol[2] * (z - mz)));
  const off = .45 + Math.min(mr, .9);
  const f = (x, z) => sol[0] + off + sol[1] * (x - mx) + sol[2] * (z - mz); f.n = (() => { const L = Math.hypot(sol[1], 1, sol[2]); return [-sol[1] / L, 1 / L, -sol[2] / L]; })(); return f;
}
function bowlRim(B, target, N) { // contorno do bowl (s = target), andando em raios a partir do centro
  const cx = (B.a[0] + B.b[0]) / 2, cz = (B.a[1] + B.b[1]) / 2, out = [];
  for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a); let r = 0; while (r < 30 && bowlS(B, cx + dx * r, cz + dz * r) > target) r += .25;
    let lo = Math.max(0, r - .25), hi = r; for (let k = 0; k < 20; k++) { const m = (lo + hi) / 2; if (bowlS(B, cx + dx * m, cz + dz * m) > target) lo = m; else hi = m; } out.push([cx + dx * lo, cz + dz * lo]); }
  return out;
}
const skateVS = `attribute vec3 color; attribute float aA; varying vec3 vC; varying vec3 vN; varying vec3 vW; varying float vD; varying float vA;
void main(){ vC=color; vA=aA; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vec4 mv=viewMatrix*w; vD=-mv.z; gl_Position=projectionMatrix*mv; }`;
const skateFS = `uniform sampler2D tex; uniform vec4 rect; uniform vec2 org; uniform float T; uniform vec3 sun; uniform vec3 fogC; uniform float fogD; uniform float wet;
varying vec3 vC; varying vec3 vN; varying vec3 vW; varying float vD; varying float vA; ${FOGF} ${LIGHT} ${ROADN}
float shS(vec3 w,vec3 n){ return .25*(shadowAt(w+vec3(.2,0.,.07),n)+shadowAt(w+vec3(-.07,0.,.2),n)+shadowAt(w+vec3(-.2,0.,-.07),n)+shadowAt(w+vec3(.07,0.,-.2),n)); }
void main(){ vec3 n=normalize(vN); vec2 q=vW.xz; vec3 c=vC; float A=max(fwidth(q.x),.003); vec2 p3=q+vW.y*vec2(.71,.37);
 float sat=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));
 if(vA>.5&&vA<1.5){ vec2 uv=rect.xy+((q-org)/T)*rect.zw; vec3 img=texture2D(tex,clamp(uv,.001,.999)).rgb; float l=dot(img,vec3(.3,.59,.11));
  float j=max(1.-smoothstep(.02,.02+A*1.5,abs(fract(q.x/3.)-.5)*3.-1.48),1.-smoothstep(.02,.02+A*1.5,abs(fract(q.y/3.)-.5)*3.-1.48));
  c*=.93+.14*clamp(l/.55,0.,1.4); c=mix(c,c*.78,j*.5); float g=img.g-max(img.r,img.b); c=mix(c,img*1.12+vec3(0.,.025,0.),smoothstep(.012,.05,g)); }
 else if(vA>1.5){ vec2 r=vec2(q.x*.7071+q.y*.7071,-q.x*.7071+q.y*.7071)*vec2(5.,10.); float row=floor(r.y); r.x+=mod(row,2.)*.5; vec2 f=fract(r);
  float e=min(min(f.x,1.-f.x)*2.,min(f.y,1.-f.y)*1.); float gap=1.-smoothstep(.04,.04+A*8.,e); float tone=hh(floor(r)+vec2(row*3.1,0.));
  c=mix(vec3(.50,.43,.38),vec3(.58,.55,.50),tone)*(.92+.12*nz(q*.6)); c*=1.-.35*gap; }
 float sp=(sat<.12)?1.:.4; c*=1.+sp*(.06*nz(p3*.5)-.03+.035*nz(p3*7.)-.0175); c*=1.-sp*.07*smoothstep(.66,.86,nz(p3*.6+7.)); c*=.95+.05*abs(n.y);
 float d=max(dot(n,sun),0.); c*=amb(n)*1.0+SUNC*.6*d*(vD<60.?shS(vW,n):shadowAt(vW,n));
 c*=1.-.25*wet; gl_FragColor=vec4(mix(grade(c),fogC,fogF(vD)),1.); }`;
const skateTexFS = `uniform sampler2D map; uniform vec3 sun; uniform vec3 fogC; uniform float fogD; uniform float wet; varying vec2 vUv; varying vec3 vN; varying vec3 vW; varying float vD; ${FOGF} ${LIGHT}
void main(){ vec4 t=texture2D(map,vUv); if(t.a<.5) discard; vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n; float d=max(dot(n,sun),0.); vec3 c=t.rgb*(amb(n)*.9+SUNC*.6*d*shadowAt(vW,n)); c*=1.-.2*wet; gl_FragColor=vec4(mix(grade(c),fogC,fogF(vD)),1.); }`;
const skateTexVS = `varying vec2 vUv; varying vec3 vN; varying vec3 vW; varying float vD; void main(){ vUv=uv; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vec4 mv=viewMatrix*w; vD=-mv.z; gl_Position=projectionMatrix*mv; }`;

function skateGeo() { // acumulador: posição, normal, cor e tipo de piso (0 objeto, 1 piso da pista, 2 bloquete)
  const G = { P: [], N: [], C: [], A: [] };
  G.v = (p, n, c, a = 0) => { G.P.push(p[0], p[1], p[2]); G.N.push(n[0], n[1], n[2]); G.C.push(c[0], c[1], c[2]); G.A.push(a); };
  G.tri = (a, b, c, n, col, ai = 0) => { G.v(a, n, col, ai); G.v(b, n, col, ai); G.v(c, n, col, ai); };
  G.quad = (a, b, c, d, n, col, ai = 0) => { G.tri(a, b, c, n, col, ai); G.tri(a, c, d, n, col, ai); };
  G.face = (pts, col, ctr) => { const [a, b, c] = pts; const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const L = Math.hypot(nx, ny, nz) || 1; let n = [nx / L, ny / L, nz / L];
    if (ctr) { let gx = 0, gy = 0, gz = 0; for (const p of pts) { gx += p[0]; gy += p[1]; gz += p[2]; } gx = gx / pts.length - ctr[0]; gy = gy / pts.length - ctr[1]; gz = gz / pts.length - ctr[2]; if (gx * n[0] + gy * n[1] + gz * n[2] < 0) n = n.map(v => -v); }
    for (let i = 1; i + 1 < pts.length; i++) G.tri(pts[0], pts[i], pts[i + 1], n, col); };
  G.cyl = (x, z, r, y0, y1, col, seg = 8) => { for (let k = 0; k < seg; k++) { const a0 = k / seg * 6.2832, a1 = (k + 1) / seg * 6.2832, am = (a0 + a1) / 2; const p = a => [x + Math.cos(a) * r, z + Math.sin(a) * r]; const A = p(a0), B = p(a1);
    G.v([A[0], y0, A[1]], [Math.cos(a0), 0, Math.sin(a0)], col); G.v([B[0], y0, B[1]], [Math.cos(a1), 0, Math.sin(a1)], col); G.v([B[0], y1, B[1]], [Math.cos(a1), 0, Math.sin(a1)], col);
    G.v([A[0], y0, A[1]], [Math.cos(a0), 0, Math.sin(a0)], col); G.v([B[0], y1, B[1]], [Math.cos(a1), 0, Math.sin(a1)], col); G.v([A[0], y1, A[1]], [Math.cos(a0), 0, Math.sin(a0)], col); G.tri([x, y1, z], [B[0], y1, B[1]], [A[0], y1, A[1]], [0, 1, 0], col); } };
  // caixa orientada: centro (cx,cz), eixo u (comprimento 2hl), largura 2hw, de y0 a y1; normais para fora
  G.box = (cx, cz, ux, uz, hl, hw, y0, y1, col, colTop) => { const vx = -uz, vz = ux; const c = (a, b, y) => [cx + ux * hl * a + vx * hw * b, y, cz + uz * hl * a + vz * hw * b];
    const sides = [[1, 0, [ux, 0, uz]], [-1, 0, [-ux, 0, -uz]], [0, 1, [vx, 0, vz]], [0, -1, [-vx, 0, -vz]]];
    for (const [a, b, n] of sides) { let p, q; if (a) { p = c(a, -1, 0); q = c(a, 1, 0); } else { p = c(-1, b, 0); q = c(1, b, 0); } G.quad([p[0], y0, p[2]], [q[0], y0, q[2]], [q[0], y1, q[2]], [p[0], y1, p[2]], n, col); }
    G.quad(c(-1, -1, y1), c(1, -1, y1), c(1, 1, y1), c(-1, 1, y1), [0, 1, 0], colTop || col); };
  // extrusão de um perfil (w para trás, y para cima; cada ponto [w,y,suave,cor da face seguinte]) ao longo de um caminho [x,z,y]
  G.extrude = (path, prof, caps = true) => { const np = path.length, nq = prof.length; const fr = path.map((p, i) => { const a = path[Math.max(0, i - 1)], b = path[Math.min(np - 1, i + 1)]; let tx = b[0] - a[0], tz = b[1] - a[1]; const L = Math.hypot(tx, tz) || 1; tx /= L; tz /= L; return [tx, tz, tz, -tx]; });
    const en = []; for (let j = 0; j < nq; j++) { const a = prof[j], b = prof[(j + 1) % nq]; const dw = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dw, dy) || 1; en.push([dy / L, -dw / L]); }
    const vn = j => { const k = (j - 1 + nq) % nq; if (prof[j][2]) { const s = [en[k][0] + en[j][0], en[k][1] + en[j][1]], L = Math.hypot(s[0], s[1]) || 1; return [s[0] / L, s[1] / L]; } return null; };
    const W = (i, j) => { const p = path[i], f = fr[i], q = prof[j]; return [p[0] + f[2] * q[0], p[2] + q[1], p[1] + f[3] * q[0]]; };
    const NW = (i, cs) => { const f = fr[i]; const L = Math.hypot(cs[0], cs[1]) || 1; return [f[2] * cs[0] / L, cs[1] / L, f[3] * cs[0] / L]; };
    for (let i = 0; i + 1 < np; i++) for (let j = 0; j < nq; j++) { const j2 = (j + 1) % nq, col = prof[j][3]; const na = vn(j) || en[j], nb = vn(j2) || en[j];
      const A = W(i, j), B = W(i + 1, j), Cc = W(i + 1, j2), Dd = W(i, j2); G.v(A, NW(i, na), col); G.v(B, NW(i + 1, na), col); G.v(Cc, NW(i + 1, nb), col); G.v(A, NW(i, na), col); G.v(Cc, NW(i + 1, nb), col); G.v(Dd, NW(i, nb), col); }
    if (caps) { const tris = THREE.ShapeUtils.triangulateShape(prof.map(q => new THREE.Vector2(q[0], q[1])), []); for (const [ii, end] of [[0, -1], [np - 1, 1]]) { const f = fr[ii], n = [f[0] * end, 0, f[1] * end], col = prof[0][3]; for (const t of tris) G.tri(W(ii, t[0]), W(ii, t[1]), W(ii, t[2]), n, col); } } };
  G.mesh = (mat) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(G.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(G.N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(G.C, 3)); g.setAttribute('aA', new THREE.Float32BufferAttribute(G.A, 1)); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.layers.enable(1); return m; };
  return G;
}
const SKC = { con: [.66, .65, .62], conD: [.58, .57, .55], lime: [.70, .86, .06], steel: [.62, .64, .67], dark: [.10, .10, .10], green: [.11, .45, .23], greenD: [.08, .33, .17], red: [.62, .13, .12], wood: [.33, .22, .14], woodD: [.16, .11, .08], fibro: [.74, .73, .70], plant: [.20, .44, .14], pole: [.55, .57, .59] };

function buildSkate() {
  if (skateGrp) return; const T = META.tile, ti = Math.floor((SKATE.mid[0] - META.mx) / T), tj = Math.floor((SKATE.mid[1] - META.mz) / T); const t = tiles.get(ti + ',' + tj); if (!t) { setTimeout(buildSkate, 1500); return; }
  const grp = new THREE.Group(); const PL = skatePlane(), up = PL.n;
  const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, extensions: { derivatives: true }, uniforms: { tex: t.u.tex, rect: t.u.rect, org: { value: new THREE.Vector2(t.tx, t.tz) }, T: { value: T }, ...common(), wet: t.u.wet, ...SU }, vertexShader: skateVS, fragmentShader: skateFS });
  // 1) bowls: malha fina seguindo o perfil (parede vertical no topo, transição curva, fundo); cor mais escura no fundo
  // malha polar: anéis acompanham a borda (coping reto, parede vertical no topo); normais calculadas do próprio perfil
  const NA = LOW ? 140 : 220, fstep = LOW ? .4 : .25;
  for (const B of BOWLS) { const cx = (B.a[0] + B.b[0]) / 2, cz = (B.a[1] + B.b[1]) / 2; const r0 = [];
    for (let i = 0; i < NA; i++) { const an = i / NA * Math.PI * 2, dx = Math.cos(an), dz = Math.sin(an); let r = 0; while (r < 30 && bowlS(B, cx + dx * r, cz + dz * r) > 0) r += .25; let lo = Math.max(0, r - .25), hi = r; for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2; if (bowlS(B, cx + dx * m, cz + dz * m) > 0) lo = m; else hi = m; } r0.push(lo); }
    const rmax = Math.max(...r0), D = [-.6, -.25, -.06, 0, .012, .03, .05, .07]; for (let d = .17; d < B.R + .2; d += .1) D.push(d); for (let d = B.R + .2 + fstep; d < rmax; d += fstep) D.push(d);
    const Hh = (x, z) => bowlY(B, x, z), ep = .03; const P = [], Nn = [], C = [], A = [], I = []; const nr = D.length;
    for (let k = 0; k < nr; k++) for (let i = 0; i < NA; i++) { const an = i / NA * Math.PI * 2, r = Math.max(r0[i] - D[k], .02), x = cx + Math.cos(an) * r, z = cz + Math.sin(an) * r, by = Hh(x, z);
      P.push(x, PL(x, z) + by - (D[k] < 0 ? .004 : 0), z); let gx = (Hh(x + ep, z) - Hh(x - ep, z)) / (2 * ep), gz = (Hh(x, z + ep) - Hh(x, z - ep)) / (2 * ep); if (D[k] <= 0) { gx = 0; gz = 0; } gx -= up[0] / up[1]; gz -= up[2] / up[1]; const L = Math.hypot(gx, 1, gz); Nn.push(-gx / L, 1 / L, -gz / L);
      const f = 1 - .17 * cl(-by / B.D, 0, 1); C.push(SKC.con[0] * f, SKC.con[1] * f, SKC.con[2] * f); A.push(0); }
    for (let k = 0; k + 1 < nr; k++) for (let i = 0; i < NA; i++) { const i2 = (i + 1) % NA, a0 = k * NA + i, b0 = k * NA + i2, c0 = (k + 1) * NA + i2, d0 = (k + 1) * NA + i; I.push(a0, b0, c0, a0, c0, d0); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aA', new THREE.Float32BufferAttribute(A, 1)); g.setIndex(I); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.layers.enable(1); grp.add(m);
    // coping de aço na borda e ralo no fundo
    const rim = bowlRim(B, .035, LOW ? 120 : 220).map(([x, z]) => new THREE.Vector3(x, PL(x, z) - .036, z));
    const tg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim, true), LOW ? 240 : 440, .038, 6, true); const nv = tg.attributes.position.count; tg.setAttribute('color', new THREE.Float32BufferAttribute(new Array(nv).fill(0).flatMap(() => SKC.steel), 3)); tg.setAttribute('aA', new THREE.Float32BufferAttribute(new Float32Array(nv), 1));
    const tm = new THREE.Mesh(tg, mat); tm.layers.enable(1); grp.add(tm);
    const dr = B.shIn > 0 ? B.a : B.sh, dg = new THREE.CircleGeometry(.17, 16); dg.rotateX(-Math.PI / 2); dg.translate(dr[0], PL(dr[0], dr[1]) + bowlY(B, dr[0], dr[1]) + .012, dr[1]);
    const dn = dg.attributes.position.count; dg.setAttribute('color', new THREE.Float32BufferAttribute(new Array(dn).fill(0).flatMap(() => [.16, .16, .15]), 3)); dg.setAttribute('aA', new THREE.Float32BufferAttribute(new Float32Array(dn), 1)); grp.add(new THREE.Mesh(dg, mat)); }
  // 2) piso elevado (com furos dos bowls), mureta com faixa verde-limão no contorno
  const G = skateGeo(); const sh = new THREE.Shape(SKATE.poly.map(([x, z]) => new THREE.Vector2(x, z)));
  for (const B of BOWLS) sh.holes.push(new THREE.Path(bowlRim(B, -.12, 120).map(([x, z]) => new THREE.Vector2(x, z))));
  { const g0 = new THREE.ShapeGeometry(sh), p = g0.attributes.position, idx = g0.index ? Array.from(g0.index.array) : [...Array(p.count).keys()]; for (const i of idx) { const x = p.getX(i), z = p.getY(i); G.v([x, PL(x, z), z], up, SKC.con, 1); } }
  { const P = SKATE.poly, n = P.length; let A2 = 0; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; A2 += a[0] * b[1] - b[0] * a[1]; } const sg = A2 > 0 ? 1 : -1;
    for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); let ox = (b[1] - a[1]) / L * sg, oz = -(b[0] - a[0]) / L * sg; // ox,oz: para fora
      const ya = PL(a[0], a[1]), yb = PL(b[0], b[1]), ga = tY(a[0], a[1]) - .35, gb = tY(b[0], b[1]) - .35, lt = .13;
      G.quad([a[0], ga, a[1]], [b[0], gb, b[1]], [b[0], yb - lt, b[1]], [a[0], ya - lt, a[1]], [ox, 0, oz], SKC.con);
      G.quad([a[0], ya - lt, a[1]], [b[0], yb - lt, b[1]], [b[0], yb, b[1]], [a[0], ya, a[1]], [ox, 0, oz], SKC.lime);
      const iw = .2, ia = [a[0] - ox * iw, a[1] - oz * iw], ib = [b[0] - ox * iw, b[1] - oz * iw];
      G.quad([a[0], ya + .004, a[1]], [b[0], yb + .004, b[1]], [ib[0], PL(ib[0], ib[1]) + .004, ib[1]], [ia[0], PL(ia[0], ia[1]) + .004, ia[1]], up, SKC.lime); } }
  // 3) obstáculos de street (posições da foto aérea; medidas usuais de pista pública)
  const e = [.543, .840], en = [.840, -.543], Y = (x, z) => PL(x, z);
  const conP = (w0, w1, H, top) => [[w0, 0, 0, SKC.con], [w1, 0, 0, SKC.con], [w1, H, 0, top || SKC.con], [w0, H, 0, SKC.con]];
  const ledge = (cx, cz, ux, uz, L, W, H) => { const yb = Y(cx, cz); G.box(cx, cz, ux, uz, L / 2, W / 2, yb - .02, yb + H, SKC.con, SKC.lime); };
  ledge(-8.2, -109.8, .81, -.58, 5, .45, .45); ledge(-4.8, -121.8, .71, -.71, 5, .45, .45); ledge(14.6, -109.6, .985, -.17, 4, .45, .4);
  const funbox = (cx, cz, ux, uz, hl, hw, run, H, rail) => { const yb = Y(cx, cz) - .02, vx = -uz, vz = ux; const pt = (a, b, r, y) => [cx + ux * (hl + r) * a + vx * (hw + r) * b, y, cz + uz * (hl + r) * a + vz * (hw + r) * b];
    const tp = [pt(-1, -1, 0, yb + H), pt(1, -1, 0, yb + H), pt(1, 1, 0, yb + H), pt(-1, 1, 0, yb + H)], bt = [pt(-1, -1, run, yb), pt(1, -1, run, yb), pt(1, 1, run, yb), pt(-1, 1, run, yb)];
    const ctr = [cx, yb, cz]; G.face([tp[0], tp[1], tp[2], tp[3]], SKC.con, ctr); for (let k = 0; k < 4; k++) { const k2 = (k + 1) % 4; G.face([bt[k], bt[k2], tp[k2], tp[k]], SKC.con, ctr); }
    if (rail) { const y = yb + H + .32; for (const a of [-.8, .8]) G.box(cx + ux * hl * a, cz + uz * hl * a, ux, uz, .03, .03, yb + H, y, SKC.steel);
      const hx = [0, 1, 2, 3, 4, 5].map(k => [Math.cos(k / 6 * 6.283) * .026, Math.sin(k / 6 * 6.283) * .026, 1, SKC.steel]);
      G.extrude([[cx - ux * hl * .95, cz - uz * hl * .95, y], [cx + ux * hl * .95, cz + uz * hl * .95, y]], hx); } };
  funbox(-2.2, -110.2, e[0], e[1], 1.6, 1.0, 1.5, .55, true); funbox(8.4, -109.2, e[0], e[1], .5, .5, 1.4, .6, false);
  // banco (bank) comprido junto à borda sudoeste
  { const path = []; for (let tt = 14; tt <= 30; tt += 2) { const x = -32.89 + e[0] * tt + en[0] * 3.3, z = -128.92 + e[1] * tt + en[1] * 3.3; path.push([x, z, Y(x, z) - .02]); }
    const run = 2.2, dk = .8, H = 1.0; G.extrude(path.slice().reverse(), [[0, 0, 0, SKC.con], [run + dk, 0, 0, SKC.con], [run + dk, H, 0, SKC.con], [run, H, 0, SKC.con]]); }
  // quarter curvo no lado noroeste, com coping de aço
  { const c0 = [-7.5, -123.2], Rr = 11, R = 1.9, H = 1.3, dk = 1.2, wm = Math.sqrt(R * R - (R - H) * (R - H)); const path = []; for (let a = 150; a <= 215; a += 4) { const r = a * Math.PI / 180, x = c0[0] + Math.cos(r) * Rr, z = c0[1] + Math.sin(r) * Rr; path.push([x, z, Y(x, z) - .02]); }
    const prof = [[0, 0, 0, SKC.con], [wm + dk, 0, 0, SKC.con], [wm + dk, H, 0, SKC.con], [wm, H, 0, SKC.con]]; for (let k = 9; k >= 1; k--) { const w = wm * k / 10; prof.push([w, R - Math.sqrt(R * R - w * w), 1, SKC.con]); }
    G.extrude(path, prof); const cp = path.map(([x, z, y]) => { const dx = x - c0[0], dz = z - c0[1], L = Math.hypot(dx, dz); return [x + dx / L * (wm - .03), z + dz / L * (wm - .03), y + H - .03]; });
    G.extrude(cp, [0, 1, 2, 3, 4, 5].map(k => [Math.cos(k / 6 * 6.283) * .038, Math.sin(k / 6 * 6.283) * .038, 1, SKC.steel])); }
  // corrimão reto (flat bar) e postes de luz da praça
  { const cx = -12, cz = -117, L = 6, y = Y(cx, cz) + .38; for (const a of [-.42, 0, .42]) G.box(cx + e[0] * L * a, cz + e[1] * L * a, e[0], e[1], .03, .03, Y(cx, cz) - .02, y, SKC.steel);
    G.extrude([[cx - e[0] * L / 2, cz - e[1] * L / 2, y], [cx + e[0] * L / 2, cz + e[1] * L / 2, y]], [0, 1, 2, 3, 4, 5].map(k => [Math.cos(k / 6 * 6.283) * .025, Math.sin(k / 6 * 6.283) * .025, 1, SKC.steel])); }
  for (const [x, z] of [[0, -138.5], [24, -112], [-10, -104], [-22.5, -126.5]]) { const yb = Y(x, z); G.box(x, z, 1, 0, .25, .25, yb - .02, yb + .5, SKC.conD); 
    G.cyl(x, z, .1, yb + .5, yb + 9, SKC.pole);
    for (const s of [-1, 1]) { G.box(x + s * .55, z, 1, 0, .55, .04, yb + 8.85, yb + 8.95, SKC.pole); G.box(x + s * 1.0, z, 1, 0, .32, .16, yb + 8.75, yb + 8.85, [.85, .86, .88]); } }
  // bancos de concreto na calçada, ao lado da JamRock
  for (const tt of [20, 23.5]) { const x = -32.89 + e[0] * tt - en[0] * 1.6, z = -128.92 + e[1] * tt - en[1] * 1.6, yb = tY(x, z); G.box(x, z, e[0], e[1], 1.0, .22, yb, yb + .45, SKC.con); }
  grp.add(G.mesh(mat));
  buildJamRock(grp, mat);
  grp.userData.kind = 'b'; grp.userData.PL = PL; scene.add(grp); skateGrp = grp; dirty = true;
}

function jamSign() { // letreiro de tábuas vermelhas com "JAMROCK" em branco (como nas fotos)
  const c = document.createElement('canvas'); c.width = 1024; c.height = 236; const g = c.getContext('2d');
  for (let k = 0; k < 5; k++) { const y = k * 47.2; const r = 168 + (k * 37 % 5) * 6; g.fillStyle = `rgb(${r},${34 + k % 2 * 6},${40 + k % 3 * 4})`; g.fillRect(0, y, 1024, 47.2);
    for (let i = 0; i < 90; i++) { const x = (i * 977 + k * 331) % 1024, w = 30 + (i * 53) % 140; g.fillStyle = `rgba(${i % 3 ? 255 : 60},${i % 3 ? 210 : 20},${i % 3 ? 200 : 20},${.05 + (i % 4) * .02})`; g.fillRect(x, y + 4 + (i % 7) * 6, w, 2 + i % 3); }
    g.fillStyle = 'rgba(40,6,8,.55)'; g.fillRect(0, y + 44, 1024, 3.2); }
  g.fillStyle = 'rgba(30,5,6,.5)'; g.fillRect(0, 0, 1024, 7); g.fillRect(0, 229, 1024, 7);
  g.font = '900 150px "Arial Black", Impact, "Helvetica Neue", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const txt = 'JAMROCK'; let w = g.measureText(txt).width; const sx = Math.min(1, 900 / w);
  g.save(); g.translate(512, 122); g.scale(sx * 1.02, 1.05); g.fillStyle = 'rgba(60,10,10,.45)'; g.fillText(txt, 4, 5); g.fillStyle = '#ebe7df'; g.fillText(txt, 0, 0);
  g.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(150,140,130,${.15 + (i % 5) * .05})`; g.fillRect(((i * 613) % 1100) - 560, ((i * 197) % 160) - 80, 3 + i % 9, 1 + i % 3); } g.restore();
  return c;
}
function jamFlag() { // bandeira vertical vermelha, texto branco de baixo para cima
  const c = document.createElement('canvas'); c.width = 128; c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#d22630';
  g.beginPath(); g.moveTo(8, 506); g.lineTo(8, 70); g.quadraticCurveTo(14, 6, 74, 6); g.quadraticCurveTo(122, 30, 118, 150); g.lineTo(108, 506); g.closePath(); g.fill();
  g.save(); g.translate(64, 330); g.rotate(-Math.PI / 2); g.fillStyle = '#f4f1ea'; g.font = '900 64px "Arial Black", Impact, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('JAMROCK', 0, 0); g.restore();
  g.fillStyle = '#f4f1ea'; g.beginPath(); g.moveTo(50, 58); g.lineTo(64, 40); g.lineTo(78, 58); g.lineTo(70, 58); g.lineTo(64, 50); g.lineTo(58, 58); g.closePath(); g.fill();
  return c;
}
function buildJamRock(grp, mat) {
  const [fx, fz] = JAM.f0, [dx, dz] = JAM.d, nvx = dz, nvz = -dx; // n: para a pista
  const W = (s, n, y) => [fx + dx * s + nvx * n, y, fz + dz * s + nvz * n];
  let yb = 1e9; for (const [s, n] of [[0, 0], [JAM.L, 0], [0, -JAM.dep], [JAM.L, -JAM.dep], [JAM.L / 2, 0]]) { const p = W(s, n, 0); yb = Math.min(yb, tY(p[0], p[2])); } yb -= .02;
  const G = skateGeo(), Hc = 2.59, D = JAM.dep, F = [nvx, 0, nvz], Bk = [-nvx, 0, -nvz], Sd = [dx, 0, dz];
  // bloquetes na frente (até perto da mureta da pista)
  for (let s = -1; s < 21; s += 1) for (let n = 0; n < 4; n += 1) { const q = [[s, n], [s + 1, n], [s + 1, n + 1], [s, n + 1]].map(([a, b]) => { const p = W(a, b, 0); p[1] = tY(p[0], p[2]) + .05; return p; }); if (q.some(p => inPolyP(SKATE.poly, p[0], p[2]))) continue; G.quad(q[0], q[3], q[2], q[1], [0, 1, 0], [1, 1, 1], 2); }
  // containers: frente corrugada (nervuras de verdade), aberturas da porta e da janela
  const openings = [[2.0, 6.4, 1.0, 2.05], [9.7, 11.6, .12, 2.2]]; const pitch = .28;
  for (let s = 0; s < JAM.L - 1e-6; s += pitch) { const s1 = Math.min(s + pitch, JAM.L), q = pitch / 4, dn = -.035;
    const parts = [[s, s + q, 0, 0], [s + q, s + 2 * q, 0, dn], [s + 2 * q, s + 3 * q, dn, dn], [s + 3 * q, s1, dn, 0]];
    const sm = (s + s1) / 2; let ys = [[yb, yb + Hc]]; for (const [a, b, y0, y1] of openings) if (sm > a && sm < b) ys = [[yb, yb + y0], [yb + y1, yb + Hc]];
    for (const [a, b0, na, nb] of parts) { const b = Math.min(b0, s1); if (b - a < 1e-4) continue; const ds = b - a, dd = nb - na, L = Math.hypot(ds, dd), ns = -dd / L, nf = ds / L; const nn = [dx * ns + nvx * nf, 0, dz * ns + nvz * nf];
      for (const [y0, y1] of ys) if (y1 - y0 > .01) G.quad(W(a, na, y0), W(b, nb, y0), W(b, nb, y1), W(a, na, y1), nn, SKC.green); } }
  for (const [a, b, y0, y1] of openings) { const bx = .45; G.quad(W(a, -bx, yb + y0), W(b, -bx, yb + y0), W(b, -bx, yb + y1), W(a, -bx, yb + y1), F, [.07, .06, .05]);
    G.quad(W(a, 0, yb + y0), W(a, -bx, yb + y0), W(a, -bx, yb + y1), W(a, 0, yb + y1), Sd, SKC.woodD); G.quad(W(b, -bx, yb + y0), W(b, 0, yb + y0), W(b, 0, yb + y1), W(b, -bx, yb + y1), [-dx, 0, -dz], SKC.woodD);
    G.quad(W(a, 0, yb + y1), W(b, 0, yb + y1), W(b, -bx, yb + y1), W(a, -bx, yb + y1), [0, -1, 0], SKC.woodD); G.quad(W(a, -bx, yb + y0), W(b, -bx, yb + y0), W(b, 0, yb + y0), W(a, 0, yb + y0), [0, 1, 0], y0 > .5 ? SKC.wood : SKC.woodD);
    const fr = .07; for (const [p0, p1, q0, q1] of [[a - fr, a, y0, y1], [b, b + fr, y0, y1], [a - fr, b + fr, y1, y1 + fr]]) G.quad(W(p0, .01, yb + q0), W(p1, .01, yb + q0), W(p1, .01, yb + q1), W(p0, .01, yb + q1), F, SKC.dark); }
  G.quad(W(0, -D, yb), W(JAM.L, -D, yb), W(JAM.L, -D, yb + Hc), W(0, -D, yb + Hc), Bk, SKC.greenD); G.quad(W(0, 0, yb + Hc), W(JAM.L, 0, yb + Hc), W(JAM.L, -D, yb + Hc), W(0, -D, yb + Hc), [0, 1, 0], [.36, .40, .36]);
  G.quad(W(0, -D, yb), W(0, 0, yb), W(0, 0, yb + Hc), W(0, -D, yb + Hc), [-dx, 0, -dz], SKC.greenD); G.quad(W(JAM.L, 0, yb), W(JAM.L, -D, yb), W(JAM.L, -D, yb + Hc), W(JAM.L, 0, yb + Hc), Sd, SKC.greenD);
  for (const s of [7.6, 13.75]) { const p = W(s, .06, 0); G.box(p[0], p[2], dx, dz, .1, .1, yb, yb + Hc + .05, SKC.woodD); } // postes de madeira escura entre os containers
  // telhado de fibrocimento ondulado sobre o trecho do balcão (norte)
  { const s0 = -.2, s1 = 7.7, n0 = -D - .1, n1 = 1.25, y0 = yb + Hc + .32, y1 = yb + Hc + .12, st = .09; for (let s = s0; s < s1 - 1e-6; s += st) { const sa = s, sb = Math.min(s + st, s1), wa = .03 * Math.sin(sa / .18 * Math.PI), wb = .03 * Math.sin(sb / .18 * Math.PI);
      const sl = -(wb - wa) / (sb - sa), nn = [dx * sl, 1, dz * sl], L = Math.hypot(...nn); G.quad(W(sa, n0, y0 + wa), W(sa, n1, y1 + wa), W(sb, n1, y1 + wb), W(sb, n0, y0 + wb), nn.map(v => v / L), SKC.fibro); }
    for (const s of [.3, 7.3]) { const p = W(s, 1.15, 0); G.box(p[0], p[2], dx, dz, .06, .06, yb, y1, SKC.woodD); } }
  // deque de paletes na porta, bancos e mesas vermelhas de piquenique, plantas
  { const p = W(10.65, .7, 0); G.box(p[0], p[2], dx, dz, 2.6, .65, yb, yb + .14, SKC.wood); }
  const picnic = (s, n, rot) => { const ca = Math.cos(rot), sa = Math.sin(rot), ux = dx * ca + nvx * sa, uz = dz * ca + nvz * sa, vx = -uz, vz = ux; const p = W(s, n, 0), y = tY(p[0], p[2]) + .05;
    G.box(p[0], p[2], ux, uz, .9, .38, y + .7, y + .76, SKC.red); for (const o of [-.62, .62]) G.box(p[0] + vx * o, p[2] + vz * o, ux, uz, .9, .13, y + .41, y + .46, SKC.red);
    for (const a of [-.7, .7]) G.box(p[0] + ux * a, p[2] + uz * a, ux, uz, .05, .72, y, y + .1, SKC.woodD), G.box(p[0] + ux * a, p[2] + uz * a, ux, uz, .05, .05, y, y + .7, SKC.woodD); };
  picnic(3.6, 2.5, .12); picnic(15.6, 2.6, -.1); picnic(18.0, 2.9, .25);
  // plantas de folha grande (como as das fotos), ao lado da porta e do balcão
  const clump = (s0, n0) => { const p = W(s0, n0, 0), y0 = yb + .04; for (let k = 0; k < 8; k++) { const th = k / 8 * 6.283 + s0 * 1.7, ux = Math.cos(th), uz = Math.sin(th), vx = -uz, vz = ux, hg = .5 + (k * 37 % 5) * .13, L = .5 + (k % 3) * .12, Wd = .42 + (k % 2) * .08;
      G.box(p[0] + ux * .07, p[2] + uz * .07, ux, uz, .025, .018, y0, y0 + hg, [.30, .50, .16]); const bx = p[0] + ux * .1, bz = p[2] + uz * .1, by = y0 + hg, col = k % 2 ? SKC.plant : [.16, .38, .11];
      const tip = [bx + ux * L, by - .12 - (k % 3) * .05, bz + uz * L], l1 = [bx + ux * L * .4 + vx * Wd / 2, by + .06, bz + uz * L * .4 + vz * Wd / 2], r1 = [bx + ux * L * .4 - vx * Wd / 2, by + .06, bz + uz * L * .4 - vz * Wd / 2], ctr = [bx, by - 2, bz];
      G.face([[bx, by, bz], l1, tip], col, ctr); G.face([[bx, by, bz], tip, r1], col, ctr); } };
  clump(7.0, .5); clump(14.3, .55); clump(1.0, 1.3);
  // balcão da janela
  { const p = W(4.2, .22, 0); G.box(p[0], p[2], dx, dz, 2.3, .22, yb + .98, yb + 1.04, SKC.wood); }
  grp.add(G.mesh(mat));
  // letreiro (com tábua de fundo) e luminárias; bandeira
  const tmat = tex => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { map: { value: tex }, ...common(), ...SU }, vertexShader: skateTexVS, fragmentShader: skateTexFS });
  const plane = (s0, s1, n, y0, y1, tex) => { const g = new THREE.BufferGeometry(), a = W(s1, n, y0), b = W(s0, n, y0), c = W(s0, n, y1), d = W(s1, n, y1); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(6).fill(0).flatMap(() => F), 3)); const m = new THREE.Mesh(g, tmat(tex)); m.layers.enable(1); return m; };
  const st = new THREE.CanvasTexture(jamSign()); st.anisotropy = Math.min(8, R.capabilities.getMaxAnisotropy()); st.minFilter = THREE.LinearMipMapLinearFilter;
  const sy0 = yb + Hc - .12, sy1 = sy0 + 1.45; grp.add(plane(7.5, 13.8, .1, sy0, sy1, st));
  const G2 = skateGeo(); { const p = W(10.65, .02, 0); G2.box(p[0], p[2], dx, dz, 3.17, .06, sy0 - .03, sy1 + .03, [.30, .07, .07]); }
  for (const s of [8.8, 12.5]) { const p = W(s, -.05, 0), q = W(s, .45, 0); G2.box(p[0], p[2], dx, dz, .025, .025, sy1, sy1 + .75, SKC.dark); G2.box((p[0] + q[0]) / 2, (p[2] + q[2]) / 2, nvx, nvz, .27, .025, sy1 + .72, sy1 + .76, SKC.dark); G2.box(q[0], q[2], dx, dz, .16, .09, sy1 + .62, sy1 + .74, [.2, .2, .2]); }
  { const p = W(18.6, 1.5, 0), y = tY(p[0], p[2]); G2.cyl(p[0], p[2], .022, y, y + 3.6, [.85, .85, .85], 6); }
  grp.add(G2.mesh(mat));
  const ft = new THREE.CanvasTexture(jamFlag()); const fp = W(18.6, 1.5, 0), fy = tY(fp[0], fp[2]); grp.add(plane(18.6, 19.35, 1.5, fy + .35, fy + 3.55, ft));
}

/* ---------- marcos da cidade: Igreja Matriz Santo Inácio de Loyola (planta do OpenStreetMap; torre central de 65,6 m, duas torres menores e relógio) ---------- */
const MATRIZ = {"poly": [[-80.69, 30.8], [-79.38, 33.87], [-77.21, 32.95], [-75.87, 36.0], [-79.23, 37.48], [-76.0, 44.85], [-72.69, 43.4], [-71.12, 47.12], [-73.24, 48.06], [-71.77, 51.39], [-69.66, 50.45], [-66.39, 49.25], [-66.85, 48.05], [-43.52, 38.97], [-43.05, 40.18], [-21.76, 31.26], [-23.74, 27.25], [-21.2, 26.19], [-19.76, 24.88], [-18.97, 22.56], [-19.09, 20.29], [-19.83, 18.02], [-21.07, 16.05], [-23.06, 15.36], [-25.03, 15.24], [-27.76, 16.15], [-29.84, 11.97], [-74.03, 29.53], [-74.62, 28.35], [-78.52, 29.88]], "mid": [-48.45, 30.66], "ax": [-0.9372, 0.3487], "L": 62.46, "W": 22.58};
function inMatriz(x, z) { const P = MATRIZ.poly; let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; }
let matrizGrp = null;
function buildMatriz() {
  if (matrizGrp) return; const g = new THREE.Group(); const [mx, mz] = MATRIZ.mid, [ax, az] = MATRIZ.ax, px = -az, pz = ax, L = MATRIZ.L, W = MATRIZ.W;
  let base = 1e9; for (const [x, z] of MATRIZ.poly) base = Math.min(base, hAt(x, z), tY(x, z)); base -= .2;
  const Wp = [], Wn = [], Ww = [], Wb = [];
  const wallBox = (P, y0, H, kb, ci) => { let u = 0; const n = P.length; let A2 = 0; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; A2 += a[0] * b[1] - b[0] * a[1]; }
    for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .05) continue; let nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l; if (A2 < 0) { nx = -nx; nz = -nz; }
      const A = [a[0], y0, a[1]], B = [b[0], y0, b[1]], C = [b[0], y0 + H, b[1]], D = [a[0], y0 + H, a[1]]; const vb = y0 + H - base;
      const tri = (p, q, r, wq) => { Wp.push(...p, ...q, ...r); for (let k = 0; k < 3; k++) { Wn.push(nx, 0, nz); Wb.push(vb, kb); } Ww.push(...wq); };
      const va = y0 - base;
      if ((b[0] - a[0]) * nz - (b[1] - a[1]) * nx > 0) { tri(A, B, C, [u, va, ci, 1, u + l, va, ci, 1, u + l, vb, ci, 1]); tri(A, C, D, [u, va, ci, 1, u + l, vb, ci, 1, u, vb, ci, 1]); }
      else { tri(A, C, B, [u, va, ci, 1, u + l, vb, ci, 1, u + l, va, ci, 1]); tri(A, D, C, [u, va, ci, 1, u, vb, ci, 1, u + l, vb, ci, 1]); }
      u += l; } };
  const sq = (cx, cz, s) => [[cx + ax * s + px * s, cz + az * s + pz * s], [cx - ax * s + px * s, cz - az * s + pz * s], [cx - ax * s - px * s, cz - az * s - pz * s], [cx + ax * s - px * s, cz + az * s - pz * s]];
  const HN = 15.5, MZC = 32 + 19 * 1024 + 18 * 32 + 16; wallBox(MATRIZ.poly, base - 2, HN + 2, 20, MZC); // cor de pedra/concreto da fachada, como nas fotos 360° // nave (paredes no contorno real)
  const tcx = mx + ax * (L / 2 - 3.9), tcz = mz + az * (L / 2 - 3.9); const HT = 56; wallBox(sq(tcx, tcz, 3.75), base - 2, HT + 2, 22, MZC);
  const sm = [[mx + ax * (L / 2 - 2.6) + px * (W / 2 - 2.6), mz + az * (L / 2 - 2.6) + pz * (W / 2 - 2.6)], [mx + ax * (L / 2 - 2.6) - px * (W / 2 - 2.6), mz + az * (L / 2 - 2.6) - pz * (W / 2 - 2.6)]], HS = 25;
  for (const [x, z] of sm) wallBox(sq(x, z, 2.4), base - 2, HS + 2, 22, MZC);
  const gw = new THREE.BufferGeometry(); gw.setAttribute('position', new THREE.Float32BufferAttribute(Wp, 3)); gw.setAttribute('normal', new THREE.Float32BufferAttribute(Wn, 3)); gw.setAttribute('aW', new THREE.Float32BufferAttribute(Ww, 4)); gw.setAttribute('aB', new THREE.Float32BufferAttribute(Wb, 2)); gw.computeBoundingSphere();
  const mw = new THREE.Mesh(gw, wallMat); mw.layers.enable(1); g.add(mw);
  // telhados: duas águas na nave, pirâmides nas torres
  const rp = [], rc = []; const roofC = [.36, .34, .33], spC = [.30, .32, .33];
  const add = (a, b, c, col) => { rp.push(...a, ...b, ...c); rc.push(...col, ...col, ...col); };
  const ridge = base + HN + W / 2 * .62, eave = base + HN; const e = (s, t, y) => [mx + ax * s + px * t, y, mz + az * s + pz * t];
  const s0 = -L / 2 - .4, s1 = L / 2 - 7.8, t = W / 2 + .5;
  add(e(s0, t, eave), e(s1, t, eave), e(s1, 0, ridge), roofC); add(e(s0, t, eave), e(s1, 0, ridge), e(s0, 0, ridge), roofC);
  add(e(s0, -t, eave), e(s1, 0, ridge), e(s1, -t, eave), roofC); add(e(s0, -t, eave), e(s0, 0, ridge), e(s1, 0, ridge), roofC);
  add(e(s0, t, eave), e(s0, 0, ridge), e(s0, -t, eave), [.82, .8, .76]); add(e(s1, t, eave), e(s1, -t, eave), e(s1, 0, ridge), [.82, .8, .76]);
  const pyr = (cx, cz, s, y0, h, col) => { const P = sq(cx, cz, s + .25), top = [cx, y0 + h, cz]; for (let i = 0; i < 4; i++) { const a = P[i], b = P[(i + 1) % 4]; add([a[0], y0, a[1]], [b[0], y0, b[1]], top, col); } };
  pyr(tcx, tcz, 3.75, base + HT, 9.6, spC); for (const [x, z] of sm) pyr(x, z, 2.4, base + HS, 5.5, spC);
  const gr = new THREE.BufferGeometry(); gr.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); gr.setAttribute('color', new THREE.Float32BufferAttribute(rc, 3)); gr.computeVertexNormals();
  const roofMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...common(), ...SU }, vertexShader: `attribute vec3 color; varying vec3 vC; varying vec3 vN; varying vec3 vW; varying float vD; void main(){ vC=color; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vec4 mv=viewMatrix*w; vD=-mv.z; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 sun; uniform vec3 fogC; uniform float fogD; uniform float wet; varying vec3 vC; varying vec3 vN; varying vec3 vW; varying float vD; ${FOGF} ${LIGHT} void main(){ vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n; float d=max(dot(n,sun),0.); float tl=.92+.08*step(.5,fract(vW.y*3.3)); vec3 c=vC*tl*(amb(n)+SUNC*.62*d*shadowAt(vW,n)); c*=1.-.2*wet; gl_FragColor=vec4(mix(grade(c),fogC,fogF(vD)),1.); }` });
  const mr = new THREE.Mesh(gr, roofMat); mr.layers.enable(1); g.add(mr);
  // relógio nas quatro faces da torre central
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const q = cv.getContext('2d'); q.fillStyle = '#f4f1e8'; q.beginPath(); q.arc(128, 128, 124, 0, 7); q.fill(); q.strokeStyle = '#222'; q.lineWidth = 8; q.stroke();
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; q.lineWidth = i % 3 ? 5 : 11; q.beginPath(); q.moveTo(128 + Math.sin(a) * 98, 128 - Math.cos(a) * 98); q.lineTo(128 + Math.sin(a) * 116, 128 - Math.cos(a) * 116); q.stroke(); }
  const now = new Date(), hA = ((now.getHours() % 12) + now.getMinutes() / 60) / 12 * Math.PI * 2, mA = now.getMinutes() / 60 * Math.PI * 2;
  q.lineCap = 'round'; q.lineWidth = 12; q.beginPath(); q.moveTo(128, 128); q.lineTo(128 + Math.sin(hA) * 58, 128 - Math.cos(hA) * 58); q.stroke(); q.lineWidth = 8; q.beginPath(); q.moveTo(128, 128); q.lineTo(128 + Math.sin(mA) * 90, 128 - Math.cos(mA) * 90); q.stroke();
  const ct = new THREE.CanvasTexture(cv); const cm = new THREE.MeshBasicMaterial({ map: ct, transparent: true, fog: true });
  for (let i = 0; i < 4; i++) { const ang = Math.atan2(ax, az) + i * Math.PI / 2, nx = Math.sin(ang), nz = Math.cos(ang); const pl = new THREE.Mesh(new THREE.CircleGeometry(1.9, 32), cm); pl.position.set(tcx + nx * 3.8, base + HT - 12, tcz + nz * 3.8); pl.rotation.y = ang; g.add(pl); }
  g.userData.kind = 'b'; scene.add(g); matrizGrp = g; dirty = true;
}

const BLDS = []; // para clique
let WBH = null; // altura corrigida pelas nuvens de pontos 3D do Mapillary (só onde os pontos mostram o prédio mais alto)
let WCOL = null; // cor da fachada por prédio, tirada das fotos 360° do Mapillary (CC BY-SA)
async function buildBlock(buf, bkey) { const wc = (WCOL && bkey && WCOL[bkey]) || null, bh = (WBH && bkey && WBH[bkey]) || null;
  const dv = new DataView(buf); let o = 4; const nb = dv.getUint32(o, true), nt = dv.getUint32(o + 4, true), ox = dv.getFloat32(o + 8, true), oz = dv.getFloat32(o + 12, true); o += 16;
  const grp = new THREE.Group(); const T = META.tile;
  const walls = new Map(); const roofs = new Map(); const tkey = (x, z) => Math.floor((x - META.mx) / T) + ',' + Math.floor((z - META.mz) / T);
  const wallOf = (x, z) => { const k = tkey(x, z); let w = walls.get(k); if (!w) { w = { p: [], n: [], w: [], b: [] }; walls.set(k, w); } return w; };
  let t0 = performance.now();
  const roofOf = (x, z) => { const i = Math.floor((x - META.mx) / T), j = Math.floor((z - META.mz) / T), k = i + ',' + j; let r = roofs.get(k); if (!r) { r = { p: [], n: [], a: [], i, j }; roofs.set(k, r); } return r; };
  const minA = LOW ? 45 : 0;
  const quad = (A, a, b, c, d, nx, nz, ua, ub, va, vb, ci, fl, H, kind) => { // parede: a,b embaixo; c,d em cima
    const inv = (-(b[2] - a[2]) * nx + (b[0] - a[0]) * nz) < 0;
    let W4 = [[ua, va], [ub, va], [ub, vb], [ua, va], [ub, vb], [ua, vb]];
    if (!inv) A.p.push(...a, ...b, ...c, ...a, ...c, ...d); else { A.p.push(...a, ...c, ...b, ...a, ...d, ...c); W4 = [[ua, va], [ub, vb], [ub, va], [ua, va], [ua, vb], [ub, vb]]; }
    for (let q = 0; q < 6; q++) A.n.push(nx, 0, nz); for (const [uu, vv] of W4) { A.w.push(uu, vv, ci, fl); A.b.push(H, kind); }
  };
  let rAng = 0; const tri = (r, a, b, c, n, proc) => { const v = proc + 2 * rAng; r.p.push(...a, ...b, ...c); r.n.push(...n, ...n, ...n); r.a.push(v, v, v); }; // aP = telhado de laje (0/1) + 2 × direção do prédio (0..99)
  const fnorm = (a, b, c) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const L = Math.hypot(nx, ny, nz) || 1; if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; } return [nx / L, ny / L, nz / L]; };
  for (let q = 0; q < nb; q++) {
    if ((q & 255) === 0 && performance.now() - t0 > 10) { await new Promise(r => setTimeout(r, 0)); t0 = performance.now(); }
    const nv = dv.getUint8(o), fl = dv.getUint8(o + 1), hb = bh && bh[q], H = hb || dv.getUint16(o + 2, true) / 10, ci = (wc && wc[q] != null) ? wc[q] : dv.getUint8(o + 4), floors = hb ? Math.max(dv.getUint8(o + 5), Math.round(hb / 3.1)) : dv.getUint8(o + 5), cx = ox + dv.getUint16(o + 6, true) / 10, cz = oz + dv.getUint16(o + 8, true) / 10; o += 10;
    const P = []; for (let k = 0; k < nv; k++) { P.push([cx + dv.getInt16(o, true) / 10, cz + dv.getInt16(o + 2, true) / 10]); o += 4; }
    { let bl = 0, ba = 0; for (let k = 0; k < nv; k++) { const a = P[k], b = P[(k + 1) % nv], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > bl) { bl = l; ba = Math.atan2(b[1] - a[1], b[0] - a[0]); } } rAng = Math.round(((ba % Math.PI) + Math.PI) % Math.PI / Math.PI * 99); }
    let RQ = null; if (fl & 3) { RQ = []; for (let k = 0; k < 4; k++) { RQ.push([cx + dv.getInt16(o, true) / 10, cz + dv.getInt16(o + 2, true) / 10]); o += 4; } }
    let A2 = 0; for (let k = 0; k < nv; k++) { const p = P[k], r = P[(k + 1) % nv]; A2 += p[0] * r[1] - r[0] * p[1]; } const area = Math.abs(A2) / 2;
    if (area < minA || (fl & 16)) continue; if (inMatriz(cx, cz) || skateBusy(cx, cz)) continue; // fl&16: prédio que estava no meio da rua e saiu
    let base = 1e9; for (const p of P) base = Math.min(base, hAt(p[0], p[1]), tY(p[0], p[1])); base -= .2;
    const pitched = (fl & 3) !== 0; let rise = 0;
    if (pitched) { const e1 = Math.hypot(RQ[1][0] - RQ[0][0], RQ[1][1] - RQ[0][1]), e2 = Math.hypot(RQ[2][0] - RQ[1][0], RQ[2][1] - RQ[1][1]); rise = Math.min(H * .42, .3 * Math.min(e1, e2)); }
    const Hw = H - rise, y0 = base - 2.5, y1 = base + Hw + .3, sty = floors >= 3 ? Math.floor(((cx * 7.31 + cz * 3.17) % 4 + 4) % 4) : 0, kind = (floors >= 3 ? 1 : 0) + sty * 2;
    BLDS.push({ x: cx, z: cz, H, floors, base, r: Math.sqrt(area) * .7, P, A2 }); const W = wallOf(cx, cz);
    // paredes
    let u = 0;
    for (let k = 0; k < nv; k++) { const p = P[k], r = P[(k + 1) % nv]; const L = Math.hypot(r[0] - p[0], r[1] - p[1]); if (L < .05) continue; let nx = (r[1] - p[1]) / L, nz = -(r[0] - p[0]) / L; if (A2 < 0) { nx = -nx; nz = -nz; }
      quad(W, [p[0], y0, p[1]], [r[0], y0, r[1]], [r[0], y1, r[1]], [p[0], y1, p[1]], nx, nz, u, u + L, -2.5, y1 - base, ci, floors, Hw + .3, kind); u += L; }
    const rf = roofOf(cx, cz), proc = (fl & 8) ? 1 : 0;
    if (!pitched) {
      const T2 = THREE.ShapeUtils.triangulateShape(P.map(p => new THREE.Vector2(p[0], p[1])), []);
      for (const [a, b, c] of T2) tri(rf, [P[a][0], y1, P[a][1]], [P[b][0], y1, P[b][1]], [P[c][0], y1, P[c][1]], [0, 1, 0], proc);
      if (fl & 4) { // casa de máquinas / caixa d'água no topo
        const s = cl(Math.sqrt(area) * .22, 2.5, 7), hh = 3.2; const c = [cx, cz];
        const dx = P[1][0] - P[0][0], dz = P[1][1] - P[0][1], L = Math.hypot(dx, dz) || 1, ex = [dx / L * s, dz / L * s], ez = [-dz / L * s, dx / L * s];
        const Q = [[c[0] - ex[0] - ez[0], c[1] - ex[1] - ez[1]], [c[0] + ex[0] - ez[0], c[1] + ex[1] - ez[1]], [c[0] + ex[0] + ez[0], c[1] + ex[1] + ez[1]], [c[0] - ex[0] + ez[0], c[1] - ex[1] + ez[1]]];
        let uu = 0; for (let k = 0; k < 4; k++) { const p = Q[k], r = Q[(k + 1) % 4], L2 = Math.hypot(r[0] - p[0], r[1] - p[1]); let nx = (r[1] - p[1]) / L2, nz = -(r[0] - p[0]) / L2; const sg = ((Q[1][0] - Q[0][0]) * (Q[2][1] - Q[0][1]) - (Q[1][1] - Q[0][1]) * (Q[2][0] - Q[0][0])) < 0 ? -1 : 1; nx *= sg; nz *= sg;
          quad(W, [p[0], y1, p[1]], [r[0], y1, r[1]], [r[0], y1 + hh, r[1]], [p[0], y1 + hh, p[1]], nx, nz, uu, uu + L2, 99, 99 + hh, 9, 1, 0, 0); uu += L2; }
        tri(rf, [Q[0][0], y1 + hh, Q[0][1]], [Q[1][0], y1 + hh, Q[1][1]], [Q[2][0], y1 + hh, Q[2][1]], [0, 1, 0], 1); tri(rf, [Q[0][0], y1 + hh, Q[0][1]], [Q[2][0], y1 + hh, Q[2][1]], [Q[3][0], y1 + hh, Q[3][1]], [0, 1, 0], 1);
      }
    } else {
      // telhado de 4 águas (fl=1) ou 2 águas (fl=2) sobre o retângulo mínimo, com beiral
      const C = [(RQ[0][0] + RQ[2][0]) / 2, (RQ[0][1] + RQ[2][1]) / 2]; const Q = RQ.map(p => [C[0] + (p[0] - C[0]) * 1.07, C[1] + (p[1] - C[1]) * 1.07]);
      let [a, b, c, d] = Q; const e1 = Math.hypot(b[0] - a[0], b[1] - a[1]), e2 = Math.hypot(c[0] - b[0], c[1] - b[1]);
      if (e2 > e1) { [a, b, c, d] = [b, c, d, a]; } // a-b é o lado comprido
      const Lg = Math.max(e1, e2), Sh = Math.min(e1, e2), dir = [(b[0] - a[0]) / Lg, (b[1] - a[1]) / Lg];
      const mAD = [(a[0] + d[0]) / 2, (a[1] + d[1]) / 2], mBC = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2];
      const ins = (fl & 3) === 1 ? Math.min(Sh / 2, Lg / 2 - .3) : 0;
      const r0 = [mAD[0] + dir[0] * ins, mAD[1] + dir[1] * ins], r1 = [mBC[0] - dir[0] * ins, mBC[1] - dir[1] * ins];
      const yE = y1, yR = y1 + rise; const A3 = p => [p[0], yE, p[1]], R3 = p => [p[0], yR, p[1]];
      const face = (p1, p2, p3) => { const n = fnorm(p1, p2, p3); tri(rf, p1, p2, p3, n, 0); };
      face(A3(a), A3(b), R3(r1)); face(A3(a), R3(r1), R3(r0)); face(A3(c), A3(d), R3(r0)); face(A3(c), R3(r0), R3(r1));
      if ((fl & 3) === 1) { face(A3(d), A3(a), R3(r0)); face(A3(b), A3(c), R3(r1)); }
      else { // oitões em alvenaria
        for (const [p1, p2, rr] of [[d, a, r0], [b, c, r1]]) { const L2 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]); let nx = (p2[1] - p1[1]) / L2, nz = -(p2[0] - p1[0]) / L2; const ctr = [C[0] - (p1[0] + p2[0]) / 2, C[1] - (p1[1] + p2[1]) / 2]; if (nx * ctr[0] + nz * ctr[1] > 0) { nx = -nx; nz = -nz; }
          for (const ord of [[p1, p2], [p2, p1]]) { W.p.push(ord[0][0], yE, ord[0][1], ord[1][0], yE, ord[1][1], rr[0], yR, rr[1]); for (let q2 = 0; q2 < 3; q2++) { W.n.push(nx, 0, nz); W.b.push(0, 0); } W.w.push(0, 99, ci, 1, L2, 99, ci, 1, L2 / 2, 99 + rise, ci, 1); } }
      }
    }
  }
  for (const [k, W] of walls) { if (!W.p.length) continue;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(W.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(W.n), 3)); g.setAttribute('aW', new THREE.BufferAttribute(new Float32Array(W.w), 4)); g.setAttribute('aB', new THREE.BufferAttribute(new Float32Array(W.b), 2)); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, wallMat); m.layers.enable(1); m.userData.kind = 'b'; m.userData.tile = k; grp.add(m); }
  for (const r of roofs.values()) {
    const t = tiles.get(r.i + ',' + r.j); if (!t) continue;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(r.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(r.n, 3)); g.setAttribute('aP', new THREE.Float32BufferAttribute(r.a, 1)); g.computeBoundingSphere();
    const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, extensions: { derivatives: true }, vertexShader: roofVS, fragmentShader: roofFS, uniforms: { tTile: TX.tile, tFibro: TX.fibro, tMetal: TX.metal, tConc: TX.conc, matOn: MATON, sun: t.u.sun, fogC: t.u.fogC, fogD: t.u.fogD, wet: t.u.wet, tex: t.u.tex, rect: t.u.rect, org: { value: new THREE.Vector2(t.tx, t.tz) }, T: { value: META.tile }, ...SU } });
    const m = new THREE.Mesh(g, mat); m.layers.enable(1); m.userData.kind = 'b'; m.userData.tile = r.i + ',' + r.j; grp.add(m);
  }
  // árvores: copa simples por ladrilho (as de perto da câmera são trocadas pelo conjunto dinâmico de treesDyn)
  if (nt) {
    const per = new Map(), reg = [];
    for (let k = 0; k < nt; k++) { const x = ox + dv.getUint16(o, true) / 10, z = oz + dv.getUint16(o + 2, true) / 10, r = dv.getUint8(o + 4) / 10, cr = dv.getUint8(o + 5), cg = dv.getUint8(o + 6), cb = dv.getUint8(o + 7); o += 8;
      if (r <= 0 || skateBusy(x, z)) continue; const kk = tkey(x, z); let a = per.get(kk); if (!a) { a = []; per.set(kk, a); } a.push([x, z, r, cr, cg, cb]); }
    for (const [kk, arr] of per) {
      const n = arr.length, ic = new THREE.InstancedMesh(TREES.gFar, TREES.mFar, n), ma = ic.instanceMatrix.array, ca = new Float32Array(n * 3);
      for (let k = 0; k < n; k++) { const [x, z, r, cr, cg, cb] = arr[k], y = tY(x, z), D = treeDims(x, z, r); treeMat(ma, k * 16, x, y + D[2], z, D[3], D[0], D[1], 1);
        ca[k * 3] = Math.min(1, cr / 255 * D[4]); ca[k * 3 + 1] = Math.min(1, cg / 255 * D[4] * 1.04); ca[k * 3 + 2] = Math.min(1, cb / 255 * D[4]); reg.push([x, z, r, cr, cg, cb, y]); }
      ic.instanceColor = new THREE.InstancedBufferAttribute(ca, 3); ic.instanceMatrix.needsUpdate = true;
      ic.frustumCulled = false; ic.layers.enable(1); ic.userData.kind = 't'; ic.userData.tile = kk; grp.add(ic);
    }
    if (bkey) treesAdd(bkey, reg);
  }
  return grp;
}
const TREE_D = LOW ? 700 : 1500, BLD_D = LOW ? 4500 : 9000;
function applyLayerVis() {
  for (const b of blocks.values()) if (b.group) for (const c of b.group.children) {
    const t = tiles.get(c.userData.tile); const d = t ? t.d ?? 0 : 0, vis = t ? t.vis !== false : true;
    c.visible = vis && (c.userData.kind === 'b' ? bOn && d < BLD_D : tOn && d < TREE_D);
  }
}

/* ---------- nível do rio e água ---------- */
const PREVLV = () => { const P = window.TAQ?.prev?.(); return P; };
function nowLevel() { const P = PREVLV(); if (P) return P.st.last; const o = LIVE?.obs?.find(o => o.code === '86879300'); return o ? o.last : 13; }
function levelFor(v) { if (v === 'sim') return level; if (v === '0') return nowLevel(); const P = PREVLV(); return P ? P.days[+v].p50 : nowLevel(); }
const stTxt = h => h >= 19 ? ['inundação', '#c5221f'] : h >= 17 ? ['alerta', '#e37400'] : h >= 15 ? ['atenção', '#b06000'] : ['normal', '#188038'];
function measTxt() { // "Medido agora" só vale se a medição for recente; senão diz de quando é
  const o = PREVLV()?.st || LIVE?.obs?.find(o => o.code === '86879300'); if (!o || !o.last_t) return 'Medido agora (ANA)';
  const t = new Date(o.last_t), p2 = n => String(n).padStart(2, '0'); return (Date.now() - t) / 36e5 < 6 ? 'Medido agora (ANA)' : `Medido em ${p2(t.getDate())}/${p2(t.getMonth() + 1)} às ${p2(t.getHours())}h (ANA) · dado antigo`; }
function setLevelMode(v) {
  levelMode = v; $('mlseg').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v));
  $('msim').hidden = v !== 'sim'; $('mlt2').textContent = v === 'sim' ? 'Simulação · rio em Lajeado' : 'Rio Taquari em Lajeado';
  if (v === 'sim') { initSim(); } else { SIM.play = false; level = levelFor(v); showLevel(); }
  if (!$('mbasin').hidden) drawBasin(); dirty = true;
}
function showLevel() {
  const [s, c] = stTxt(level); $('mlv').textContent = nf(level, 2) + ' m'; $('mlv').style.color = c;
  const n = BLDS.length ? countFlooded() : null;
  $('mlinfo').textContent = (levelMode === 'sim' ? 'Na simulação' : levelMode === '0' ? measTxt() : 'Previsão mais provável') + ' · ' + s + (n != null && level >= 17 ? ` · cerca de ${n.toLocaleString('pt-BR')} prédios com água na base` : '');
  if (waterMat) { waterMat.uniforms.level.value = level; if (tiles.size) updateLOD(); dirty = true; }
  if (cardRefresh) cardRefresh();
}
let fcache = { L: -1, n: 0 }; function countFlooded() { if (Math.abs(fcache.L - level) < .05) return fcache.n; let n = 0; for (const b of BLDS) if (level >= thrAt(b.x, b.z)) n++; fcache = { L: level, n }; return n; }

/* ---------- rótulos ---------- */
let labPool = [], labT = 0, nOn = true, pOn = true;
const GCOL = { food: '#e8710a', shop: '#1a73e8', health: '#d93025', edu: '#9334e6', gov: '#5f6368', fun: '#188038', stay: '#c5221f', church: '#795548', car: '#3f51b5', svc: '#00897b' };
const GIC = { food: '🍴', shop: '🛍', health: '✚', edu: '🎓', gov: '🏛', fun: '🌳', stay: '🛏', church: '⛪', car: '🚗', svc: '●' };
function getLab(i) { let d = labPool[i]; if (!d) { d = document.createElement('div'); $('mlab').appendChild(d); labPool[i] = d; } return d; }
const pv = new THREE.Vector3();
function project(x, y, z, W, H) { pv.set(x, y, z).project(cam); if (pv.z > 1 || pv.z < -1 || Math.abs(pv.x) > 1.1 || Math.abs(pv.y) > 1.1) return null; return [(pv.x + 1) / 2 * W, (1 - pv.y) / 2 * H]; }
function updateLabels() {
  const r = $('mapa').getBoundingClientRect(), W = r.width, H = r.height; let n = 0;
  const occ = []; const free = (x, y, w, h) => { for (const o of occ) if (x < o[0] + o[2] && x + w > o[0] && y < o[1] + o[3] && y + h > o[1]) return false; occ.push([x, y, w, h]); return true; };
  const alt = cam.position.y - hAt(ctl.target.x, ctl.target.z), dist = cam.position.distanceTo(ctl.target);
  const put = (cls, txt, x, y, z, w, onclick, extra) => { const p = project(x, y, z, W, H); if (!p) return; const dx = cam.position.x - x, dz = cam.position.z - z; const dd = Math.hypot(dx, dz, cam.position.y - y); if (dd > (cls === 'br' ? 16000 : cls === 'city' ? 40000 : 3000)) return;
    if (!free(p[0] - w / 2, p[1] - 9, w, 18)) return; const d = getLab(n++); d.className = 'ml ' + cls; if (d._t !== txt + extra) { d.innerHTML = extra ? extra + `<span>${esc(txt)}</span>` : esc(txt); d._t = txt + extra; } d.style.left = p[0] + 'px'; d.style.top = p[1] + 'px'; d.style.display = ''; d.onclick = onclick || null; };
  // pinos
  for (const pn of pins) { const p = project(pn.x, pn.y, pn.z, W, H); if (!p) continue; const d = getLab(n++); d.className = 'ml pin' + (pn.s ? ' s' : ''); d.innerHTML = '<b></b>'; d._t = ''; d.style.left = p[0] + 'px'; d.style.top = p[1] + 'px'; d.style.display = ''; d.onclick = null; occ.push([p[0] - 14, p[1] - 30, 28, 30]); }
  if (SEARCH) {
    if (dist > 2500) for (const [nm, la, lo] of [['Lajeado', -29.4669, -51.9614], ['Estrela', -29.502, -51.965], ['Arroio do Meio', -29.401, -51.945], ['Cruzeiro do Sul', -29.512, -51.990], ['Santa Clara do Sul', -29.474, -52.084]]) { const [cx, cz] = ll2m(lo, la); if (inDomain(cx, cz)) put('city', nm, cx, hAt(cx, cz) + 40, cz, 140); }
    if (dist > 900 && dist < 14000) for (const b of SEARCH.bairros) put('br', b.n, b.x, hAt(b.x, b.z) + 30, b.z, b.n.length * 10 + 16);
    if (pOn && dist < 1100) { const tx = ctl.target.x, tz = ctl.target.z, R0 = dist * 1.1; let k = 0;
      for (const p of PLACES_SORTED) { if (Math.abs(p.x - tx) > R0 || Math.abs(p.z - tz) > R0) continue; put('poi', p.n, p.x, hAt(p.x, p.z) + 4, p.z, Math.min(160, p.n.length * 7 + 22), () => selectPlace(p), `<i style="background:${GCOL[p.g] || '#00897b'}"></i>`); if (++k > (LOW ? 25 : 60)) break; } }
    if (nOn && dist < 2600 && !street) { const tx = ctl.target.x, tz = ctl.target.z, R0 = dist * 1.3; let k = 0;
      for (const s of STREETS_SORTED) { if (Math.abs(s.x - tx) > R0 || Math.abs(s.z - tz) > R0) continue; if (s.L < dist * .25) continue; put('st', s.n, s.x, hAt(s.x, s.z) + 3, s.z, s.n.length * 6.2 + 8); if (++k > 45) break; } }
  }
  for (let i = n; i < labPool.length; i++) if (labPool[i].style.display !== 'none') labPool[i].style.display = 'none';
  if (street) drawChevrons();
}

/* ---------- busca ---------- */
let IDX = [], PLACES_SORTED = [], STREETS_SORTED = [];
const KIND = { place: 'Lugar', addr: 'Endereço', street: 'Rua', bairro: 'Bairro' };
function buildIndex() {
  IDX = [];
  for (const p of SEARCH.places) IDX.push({ k: 'place', n: p.n, s: [p.c, p.a].filter(Boolean).join(' · '), q: norm(p.n + ' ' + p.c), x: p.x, z: p.z, p, w: p.q });
  for (const a of SEARCH.addr) IDX.push({ k: 'street', n: a.s, s: 'Rua com números de porta', q: norm(a.s), a, x: a.p[Math.floor(a.p.length / 2)][1], z: a.p[Math.floor(a.p.length / 2)][2], w: .7 });
  const seen = new Set(SEARCH.addr.map(a => norm(a.s)));
  for (const s of SEARCH.streets) if (!seen.has(norm(s.n))) IDX.push({ k: 'street', n: s.n, s: 'Rua', q: norm(s.n), x: s.x, z: s.z, w: .6 });
  for (const b of SEARCH.bairros) IDX.push({ k: 'bairro', n: b.n, s: 'Bairro', q: norm(b.n), x: b.x, z: b.z, w: .9 });
  PLACES_SORTED = SEARCH.places.slice().sort((a, b) => b.q - a.q); STREETS_SORTED = SEARCH.streets.slice().sort((a, b) => b.L - a.L);
}
const STOPW = new Set(['rua', 'r', 'av', 'avenida', 'travessa', 'tv', 'estrada', 'rodovia', 'de', 'da', 'do', 'das', 'dos', 'e', 'n', 'no', 'numero']);
function doSearch(q) {
  if (!SEARCH) return [];
  const nq = norm(q); if (!nq) return []; const numM = nq.match(/(?:^| )(\d{1,5})(?: |$)/); const num = numM ? +numM[1] : null;
  const words = nq.replace(/\d+/g, ' ').split(' ').filter(w => w && !STOPW.has(w)); if (!words.length) return [];
  const out = [];
  for (const it of IDX) { let sc = 0, ok = true; for (const w of words) { const i = it.q.indexOf(w); if (i < 0) { ok = false; break; } sc += (i === 0 || it.q[i - 1] === ' ') ? 2 : 1; } if (!ok) continue; sc += it.w + (it.q.startsWith(words[0]) ? 1 : 0); out.push([sc, it]); }
  out.sort((a, b) => b[0] - a[0]); let res = out.slice(0, 8).map(o => o[1]);
  if (num != null) { const st = res.find(r => r.k === 'street' && r.a); if (st) { let best = null; for (const p of st.a.p) if (!best || Math.abs(p[0] - num) < Math.abs(best[0] - num)) best = p;
    res.unshift({ k: 'addr', n: `${st.n}, ${best[0]}`, s: best[0] === num ? 'Endereço' : `Número mais próximo encontrado (${best[0]})`, x: best[1], z: best[2] }); } }
  return res.slice(0, 8);
}
let sugItems = [], sugOn = -1, sugTarget = null;
function showSug(list, box, onPick) {
  sugItems = list; sugOn = -1;
  if (!list.length) { box.hidden = true; return; }
  box.innerHTML = list.map((it, i) => { const g = it.p ? it.p.g : null; const bg = it.k === 'place' ? (GCOL[g] || '#00897b') : it.k === 'bairro' ? '#5f6368' : it.k === 'addr' ? '#ea4335' : '#1a73e8'; const ic = it.k === 'place' ? (GIC[g] || '●') : it.k === 'bairro' ? '◎' : it.k === 'addr' ? '⌂' : '═';
    return `<button role="option" data-i="${i}"><span class="ic" style="background:${bg}">${ic}</span><span>${esc(it.n)}<small>${esc(it.s || KIND[it.k])}</small></span></button>`; }).join('');
  box.hidden = false; box.onclick = e => { const b = e.target.closest('button'); if (b) onPick(sugItems[+b.dataset.i]); };
}
function pickResult(it) {
  $('msug').hidden = true; $('mq').value = it.n; $('mqx').hidden = false;
  if (it.k === 'place') return selectPlace(it.p);
  selectPoint(it.x, it.z, { title: it.n, sub: it.k === 'bairro' ? 'Bairro' : it.k === 'addr' ? 'Endereço' : 'Rua', street: it.k === 'street' });
}

/* ---------- ficha do lugar ---------- */
let pins = [], cardRefresh = null, sel = null;
function flyTo(x, z, dist = 420, tilt) { animTo({ tx: x, tz: z, dist, tilt: tilt ?? Math.max(.6, Math.min(V.tilt, 1.05)) }); }
let fly = null; // (mantido por compatibilidade)
function nearestAddr(x, z) { if (!SEARCH) return null; let best = null, bd = 60 * 60; for (const a of SEARCH.addr) for (const p of a.p) { const d = (p[1] - x) ** 2 + (p[2] - z) ** 2; if (d < bd) { bd = d; best = `${a.s}, ${p[0]}`; } } return best; }
function nearestBairro(x, z) { if (!SEARCH) return null; let best = null, bd = 1e12; for (const b of SEARCH.bairros) { const d = (b.x - x) ** 2 + (b.z - z) ** 2; if (d < bd) { bd = d; best = b.n; } } return best; }
// cotas publicadas (Defesa Civil de Lajeado, via Grupo A Hora, 29/06/2025): [rua, cota em m, x, z do ponto baixo]. A grade de cotas usa esses valores menos 0,2 m.
const COTAS = [["Avenida Décio Martins Costa", 19.0, -13, -278], ["Rua Alberto Torres", 19.5, -15, -494], ["Rua Coronel João Batista de Mello", 19.5, -23, -306], ["Rua João Pessoa", 19.5, -41, -389], ["Rua Coronel Júlio May", 19.5, -739, 78], ["Rua Santos Filho", 19.5, -813, -120], ["Rua Arnoldo Uhry", 19.5, -2105, -75], ["Rua Pedro Petry", 19.5, 72, -4547], ["Rua Carlos Spohr Filho", 19.7, -956, 174], ["Rua Coronel Francisco Oscar Karnal", 20.0, -650, 24], ["Avenida Beira Rio", 20.3, -954, 679]];
function cotaPub(x, z) { let b = null, bd = 60 * 60; for (const c of COTAS) { const d = (c[2] - x) ** 2 + (c[3] - z) ** 2; if (d < bd) { bd = d; b = c; } } return b; }
function floodBlock(x, z) {
  const thr = thrAt(x, z), el = hAt(x, z); const P = PREVLV();
  if (!inDomain(x, z)) return '';
  const now = nowLevel(); let h = '';
  const reach = thr >= 33.9 ? null : thr;
  if (reach == null) h += `<div class="fl ok"><b>Fora da mancha de cheia</b><br>Nem a cheia recorde de maio de 2024 (33,67 m) chegou aqui pelo rio.</div>`;
  else { const cls = level >= reach ? 'bad' : reach - level < 2 ? 'at' : 'ok';
    h += `<div class="fl ${cls}"><b>${level >= reach ? 'Com água neste nível' : 'Seco neste nível'}</b><br>A água do Taquari chega aqui quando o rio passa de <b>${nf(reach, 1)} m</b>${level >= reach ? ` · profundidade estimada ${nf(Math.max(.1, level - relAt(x, z)), 1)} m` : ` · faltam ${nf(reach - level, 1)} m`}.</div>`; }
  if (P && reach != null) { const cells = [['Agora', P.st.last], ['Em 3 dias', P.days[3].p50], ['Em 6 dias', P.days[6].p50]];
    h += `<div class="fdays">${cells.map(([n, v]) => `<div class="${v >= reach ? 'wet' : 'dry'}">${n}<b>${v >= reach ? 'com água' : 'seco'}</b>rio ${nf(v, 1)} m</div>`).join('')}</div>`; }
  const cp = cotaPub(x, z); if (cp) h += `<div class="prec"><b>Cota publicada: ${cp[0]} começa a alagar com ${nf(cp[1], 1)} m</b> (Grupo A Hora, jun/2025). O app avisa 0,2 m antes, por segurança.</div>`;
  const bai = (nearestBairro(x, z) || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), hiU = /planalto|campestre|igrejinha|imigrante|conventos/.test(bai);
  h += inLajeado(x, z) && HTHR ? `<div class="prec${hiU ? ' warn' : ''}"><b>Estimativa: pode errar 1 m ou mais em algumas ruas</b> · Fonte: mapas de alerta de Lajeado (IPH/UFRGS e Univates, 2025), que o SGB trata como estimativa preliminar, ajustados em algumas ruas pelas cotas publicadas. Em caso de risco, vale a orientação da Defesa Civil (199).${hiU ? ' <b>Neste bairro a própria fonte avisa que a incerteza é maior.</b>' : ''}</div>`
    : `<div class="prec warn"><b>Estimativa aproximada: erro típico de ±2,5 m</b> · Fora de Lajeado o app ainda não usa um mapa de inundação do município; a cota vem do relevo de satélite (ANADEM) corrigido. Confira com a Defesa Civil do município.</div>`;
  return h;
}
function card(html) { const c = $('mcard'); c.innerHTML = `<button class="x" aria-label="Fechar">✕</button>` + html; c.hidden = false; $('mroute').hidden = true; c.querySelector('.x').onclick = closeCard; c.scrollTop = 0; }
function closeCard() { $('mcard').hidden = true; pins = pins.filter(p => p.s); cardRefresh = null; sel = null; }
function selectPlace(p) {
  sel = { x: p.x, z: p.z, title: p.n }; pins = pins.filter(q => q.s); pins.push({ x: p.x, y: hAt(p.x, p.z) + 2, z: p.z });
  flyTo(p.x, p.z, 380);
  const draw = () => card(`<h2>${esc(p.n)}</h2><p class="sub">${esc(p.c)}${p.a ? ' · ' + esc(p.a) : ''}</p>
   <div class="acts"><button class="pri" data-a="route">Rotas</button><button data-a="street">Ver na rua</button></div>
   ${floodBlock(p.x, p.z)}
   ${p.t ? `<div class="row"><span>Telefone</span><span>${esc(p.t)}</span></div>` : ''}${p.w ? `<div class="row"><span>Site</span><span>${esc(p.w.replace(/^https?:\/\//, ''))}</span></div>` : ''}
   <div class="row"><span>Bairro</span><span>${esc(nearestBairro(p.x, p.z) || '—')}</span></div>`);
  draw(); cardRefresh = draw; bindActs();
}
function selectPoint(x, z, o = {}) {
  sel = { x, z, title: o.title || 'Ponto no mapa' }; pins = pins.filter(q => q.s); pins.push({ x, y: hAt(x, z) + 2, z });
  if (!o.noFly) flyTo(x, z, o.street ? 650 : 420);
  const addr = o.addr || nearestAddr(x, z);
  const draw = () => { card(`<h2>${esc(o.title || addr || 'Ponto no mapa')}</h2><p class="sub">${esc(o.sub || (addr ? 'Endereço mais próximo' : ''))}${o.bld ? '' : ''}</p>
   <div class="acts"><button class="pri" data-a="route">Rotas</button><button data-a="street">Ver na rua</button></div>
   ${o.bld ? `<div class="row"><span>Prédio</span><span>${o.bld.floors > 1 ? o.bld.floors + ' andares · ' : ''}${nf(o.bld.H, 0)} m de altura (estimada)</span></div>` : ''}
   ${floodBlock(x, z)}
   ${o.title && addr ? `<div class="row"><span>Endereço</span><span>${esc(addr)}</span></div>` : ''}
   <div class="row"><span>Bairro</span><span>${esc(nearestBairro(x, z) || '—')}</span></div>`); bindActs(); };
  draw(); cardRefresh = draw;
}
function bindActs() { const a = $('mcard').querySelector('.acts'); if (a && MLY_ON && !a.querySelector('[data-a=photo]')) { const b = document.createElement('button'); b.dataset.a = 'photo'; b.textContent = 'Fotos da rua'; a.appendChild(b); }
  $('mcard').querySelectorAll('[data-a]').forEach(b => b.onclick = () => { if (!sel) return; if (b.dataset.a === 'route') openRoute(sel); else if (b.dataset.a === 'photo') openPhotos(sel.x, sel.z); else enterStreet(sel.x, sel.z); }); }

/* ---------- rotas (desviando de ruas alagadas) ---------- */
let RG = null, routeMesh = null, rState = { from: null, to: null, mode: 'car', avoid: true, pickMode: false };
/* Ruas: m_rs.json diz, para cada trecho, 0 = rua urbana (asfalto + calçada dos dois lados), 1 = asfalto sem calçada (rodovia, estrada), 2 = estrada de chão fora da cidade.
   Esquinas: em cada cruzamento, a calçada de uma rua encontra a da outra num canto com meio-fio (antes ficava um buraco). */
const SWOF = ei => { const c = ROADS.edges[ei][3]; if (c < 15 || c >= 70) return 0; const code = ROADS._rs ? ROADS._rs[ei] : (c >= 25 ? 0 : 1); return code !== 0 ? 0 : c >= 40 ? 3 : c >= 25 ? 2.3 : 1.6; };
const SURF = ei => ROADS._rs ? (ROADS._rs[ei] === 2 ? 2 : 0) : (ROADS._osm && ROADS._osm.get(ei) || [0, 0, -1])[2];
function endAt(ei, end, s) { // ponto e direção (saindo do cruzamento) a s metros da ponta `end` (0 = início, 1 = fim) do trecho
  const E = edgeGeom(ei), L = E._c[E._c.length - 1], d = end ? L - s : s, a = ptAt(ei, d - .6), b = ptAt(ei, d + .6); let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; if (end) { dx = -dx; dz = -dz; } const p = ptAt(ei, d); return [p[0], p[1], dx, dz]; }
function junctions() {
  const E = ROADS.edges, nN = ROADS.nodes.length / 2, X = (ax, az, bx, bz) => ax * bz - az * bx; ROADS._corn = new Map(); for (const e of E) { e._c0 = 0; e._c1 = 0; }
  const inter = (px, pz, dx, dz, qx, qz, ex, ez) => { const den = X(dx, dz, ex, ez); if (Math.abs(den) < 1e-6) return null; const t = X(qx - px, qz - pz, ex, ez) / den; return [px + dx * t, pz + dz * t]; };
  for (let nd = 0; nd < nN; nd++) { const L = RG[nd].filter(ei => RW(E[ei][3]) > 0); if (L.length < 3) continue; const nx = ROADS.nodes[nd * 2], nz = ROADS.nodes[nd * 2 + 1];
    const arms = L.map(ei => { const e = E[ei], end = e[0] === nd ? 0 : 1, len = edgeGeom(ei)._c[e._c.length - 1], q = endAt(ei, end, Math.min(10, len * .45)); let dx = q[0] - nx, dz = q[1] - nz; const l = Math.hypot(dx, dz) || 1; return { ei, end, len, dx: dx / l, dz: dz / l, th: Math.atan2(dz, dx), hw: RW(e[3]), sw: SWOF(ei), c: 0 }; }).sort((p, q) => p.th - q.th);
    const cs = [];
    for (let i = 0; i < arms.length; i++) { const A = arms[i], B = arms[(i + 1) % arms.length]; if (A === B) continue; let dth = B.th - A.th; if (dth <= 0) dth += 2 * Math.PI; if (dth < .42) continue; // bifurcação muito fechada: sem canto
      // lado esquerdo (n+) de A e lado direito (n-) de B, olhando do cruzamento para fora
      const an = [-A.dz, A.dx], bn = [B.dz, -B.dx], straight = dth > 2.7; let K = null, M = null;
      if (!straight) { K = inter(nx + an[0] * A.hw, nz + an[1] * A.hw, A.dx, A.dz, nx + bn[0] * B.hw, nz + bn[1] * B.hw, B.dx, B.dz); M = inter(nx + an[0] * (A.hw + A.sw), nz + an[1] * (A.hw + A.sw), A.dx, A.dz, nx + bn[0] * (B.hw + B.sw), nz + bn[1] * (B.hw + B.sw), B.dx, B.dz);
        if (!K || !M || Math.hypot(M[0] - nx, M[1] - nz) > 30) { K = M = null; } }
      let ca = 0, cb = 0; if (K) { ca = (M[0] - nx) * A.dx + (M[1] - nz) * A.dz + .2; cb = (M[0] - nx) * B.dx + (M[1] - nz) * B.dz + .2; if (ca < 0 || cb < 0) continue; A.c = Math.max(A.c, ca); B.c = Math.max(B.c, cb); }
      cs.push({ A, B, K, M, ca, cb }); }
    for (const A of arms) { A.c = Math.max(0, Math.min(A.c, A.len * .5 - .3, 24)); const e = E[A.ei]; if (A.end) e._c1 = A.c; else e._c0 = A.c; }
    ROADS._corn.set(nd, cs.filter(({ A, B, ca, cb }) => ca <= A.c + .05 && cb <= B.c + .05).map(({ A, B, K, M }) => ({ a: [A.ei, A.end, A.hw, A.sw, A.c], b: [B.ei, B.end, B.hw, B.sw, B.c], K, M }))); }
}
async function loadRoads() { if (ROADS) return; const [rj, oj, mj, rs] = await Promise.all([loadJSON('m_roads.json'), loadJSON('m_osm.json').catch(() => null), loadJSON('m_mly.json').catch(() => null), loadJSON('m_rs.json').catch(() => null)]); MLY = mj; ROADS = rj; ROADS._rs = rs; if (oj) { ROADS._osm = new Map(oj.e.map(r => [r[0], [r[1], r[2], r[3]]])); ROADS._pts = oj; } const n = ROADS.nodes.length / 2; RG = Array.from({ length: n }, () => []); ROADS.edges.forEach((e, i) => { RG[e[0]].push(i); RG[e[1]].push(i); });
  junctions();
  if (MLY && MLY.z && ROADS._pts) ROADS._pts.cx = ROADS._pts.cx.concat(MLY.z); // faixas de pedestre vistas nas fotos do Mapillary
  const comp = car => { const C = new Int32Array(n).fill(-1); let best = 0, bc = -1, c = 0; for (let s0 = 0; s0 < n; s0++) { if (C[s0] >= 0 || !RG[s0].length) continue; const st = [s0]; C[s0] = c; let k = 0; while (st.length) { const u = st.pop(); k++; for (const ei of RG[u]) { const e = ROADS.edges[ei]; if (car && e[3] <= 5) continue; const v = e[0] === u ? e[1] : e[0]; if (C[v] < 0) { C[v] = c; st.push(v); } } } if (k > best) { best = k; bc = c; } c++; } return [C, bc]; };
  [COMP, MAINC] = comp(false); [COMPC, MAINCC] = comp(true); }
let COMPC = null, MAINCC = -1, COMP = null, MAINC = -1;
function nearestNode(x, z, mode) { const C = mode === 'car' ? COMPC : COMP, MC = mode === 'car' ? MAINCC : MAINC; let b = -1, bd = 1e18; const N = ROADS.nodes; for (let i = 0; i < N.length; i += 2) { const d = (N[i] - x) ** 2 + (N[i + 1] - z) ** 2; if (d < bd && RG[i / 2].length && C[i / 2] === MC) { bd = d; b = i / 2; } } return b; }
function dijkstra(s, t, mode, lv) {
  const n = RG.length, dist = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1); dist[s] = 0; const H = [[0, s]];
  const push = (d, v) => { H.push([d, v]); let i = H.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (H[p][0] <= H[i][0]) break; [H[p], H[i]] = [H[i], H[p]]; i = p; } };
  const pop = () => { const top = H[0], last = H.pop(); if (H.length) { H[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < H.length && H[l][0] < H[m][0]) m = l; if (r < H.length && H[r][0] < H[m][0]) m = r; if (m === i) break; [H[m], H[i]] = [H[i], H[m]]; i = m; } } return top; };
  while (H.length) { const [d, u] = pop(); if (d > dist[u]) continue; if (u === t) break;
    for (const ei of RG[u]) { const e = ROADS.edges[ei]; const sp = e[3]; if (mode === 'car' && sp <= 5) continue; if (lv != null && e[5] <= lv) continue;
      const v = e[0] === u ? e[1] : e[0]; const w = mode === 'car' ? e[2] / (sp / 3.6) : e[2] / 1.35; if (d + w < dist[v]) { dist[v] = d + w; prev[v] = ei; push(d + w, v); } } }
  if (!isFinite(dist[t])) return null; const path = []; let v = t; while (v !== s) { const ei = prev[v]; path.push(ei); const e = ROADS.edges[ei]; v = e[0] === v ? e[1] : e[0]; } path.reverse(); return { path, time: dist[t] };
}
function openRoute(to) {
  rState.to = to; $('mcard').hidden = true; const r = $('mroute'); r.hidden = false;
  r.innerHTML = `<button class="x" aria-label="Fechar rotas" style="position:absolute;right:8px;top:8px;background:none;border:0;font-size:20px;min-width:40px;min-height:40px;color:#5f6368">✕</button><h3>Como chegar</h3>
   <div class="fld"><i style="background:#1a73e8"></i><input type="text" id="mrfrom" placeholder="Partida: pesquise ou toque no mapa" value="${rState.from ? esc(rState.from.title) : ''}" autocomplete="off"></div>
   <div class="mbox" id="mrsug" hidden></div>
   <div class="fld"><i style="background:#ea4335"></i><input type="text" id="mrto" value="${esc(to ? to.title : '')}" placeholder="Destino" autocomplete="off"></div>
   <div class="modes"><button data-m="car" aria-pressed="${rState.mode === 'car'}">🚗 Carro</button><button data-m="walk" aria-pressed="${rState.mode === 'walk'}">🚶 A pé</button></div>
   <label><input type="checkbox" id="mravoid" ${rState.avoid ? 'checked' : ''}> Evitar ruas com água no nível do rio escolhido</label>
   <button id="mrpick" style="border:1px solid #dadce0;background:#fff;border-radius:18px;min-height:38px;padding:0 12px;color:#1a73e8;font-weight:600">Escolher partida tocando no mapa</button>
   <div class="res" id="mrres"></div>`;
  r.querySelector('.x').onclick = () => { r.hidden = true; clearRoute(); pins = pins.filter(p => !p.s); };
  r.querySelectorAll('.modes button').forEach(b => b.onclick = () => { rState.mode = b.dataset.m; r.querySelectorAll('.modes button').forEach(x => x.setAttribute('aria-pressed', x === b)); calcRoute(); });
  $('mravoid').onchange = e => { rState.avoid = e.target.checked; calcRoute(); };
  $('mrpick').onclick = () => { rState.pickMode = true; msg('Toque no mapa para marcar a partida.'); };
  const inp = $('mrfrom'); inp.oninput = () => showSug(doSearch(inp.value), $('mrsug'), it => { $('mrsug').hidden = true; inp.value = it.n; rState.from = { x: it.x, z: it.z, title: it.n }; setStartPin(); calcRoute(); });
  const ito = $('mrto'); ito.oninput = () => showSug(doSearch(ito.value), $('mrsug'), it => { $('mrsug').hidden = true; ito.value = it.n; rState.to = { x: it.x, z: it.z, title: it.n }; pins = pins.filter(p => p.s); pins.push({ x: it.x, y: hAt(it.x, it.z) + 2, z: it.z }); calcRoute(); });
  if (rState.from) calcRoute(); else $('mrres').innerHTML = '<p style="color:#5f6368;margin:6px 0">Escolha a partida para ver o caminho.</p>';
}
function setStartPin() { pins = pins.filter(p => !p.s); if (rState.from) pins.push({ x: rState.from.x, y: hAt(rState.from.x, rState.from.z) + 2, z: rState.from.z, s: true }); }
function clearRoute() { if (routeMesh) { scene.remove(routeMesh); routeMesh.geometry.dispose(); routeMesh = null; } }
async function calcRoute() {
  const out = $('mrres'); if (!rState.from || !rState.to) return; out.textContent = 'Calculando…';
  await loadRoads(); const s = nearestNode(rState.from.x, rState.from.z, rState.mode), t = nearestNode(rState.to.x, rState.to.z, rState.mode);
  const lv = rState.avoid ? level : null; let r = dijkstra(s, t, rState.mode, lv), blocked = false;
  if (!r && lv != null) { r = dijkstra(s, t, rState.mode, null); blocked = true; }
  clearRoute(); if (!r) { out.innerHTML = '<div class="warn">Não encontrei um caminho entre esses pontos.</div>'; return; }
  const pts = []; let v = s, Ltot = 0, wetM = 0; const steps = [];
  for (const ei of r.path) { const e = ROADS.edges[ei], g = e[6], fwd = e[0] === v; const arr = []; for (let i = 0; i < g.length; i += 2) arr.push([g[i], g[i + 1]]); if (!fwd) arr.reverse(); pts.push(...arr); v = fwd ? e[1] : e[0]; Ltot += e[2]; if (e[5] <= level) wetM += e[2];
    const nm = e[4] >= 0 ? ROADS.names[e[4]] : 'via sem nome'; if (steps.length && steps[steps.length - 1][0] === nm) steps[steps.length - 1][1] += e[2]; else steps.push([nm, e[2]]); }
  drawRoute(pts);
  const min = Math.max(1, Math.round(r.time / 60));
  out.innerHTML = `<b class="big">${min} min</b> · ${nf(Ltot / 1000, 1)} km ${rState.mode === 'car' ? 'de carro' : 'a pé'}
   ${blocked ? `<div class="warn">Com o rio em ${nf(level, 1)} m, não há caminho só por ruas secas. Este trajeto passa por cerca de ${nf(wetM / 1000, 1)} km de ruas com água.</div>` : (rState.avoid && level >= 15 ? `<p style="color:#188038;margin:6px 0">Caminho só por ruas secas com o rio em ${nf(level, 1)} m.</p>` : '')}
   <ol>${steps.filter(s => s[1] > 15).slice(0, 14).map(s => `<li>${esc(s[0])} · ${s[1] >= 1000 ? nf(s[1] / 1000, 1) + ' km' : Math.round(s[1] / 10) * 10 + ' m'}</li>`).join('')}</ol>
   <p style="color:#5f6368;font-size:12px;margin:4px 0">Trajeto aproximado: não considera mão única nem trânsito.</p>`;
  const cx = (rState.from.x + rState.to.x) / 2, cz = (rState.from.z + rState.to.z) / 2; flyTo(cx, cz, Math.min(9000, Math.max(600, Math.hypot(rState.from.x - rState.to.x, rState.from.z - rState.to.z) * 1.3)), .55);
}
function drawRoute(pts) {
  const w = 5, pos = [], idx = []; for (let i = 0; i < pts.length; i++) { const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; let dx = b[0] - a[0], dz = b[1] - a[1]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L; const y = hAt(p[0], p[1]) + 1.6;
    pos.push(p[0] - dz * w, y, p[1] + dx * w, p[0] + dz * w, y, p[1] - dx * w); if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  routeMesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x1a73e8, side: THREE.DoubleSide, depthTest: true, polygonOffset: true, polygonOffsetFactor: -4 })); routeMesh.renderOrder = 5; routeMesh.frustumCulled = false; scene.add(routeMesh);
}


/* ---------- setas de caminhada no nível da rua (estilo Street View) ---------- */
function edgeGeom(ei) { const e = ROADS.edges[ei]; if (e._p) return e; const g = e[6], p = []; for (let i = 0; i < g.length; i += 2) p.push([g[i], g[i + 1]]); const c = [0]; for (let i = 1; i < p.length; i++) c.push(c[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); e._p = p; e._c = c; return e; }
function ptAt(ei, d) { const e = edgeGeom(ei), p = e._p, c = e._c; d = cl(d, 0, c[c.length - 1]); let i = 1; while (i < c.length - 1 && c[i] < d) i++; const f = (d - c[i - 1]) / Math.max(1e-6, c[i] - c[i - 1]); return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * f, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * f]; }
function snapRoad(x, z) { let best = null, bd = 1e18; for (let ei = 0; ei < ROADS.edges.length; ei++) { const e = ROADS.edges[ei], g = e[6]; if (Math.abs(g[0] - x) > 600 || Math.abs(g[1] - z) > 600) continue; const E = edgeGeom(ei), p = E._p, c = E._c;
  for (let i = 1; i < p.length; i++) { const ax = p[i - 1][0], az = p[i - 1][1], dx = p[i][0] - ax, dz = p[i][1] - az, L2 = dx * dx + dz * dz || 1; const t = cl(((x - ax) * dx + (z - az) * dz) / L2); const qx = ax + dx * t, qz = az + dz * t, d = (qx - x) ** 2 + (qz - z) ** 2; if (d < bd) { bd = d; best = { e: ei, d: c[i - 1] + Math.sqrt(L2) * t }; } } }
  return best; }
function streetOptions() { // direções possíveis a partir da posição atual
  const s = street; if (!s || s.e == null || !ROADS) return []; const e = ROADS.edges[s.e], L = edgeGeom(s.e)._c.at(-1); const out = [];
  const add = (ei, from, to) => { const p = ptAt(ei, to), q = ptAt(ei, from); const a = Math.atan2(p[0] - q[0], -(p[1] - q[1])); if (out.some(o => Math.abs(Math.atan2(Math.sin(o.a - a), Math.cos(o.a - a))) < .35)) return; out.push({ a, ei, to }); };
  const atNode = s.d < 4 ? e[0] : s.d > L - 4 ? e[1] : -1;
  if (atNode < 0) { add(s.e, s.d, Math.min(L, s.d + 14)); add(s.e, s.d, Math.max(0, s.d - 14)); }
  else for (const ei of RG[atNode]) { const E = ROADS.edges[ei], LL = edgeGeom(ei)._c.at(-1); if (E[0] === atNode) add(ei, 0, Math.min(LL, 14)); else add(ei, LL, Math.max(0, LL - 14)); }
  return out;
}
let chevEls = [];
function hideChevrons() { chevEls.forEach(c => c.remove()); chevEls = []; }
function drawChevrons() {
  if (!street || street.walk) { hideChevrons(); return; } const opts = streetOptions(); const r = $('mapa').getBoundingClientRect();
  while (chevEls.length < opts.length) { const b = document.createElement('button'); b.className = 'chev'; b.setAttribute('aria-label', 'Andar nesta direção'); b.innerHTML = '<svg viewBox="0 0 40 40" width="70" height="70" aria-hidden="true"><path d="M8 26 L20 12 L32 26 L27 30 L20 22 L13 30 Z" fill="#fff" stroke="rgba(0,0,0,.45)" stroke-width="2"/></svg>'; $('mapa').appendChild(b); chevEls.push(b); }
  while (chevEls.length > opts.length) chevEls.pop().remove();
  const g = hAt(street.x, street.z);
  opts.forEach((o, i) => { const b = chevEls[i]; const x = street.x + Math.sin(o.a) * 6, z = street.z - Math.cos(o.a) * 6; const p = project(x, g + .3, z, r.width, r.height);
    if (!p) { b.style.display = 'none'; return; } b.style.display = ''; b.style.left = p[0] + 'px'; b.style.top = p[1] + 'px'; const rel = o.a - street.yaw; b.style.transform = `translate(-50%,-50%) perspective(140px) rotateX(55deg) rotate(${rel}rad)`;
    b.onclick = () => walkTo(o.ei, o.to); });
}
function walkTo(ei, d) { const p = ptAt(ei, d); street.walk = { x: p[0], z: p[1], e: ei, d }; hideChevrons(); }
function walkToPoint(x, z) { const sn = snapRoad(x, z); street.walk = { x, z, e: sn ? sn.e : null, d: sn ? sn.d : 0, free: true }; hideChevrons(); }


/* ---------- fotos reais de rua (Mapillary, CC BY-SA) quando o site está hospedado e há token em config.js ---------- */
const MLY_TOKEN = String((window.TAQ_CONFIG && window.TAQ_CONFIG.mapillaryToken) || '').trim(); // tira espaços colados sem querer
const MLY_ON = location.protocol.startsWith('http') && !/(claude|anthropic|claudeusercontent)/.test(location.hostname) && /^MLY\|/.test(MLY_TOKEN);
let mlyViewer = null, mlyLib = null, mlyCache = new Map();
function m2ll(x, z) { const N = 2 ** 18 * 256, X = x / META.mpp + X0m, Y = z / META.mpp + Y0m; return [X / N * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * Y / N))) * 180 / Math.PI]; }
async function mlyNear(x, z) { // foto mais próxima (prefere 360° e recente)
  const key = Math.round(x / 40) + ',' + Math.round(z / 40); if (mlyCache.has(key)) return mlyCache.get(key);
  let best = null;
  for (const R of [45, 120, 260]) {
    const [w, sN] = m2ll(x - R, z + R), [e, n] = m2ll(x + R, z - R);
    const url = `https://graph.mapillary.com/images?access_token=${encodeURIComponent(MLY_TOKEN)}&fields=id,computed_geometry,geometry,captured_at,is_pano&bbox=${w.toFixed(6)},${sN.toFixed(6)},${e.toFixed(6)},${n.toFixed(6)}&limit=200`;
    let j; try { j = await fetch(url).then(r => r.json()); } catch (err) { break; }
    if (j.error) { mlyCache.set(key, { err: j.error.message }); return { err: j.error.message }; }
    for (const im of (j.data || [])) { const g = (im.computed_geometry || im.geometry); if (!g) continue; const [lx, lz] = ll2m(g.coordinates[0], g.coordinates[1]); const d = Math.hypot(lx - x, lz - z);
      const age = (Date.now() - (im.captured_at || 0)) / 3.15e10; const sc = d + (im.is_pano ? -12 : 0) + Math.min(age, 10) * 4; if (!best || sc < best.sc) best = { id: im.id, d, sc, t: im.captured_at, pano: im.is_pano, x: lx, z: lz }; }
    if (best) break;
  }
  mlyCache.set(key, best); return best;
}
function loadMlyLib() {
  if (mlyLib) return mlyLib;
  mlyLib = new Promise((res, rej) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://cdn.jsdelivr.net/npm/mapillary-js@4.1.2/dist/mapillary.css'; document.head.appendChild(l);
    const sc = document.createElement('script'); sc.src = 'https://cdn.jsdelivr.net/npm/mapillary-js@4.1.2/dist/mapillary.js'; sc.onload = () => res(window.mapillary); sc.onerror = rej; document.head.appendChild(sc); });
  return mlyLib;
}
async function openPhotos(x, z) {
  if (!MLY_ON) return; const v = $('mlyv'); v.hidden = false; $('mlyi').textContent = 'procurando fotos perto daqui…'; const w = $('mlyw'); w.style.display = 'none';
  const near = await mlyNear(x, z);
  if (!near || near.err) { $('mlyi').textContent = near && near.err ? 'O Mapillary recusou o token (confira o config.js).' : 'Ainda não há fotos de rua publicadas perto deste ponto.'; w.style.display = 'block'; w.innerHTML = near && near.err ? 'Erro do Mapillary: ' + esc(near.err) : 'Qualquer pessoa pode fotografar a rua com o app do Mapillary e publicar; as fotos passam a aparecer aqui.'; return; }
  const when = near.t ? new Date(near.t).toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' }) : '';
  $('mlyi').textContent = `${near.pano ? 'Foto 360°' : 'Foto'} a ${Math.round(near.d)} m${when ? ' · ' + when : ''} · arraste para olhar, toque nas setas para andar · Fotos: Mapillary, CC BY-SA`;
  try { const M = await loadMlyLib();
    if (!mlyViewer) { mlyViewer = new M.Viewer({ accessToken: MLY_TOKEN, container: 'mlyc', imageId: near.id, component: { cover: false } });
      mlyViewer.on('image', ev => { const im = ev.image; if (!im || !im.lngLat) return; const [lx, lz] = ll2m(im.lngLat.lng, im.lngLat.lat); pins = pins.filter(p => p.s); pins.push({ x: lx, y: hAt(lx, lz) + 2, z: lz }); sel = { x: lx, z: lz, title: 'Foto da rua' }; const d = im.capturedAt ? new Date(im.capturedAt).toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' }) : ''; $('mlyi').textContent = `${im.cameraType === 'spherical' ? 'Foto 360°' : 'Foto'}${d ? ' · ' + d : ''}${im.creatorUsername ? ' · por ' + im.creatorUsername : ''} · Fotos: Mapillary, CC BY-SA`; dirty = true; }); }
    else { mlyViewer.moveTo(near.id).catch(() => { }); mlyViewer.resize(); }
  } catch (e) { $('mlyi').textContent = 'Não foi possível abrir o visor de fotos agora.'; }
}
function closePhotos() { $('mlyv').hidden = true; }

/* ---------- modo rua ---------- */
let street = null; const keys = new Set();
function enterStreet(x, z) {
  const go = () => { let px = x, pz = z, se = null, sd = 0; if (ROADS) { const sn = snapRoad(x, z); if (sn) { se = sn.e; sd = sn.d; [px, pz] = ptAt(se, sd); } }
    street = { x: px, z: pz, e: se, d: sd, yaw: (() => { if (se == null) return 0; const a = ptAt(se, sd + 3), b = ptAt(se, sd - 3); return Math.atan2(a[0] - b[0], -(a[1] - b[1])); })(), pitch: .02 };
    ctl.enabled = false; $('mstreet').hidden = false; $('mchip').hidden = true; $('mbasin').hidden = true; $('mpad').hidden = !LOW && !('ontouchstart' in window); $('mcard').hidden = true; $('mroute').hidden = true; $('mstn').textContent = 'Nível da rua · toque nas setas ou no chão para andar, arraste para olhar'; cam.near = .3; cam.updateProjectionMatrix(); fly = null; };
  if (!ROADS) loadRoads().then(go).catch(go); else go();
  $('mstph').hidden = !MLY_ON; if (MLY_ON) mlyNear(x, z).then(n => { if (n && !n.err && street) { $('mstph').textContent = n.pano ? 'Foto 360° real' : 'Foto real'; msg('Há fotos reais desta rua: toque em "' + $('mstph').textContent + '".', 4500); } else $('mstph').hidden = true; });
}
function exitStreet() { if (!street) return; street = null; ctl.enabled = true; $('mstreet').hidden = true; $('mpad').hidden = true; $('mchip').hidden = false; hideChevrons(); applyView(); dirty = true; }
function streetStep(dt) {
  const s = street; const sp = keys.has('shift') ? 14 : 6; let f = 0, rgt = 0;
  if (keys.has('arrowup') || keys.has('w') || keys.has('pf')) f += 1; if (keys.has('arrowdown') || keys.has('s') || keys.has('pb')) f -= 1;
  if (keys.has('arrowleft') || keys.has('pl')) s.yaw -= dt * 1.4; if (keys.has('arrowright') || keys.has('pr')) s.yaw += dt * 1.4; if (keys.has('a')) rgt -= 1; if (keys.has('d')) rgt += 1;
  const fx = Math.sin(s.yaw), fz = -Math.cos(s.yaw);
  if (f || rgt) { s.walk = null; s.x += (fx * f - fz * rgt) * sp * dt; s.z += (fz * f + fx * rgt) * sp * dt; s.e = null; s.idle = 0; }
  else if (s.walk) { const w = s.walk, dx = w.x - s.x, dz = w.z - s.z, L = Math.hypot(dx, dz); const want = Math.atan2(dx, -dz); if (L > 2 && !w.free) { let dy = want - s.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); s.yaw += dy * Math.min(1, dt * 5); }
    const stp = Math.min(L, dt * 11); if (L > .05) { s.x += dx / L * stp; s.z += dz / L * stp; } if (L < .3) { s.e = w.e; s.d = w.d; s.walk = null; } }
  else if (s.e == null && ROADS) { s.idle = (s.idle || 0) + dt; if (s.idle > .35) { const sn = snapRoad(s.x, s.z); if (sn) { const p = ptAt(sn.e, sn.d); if (Math.hypot(p[0] - s.x, p[1] - s.z) < 25) { s.e = sn.e; s.d = sn.d; } } s.idle = -1e9; } }
  const g = hAt(s.x, s.z); const wy = level >= thrAt(s.x, s.z) ? g + Math.max(0, level - relAt(s.x, s.z)) : g; let y = Math.max(g, wy) + 1.7; if (skateGrp && inPolyP(SKATE.poly, s.x, s.z)) { let by = 0; for (const B of BOWLS) by = Math.min(by, bowlY(B, s.x, s.z)); y = Math.max(level >= thrAt(s.x, s.z) ? wy + 1.7 : -1e9, skateGrp.userData.PL(s.x, s.z) + by + 1.65); }
  cam.position.set(s.x, y, s.z); const cp = Math.cos(s.pitch); ctl.target.set(s.x + Math.sin(s.yaw) * cp * 10, y + Math.sin(s.pitch) * 10, s.z - Math.cos(s.yaw) * cp * 10); cam.up.set(0, 1, 0); cam.lookAt(ctl.target);
  cam.near = .3; cam.far = 9000; cam.updateProjectionMatrix();
}


/* ---------- chuva: radar (últimas 2 h), previsão por sub-bacia e mapa da bacia ---------- */
let RF = [], rainNow = 0, rOn = true, basinBG = null, basinLab = null, BMETA = null, CITIES = [], bMode = 'r', bAnim = 0, bIdx = 0, radarMeta = null;
// No Claude a página não pode buscar dados de fora: usa o radar que a tarefa automática grava.
// Hospedado num site próprio, busca o radar direto do RainViewer a cada 5 minutos.
const HOSTED = location.protocol.startsWith('http') && !/(claude|anthropic|claudeusercontent|localhost|127\.0\.0\.1)/.test(location.hostname);
function merc(lat, lon, z) { const n = 2 ** z * 256; return [(lon + 180) / 360 * n, (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n]; }
function dbzOf(r, g, b, a) { if (a < 30) return -99; let best = -99, bd = 1e9; for (let i = 0; i < UBPAL.length; i += 2) { const c = UBPAL[i + 1], cr = c >> 16, cg = (c >> 8) & 255, cb = c & 255; const d = (cr - r) ** 2 + (cg - g) ** 2 + (cb - b) ** 2; if (d < bd) { bd = d; best = UBPAL[i]; } } return best; }
const mmh = dbz => dbz < 15 ? 0 : Math.pow(Math.pow(10, dbz / 10) / 200, 1 / 1.6);
const rword = v => v < .2 ? 'sem chuva' : v < 2.5 ? 'chuva fraca' : v < 10 ? 'chuva moderada' : v < 50 ? 'chuva forte' : 'chuva muito forte';
const hhmm = d => String(d.getHours()).padStart(2, '0') + 'h' + String(d.getMinutes()).padStart(2, '0');
async function b64bmp(b64) { const bs = atob(b64), u = new Uint8Array(bs.length); for (let i = 0; i < bs.length; i++) u[i] = bs.charCodeAt(i); return createImageBitmap(new Blob([u], { type: 'image/png' })); }
function rainAtFrame(f) { const [X, Y] = merc(-29.4669, -51.9612, radarMeta.z); const tx = Math.floor(X / 256), ty = Math.floor(Y / 256); const k = radarMeta.x.indexOf(tx); if (k < 0 || ty !== radarMeta.y) return 0;
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(f.bmps[k], 0, 0); const px0 = Math.floor(X - tx * 256), py0 = Math.floor(Y - ty * 256); const d = x.getImageData(Math.max(0, px0 - 2), Math.max(0, py0 - 2), 5, 5).data; let mx = -99; for (let i = 0; i < d.length; i += 4) mx = Math.max(mx, dbzOf(d[i], d[i + 1], d[i + 2], d[i + 3])); return mmh(mx); }
async function initRain() {
  const rad = LIVE?.rad; RF = [];
  if (rad && rad.frames?.length) { radarMeta = rad; for (const [t, ims] of rad.frames) RF.push({ t: new Date(t * 1000), bmps: await Promise.all(ims.map(b64bmp)) }); }
  if (RF.length) rainNow = rainAtFrame(RF[RF.length - 1]);
  showChip(); dirty = true;
  if (HOSTED) { liveRadar(); setInterval(liveRadar, 5 * 60 * 1000); }
}
async function liveRadar() { // só roda quando o site está hospedado fora do Claude
  try {
    const j = await fetch('https://api.rainviewer.com/public/weather-maps.json').then(r => r.json()); const fr = [];
    for (const f of j.radar.past.slice(-13)) { const bmps = []; for (const x of [22, 23]) { const im = await new Promise((res, rej) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = rej; i.src = `${j.host}${f.path}/256/6/${x}/37/2/1_0.png`; }); bmps.push(await createImageBitmap(im)); } fr.push({ t: new Date(f.time * 1000), bmps }); }
    radarMeta = { z: 6, x: [22, 23], y: 37 }; RF = fr; rainNow = rainAtFrame(RF[RF.length - 1]); showChip(true); if (!$('mbasin').hidden) drawBasin(); dirty = true;
  } catch (e) { /* sem conexão com o radar: fica com o último */ }
}
function showChip(live) {
  const c = $('mchip'); if (!RF.length) { c.hidden = false; c.innerHTML = '<i>🌧</i> Bacia · onde chove'; return; }
  const t = RF[RF.length - 1].t, oldR = (Date.now() - t) / 36e5 > 3.5, p2 = n => String(n).padStart(2, '0'); c.hidden = false;
  if (oldR) { rainNow = 0; c.innerHTML = `<i>⛅</i> Radar antigo <span style="color:#5f6368;font-weight:500">· de ${p2(t.getDate())}/${p2(t.getMonth() + 1)} às ${hhmm(t)}</span>`; return; } // não mostra como "agora" uma chuva de horas atrás
  c.innerHTML = `<i>${rainNow >= .2 ? '🌧' : '⛅'}</i> Lajeado: ${rword(rainNow)}${rainNow >= .2 ? ` · ${nf(rainNow, rainNow < 10 ? 1 : 0)} mm/h` : ''} <span style="color:#5f6368;font-weight:500">· radar ${hhmm(t)}${live ? ' · ao vivo' : ''}</span>`;
}
async function openBasin() {
  const p = $('mbasin'); p.hidden = false; $('mlayers').hidden = true;
  if (!basinBG) { try { const [bg, lab, bm, cs] = await Promise.all([loadImg('basin_tex_s.webp'), loadImg('basin_lab.webp'), loadJSON('basin_meta.json'), CITIES.length ? CITIES : loadJSON('cities.json')]); basinBG = bg; BMETA = bm; CITIES = cs; const d = px(lab); basinLab = { d, W: lab.width, H: lab.height }; buildBasinOverlay(); } catch (e) { $('mbst').textContent = 'Mapa da bacia indisponível.'; return; } }
  drawBasin(); bAnim = 0; bIdx = Math.max(0, RF.length - 1);
}
let basinEdge = null, unitCent = [];
function buildBasinOverlay() { // contornos das sub-bacias, feitos uma vez só
  const { d, W, H } = basinLab; const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); const img = x.createImageData(W, H); const u = (i, j) => Math.round(d[(j * W + i) * 4] / 30) - 1;
  const S = Array.from({ length: 8 }, () => [0, 0, 0]);
  for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) { const a = u(i, j); if (a >= 0) { S[a][0] += i; S[a][1] += j; S[a][2]++; } if (a !== u(i + 1, j) || a !== u(i, j + 1)) { const q = (j * W + i) * 4; img.data[q] = img.data[q + 1] = img.data[q + 2] = 255; img.data[q + 3] = a < 0 || u(i + 1, j) < 0 || u(i, j + 1) < 0 ? 230 : 120; } }
  x.putImageData(img, 0, 0); basinEdge = c; unitCent = S.map(s => s[2] ? [s[0] / s[2] / W, s[1] / s[2] / H] : null);
}
function fcolor(mm) { const s = [[5, '#9fd3f0'], [15, '#4aa8e8'], [30, '#1a6fd6'], [60, '#f5c542'], [100, '#f08a24'], [150, '#d9322b']]; let c = null; for (const [t, cc] of s) if (mm >= t) c = cc; return c; }
function drawBasin() {
  if (!basinBG) return; const c = $('mbc'), x = c.getContext('2d'), W = c.width, H = c.height; x.clearRect(0, 0, W, H);
  x.drawImage(basinBG, 0, 0, W, H); x.fillStyle = 'rgba(8,16,20,.28)'; x.fillRect(0, 0, W, H);
  const Z = 8, [ax, ay] = merc(BMETA.nw[0], BMETA.nw[1], Z), [bx, by] = merc(BMETA.se[0], BMETA.se[1], Z), sx = W / (bx - ax), sy = H / (by - ay);
  const sel = simUnits();
  if (bMode === 'r') {
    const f = RF[bIdx];
    if (f) { const s = 2 ** (Z - radarMeta.z); x.globalAlpha = .9; for (let k = 0; k < radarMeta.x.length; k++) x.drawImage(f.bmps[k], (radarMeta.x[k] * 256 * s - ax) * sx, (radarMeta.y * 256 * s - ay) * sy, 256 * s * sx, 256 * s * sy); x.globalAlpha = 1; }
    $('mbl').innerHTML = `<span><i style="background:#88ddee"></i>fraca</span><span><i style="background:#0077aa"></i>moderada</span><span><i style="background:#f5c542"></i>forte</span><span><i style="background:#d9322b"></i>muito forte</span><span style="color:#5f6368">${f ? 'Radar ' + hhmm(f.t) + (RF.length > 1 ? ' · animação das últimas 2 h' : '') : 'Sem radar nesta atualização'}</span>`;
  } else {
    const hrs = +bMode, R = LIVE?.rain?.h || [];
    const tot = R.map(a => a.slice(0, hrs).reduce((p, v) => p + v, 0));
    const { d, W: LW, H: LH } = basinLab; const img = x.getImageData(0, 0, W, H);
    for (let j = 0; j < H; j += 1) for (let i = 0; i < W; i += 1) { const u = Math.round(d[(Math.floor(j * LH / H) * LW + Math.floor(i * LW / W)) * 4] / 30) - 1; if (u < 0) continue; const col = fcolor(tot[u] || 0); if (!col) continue; const q = (j * W + i) * 4; const r = parseInt(col.slice(1, 3), 16), g = parseInt(col.slice(3, 5), 16), b = parseInt(col.slice(5, 7), 16); img.data[q] = img.data[q] * .45 + r * .55; img.data[q + 1] = img.data[q + 1] * .45 + g * .55; img.data[q + 2] = img.data[q + 2] * .45 + b * .55; }
    x.putImageData(img, 0, 0);
    x.font = '700 22px "Barlow Condensed", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    unitCent.forEach((p, u) => { if (!p) return; const t = Math.round(tot[u] || 0) + ' mm'; x.lineWidth = 4; x.strokeStyle = 'rgba(0,0,0,.75)'; x.strokeText(t, p[0] * W, p[1] * H); x.fillStyle = '#fff'; x.fillText(t, p[0] * W, p[1] * H); });
    x.textAlign = 'left';
    $('mbl').innerHTML = `<span style="color:#5f6368">Chuva prevista (MET Norway) somada em cada sub-bacia:</span><span><i style="background:#9fd3f0"></i>5</span><span><i style="background:#4aa8e8"></i>15</span><span><i style="background:#1a6fd6"></i>30</span><span><i style="background:#f5c542"></i>60</span><span><i style="background:#f08a24"></i>100</span><span><i style="background:#d9322b"></i>150 mm</span>`;
  }
  if (basinEdge) x.drawImage(basinEdge, 0, 0, W, H);
  if (sel && levelMode === 'sim') { const { d, W: LW, H: LH } = basinLab; x.fillStyle = 'rgba(26,115,232,.28)'; for (let j = 0; j < H; j += 3) for (let i = 0; i < W; i += 3) { const u = Math.round(d[(Math.floor(j * LH / H) * LW + Math.floor(i * LW / W)) * 4] / 30) - 1; if (u >= 0 && sel.includes(u)) x.fillRect(i, j, 3, 3); } }
  x.font = '600 17px Barlow, sans-serif'; x.textBaseline = 'middle';
  for (const ct of CITIES) { const L = ct.n === 'Lajeado', on = SIM.sel.has(CITIES.indexOf(ct)); if (!L && !on && !['Caxias do Sul', 'Bento Gonçalves', 'Vacaria', 'Passo Fundo', 'Encantado', 'Muçum', 'Guaporé', 'Soledade', 'São Francisco de Paula', 'Bom Jesus', 'Nova Prata', 'Serafina Corrêa', 'Arvorezinha', 'Estrela'].includes(ct.n)) continue;
    const cx = ct.x * W, cy = ct.y * H; x.fillStyle = L ? '#ffd54f' : on ? '#8ab4f8' : '#fff'; x.beginPath(); x.arc(cx, cy, L ? 7 : 4.5, 0, 7); x.fill(); x.lineWidth = 3; x.strokeStyle = 'rgba(0,0,0,.75)'; x.strokeText(ct.n, cx + 9, cy); x.fillText(ct.n, cx + 9, cy); }
  // postos da ANA
  const ob = LIVE?.obs || []; $('mbst').innerHTML = ob.length ? `<table><tr><td><b>Postos da ANA</b></td><td class="n"><b>Chuva 24 h</b></td><td class="n"><b>Rio agora</b></td></tr>${ob.map(o => `<tr><td>${esc(o.name)} <span style="color:#5f6368">· ${esc(o.river)}</span></td><td class="n">${nf(o.r24, 0)} mm</td><td class="n">${nf(o.last, 2)} m ${o.trend > 0.5 ? '↑' : o.trend < -0.5 ? '↓' : '→'}</td></tr>`).join('')}</table>` : '';
}
function rainAt3D() { if (levelMode === 'sim' && SIM.series) { const t = SIM.t | 0, us = simUnits(); return us && (us.includes(7) || us.includes(6)) ? M_().hyeto(SIM.mm, SIM.dur, 0, t) : 0; } return rainNow; }

/* ---------- simulador no mapa: chove em tal cidade, quanto tempo a cheia leva para chegar ---------- */
const SIM = { sel: new Set(), mm: 120, dur: 24, h0: 13, series: null, t: 0, play: false, P: null };
const M_ = () => window.TaquariModel;
const UNAME = ['Campos de Cima da Serra', 'Rio Turvo', 'Serra (Médio Antas)', 'Rio Carreiro', 'Rio Guaporé', 'Muçum–Encantado', 'Rio Forqueta', 'Encantado–Lajeado'];
function simUnits() { if (!SIM.sel.size) return null; if (SIM.sel.has('all')) return [0, 1, 2, 3, 4, 5, 6, 7]; return [...new Set([...SIM.sel].map(i => CITIES[i].u - 1))]; }
const fmtH = h => h < 48 ? Math.round(h) + ' h' : Math.floor(h / 24) + ' dias e ' + Math.round(h % 24) + ' h';
async function initSim() {
  if (!CITIES.length) CITIES = await loadJSON('cities.json'); if (!SIM.P) SIM.P = await loadJSON('params.json');
  const box = $('mscity'); if (!box.childElementCount) {
    box.innerHTML = '<button data-v="all" aria-pressed="false">Toda a bacia</button>' + CITIES.map((c, i) => [c.n, i]).sort((a, b) => a[0].localeCompare(b[0], 'pt-BR')).map(([n, i]) => `<button data-v="${i}" aria-pressed="false">${esc(n)}</button>`).join('');
    box.onclick = e => { const b = e.target.closest('button'); if (!b) return; const v = b.dataset.v === 'all' ? 'all' : +b.dataset.v; if (v === 'all') { SIM.sel = SIM.sel.has('all') ? new Set() : new Set(['all']); } else { SIM.sel.delete('all'); SIM.sel.has(v) ? SIM.sel.delete(v) : SIM.sel.add(v); } markSim(); runSim(true); };
    const cx = CITIES.findIndex(c => c.n === 'Caxias do Sul'); if (!SIM.sel.size && cx >= 0) SIM.sel.add(cx);
  }
  SIM.h0 = Math.round(nowLevel() * 10) / 10; $('msh0').value = SIM.h0; markSim(); runSim(true);
}
function markSim() { $('mscity').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === 'all' ? SIM.sel.has('all') : SIM.sel.has(+b.dataset.v))); $('msmmv').textContent = SIM.mm + ' mm'; $('msh0v').textContent = nf(SIM.h0, 1) + ' m'; $('msdur').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === SIM.dur)); }
function runSim(play) {
  const M = M_(); const us = simUnits(); if (!M || !SIM.P) return;
  if (!us) { SIM.series = null; $('msres').innerHTML = 'Escolha onde chove para ver quanto tempo a água leva para chegar a Lajeado.'; drawSimChart(); return; }
  const P = PREVLV(); const theta = cl(Math.max(P ? P.th0 : .5, .5 + (SIM.h0 - 14) * .05), .2, .95);
  const sim = M.makeSim(theta, SIM.P), T = 240, out = [];
  for (let t = 0; t < T; t++) out.push(sim.step([0, 1, 2, 3, 4, 5, 6, 7].map(u => us.includes(u) ? M.hyeto(SIM.mm, SIM.dur, 0, t) : 0)));
  const qOf = h => h >= 13.6 ? M.qFromLevel(h) : cl(h - 12.6) * M.qFromLevel(13.6); const dQ = qOf(SIM.h0) - out[0].Q;
  SIM.series = out.map((r, t) => M.levelFromQ(Math.max(1, r.Q + dQ * Math.exp(-t / 72))));
  const hs = SIM.series, h0 = hs[0]; let pk = 0, tp = 0; hs.forEach((v, t) => { if (v > pk) { pk = v; tp = t; } });
  const rise = hs.findIndex(v => v > h0 + .2); const [st, col] = stTxt(pk);
  const when = c => { if (h0 >= c) return 'já está'; const k = hs.findIndex(v => v >= c); return k < 0 ? 'não chega' : fmtH(k); };
  const where = SIM.sel.has('all') ? 'toda a bacia' : [...SIM.sel].map(i => CITIES[i].n).join(', ');
  $('msres').style.background = pk >= 19 ? '#fce8e6' : pk >= 17 ? '#feefe3' : pk >= 15 ? '#fef7e0' : '#e6f4ea';
  $('msres').innerHTML = `<b class="big" style="color:${col}">${pk > h0 + .2 ? `Rio sobe até ${nf(pk, 1)} m em ${fmtH(tp)}` : 'O rio quase não sobe'} · ${st}</b>
    ${SIM.mm} mm em ${SIM.dur} h em ${esc(where)}. ${rise < 0 ? '' : `A água começa a subir em Lajeado <b>${fmtH(rise)}</b> depois do início da chuva.`}
    <div class="k"><span>Atenção 15 m<b>${when(15)}</b></span><span>Alerta 17 m<b>${when(17)}</b></span><span>Inundação 19 m<b style="color:${pk >= 19 ? '#c5221f' : 'inherit'}">${when(19)}</b></span></div>`;
  $('mst').max = Math.min(239, Math.max(48, Math.ceil(tp * 1.6))); SIM.t = 0; $('mst').value = 0;
  if (play) { SIM.play = !reduce; $('msplay').textContent = SIM.play ? '❚❚' : '▶'; }
  applySimT(); drawSimChart(); if (!$('mbasin').hidden) drawBasin();
}
function applySimT() { if (!SIM.series) return; const t = Math.min(SIM.series.length - 1, SIM.t | 0); level = SIM.series[t]; $('mstl').textContent = fmtH(t) + ' depois'; showLevel(); $('mlv').textContent = nf(level, 2) + ' m'; drawSimChart(); }
function drawSimChart() {
  const c = $('msc'), x = c.getContext('2d'), W = c.width, H = c.height; x.clearRect(0, 0, W, H); const hs = SIM.series; if (!hs) return;
  const n = +$('mst').max + 1, lo = Math.min(12.5, ...hs.slice(0, n)), hi = Math.max(20, ...hs.slice(0, n)) + .5; const X = t => t / (n - 1) * W, Y = h => H - (h - lo) / (hi - lo) * (H - 8) - 4;
  for (const [lv, cc] of [[15, '#f2c94c'], [17, '#f2994a'], [19, '#eb5757']]) { x.strokeStyle = cc; x.setLineDash([6, 5]); x.lineWidth = 2; x.beginPath(); x.moveTo(0, Y(lv)); x.lineTo(W, Y(lv)); x.stroke(); }
  x.setLineDash([]); x.strokeStyle = '#1a73e8'; x.lineWidth = 4; x.beginPath(); for (let t = 0; t < n; t++) { const y = Y(hs[t]); t ? x.lineTo(X(t), y) : x.moveTo(0, y); } x.stroke();
  const tt = SIM.t | 0; x.fillStyle = '#1a73e8'; x.beginPath(); x.arc(X(tt), Y(hs[tt]), 7, 0, 7); x.fill();
}
let rainGeo = null, rainLines = null, rainPts = [], lastWet = -1;
function ensureRain3D() { if (rainLines) return; const N = LOW ? 2500 : 6000; rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3)); rainLines = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0xdde8f0, transparent: true, opacity: .55, fog: true })); rainLines.frustumCulled = false; scene.add(rainLines); for (let i = 0; i < N; i++) rainPts.push({ x: Math.random() - .5, z: Math.random() - .5, y: Math.random(), s: .8 + Math.random() * .4 }); }
function rainStep(dt) {
  const mm = rOn ? rainAt3D() : 0; const wet = cl(mm / 12, 0, .8); if (wet !== lastWet) { lastWet = wet; for (const t of tiles.values()) t.u.wet.value = wet; wallMat.uniforms.wet.value = wet; TWET.value = wet; dirty = true; } TWIND.value = cl(mm / 14, 0, 1);
  if (mm < .2) { if (rainLines && rainLines.visible) { rainLines.visible = false; dirty = true; } return false; } ensureRain3D(); rainLines.visible = true;
  const dist = cam.position.distanceTo(ctl.target), box = cl(dist * 1.2, 60, 1500), hgt = box * .8, n = Math.round(cl(mm / 20, .15, 1) * rainPts.length), pos = rainGeo.attributes.position.array, c = street ? cam.position : ctl.target; const L = Math.max(1.2, box / 60);
  for (let i = 0; i < n; i++) { const p = rainPts[i]; p.y -= dt * 9 / hgt * 3 * p.s; if (p.y < 0) { p.y += 1; p.x = Math.random() - .5; p.z = Math.random() - .5; } const X = c.x + p.x * box, Z = c.z + p.z * box, Y = c.y - box * .1 + p.y * hgt; pos.set([X, Y, Z, X + L * .08, Y + L, Z], i * 6); }
  rainGeo.setDrawRange(0, n * 2); rainGeo.attributes.position.needsUpdate = true; return true;
}

/* ---------- controles ---------- */
function msg(t, ms = 3500) { const m = $('mmsg'); m.textContent = t; m.hidden = false; clearTimeout(msg.t); msg.t = setTimeout(() => m.hidden = true, ms); }
const ray = new THREE.Raycaster(), mv2 = new THREE.Vector2();
function pickAt(ev) {
  const r = $('mgl').getBoundingClientRect(); mv2.set((ev.clientX - r.left) / r.width * 2 - 1, -(ev.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(mv2, cam);
  const objs = []; for (const t of tiles.values()) if (t.mesh.geometry.boundingSphere && ray.ray.intersectsSphere(t.mesh.geometry.boundingSphere)) objs.push(t.mesh);
  if (bOn) for (const b of blocks.values()) if (b.group) b.group.children.forEach(c => { if (c.userData.kind === 'b') objs.push(c); });
  const h = ray.intersectObjects(objs, false)[0]; if (!h) return null; return h;
}
function wire() {
  const cv = $('mgl'); let down = null;
  cv.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY, performance.now()]; if (street) { street.drag = [e.clientX, e.clientY, street.yaw, street.pitch]; cv.setPointerCapture(e.pointerId); } });
  cv.addEventListener('pointermove', e => { if (street && street.drag) { const [x0, y0, yw, pt] = street.drag; street.yaw = yw - (e.clientX - x0) * .005; street.pitch = cl(pt + (e.clientY - y0) * .004, -1.2, 1.2); } });
  cv.addEventListener('pointerup', e => { if (street) street.drag = null; if (!down) return; const moved = Math.hypot(e.clientX - down[0], e.clientY - down[1]); const dt = performance.now() - down[2]; down = null; if (moved > 6 || dt > 600) return;
    if (street) { const h = pickAt(e); if (h && h.object.userData.kind !== 'b' && Math.hypot(h.point.x - street.x, h.point.z - street.z) < 90) walkToPoint(h.point.x, h.point.z); return; }
    const h = pickAt(e); if (!h) return; const p = h.point;
    if (rState.pickMode) { rState.pickMode = false; rState.from = { x: p.x, z: p.z, title: nearestAddr(p.x, p.z) || 'Ponto marcado no mapa' }; setStartPin(); openRoute(rState.to); return; }
    if (h.object.userData.kind === 'b') { let best = null, bd = 1e9; for (const b of BLDS) { const d = (b.x - p.x) ** 2 + (b.z - p.z) ** 2; if (d < bd) { bd = d; best = b; } } selectPoint(p.x, p.z, { bld: best, noFly: true, title: 'Prédio' }); }
    else selectPoint(p.x, p.z, { noFly: true }); });
  addEventListener('keydown', e => { if (!active) return; if (e.target.tagName === 'INPUT') return; const k = e.key.toLowerCase(); if (street) { keys.add(k); if (k === 'escape') exitStreet(); if (k.startsWith('arrow')) e.preventDefault(); } });
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
  $('mpad').querySelectorAll('button').forEach(b => { const k = 'p' + b.dataset.k; b.addEventListener('pointerdown', () => keys.add(k)); ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => b.addEventListener(ev, () => keys.delete(k))); });
  $('mstx').onclick = exitStreet; $('mstph').onclick = () => { if (street) openPhotos(street.x, street.z); }; $('mlyx').onclick = closePhotos; $('mly3d').onclick = () => { closePhotos(); if (!street && sel) enterStreet(sel.x, sel.z); };
  const q = $('mq');
  q.addEventListener('input', () => { $('mqx').hidden = !q.value; showSug(doSearch(q.value), $('msug'), pickResult); });
  q.addEventListener('keydown', e => { const box = $('msug'); const bs = box.querySelectorAll('button'); if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!bs.length) return; sugOn = (sugOn + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length; bs.forEach((b, i) => b.classList.toggle('on', i === sugOn)); } else if (e.key === 'Enter') { const it = sugItems[Math.max(0, sugOn)]; if (it) pickResult(it); } else if (e.key === 'Escape') box.hidden = true; });
  $('mqx').onclick = () => { q.value = ''; $('mqx').hidden = true; $('msug').hidden = true; closeCard(); q.focus(); };
  $('mrbtn').onclick = () => openRoute(sel || rState.to);
  $('mzin').onclick = () => dolly(.55); $('mzout').onclick = () => dolly(1.8);
  $('mcomp').onclick = () => animTo({ head: 0, tilt: V.tilt }, .6);
  $('mtilt').onclick = () => { const top = V.tilt < .1; animTo({ tilt: top ? .8 : 0 }, .7); $('mtilt').textContent = top ? '2D' : '3D'; };
  $('mhome').onclick = () => flyTo(-200, 150, 1700, .85);
  $('mlay').onclick = () => $('mlayers').hidden = !$('mlayers').hidden;
  $('mbase').onclick = () => setBase(BASE === 'sat' ? 'map' : 'sat'); $('ly-sat').onchange = () => setBase('sat'); $('ly-map').onchange = () => setBase('map');
  $('ly-b').onchange = e => { bOn = e.target.checked; applyLayerVis(); dirty = true; }; $('ly-t').onchange = e => { tOn = e.target.checked; applyLayerVis(); dirty = true; }; $('ly-c').onchange = e => { carsOn = e.target.checked; dirty = true; };
  $('ly-w').onchange = e => { waterOn = e.target.checked; updateLOD(); dirty = true; };
  $('ly-n').onchange = e => { nOn = e.target.checked; dirty = true; }; $('ly-p').onchange = e => { pOn = e.target.checked; dirty = true; };
  $('ly-r').onchange = e => { rOn = e.target.checked; dirty = true; };
  $('mlseg').onclick = e => { const b = e.target.closest('button'); if (b) setLevelMode(b.dataset.v); };
  $('msmm').oninput = () => { SIM.mm = +$('msmm').value; markSim(); runSim(false); };
  $('msh0').oninput = () => { SIM.h0 = +$('msh0').value; markSim(); runSim(false); };
  $('msdur').onclick = e => { const b = e.target.closest('button'); if (!b) return; SIM.dur = +b.dataset.v; markSim(); runSim(true); };
  $('mst').oninput = () => { SIM.t = +$('mst').value; SIM.play = false; $('msplay').textContent = '▶'; applySimT(); };
  $('msplay').onclick = () => { if (!SIM.series) return; if (!SIM.play && SIM.t >= +$('mst').max) SIM.t = 0; SIM.play = !SIM.play; $('msplay').textContent = SIM.play ? '❚❚' : '▶'; };
  $('mchip').onclick = openBasin; $('mbtnb').onclick = () => $('mbasin').hidden ? openBasin() : ($('mbasin').hidden = true);
  $('mbx').onclick = () => $('mbasin').hidden = true;
  $('mbseg').onclick = e => { const b = e.target.closest('button'); if (!b) return; bMode = b.dataset.v; $('mbseg').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); drawBasin(); };
  document.addEventListener('pointerdown', e => { if (!$('mbasin').hidden && !e.target.closest('#mbasin,#mchip,#mbtnb') && e.target.id !== 'mgl') {} if (!$('mlayers').hidden && !e.target.closest('#mlayers,#mlay')) $('mlayers').hidden = true; if (!e.target.closest('#msearch,#msug')) $('msug').hidden = true; });
}
function dolly(f) { zoomAt(null, null, f); }

/* ---------- laço ---------- */
let last = 0, clock = 0, lodT = 0, blkT = 0, labT2 = 0, waterT = 0, labDirty = true; const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
// resolução adaptativa: baixa um pouco a nitidez quando o aparelho não acompanha e volta quando sobra fôlego
let frameAvg = 16, prMax = 0, prNow = 0, adaptT = 0;
function adapt(ms, dt) { frameAvg = frameAvg * .9 + (dt * 1000) * .1; adaptT += dt; if (adaptT < 1.2) return; adaptT = 0; if (!prMax) { prMax = R.getPixelRatio(); prNow = prMax; }
  if (frameAvg > 34 && prNow > (LOW ? .9 : 1.05)) { prNow = Math.max(LOW ? .85 : 1, prNow - .25); R.setPixelRatio(prNow); resize(); } else if (frameAvg < 18 && prNow < prMax) { prNow = Math.min(prMax, prNow + .25); R.setPixelRatio(prNow); resize(); } }
function loop(now) {
  if (!active) return;
  const dt = Math.min(.05, (now - last) / 1000); last = now; clock += dt;
  if (street) { streetStep(dt); dirty = true; } else stepNav(dt);
  wallMat.uniforms.cam.value.copy(cam.position); waterMat.uniforms.cam.value.copy(cam.position); TCAM.value.copy(cam.position); TTIME.value = clock;
  lodT += dt; if ((dirty && lodT > .12) || lodT > .5 || pendingRefresh) { lodT = 0; pendingRefresh = false; updateLOD(); }
  blkT += dt; if (blkT > (interacting ? 2 : .8)) { blkT = 0; ensureBlocksNear(false); }
  if (!$('mbasin').hidden && bMode === 'r' && RF.length > 1) { bAnim += dt; if (bAnim > (bIdx === RF.length - 1 ? 1.8 : .4)) { bAnim = 0; bIdx = (bIdx + 1) % RF.length; drawBasin(); } }
  if (SIM.play && SIM.series) { SIM.t += dt * 8; const mx = +$('mst').max; if (SIM.t >= mx) { SIM.t = mx; SIM.play = false; $('msplay').textContent = '▶'; } $('mst').value = SIM.t | 0; if ((SIM.t | 0) !== SIM.lastT) { SIM.lastT = SIM.t | 0; applySimT(); } }
  const raining = rainStep(dt); signsStep(); const carsMoved = carsStep(dt); if (carsMoved) dirty = true; if (sky) sky.position.copy(cam.position);
  if ((dirty || carsMoved) && updateShadow(dt, carsMoved)) dirty = true;
  // desenha só quando algo mudou; a água anima a ~15 quadros/s quando aparece na tela
  let waterVis = false; for (const t of tiles.values()) if (t.water && t.water.visible && t.d < 3000) { waterVis = true; break; }
  waterT += dt; const waterTick = waterVis && !reduce && waterT > 1 / 15;
  if (dirty || raining || waterTick) {
    if (waterTick) waterT = 0; waterMat.uniforms.time.value = clock;
    const t0 = performance.now(); R.render(scene, cam); adapt(performance.now() - t0, dt); dirty = false; labDirty = true;
  }
  labT2 += dt; if (labDirty && labT2 > (interacting ? .2 : .08)) { labT2 = 0; labDirty = false; updateLabels(); }
  requestAnimationFrame(loop);
}
window.__MAPA_DBG = () => ({ SU, exitStreet, TREES, treesDyn, TWIND, TTIME, TX, hAt, progs: () => R.info.programs.map(p => [p.name, p.cacheKey.slice(0, 60), p.diagnostics ? p.diagnostics.runnable : "ok", p.diagnostics ? (p.diagnostics.fragmentShader.log || "").slice(0, 300) : ""]), carsInfo: () => CARS.kinds.map(K => [K.k.liv || 0, K.body.count, K.bodyN.count]), bench: (n = 10) => { const g = R.getContext(), px = new Uint8Array(4); R.render(scene, cam); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); const t = performance.now(); for (let i = 0; i < n; i++) { R.render(scene, cam); } g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); const info = R.info.render; return { ms: (performance.now() - t) / n, calls: info.calls, tris: info.triangles }; }, get CARS() { return CARS; }, mlyNear, openPhotos, get MLY_ON() { return MLY_ON; }, stp: (x, z, yaw, pitch) => { if (street) { Object.assign(street, { x, z, yaw, pitch, e: null, walk: null, idle: -1e9 }); dirty = true; } }, get skateGrp() { return skateGrp; }, PLz: () => skatePlane(), get SHD() { return SHD; }, get SIGNS() { return SIGNS; }, buildSigns, BLDS, V, sync: () => { sync(); dirty = true; }, scene, wallMat, rState, loadRoads, nearestNode, dijkstra, get ROADS() { return ROADS; }, get RG() { return RG; }, cam, ctl, flyTo, selectPlace, doSearch, pickResult, enterStreet, setLevelMode, setLevel: v => { level = v; showLevel(); refreshTiles(); dirty = true; }, get level() { return level; } });
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
