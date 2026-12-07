/* ===== ADMIN (parte 1: servidor) =====
   - Quem é admin: lista de apelidos em admins.json (mude pelo Termux com: node adm.cjs dar <apelido>)
   - O servidor relê o arquivo a cada 3 s, não precisa reiniciar.
   - Tudo que o admin faz fica em admin.log */
const fs=require('fs'),path=require('path'),crypto=require('crypto');
module.exports=function(X){
const {db,clients,J,send,persist,getSave,hash,snap,DIR,hostOf,apagarUma}=X;
const ADF=path.join(DIR,'admins.json'),LOG=path.join(DIR,'admin.log'),T0=Date.now();
let ADM=new Set();
const loadAdm=()=>{try{const a=JSON.parse(fs.readFileSync(ADF,'utf8'));ADM=new Set((Array.isArray(a)?a:[]).map(s=>String(s).toLowerCase()))}
  catch(e){if(e&&e.code==='ENOENT')ADM=new Set()}};  /* arquivo meio gravado: mantém a lista anterior */
loadAdm();
setInterval(()=>{loadAdm();for(const c of clients)if(c.user){const n=ADM.has(c.user);if(n!==!!c.adm){c.adm=n;J(c,{t:'adm',r:'on',on:n?1:0})}}},3000);
const isAdmin=id=>ADM.has(id);
const log=(c,s)=>{try{fs.appendFileSync(LOG,new Date().toISOString()+' ['+c.nick+'] '+s+'\n')}catch(e){}};
const online=id=>{for(const o of clients)if(o.user===id)return o;return null};
const uid=n=>{const id=String(n||'').trim().toLowerCase();return db.users[id]?id:''};
const dropTokens=id=>{for(const k in db.tokens)if(db.tokens[k]===id)delete db.tokens[k]};
const kickC=(o,msg)=>{J(o,{t:'err',m:msg,tok:1});o.user=null;o.sock.end()};
const clean=(s,n)=>String(s||'').replace(/[\u0000-\u001f]/g,' ').trim().slice(0,n);
const everyone=o=>{const d=JSON.stringify(o);for(const c of clients)if(c.user)send(c,d)};

/* resumo do save de cada jogador (com cache para não reler JSON grande à toa) */
const SC={};
const sinfo=id=>{const s=getSave(id),c=SC[id];if(c&&c.s===s)return c.v;let v={lv:0,xp:0,gold:0,pot:0,sp:0,wp:0,sh:-1,hp:0,k:0,gems:0};
  try{const o=JSON.parse(s||'{}');if(o&&o.lv>0)v={lv:Math.min(100,o.lv|0),xp:o.xp|0,gold:o.gold|0,pot:o.pot|0,sp:o.sp|0,wp:o.wp|0,sh:o.sh|0,hp:o.hp|0,k:(o.v&&o.v.k)|0,gems:(o.ss&&o.ss.gems)|0}}catch(e){}
  SC[id]={s,v};return v};

/* ---- presentes: ficam na fila do jogador até o jogo dele confirmar (gack) ---- */
const GK={gold:1,gems:1,pot:1,sp:1,xp:1,lv:1,weapon:1,shield:1,own:1,msg:1};
const mkGift=m=>{const k=String(m.k||'');if(!GK[k])return null;let v=0;
  if(k==='own'){v=String(m.v||'');if(!/^[a-z]{2,4}$/.test(v))return null}
  else if(k!=='msg'){v=+m.v;const w=k==='weapon'||k==='shield';if(!Number.isInteger(v)||v<(w?0:1)||v>(w?999:1e9))return null}
  return{id:'g'+Date.now().toString(36)+crypto.randomBytes(3).toString('hex'),k,v,m:clean(m.m,100)}};
const giveTo=(id,g)=>{const u=db.users[id];if(!u)return;const x=Object.assign({},g,{id:g.id+id.slice(0,3)+crypto.randomBytes(1).toString('hex')});
  u.gq=u.gq||[];if(u.gq.length>=50)u.gq.shift();u.gq.push(x);persist();const o=online(id);if(o)J(o,{t:'gift',l:[x]})};
const sendGifts=c=>{const u=db.users[c.user];if(u&&u.gq&&u.gq.length)J(c,{t:'gift',l:u.gq})};
const ack=(id,l)=>{const u=db.users[id];if(!u||!u.gq||!Array.isArray(l))return;const s=new Set(l.map(String));const n=u.gq.length;u.gq=u.gq.filter(g=>!s.has(g.id));if(u.gq.length!==n)persist()};

const banMsg=id=>{const u=db.users[id];return u&&u.ban?'Conta banida'+(typeof u.ban==='string'&&u.ban?': '+u.ban:''):''};
const muted=id=>{const u=db.users[id];return u&&u.mute>Date.now()?u.mute-Date.now():0};

/* ---- ações do painel ---- */
const ok=(c,m)=>J(c,{t:'adm',r:'ok',m}),er=(c,m)=>J(c,{t:'adm',r:'er',m});
const AC={
  users(c){const now=Date.now(),l=[];for(const id in db.users){const u=db.users[id],s=sinfo(id),o=online(id);
    l.push({id,n:u.nick,on:o?1:0,ar:o?o.a:-1,lv:s.lv,k:s.k,gold:s.gold,adm:ADM.has(id)?1:0,ban:u.ban?1:0,mu:u.mute>now?u.mute-now:0,gq:(u.gq||[]).length,seen:o?now:(u.seen|0)})}
    l.sort((a,b)=>b.on-a.on||b.lv-a.lv||(a.n<b.n?-1:1));J(c,{t:'adm',r:'users',l})},
  info(c,m){const id=uid(m.n);if(!id)return er(c,'Jogador não encontrado');const u=db.users[id],s=sinfo(id),o=online(id);
    J(c,{t:'adm',r:'info',id,n:u.nick,on:o?1:0,ar:o?o.a:-1,s,adm:ADM.has(id)?1:0,ban:u.ban?(typeof u.ban==='string'?u.ban:'sim'):'',mu:u.mute>Date.now()?u.mute-Date.now():0,
      gq:(u.gq||[]).map(g=>({k:g.k,v:g.v})),mk:db.market.filter(x=>x.sid===id).length,pend:u.pend|0,look:u.look||null})},
  kick(c,m){const id=uid(m.n);if(!id)return er(c,'Jogador não encontrado');if(ADM.has(id))return er(c,'Admins não podem ser expulsos (tire o acesso pelo Termux)');
    const o=online(id);if(!o)return er(c,u0(id)+' não está online');dropTokens(id);persist();kickC(o,'Você foi removido pelo administrador');log(c,'kick '+id);ok(c,u0(id)+' expulso')},
  ban(c,m){const id=uid(m.n);if(!id)return er(c,'Jogador não encontrado');if(ADM.has(id))return er(c,'Admins não podem ser banidos (tire o acesso pelo Termux)');
    const r=clean(m.r,60);db.users[id].ban=r||1;dropTokens(id);persist();const o=online(id);if(o)kickC(o,banMsg(id));log(c,'ban '+id+' '+r);ok(c,u0(id)+' banido')},
  apagar(c,m){const id=uid(m.n);if(!id)return er(c,'Jogador não encontrado');
    if(ADM.has(id))return er(c,'Admins não podem ser apagados (tire o acesso pelo Termux antes)');
    if(id===c.user)return er(c,'Você não pode apagar a própria conta');
    if(String(m.c||'').trim().toLowerCase()!==id)return er(c,'Confirmação errada: digite o apelido igual');
    const nome=u0(id),o=online(id);if(o){dropTokens(id);kickC(o,'Sua conta foi apagada pelo administrador')}
    if(typeof apagarUma!=='function'||!apagarUma(id))return er(c,'Não foi possível apagar');
    log(c,'apagar '+id);ok(c,'Conta '+nome+' apagada do servidor e do ranking');AC.users(c)},
  unban(c,m){const id=uid(m.n);if(!id)return er(c,'Jogador não encontrado');delete db.users[id].ban;persist();log(c,'unban '+id);ok(c,u0(id)+' desbanido')},
  mute(c,m){const id=uid(m.n);if(!id)return er(c,'Jogador não encontrado');if(ADM.has(id))return er(c,'Admins não podem ser silenciados');
    const min=Math.floor(+m.min);if(!(min>=1&&min<=43200))return er(c,'Minutos: de 1 a 43200');db.users[id].mute=Date.now()+min*60000;persist();
    const o=online(id);if(o)J(o,{t:'note',m:'Você foi silenciado por '+min+' min'});log(c,'mute '+id+' '+min+'min');ok(c,u0(id)+' silenciado por '+min+' min')},
  unmute(c,m){const id=uid(m.n);if(!id)return er(c,'Jogador não encontrado');delete db.users[id].mute;persist();log(c,'unmute '+id);ok(c,u0(id)+' pode falar de novo')},
  say(c,m){const t=clean(m.m,120);if(!t)return er(c,'Escreva a mensagem');const e={n:'[ADM]',m:t};db.chat.push(e);if(db.chat.length>60)db.chat.splice(0,db.chat.length-60);persist();
    everyone({t:'chat',...e});if(m.big)everyone({t:'note',m:t});log(c,'say'+(m.big?'(tela) ':' ')+t);ok(c,'Aviso enviado')},
  note(c,m){const id=uid(m.n),t=clean(m.m,120);if(!id||!t)return er(c,'Jogador ou mensagem inválidos');const o=online(id);if(!o)return er(c,u0(id)+' não está online');
    J(o,{t:'note',m:t});log(c,'note '+id+' '+t);ok(c,'Enviado para '+u0(id))},
  clearchat(c){db.chat=[];persist();everyone({t:'chath',l:[]});log(c,'clearchat');ok(c,'Chat limpo')},
  gift(c,m){const g=mkGift(m);if(!g)return er(c,'Presente inválido (confira o tipo e o valor)');
    if(m.all){let n=0;for(const id in db.users){giveTo(id,g);n++}log(c,'gift TODOS '+g.k+' '+g.v);return ok(c,'Presente enviado para '+n+' contas')}
    const id=uid(m.n);if(!id)return er(c,'Jogador não encontrado');giveTo(id,g);log(c,'gift '+id+' '+g.k+' '+g.v);
    ok(c,'Presente para '+u0(id)+(online(id)?'':' (recebe ao entrar)'))},
  /* ---- puxar / ir até / spawnar ---- */
  pull(c,m){if(!c.seen)return er(c,'Ande um pouco para o servidor saber onde você está');
    const T=[];if(m.all){for(const o of clients)if(o.user&&o!==c&&o.seen&&!o.adm)T.push(o)}
    else{const id=uid(m.n);if(!id)return er(c,'Jogador não encontrado');if(id===c.user)return er(c,'Esse é você');const o=online(id);if(!o||!o.seen)return er(c,u0(id)+' não está online');T.push(o)}
    if(!T.length)return er(c,'Ninguém para puxar');
    T.forEach((o,i)=>J(o,{t:'tp',a:c.a,x:(c.x|0)+(T.length>1?((i%6)-2.5)*18:18)|0,y:(c.y|0)+(T.length>1?20+Math.floor(i/6)*18:0)|0,by:c.nick}));
    log(c,'pull '+(m.all?'TODOS('+T.length+')':T[0].nick));ok(c,T.length>1?T.length+' jogadores puxados':T[0].nick+' puxado')},
  goto(c,m){const id=uid(m.n),o=id&&online(id);if(!o||!o.seen)return er(c,'Jogador não está online');J(c,{t:'tp',a:o.a,x:(o.x|0)+18,y:o.y|0});log(c,'goto '+id);ok(c,'Indo até '+o.nick)},
  /* ---- Expansão de Domínio: o admin entra no domínio e puxa quem quiser (m.all = todos, m.n = um jogador, nada = só ele) ---- */
  dom(c,m){const T=[];
    if(m.all){for(const o of clients)if(o.user&&o!==c&&o.seen&&!o.adm)T.push(o)}
    else if(m.n){const id=uid(m.n);if(!id)return er(c,'Jogador não encontrado');if(id===c.user)return er(c,'Esse é você');const o=online(id);if(!o||!o.seen)return er(c,u0(id)+' não está online');T.push(o)}
    const lk=c.look||null,q=Array.isArray(c.q)?c.q:null;T.forEach((o,i)=>J(o,{t:'tp',dom:1,i:i+1,by:c.nick,lk,q}));
    J(c,{t:'tp',dom:1,self:1,i:0,by:c.nick,lk,q});
    /* todos os outros jogadores online só assistem: veem a cutscene e ouvem o áudio, sem ser puxados */
    for(const o of clients){if(!o.user||o===c||T.includes(o))continue;J(o,{t:'tp',dom:1,watch:1,by:c.nick,lk,q})}
    log(c,'dominio '+(m.all?'TODOS('+T.length+')':T.length?T[0].nick:'so ele'));ok(c,'Expansão de Domínio!'+(T.length?' '+T.length+' puxado(s)':''))},
  back(c,m){let n=0;for(const o of clients){if(!o.user||!o.seen)continue;J(o,{t:'tp',back:1,by:c.nick});n++}
    log(c,'dominio desfeito');ok(c,'Expansão desfeita ('+n+' online)')},
  spawn(c,m){const k=String(m.k||''),n=Math.floor(+m.n||1),mul=+m.mul||1;
    if(!/^[a-z0-9]{2,8}$/.test(k)||!(n>=1&&n<=30)||!(mul>=.5&&mul<=50))return er(c,'Pedido de spawn inválido');
    if(!c.seen)return er(c,'Ande um pouco para o servidor saber onde você está');
    const h=hostOf(c.a);if(!h||h===c)return er(c,'Ninguém controla os inimigos desta área agora');
    J(h,{t:'spn',k,n,mul,x:c.x|0,y:c.y|0});log(c,'spawn '+n+'x '+k+' x'+mul);ok(c,n+'x '+k+' enviado')},
  mlist(c){J(c,{t:'adm',r:'mlist',l:db.market.map(o=>{const s=db.users[o.sid];return{id:o.id,sn:s?s.nick:'?',item:o.item,q:o.q,price:o.price}})})},
  mdel(c,m){const i=db.market.findIndex(o=>o.id===m.id);if(i<0)return er(c,'Anúncio não existe mais');const o=db.market.splice(i,1)[0];
    const k=o.item==='pot'?'pot':o.item[0]==='w'?'weapon':'shield',v=o.item==='pot'?o.q:+o.item.slice(1);
    if(db.users[o.sid])giveTo(o.sid,{id:'g'+Date.now().toString(36)+crypto.randomBytes(2).toString('hex'),k,v,m:'Seu anúncio foi removido pelo admin'});
    persist();log(c,'mdel '+o.item+' de '+o.sid);ok(c,'Anúncio removido e item devolvido ao dono')},
  boss(c,m){const l={};if(m.k==='all'){for(const k in db.bt)l[k]=1;db.bt={}}else{const k=m.k|0;if(k<0||k>30)return er(c,'Chefe inválido');if(db.bt[k])l[k]=1;delete db.bt[k]}
    if(!Object.keys(l).length)return ok(c,'Nenhum chefe em espera');everyone({t:'bt',l});log(c,'boss '+m.k);ok(c,'Chefe(s) liberado(s) para renascer')},
  resetpw(c,m){const id=uid(m.n),p=String(m.p||'');if(!id)return er(c,'Jogador não encontrado');if(ADM.has(id)&&id!==c.user)return er(c,'Não dá para trocar a senha de outro admin');
    if(p.length<4||p.length>32)return er(c,'A senha precisa ter de 4 a 32 caracteres');const u=db.users[id],s=crypto.randomBytes(8).toString('hex');
    hash(p,s).then(h=>{u.salt=s;u.hash=h;dropTokens(id);persist();const o=online(id);if(o&&id!==c.user)kickC(o,'Sua senha foi redefinida pelo administrador');log(c,'resetpw '+id);ok(c,'Senha de '+u0(id)+' redefinida')}).catch(()=>er(c,'Erro ao trocar a senha'))},
  stats(c){let b=0;for(const id in db.users)if(db.users[id].ban)b++;let on=0;for(const o of clients)if(o.user)on++;
    J(c,{t:'adm',r:'stats',on,users:Object.keys(db.users).length,ban:b,up:Math.floor((Date.now()-T0)/1000),mem:Math.round(process.memoryUsage().rss/1048576),mk:db.market.length,chat:db.chat.length,adm:[...ADM],bt:Object.keys(db.bt).length})},
  backup(c){snap();log(c,'backup');ok(c,'Backup feito em saves/bak')},
  log(c){let l=[];try{l=fs.readFileSync(LOG,'utf8').trim().split('\n').slice(-40)}catch(e){}J(c,{t:'adm',r:'log',l})}
};
const u0=id=>db.users[id]?db.users[id].nick:id;
const handle=(c,m)=>{if(!c.adm||!isAdmin(c.user)){c.adm=false;return}const f=AC[String(m.a||'')];if(!f||!Object.prototype.hasOwnProperty.call(AC,String(m.a)))return;
  try{f(c,m)}catch(e){console.log('Erro admin:',e&&e.stack||e);er(c,'Erro no servidor')}};
return{isAdmin,handle,sendGifts,ack,banMsg,muted,list:()=>[...ADM]}};
