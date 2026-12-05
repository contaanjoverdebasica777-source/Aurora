const fs=require('fs'), rl=require('readline').createInterface({input:process.stdin, output:process.stdout});
const C={r:'\x1b[31m',g:'\x1b[32m',y:'\x1b[33m',b:'\x1b[34m',m:'\x1b[35m',c:'\x1b[36m',w:'\x1b[37m',reset:'\x1b[0m',bold:'\x1b[1m'};
function load(){ try{return JSON.parse(fs.readFileSync('admins.json','utf8'))}catch(e){return []} }
function save(a){ fs.writeFileSync('admins.json', JSON.stringify(a)); }
function banner(){
console.clear();
console.log(C.m+C.bold+'╔══════════════════════════════════════╗');
console.log('║  ✨  A U R O R A  -  PAINEL ADM  ✨  ║');
console.log('╚══════════════════════════════════════╝'+C.reset);
console.log(C.c+'  👑  Painel Terminal  |  by Aurora'+C.reset);
console.log(C.y+'────────────────────────────────────────'+C.reset);
let a=load();
console.log(C.w+'  ADMs atuais: '+C.g+(a.join(', ')||'nenhum')+C.reset);
console.log(C.y+'────────────────────────────────────────'+C.reset);
console.log(C.g+'  [1] 👑 Dar ADM');
console.log(C.r+'  [2] ❌ Tirar ADM');
console.log(C.c+'  [3] 📋 Listar ADMs');
console.log(C.m+'  [4] 🚀 Atualizar pro Render (bash atualizar.sh)');
console.log(C.w+'  [0] 🚪 Sair'+C.reset);
console.log(C.y+'────────────────────────────────────────'+C.reset);
}
function ask(q){ return new Promise(r=>rl.question(q,r)); }
(async()=>{
let nick, arr;
while(true){
banner();
let op=await ask(C.bold+C.c+'  Escolhe uma opção > '+C.reset);
if(op==='1'){ nick=(await ask('  Nick pra virar ADM > ')).toLowerCase().trim(); arr=load(); if(!arr.includes(nick)) arr.push(nick); save(arr); console.log(C.g+'  ✅ '+nick+' agora é ADM!'+C.reset); }
else if(op==='2'){ nick=(await ask('  Nick pra tirar ADM > ')).toLowerCase().trim(); arr=load().filter(x=>x!==nick); save(arr); console.log(C.r+'  ✅ '+nick+' não é mais ADM.'+C.reset); }
else if(op==='3'){ console.log(C.c+'  📋 ADMs: '+load().join(', ')+C.reset); }
else if(op==='4'){ console.log(C.y+'  🚀 Rodando bash atualizar.sh...'+C.reset); require('child_process').execSync('bash atualizar.sh',{stdio:'inherit'}); }
else if(op==='0'){ console.log(C.m+'  👋 Flw! Até mais!'+C.reset); break; }
else { console.log(C.r+'  Opção inválida!'+C.reset); }
await ask(C.w+'  Aperta ENTER pra voltar...'+C.reset);
}
rl.close();
})();
