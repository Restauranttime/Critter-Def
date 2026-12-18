// Gestaltung „Expeditions-Feldbuch 1912“: dunkles Leder, Papier, Messing. Alles ohne Netz.
const PAPER_NOISE = `url("data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="220" height="220"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="3" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 .35  0 0 0 0 .25  0 0 0 0 .12  0 0 0 .16 0"/></filter><rect width="100%" height="100%" filter="url(#n)"/></svg>')}")`;
const LEATHER_NOISE = `url("data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="260" height="260"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".55" numOctaves="4" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .5 0"/></filter><rect width="100%" height="100%" filter="url(#n)"/></svg>')}")`;

export const CSS = `
:root{
  --leder:#21170f; --leder2:#2e2015; --leder3:#3c2a1b; --papier:#efe2c4; --papier2:#e4d2ab; --tinte:#2a1c0f; --tinte2:#5a4630;
  --messing:#c8a14a; --messing2:#e9cf86; --messing3:#8a6a2a; --rot:#b8402f; --gruen:#5d7a3a; --blau:#3f7fb8;
  --sl:env(safe-area-inset-left,0px); --sr:env(safe-area-inset-right,0px); --st:env(safe-area-inset-top,0px); --sb:env(safe-area-inset-bottom,0px);
  --bs:1; --serif:'Iowan Old Style','Palatino Linotype',Palatino,Georgia,serif; --sans:-apple-system,'SF Pro Text',system-ui,'Segoe UI',Roboto,sans-serif;
}
#ui,#ui *{box-sizing:border-box}
#ui{position:fixed;inset:0;pointer-events:none;font-family:var(--sans);color:#f4ead4;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;z-index:10;overflow:hidden;font-size:14px}
#ui .ico{display:inline-flex;align-items:center;justify-content:center;line-height:0}
:where(#ui button){font:inherit;color:inherit;border:0;background:none;padding:0;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
.hud{position:absolute;inset:0;transition:opacity .3s}
.hud.off{opacity:0;pointer-events:none}
.hud.off *{pointer-events:none!important}
.ts{text-shadow:0 1px 2px rgba(0,0,0,.85),0 0 8px rgba(0,0,0,.35)}

/* Werte oben links */
.leftcol{position:absolute;left:calc(12px + var(--sl));top:calc(10px + var(--st));display:flex;flex-direction:column;gap:9px}
.stats{display:flex;gap:10px;align-items:flex-start}
.lvl{position:relative;width:42px;height:42px;border-radius:50%;display:grid;place-items:center;font:700 15px var(--serif);color:var(--messing2);
  background:radial-gradient(circle at 40% 35%,#4a3522,#1a120b 70%);box-shadow:0 2px 6px rgba(0,0,0,.6),inset 0 0 0 2px rgba(200,161,74,.35)}
.lvl svg{position:absolute;inset:-3px;width:48px;height:48px;transform:rotate(-90deg)}
.lvl .pts{position:absolute;right:-5px;top:-5px;min-width:17px;height:17px;border-radius:9px;background:var(--messing);color:var(--leder);font:800 11px var(--sans);display:grid;place-items:center;padding:0 4px;box-shadow:0 1px 3px #000}
.bars{display:flex;flex-direction:column;gap:5px;padding-top:2px}
.bar{display:flex;align-items:center;gap:6px;height:12px}
.bar .ico{width:14px;opacity:.95}
.bar .tr{position:relative;width:118px;height:7px;border-radius:4px;background:rgba(10,7,4,.55);box-shadow:inset 0 0 0 1px rgba(255,240,210,.12),0 1px 3px rgba(0,0,0,.5);overflow:hidden}
.bar .fi{position:absolute;inset:0;transform-origin:left;border-radius:4px;transition:transform .25s}
.bar .gh{position:absolute;inset:0;transform-origin:left;background:rgba(255,255,255,.35);border-radius:4px;transition:transform .9s .3s}
.bar.low .fi{animation:puls 1s infinite}
.bar.hide{display:none}
@keyframes puls{50%{opacity:.45}}
.f-hp{background:linear-gradient(90deg,#8e2a22,#d0503f)} .f-st{background:linear-gradient(90deg,#9c7a2a,#e2c25a)}
.f-fo{background:linear-gradient(90deg,#94582a,#d59048)} .f-wa{background:linear-gradient(90deg,#2b5f93,#5aa6e0)}
.f-ox{background:linear-gradient(90deg,#3d8aa0,#8fd8e8)} .f-to{background:linear-gradient(90deg,#4b3474,#9a74d6)}
.f-we{background:linear-gradient(90deg,#5d5a52,#a8a090)}
.chips{display:flex;gap:6px;margin-top:3px}
.chip{display:inline-flex;align-items:center;gap:3px;font-size:11.5px;padding:1px 7px 1px 4px;border-radius:10px;background:rgba(15,10,6,.5);box-shadow:inset 0 0 0 1px rgba(255,240,210,.1)}
.chip.warn{color:#ffd08a} .chip.bad{color:#ff9b86}
.chip .ico svg{width:13px;height:13px}

/* Kompass und Uhr */
.compass{position:absolute;left:50%;top:calc(8px + var(--st));transform:translateX(-50%);width:250px;height:26px;overflow:hidden;
  -webkit-mask-image:linear-gradient(90deg,transparent,#000 22%,#000 78%,transparent);mask-image:linear-gradient(90deg,transparent,#000 22%,#000 78%,transparent)}
.compass .strip{position:absolute;top:0;left:0;height:26px;white-space:nowrap;will-change:transform}
.compass .strip span{position:absolute;top:2px;width:30px;margin-left:-15px;text-align:center;font:600 12px var(--serif);color:rgba(244,234,212,.85)}
.compass .strip span.big{font:700 15px var(--serif);top:0;color:var(--messing2)}
.compass .strip i{position:absolute;top:18px;width:1px;height:6px;background:rgba(244,234,212,.5)}
.compass .strip b{position:absolute;top:17px;width:8px;height:8px;margin-left:-4px;border-radius:50%}
.compass:after{content:'';position:absolute;left:50%;top:0;width:2px;height:26px;margin-left:-1px;background:linear-gradient(var(--messing2),transparent)}
.clock{position:absolute;left:50%;top:calc(34px + var(--st));transform:translateX(-50%);font-size:12px;display:flex;gap:8px;align-items:center;white-space:nowrap;opacity:.92}
.clock .ico svg{width:14px;height:14px}
.goal{position:relative;max-width:250px;font-size:12px;display:flex;gap:6px;align-items:flex-start;opacity:.95;transition:opacity .4s}
.goal .box{flex:none;width:12px;height:12px;margin-top:2px;border:1.5px solid var(--messing);border-radius:2px}
.goal.done .box{background:var(--messing)}
.goal small{display:block;color:var(--messing2);font-size:10px;letter-spacing:.08em;text-transform:uppercase}

/* Knöpfe oben rechts */
.topbtns{position:absolute;right:calc(10px + var(--sr));top:calc(8px + var(--st));display:flex;gap:8px;pointer-events:auto}
.rbtn{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;background:radial-gradient(circle at 45% 35%,rgba(70,52,34,.78),rgba(20,14,9,.78));
  box-shadow:0 2px 6px rgba(0,0,0,.5),inset 0 0 0 1.5px rgba(200,161,74,.45);color:#f4ead4;pointer-events:auto;position:relative}
.rbtn:active,.rbtn.on{background:radial-gradient(circle at 45% 35%,rgba(200,161,74,.9),rgba(120,90,30,.9));color:var(--leder)}
.rbtn .badge{position:absolute;right:-3px;top:-3px;min-width:16px;height:16px;border-radius:8px;background:var(--rot);color:#fff;font:700 10px var(--sans);display:grid;place-items:center;padding:0 4px}
.saved{position:absolute;right:calc(14px + var(--sr));top:calc(58px + var(--st));font-size:11px;opacity:0;transition:opacity .5s;display:flex;gap:4px;align-items:center;color:var(--messing2)}
.saved.on{opacity:.9}
.fps{position:absolute;right:calc(170px + var(--sr));top:calc(12px + var(--st));font:11px ui-monospace,monospace;opacity:.75}

/* Aktionsknöpfe */
.act{position:absolute;pointer-events:auto;border-radius:50%;display:grid;place-items:center;
  background:radial-gradient(circle at 45% 35%,rgba(64,47,31,.62),rgba(16,11,7,.62));box-shadow:0 3px 10px rgba(0,0,0,.45),inset 0 0 0 1.5px rgba(232,207,134,.38);
  color:#f6ecd6;touch-action:none;transform:scale(var(--bs));transform-origin:center;transition:background .12s,opacity .2s}
.act.dn,.act.on{background:radial-gradient(circle at 45% 35%,rgba(222,186,96,.92),rgba(140,104,38,.92));color:#24180c}
.act.big{width:80px;height:80px} .act.mid{width:62px;height:62px} .act.sm{width:50px;height:50px} .act.xs{width:42px;height:42px}
.act.big .ico svg{width:36px;height:36px} .act.mid .ico svg{width:28px;height:28px} .act.sm .ico svg{width:23px;height:23px} .act.xs .ico svg{width:20px;height:20px}
.act .lbl{position:absolute;bottom:-15px;left:50%;transform:translateX(-50%);font-size:9.5px;letter-spacing:.04em;white-space:nowrap;opacity:.85;text-shadow:0 1px 2px #000}
.act.hide{display:none}
.act.dim{opacity:.45}
.act .cnt{position:absolute;right:2px;bottom:2px;font:700 10px var(--sans);background:rgba(0,0,0,.55);border-radius:6px;padding:0 4px}
.edit .act{outline:2px dashed var(--messing2);outline-offset:3px;display:grid!important;opacity:1!important}

/* Schnellleiste */
.hotbar{position:absolute;left:calc(50% - 34px);bottom:calc(6px + var(--sb));transform:translateX(-50%);display:flex;gap:4px;pointer-events:auto;padding:5px;border-radius:14px;
  background:linear-gradient(rgba(20,14,9,.35),rgba(20,14,9,.6));box-shadow:inset 0 0 0 1px rgba(232,207,134,.15)}
.hs{position:relative;width:46px;height:46px;border-radius:10px;background:rgba(239,226,196,.1);box-shadow:inset 0 0 0 1px rgba(239,226,196,.18);display:grid;place-items:center}
.hs.on{background:rgba(200,161,74,.32);box-shadow:inset 0 0 0 2px var(--messing2),0 0 12px rgba(232,207,134,.35)}
.hs .k{position:absolute;left:4px;top:2px;font:600 9px var(--sans);opacity:.6}
.hs .n{position:absolute;right:4px;bottom:2px;font:700 11px var(--sans);text-shadow:0 1px 2px #000}
.hs .du{position:absolute;left:5px;right:5px;bottom:3px;height:3px;border-radius:2px;background:rgba(0,0,0,.5);overflow:hidden}
.hs .du i{display:block;height:100%;background:#9fd36a}
.hs .iic{width:34px;height:34px}
.hs.empty .iic{opacity:.3}
.iic{width:40px;height:40px;object-fit:contain;pointer-events:none;filter:drop-shadow(0 1px 1px rgba(0,0,0,.5))}
.iic-fb{display:grid;place-items:center;border-radius:8px;font:700 14px var(--serif);color:#f8eed8;box-shadow:inset 0 0 0 1px rgba(255,255,255,.18),inset 0 -6px 10px rgba(0,0,0,.25);text-transform:uppercase}

/* Stick */
.stick{position:absolute;width:124px;height:124px;margin:-62px 0 0 -62px;border-radius:50%;pointer-events:none;opacity:.0;transition:opacity .15s;
  background:radial-gradient(circle,rgba(20,14,9,.15) 55%,rgba(20,14,9,.32));box-shadow:inset 0 0 0 1.5px rgba(232,207,134,.35)}
.stick.on,.stick.idle{opacity:1} .stick.idle{opacity:.35}
.stick .knob{position:absolute;left:50%;top:50%;width:52px;height:52px;margin:-26px 0 0 -26px;border-radius:50%;background:radial-gradient(circle at 45% 35%,rgba(232,207,134,.85),rgba(140,104,38,.85));box-shadow:0 2px 8px rgba(0,0,0,.5)}
.stick.run .knob{background:radial-gradient(circle at 45% 35%,#ffe9a8,#c89a3a)}
.autorun{position:absolute;left:calc(24px + var(--sl));bottom:calc(150px + var(--sb));font-size:11px;padding:3px 9px;border-radius:10px;background:rgba(200,161,74,.85);color:var(--leder);font-weight:700;display:none}
.autorun.on{display:block}

/* Fadenkreuz, Treffer */
.cross{position:absolute;left:50%;top:50%;width:26px;height:26px;margin:-13px 0 0 -13px;pointer-events:none;transition:transform .12s,opacity .2s}
.cross:before{content:'';position:absolute;left:50%;top:50%;width:4px;height:4px;margin:-2px 0 0 -2px;border-radius:50%;background:#fff;box-shadow:0 0 3px #000}
.cross.aim:after{content:'';position:absolute;inset:2px;border-radius:50%;border:1.5px solid rgba(255,255,255,.85);box-shadow:0 0 3px #000}
.cross.hide{opacity:0}
.cross.tgt:before{background:#ffcf6a}
.hitm{position:absolute;left:50%;top:50%;width:30px;height:30px;margin:-15px 0 0 -15px;opacity:0;pointer-events:none}
.hitm.on{animation:hit .28s ease-out}
.hitm:before,.hitm:after{content:'';position:absolute;left:50%;top:0;width:2px;height:100%;margin-left:-1px;background:linear-gradient(#fff 0 30%,transparent 30% 70%,#fff 70%);box-shadow:0 0 2px #000}
.hitm:before{transform:rotate(45deg)} .hitm:after{transform:rotate(-45deg)}
.hitm.ko:before,.hitm.ko:after{background:linear-gradient(#b693ff 0 30%,transparent 30% 70%,#b693ff 70%)}
@keyframes hit{0%{opacity:1;transform:scale(.7)}100%{opacity:0;transform:scale(1.25)}}
.scope{position:absolute;inset:0;pointer-events:none;display:none;background:radial-gradient(circle at 50% 50%,transparent 0 31vh,rgba(0,0,0,.92) 31.4vh)}
.scope.on{display:block}
.scope:before,.scope:after{content:'';position:absolute;left:50%;top:50%;background:rgba(0,0,0,.75)}
.scope:before{width:1px;height:62vh;margin:-31vh 0 0 0}
.scope:after{height:1px;width:62vh;margin:0 0 0 -31vh}

/* Benutzen-Hinweis */
.usep{position:absolute;left:calc(50% - 34px);bottom:calc(72px + var(--sb));transform:translateX(-50%);pointer-events:auto;display:none;align-items:center;gap:7px;padding:7px 14px 7px 9px;border-radius:18px;
  background:linear-gradient(rgba(35,25,16,.82),rgba(20,14,9,.82));box-shadow:inset 0 0 0 1px rgba(232,207,134,.4),0 3px 10px rgba(0,0,0,.4);font-size:13.5px;white-space:nowrap}
.usep.on{display:flex}
.usep .ico{color:var(--messing2)}
.usep .ico svg{width:18px;height:18px}

/* Zielinfo (Tier) */
.tinfo{position:absolute;left:50%;top:calc(56px + var(--st));transform:translateX(-50%);text-align:center;font-size:12.5px;min-width:170px;opacity:0;transition:opacity .25s}
.tinfo.on{opacity:1}
.tinfo .nm{font:600 13.5px var(--serif)}
.tinfo .nm em{font-style:normal;color:var(--messing2);font-family:var(--sans);font-size:11px;margin-left:5px}
.tinfo .tb{height:5px;margin:3px auto 0;width:160px;border-radius:3px;background:rgba(0,0,0,.5);overflow:hidden}
.tinfo .tb i{display:block;height:100%}
.boss{position:absolute;left:50%;top:calc(58px + var(--st));transform:translateX(-50%);width:min(520px,60vw);text-align:center;display:none}
.boss.on{display:block}
.boss .nm{font:700 17px var(--serif);letter-spacing:.12em;text-transform:uppercase;color:#ffd5a8}
.boss .tb{height:10px;margin-top:4px;border-radius:5px;background:rgba(0,0,0,.6);box-shadow:inset 0 0 0 1px rgba(255,200,150,.35);overflow:hidden}
.boss .tb i{display:block;height:100%;background:linear-gradient(90deg,#7a1c14,#e0543a);transition:width .3s}

/* Meldungen */
.msgs{position:absolute;left:calc(14px + var(--sl));top:42%;display:flex;flex-direction:column;gap:4px;max-width:38vw}
.msg{font-size:13px;padding:3px 10px;border-radius:9px;background:rgba(15,10,6,.5);animation:min .25s ease-out;transition:opacity .6s,transform .6s;align-self:flex-start}
.msg.out{opacity:0;transform:translateX(-12px)}
.bigmsg{position:absolute;left:50%;top:30%;transform:translate(-50%,-50%);font:600 26px var(--serif);color:#fff1cf;text-align:center;opacity:0;transition:opacity .5s;white-space:nowrap;letter-spacing:.03em}
.bigmsg.on{opacity:1}
@keyframes min{from{opacity:0;transform:translateX(-14px)}}
.picks{position:absolute;right:calc(14px + var(--sr));top:calc(70px + var(--st));display:flex;flex-direction:column;align-items:flex-end;gap:3px}
.pick{display:flex;align-items:center;gap:6px;font-size:13px;padding:2px 10px 2px 3px;border-radius:14px;background:rgba(15,10,6,.5);animation:pin .25s ease-out;transition:opacity .6s}
.pick .iic{width:26px;height:26px}
.pick b{color:var(--messing2)}
.pick.out{opacity:0}
@keyframes pin{from{opacity:0;transform:translateX(14px)}}

/* Hinweiskarte */
.hint{position:absolute;left:50%;top:calc(80px + var(--st));transform:translate(-50%,-10px);width:min(430px,70vw);pointer-events:auto;padding:11px 14px 11px 44px;border-radius:6px;
  background:var(--papier);background-image:${PAPER_NOISE};color:var(--tinte);font:14px/1.38 var(--serif);box-shadow:0 6px 22px rgba(0,0,0,.5);opacity:0;transition:opacity .35s,transform .35s;}
.hint.on{opacity:1;transform:translate(-50%,0)}
.hint:before{content:'i';position:absolute;left:12px;top:11px;width:22px;height:22px;border-radius:50%;background:var(--messing3);color:var(--papier);font:italic 700 15px/22px var(--serif);text-align:center}
.hint .x{position:absolute;right:6px;top:4px;opacity:.5}

/* Schaden, Schlaf */
.hurt{position:absolute;inset:0;pointer-events:none;opacity:0;background:radial-gradient(ellipse at center,transparent 45%,rgba(150,10,0,.6) 100%);transition:opacity .5s}
.cold{position:absolute;inset:0;pointer-events:none;opacity:0;background:radial-gradient(ellipse at center,transparent 50%,rgba(170,210,255,.45) 100%);transition:opacity 2s}
.heat{position:absolute;inset:0;pointer-events:none;opacity:0;background:radial-gradient(ellipse at center,transparent 50%,rgba(255,140,40,.35) 100%);transition:opacity 2s}
.water{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .3s;background:linear-gradient(rgba(20,70,90,.18),rgba(5,30,45,.38))}
.dark{position:absolute;inset:0;pointer-events:none;background:#000;opacity:0;transition:opacity 1.2s}
.sleep{position:absolute;inset:0;display:none;place-items:center;pointer-events:auto;background:radial-gradient(ellipse,rgba(10,8,20,.55),rgba(0,0,0,.9))}
.sleep.on{display:grid}
.sleep .t{font:italic 22px var(--serif);text-align:center}
.sleep .t small{display:block;font:13px var(--sans);opacity:.7;margin-top:6px}

/* ===================== Fenster ===================== */
.layer{position:absolute;inset:0;pointer-events:none}
.modal{position:absolute;inset:0;pointer-events:auto;display:flex;align-items:center;justify-content:center;background:rgba(6,4,2,.55);animation:fin .18s ease-out;padding:calc(8px + var(--st)) calc(10px + var(--sr)) calc(8px + var(--sb)) calc(10px + var(--sl))}
@keyframes fin{from{opacity:0}}
.leather{position:relative;background-color:var(--leder2);background-image:${LEATHER_NOISE},radial-gradient(ellipse at 30% 20%,#4a3422,#1d140c 75%);border-radius:14px;
  box-shadow:0 18px 50px rgba(0,0,0,.7),inset 0 0 0 1px rgba(255,220,160,.08),inset 0 0 40px rgba(0,0,0,.5);padding:10px}
.leather:before{content:'';position:absolute;inset:5px;border-radius:10px;border:1.5px dashed rgba(200,161,74,.35);pointer-events:none}
.paper{position:relative;background:var(--papier);background-image:${PAPER_NOISE},radial-gradient(ellipse at 50% 40%,#f5ead0,#e0cba0 120%);color:var(--tinte);border-radius:6px;box-shadow:inset 0 0 30px rgba(120,80,30,.25),0 2px 6px rgba(0,0,0,.4)}
.paper h2,.paper h3{font-family:var(--serif);font-weight:700;color:#3a2814;margin:0}
.paper ::-webkit-scrollbar{width:6px} .paper ::-webkit-scrollbar-thumb{background:rgba(90,60,30,.35);border-radius:3px}
.scroll{overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:pan-y}
.pbtn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:38px;padding:0 15px;border-radius:8px;font:600 14px var(--sans);color:#f6ecd6;
  background:linear-gradient(#5b412a,#3b2918);box-shadow:inset 0 1px 0 rgba(255,230,180,.25),0 2px 4px rgba(0,0,0,.35),inset 0 0 0 1px rgba(0,0,0,.4);white-space:nowrap}
.pbtn:active{transform:translateY(1px);filter:brightness(1.15)}
.pbtn.gold{background:linear-gradient(#e2c26e,#b18a36);color:#2a1c0f;box-shadow:inset 0 1px 0 rgba(255,255,230,.6),0 2px 4px rgba(0,0,0,.35),inset 0 0 0 1px rgba(90,60,20,.5)}
.pbtn.red{background:linear-gradient(#a8463a,#6e261d)}
.pbtn.flat{background:rgba(90,60,30,.12);color:var(--tinte);box-shadow:inset 0 0 0 1px rgba(90,60,30,.3)}
.pbtn.small{min-height:30px;padding:0 10px;font-size:12.5px}
.pbtn[disabled]{opacity:.42;pointer-events:none}
.closex{position:absolute;right:8px;top:8px;width:40px;height:40px;border-radius:50%;display:grid;place-items:center;color:var(--messing2);z-index:3;background:rgba(0,0,0,.25)}

/* Feldbuch */
.book{width:min(1060px,100%);height:min(560px,100%);display:flex;flex-direction:column}
.tabs{display:flex;gap:4px;padding:2px 50px 8px 6px;overflow-x:auto;scrollbar-width:none;flex:none}
.tabs::-webkit-scrollbar{display:none}
.tab{display:flex;align-items:center;gap:6px;padding:7px 13px;border-radius:8px 8px 8px 8px;color:rgba(244,234,212,.7);font:600 13.5px var(--serif);white-space:nowrap}
.tab.on{color:var(--leder);background:linear-gradient(#e9cf86,#c8a14a);box-shadow:0 2px 5px rgba(0,0,0,.4)}
.tab .badge{min-width:16px;height:16px;border-radius:8px;background:var(--rot);color:#fff;font:700 10px var(--sans);display:grid;place-items:center;padding:0 4px}
.page{flex:1;min-height:0;display:flex;gap:10px;padding:10px}
.col{display:flex;flex-direction:column;min-height:0;min-width:0}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(54px,1fr));gap:5px;align-content:start;padding:2px}
.slot{position:relative;aspect-ratio:1;border-radius:7px;background:rgba(110,80,40,.13);box-shadow:inset 0 0 0 1px rgba(90,60,30,.25);display:grid;place-items:center;min-width:0}
.slot.sel{background:rgba(200,161,74,.35);box-shadow:inset 0 0 0 2px #8a6a2a}
.slot .n{position:absolute;right:3px;bottom:1px;font:700 11px var(--sans);color:#2a1c0f;text-shadow:0 0 3px #f2e5c8,0 0 3px #f2e5c8}
.slot .du{position:absolute;left:4px;right:4px;bottom:2px;height:3px;border-radius:2px;background:rgba(0,0,0,.2);overflow:hidden}
.slot .du i{display:block;height:100%;background:#5d8a2a}
.slot .sp{position:absolute;left:3px;top:3px;width:6px;height:6px;border-radius:50%}
.slot .hk{position:absolute;left:3px;top:1px;font:700 9px var(--sans);color:#8a6a2a}
.slot .iic{width:80%;height:80%}
.slot.lock{opacity:.4}
.slot.lock:after{content:'';position:absolute;inset:0;border-radius:7px;background:repeating-linear-gradient(45deg,transparent 0 6px,rgba(60,40,20,.12) 6px 8px)}
.slot.miss .iic{filter:grayscale(1) opacity(.55)}
.imenu-back{position:fixed;inset:0;pointer-events:auto;z-index:60}
.imenu{position:fixed;width:min(290px,calc(100vw - 16px));max-height:calc(100% - 16px);overflow:auto;padding:10px 11px;display:flex;flex-direction:column;gap:7px;animation:fin .14s ease-out;box-shadow:0 8px 26px rgba(0,0,0,.6),inset 0 0 30px rgba(120,80,30,.25)}
.imenu .ihead{display:flex;gap:9px;align-items:center}
.imenu .ihead .slot{width:48px;flex:none}
.imenu .ihead b{font:700 16px var(--serif);color:#3a2814;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.imenu .ds{font:12.5px/1.35 var(--serif);color:var(--tinte2);max-height:3.9em;overflow:hidden}
.imenu .irow{display:flex;flex-wrap:wrap;align-items:center;gap:5px}
.imenu .ilab{font:600 12px var(--sans);color:var(--tinte2);min-width:52px}
.imenu .irow .pbtn{flex:1 1 auto}
.imenu .irow .pbtn i{font-style:normal;font-weight:800}
.imenu .istep{flex:0 0 32px!important;padding:0;font-size:17px}
.imenu .irange{flex:1 1 80px;min-width:60px;accent-color:#8a6a2a;height:28px}
.imenu .ival{min-width:28px;text-align:right;font:700 14px var(--sans);color:#3a2814}
.hname{position:absolute;bottom:calc(100% + 6px);transform:translateX(-50%);white-space:nowrap;padding:4px 10px;border-radius:8px;background:rgba(20,14,8,.82);color:#f4ead4;font:600 13px var(--sans);pointer-events:none;box-shadow:0 2px 8px rgba(0,0,0,.4);animation:fin .12s ease-out}
.eq{display:grid;grid-template-columns:repeat(5,1fr);gap:5px}
.eq .slot{background:rgba(60,40,20,.18)}
.eq .slot .lab{position:absolute;bottom:2px;left:0;right:0;text-align:center;font:600 8.5px var(--sans);color:#6a5236;text-transform:uppercase;letter-spacing:.05em}
.detail{width:250px;flex:none;padding:10px 12px;display:flex;flex-direction:column;gap:7px}
.detail h3{font-size:18px}
.detail .ds{font:13.5px/1.4 var(--serif);color:var(--tinte2)}
.detail .kv{display:flex;justify-content:space-between;font-size:12.5px;border-bottom:1px dotted rgba(90,60,30,.3);padding:2px 0}
.detail .acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:auto}
.sumrow{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12.5px;color:var(--tinte2);padding:4px 2px}
.wbar{flex:1;height:6px;border-radius:3px;background:rgba(90,60,30,.2);overflow:hidden}
.wbar i{display:block;height:100%;background:#7a6a4a}
.wbar.over i{background:var(--rot)}
.cats{display:flex;gap:4px;flex-wrap:wrap;padding:0 2px 6px}
.cat{font:600 12px var(--sans);padding:4px 9px;border-radius:12px;color:var(--tinte2);box-shadow:inset 0 0 0 1px rgba(90,60,30,.3)}
.cat.on{background:#6b4c2c;color:var(--papier)}
.need{display:flex;align-items:center;gap:8px;font-size:13px;padding:2px 0}
.need .iic{width:26px;height:26px}
.need.miss{color:var(--rot)}
.need b{margin-left:auto}
.queue{display:flex;gap:5px;flex-wrap:wrap;padding:6px 2px 0}
.queue .slot{width:46px;height:46px;aspect-ratio:auto}
.queue .pr{position:absolute;left:3px;right:3px;bottom:3px;height:4px;border-radius:2px;background:rgba(0,0,0,.2);overflow:hidden}
.queue .pr i{display:block;height:100%;background:var(--gruen)}
.bp{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:8px;box-shadow:inset 0 0 0 1px rgba(90,60,30,.2);margin-bottom:5px}
.bp.known{background:rgba(93,122,58,.12)}
.bp.can{background:rgba(200,161,74,.22);box-shadow:inset 0 0 0 1.5px #a8823a}
.bp .t{flex:1;min-width:0}
.bp .t b{font:700 14px var(--serif)}
.bp .t small{display:block;color:var(--tinte2);font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bp .ics{display:flex;gap:2px}
.bp .ics .iic{width:26px;height:26px}
.bp .lv{font:700 12px var(--sans);color:var(--tinte2);min-width:50px;text-align:right}
.kp{font:700 15px var(--serif);color:#6b4c2c}
.stat{display:flex;align-items:center;gap:10px;padding:6px 4px;border-bottom:1px dotted rgba(90,60,30,.3)}
.stat .ico{color:#6b4c2c}
.stat .nm{flex:1;font:600 14px var(--serif)}
.stat .v{font:600 13px var(--sans);min-width:90px;text-align:right}
.stat .add{width:30px;height:30px;border-radius:50%;background:linear-gradient(#e2c26e,#b18a36);color:#2a1c0f;font:700 18px var(--sans);display:grid;place-items:center;box-shadow:0 1px 3px rgba(0,0,0,.3)}
.stat .add[disabled]{opacity:.25}
.note{padding:14px 18px;font:15px/1.55 var(--serif)}
.note h3{font-size:20px;margin-bottom:2px}
.note .au{font:italic 13px var(--serif);color:var(--tinte2);margin-bottom:10px}
.note p{margin:0 0 10px;text-indent:1.2em}
.notelist .it{padding:8px 10px;border-radius:7px;font:600 14px var(--serif);display:flex;gap:8px;align-items:center}
.notelist .it.on{background:rgba(200,161,74,.25)}
.notelist .it.miss{color:rgba(60,40,20,.4);font-style:italic}
.goals .g{display:flex;gap:8px;padding:4px 2px;font:13.5px var(--serif)}
.goals .g .box{flex:none;width:13px;height:13px;margin-top:3px;border:1.5px solid #8a6a2a;border-radius:2px}
.goals .g.done{color:rgba(60,40,20,.5);text-decoration:line-through}
.goals .g.done .box{background:#8a6a2a}
.goals .g.cur{font-weight:700}

/* Karte */
.mapwrap{position:relative;flex:1;min-height:0;border-radius:6px;overflow:hidden;background:#cdb88c;touch-action:none}
.mapwrap canvas{position:absolute;left:0;top:0;transform-origin:0 0;image-rendering:auto}
.mapwrap .mk{position:absolute;transform:translate(-50%,-50%);pointer-events:none;font:700 11px var(--sans);color:var(--tinte);text-shadow:0 0 3px #f0e2c0,0 0 3px #f0e2c0;white-space:nowrap;display:flex;flex-direction:column;align-items:center}
.mapwrap .me{width:16px;height:16px}
.mapzoom{position:absolute;right:8px;bottom:8px;display:flex;flex-direction:column;gap:6px}
.maplegend{position:absolute;left:8px;bottom:8px;font:11px var(--sans);color:var(--tinte);background:rgba(239,226,196,.82);padding:5px 8px;border-radius:6px;line-height:1.5}

/* Kleine Fenster */
.win{width:min(560px,100%);max-height:100%;display:flex;flex-direction:column}
.win.wide{width:min(940px,100%)}
.win .paper{padding:14px 16px;min-height:0;display:flex;flex-direction:column;gap:8px}
.win h2{font-size:21px}
.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.row.sb{justify-content:space-between}
.sub{font:13px/1.4 var(--serif);color:var(--tinte2)}
.pbar{height:9px;border-radius:5px;background:rgba(90,60,30,.18);overflow:hidden;flex:1;min-width:80px}
.pbar i{display:block;height:100%;border-radius:5px;transition:width .3s}
.kvline{display:flex;align-items:center;gap:8px;font-size:13px}
.kvline span:first-child{min-width:86px;color:var(--tinte2)}
.kvline b{min-width:74px;text-align:right;font-size:12.5px}
.food{display:flex;align-items:center;gap:8px;padding:5px 6px;border-radius:7px;box-shadow:inset 0 0 0 1px rgba(90,60,30,.2)}
.food .iic{width:32px;height:32px}
.food .t{flex:1;font-size:13px}
.food .t small{display:block;color:var(--tinte2);font-size:11px}
.split{display:flex;gap:10px;min-height:0;flex:1}
.split>.col{flex:1}
.ctitle{font:700 14px var(--serif);color:#3a2814;display:flex;align-items:center;justify-content:space-between;gap:6px;padding:0 2px 5px}
input.txt{font:15px var(--serif);padding:7px 10px;border-radius:7px;border:0;background:rgba(255,255,255,.55);box-shadow:inset 0 0 0 1px rgba(90,60,30,.35);color:var(--tinte);width:100%;-webkit-user-select:text;user-select:text}
.seg{display:inline-flex;border-radius:8px;overflow:hidden;box-shadow:inset 0 0 0 1px rgba(90,60,30,.35)}
.seg button{padding:6px 11px;font:600 12.5px var(--sans);color:var(--tinte2)!important}
.seg button.on{background:#6b4c2c;color:var(--papier)!important}
.opt{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:7px 2px;border-bottom:1px dotted rgba(90,60,30,.3);font:14px var(--serif)}
.opt small{display:block;font:11.5px var(--sans);color:var(--tinte2)}
input[type=range].rng{-webkit-appearance:none;appearance:none;width:150px;height:22px;background:transparent}
input[type=range].rng::-webkit-slider-runnable-track{height:5px;border-radius:3px;background:rgba(90,60,30,.3)}
input[type=range].rng::-webkit-slider-thumb{-webkit-appearance:none;width:22px;height:22px;margin-top:-8.5px;border-radius:50%;background:linear-gradient(#e2c26e,#a8823a);box-shadow:0 1px 3px rgba(0,0,0,.4)}
input[type=range].rng::-moz-range-track{height:5px;border-radius:3px;background:rgba(90,60,30,.3)}
input[type=range].rng::-moz-range-thumb{width:20px;height:20px;border-radius:50%;background:#c8a14a;border:0}
.tgl{width:46px;height:27px;border-radius:14px;background:rgba(90,60,30,.3);position:relative;flex:none;transition:background .2s}
.tgl:after{content:'';position:absolute;left:3px;top:3px;width:21px;height:21px;border-radius:50%;background:#f8f0de;box-shadow:0 1px 3px rgba(0,0,0,.3);transition:transform .2s}
.tgl.on{background:#7a9a4a} .tgl.on:after{transform:translateX(19px)}
.sw{width:28px;height:28px;border-radius:50%;box-shadow:inset 0 0 0 2px rgba(0,0,0,.2)}
.sw.on{box-shadow:0 0 0 2px var(--papier),0 0 0 4px #6b4c2c}

/* Tod */
.death{position:absolute;inset:0;pointer-events:auto;display:flex;align-items:center;justify-content:center;background:radial-gradient(ellipse,rgba(60,0,0,.55),rgba(0,0,0,.92));animation:fin 1.2s}
.death h1{font:700 40px var(--serif);color:#e8c9b0;letter-spacing:.1em;margin:0 0 4px;text-align:center}
.death .sub2{text-align:center;font:italic 15px var(--serif);opacity:.8;margin-bottom:16px}
.death .opts{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:8px;width:min(640px,92vw)}
.death .o{padding:10px 12px;border-radius:9px;text-align:left;background:rgba(239,226,196,.08);box-shadow:inset 0 0 0 1px rgba(232,207,134,.3)}
.death .o b{display:block;font:600 15px var(--serif)}
.death .o small{opacity:.7}

/* Ende */
.ending{position:absolute;inset:0;pointer-events:auto;display:flex;align-items:center;justify-content:center;background:radial-gradient(ellipse at 50% 60%,rgba(255,210,140,.25),rgba(0,0,0,.94));animation:fin 2.5s}
.ending .box{width:min(620px,90vw);text-align:center;font:17px/1.6 var(--serif);color:#f6e8cc}
.ending h1{font:700 34px var(--serif);letter-spacing:.14em;color:#ffdca0;margin:0 0 14px}

/* Knopf-Editor */
.editbar{position:absolute;left:50%;top:calc(10px + var(--st));transform:translateX(-50%);pointer-events:auto;display:flex;gap:8px;align-items:center;padding:8px 10px;border-radius:12px;background:rgba(20,14,9,.9);box-shadow:0 4px 16px rgba(0,0,0,.6);z-index:5}

/* ===================== Hauptmenü ===================== */
.menu{position:absolute;inset:0;pointer-events:auto;display:flex;align-items:stretch;background:linear-gradient(90deg,rgba(10,7,4,.82) 0%,rgba(10,7,4,.55) 34%,rgba(10,7,4,0) 62%)}
.menu .side{width:min(380px,46vw);padding:calc(22px + var(--st)) 20px calc(16px + var(--sb)) calc(28px + var(--sl));display:flex;flex-direction:column;gap:9px;min-height:0}
.logo{font:700 54px/1 var(--serif);letter-spacing:.2em;color:#f3dfae;text-shadow:0 2px 0 #5a3c18,0 4px 18px rgba(0,0,0,.7);margin:0}
.logo2{font:italic 15px var(--serif);color:rgba(243,223,174,.8);margin:2px 0 14px 3px;letter-spacing:.06em}
.mbtn{display:flex;align-items:center;gap:12px;width:100%;padding:11px 16px;border-radius:10px;font:600 17px var(--serif);color:#f4ead4;text-align:left;
  background:linear-gradient(90deg,rgba(60,42,27,.75),rgba(30,21,13,.35));box-shadow:inset 0 0 0 1px rgba(232,207,134,.22)}
.mbtn.main{background:linear-gradient(90deg,rgba(200,161,74,.95),rgba(160,120,50,.55));color:#21170f}
.mbtn small{display:block;font:12px var(--sans);opacity:.75;font-weight:400}
.mbtn:active{filter:brightness(1.2)}
.menu .foot{margin-top:auto;font:11px var(--sans);opacity:.5}
.panel{position:absolute;right:calc(14px + var(--sr));top:calc(14px + var(--st));bottom:calc(14px + var(--sb));width:min(540px,52vw);display:flex;flex-direction:column;animation:pfin .25s ease-out}
@keyframes pfin{from{opacity:0;transform:translateX(20px)}}
.panel .paper{flex:1;min-height:0;padding:14px 16px;display:flex;flex-direction:column;gap:8px}
.wcard{display:flex;align-items:center;gap:10px;padding:9px 10px;border-radius:8px;box-shadow:inset 0 0 0 1px rgba(90,60,30,.25);margin-bottom:6px}
.wcard .t{flex:1;min-width:0}
.wcard .t b{font:700 15px var(--serif)}
.wcard .t small{display:block;font-size:11.5px;color:var(--tinte2)}
.dcard{flex:1;padding:10px;border-radius:9px;text-align:left;box-shadow:inset 0 0 0 1px rgba(90,60,30,.3);color:var(--tinte)!important}
.dcard b{font:700 15px var(--serif);display:block}
.dcard small{font:12px/1.35 var(--sans);color:var(--tinte2)}
.dcard.on{background:rgba(200,161,74,.3);box-shadow:inset 0 0 0 2px #8a6a2a}
.creator{position:absolute;inset:0;pointer-events:auto;display:flex;justify-content:flex-end}
.creator .panel{position:relative;right:auto;top:auto;bottom:auto;margin:calc(10px + var(--st)) calc(12px + var(--sr)) calc(10px + var(--sb)) 0;width:min(400px,44vw)}
.loading{position:absolute;inset:0;display:grid;place-items:center;background:#14110d;pointer-events:auto;font:16px var(--serif);color:#e9d8b0}
`;

export function injectCSS() {
  if (document.getElementById('urzeit-css')) return;
  const st = document.createElement('style');
  st.id = 'urzeit-css';
  st.textContent = CSS;
  document.head.appendChild(st);
}
