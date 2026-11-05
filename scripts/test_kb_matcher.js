/* QA test for DHAHER-1 offline KB matcher (mirrors agent.js logic) */
const fs = require('fs');
const kb = JSON.parse(fs.readFileSync('/home/z/my-project/pages_site/eco_kb.json', 'utf8'));
const STOPW = { the:1,a:1,an:1,is:1,are:1,was:1,of:1,to:1,in:1,on:1,it:1,its:1,what:1,which:1,who:1,how:1,does:1,do:1,did:1,i:1,you:1,your:1,me:1,my:1,we:1,this:1,that:1,these:1,those:1,and:1,or:1,for:1,with:1,about:1,tell:1,can:1,could:1,please:1,apa:1,apakah:1,itu:1,yang:1,dan:1,siapa:1,ada:1,di:1,ke:1,dari:1,dengan:1,untuk:1,saya:1,kamu:1,bagaimana:1,kenapa:1,mengapa:1,saja:1 };
function qTokens(s){return String(s).toLowerCase().replace(/[^a-z0-9\- ]+/g,' ').split(/\s+/).filter(w=>w&&w.length>1&&!STOPW[w]);}
function kwHit(text,k){if(text.indexOf(k)===-1)return 0;if(k.indexOf(' ')!==-1)return /^[a-z0-9]/.test(k)?(new RegExp('\\b'+k.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\b').test(text)?4:0):4;if(/^[a-z0-9\-]+$/.test(k))return (new RegExp('\\b'+k.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\b').test(text)?2:0);return 1;}
function answerOffline(q,lang){
  const text=String(q).toLowerCase();const qtoks=qTokens(q);let best=null,bestScore=0;
  kb.forEach(item=>{if(!item)return;const ans=(lang==='id'?(item.id||item.en||item.a):(item.en||item.a||item.id));if(!ans)return;
    const kws=Array.isArray(item.q)?item.q:[];if(!kws.length)return;let score=0;
    kws.forEach(kw=>{const k=String(kw).toLowerCase();if(k)score+=kwHit(text,k);});
    if(qtoks.length){const covered={};kws.forEach(kw=>{qTokens(kw).forEach(kt=>{for(let i=0;i<qtoks.length;i++){if(qtoks[i]===kt||(kt.length>4&&qtoks[i].indexOf(kt)===0))covered[i]=1;}});});let cover=0;for(const c in covered)cover++;score+=cover;}
    if(score>bestScore){bestScore=score;best=item;}});
  if(!(best&&bestScore>=2))return null;
  return (lang==='id'?(best.id||best.en||best.a):(best.en||best.a||best.id));
}
const tests = [
  ['What is this lab?', 'en'],
  ['Is kuta a quant project?', 'en'],
  ['which mirrors are active?', 'en'],
  ['How do I contribute?', 'en'],
  ['What is BlackHornet?', 'en'],
  ['what is kalen?', 'en'],
  ['apa itu kuta?', 'id'],
  ['apa lab ini?', 'id'],
  ['does anything trade real money?', 'en'],
  ['what stage is jeumpallm?', 'en'],
  ['who are you?', 'en'],
  ['what is the meaning of life?', 'en'],
  ['digital marketing tips', 'en'],
];
for (const [q, lang] of tests) {
  const a = answerOffline(q, lang);
  console.log((a ? 'HIT ' : 'MISS') + ' [' + lang + '] ' + q + (a ? ' -> ' + a.slice(0, 72).replace(/\n/g, ' ') + '…' : ''));
}
