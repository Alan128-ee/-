import React,{useEffect,useRef} from 'react';

// Only the decorative core uses this renderer. All coordinates are local to the Station SVG.
const W=650,H=510,TAU=Math.PI*2;
type Vec=[number,number,number,number?,number?];
type Piece={z:number;draw:()=>void};
const mul=(a:Vec,k:number):Vec=>[a[0]*k,a[1]*k,a[2]*k];
// Compute a rotation basis once per moving assembly rather than six trig calls per vertex.
function rotation(x:number,y:number,z:number){
 const sx=Math.sin(x),cx=Math.cos(x),sy=Math.sin(y),cy=Math.cos(y),sz=Math.sin(z),cz=Math.cos(z);
 const ax=cy*cz,ay=cy*sz,az=-sy;
 const bx=sx*sy*cz-cx*sz,by=sx*sy*sz+cx*cz,bz=sx*cy;
 const dx=cx*sy*cz+sx*sz,dy=cx*sy*sz-sx*cz,dz=cx*cy;
 return (px:number,py:number,pz:number):Vec=>[px*ax+py*bx+pz*dx,px*ay+py*by+pz*dy,px*az+py*bz+pz*dz];
}
// A shared vertex is projected only once in the current frame.
const projection=(p:Vec):Vec=>{if(p[3]===undefined){const scale=900/(900-p[2]);p[3]=W/2+p[0]*scale;p[4]=H/2+p[1]*scale}return p};
const avg=(p:Vec[])=>{let z=0;for(let i=0;i<p.length;i++)z+=p[i][2];return z/p.length};
const palette=(r:number,g:number,b:number)=>Array.from({length:257},(_,i)=>'rgba('+r+','+g+','+b+','+(i/256)+')');
const greens=palette(67,233,155),lights=palette(152,255,202);
const alphaIndex=(opacity:number)=>Math.round(Math.max(0,Math.min(1,opacity))*256);
const green=(opacity:number)=>greens[alphaIndex(opacity)];
const light=(opacity:number)=>lights[alphaIndex(opacity)];
const rings=[
 {r:230,band:13,thick:7,x:1.24,y:.13,z:-.15,period:24,dir:1,n:44},
 {r:216,band:12,thick:7,x:.11,y:1.12,z:.14,period:37,dir:-1,n:40},
 {r:158,band:5,thick:3,x:.51,y:-.39,z:-.38,period:53,dir:1,n:52}
];
export function drawOrbitalCore(ctx:CanvasRenderingContext2D,t:number,mobile=false){
 ctx.clearRect(0,0,W,H);
 ctx.lineCap='round';ctx.lineJoin='round';
 const pieces:Piece[]=[];
 const breathe=.85+.15*Math.sin(TAU*t/6);
 const scanTime=((t+6)%16+16)%16;
 const scanning=scanTime<1.8;
 const scanY=scanning?-112+224*scanTime/1.8:999;
 const scanStrength=scanning?Math.sin(Math.PI*scanTime/1.8):0;
 const trace=(p:Vec[],stroke:string,width=.75,fill?:string,glow=0,closed=false)=>{
  if(!p.length)return;
  ctx.beginPath();for(let i=0;i<p.length;i++){const q=projection(p[i]);if(i===0)ctx.moveTo(q[3]!,q[4]!);else ctx.lineTo(q[3]!,q[4]!)}
  if(closed)ctx.closePath();
  if(fill){ctx.fillStyle=fill;ctx.fill()}
  // Soft multi-pass halo is local to the highlighted edge, avoiding the expensive canvas blur.
  if(glow){ctx.strokeStyle=green(.045);ctx.lineWidth=width+glow*1.6;ctx.stroke();ctx.strokeStyle=green(.10);ctx.lineWidth=width+glow*.65;ctx.stroke()}
  ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();
 };
 const queue=(p:Vec[],stroke:string,width=.75,fill?:string,glow=0,closed=false)=>pieces.push({z:avg(p),draw:()=>trace(p,stroke,width,fill,glow,closed)});
 const point=(p:Vec,r:number,alpha:number,glow=0)=>pieces.push({z:p[2]+.3,draw:()=>{const q=projection(p),x=q[3]!,y=q[4]!;if(glow){const outer=r+glow*.78;const g=ctx.createRadialGradient(x,y,0,x,y,outer);g.addColorStop(0,green(alpha*.52));g.addColorStop(.35,green(alpha*.26));g.addColorStop(1,green(0));ctx.fillStyle=g;ctx.fillRect(x-outer,y-outer,outer*2,outer*2)}ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fillStyle=light(alpha);ctx.fill()}});
 const haze=ctx.createRadialGradient(W/2,H/2,4,W/2,H/2,230);
 haze.addColorStop(0,green(.065*breathe));haze.addColorStop(.4,green(.025));haze.addColorStop(1,green(0));
 ctx.fillStyle=haze;ctx.fillRect(0,0,W,H);
 for(let ri=0;ri<rings.length;ri++){
  const ring=rings[ri], count=mobile?Math.round(ring.n*.75):ring.n;
  const phase=t*TAU/ring.period*ring.dir+ri*.63;
  const tilt=.095*Math.sin(t*TAU/(ring.period*1.7)+ri);
  const transform=rotation(ring.x+tilt,ring.y+.07*Math.cos(t*TAU/(ring.period*1.9)+ri),ring.z);
  const angleCache=new Map<number,[number,number]>();
  const position=(theta:number,radius:number,depth:number):Vec=>{let cs=angleCache.get(theta);if(!cs){cs=[Math.cos(theta),Math.sin(theta)];angleCache.set(theta,cs)}return transform(cs[0]*radius,cs[1]*radius,depth)};
  const step=TAU/count;
  for(let i=0;i<count;i++){
   const a=phase+i*step,b=a+step*.94;
   // Small individual mechanical plates lift off the ring and return.
   const cycle=((t+ri*6+i*.13)%28+28)%28;
   const shift=i%7===0&&cycle<3.2?6*Math.sin(Math.PI*cycle/3.2)**2:0;
   const r=ring.r+shift,d=ring.thick,h=ring.band,inner=r-h,outer=r+h;
   const ia=position(a,inner,d),ib=position(b,inner,d),oa=position(a,outer,d),ob=position(b,outer,d);
   const ja=position(a,inner,-d),jb=position(b,inner,-d),pa=position(a,outer,-d),pb=position(b,outer,-d);
   const panel=i%5===1&&ri!==2;
   const depth=(avg([ia,ib,oa,ob])+ring.r)/(ring.r*2),alpha=.21+depth*.46;
   const hit=scanStrength*Math.max(0,1-Math.abs((ia[1]+ib[1])/2-scanY)/14);
   const pulse=panel ? .5+.5*Math.sin(t*TAU/4.7-i*.72+ri):0;
   const edge=green(alpha+hit*.3);
   // All surfaces share one depth queue, so rear ring faces are drawn behind the core.
   const sideFill=(v:number)=>'rgba(5,'+Math.round(25+v*33)+','+Math.round(17+v*18)+',.87)';
   queue([ja,jb,pb,pa],green(alpha*.62),.65,sideFill(depth*.35),0,true);
   queue([oa,ob,pb,pa],edge,.8,sideFill(depth*.7),0,true);
   queue([ia,ib,jb,ja],green(alpha*.75),.7,sideFill(depth*.45),0,true);
   queue([ia,oa,ob,ib],edge,panel?1.1:.75,sideFill(depth),panel&&!mobile?2:0,true);
   queue([ia,oa,pa,ja],green(alpha*.9),.7,sideFill(depth*.5),0,true);
   const inset=(v:number,k:number)=>position(a+(b-a)*v,r+k,d+.4);
   queue([inset(.06,-h*.67),inset(.94,-h*.67)],green(alpha*.65),.55);
   queue([inset(.10,h*.72),inset(.90,h*.72)],green(alpha*.8),.6);
   if(panel){
    const p=[inset(.11,-h*.58),inset(.89,-h*.58),inset(.89,h*.58),inset(.11,h*.58)];
    queue(p,green(alpha+.16),.75,green(.065+hit*.2),mobile?0:1.5,true);
    if(i%10===1)queue([inset(.24,-h*.27),inset(.75,-h*.27),inset(.75,h*.27),inset(.24,h*.27)],green(.65),.7,green(.3+depth*.4+pulse*.12),mobile?0:3,true);
    else for(let j=0;j<(mobile?4:7);j++){const v=.19+j*.095;queue([inset(v,-h*.37),inset(v,h*.37)],green(alpha*.8),.55)}
   }else if(!mobile||i%2===0){queue([inset(.48,-h*.2),inset(.48,h*.42)],green(alpha*.8),.7)}
  }
  // Slim engineering tick track and running energy points just inside each ring.
  const ticks=mobile?38:64;
  for(let i=0;i<ticks;i++){
   const a=i*TAU/ticks+phase;
   const r=ring.r-ring.band-6;
   const p=[position(a,r,0),position(a,r-(i%4===0?6:3),0)];
   queue(p,green(.23+.35*(avg(p)+ring.r)/(2*ring.r)),.65);
  }
  for(let j=0;j<(mobile?2:3);j++){
   const a=phase+t*(ri===1?-.82:.82)+j*TAU/3;
   const rr=ring.r-ring.band-6;
   const p=position(a,rr,0);
   for(let k=4;k>0;k--) {const q=position(a-k*.025*ring.dir,rr,0);point(q,1, .40*(1-k/5))}
   point(p,1.9, .8,mobile?2:5);
  }
 }
 // Spherical wireframe and a solid, faceted luminous engineering core.
 const radius=99,spin=t*TAU/52;
 const sphereTransform=rotation(.14,spin,-.12);
 const sphere=(lon:number,lat:number):Vec=>{const c=radius*Math.cos(lat);return sphereTransform(c*Math.cos(lon),radius*Math.sin(lat),c*Math.sin(lon))};
 const steps=mobile?18:28;
 for(let i=0;i<(mobile?5:8);i++){
  const lon=i*TAU/(mobile?5:8);
  let previous=sphere(lon,-Math.PI/2);
  for(let j=1;j<=steps;j++){
   const next=sphere(lon,-Math.PI/2+j*Math.PI/steps),p=[previous,next];previous=next;
   queue(p,green(avg(p)>0?.25:.095),.6);
  }
 }
 for(const lat of [-.9,-.45,0,.45,.9]){
  const first=sphere(0,lat);let previous=first;
  for(let j=1;j<=steps;j++){
   const next=j===steps?first:sphere(j*TAU/steps,lat),p=[previous,next];previous=next;
   queue(p,green(avg(p)>0?.28:.09),.65);
  }
 }
 const vertices:Vec[]=[[0,-91,0],[0,85,0],[-76,5,0],[0,5,76],[76,5,0],[0,5,-76]];
 const crystalTransform=rotation(.11,spin,-.10);const v=vertices.map(p=>crystalTransform(p[0],p[1],p[2]));
 for(let i=0;i<4;i++){
  const a=v[i+2],b=v[2+(i+1)%4];
  for(const tip of [v[0],v[1]]){
   const face=[tip,a,b],d=(avg(face)+100)/200;
   queue(face,green(.38+d*.55),1.05,'rgba(9,'+Math.round(30+d*65)+','+Math.round(21+d*35)+',.90)',d>.5&&!mobile?5:0,true);
  }
 }
 for(const n of v)point(n,2.4, .72*breathe+.16,mobile?2:7);
 for(let i=0;i<(mobile?9:17);i++){
  const p=sphere(i*2.39+spin,i%2===0?.37:-.37);
  point(mul(p,.8+.08*Math.sin(t*.8+i)),.8+.4*Math.sin(i+t),.25+.25*(.5+.5*Math.sin(i*1.7+t*1.5)),0);
 }
 const center:Vec=[0,0,35];
 point(center,3.8, .8*breathe, mobile?5:11);
 if(scanning&&Math.abs(scanY)<radius){
  const rr=Math.sqrt(radius*radius-scanY*scanY),n=38;
  for(let j=0;j<n;j++){
   const a=j*TAU/n,b=(j+1)*TAU/n;
   queue([[rr*Math.cos(a),scanY,rr*Math.sin(a)],[rr*Math.cos(b),scanY,rr*Math.sin(b)]],light(.72*scanStrength),1.4,undefined,mobile?0:4);
  }
 }
 pieces.sort((a,b)=>a.z-b.z);
 for(const piece of pieces)piece.draw();
}
export function OrbitalCore(){
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  const canvas=ref.current,ctx=canvas?.getContext('2d');if(!canvas||!ctx)return;
  const motion=matchMedia('(prefers-reduced-motion: reduce)'),small=matchMedia('(max-width:700px)');
  let frame=0,last=0,elapsed=0,lastDraw=-Infinity,disposed=false,covered=false;
  let fps=60,quality=1,drawCost=0,frameGap=16.7,samples=0,stable=0,baseScale=1;
  const draw=()=>{ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);drawOrbitalCore(ctx,elapsed,small.matches)};
  const applySize=()=>{const scale=Math.max(.35,baseScale*quality),width=Math.round(W*scale),height=Math.round(H*scale);if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;return true}return false};
  const measure=()=>{const box=canvas.getBoundingClientRect();const dpr=Math.min(devicePixelRatio||1,1.4);baseScale=Math.max(.35,Math.min(1.55,Math.max(box.width/W,box.height/H)*dpr));return applySize()};
  const resize=()=>{if(measure()&&!document.hidden&&!covered)draw()};
  const stop=()=>{if(frame)cancelAnimationFrame(frame);frame=0;last=0};
  const tick=(now:number)=>{
   frame=0;if(disposed||document.hidden||motion.matches||covered){last=0;return}
   if(last){const delta=now-last;elapsed+=delta/1000;frameGap=frameGap*.92+Math.min(delta,100)*.08}
   last=now;
   if(now-lastDraw>=1000/fps-2){
    const began=performance.now();applySize();draw();const cost=performance.now()-began;drawCost=drawCost*.85+cost*.15;lastDraw=now;
    // Keep original geometry/detail count; adapt only cadence and, under sustained pressure, raster resolution.
    if(++samples>=36){
     samples=0;const slow=drawCost>14||frameGap>22;
     if(slow){stable=0;if(fps>30)fps=30;else if(drawCost>19||frameGap>32){quality=Math.max(.78,quality-.06)}}
     else if(drawCost<8&&frameGap<19){if(++stable>=3){stable=0;if(fps<60)fps=60;else if(quality<1){quality=Math.min(1,quality+.06)}}}
     else stable=0;
    }
   }
   frame=requestAnimationFrame(tick);
  };
  const update=()=>{stop();if(document.hidden||covered)return;measure();draw();lastDraw=-Infinity;frameGap=16.7;if(!motion.matches)frame=requestAnimationFrame(tick)};
  // A maximized opaque desktop window completely covers the decoration. No need to rasterize it.
  const workspace=canvas.closest('.desktop')?.querySelector('.workspace');
  const checkCover=()=>{const next=!!workspace?.querySelector('.window.maximized:not(.is-minimized):not(.closing)');if(next!==covered){covered=next;update()}};
  const coverObserver=workspace&&typeof MutationObserver!=='undefined'?new MutationObserver(checkCover):null;
  coverObserver?.observe(workspace!,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
  const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(resize);observer?.observe(canvas);
  window.addEventListener('resize',resize);document.addEventListener('visibilitychange',update);motion.addEventListener('change',update);small.addEventListener('change',update);
  checkCover();update();
  return()=>{disposed=true;stop();observer?.disconnect();coverObserver?.disconnect();window.removeEventListener('resize',resize);document.removeEventListener('visibilitychange',update);motion.removeEventListener('change',update);small.removeEventListener('change',update)};

 },[]);
 return <foreignObject className="orbital-core" x={530-W*1.1/2} y={315-H*1.1/2} width={W*1.1} height={H*1.1} pointerEvents="none" aria-hidden="true"><canvas ref={ref} width={W} height={H} style={{width:'100%',height:'100%',display:'block',pointerEvents:'none'}} aria-hidden="true"/></foreignObject>;
}
