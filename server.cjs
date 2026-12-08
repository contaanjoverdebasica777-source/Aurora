const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto'),os=require('os');
const PORT=process.env.PORT||3000,DIR=__dirname,DB=path.join(DIR,'dados.json');
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.mp3':'audio/mpeg','.ogg':'audio/ogg'};
let db={users:{},tokens:{}};try{db=JSON.parse(fs.readFileSync(DB,'utf8'))}catch(e){}
let dirty=0,writing=0;const persist=()=>{dirty=1};
setInterval(()=>{if(!dirty||writing)return;dirty=0;writing=1;let d;try{d=JSON.stringify(db)}catch(e){writing=0;return}
  fs.writeFile(DB+'.tmp',d,e=>{if(e){console.log('Erro ao salvar:',e.message);dirty=1;writing=0;return}
    fs.rename(DB+'.tmp',DB,e2=>{if(e2){console.log('Erro ao salvar:',e2.message);dirty=1}writing=0})})},6000);
const SD=path.join(DIR,'saves');try{fs.mkdirSync(SD,{recursive:true})}catch(e){}
const SV={},SVd=new Set(),sf=id=>path.join(SD,id+'.json');
/* repara numeros invalidos (null/NaN viram 0; nivel minimo 1) para o jogador nao ver "null" no XP e no ouro */
const fixSave=d=>{try{if(typeof d!=='string'||d.length<2)return d;const o=JSON.parse(d);if(!o||typeof o!=='object')return d;let ch=0;
  for(const k of ['gold','xp','pot','sp'])if(k in o&&(typeof o[k]!=='number'||!isFinite(o[k]))){o[k]=0;ch=1}
  if('lv' in o&&(typeof o.lv!=='number'||!isFinite(o.lv)||o.lv<1)){o.lv=1;ch=1}
  return ch?JSON.stringify(o):d}catch(e){return d}};
const getSave=id=>{if(!(id in SV)){let r='';try{r=fs.readFileSync(sf(id),'utf8')}catch(e){if(e.code!=='ENOENT')return'';r=''}const f=fixSave(r);SV[id]=f;if(f!==r)SVd.add(id)}return SV[id]};
const BK=path.join(SD,'bak');try{fs.mkdirSync(BK,{recursive:true})}catch(e){}
/* protecao: se um save forte for trocado por um bem mais fraco (ex.: nivel 1), guarda o antigo em saves/bak/ antes de sobrescrever */
const setSave=(id,d)=>{d=fixSave(d);try{const o=JSON.parse(getSave(id)||'{}'),n=JSON.parse(d);
  if(o&&(o.lv|0)>=5&&n&&(n.lv|0)<=Math.floor((o.lv|0)/2)){const f=path.join(BK,id+'-regressao-'+Date.now()+'.json');fs.writeFileSync(f,getSave(id));console.log('ATENCAO: save de',id,'caiu de nv',o.lv,'para',n.lv,'- antigo guardado em',f)}}catch(e){}
  SV[id]=d;SVd.add(id);try{const n=JSON.parse(d),u=db.users[id];if(u&&n&&n.lv>0){u.rk={lv:Math.min(100,n.lv|0),xp:n.xp|0,k:(n.v&&n.v.k)|0};persist()}}catch(e){}};
/* copia de seguranca de todos os saves a cada hora (mantem as ultimas 48 horas) */
const snap=()=>{try{const t=path.join(BK,new Date().toISOString().slice(0,13).replace('T','-'));fs.mkdirSync(t,{recursive:true});
  for(const id in db.users){const s=getSave(id);if(s)fs.writeFileSync(path.join(t,id+'.json'),s)}
  const l=fs.readdirSync(BK).filter(n=>/^\d{4}-\d\d-\d\d-\d\d$/.test(n)).sort();while(l.length>48)fs.rmSync(path.join(BK,l.shift()),{recursive:true,force:true})}catch(e){console.log('Erro no backup:',e.message)}};
