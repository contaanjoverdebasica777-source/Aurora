/* FIX_VULCAO_V1: o Grande Vulcão emerge e afunda ao mesmo tempo para todos os jogadores.
   Antes: (1) o horário vinha do relógio de cada celular; (2) quando um jogador entrava na cratera
   o vulcão sumia só para ele. Agora o horário vem do servidor (/api/ver) e a cratera continua
   visível para todos durante a janela; o limite de uma entrada por ciclo continua valendo. */
(()=>{
let off=0;
const agora=()=>Date.now()+off;

/* diferença entre o relógio do servidor e o do aparelho (corrigida pela metade da latência) */
const sync=()=>{const t0=Date.now();
  fetch('/api/ver',{cache:'no-store'}).then(r=>r.json()).then(j=>{
    if(j&&typeof j.t==='number'){const t1=Date.now();off=j.t+(t1-t0)/2-t1}}).catch(()=>{})};
sync();setInterval(sync,60000);
window.aurTempo={agora,sync,set:t=>{off=t-Date.now()}};

/* estado do ciclo: só depende da hora do servidor (o "já entrei" não esconde mais o vulcão) */
volSt=function(){const n=agora(),c=Math.floor(n/VOL.CY),ph=n%VOL.CY;
  return{c,on:ph<VOL.ACT,left:VOL.ACT-ph,next:VOL.CY-ph}};

/* quem já entrou neste ciclo precisa esperar o próximo */
const ni=interact;
interact=function(){
  if(VOL.near&&mode==='play'&&VOL.done===volSt().c){
    say('Você já entrou na cratera neste ciclo. Volte quando o vulcão emergir de novo.');bp(150);return}
  return ni()};

window.FIX_VULCAO_V1=1;
})();
