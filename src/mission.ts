import {config,type Signal} from './config.ts';
export type Notice={id:string;title:string;body:string;at:number;kind:'info'|'success'|'error'};
export type Session={version:3;start:number;end:number;status:'active'|'success'|'failure';solved:[boolean,boolean];finish:number|null;notices:Notice[];readMail:string[];drafts:[string,string];revealedLink:boolean;issuedSignals:string[];decodedSignals:string[];decodingSignals:Record<string,number>;deliveredMailIds:string[]};
export const KEY='obsidian-os-session-v3';
export function createSession(now:number):Session{return {version:3,start:now,end:now+600000,status:'active',solved:[false,false],finish:null,notices:[],readMail:[],drafts:['',''],revealedLink:false,issuedSignals:[],decodedSignals:[],decodingSignals:{},deliveredMailIds:config.initialMail.map(m=>m.id)}}
function eligible(s:Session,signal:Signal,now:number):boolean{
 if(s.status!=='active'||now<s.start||now>=s.end||s.solved[signal.task]||s.decodedSignals.includes(signal.id)||(signal.requiresHiddenLink&&s.revealedLink)||now<s.start+signal.afterSeconds*1000)return false;
 return !signal.group||!config.signals.some(other=>other.group===signal.group&&other.afterSeconds>signal.afterSeconds&&now>=s.start+other.afterSeconds*1000);
}
export function availableSignals(s:Session,now:number){return config.signals.filter(x=>s.issuedSignals.includes(x.id)&&eligible(s,x,now))}
function addNotice(s:Session,id:string,title:string,body:string,at:number):Session{return {...s,notices:[...s.notices,{id,title,body,at,kind:'info'}]}}
export function advance(s:Session,now:number):Session {
 if(s.status!=='active'||now<s.start)return s;
 if(now>=s.end)return {...s,status:'failure',finish:s.end,decodingSignals:{}};
 let next=s;
 for(const entry of config.ambientMail)if(now>=s.start+entry.afterSeconds*1000&&!next.deliveredMailIds.includes(entry.mail.id)){
  next={...next,deliveredMailIds:[...next.deliveredMailIds,entry.mail.id]};
  next=addNotice(next,'ambient-'+entry.mail.id,'Новое письмо','Получено входящее сообщение.',now);
 }
 const due=config.signals.filter(x=>eligible(next,x,now)&&!next.issuedSignals.includes(x.id));
 if(due.length){
  next={...next,issuedSignals:[...next.issuedSignals,...due.map(x=>x.id)]};
  for(const x of due)next=addNotice(next,'signal-'+x.id,'Перехвачен новый сигнал','Проверьте радиосвязь.',now);
 }
 for(const [id,deadline] of Object.entries(next.decodingSignals)){
  const sig=config.signals.find(x=>x.id===id);
  const completed=deadline<=now;
  if(!sig||!eligible(next,sig,now)||completed){
   const decodingSignals={...next.decodingSignals};delete decodingSignals[id];next={...next,decodingSignals};
   if(sig&&completed&&eligible(next,sig,now)){
    next={...next,decodedSignals:[...next.decodedSignals,id],deliveredMailIds:[...next.deliveredMailIds,sig.mail.id]};
    next=addNotice(next,'decoded-'+id,'Расшифровка завершена. Данные доставлены в почту','Проверьте входящие сообщения.',now);
   }
  }
 }
 return next;
}
export function beginDecode(s:Session,id:string,now:number):Session{
 const next=advance(s,now);
 if(!availableSignals(next,now).some(x=>x.id===id)||next.decodingSignals[id])return next;
 return {...next,decodingSignals:{...next.decodingSignals,[id]:now+900}};
}
export function revealLink(s:Session,now:number):Session {
 if(s.status!=='active'||now<s.start||now>=s.end)return advance(s,now);
 return advance(s.revealedLink?s:{...s,revealedLink:true},now);
}
export function accept(s:Session,index:0|1,now:number):Session {
 if(s.status!=='active'||now<s.start||now>=s.end||s.solved[index])return advance(s,now);
 const solved=[...s.solved] as [boolean,boolean];solved[index]=true;
 const complete=solved.every(Boolean);
 if(complete)return {...s,solved,status:'success',finish:now,decodingSignals:{}};
 return advance({...s,solved},now);
}
export function load():Session|null{try{const s=JSON.parse(localStorage.getItem(KEY)||'null'); return s?.version===3&&Number.isFinite(s.end)&&Array.isArray(s.solved)&&Array.isArray(s.notices)&&Array.isArray(s.deliveredMailIds)&&Array.isArray(s.issuedSignals)&&Array.isArray(s.decodedSignals)&&s.decodingSignals?advance(s,Date.now()):null;}catch{return null}}
export function save(s:Session|null){try{if(s)localStorage.setItem(KEY,JSON.stringify(s));}catch{/* storage unavailable */}}
export const format=(ms:number)=>{const sec=Math.max(0,Math.ceil(ms/1000));return String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0')};
export async function checkCode(input:string,hash:string|null){if(!hash)return 'unconfigured';if(!input.trim())return 'empty';const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(input.trim()));const actual=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');return actual===hash.toLowerCase()?'correct':'wrong'}
