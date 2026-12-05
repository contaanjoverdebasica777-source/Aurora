/* FIX_PORTAIS_V1: as construções das entradas de dungeon passam a bloquear o personagem.
   A pegada é 3x3 blocos logo acima da frente da entrada. A frente (linha py+1) continua livre,
   é onde o jogador fica para apertar E e onde ele reaparece ao sair da dungeon. */
(()=>{
const OW=AR.find(a=>a.ow);if(!OW||!OW.dgp)return;
const OI=AR.indexOf(OW),FP=[],bad=v=>v===1||v===2||v===4;

/* quais entradas dá para alcançar a partir da vila (antes e depois da mudança) */
const reach=()=>{const w=OW.w,h=OW.h,seen=new Uint8Array(w*h),q=[[HX,HY+3]];seen[(HY+3)*w+HX]=1;
  for(let i=0;i<q.length;i++){const[x,y]=q[i];[[1,0],[-1,0],[0,1],[0,-1]].forEach(([a,b])=>{const nx=x+a,ny=y+b;
    if(nx<1||ny<1||nx>=w-1||ny>=h-1||seen[ny*w+nx]||bad(OW.m[ny][nx]))return;seen[ny*w+nx]=1;q.push([nx,ny])})}
  return seen};
const w=OW.w,antes=reach();

/* 1) marca os blocos (só onde hoje é chão livre) */
OW.dgp.forEach(([px,py])=>{const ch=[];
  for(let y=py-2;y<=py;y++)for(let x=px-1;x<=px+1;x++)if(OW.m[y]&&OW.m[y][x]===0){OW.m[y][x]=4;ch.push([x,y])}
  FP.push({px,py,ch,x0:px-1,x1:px+1,y0:py-2,y1:py,ok:antes[(py+1)*w+px]})});

/* 2) segurança: se uma entrada ficou inalcançável por causa da mudança, desfaz só a dela */
const depois=reach();
FP.forEach(f=>{if(f.ok&&!depois[(f.py+1)*w+f.px]){f.ch.forEach(([x,y])=>OW.m[y][x]=0);f.ch=[]}});

/* 3) quem salvou o jogo parado dentro da construção volta para a frente da entrada */
const dentro=(tx,ty)=>FP.find(f=>f.ch.length&&tx>=f.x0&&tx<=f.x1&&ty>=f.y0&&ty<=f.y1);
const up=update;
update=function(){up();
  if(cur===OI&&typeof pl!=='undefined'&&pl&&mode==='play'){
    const f=dentro((pl.x+8)/T|0,(pl.y+11)/T|0);
    if(f&&box(pl.x,pl.y)){pl.x=f.px*T;pl.y=(f.py+1)*T;pl.rvx=0;pl.rvy=0}}};

window.FIX_PORTAIS_V1=1;
})();
