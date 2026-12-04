#pragma once
// Painel "pit wall" servido pelo próprio ESP32 (funciona sem internet).
// Fonte editável: este HTML; depois de mudar, cole de volta entre R"HTML( e )HTML".
const char PAINEL_HTML[] PROGMEM = R"HTML(<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Curumim Racing · Pit Wall</title>
<link rel="stylesheet" media="print" onload="this.media='all'" href="https://fonts.googleapis.com/css2?family=Titillium+Web:ital,wght@0,400;0,600;0,700;1,900&display=swap">
<style>
/* VOICE: muro dos boxes de F1 — denso, preciso, cada elemento informa
   IDEA: as telas de cronometragem e telemetria de uma equipe, organizadas em abas
   PICTURE: mapa da pista desenhado pela odometria; mapa de ligações com o fio suspeito aceso
   COLOUR/TYPE: carbono, vermelho de largada, roxo/verde/amarelo de cronometragem; Titillium Web
   LAYOUT: cabeçalho fixo + abas; grade de 12 colunas; um só conjunto de componentes */
:root{color-scheme:dark;
 --bg:#07080a;--p:#101217;--p2:#151820;--p3:#0b0d11;--ln:#232733;--ln2:#1b1e27;
 --tx:#eef0f4;--mut:#80879a;--dim:#5b6274;
 --red:#ff1f1f;--pur:#b84dff;--grn:#00d26a;--yel:#ffd60a;--cy:#22d3ff;--org:#ff8a00;
 --f:'Titillium Web',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;
 --mono:ui-monospace,Menlo,Consolas,monospace;
 --g:12px;--r:8px;--rs:5px;--h:44px}