setInterval(snap,3600000);setTimeout(snap,60000);
for(const id in db.users){const u=db.users[id];if(typeof u.save==='string'){if(u.save)try{fs.writeFileSync(sf(id),u.save)}catch(e){}delete u.save;dirty=1}}
setInterval(()=>{for(const id of [...SVd]){SVd.delete(id);const d=SV[id];fs.writeFile(sf(id)+'.tmp',d,e=>{if(e){SVd.add(id);return}fs.rename(sf(id)+'.tmp',sf(id),e2=>{if(e2)SVd.add(id)})})}},4000);
const flush=()=>{try{for(const id of SVd)fs.writeFileSync(sf(id),SV[id]);fs.writeFileSync(DB,JSON.stringify(db))}catch(e){}process.exit()};
process.on('uncaughtException',e=>console.log('Erro:',e&&e.stack||e));process.on('unhandledRejection',e=>console.log('Erro:',e));process.on('SIGINT',flush);process.on('SIGTERM',flush);
const hash=(p,s)=>new Promise((ok,no)=>crypto.scrypt(p,s,32,(e,k)=>e?no(e):ok(k.toString('hex'))));
db.chat=Array.isArray(db.chat)?db.chat.slice(-60):[];db.market=db.market||[];db.mid=db.mid||1;db.bt=db.bt||{};
/* migracao unica: esconde do ranking as contas abandonadas (reaparecem sozinhas se alguem entrar nelas) */
if(!db.hid1){for(const id of ['infelizmente','demon','goblinslayer','lucas'])if(db.users[id])db.users[id].hide=1;db.hid1=1;dirty=1}
const BRESP=k=>k===9?600000:300000; /* tempo de respawn dos chefes (ms): 5 min, Ceifador 10 min */
const btMsg=()=>{const n=Date.now(),l={};for(const k in db.bt){const r=db.bt[k]-n;if(r>0)l[k]=r;else delete db.bt[k]}return JSON.stringify({t:'bt',l})};
const btAll=()=>{const d=btMsg();for(const c of clients)if(c.user)send(c,d)};
let rosterDirty=1;const clients=new Set(),MAXL=[8,4,8,5,10,4,12,12,2,12,12];
/* painel bonito no terminal: mostra titulo, enderecos e tabela de jogadores online (id, nick, nivel) */
const getLanIp=()=>{try{const ifs=os.networkInterfaces();for(const k in ifs)for(const i of ifs[k])if(i.family==='IPv4'&&!i.internal)return i.address}catch(e){}return null};
const pad=(s,n)=>{s=String(s);return s.length>=n?s.slice(0,n-1)+'…':s+' '.repeat(n-s.length)};
const renderPanel=()=>{
  const list=[];for(const c of clients)if(c.user)list.push({id:c.user,nick:c.nick,lv:c.lv|0});
  list.sort((a,b)=>b.lv-a.lv||a.nick.localeCompare(b.nick));
  const lan=getLanIp(),L=[];
  L.push('\x1b[36m┌──────────────────────────────────────────────┐\x1b[0m');
  L.push('\x1b[36m│\x1b[0m \x1b[1m🌞 AURORA - A Lenda do Cristal Solar\x1b[0m           \x1b[36m│\x1b[0m');
  L.push('\x1b[36m└──────────────────────────────────────────────┘\x1b[0m');
  L.push('');
  L.push('  Neste celular:        http://localhost:'+PORT);
  if(lan)L.push('  Amigos (mesmo Wi-Fi): http://'+lan+':'+PORT);
  L.push('');
  L.push('  Ctrl+C para parar.');
  L.push('');
  L.push('  \x1b[1mJogadores online: '+list.length+'\x1b[0m');
  L.push('  \x1b[2m'+pad('ID',16)+pad('NICK',16)+'NÍVEL\x1b[0m');
  L.push('  '+'-'.repeat(38));
  if(!list.length)L.push('  \x1b[2m(nenhum jogador conectado)\x1b[0m');
  for(const p of list)L.push('  '+pad(p.id,16)+pad(p.nick,16)+p.lv);
  L.push('');
  process.stdout.write('\x1b[2J\x1b[0f'+L.join('\n')+'\n');
};
setInterval(renderPanel,3000);
const okLook=l=>Array.isArray(l)&&l.length===11&&l.every((n,i)=>Number.isInteger(n)&&n>=0&&n<MAXL[i]);
/* ranking permanente: le os jogadores do Supabase (o disco do Render zera a cada deploy), assim quem sai do jogo continua no placar e nos pilares */
const SBU=process.env.SUPABASE_URL||'https://kysxfiaykzqzfwwznmxj.supabase.co',SBK=process.env.SUPABASE_KEY||'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imt5c3hmaWF5a3pxemZ3d3pubXhqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY0NjkyNTMsImV4cCI6MjExMjA0NTI1M30.K_TaThA_SAisunkAkYbEx3MPY8MZi_mOQXshnlj_jAk';
const SBH={apikey:SBK,Authorization:'Bearer '+SBK};
const RKF=path.join(DIR,'rank_cache.json');let sbTop=[];try{sbTop=JSON.parse(fs.readFileSync(RKF,'utf8'))}catch(e){}
const rkOf=s=>{try{const o=typeof s==='string'?JSON.parse(s):s;if(o&&o.lv>0)return{lv:Math.min(100,o.lv|0),xp:o.xp|0,k:(o.v&&o.v.k)|0}}catch(e){}return null};
const sbGet=async p=>{const r=await fetch(SBU+'/rest/v1/'+p,{headers:SBH});if(!r.ok)throw new Error('supabase '+r.status);return r.json()};
let sbBusy=0;const sbRefresh=async()=>{if(sbBusy||typeof fetch!=='function')return;sbBusy=1;
  try{const rows=await sbGet('players?select=username,rk:data->rk&limit=1000'),out=[],miss=[];
    for(const r of rows){const x=r.rk;if(x&&x.lv>0)out.push({n:r.username,lv:Math.min(100,x.lv|0),xp:x.xp|0,k:x.k|0,lk:okLook(x.lk)?x.lk:null});else miss.push(r.username)}
    for(let i=0;i<miss.length;i+=20){const q=miss.slice(i,i+20).map(n=>'"'+String(n).replace(/["\\]/g,'')+'"').join(',');
      const rs=await sbGet('players?username=in.('+encodeURIComponent(q)+')&select=username,sv:data->>save');
      for(const r of rs){const k=rkOf(r.sv);if(k)out.push({n:r.username,lv:k.lv,xp:k.xp,k:k.k,lk:null})}}
    sbTop=out;fs.writeFile(RKF,JSON.stringify(out),()=>{});topC.t=0}
  catch(e){console.log('Ranking Supabase:',e&&e.message)}sbBusy=0};
setTimeout(sbRefresh,1500);setInterval(sbRefresh,60000);
/* ranking: top 10 por nível, depois XP, depois abates (cache de 20 s) */
let topC={t:0,l:[]};
const topList=()=>{const n=Date.now();if(n-topC.t<20000)return topC.l;const a=[];
  for(const id in db.users){const u=db.users[id];if(u.hide)continue;let r=u.rk;
    if(!r){let s;try{s=JSON.parse(getSave(id)||'{}')}catch(e){continue}if(!s||!(s.lv>0))continue;r=u.rk={lv:Math.min(100,s.lv|0),xp:s.xp|0,k:(s.v&&s.v.k)|0};persist()}
    a.push({n:u.nick,lv:r.lv,xp:r.xp,k:r.k,lk:okLook(u.look)?u.look:null})}
  /* junta quem esta so no Supabase (offline / servidor reiniciado): ninguem some do ranking ao sair */
  const mp=new Map();a.forEach(e=>mp.set(String(e.n).toLowerCase(),e));
  for(const e of sbTop){const key=String(e.n).toLowerCase(),lu=db.users[key];if(lu&&lu.hide)continue;const o=mp.get(key);
    if(!o){const q={n:e.n,lv:e.lv,xp:e.xp,k:e.k,lk:e.lk||null};a.push(q);mp.set(key,q)}
    else if(e.lv>o.lv||(e.lv===o.lv&&(e.xp>o.xp||(e.xp===o.xp&&e.k>o.k)))){o.lv=e.lv;o.xp=e.xp;o.k=e.k;if(!o.lk&&e.lk)o.lk=e.lk}}
  a.sort((x,y)=>y.lv-x.lv||y.xp-x.xp||y.k-x.k);topC={t:n,l:a.slice(0,10)};return topC.l};
/* APAGAR_CONTAS_V2: apaga uma conta de vez (servidor, save, sessoes, anuncios e ranking). Usada pelo painel do admin e pelo arquivo apagar.json */
const apagarUma=id=>{id=String(id||'').trim().toLowerCase();if(!id||!db.users[id])return 0;
  for(const k in db.tokens)if(db.tokens[k]===id)delete db.tokens[k];
  delete db.users[id];delete SV[id];SVd.delete(id);try{fs.unlinkSync(sf(id))}catch(e){}
  db.market=db.market.filter(o=>o.sid!==id);
  sbTop=sbTop.filter(e=>String(e.n).toLowerCase()!==id);try{fs.writeFileSync(RKF,JSON.stringify(sbTop))}catch(e){}
  topC.t=0;persist();return 1};
const AF=path.join(DIR,'apagar.json');
const apagarContas=()=>{let l;try{l=JSON.parse(fs.readFileSync(AF,'utf8'))}catch(e){return}
  if(!Array.isArray(l))return;let n=0;for(const x of l)n+=apagarUma(x);
  try{fs.renameSync(AF,AF+'.feito')}catch(e){try{fs.unlinkSync(AF)}catch(e2){}}
  console.log('Contas apagadas do servidor:',n)};
setTimeout(apagarContas,2000);setInterval(apagarContas,30000);
function api(q,r,u){
  const out=(o,c)=>{r.writeHead(c||200,{'Content-Type':'application/json','Cache-Control':'no-store'});r.end(JSON.stringify(o))};
  const k=q.headers['x-tok'],id=k&&db.tokens[k]&&db.users[db.tokens[k]]?db.tokens[k]:'',p=u.slice(5);
  if(q.method==='GET'&&p==='ver'){fs.stat(path.join(DIR,'index.html'),(e,st)=>out({v:e?'':st.size+'-'+(st.mtimeMs|0),r:0,t:Date.now()}));return}
  if(q.method==='GET'&&p==='list')return out({l:db.market.map(o=>{const s=db.users[o.sid];return{...o,sn:s?s.nick:'?',lk:s&&okLook(s.look)?s.look:null}}),me:id,g:id?(db.users[id].pend|0):0});
  if(q.method==='GET'&&p==='top')return out({l:topList(),pv:Object.values(db.users).filter(u=>u.pv&&!u.hide).sort((x,y)=>y.pv.p-x.pv.p||y.pv.v-x.pv.v).slice(0,10).map(u=>({n:u.nick,p:u.pv.p,v:u.pv.v})),t:Date.now()});
  if(q.method==='GET'&&p==='admjs'){if(!id||!ADMIN.isAdmin(id)){r.writeHead(403);return r.end('')}
    return fs.readFile(path.join(DIR,'painel.adm'),(e,d)=>{if(e){r.writeHead(404);return r.end('')}r.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store'});r.end(d)})}
  if(q.method!=='POST')return out({err:'Pedido inválido'},405);
  let b='';q.on('data',d=>{b+=d;if(b.length>1e4)q.destroy()});
  q.on('end',()=>{let m={};try{m=JSON.parse(b||'{}')}catch(e){}
    if(!id)return out({err:'Entre na sua conta para usar o mercado'});
    const U=db.users[id];
    if(p==='sell'){const n=+m.q,pr=+m.price,item=String(m.item||'');
      if(!/^(pot|[ws]\d{1,2})$/.test(item)||!(n>=1&&n<=999&&n%1===0)||!(pr>=1&&pr<=99999&&pr%1===0))return out({err:'Anúncio inválido'});
      if(db.market.filter(o=>o.sid===id).length>=10)return out({err:'Limite de 10 itens à venda.'});
      db.market.push({id:db.mid++,sid:id,item,q:item==='pot'?n:1,price:pr});persist();return out({ok:1})}
    if(p==='cancel'){const i=db.market.findIndex(o=>o.id===m.id&&o.sid===id);if(i<0)return out({err:'Anúncio não encontrado'});const o=db.market.splice(i,1)[0];persist();return out({item:o.item,q:o.q})}
    if(p==='buy'){const i=db.market.findIndex(o=>o.id===m.id);if(i<0)return out({err:'Esse item já foi vendido'});const o=db.market[i];if(o.sid===id)return out({err:'Esse anúncio é seu'});
      db.market.splice(i,1);const S=db.users[o.sid];if(S)S.pend=(S.pend|0)+o.price;persist();return out({item:o.item,q:o.q})}
    if(p==='claim'){const g=U.pend|0;U.pend=0;persist();return out({g})}
    out({err:'Pedido inválido'},404)})}
const FC=new Map();
const srv=http.createServer((q,r)=>{
  let u=decodeURIComponent(q.url.split('?')[0]);if(u.startsWith('/api/'))return api(q,r,u);if(u==='/'||u==='')u='/index.html';
  const f=path.join(DIR,path.normalize(u)),ty=T[path.extname(f)];
  if(!f.startsWith(DIR)||!ty){r.writeHead(404);return r.end('Nao encontrado')}
  fs.stat(f,(e,st)=>{if(e||!st.isFile()){r.writeHead(404);return r.end('Nao encontrado')}
    const et='W/"'+st.size+'-'+(st.mtimeMs|0)+'"',h={'Content-Type':ty,'Cache-Control':'no-cache',ETag:et,Vary:'Accept-Encoding'};
    if(q.headers['if-none-match']===et){r.writeHead(304,h);return r.end()}
    const z=/\bgzip\b/.test(q.headers['accept-encoding']||'')&&/^\.(html|js|css|svg)$/.test(path.extname(f)),ck=f+(z?'z':'');let c=FC.get(ck);
    const go=c=>{if(z)h['Content-Encoding']='gzip';h['Content-Length']=c.d.length;r.writeHead(200,h);r.end(c.d)};
    if(c&&c.et===et)return go(c);
    fs.readFile(f,(e2,d)=>{if(e2){r.writeHead(404);return r.end('Nao encontrado')}
      if(!z){c={et,d};FC.set(ck,c);return go(c)}
      require('zlib').gzip(d,{level:6},(e3,g)=>{c={et,d:e3?d:g};if(e3)delete h['Content-Encoding'];FC.set(ck,c);go(c)})})})
});
function send(c,data,op=1){if(c.sock.destroyed||c.sock.writableLength>262144)return;const p=Buffer.isBuffer(data)?data:Buffer.from(data),n=p.length;let h;
  if(n<126)h=Buffer.from([128|op,n]);else if(n<65536){h=Buffer.alloc(4);h[0]=128|op;h[1]=126;h.writeUInt16BE(n,2)}else{h=Buffer.alloc(10);h[0]=128|op;h[1]=127;h.writeBigUInt64BE(BigInt(n),2)}
  c.sock.write(Buffer.concat([h,p]))}
const J=(c,o)=>send(c,JSON.stringify(o));

/* ===== TROCA segura em 2 fases: o servidor guarda ofertas e confirmacoes e so conclui quando os DOIS lados reservaram os itens ===== */
db.trd=db.trd||{};const TRD=new Map();
const tNick=n=>{for(const x of clients)if(x.user&&x.nick===n)return x};
const tOf=n=>{for(const T of TRD.values())if(T.a===n||T.b===n)return T};
const tOth=s=>s==='a'?'b':'a';
const tClean=o=>{o=o&&typeof o==='object'?o:{};const num=(x,M)=>Math.max(0,Math.min(M,Math.floor(+x)||0)),it=[],wl={},m={};
  for(const x of Array.isArray(o.it)?o.it:[]){if(typeof x==='string'&&/^([wsar]\d{1,2}|v\.(cl|au|mt|sk)\.[a-z]{2,8})$/.test(x)&&x!=='v.cl.ag'&&!it.includes(x)&&it.length<24){it.push(x);if(x[0]==='w')wl[x]=num(o.wl&&o.wl[x],10)}}
  for(let i=0;i<30;i++){const n=num(o.m&&o.m['m'+i],999);if(n)m['m'+i]=n}
  return{g:num(o.g,1e7),gm:num(o.gm,1e6),p:num(o.p,999),al:num(o.al,9999),m,it,wl}};
const tSnap=T=>{for(const s of ['a','b']){const x=tNick(T[s]);if(x)J(x,{t:'trs',w:T[tOth(s)],my:T.o[s],th:T.o[tOth(s)],mk:T.k[s],tk:T.k[tOth(s)],r:T.r,ph:T.ph})}};
const tEnd=(T,why,except)=>{TRD.delete(T.key);
  if(T.ph===1&&T.id){db.trd[T.id]={a:T.a,b:T.b,st:'x',pa:1,pb:1,t:Date.now()};persist();for(const s of ['a','b']){const x=tNick(T[s]);if(x)J(x,{t:'tra',id:T.id,m:x===except?'':(why||'')})}}
  else for(const s of ['a','b']){const x=tNick(T[s]);if(x)J(x,{t:'trx',m:x===except?'':(why||'Troca cancelada.')})}};
const tCommit=T=>{TRD.delete(T.key);db.trd[T.id]={a:T.a,b:T.b,st:'c',pa:1,pb:1,g:{a:T.o.a,b:T.o.b},t:Date.now()};persist();
  for(const s of ['a','b']){const x=tNick(T[s]);if(x)J(x,{t:'trc',id:T.id,get:T.o[tOth(s)]})}};
const tAck=(c,id)=>{const e=db.trd[id];if(!e)return;if(e.a===c.nick)e.pa=0;if(e.b===c.nick)e.pb=0;if(!e.pa&&!e.pb)delete db.trd[id];persist()};
const tSend1=(c,id,e)=>{const s=e.a===c.nick?'a':e.b===c.nick?'b':null;if(!s||!e['p'+s])return;if(e.st==='c')J(c,{t:'trc',id,get:e.g[tOth(s)]});else J(c,{t:'tra',id,m:''})};
const tPend=c=>{if(!c.nick||!c.user)return;for(const id in db.trd)tSend1(c,id,db.trd[id])};
const tDrop=c=>{if(!c.nick)return;const T=tOf(c.nick);if(T&&!tNick(c.nick))tEnd(T,c.nick+' desconectou.')};
setInterval(()=>{const now=Date.now();for(const T of [...TRD.values()]){if(T.ph===-1&&now-T.tm>30000)tEnd(T,'O pedido de troca expirou.');else if(T.ph===1&&now-T.tm>10000)tEnd(T,'A troca demorou demais e foi cancelada. Itens devolvidos.');else if(T.ph===0&&now-T.tm>900000)tEnd(T,'Troca cancelada por inatividade.')}
  for(const id in db.trd){if(now-(db.trd[id].t|0)>7*864e5)delete db.trd[id]}},2000);
const tMsg=(c,m)=>{const now=Date.now();if(now-(c.tt|0)>5000){c.tt=now;c.tn=0}if(++c.tn>40)return;const a=String(m.a||''),me=c.nick;
  if((a==='req'||a==='acc')&&m.v!==3)return J(c,{t:'trx',m:'Atualize o jogo para trocar.'});
  if(a==='req'){const w=String(m.w||''),o=tNick(w);if(!o||w===me)return J(c,{t:'trx',m:'Jogador offline.'});if(tOf(me)||tOf(w))return J(c,{t:'trx',m:'Já existe uma troca em andamento.'});
    const key=me+'|'+w;TRD.set(key,{key,a:me,b:w,ph:-1,o:{a:null,b:null},k:{a:0,b:0},r:0,id:null,rd:{a:0,b:0},tm:now});J(o,{t:'trq',n:me});return}
  if(a==='ack')return tAck(c,String(m.id||''));
  if(a==='tq'){const T=tOf(me);for(const id of (Array.isArray(m.ids)?m.ids:[]).slice(0,20).map(String)){const e=db.trd[id];if(e)tSend1(c,id,e);else if(!(T&&T.ph===1&&T.id===id))J(c,{t:'tra',id,m:''})}return}
  const T=tOf(me);if(!T)return;const s=T.a===me?'a':'b',ot=tOth(s);
  if(a==='acc'&&T.ph===-1&&s==='b'){T.ph=0;T.tm=now;T.o.a=tClean();T.o.b=tClean();tSnap(T)}
  else if(a==='dec'&&T.ph===-1&&s==='b')tEnd(T,me+' recusou a troca.',c);
  else if(a==='cancel')tEnd(T,me+' cancelou a troca.',c);
  else if(a==='off'&&T.ph===0){T.o[s]=tClean(m.o);T.k.a=0;T.k.b=0;T.r++;T.tm=now;tSnap(T)}
  else if(a==='ok'&&T.ph===0){if((m.r|0)!==T.r)return tSnap(T);T.k[s]=1;T.tm=now;
    if(T.k.a&&T.k.b){T.ph=1;T.id=crypto.randomBytes(8).toString('hex');T.rd={a:0,b:0};T.tm=now;for(const q of ['a','b']){const x=tNick(T[q]);if(x)J(x,{t:'trp',id:T.id,give:T.o[q],get:T.o[tOth(q)]})}}else tSnap(T)}
  else if(a==='rdy'&&T.ph===1&&String(m.id)===T.id){if(!m.ok)return tEnd(T,'Troca falhou: itens indisponíveis. Nada foi trocado.');T.rd[s]=1;if(T.rd.a&&T.rd.b)tCommit(T)}};
/* ===== PVP 1v1 (parte 1): fila de matchmaking ===== */
const PVQ=[],PVT=120000;
const pvOut=c=>{const i=PVQ.indexOf(c);if(i>=0)PVQ.splice(i,1)};
/* revanche: lembra o par por 35 s depois do fim do duelo */
const pvNoRe=c=>{const o=c.pvr;c.pvr=null;c.pvk=0;if(o&&o.pvr===c){o.pvr=null;o.pvk=0;J(o,{t:'pvr',a:'no',m:(c.nick||'Oponente')+' não quer revanche.'})}};
/* ranking PvP: vitoria +25, derrota -15 (nunca abaixo de 0) */
const pvStat=id=>{const u=db.users[id];return u?(u.pv||(u.pv={p:0,v:0,d:0})):{p:0,v:0,d:0}};
const pvScore=(w,l)=>{const a=pvStat(w.user),b=pvStat(l.user),lost=Math.min(15,b.p);a.p+=25;a.v++;b.p-=lost;b.d++;persist();return{[w.nick]:'+25 pontos (total '+a.p+')',[l.nick]:'-'+lost+' pontos (total '+b.p+')'}};
const pvStart=(c,o,t)=>{c.pvg=o.pvg=0;c.pvrd=o.pvrd=0;c.pvst=o.pvst=t};
const pvFree=(c,why)=>{pvNoRe(c);const o=c.pvo;c.pvo=null;if(o&&o.pvo===c){o.pvo=null;const n=(c.nick||'Oponente')+(why||' saiu do duelo');
  /* saida nos primeiros 8 s cancela a partida, sem vencedor */
  if(Date.now()-c.pvst<8000){const x={t:'pvc',m:'Partida cancelada: '+n+'.'};J(o,x);J(c,x)}else{pvScore(o,c);J(o,{t:'pvl',m:n+'.'})}}};
const pvMsg=(c,m)=>{if(!c.user||!c.nick)return J(c,{t:'pvx',m:'Entre na sua conta para jogar PvP.'});
  const now=Date.now();
  if(m.a==='join'){if(now-(c.pvt|0)<500)return;c.pvt=now;if(c.pvo)return;pvNoRe(c);if(PVQ.includes(c))return J(c,{t:'pvw'});
    let o=null;while(PVQ.length){const x=PVQ.shift();if(x!==c&&clients.has(x)&&x.user&&x.user!==c.user&&!x.pvo){o=x;break}}
    if(!o){PVQ.push(c);c.pvs=now;return J(c,{t:'pvw'})}
    c.pvo=o;o.pvo=c;pvStart(c,o,now);J(c,{t:'pvm',o:o.nick,lv:o.lv|0});J(o,{t:'pvm',o:c.nick,lv:c.lv|0})}
  else if(m.a==='again'){const o=c.pvr;
    if(!o||o.pvr!==c||!clients.has(o)||!o.user||o.pvo||c.pvo||now-c.pvrt>35000)return J(c,{t:'pvr',a:'no',m:'Revanche indisponível.'});
    if(c.pvk)return;c.pvk=1;if(!o.pvk)return J(o,{t:'pvr',a:'ask'});
    c.pvr=o.pvr=null;c.pvk=o.pvk=0;pvOut(c);pvOut(o);c.pvo=o;o.pvo=c;pvStart(c,o,now);
    J(c,{t:'pvr',a:'go',o:o.nick});J(o,{t:'pvr',a:'go',o:c.nick})}
  else if(m.a==='leave'){pvOut(c);pvFree(c);J(c,{t:'pvl',m:''})}};
setInterval(()=>{const now=Date.now();for(const c of [...PVQ])if(!clients.has(c)||now-c.pvs>PVT){pvOut(c);if(clients.has(c))J(c,{t:'pvl',m:'Nenhum oponente encontrado. Tente de novo.'})}},5000);
/* ===== PVP 1v1 (parte 2): golpes, vida do oponente e fim do duelo ===== */
const pvNum=(v,d,lo,hi)=>Number.isFinite(+v)?Math.max(lo,Math.min(hi,+v)):d;
const pvCombat=(c,m)=>{const o=c.pvo;if(!c.user||!o||o.pvo!==c||!clients.has(o))return;const now=Date.now();
  if(m.t==='pvh'){/* golpe: so repassa ao oponente do duelo, com limite de ritmo e de dano */
    if(now-(+c.pvht||0)<90)return;c.pvht=now;
    J(o,{t:'pvh',n:c.nick,d:pvNum(m.d,0,0,600)|0,k:/^[a-z]$/.test(String(m.k||''))?m.k:'n',an:pvNum(m.an,0,-7,7),cb:pvNum(m.cb,0,0,9)|0,ch:pvNum(m.ch,1,1,99)|0})}
  else if(m.t==='pva'){/* vida atual de quem apanhou, para o atacante ver a barra */
    J(o,{t:'pva',hp:pvNum(m.hp,0,0,999999)|0,mx:pvNum(m.mx,1,1,999999)|0,st:pvNum(m.st,0,0,200)|0,rs:m.rs?1:0})}
  else if(m.t==='pvd'){/* quem morreu avisa; os dois recebem o resultado e o duelo acaba */
    if(now-(c.pvrd||0)<3000)return;c.pvrd=o.pvrd=now;o.pvg=(o.pvg|0)+1;
    const s={[o.nick]:o.pvg,[c.nick]:c.pvg|0};
    if(o.pvg<2){const x={t:'pvn',w:o.nick,s};J(c,x);J(o,x);return}
    const pts=pvScore(o,c);c.pvo=null;o.pvo=null;c.pvr=o;o.pvr=c;c.pvk=o.pvk=0;c.pvrt=o.pvrt=now;const r={t:'pve',w:o.nick,l:c.nick,s,pts};J(c,r);J(o,r)}};
const ADMIN=require('./admin.cjs')({db,clients,J,send,persist,getSave,hash,snap,DIR,hostOf:a=>hostOf(a),apagarUma});
function frames(c){for(;;){const b=c.buf;if(b.length<2)return;const op=b[0]&15,m=b[1]&128;let len=b[1]&127,o=2;
  if(len===126){if(b.length<4)return;len=b.readUInt16BE(2);o=4}else if(len===127){if(b.length<10)return;len=Number(b.readBigUInt64BE(2));o=10}
  if(len>2e6){c.sock.destroy();return}const need=o+(m?4:0)+len;if(b.length<need)return;
  let p=b.slice(o+(m?4:0),need);if(m){const k=b.slice(o,o+4);p=Buffer.from(p);for(let i=0;i<p.length;i++)p[i]^=k[i&3]}
  c.buf=b.slice(need);if(op===8){c.sock.end();return}if(op===9){send(c,p,10);continue}
  if(op===1)try{const str=p.toString();onMsg(c,JSON.parse(str),str)}catch(e){}}}
function enter(c,id,k){setTimeout(()=>{try{tPend(c)}catch(e){}},2500);const bm=ADMIN.banMsg(id);if(bm){J(c,{t:'err',m:bm,tok:1});return}
  for(const o of clients)if(o!==c&&o.user===id){J(o,{t:'err',m:'Sua conta entrou em outro lugar'});o.user=null;o.sock.end()}
  k=k||crypto.randomBytes(16).toString('hex');db.tokens[k]=id;const u=db.users[id];u.seen=Date.now();delete u.hide;persist();c.user=id;c.adm=ADMIN.isAdmin(id);c.nick=u.nick;c.seen=0;
  c.look=u.look||null;c.lkv=(c.lkv|0)+1;c.sl={};c.last='';c.lv=1;try{const sv=JSON.parse(getSave(id)||'{}');if(sv&&sv.lv>0)c.lv=Math.min(999,sv.lv|0)}catch(e){}rosterDirty=1;J(c,{t:'ok',n:u.nick,k,save:getSave(id),look:c.look,adm:c.adm?1:0});ADMIN.sendGifts(c);J(c,{t:'chath',l:db.chat});send(c,btMsg());renderPanel()}
function onMsg(c,m,raw){
  if(m.t==='reg'||m.t==='login'){const n=String(m.n||'').trim(),p=String(m.p||''),id=n.toLowerCase();
    if(!/^[A-Za-z0-9_]{3,14}$/.test(n))return J(c,{t:'err',m:'Apelido: 3 a 14 letras, números ou _'});
    if(p.length<4||p.length>32)return J(c,{t:'err',m:'A senha precisa ter de 4 a 32 caracteres'});
    if(c.busy)return;c.busy=1;
    (async()=>{try{
      if(m.t==='reg'){if(db.users[id])return J(c,{t:'err',m:'Esse apelido já existe'});const s=crypto.randomBytes(8).toString('hex'),h=await hash(p,s);if(db.users[id])return J(c,{t:'err',m:'Esse apelido já existe'});db.users[id]={nick:n,salt:s,hash:h};persist();return enter(c,id)}
      const u=db.users[id];if(!u||u.hash!==await hash(p,u.salt))return J(c,{t:'err',m:'Apelido ou senha incorretos'});enter(c,id)
    }catch(e){J(c,{t:'err',m:'Erro no servidor, tente de novo'})}finally{c.busy=0}})();return}
  if(m.t==='tok'){const id=db.tokens[m.k];if(!id||!db.users[id])return J(c,{t:'err',m:'Sessão expirada, entre de novo',tok:1});return enter(c,id,m.k)}
  if(!c.user)return;
  if(m.t==='pos'){const a2=+m.a||0;if(a2!==c.a||!c.seen||m.ne){c.rl=null;c.host=false;c.asince=Date.now()}c.nb=m.nb?1:0;c.mo=m.mo?1:0;c.sb=m.sb?1:0;c.bty=Math.max(0,Math.min(2,m.bt|0));c.fx=m.fx<0?-1:1;c.w=Math.max(0,Math.min(999,m.w|0));if(Array.isArray(m.q)&&m.q.length===4&&m.q.every(v=>typeof v==='string'&&/^[a-z0-9]{0,4}$/.test(v))){const j=m.q.join(',');if(j!==c.qj){c.qj=j;c.q=m.q;c.lkv=(c.lkv|0)+1}}c.pt=Date.now();const lv=Math.max(1,Math.min(999,+m.lv||1));if(lv!==c.lv)rosterDirty=1;c.x=+m.x||0;c.y=+m.y||0;c.a=a2;c.lv=lv;c.seen=1}
  else if(m.t==='atk'){const now=Date.now();if(now-c.at>1000){c.at=now;c.an=0}if(++c.an>14||!c.seen)return;const k=String(m.k||'');if(!/^[a-z][a-z0-9]$/.test(k))return;
    const num=(v,d,lo,hi)=>Number.isFinite(+v)?Math.max(lo,Math.min(hi,+v)):d,
    s=JSON.stringify({t:'atk',n:c.nick,k,w:num(m.w,0,0,99)|0,f:num(m.f,0,-7,7),sd:m.sd<0?-1:1,cb:num(m.cb,0,0,2)|0,cl:/^[a-z]{2}$/.test(m.cl)?m.cl:'',sk:/^[a-z]{3}$/.test(m.sk)?m.sk:'',d:num(m.d,0,0,420)|0,x:num(m.x,c.x,-99999,99999)|0,y:num(m.y,c.y,-99999,99999)|0});
    for(const o of clients)if(o!==c&&o.user&&o.seen&&o.a===c.a)send(o,s)}
  else if(m.t==='es'){if(!c.host||!c.seen||!raw||raw.length>60000)return;for(const o of clients)if(o!==c&&o.user&&o.seen&&o.a===c.a&&!o.host)send(o,raw)}
  else if(m.t==='hit'){const now=Date.now();if(now-c.ht>1000){c.ht=now;c.hn=0}if(++c.hn>60||!c.seen||c.host)return;if(!(m.id==='b'||Number.isInteger(m.id)))return;
    const h=hostOf(c.a);if(!h)return;const num=(v,d,lo,hi)=>Number.isFinite(+v)?Math.max(lo,Math.min(hi,+v)):d;
    send(h,JSON.stringify({t:'hit',n:c.nick,id:m.id,dm:num(m.dm,0,0,99999)|0,an:num(m.an,0,-7,7),kb:num(m.kb,0,0,30),cr:m.cr?1:0,st:Array.isArray(m.st)?m.st.slice(0,6).map(v=>num(v,0,0,999)|0):null}))}
  else if(m.t==='ek'||m.t==='bk'){if(!c.host||!Array.isArray(m.to))return;const num=(v,lo,hi)=>Number.isFinite(+v)?Math.max(lo,Math.min(hi,+v))|0:0;
    const e=m.e||{},s2=JSON.stringify(m.t==='ek'?{t:'ek',e:{t:String(e.t||'').slice(0,12),x:num(e.x,-99999,99999),y:num(e.y,-99999,99999),xp:num(e.xp,0,99999),g:num(e.g,0,99999)}}:{t:'bk',k:num(m.k,0,99)});
    for(const o of clients)if(o!==c&&o.user&&o.a===c.a&&m.to.includes(o.nick))send(o,s2)}
  else if(m.t==='hurt'){if(!c.host||typeof m.to!=='string')return;for(const o of clients)if(o!==c&&o.user&&o.a===c.a&&o.nick===m.to){send(o,JSON.stringify({t:'hurt',d:Math.max(0,Math.min(9999,+m.d|0)),r:m.r?1:0}));break}}
  else if(m.t==='lvs'||m.t==='lvu'||m.t==='lvh'){try{lvMsg(c,m,raw)}catch(e){}}
  else if(m.t==='bdie'){const k=m.k|0;if(!c.seen||k<0||k>30||(db.bt[k]>Date.now()))return;db.bt[k]=Date.now()+BRESP(k);persist();btAll()}
  else if(m.t==='chat'){const SXP='\u2063SX',t=String(m.m||'').replace(/[\u0000-\u001f]/g,' ');const now=Date.now();if(now-(c.ct|0)>5000){c.ct=now;c.cn=0}
    if(t.startsWith(SXP)){if(t.length>8000||++c.cn>40)return;let o;try{o=JSON.parse(t.slice(SXP.length))}catch(e){return}if(!o||typeof o.to!=='string')return;
      const d=JSON.stringify({t:'chat',n:c.nick,m:t});for(const x of clients)if(x.user&&x.nick===o.to)send(x,d);return}
    const mu=ADMIN.muted(c.user);if(mu)return J(c,{t:'chat',n:null,m:'Você está silenciado por mais '+Math.ceil(mu/60000)+' min.'});
    const tt=t.trim().slice(0,120);if(!tt)return;if(++c.cn>6)return J(c,{t:'chat',n:null,m:'Calma! Você está mandando mensagens rápido demais.'});
    const e={n:c.nick,m:tt};db.chat.push(e);if(db.chat.length>60)db.chat.splice(0,db.chat.length-60);persist();const d=JSON.stringify({t:'chat',...e});for(const x of clients)if(x.user)send(x,d)}
  else if(m.t==='sum'){const now=Date.now();if(now-(c.sut|0)<3000||!c.seen)return;c.sut=now;const b=String(m.b||'');if(!/^[a-z0-9_]{1,16}$/.test(b))return;
    const h=hostOf(c.a);if(!h||h===c)return J(c,{t:'sr',ok:0,b,m:'Ninguém controla esta área agora. Tente de novo.'});send(h,JSON.stringify({t:'sum',n:c.nick,b}))}
  else if(m.t==='sr'){if(!c.host||typeof m.to!=='string')return;for(const o of clients)if(o!==c&&o.user&&o.a===c.a&&o.nick===m.to){send(o,JSON.stringify({t:'sr',ok:m.ok?1:0,b:String(m.b||'').slice(0,16),m:String(m.m||'').slice(0,140)}));break}}
  else if(m.t==='trd'&&c.user){tMsg(c,m)}
  else if(m.t==='pvq'){pvMsg(c,m)}
  else if(m.t==='pvv'){const now=Date.now();if(now-(+c.vt||0)>1000){c.vt=now;c.vn=0}if(++c.vn>40||!c.seen||!raw||raw.length>30000)return;
    const l=x=>(Array.isArray(x)?x.slice(0,60):[]).filter(o=>o&&typeof o==='object');
    const d=JSON.stringify({t:'pvv',n:c.nick,a:c.a,s:l(m.s),p:l(m.p),r:l(m.r),q:l(m.q)});for(const o of clients)if(o!==c&&o.user&&o.seen&&o.a===c.a)send(o,d)}
  else if(m.t==='pvh'||m.t==='pva'||m.t==='pvd'){pvCombat(c,m)}
  else if(m.t==='adm'){ADMIN.handle(c,m)}
  else if(m.t==='gack'){ADMIN.ack(c.user,m.l)}
  else if(m.t==='look'){if(okLook(m.l)){db.users[c.user].look=m.l;c.look=m.l;c.lkv++;persist()}}
  else if(m.t==='save'&&typeof m.d==='string'&&m.d.length<300000){setSave(c.user,m.d)}}
srv.on('upgrade',(req,sock)=>{const k=req.headers['sec-websocket-key'];if(!k){sock.destroy();return}
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+crypto.createHash('sha1').update(k+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')+'\r\n\r\n');
  sock.setNoDelay(true);sock.setKeepAlive(true,20000);
  const c={sock,alive:Date.now(),buf:Buffer.alloc(0),user:null,nick:'',x:0,y:0,a:5,lv:1,seen:0,at:0,an:0,lkv:0,sl:{},last:'',busy:0,pt:0,nb:0,host:false,rl:null,pc:-1,asince:0,ht:0,hn:0};clients.add(c);
  sock.on('data',d=>{c.alive=Date.now();c.buf=Buffer.concat([c.buf,d]);frames(c)});
  const drop=()=>{if(clients.delete(c)&&c.user){rosterDirty=1;renderPanel()}c.host=false;try{pvOut(c);pvFree(c,' perdeu a conexão')}catch(e){}try{tDrop(c)}catch(e){}};sock.on('close',drop);sock.on('error',drop)});
const hostOf=a=>{for(const o of clients)if(o.user&&o.host&&o.a===a)return o;return null};
function elect(now){const by=new Map();for(const c of clients)if(c.user&&c.seen){let l=by.get(c.a);if(!l)by.set(c.a,l=[]);l.push(c)}
  for(const [a,list] of by){const ok=c=>now-c.pt<1500;let h=list.find(c=>c.host)||null;
    if(h&&!ok(h)&&list.some(ok)){h.host=false;h=null}
    if(!h){const pool=list.some(ok)?list.filter(ok):list;h=pool.find(c=>c.nb)||pool.reduce((m,c)=>c.asince<m.asince?c:m)}
    else{const nw=list.find(c=>c!==h&&c.rl==null&&c.nb&&ok(c));if(!h.nb&&nw)h=nw}
    list.forEach(c=>{c.host=c===h});const peers=list.length-1;
    for(const c of list){if(c.rl!==c.host||c.pc!==peers){c.rl=c.host;c.pc=peers;J(c,{t:'role',h:c.host?1:0,p:peers})}}}}
let lastRo=0,lastBt=0,lastEl=0,lastPing=0;
setInterval(()=>{const t0=Date.now();if(t0-lastEl>=200){lastEl=t0;elect(t0)}
  if(t0-lastPing>20000){lastPing=t0;for(const c of clients){if(t0-c.alive>60000){c.sock.destroy();continue}send(c,'',9)}}
  const by=new Map();
  for(const c of clients)if(c.user&&c.seen){let g=by.get(c.a);if(!g)by.set(c.a,g={l:[],s:[]});
    g.l.push(c);g.s.push(JSON.stringify({n:c.nick,x:c.x|0,y:c.y|0,a:c.a,lv:c.lv,mo:c.mo|0,sb:c.sb?1:undefined,bt:c.sb?(c.bty|0):undefined,fx:c.fx<0?-1:1,w:c.w|0,q:c.q||undefined,dv:c.adm?1:undefined}))}
  for(const c of clients){if(!c.user||c.sock.writableLength>65536)continue;const g=by.get(c.a),l=[],here={};
    if(g)for(let i=0;i<g.l.length;i++){const o=g.l[i];if(o===c)continue;here[o.nick]=1;let e=g.s[i];
      if(c.sl[o.nick]!==o.lkv){c.sl[o.nick]=o.lkv;e=e.slice(0,-1)+',"lk":'+JSON.stringify(o.look||null)+'}'}l.push(e)}
    for(const k in c.sl)if(!here[k])delete c.sl[k];
    const d='{"t":"pl","l":['+l.join(',')+']}';if(d===c.last)continue;c.last=d;send(c,d)}
  const now=Date.now();if(now-lastBt>8000){lastBt=now;btAll()}
  if(rosterDirty||now-lastRo>2500){rosterDirty=0;lastRo=now;const R=[];for(const c of clients)if(c.user)R.push([c.nick,c.lv|0]);const d=JSON.stringify({t:'on',l:R});for(const c of clients)if(c.user)send(c,d)}},50);
/* ===== LEVIATA compartilhado: o servidor guarda vida, nascimento e respawn; o host da area simula a IA e manda o estado ===== */
const LVMH=1000000,LV_RESP=600000,LV_CD=180000,LV_IDLE=300000,LV_EMPTY=120000;
const LV={on:0,id:0,hp:LVMH,x:0,y:0,a:5,s:null,by:{},cd:0,act:0,eS:0};
db.lvr=+db.lvr||0;
const lvInfo=c=>{const here=LV.on&&c.a===LV.a;return JSON.stringify({t:'lvi',on:here?1:0,id:here?LV.id:0,hp:LV.hp,mh:LVMH,x:LV.x,y:LV.y,s:here?LV.s:null,rs:Math.max(0,db.lvr-Date.now())})};
const lvGone=()=>{LV.on=0;LV.s=null;LV.by={};LV.eS=0;LV.cd=Date.now()+LV_CD;for(const o of clients)o.lvk=-1};
const lvDie=killer=>{LV.on=0;LV.s=null;LV.eS=0;db.lvr=Date.now()+LV_RESP;persist();
  const by=Object.keys(LV.by).filter(n=>LV.by[n]>=LVMH*.01),d=JSON.stringify({t:'lvx',k:killer,by,rs:LV_RESP});LV.by={};
  for(const o of clients)if(o.user&&o.seen){if(o.a===LV.a)send(o,d);o.lvk=-1}};
const lvMsg=(c,m,raw)=>{if(!c.user||!c.seen)return;const now=Date.now(),num=(v,d,lo,hi)=>Number.isFinite(+v)?Math.max(lo,Math.min(hi,+v)):d;
  if(m.t==='lvs'){if(LV.on||now<db.lvr)return;if(!m.home&&now<LV.cd)return;if(now-(c.lst||0)<2000)return;c.lst=now;
    const x=num(m.x,NaN,0,99999),y=num(m.y,NaN,0,99999);if(!Number.isFinite(x)||!Number.isFinite(y))return;
    LV.on=1;LV.id++;LV.hp=LVMH;LV.x=x|0;LV.y=y|0;LV.a=c.a;LV.s=null;LV.by={};LV.act=now;LV.eS=0;LV.cd=now+LV_CD;
    for(const o of clients)o.lvk=-1;return}
  if(!LV.on||c.a!==LV.a)return;
  if(m.t==='lvu'){if(!c.host||!m.s||typeof m.s!=='object'||!raw||raw.length>20000)return;if(now-(c.lut||0)<30)return;c.lut=now;
    LV.s=m.s;if(m.s.nr>0)LV.act=now;const d=JSON.stringify({t:'lvu',s:m.s});
    for(const o of clients)if(o!==c&&o.user&&o.seen&&o.a===LV.a&&!o.host)send(o,d);return}
  if(m.t==='lvh'){if(!c.lht||now-c.lht>1000){c.lht=now;c.lhn=0}if(++c.lhn>40)return;const d=num(m.d,0,0,99999)|0;if(d<1)return;
    LV.act=now;LV.hp=Math.max(0,LV.hp-d);LV.by[c.nick]=(LV.by[c.nick]||0)+d;
    const s=JSON.stringify({t:'lvd',n:c.nick,d,cr:m.cr?1:0,x:num(m.x,LV.x,-99999,99999)|0,y:num(m.y,LV.y,-99999,99999)|0,hp:LV.hp});
    for(const o of clients)if(o.user&&o.seen&&o.a===LV.a)send(o,s);
    if(LV.hp<=0)lvDie(c.nick)}};
let lvHb=0;
setInterval(()=>{try{const now=Date.now();
  if(LV.on){let n=0;for(const o of clients)if(o.user&&o.seen&&o.a===LV.a)n++;
    if(!n){if(!LV.eS)LV.eS=now;else if(now-LV.eS>LV_EMPTY)lvGone()}else LV.eS=0;
    if(LV.on&&now-LV.act>LV_IDLE)lvGone()}
  for(const c of clients){if(!c.user||!c.seen)continue;const want=LV.on&&c.a===LV.a?LV.id:0;if(c.lvk!==want){c.lvk=want;send(c,lvInfo(c))}}
  if(now-lvHb>8000){lvHb=now;for(const c of clients)if(c.user&&c.seen)send(c,lvInfo(c))}}catch(e){console.log('Erro leviata:',e&&e.message)}},100);

srv.listen(PORT,'0.0.0.0',renderPanel);
