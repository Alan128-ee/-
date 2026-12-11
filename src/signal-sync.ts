import {beginDecode,type Session} from './mission.ts';
export type Wave = {frequency:number;amplitude:number;phase:number};
export type WaveAxis = keyof Wave;
export type SyncChallenge = {target:Wave;value:Wave};
export const SYNC_THRESHOLD=90;
export const SYNC_AXES:ReadonlyArray<{key:WaveAxis;label:string;min:number;max:number;step:number;unit:string;scale:number}>=[
 {key:'frequency',label:'Частота',min:1,max:4,step:.05,unit:' Гц',scale:1.2},
 {key:'amplitude',label:'Амплитуда',min:20,max:100,step:2,unit:'%',scale:55},
 {key:'phase',label:'Фаза',min:-90,max:90,step:3,unit:'°',scale:100},
];
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
const quantize=(n:number,step:number)=>Math.round(Math.round(n/step)*step*100)/100;
export const isSyncAssist=(remainingMs:number)=>remainingMs<=120000;
export function createSyncChallenge(assist=false,random:()=>number=Math.random):SyncChallenge{
 const target={} as Wave,value={} as Wave;
 for(const axis of SYNC_AXES){
  const {key,min,max,step,scale}=axis;
  const span=max-min;
  target[key]=quantize(min+span*(.25+.5*random()),step);
  const direction=random()<.5?-1:1;
  const difference=scale*(assist ? .25+.15*random() : .38+.22*random());
  value[key]=clamp(quantize(target[key]+direction*difference,step),min,max);
 }
 return {target,value};
}
// Every axis must be reasonably close: one accurate setting cannot hide a bad one.
export function syncMatch(target:Wave,value:Wave,assist=false):number{
 const errors=SYNC_AXES.map(({key,scale})=>clamp(Math.abs(target[key]-value[key])/(scale*(assist?2:1)),0,1));
 const max=Math.max(...errors),mean=errors.reduce((a,b)=>a+b,0)/errors.length;
 return clamp(Math.floor(100*(1-.65*max-.35*mean)+1e-8),0,100);
}
export function axisMatch(target:Wave,value:Wave,key:WaveAxis,assist=false):boolean{
 const axis=SYNC_AXES.find(a=>a.key===key)!;
 return Math.abs(target[key]-value[key])<=axis.scale*(assist?2:1)*.08;
}
export function wavePath(wave:Wave,width=640,height=180):string{
 const points=160;
 return Array.from({length:points+1},(_,i)=>{
  const x=i/points*width;
  const y=height/2-Math.sin(i/points*Math.PI*2*wave.frequency+wave.phase*Math.PI/180)*wave.amplitude/100*height*.42;
  return `${i?'L':'M'}${x.toFixed(2)} ${y.toFixed(2)}`;
 }).join(' ');
}

// Gate the original decoder; the original mission logic retains delivery and deadlines.
export function completeSync(session:Session,id:string,challenge:SyncChallenge,now:number):Session{
 return syncMatch(challenge.target,challenge.value,isSyncAssist(session.end-now))>=SYNC_THRESHOLD?beginDecode(session,id,now):session;
}