*{box-sizing:border-box;min-width:0}
html,body{margin:0;background:var(--bg);color:var(--tx);font:15px/1.45 var(--f)}
body{overflow-x:clip;background:radial-gradient(1200px 500px at 75% -220px,#1c0a0d 0,transparent 60%),var(--bg)}
.num{font-variant-numeric:tabular-nums}
button,select,input{font:inherit;color:inherit}
:focus-visible{outline:2px solid var(--cy);outline-offset:2px}

/* ---------- cabeçalho e abas ---------- */
.top{position:sticky;top:0;z-index:10;background:#0a0b0e;border-bottom:1px solid var(--ln)}
.bar{display:flex;align-items:stretch;flex-wrap:wrap}
.brand{display:flex;flex-direction:column;justify-content:center;padding:8px 36px 8px 16px;background:var(--red);clip-path:polygon(0 0,100% 0,calc(100% - 22px) 100%,0 100%)}
.brand b{font:italic 900 20px/1 var(--f)}
.brand span{font-size:11px;font-weight:600;opacity:.85}
.hd{display:flex;align-items:center;gap:20px;padding:6px 16px;flex:1;flex-wrap:wrap}
.hk small{display:block;font-size:11px;color:var(--mut);font-weight:600;line-height:1.1}
.hk b{font-size:16px;font-weight:700;line-height:1.2}
.chip{display:inline-flex;align-items:center;gap:6px;padding:2px 10px;border-radius:3px;font-weight:700;font-size:14px;background:#222631}
.led{display:inline-block;width:9px;height:9px;border-radius:50%;background:var(--red);box-shadow:0 0 8px var(--red);margin-right:4px}
.led.on{background:var(--grn);box-shadow:0 0 8px var(--grn)}
.act{display:flex;gap:8px;padding:6px 12px;align-items:center}
.tabs{display:flex;gap:2px;padding:0 10px;overflow-x:auto;border-top:1px solid var(--ln2)}
.tabs a{flex:none;position:relative;display:flex;align-items:center;gap:8px;padding:10px 14px;min-height:44px;color:var(--mut);text-decoration:none;font-weight:700;font-size:14px;white-space:nowrap;border-bottom:2px solid transparent}
.tabs a:hover{color:var(--tx)}
.tabs a[aria-current=page]{color:var(--tx);border-bottom-color:var(--red)}
.badge{min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:var(--red);color:#fff;font-size:11px;display:none;align-items:center;justify-content:center}
.badge.on{display:inline-flex}

/* ---------- botões (um só sistema) ---------- */
.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:var(--h);padding:0 16px;border:0;border-radius:var(--rs);background:#1f232d;color:var(--tx);font-weight:700;font-size:14px;cursor:pointer;white-space:nowrap}
.btn:hover{filter:brightness(1.18)}
.btn.go{background:var(--grn);color:#04160b}
.btn.dan{background:var(--red);color:#fff}
.btn.pri{background:var(--cy);color:#03141a}
.btn.wrn{background:var(--yel);color:#161100}
.btn.on{background:var(--red);color:#fff}
.btn small{font-weight:600;opacity:.75}
.row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.row+.row{margin-top:10px}

/* ---------- controles ---------- */
.sel{min-height:var(--h);padding:0 34px 0 12px;border-radius:var(--rs);border:1px solid var(--ln);background:var(--p3) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8'%3E%3Cpath d='M1 1l5 5 5-5' stroke='%2380879a' stroke-width='2' fill='none'/%3E%3C/svg%3E") no-repeat right 12px center;appearance:none;font-weight:600;font-size:14px}
.sw{display:inline-flex;align-items:center;gap:10px;min-height:var(--h);cursor:pointer;font-size:14px;font-weight:600;color:var(--tx)}
.sw input{appearance:none;width:40px;height:22px;border-radius:11px;background:#2a2f3a;position:relative;cursor:pointer;flex:none;transition:background .15s}
.sw input::after{content:"";position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#cfd3dc;transition:transform .15s}
.sw input:checked{background:var(--red)}
.sw input:checked::after{transform:translateX(18px);background:#fff}
.fld>span{display:block;font-size:11px;color:var(--mut);font-weight:700;margin-bottom:4px}
textarea.code,pre.code{width:100%;font:12px/1.5 var(--mono);background:var(--p3);color:#c9ced9;border:1px solid var(--ln);border-radius:var(--rs);padding:10px;margin:0}
textarea.code{min-height:96px;resize:vertical}
pre.code{white-space:pre-wrap;overflow-wrap:anywhere;max-height:220px;overflow:auto}

/* ---------- grade e painéis ---------- */
main{max-width:1600px;margin:0 auto;padding:var(--g)}
.view{display:none;grid-template-columns:repeat(12,minmax(0,1fr));gap:var(--g)}
.view.on{display:grid}
.c3{grid-column:span 3}.c4{grid-column:span 4}.c5{grid-column:span 5}.c6{grid-column:span 6}.c7{grid-column:span 7}.c8{grid-column:span 8}.c12{grid-column:span 12}
@media(max-width:1150px){.c3,.c4,.c5{grid-column:span 6}.c7,.c8{grid-column:span 12}.c3.wide{grid-column:span 12}}
@media(max-width:760px){.view>*{grid-column:span 12!important}}
.pn{background:linear-gradient(180deg,var(--p2),var(--p));border:1px solid var(--ln);border-radius:var(--r);padding:14px;display:flex;flex-direction:column;gap:12px}
.ph{display:flex;align-items:center;justify-content:space-between;gap:4px 10px;flex-wrap:wrap;margin:0}
.ph h2{display:flex;align-items:center;gap:8px;margin:0;font-size:13px;font-weight:700;color:var(--tx)}
.ph h2::before{content:"";width:3px;height:13px;background:var(--red);flex:none}
.ph em{font-style:normal;font-size:12px;color:var(--mut);font-weight:600}
.sub{margin:4px 0 0;font-size:11px;font-weight:700;color:var(--mut)}
.note{font-size:13px;color:var(--mut);margin:0}
.grow{flex:1}

/* indicadores */
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(96px,1fr));gap:8px}
.kpi{background:var(--p3);border:1px solid var(--ln);border-radius:var(--rs);padding:8px 10px}
.kpi small{display:block;font-size:11px;color:var(--mut);font-weight:600}
.kpi b{display:block;font-size:20px;font-weight:700;line-height:1.25}
.pur{color:var(--pur)}.grn{color:var(--grn)}.yel{color:var(--yel)}.redt{color:var(--red)}.cyt{color:var(--cy)}
.big{font:700 clamp(44px,5.6vw,64px)/1 var(--f)}
.unit{color:var(--mut);font-weight:600;margin-left:4px}

/* cronometragem */
.laps{overflow:auto;max-height:190px;border-top:1px solid var(--ln2)}
table.t{width:100%;border-collapse:collapse;font-size:14px}
table.t td,table.t th{padding:6px;border-bottom:1px solid var(--ln2);text-align:right}
table.t td:first-child,table.t th:first-child{text-align:left}
table.t th{font-size:11px;color:var(--mut)}
tr.best td:nth-child(2){color:var(--pur);font-weight:700}

/* figuras */
.fig{position:relative;flex:1;min-height:280px}
.fig canvas{position:absolute;inset:0;width:100%;height:100%}
.fig.tall{min-height:340px}

/* carro */
.carg{display:grid;grid-template-columns:auto minmax(0,1fr);gap:14px;align-items:end}
.thr{display:flex;gap:10px;height:140px}
.bar2{width:28px;background:var(--p3);border:1px solid var(--ln);border-radius:3px;position:relative;overflow:hidden}
.bar2 i{position:absolute;left:0;right:0;bottom:0;height:0;background:var(--grn)}
.bar2 i.rev{background:var(--red)}
.thrl{display:flex;gap:10px;font-size:11px;color:var(--mut);font-weight:700;margin-top:4px}
.thrl span{width:28px;text-align:center}

/* falhas e feed */
.tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}
.tile{font-size:11px;font-weight:700;padding:7px 6px;border-radius:3px;background:#181b23;color:var(--dim);text-align:center;border-left:3px solid #2a2f3a}
.tile.hist{color:var(--yel);border-left-color:var(--yel);background:#211c0b}
.tile.on{color:#fff;background:#4a0d0d;border-left-color:var(--red);animation:pulse .8s infinite alternate}
@keyframes pulse{to{background:#7a1010}}
.feed{list-style:none;margin:0;padding:0;overflow:auto;max-height:260px;font-size:13px;flex:1}
.feed li{display:grid;grid-template-columns:64px 4px minmax(0,1fr);gap:8px;align-items:center;padding:5px 0;border-bottom:1px solid var(--ln2)}
.feed time{color:var(--mut)}
.feed i{width:4px;height:18px;border-radius:1px}

/* linha */
.strip{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:4px}
.strip div{height:56px;border-radius:3px;background:#181b23;display:flex;align-items:flex-end;justify-content:center;font-size:11px;font-weight:700;color:var(--dim);padding-bottom:4px;border:2px solid transparent}
.strip div.ruim{border-color:var(--red)}.strip div.mau{border-color:var(--yel)}
.scale{position:relative;height:22px;background:repeating-linear-gradient(90deg,#2a2f3a 0 1px,transparent 1px calc(100%/14));border-bottom:1px solid #2a2f3a}
.scale::after{content:"";position:absolute;left:50%;top:0;bottom:0;width:2px;background:#4a5060}
.mk{position:absolute;bottom:-6px;width:0;height:0;border-left:8px solid transparent;border-right:8px solid transparent;border-bottom:14px solid var(--cy);transform:translateX(-50%);left:50%;filter:drop-shadow(0 0 6px var(--cy))}

/* sistema */
.batt{height:14px;background:var(--p3);border:1px solid var(--ln);border-radius:3px;overflow:hidden}
.batt i{display:block;height:100%;width:0;background:var(--grn)}

/* setup */
.steps{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px}
.stp>div{display:grid;grid-template-columns:44px minmax(0,1fr) 44px}
.stp button{border:0;background:#1f232d;min-height:var(--h);font-size:18px;font-weight:700;cursor:pointer}
.stp button:first-child{border-radius:var(--rs) 0 0 var(--rs)}.stp button:last-child{border-radius:0 var(--rs) var(--rs) 0}
.stp input{min-height:var(--h);text-align:center;font-weight:700;font-size:16px;background:var(--p3);border:1px solid #1f232d;border-width:1px 0}
.prog{height:6px;background:var(--p3);border-radius:3px;overflow:hidden}
.prog i{display:block;height:100%;width:0;background:var(--yel);transition:width .2s}

/* check de box */
.ck{list-style:none;margin:0;padding:0;overflow:auto;max-height:340px}
.ck li{display:grid;grid-template-columns:24px minmax(0,1fr);gap:8px;padding:7px 4px;border-bottom:1px solid var(--ln2);align-items:start;font-size:14px;cursor:default;border-radius:3px}
.ck li[data-f]:not([data-f=""]){cursor:pointer}
.ck li[data-f]:not([data-f=""]):hover,.ck li.sel{background:#1a1e27}
.ck b{font-size:14px;line-height:1.45;text-align:center}
.ck .ok{color:var(--grn)}.ck .warn{color:var(--yel)}.ck .fail{color:var(--red)}
.ck code{font:700 12px var(--mono);color:var(--cy);background:#0f2630;padding:1px 5px;border-radius:3px;margin-left:4px;white-space:nowrap}
.wire{display:flex;flex-wrap:wrap;gap:6px}
.wire span{padding:4px 9px;border-radius:3px;background:#181b23;font-size:12px;font-weight:700;color:var(--mut)}
.wire span.on{background:#2a230a;color:var(--yel)}

/* mapa de ligações */
.wmap{width:100%;height:auto;display:block;background:var(--p3);border:1px solid var(--ln);border-radius:var(--rs)}
.wmap .box{fill:#151922;stroke:#2c3240;stroke-width:1.5}
.wmap .bt{fill:var(--tx);font:700 14px var(--f)}
.wmap .pt{fill:var(--mut);font:600 10px var(--f)}
.wmap .w{fill:none;stroke:#3a4152;stroke-width:3;stroke-linecap:round;stroke-linejoin:round;transition:stroke .2s}
.wmap .w.good{stroke:#1d6b45}
.wmap .w.warn{stroke:var(--yel)}
.wmap .w.sus{stroke:var(--red);stroke-width:5;filter:drop-shadow(0 0 5px var(--red));animation:blink .7s infinite alternate}
.wmap .w.focus{stroke-width:7}
@keyframes blink{to{stroke-opacity:.35}}
@media(prefers-reduced-motion:reduce){.wmap .w.sus,.tile.on{animation:none}}
.wmap .pin{fill:#59617a}
.legend{display:flex;flex-wrap:wrap;gap:14px;font-size:12px;color:var(--mut);font-weight:600}
.legend i{display:inline-block;width:18px;height:4px;border-radius:2px;margin-right:6px;vertical-align:middle}

/* gêmeo */
.sl{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px 16px}
.sl label{display:flex;justify-content:space-between;font-size:12px;color:var(--mut);font-weight:700}
.sl input{width:100%;accent-color:var(--cy);min-height:28px}
.nota{font:700 40px/1 var(--f)}
.grp{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:2px 16px}

/* sobreposições */
.ov{position:fixed;inset:0;z-index:30;background:rgba(3,4,6,.88);display:none;flex-direction:column;align-items:center;justify-content:center;gap:24px;padding:16px}
.ov.show{display:flex}
.lights{display:flex;gap:clamp(8px,2vw,18px);padding:18px 22px;background:#111;border-radius:10px;border:2px solid #222}
.lights div{display:flex;flex-direction:column;gap:10px;padding:10px;background:#050505;border-radius:8px}
.lights i{width:clamp(34px,8vw,64px);aspect-ratio:1;border-radius:50%;background:#2a0707}
.lights i.on{background:radial-gradient(circle at 40% 35%,#ff8a8a,#ff1414 45%,#9a0000);box-shadow:0 0 30px #ff1f1f}
.ovt{font:italic 900 clamp(26px,6vw,52px)/1.1 var(--f);text-align:center}
.qbox{max-width:520px;padding:24px;text-align:center;background:var(--p);border:1px solid var(--ln);border-radius:var(--r);display:flex;flex-direction:column;gap:12px}
.radio{visibility:hidden;position:fixed;left:16px;bottom:16px;z-index:25;width:min(430px,calc(100vw - 32px));background:#0b0c10;border:1px solid var(--ln);border-left:4px solid var(--cy);border-radius:var(--rs);padding:10px 14px;transform:translateY(160%);transition:transform .25s ease;box-shadow:0 10px 40px rgba(0,0,0,.6)}
.radio.show{transform:none;visibility:visible}
.radio.crit{border-left-color:var(--red);background:linear-gradient(90deg,#2a0b0b,#0b0c10 60%)}
.radio.best{border-left-color:var(--pur);background:linear-gradient(90deg,#1e0d2b,#0b0c10 60%)}
.radio .rh{display:flex;align-items:center;gap:8px;font-size:11px;font-weight:700;color:var(--mut)}
.radio .eq{display:flex;gap:2px;align-items:flex-end;height:14px}
.radio .eq i{width:3px;background:var(--cy);animation:eq .5s infinite alternate}
.radio.crit .eq i{background:var(--red)}.radio.best .eq i{background:var(--pur)}
.radio .eq i:nth-child(2){animation-delay:.15s}.radio .eq i:nth-child(3){animation-delay:.3s}.radio .eq i:nth-child(4){animation-delay:.07s}
@keyframes eq{from{height:3px}to{height:14px}}
.radio p{margin:4px 0 0;font-size:17px;font-weight:700;line-height:1.3}
@media(prefers-reduced-motion:reduce){.radio .eq i{animation:none;height:8px}}
@media(max-width:760px){
 .top{position:static}.act{position:fixed;z-index:20;left:0;right:0;bottom:0;background:#0a0b0e;border-top:1px solid var(--ln);padding:8px}
 .act .btn{flex:1;padding:0 8px}.act small{display:none}body{padding-bottom:64px}.radio{bottom:76px}
 .tabs{position:sticky;top:0;z-index:9;background:#0a0b0e}.brand{width:100%;clip-path:none;padding:8px 14px}.brand b{font-size:17px}
 .hd{gap:8px 16px;padding:8px 14px}.hk.opt{display:none}}
</style></head><body>
<div class="top">
 <div class="bar">
  <div class="brand"><b>CURUMIM RACING</b><span id="sub">Pit wall · telemetria ao vivo</span></div>
  <div class="hd">
   <div class="hk"><small>Sessão</small><b><span class="chip" id="st">—</span></b></div>
   <div class="hk"><small>Link</small><b><span class="led" id="led"></span><span id="hz" class="num">—</span></b></div>
   <div class="hk"><small>Volta</small><b id="hLap" class="num">--:--.---</b></div>
   <div class="hk opt"><small>Relógio</small><b id="clock" class="num">--:--:--</b></div>
   <div class="hk opt"><small>Último reset</small><b id="rst" style="font-size:13px">—</b></div>
  </div>
  <div class="act">
   <button class="btn" id="bRadio" title="Rádio da equipe com voz">🔈 Rádio</button>
   <button class="btn go" id="bGo">▶ LARGAR</button>
   <button class="btn dan" id="bStop">■ PARAR <small>(espaço)</small></button>
  </div>
 </div>
 <nav class="tabs" aria-label="Seções">
  <a href="#corrida" data-v="corrida">Corrida</a>
  <a href="#diagnostico" data-v="diagnostico">Diagnóstico <span class="badge" id="bdg"></span></a>
  <a href="#setup" data-v="setup">Setup</a>
  <a href="#gemeo" data-v="gemeo">Gêmeo digital</a>
  <a href="#oficina" data-v="oficina" id="tabOf" hidden>Oficina de defeitos</a>
 </nav>
</div>

<main>
<!-- ======================= CORRIDA ======================= -->
<section class="view" id="v-corrida">
 <div class="pn c4">
  <div class="ph"><h2>Cronometragem</h2><em id="lapsN">volta 0</em></div>
  <div><small class="note">Volta atual</small><div class="big num" id="tCur">--:--.---</div></div>
  <div class="kpis">
   <div class="kpi"><small>Última</small><b class="num" id="tLast">—</b></div>
   <div class="kpi"><small>Melhor</small><b class="num pur" id="tBest">—</b></div>
   <div class="kpi"><small>Delta</small><b class="num" id="tDelta">—</b></div>
  </div>
  <div class="laps grow"><table class="t num"><tbody id="lapT"></tbody></table>
   <p class="note" id="lapE" style="padding-top:8px">A volta conta quando o carro cruza uma faixa preta transversal na pista.</p></div>
 </div>
 <div class="pn c5">
  <div class="ph"><h2>Mapa da pista</h2><em>odometria estimada · cor = velocidade</em></div>
  <div class="fig"><canvas id="map"></canvas></div>
 </div>
 <div class="pn c3 wide">
  <div class="ph"><h2>Carro</h2><em id="spdSrc">estimada</em></div>
  <div><span class="big num" id="vSpd">0.00</span><span class="unit">m/s</span></div>
  <div class="carg">
   <div><div class="thr"><div class="bar2"><i id="thrE"></i></div><div class="bar2"><i id="thrD"></i></div></div>
    <div class="thrl"><span>ESQ</span><span>DIR</span></div></div>
   <svg viewBox="0 0 200 136" style="width:100%;max-width:210px;justify-self:center" aria-label="Correção do PID">
    <path d="M20 110 A80 80 0 0 1 180 110" fill="none" stroke="#232733" stroke-width="14" stroke-linecap="round"/>
    <path id="arc" d="M100 30 A80 80 0 0 1 100 30" fill="none" stroke="#22d3ff" stroke-width="14" stroke-linecap="round"/>
    <g id="needle"><line x1="100" y1="110" x2="100" y2="40" stroke="#fff" stroke-width="3"/><circle cx="100" cy="110" r="7" fill="#fff"/></g>
    <text x="100" y="133" text-anchor="middle" fill="#80879a" font-size="11" font-weight="700">DIREÇÃO</text>
   </svg>
  </div>
  <div class="kpis">
   <div class="kpi"><small>PWM esq / dir</small><b class="num" id="vPwm">0 / 0</b></div>
   <div class="kpi"><small>RPM esq / dir</small><b class="num" id="vRpm">—</b></div>
  </div>
 </div>

 <div class="pn c8">
  <div class="ph"><h2>Telemetria</h2><em>últimos 10 s</em></div>
  <div class="fig tall"><canvas id="tr"></canvas></div>
 </div>
 <div class="pn c4">
  <div class="ph"><h2>Race control</h2><em>vermelho = agora · amarelo = já ocorreu</em></div>
  <div class="tiles" id="tiles"></div>
  <ul class="feed" id="feed"></ul>
 </div>

 <div class="pn c6">
  <div class="ph"><h2>Linha · sensor QRE-8D</h2><em>S1 à esquerda</em></div>
  <div class="strip" id="strip"></div>
  <div class="scale"><div class="mk" id="mk"></div></div>
  <div class="kpis">
   <div class="kpi"><small>Erro</small><b class="num" id="vErr">0</b></div>
   <div class="kpi"><small>Saída PID</small><b class="num" id="vU">0</b></div>
   <div class="kpi"><small>Canais ativos</small><b class="num" id="vAt">0</b></div>
  </div>
 </div>
 <div class="pn c6">
  <div class="ph"><h2>Sistema</h2><em id="vBatP"></em></div>
  <div><span class="num" id="vBat" style="font-size:28px;font-weight:700">—</span><span class="unit">bateria</span></div>
  <div class="batt"><i id="batI"></i></div>
  <div class="kpis">
   <div class="kpi"><small>Laço µs</small><b class="num" id="vLoop">0</b></div>
   <div class="kpi"><small>Pior laço µs</small><b class="num" id="vLoopM">0</b></div>
   <div class="kpi"><small>Pacotes/s</small><b class="num" id="vHz">0</b></div>
   <div class="kpi"><small>Gravação</small><b class="num" id="vRec">—</b></div>
  </div>
 </div>
</section>

<!-- ======================= DIAGNÓSTICO ======================= -->
<section class="view" id="v-diagnostico">
 <div class="pn c5">
  <div class="ph"><h2>Check de box</h2><em>carro parado sobre a linha</em></div>
  <div class="row"><button class="btn wrn" id="bCheck">▶ Rodar check de box</button><button class="btn" id="bSave">Salvar no carro</button></div>
  <div class="prog"><i id="ckBar"></i></div>
  <ul class="ck grow" id="ckList"><li data-f=""><b class="ok">i</b><span class="note">Testa o sensor (cada canal, VCC/GND, mau contato) e os motores nos dois sentidos. Cada problema aponta o fio suspeito, que acende no mapa de ligações. Toque num item para destacar o fio.</span></li></ul>
  <p class="note" id="ckCor"></p>
  <div><p class="sub">FIAÇÃO CONFIGURADA NO CARRO</p><div class="wire" id="wire" style="margin-top:6px"></div></div>
 </div>
 <div class="pn c7">
  <div class="ph"><h2>Mapa de ligações</h2><em id="wmTxt">nenhum fio suspeito</em></div>
  <svg class="wmap" id="wmap" viewBox="0 0 960 520" role="img" aria-label="Mapa de ligações do carro"></svg>
  <div class="legend"><span><i style="background:#3a4152"></i>não testado</span><span><i style="background:#1d6b45"></i>ok no check</span><span><i style="background:var(--yel)"></i>aviso</span><span><i style="background:var(--red)"></i>suspeito</span></div>
 </div>
 <div class="pn c12">
  <div class="ph"><h2>Falhas agora</h2><em>monitor contínuo durante a corrida</em></div>
  <div class="tiles" id="tiles2" style="grid-template-columns:repeat(auto-fill,minmax(140px,1fr))"></div>
 </div>
</section>

<!-- ======================= SETUP ======================= -->
<section class="view" id="v-setup">
 <div class="pn c6">
  <div class="ph"><h2>Controle</h2><em>muda com o carro na pista</em></div>
  <div class="steps" id="setup"></div>
  <div class="row"><button class="btn pri" id="bApply">Aplicar setup</button><button class="btn" id="bSave2">Salvar no carro</button></div>
 </div>
 <div class="pn c6">
  <div class="ph"><h2>Carro e equipe</h2></div>
  <div class="row"><button class="btn" id="bCal">Calibrar sensor</button><button class="btn" id="bClr">Limpar falhas</button></div>
  <label class="sw"><input type="checkbox" id="fs">Parar o carro se perder o link com o painel</label>
  <div class="row">
   <label class="fld"><span>Rádio da equipe fala</span><select class="sel" id="rMode"><option value="2">erros, voltas e eventos</option><option value="1">só erros</option></select></label>
   <button class="btn" id="bRTest" style="align-self:flex-end">Testar rádio</button>
  </div>
  <p class="sub">DADOS DA CORRIDA</p>
  <div class="row"><button class="btn" id="bRec">● Gravar</button><button class="btn" id="bDl">Baixar CSV</button><button class="btn" id="bCp">Copiar CSV</button></div>
 </div>
</section>

<!-- ======================= GÊMEO DIGITAL ======================= -->
<section class="view" id="v-gemeo">
 <div class="pn c6">
  <div class="ph"><h2>Perfil do carro</h2><em>medido pelo check de box</em></div>
  <pre class="code grow" id="perfil">Rode o check de box para medir.</pre>
  <div class="row"><button class="btn" id="bPerfil">Copiar perfil</button></div>
 </div>
 <div class="pn c6">
  <div class="ph"><h2>Assinatura da corrida</h2><em>15 s em pista</em></div>
  <div id="assin" class="grow"><p class="note">Com o carro em pista, mede o comportamento: erro, oscilação, saturação e velocidade.</p></div>
  <div class="row"><button class="btn" id="bAssin">Medir 15 s</button><button class="btn" id="bAssinCp">Copiar assinatura</button></div>
 </div>
 <div class="pn c12" id="twin" hidden></div>
</section>

<!-- ======================= OFICINA (só simulador) ======================= -->
<section class="view" id="v-oficina"></section>
</main>

<div class="ov" id="ov">
 <div class="lights" id="lights"></div>
 <div class="ovt" id="ovt">LARGADA</div>
 <button class="btn" id="bAbort">Abortar</button>
</div>
<div class="ov" id="ovQ"><div class="qbox">
 <div class="ovt" style="font-size:clamp(22px,4vw,30px)">O carro andou para a FRENTE?</div>
 <p class="note">O check deu um pulso curto nos dois motores. Olhe o carro e responda.</p>
 <p class="note cyt" id="qHint"></p>
 <div class="row" style="justify-content:center"><button class="btn go" id="qSim">Sim, para a frente</button><button class="btn dan" id="qNao">Não, para trás</button></div>
</div></div>
<div class="radio" id="radio" role="status" aria-live="polite"><div class="rh"><span class="eq"><i></i><i></i><i></i><i></i></span>RÁDIO DA EQUIPE · <span id="rTo">ENGENHEIRO</span></div><p id="rTxt"></p></div>

<script>
{
// Ajuste ao seu carrinho
const CFG={MM_S_POR_PWM:2.0,BITOLA_MM:100,RODA_MM:34,VMIN:6.6,VMAX:8.4,JANELA_S:10,HZ:25};
const FALHAS=["LINHA PERDIDA","TUDO PRETO","SENSOR","LAÇO ATRASADO","BATERIA","MOTOR ESQ","MOTOR DIR","SEM LINK","RUÍDO","MAU CONTATO","FIO DO SENSOR","BATERIA INSTÁVEL"];
const ESTADOS=[["PARADO","#80879a"],["EM PISTA","#00d26a"],["CALIBRANDO","#ffd60a"],["CHECK DE BOX","#ffd60a"]];
const SETUP=[["kp","Kp",0.005,4],["ki","Ki",0.0001,5],["kd","Kd",0.05,3],["base","Velocidade base",5,0],["max","PWM máximo",5,0]];
const $=id=>document.getElementById(id);
const N=CFG.JANELA_S*CFG.HZ;
const H={v:[],pl:[],pr:[],e:[],u:[]};
let ws=null,prevF=0,prevLp=-1,prevLc=-1,prevM=-1,laps=[],best=Infinity,rec=false,rows=[],pk=0,lastT=0,lastAt=0,cur=null;
let pose={x:0,y:0,h:0},trail=[],ref=null,lastCfg=null,lastDiag=null,assin=null,ultAssin=null;
const esc=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// ---------- abas ----------
const VIEWS=['corrida','diagnostico','setup','gemeo','oficina'];
function rota(){
 let v=(location.hash||'#corrida').slice(1);if(!VIEWS.includes(v)||(v==='oficina'&&!window.SIM))v='corrida';
 VIEWS.forEach(x=>{const el=$('v-'+x);if(el)el.classList.toggle('on',x===v);});
 document.querySelectorAll('.tabs a').forEach(a=>{if(a.dataset.v===v)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
}
window.addEventListener('hashchange',rota);

// ---------- montagem ----------
const strip=$('strip');
for(let i=0;i<8;i++){const d=document.createElement('div');d.textContent='S'+(i+1);strip.appendChild(d);}
['tiles','tiles2'].forEach(t=>FALHAS.forEach((f,i)=>{const d=document.createElement('div');d.className='tile';d.id=t+'_'+i;d.textContent=f;$(t).appendChild(d);}));
const lt=$('lights');
for(let i=0;i<5;i++){const c=document.createElement('div');c.innerHTML='<i></i><i></i>';lt.appendChild(c);}
$('setup').innerHTML=SETUP.map(([k,l])=>`<div class="stp fld"><span>${l}</span><div><button data-k="${k}" data-d="-1" aria-label="diminuir ${l}">−</button><input id="${k}" type="number" inputmode="decimal" aria-label="${l}"><button data-k="${k}" data-d="1" aria-label="aumentar ${l}">+</button></div></div>`).join('');
$('setup').addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 const s=SETUP.find(x=>x[0]===b.dataset.k);const inp=$(s[0]);
 inp.value=Math.max(0,(parseFloat(inp.value)||0)+s[2]*b.dataset.d).toFixed(s[3]);
});

// ---------- utilidades ----------
const fmt=ms=>{if(ms==null||ms<0||!isFinite(ms))return'--:--.---';const m=Math.floor(ms/60000),s=(ms%60000)/1000;return m+':'+s.toFixed(3).padStart(6,'0');};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const dz=(p,z)=>Math.abs(p)<z?0:p;
function push(a,v){a.push(v);if(a.length>N)a.shift();}
function feed(cor,txt){
 const li=document.createElement('li');
 const t=document.createElement('time');t.className='num';t.textContent=new Date().toLocaleTimeString('pt-BR');
 const i=document.createElement('i');i.style.background=cor;
 const s=document.createElement('span');s.textContent=txt;
 li.append(t,i,s);const f=$('feed');f.prepend(li);while(f.children.length>80)f.lastChild.remove();
}
function cmd(c){if(ws&&ws.readyState===1)ws.send(c);}

// ---------- conexão ----------
function connect(){
 ws=new WebSocket('ws://'+(location.hostname||'192.168.4.1')+':81/');
 ws.onopen=()=>{$('led').classList.add('on');feed('#22d3ff','Conectado ao carro');};
 ws.onclose=()=>{$('led').classList.remove('on');$('hz').textContent='offline';setTimeout(connect,1000);};
 ws.onmessage=ev=>{
  let d;try{d=JSON.parse(ev.data)}catch(e){return}
  if(d.cfg){lastCfg=d;SETUP.forEach(([k,,,n])=>{if(document.activeElement!==$(k))$(k).value=Number(d[k]).toFixed(n);});$('fs').checked=!!d.fs;$('rst').textContent=d.rst;renderWire();renderPerfil();return}
  if(d.diag){renderDiag(d);return}
  if(d.pergunta){perguntar();return}
  if(d.msg){if(!/^Volta/.test(d.msg))feed(/PAROU|reprovada/.test(d.msg)?'#ff1f1f':'#22d3ff',d.msg);
   if(/^PAROU/.test(d.msg))radio('Carro parado: '+d.msg.replace(/^PAROU: /,'')+'.','crit','parou');
   else if(/^Bateria desconectada/.test(d.msg))radio('Bateria desconectada!','crit','bdesc');
   return}
  onTelem(d);
 };
}

// ---------- telemetria ----------
function rodas(d){
 if(d.rl>=0){const k=Math.PI*CFG.RODA_MM/60;return[Math.sign(d.pl)*d.rl*k,Math.sign(d.pr)*d.rr*k,true];}
 const ze=lastCfg?lastCfg.ze:40,zd=lastCfg?lastCfg.zd:40;
 return[dz(d.pl,ze)*CFG.MM_S_POR_PWM,dz(d.pr,zd)*CFG.MM_S_POR_PWM,false];
}
function onTelem(d){
 pk++;lastAt=Date.now();cur=d;
 const dt=lastT?clamp((d.t-lastT)/1000,0,0.2):0;lastT=d.t;
 const [vl,vr,real]=rodas(d);const v=(vl+vr)/2;
 $('spdSrc').textContent=real?'encoder':'estimada pelo PWM';
 if(d.m===1&&prevM!==1){pose={x:0,y:0,h:0};trail=[];}
 if(prevM>=0&&d.m!==prevM)feed(ESTADOS[d.m][1],'Sessão: '+ESTADOS[d.m][0]);
 prevM=d.m;

 const lp=d.lp||0,lc=d.lc==null?-1:d.lc;
 if(lp<prevLp){laps=[];best=Infinity;ref=null;renderLaps();}
 const cruzou=lc>=0&&(prevLc<0||lc<prevLc);
 if(cruzou){
  if(lp>prevLp&&prevLp>=0&&d.lt>0){
   const pb=d.lt<best;best=Math.min(best,d.lt);laps.unshift({n:lp,t:d.lt});
   feed(pb?'#b84dff':'#ffd60a',`Volta ${lp}: ${fmt(d.lt)}${pb?' · MELHOR VOLTA':''}`);
   if(pb&&lp>1)radio(`Melhor volta! ${fmt(d.lt)}`,'best','v'+lp,`Melhor volta! ${falaTempo(d.lt)}.`);
   else radio(`Volta ${lp}: ${fmt(d.lt)}`,'info','v'+lp,`Volta ${lp}. ${falaTempo(d.lt)}.`+(isFinite(best)&&!pb?` Mais ${((d.lt-best)/1000).toFixed(1).replace('.',' vírgula ')} da melhor.`:''));
   renderLaps();ref=trail.slice();
  }else if(prevLc<0)feed('#ffffff','Cruzou a linha: cronômetro iniciado');
  trail=[];pose={x:0,y:0,h:0};
 }
 prevLp=lp;prevLc=lc;

 if(d.m===1&&d.ox!=null){trail.push({x:d.ox,y:d.oy,v});if(trail.length>4000)trail.shift();}
 else if(d.m===1&&dt>0){pose.h+=(vr-vl)/CFG.BITOLA_MM*dt;pose.x+=v*Math.cos(pose.h)*dt;pose.y+=v*Math.sin(pose.h)*dt;trail.push({x:pose.x,y:pose.y,v});if(trail.length>4000)trail.shift();}

 const novo=d.f&~prevF;let ativos=0;
 for(let i=0;i<FALHAS.length;i++){
  const a=(d.f>>i)&1,h=(d.fh>>i)&1;ativos+=a;
  ['tiles','tiles2'].forEach(t=>$(t+'_'+i).className='tile'+(a?' on':h?' hist':''));
  if((novo>>i)&1){feed('#ff1f1f','Falha: '+FALHAS[i]);radioFalha(i,d);}
 }
 prevF=d.f;
 const nb=ativos+(diagFalhas||0);$('bdg').textContent=nb;$('bdg').classList.toggle('on',nb>0);
 liveWires(d);

 push(H.v,Math.abs(v)/1000);push(H.pl,d.pl);push(H.pr,d.pr);push(H.e,d.e);push(H.u,d.u);
 coletaAssin(d,v);
 if(rec)rows.push([d.t,d.s,d.pos,d.e,d.u.toFixed(2),d.pl,d.pr,(v/1000).toFixed(3),d.vb.toFixed(2),d.lu,d.f,d.m,lp,lc].join(','));
}

function renderLaps(){
 $('lapE').style.display=laps.length?'none':'';
 $('lapT').innerHTML=laps.map(l=>{const dl=l.t-best;return`<tr class="${l.t===best?'best':''}"><td>V${l.n}</td><td>${fmt(l.t)}</td><td class="${dl===0?'pur':'redt'}">${dl===0?'MELHOR':'+'+(dl/1000).toFixed(3)}</td></tr>`;}).join('');
 $('tLast').textContent=laps.length?fmt(laps[0].t):'—';
 $('tBest').textContent=isFinite(best)?fmt(best):'—';
 const dl=laps.length>1?laps[0].t-best:null;
 const td=$('tDelta');td.textContent=dl==null?'—':(dl===0?'−0.000':'+'+(dl/1000).toFixed(3));
 td.className='num '+(dl==null?'':dl===0?'pur':'redt');
}

// ---------- desenho ----------
function fitCanvas(c){const r=window.devicePixelRatio||1,w=c.clientWidth,h=c.clientHeight;
 if(!w||!h)return[null];
 if(c.width!==Math.round(w*r)||c.height!==Math.round(h*r)){c.width=Math.round(w*r);c.height=Math.round(h*r);}
 const g=c.getContext('2d');g.setTransform(r,0,0,r,0,0);return[g,w,h];}
function spdColor(v,vmax){const t=clamp(v/vmax,0,1);const a=[34,211,255],b=[255,214,10],c=[255,31,31];
 const [p,q,k]=t<.5?[a,b,t*2]:[b,c,(t-.5)*2];return`rgb(${p.map((x,i)=>Math.round(x+(q[i]-x)*k)).join(',')})`;}
const FF=()=>getComputedStyle(document.body).fontFamily;
function drawMap(){
 const [g,w,h]=fitCanvas($('map'));if(!g)return;g.clearRect(0,0,w,h);
 const pts=(ref||[]).concat(trail);
 if(pts.length<2){g.fillStyle='#80879a';g.font='600 14px '+FF();g.textAlign='center';g.fillText('Largue o carro: a pista se desenha aqui',w/2,h/2);return;}
 let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
 for(const p of pts){x0=Math.min(x0,p.x);x1=Math.max(x1,p.x);y0=Math.min(y0,p.y);y1=Math.max(y1,p.y);}
 const pad=24,s=Math.min((w-2*pad)/Math.max(x1-x0,200),(h-2*pad)/Math.max(y1-y0,200));
 const ox=(w-(x1-x0)*s)/2,oy=(h-(y1-y0)*s)/2;
 const X=p=>ox+(p.x-x0)*s,Y=p=>h-(oy+(p.y-y0)*s);
 const line=(arr,col,wd)=>{if(arr.length<2)return;g.strokeStyle=col;g.lineWidth=wd;g.lineCap='round';g.lineJoin='round';g.beginPath();arr.forEach((p,i)=>i?g.lineTo(X(p),Y(p)):g.moveTo(X(p),Y(p)));g.stroke();};
 if(ref){line(ref,'#1d2029',16);line(ref,'#2b303c',2);}
 const vmax=Math.max(0.15,...H.v)*1000;g.lineWidth=4;g.lineCap='round';
 for(let i=1;i<trail.length;i++){g.strokeStyle=spdColor(trail[i].v,vmax);g.beginPath();g.moveTo(X(trail[i-1]),Y(trail[i-1]));g.lineTo(X(trail[i]),Y(trail[i]));g.stroke();}
 const o={x:0,y:0};g.save();g.translate(X(o),Y(o));
 for(let i=0;i<4;i++)for(let j=0;j<2;j++){g.fillStyle=(i+j)%2?'#fff':'#000';g.fillRect(-4+j*4,-8+i*4,4,4);}
 g.restore();
 const p=trail[trail.length-1]||pts[pts.length-1];
 g.fillStyle='#fff';g.shadowColor='#22d3ff';g.shadowBlur=14;g.beginPath();g.arc(X(p),Y(p),6,0,7);g.fill();g.shadowBlur=0;
}
function drawTraces(){
 const [g,w,h]=fitCanvas($('tr'));if(!g)return;g.clearRect(0,0,w,h);
 const ff=FF(),vmax=Math.max(0.2,...H.v)*1.15;
 const L=[
  {t:'VELOCIDADE',u:'m/s',s:[[H.v,'#22d3ff']],a:0,b:vmax,f:v=>v.toFixed(2)},
  {t:'ACELERADOR',u:'PWM esq / dir',s:[[H.pl,'#00d26a'],[H.pr,'#ff8a00']],a:-255,b:255,f:v=>Math.round(v)},
  {t:'ERRO',u:'posição − centro',s:[[H.e,'#eef0f4']],a:-3500,b:3500,f:v=>Math.round(v)},
  {t:'PID',u:'correção',s:[[H.u,'#b84dff']],a:-300,b:300,f:v=>v.toFixed(0)}];
 const lh=h/L.length;
 g.strokeStyle='#1c1f28';g.lineWidth=1;
 for(let s=1;s<CFG.JANELA_S;s++){const x=Math.round(w*s/CFG.JANELA_S)+.5;g.beginPath();g.moveTo(x,0);g.lineTo(x,h);g.stroke();}
 L.forEach((l,k)=>{
  const top=k*lh,pad=18,y=v=>top+pad+(1-(clamp(v,l.a,l.b)-l.a)/(l.b-l.a))*(lh-pad-6);
  g.strokeStyle='#232733';g.beginPath();g.moveTo(0,top+.5);g.lineTo(w,top+.5);g.stroke();
  if(l.a<0){g.strokeStyle='#2a2f3a';g.setLineDash([3,4]);g.beginPath();g.moveTo(0,y(0));g.lineTo(w,y(0));g.stroke();g.setLineDash([]);}
  l.s.forEach(([a,c])=>{if(a.length<2)return;g.strokeStyle=c;g.lineWidth=1.8;g.beginPath();
   const off=N-a.length;a.forEach((v,i)=>{const x=(off+i)/(N-1)*w;i?g.lineTo(x,y(v)):g.moveTo(x,y(v));});g.stroke();});
  g.font='700 11px '+ff;g.textAlign='left';g.fillStyle='#80879a';g.fillText(l.t+(w<520?'':'  ·  '+l.u),6,top+13);
  g.textAlign='right';let xr=w-6;
  const vals=l.s.map(([a,c])=>[a.length?String(l.f(a[a.length-1])):'—',c]);
  for(let i=vals.length-1;i>=0;i--){g.fillStyle=vals[i][1];g.font='700 13px '+ff;g.fillText(vals[i][0],xr,top+14);xr-=g.measureText(vals[i][0]).width+12;}
 });
}
function updateUI(){
 const d=cur;$('clock').textContent=new Date().toLocaleTimeString('pt-BR');
 if(!d)return;
 const [vl,vr]=rodas(d);
 $('vSpd').textContent=(Math.abs(vl+vr)/2000).toFixed(2);
 const thr=(el,p)=>{el.style.height=Math.abs(p)/2.55+'%';el.classList.toggle('rev',p<0);};
 thr($('thrE'),d.pl);thr($('thrD'),d.pr);
 $('vPwm').textContent=d.pl+' / '+d.pr;
 $('vRpm').textContent=d.rl<0?'—':d.rl+' / '+d.rr;
 const ang=clamp(d.u/255,-1,1)*90;
 $('needle').setAttribute('transform',`rotate(${ang} 100 110)`);
 const ea=(ang-90)*Math.PI/180,ex=100+80*Math.cos(ea),ey=110+80*Math.sin(ea);
 $('arc').setAttribute('d',`M100 30 A80 80 0 0 ${ang>=0?1:0} ${ex.toFixed(1)} ${ey.toFixed(1)}`);
 $('arc').setAttribute('stroke',Math.abs(ang)>60?'#ff1f1f':Math.abs(ang)>30?'#ffd60a':'#22d3ff');
 const st=ESTADOS[d.m]||['?','#80879a'];const sc=$('st');sc.textContent=st[0];sc.style.background=st[1];sc.style.color=d.m?'#07080a':'#fff';
 $('lapsN').textContent='volta '+((d.lp||0)+(d.lc>=0?1:0));
 const tc=d.lc>=0?fmt(d.lc):'--:--.---';$('tCur').textContent=tc;$('hLap').textContent=tc;
 const kids=strip.children;let at=0;
 for(let i=0;i<8;i++){const n=d.n[i]/1000,on=(d.s>>i)&1;at+=on;
  kids[i].style.background=on?`rgba(34,211,255,${0.35+0.65*n})`:`rgba(255,255,255,${0.03+0.1*n})`;
  kids[i].style.color=on?'#04141a':'';const fi=lastCfg&&lastCfg.is?7-i:i;
  kids[i].classList.toggle('ruim',!!(((d.sr|(d.sx||0))>>fi)&1));kids[i].classList.toggle('mau',!!(((d.mc||0)>>fi)&1));}
 $('mk').style.left=(d.pos/7000*100)+'%';
 $('vErr').textContent=d.e;$('vU').textContent=d.u.toFixed(1);$('vAt').textContent=at;
 if(d.vb>0.5){const p=clamp((d.vb-CFG.VMIN)/(CFG.VMAX-CFG.VMIN),0,1);
  $('vBat').textContent=d.vb.toFixed(2)+' V';$('vBatP').textContent=Math.round(p*100)+'% de carga';
  $('batI').style.width=p*100+'%';$('batI').style.background=p>.4?'#00d26a':p>.15?'#ffd60a':'#ff1f1f';}
 else{$('vBat').textContent='—';$('vBatP').textContent='sem leitura de bateria';$('batI').style.width='0';}
 $('vLoop').textContent=d.lu;$('vLoopM').textContent=d.lm;$('vLoopM').className='num '+(d.lm>2000?'redt':'');
 $('vRec').textContent=rec?rows.length+' lin':(rows.length?rows.length+' lin ✓':'—');
 $('ckBar').style.width=(d.dp>=0?d.dp:lastDiag?100:0)+'%';
}
function frame(){
 try{drawMap();drawTraces();updateUI();}catch(e){console.error(e);}
 if(lastAt&&Date.now()-lastAt>1000)$('hz').textContent='sem dados';
 requestAnimationFrame(frame);
}
setInterval(()=>{$('vHz').textContent=pk;if(Date.now()-lastAt<=1000)$('hz').textContent=pk+' Hz';pk=0;},1000);

// ---------- largada ----------
let lightT=[];
function abortLights(){lightT.forEach(clearTimeout);lightT=[];$('ov').classList.remove('show');lt.querySelectorAll('i').forEach(i=>i.classList.remove('on'));}
function largar(){
 if(!ws||ws.readyState!==1){feed('#ff1f1f','Sem conexão com o carro');return;}
 abortLights();$('ov').classList.add('show');$('ovt').textContent='LARGADA';
 [...lt.children].forEach((c,i)=>lightT.push(setTimeout(()=>c.querySelectorAll('i').forEach(x=>x.classList.add('on')),500*(i+1))));
 lightT.push(setTimeout(()=>{lt.querySelectorAll('i').forEach(x=>x.classList.remove('on'));$('ovt').textContent='VAI!';cmd('start');
  radio('Luzes apagadas, vai, vai, vai!','info','larg'+Date.now());lightT.push(setTimeout(abortLights,500));},2800+Math.random()*700));
}
function parar(){abortLights();cmd('stop');}

// ---------- CSV ----------
const csv=()=>'t_ms,bits,pos,erro,pid,pwm_e,pwm_d,vel_ms,vbat,loop_us,falhas,modo,voltas,volta_ms\n'+rows.join('\n');
async function copiar(txt,ok){try{await navigator.clipboard.writeText(txt);feed('#22d3ff',ok);}
 catch(e){const ta=document.createElement('textarea');ta.value=txt;document.body.appendChild(ta);ta.select();try{document.execCommand('copy');feed('#22d3ff',ok);}catch(_){feed('#ff1f1f','Não foi possível copiar');}ta.remove();}}
$('bRec').onclick=()=>{rec=!rec;if(rec)rows=[];$('bRec').textContent=rec?'■ Parar gravação':'● Gravar';$('bRec').classList.toggle('on',rec);feed('#22d3ff',rec?'Gravação iniciada':'Gravação parada: '+rows.length+' linhas');};
$('bDl').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv()],{type:'text/csv'}));a.download='telemetria_'+Date.now()+'.csv';a.click();};
$('bCp').onclick=()=>copiar(csv(),'CSV copiado ('+rows.length+' linhas)');

// ---------- botões ----------
$('bGo').onclick=largar;$('bStop').onclick=parar;$('bAbort').onclick=abortLights;
$('bCal').onclick=()=>{cmd('calib');feed('#ffd60a','Calibrando: deixe o carro sobre a linha');radio('Calibrando. Deixe o carro sobre a linha.','info','cal'+Date.now());};
$('bClr').onclick=()=>cmd('clear');
const aplicar=()=>{SETUP.forEach(([k])=>cmd(k+'='+$(k).value));feed('#22d3ff',`Setup aplicado: Kp ${$('kp').value} · Ki ${$('ki').value} · Kd ${$('kd').value} · base ${$('base').value}`);};
$('bApply').onclick=aplicar;
const salvar=()=>{SETUP.forEach(([k])=>cmd(k+'='+$(k).value));cmd('save');};
$('bSave').onclick=salvar;$('bSave2').onclick=salvar;
$('fs').onchange=e=>cmd('failsafe='+(e.target.checked?1:0));
document.addEventListener('keydown',e=>{if(e.code==='Space'&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)){e.preventDefault();parar();}});

// ---------- mapa de ligações ----------
// Cada fio tem o mesmo nome usado pelo firmware no check de box
const SVGNS='http://www.w3.org/2000/svg';
// Pinos dos canais S1..S8 — a mesma pinagem da Bancada do Bench Labs
const SPIN=['D2','D3','D4','D7','D8','D12','A0','A1'];
const FIOS={};               // nome -> {el, label}
let diagWire={},liveWire={},foco=null,diagFalhas=0;
function montarMapa(){
 const m=$('wmap');let h='';
 const box=(x,y,w,hh,t,sub)=>`<rect class="box" x="${x}" y="${y}" width="${w}" height="${hh}" rx="8"/><text class="bt" x="${x+12}" y="${y+22}">${t}</text>${sub?`<text class="pt" x="${x+12}" y="${y+38}">${sub}</text>`:''}`;
 const pin=(x,y)=>`<circle class="pin" cx="${x}" cy="${y}" r="4"/>`;
 const tx=(x,y,t,a='middle')=>`<text class="pt" x="${x}" y="${y}" text-anchor="${a}">${t}</text>`;
 const fio=(id,d,lbl)=>`<path class="w" id="w_${id}" d="${d}"><title>${lbl}</title></path>`;
 // fios primeiro (ficam por baixo das caixas)
 for(let k=0;k<8;k++){const x=100+k*40;h+=fio('S'+(k+1),`M${x} 104 V216`,`S${k+1} → ${SPIN[k]}`);}
 h+=fio('SVCC','M430 104 V216','VCC do sensor → 3V3');
 h+=fio('SGND','M465 104 V216','GND do sensor → GND');
 const R=[['ENA','D5'],['IN1','A2'],['IN2','A3'],['ENB','D6'],['IN3','A4'],['IN4','A5'],['GNDC','GND']];
 R.forEach(([n,p],i)=>{const y=246+i*20;h+=fio(n,`M500 ${y} H640`,n==='GNDC'?'GND comum Nano ↔ L298N':`${p} → ${n}`);});
 h+=fio('OUTE','M820 236 H842 V168 H866','OUT1/OUT2 → motor esquerdo');
 h+=fio('OUTD','M820 364 H842 V432 H866','OUT3/OUT4 → motor direito');
 h+=fio('V12','M560 462 H700 V392','Bateria + → 12V da L298N');
 h+=fio('VIN','M200 376 V462 H380','Bateria + → VIN do Nano');
 h+=fio('A7','M300 376 V492 H380','Divisor 20k/10k → A7');
 h+=fio('GNDB','M560 492 H760 V392','Bateria − → GND da L298N');
 // caixas
 h+=box(60,24,440,80,'Sensor QRE-8D','8 canais · leitura RC');
 for(let k=0;k<8;k++){h+=pin(100+k*40,104)+tx(100+k*40,96,'S'+(k+1));}
 h+=pin(430,104)+tx(430,96,'VCC')+pin(465,104)+tx(465,96,'GND');
 h+=box(60,216,440,160,'','');h+=`<text class="bt" x="250" y="302" text-anchor="middle">Arduino Nano ESP32</text>`;
 for(let k=0;k<8;k++){h+=pin(100+k*40,216)+tx(100+k*40,232,SPIN[k]);}
 h+=pin(430,216)+tx(430,232,'3V3')+pin(465,216)+tx(465,232,'GND');
 R.forEach(([n,p],i)=>{const y=246+i*20;h+=pin(500,y)+tx(492,y+4,p,'end');});
 h+=pin(200,376)+tx(200,368,'VIN')+pin(300,376)+tx(300,368,'A7');
 h+=box(640,216,180,176,'','');h+=`<text class="bt" x="752" y="300" text-anchor="middle">L298N</text><text class="pt" x="752" y="316" text-anchor="middle">ponte H dupla</text>`;
 R.forEach(([n],i)=>{const y=246+i*20;h+=pin(640,y)+tx(648,y+4,n==='GNDC'?'GND':n,'start');});
 h+=pin(820,236)+tx(812,232,'OUT1/2','end')+pin(820,364)+tx(812,360,'OUT3/4','end');
 h+=pin(700,392)+tx(700,384,'12V')+pin(760,392)+tx(760,384,'GND');
 const mot=(cy,t)=>`<circle class="box" cx="900" cy="${cy}" r="34"/><text class="bt" x="900" y="${cy+5}" text-anchor="middle">M</text><text class="pt" x="900" y="${cy+52}" text-anchor="middle">${t}</text>`;
 h+=mot(168,'motor esquerdo')+mot(432,'motor direito');
 h+=box(380,440,180,66,'Bateria 2S','7,4 V');
 h+=tx(570,456,'+','start')+tx(570,500,'−','start');
 m.innerHTML=h;
 m.querySelectorAll('.w').forEach(p=>{FIOS[p.id.slice(2)]=p;});
 FIOS.GNDB&&(FIOS.GNDB.dataset.alias='V12');
}
const NOME_FIO={S1:'S1 (D2)',S2:'S2 (D3)',S3:'S3 (D4)',S4:'S4 (D7)',S5:'S5 (D8)',S6:'S6 (D12)',S7:'S7 (A0)',S8:'S8 (A1)',SVCC:'VCC do sensor',SGND:'GND do sensor',
 ENA:'ENA (D5)',IN1:'IN1 (A2)',IN2:'IN2 (A3)',ENB:'ENB (D6)',IN3:'IN3 (A4)',IN4:'IN4 (A5)',GNDC:'GND comum',OUTE:'fio do motor esq',OUTD:'fio do motor dir',V12:'12V / GND da bateria',VIN:'VIN',A7:'A7 (bateria)'};
function pintarMapa(){
 const sus=[];
 for(const [id,el] of Object.entries(FIOS)){
  const k=el.dataset.alias||id;const st=liveWire[k]||diagWire[k]||'';
  el.setAttribute('class','w'+(st?' '+st:'')+(foco&&foco.includes(k)?' focus':''));
  if(st==='sus'&&!el.dataset.alias)sus.push(NOME_FIO[k]||k);
 }
 $('wmTxt').textContent=sus.length?'suspeito: '+sus.join(', '):'nenhum fio suspeito';
 $('wmTxt').className=sus.length?'redt':'';
}
function liveWires(d){
 const lw={};
 const marca=(mask,st)=>{for(let i=0;i<8;i++)if(mask>>i&1)lw['S'+(i+1)]=st;};
 marca(d.mc||0,'warn');marca(d.sx||0,'sus');
 if(d.f&2048)lw.V12='warn';
 const k=JSON.stringify(lw);if(k!==liveWire._k){liveWire=lw;liveWire._k=k;pintarMapa();}
}

// ---------- check de box ----------
const NIV=[['ok','✓'],['warn','!'],['fail','✕']];
function renderDiag(d){
 lastDiag=d;diagWire={};diagFalhas=0;
 // tudo que foi testado sem problema fica verde
 Object.keys(FIOS).forEach(k=>{diagWire[k]='good';});
 const ul=$('ckList');ul.innerHTML='';
 d.itens.forEach(([n,t,f])=>{
  const li=document.createElement('li');li.dataset.f=f||'';
  const b=document.createElement('b');b.className=NIV[n][0];b.textContent=NIV[n][1];
  const sp=document.createElement('span');sp.textContent=t;
  if(f)f.split(',').forEach(x=>{const c=document.createElement('code');c.textContent=x;sp.appendChild(c);});
  li.append(b,sp);ul.appendChild(li);
  if(f&&n>0)f.split(',').forEach(x=>{if(diagWire[x]!=='sus')diagWire[x]=n===2?'sus':'warn';});
  if(n===2)diagFalhas++;
 });
 // um teste que parou cedo não verificou o resto: volta para neutro
 if(d.itens.some(i=>i[0]===2&&/^(Os 8|Linha não|Perdeu|Nenhum motor)/.test(i[1])))Object.keys(diagWire).forEach(k=>{if(diagWire[k]==='good')diagWire[k]='';});
 $('ckCor').textContent=d.correcao&&d.correcao!=='nenhuma'?'Correção aplicada e salva: '+d.correcao:'Nenhuma correção de fiação foi necessária.';
 foco=null;pintarMapa();
 const pior=Math.max(0,...d.itens.map(i=>i[0]));
 feed(['#00d26a','#ffd60a','#ff1f1f'][pior],'Check de box: '+['tudo certo','com avisos','com falhas'][pior]);
 const nf=d.itens.filter(i=>i[0]===2),nw=d.itens.filter(i=>i[0]===1);
 if(pior===2){const f=nf[0];const fio=f[2]?f[2].split(',')[0]:'';
  radio('Check de box com falha. '+f[1].split(':')[0]+'.'+(fio?' Verifique o fio '+(NOME_FIO[fio]||fio).replace(/[()]/g,'')+'.':''),'crit','ck'+Date.now());}
 else if(pior===1)radio(`Check de box concluído com ${nw.length} aviso${nw.length>1?'s':''}. `+(d.correcao&&d.correcao!=='nenhuma'?'Correção aplicada.':''),'info','ck'+Date.now());
 else radio('Check de box concluído. Tudo certo, carro pronto.','info','ck'+Date.now());
 renderPerfil();
}
$('ckList').addEventListener('click',e=>{
 const li=e.target.closest('li');if(!li||!li.dataset.f)return;
 const f=li.dataset.f.split(',');const same=foco&&foco.join()===f.join();
 foco=same?null:f;$('ckList').querySelectorAll('li').forEach(x=>x.classList.toggle('sel',!same&&x===li));pintarMapa();
});
function renderWire(){
 const c=lastCfg;if(!c)return;
 const it=[['Motor esq invertido',c.ie],['Motor dir invertido',c.id],['Sensor invertido',c.is]];
 $('wire').innerHTML='';
 it.forEach(([t,v])=>{const s=document.createElement('span');s.className=v?'on':'';s.textContent=t+': '+(v?'sim':'não');$('wire').appendChild(s);});
 const z=document.createElement('span');z.textContent=`Zona morta: esq ${c.ze} · dir ${c.zd}`;$('wire').appendChild(z);
}
function perfil(){
 if(!lastCfg)return null;const c=lastCfg;
 return{tipo:'curumim-perfil',versao:1,ze:c.ze,zd:c.zd,ie:c.ie,id:c.id,is:c.is,
  ruido:lastDiag?lastDiag.ruido:null,mmpwm:c.mmpwm,bitola:c.bitola,kp:c.kp,ki:c.ki,kd:c.kd,base:c.base,max:c.max};
}
function renderPerfil(){const p=perfil();if(p)$('perfil').textContent=JSON.stringify(p,null,1);}
function perguntar(){
 $('ovQ').classList.add('show');
 const h=window.SIM&&SIM.verdadeFrente?SIM.verdadeFrente():null;
 $('qHint').textContent=h==null?'':'No simulador, o carro andou para '+(h?'a FRENTE':'TRÁS')+'.';
 radio('O carro andou para a frente? Responda na tela.','info','perg'+Date.now());
}
$('qSim').onclick=()=>{cmd('frente=1');$('ovQ').classList.remove('show');feed('#22d3ff','Resposta: andou para a frente');};
$('qNao').onclick=()=>{cmd('frente=0');$('ovQ').classList.remove('show');feed('#22d3ff','Resposta: andou para trás');};
$('bCheck').onclick=()=>{
 if(cur&&cur.m!==0){feed('#ff1f1f','Pare o carro antes do check de box');return;}
 lastDiag=null;diagWire={};foco=null;pintarMapa();
 $('ckList').innerHTML='<li data-f=""><b class="warn">…</b><span>Testando: não toque no carro.</span></li>';$('ckCor').textContent='';cmd('check');};

// ---------- assinatura da corrida ----------
const AJ=15000;
function coletaAssin(d,v){
 if(!assin)return;
 if(d.m!==1){if(assin.n>75)fimAssin();else{assin=null;$('assin').innerHTML='<p class="note">Medição cancelada: o carro parou.</p>';}return;}
 if(assin.t0==null)assin.t0=d.t;
 const a=assin;a.n++;a.e2+=d.e*d.e;a.u2+=d.u*d.u;a.v+=Math.abs(v)/1000;
 const mx=Number(lastCfg?lastCfg.max:230)-1;if(Math.abs(d.pl)>=mx||Math.abs(d.pr)>=mx)a.sat++;
 if(d.f&1)a.lost++;
 const s=d.e>200?1:d.e<-200?-1:0;if(s&&a.sg&&s!==a.sg)a.cruz++;if(s)a.sg=s;
 a.dur=d.t-a.t0;$('assin').innerHTML=`<p class="note">Medindo… ${(a.dur/1000).toFixed(1)} s</p>`;
 if(a.dur>=AJ)fimAssin();
}
function fimAssin(){
 const a=assin;assin=null;const s=Math.max(a.dur/1000,0.1);
 ultAssin={tipo:'curumim-assinatura',duracao_s:+s.toFixed(1),setup:{kp:lastCfg&&lastCfg.kp,kd:lastCfg&&lastCfg.kd,base:lastCfg&&lastCfg.base},
  erro_rms:Math.round(Math.sqrt(a.e2/a.n)),oscilacao_hz:+(a.cruz/2/s).toFixed(2),pid_rms:+Math.sqrt(a.u2/a.n).toFixed(1),
  saturacao_pct:+(a.sat*100/a.n).toFixed(1),vel_media_ms:+(a.v/a.n).toFixed(3),linha_perdida_pct:+(a.lost*100/a.n).toFixed(1)};
 mostrarAssin();feed('#22d3ff','Assinatura medida');
}
const MET=[['erro_rms','Erro RMS',''],['oscilacao_hz','Oscilação','Hz'],['pid_rms','PID RMS',''],['saturacao_pct','PWM saturado','%'],['vel_media_ms','Velocidade média','m/s'],['linha_perdida_pct','Linha perdida','%']];
function mostrarAssin(){
 const a=ultAssin;if(!a)return;
 $('assin').innerHTML='<table class="t num">'+MET.map(([k,l,u])=>`<tr><td>${l}</td><td>${esc(a[k])} ${u}</td></tr>`).join('')+'</table>';
 if(window.SIM)comparar();
}
$('bAssin').onclick=()=>{if(!cur||cur.m!==1){feed('#ffd60a','Largue o carro antes de medir a assinatura');return;}
 assin={n:0,e2:0,u2:0,v:0,sat:0,lost:0,cruz:0,sg:0,t0:null,dur:0};$('assin').innerHTML='<p class="note">Medindo…</p>';};
$('bPerfil').onclick=()=>{const p=perfil();if(p)copiar(JSON.stringify(p),'Perfil copiado');};
$('bAssinCp').onclick=()=>{if(ultAssin)copiar(JSON.stringify(ultAssin),'Assinatura copiada');else feed('#ffd60a','Meça a assinatura primeiro');};

// ---------- rádio da equipe ----------
const RADIO={on:false,modo:2,fila:[],falando:false,ultimo:{},voz:null,ac:null};
try{RADIO.on=localStorage.getItem('radio')==='1';RADIO.modo=+(localStorage.getItem('radioModo')||2);}catch(e){}
$('rMode').value=RADIO.modo;
function escolherVoz(){
 if(!('speechSynthesis' in window))return;
 const vs=speechSynthesis.getVoices();
 RADIO.voz=vs.find(v=>/pt-BR/i.test(v.lang)&&/google|luciana|francisca|antonio|daniel/i.test(v.name))||vs.find(v=>/pt-BR/i.test(v.lang))||vs.find(v=>/^pt/i.test(v.lang))||null;
}
if('speechSynthesis' in window){escolherVoz();speechSynthesis.onvoiceschanged=escolherVoz;}
function chiado(dur){
 try{
  const ac=RADIO.ac||(RADIO.ac=new (window.AudioContext||window.webkitAudioContext)());
  if(ac.state==='suspended')ac.resume();
  const n=ac.sampleRate*dur,buf=ac.createBuffer(1,n,ac.sampleRate),d=buf.getChannelData(0);
  for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*(1-i/n);
  const src=ac.createBufferSource();src.buffer=buf;
  const bp=ac.createBiquadFilter();bp.type='bandpass';bp.frequency.value=1800;bp.Q.value=1.2;
  const g=ac.createGain();g.gain.value=0.18;src.connect(bp).connect(g).connect(ac.destination);src.start();
  const o=ac.createOscillator(),og=ac.createGain();o.frequency.value=1250;og.gain.setValueAtTime(0.08,ac.currentTime);og.gain.exponentialRampToValueAtTime(0.001,ac.currentTime+0.06);
  o.connect(og).connect(ac.destination);o.start();o.stop(ac.currentTime+0.07);
 }catch(e){}
}
function mostrarRadio(txt,tipo){const r=$('radio');r.className='radio show '+tipo;$('rTxt').textContent=txt;
 $('rTo').textContent=tipo==='crit'?'ALERTA':tipo==='best'?'CRONOMETRAGEM':'ENGENHEIRO';clearTimeout(RADIO.tHide);}
function esconderRadio(){RADIO.tHide=setTimeout(()=>$('radio').classList.remove('show'),1800);}
function proxima(){
 if(RADIO.falando||!RADIO.fila.length)return;
 const m=RADIO.fila.shift();RADIO.falando=true;
 mostrarRadio(m.txt,m.tipo);chiado(0.18);
 const fim=()=>{chiado(0.12);RADIO.falando=false;esconderRadio();setTimeout(proxima,350);};
 if(!('speechSynthesis' in window)){setTimeout(fim,2500);return;}
 setTimeout(()=>{
  const u=new SpeechSynthesisUtterance(m.fala||m.txt);u.lang='pt-BR';if(RADIO.voz)u.voice=RADIO.voz;
  u.rate=m.tipo==='crit'?1.15:1.05;u.onend=fim;u.onerror=fim;RADIO.u=u;speechSynthesis.speak(u);
  setTimeout(()=>{if(RADIO.falando&&RADIO.u===u)speechSynthesis.cancel();},9000);
 },220);
}
function radio(txt,tipo='info',chave=txt,fala){
 if(!RADIO.on)return;if(tipo!=='crit'&&RADIO.modo<2)return;
 const ag=Date.now();if(RADIO.ultimo[chave]&&ag-RADIO.ultimo[chave]<8000)return;RADIO.ultimo[chave]=ag;
 const m={txt,tipo,fala};
 if(tipo==='crit'){RADIO.fila=RADIO.fila.filter(x=>x.tipo==='crit');RADIO.fila.unshift(m);if(RADIO.falando&&'speechSynthesis' in window)speechSynthesis.cancel();}
 else{if(RADIO.fila.length>3)RADIO.fila.splice(1,RADIO.fila.length-3);RADIO.fila.push(m);}
 proxima();
}
const falaTempo=ms=>{const s=ms/1000,m=Math.floor(s/60),r=s-m*60;const t=r.toFixed(1).replace('.',' vírgula ');return m?`${m} minuto${m>1?'s':''} e ${t}`:t;};
const canal=mask=>{for(let i=0;i<8;i++)if(mask>>i&1)return 'S '+(i+1)+', pino '+SPIN[i].replace(/(\D)(\d)/,'$1 $2');return '';};
const FALAS=[d=>['Linha perdida! Procurando a linha.','crit'],d=>['Todos os sensores no preto. O carro foi levantado?','crit'],
 d=>['Calibração reprovada. Verifique os sensores.','crit'],d=>['Laço de controle atrasado.','info'],d=>['Bateria baixa. Box, box!','crit'],
 d=>['Motor esquerdo travado!','crit'],d=>['Motor direito travado!','crit'],d=>['Perdemos o link com o carro.','crit'],
 d=>['Ruído na leitura do sensor.','info'],d=>[`Mau contato no sensor, ${canal(d.mc||0)}.`,'crit'],
 d=>[`Fio solto no sensor, ${canal(d.sx||0)}.`,'crit'],d=>['Bateria instável. Verifique o conector.','crit']];
function radioFalha(i,d){const [t,tp]=FALAS[i](d);radio(t.replace(/S (\d), pino (\w) (\d+)/,'S$1 · $2$3'),tp,'f'+i,t);}
function botaoRadio(){const b=$('bRadio');b.classList.toggle('on',RADIO.on);b.textContent=RADIO.on?'🔊 Rádio':'🔈 Rádio';}
$('bRadio').onclick=()=>{
 RADIO.on=!RADIO.on;try{localStorage.setItem('radio',RADIO.on?'1':'0');}catch(e){}
 botaoRadio();
 if(RADIO.on){chiado(0.05);radio('Rádio ligado. Estamos te ouvindo.','info','on'+Date.now());}
 else if('speechSynthesis' in window){speechSynthesis.cancel();RADIO.fila=[];RADIO.falando=false;$('radio').classList.remove('show');}
};
$('rMode').onchange=e=>{RADIO.modo=+e.target.value;try{localStorage.setItem('radioModo',RADIO.modo);}catch(_){}};
$('bRTest').onclick=()=>{if(!RADIO.on)$('bRadio').click();radio('Box, box! Teste de rádio, um, dois, três.','crit','teste'+Date.now());};
botaoRadio();

// ---------- só no simulador: gêmeo digital e oficina de defeitos ----------
let realAssin=null;
function comparar(){
 const box=$('cmpBox');if(!box)return;
 if(!realAssin||!ultAssin){box.innerHTML='<p class="note">Cole a assinatura do carro real e meça a do simulador com o mesmo setup.</p>';return;}
 let soma=0,k=0;
 const rows=MET.map(([m,l,u])=>{const r=+realAssin[m],si=+ultAssin[m];const base=Math.max(Math.abs(r),m==='saturacao_pct'||m==='linha_perdida_pct'?5:m==='oscilacao_hz'?0.3:1e-3);
  const df=(si-r)/base;soma+=Math.min(1,Math.abs(df));k++;
  return`<tr><td>${l}</td><td>${esc(r)} ${u}</td><td>${esc(si)} ${u}</td><td class="${Math.abs(df)<.15?'grn':Math.abs(df)<.35?'yel':'redt'}">${df>=0?'+':''}${(df*100).toFixed(0)}%</td></tr>`;}).join('');
 const nota=Math.round(100*(1-soma/k));
 const ss=realAssin.setup||{},sm=ultAssin.setup||{};
 const aviso=(ss.kp!=null&&(ss.kp!=sm.kp||ss.kd!=sm.kd||ss.base!=sm.base))?'<p class="note yel">O setup (Kp/Kd/base) do real e do simulado é diferente. Use o mesmo para comparar.</p>':'';
 box.innerHTML=`<div class="row"><span class="nota num ${nota>=85?'grn':nota>=65?'yel':'redt'}">${nota}</span><span class="note">aderência simulador × real (0–100)</span></div>${aviso}
 <table class="t num"><tr><th>Métrica</th><th>Real</th><th>Simulado</th><th>Diferença</th></tr>${rows}</table>`;
}
if(window.SIM){
 $('sub').textContent='Pit wall · DEMO SIMULADA';$('tabOf').hidden=false;$('bDl').hidden=true;
 const P=SIM.PHY;
 const SL=[['K','Velocidade por PWM (mm/s)',0.8,4,0.05],['tau','Inércia do motor τ (s)',0.01,0.25,0.005],['L','Sensor à frente do eixo (mm)',20,120,1],
  ['W','Bitola (mm)',60,160,1],['gE','Ganho motor esq',0.7,1.3,0.01],['gD','Ganho motor dir',0.7,1.3,0.01],['zmE','Zona morta física esq',0,120,1],['zmD','Zona morta física dir',0,120,1]];
 const tw=$('twin');tw.hidden=false;
 tw.innerHTML=`<div class="ph"><h2>Calibrar o simulador com o carro real</h2><em>só no simulador</em></div>
 <div class="grp" style="gap:12px 16px">
  <label class="fld"><span>1. Cole o perfil do carro real</span><textarea class="code" id="pReal" placeholder='{"tipo":"curumim-perfil",...}'></textarea></label>
  <label class="fld"><span>2. Cole a assinatura do carro real</span><textarea class="code" id="aReal" placeholder='{"tipo":"curumim-assinatura",...}'></textarea></label>
 </div>
 <div class="row"><button class="btn pri" id="bAplP">Aplicar perfil ao simulador</button><button class="btn" id="bAplA">Usar assinatura como referência</button></div>
 <p class="sub">3. AJUSTE A FÍSICA ATÉ A NOTA SUBIR (depois meça 15 s de novo)</p>
 <div class="sl">${SL.map(([k,l,a,b,st])=>`<div><label for="sl_${k}">${l}<span class="num" id="sv_${k}">${P[k]}</span></label><input type="range" id="sl_${k}" min="${a}" max="${b}" step="${st}" value="${P[k]}"></div>`).join('')}</div>
 <div id="cmpBox"></div>`;
 SL.forEach(([k])=>{$('sl_'+k).oninput=e=>{P[k]=parseFloat(e.target.value);$('sv_'+k).textContent=P[k];};});
 const ler=(id,tipo)=>{try{const o=JSON.parse($(id).value);if(o.tipo!==tipo)throw 0;return o;}catch(e){feed('#ff1f1f','JSON inválido: cole o texto copiado do painel do carro real');return null;}};
 $('bAplP').onclick=()=>{const p=ler('pReal','curumim-perfil');if(!p)return;SIM.aplicarPerfil(p);
  ['K','W','zmE','zmD'].forEach(k=>{$('sl_'+k).value=P[k];$('sv_'+k).textContent=P[k];});
  if(p.kp!=null)SETUP.forEach(([k])=>{if(p[k]!=null){$(k).value=p[k];cmd(k+'='+p[k]);}});
  feed('#22d3ff','Perfil real aplicado: zona morta, ruído, fiação e setup');};
 $('bAplA').onclick=()=>{const a=ler('aReal','curumim-assinatura');if(!a)return;realAssin=a;comparar();feed('#22d3ff','Assinatura real carregada');};
 comparar();

 // Oficina: soltar fios um a um
 const GR=[['Sensor QRE-8D',['S1','S2','S3','S4','S5','S6','S7','S8','SVCC','SGND']],
  ['Nano → L298N',['ENA','IN1','IN2','ENB','IN3','IN4','GNDC']],
  ['Motores e alimentação',['OUTE','OUTD','V12','A7']]];
 const MONT=[['invA','Polaridade do motor esq invertida'],['invB','Polaridade do motor dir invertida'],['troca','Motores trocados esq/dir'],['sensInv','Sensor montado ao contrário'],['bat','Conector da bateria com mau contato']];
 $('v-oficina').innerHTML=`
 <div class="pn c8"><div class="ph"><h2>Soltar fios</h2><em>marque, vá ao Diagnóstico e rode o check de box</em></div>
  ${GR.map(([g,fs])=>`<p class="sub">${g.toUpperCase()}</p><div class="grp">${fs.map(f=>`<label class="sw"><input type="checkbox" data-fio="${f}">${NOME_FIO[f]||f}</label>`).join('')}</div>`).join('')}
 </div>
 <div class="pn c4"><div class="ph"><h2>Montagem</h2></div>
  ${MONT.map(([k,t])=>`<label class="sw"><input type="checkbox" data-hw="${k}">${t}</label>`).join('')}
  <label class="fld"><span>Mau contato (intermitente) no canal</span><select class="sel" id="ofMau"><option value="-1">nenhum</option>${[1,2,3,4,5,6,7,8].map(i=>`<option value="${i-1}">S${i} (D${i+1})</option>`).join('')}</select></label>
  <div class="row"><button class="btn" id="ofReset">Consertar tudo</button><button class="btn wrn" id="ofCheck">Ir para o check de box</button></div>
 </div>
 <div class="pn c12"><div class="ph"><h2>Na pista</h2><em>com o carro correndo</em></div>
  <div class="row"><button class="btn" onclick="SIM.tirar()">Empurrar para fora da linha</button><button class="btn" onclick="SIM.levantar()">Levantar o carro</button><button class="btn" onclick="SIM.atraso()">Travada no laço</button><button class="btn" onclick="SIM.cortarLink()">Cortar o Wi-Fi 2,5 s</button></div>
 </div>`;
 const of=$('v-oficina');
 of.addEventListener('change',e=>{const t=e.target;
  if(t.dataset.fio){t.checked?SIM.HW.fios.add(t.dataset.fio):SIM.HW.fios.delete(t.dataset.fio);feed('#ffd60a',(t.checked?'Oficina: soltou ':'Oficina: religou ')+(NOME_FIO[t.dataset.fio]||t.dataset.fio));}
  else if(t.dataset.hw){SIM.HW[t.dataset.hw]=t.checked;}
  else if(t.id==='ofMau'){SIM.HW.mau=+t.value;}});
 $('ofReset').onclick=()=>{SIM.HW.fios.clear();MONT.forEach(([k])=>SIM.HW[k]=false);SIM.HW.mau=-1;of.querySelectorAll('input').forEach(i=>i.checked=false);$('ofMau').value='-1';feed('#00d26a','Oficina: tudo consertado');};
 $('ofCheck').onclick=()=>{location.hash='#diagnostico';};
}

montarMapa();pintarMapa();rota();
setInterval(()=>cmd('hb'),300);
renderLaps();connect();frame();
}
</script>
</body></html>
)HTML";
