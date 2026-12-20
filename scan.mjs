// Print only file paths and revisions. No match contents enter CI logs.
import {execFileSync} from 'node:child_process';
import {readFileSync,readdirSync} from 'node:fs';
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:64*1024*1024});
const signatures=/mongodb(?:\+srv)?:\/\/[^/\s]+:[^/\s]+@|-----BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY-----|(?:gh[pousr]_|github_pat_|sk-proj-|AKIA|AIza)[\w-]{16,}|(?:JWT_SECRET|CLIENT_SECRET|API_KEY|MONGO_URI)\s*[:=]\s*["']?[A-Za-z0-9+/_.-]{16,}/i;
function check(path,data){
 data=data.replace(/MONGO_URI=your_mongodb_connection_string\b|JWT_SECRET=replace-with-a-long-random-string\b|mongodb\+srv:\/\/(?:USER:PASSWORD|<user>:<password>)@|JWT_SECRET\s*=\s*crypto\.randomUUID\(\)/g,'');
 if(signatures.test(data)||/(?:^|\/)\.env(?!\.example$)(?:\.|$)/.test(path)){
  console.error('Review potential secret in',path);process.exitCode=1;
 }
}
const seen=new Set();
for(const rev of git('rev-list','--all').trim().split('\n')){
 for(const line of git('ls-tree','-r',rev).trim().split('\n')){
  const [info,path]=line.split('\t');
  const oid=info.split(' ')[2];
  if(!seen.has(oid)||path.includes('.env'))check(rev+'/'+path,git('cat-file','blob',oid));
  seen.add(oid);
 }
}
for(const file of git('ls-files','--cached','--others','--exclude-standard').trim().split('\n'))check(file,readFileSync(file,'utf8'));
for(const file of readdirSync('client/dist',{recursive:true}))if(/\.(js|css|html)$/.test(file))check(file,readFileSync('client/dist/'+file,'utf8'));
console.log('Scanned working tree, built assets and',seen.size,'unique Git objects');
