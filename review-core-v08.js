// Conservative review suggestions, not semantic correctness guarantees.
function scanMask(mask,rgba,remaining,w,h,points=[],bounds=null){
 const available=i=>remaining[i*4+3]>0;
 const pos=new Set(points.filter(p=>p.label===1).map(p=>p.y*w+p.x)),neg=new Set(points.filter(p=>p.label===0).map(p=>p.y*w+p.x));
 let area=0,x0=w,y0=h,x1=-1,y1=-1;
 if(bounds){x0=Math.max(0,bounds.x);y0=Math.max(0,bounds.y);x1=Math.min(w-1,bounds.x+bounds.w-1);y1=Math.min(h-1,bounds.y+bounds.h-1);}
 else for(let i=0;i<mask.length;i++)if(mask[i]&&available(i)){let x=i%w,y=Math.floor(i/w);x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
 if(x1<x0||y1<y0)return {issues:[],area:0,truncated:false};
 x0=Math.max(0,x0-2);y0=Math.max(0,y0-2);x1=Math.min(w-1,x1+2);y1=Math.min(h-1,y1+2);
 const bw=x1-x0+1,bh=y1-y0+1,N=bw*bh,seen=new Uint8Array(N),q=new Int32Array(N);
 const idx=j=>(y0+Math.floor(j/bw))*w+x0+j%bw;
 for(let j=0;j<N;j++){const i=idx(j);if(mask[i]&&available(i))area++;}
 if(!area)return {issues:[],area:0,truncated:false};
 const limit=Math.max(2,Math.min(48,Math.floor(area*.015))),holesLimit=Math.max(2,Math.min(32,Math.floor(area*.01)));
 let issues=[],largest=0,components=[],total=0,overflow=false;
 function add(type,pixels,add,priority){
  if(!pixels.length)return;let l=w,r=-1,t=h,b=-1;
  for(const i of pixels){const x=i%w,y=Math.floor(i/w);l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);}
  total++;issues.push({type,pixels,add,priority,bounds:{x:l,y:t,w:r-l+1,h:b-t+1}});if(issues.length>24){issues.sort((a,b)=>b.priority-a.priority);issues.length=12;}
 }
 function visit(start,on,diag,cap){
  let n=0,j=0,touch=false,blocked=false,protectedPoint=false;
  const save=[];
  function push(k){if(seen[k])return;const i=idx(k);if((!!mask[i]&&available(i))!==on)return;seen[k]=1;q[n++]=k;}
  push(start);
  while(j<n){const k=q[j++],x=k%bw,y=Math.floor(k/bw),i=idx(k);
   if(save.length<=cap)save.push(i);
   if(x===0||x===bw-1||y===0||y===bh-1)touch=true;
   if(!available(i))blocked=true;
   if((on?pos:neg).has(i))protectedPoint=true;
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
    if(!dx&&!dy||(!diag&&dx&&dy))continue;const xx=x+dx,yy=y+dy;
    if(xx>=0&&xx<bw&&yy>=0&&yy<bh)push(yy*bw+xx);
   }
  }
  return {n,save,touch,blocked,protectedPoint};
 }
 for(let j=0;j<N;j++){if(seen[j])continue;const i=idx(j);if(!mask[i]||!available(i))continue;const c=visit(j,true,true,limit);largest=Math.max(largest,c.n);if(c.n<=limit&&!c.protectedPoint){if(components.length<96)components.push(c);else overflow=true;}}
 for(const c of components)if(c.n<largest)add("fragment",c.save,false,100-c.n/100);
 seen.fill(0);
 for(let j=0;j<N;j++){if(seen[j])continue;const i=idx(j);if(mask[i]&&available(i))continue;const c=visit(j,false,false,holesLimit);if(!c.touch&&!c.blocked&&!c.protectedPoint&&c.n<=holesLimit)add("hole",c.save,true,80-c.n/100);}
 // Point contradictions are factual mask/marker mismatches, not semantic proof.
 for(const i of pos)if(i>=0&&i<mask.length&&available(i)&&!mask[i])add("positive",[i],true,150);
 for(const i of neg)if(i>=0&&i<mask.length&&available(i)&&mask[i])add("negative",[i],false,150);
 // Conservative color support test for small boundary irregularities; group nearby pixels.
 const groups=new Map();function d(a,b){return (Math.abs(rgba[a]-rgba[b])+Math.abs(rgba[a+1]-rgba[b+1])+Math.abs(rgba[a+2]-rgba[b+2]))/3;}
 for(let y=Math.max(1,y0);y<=Math.min(h-2,y1);y++)for(let x=Math.max(1,x0);x<=Math.min(w-2,x1);x++){
  const i=y*w+x,k=i*4;if(!available(i)||pos.has(i)||neg.has(i))continue;const own=!!mask[i];
  if(!!mask[i-1]===own&&!!mask[i+1]===own&&!!mask[i-w]===own&&!!mask[i+w]===own)continue;
  let same=0,other=0,ds=0,dd=0,orth=0;
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;const j=(y+dy)*w+x+dx;if(!available(j))continue;const v=d(k,j*4);if(!!mask[j]===own){same++;ds+=v;}else{other++;dd+=v;if(!dx||!dy)orth++;}}
  if(same>=2&&other>=3&&orth&&dd/other<=16&&ds/same-dd/other>=24){const key=Math.floor(x/24)+":"+Math.floor(y/24)+":"+own;let g=groups.get(key);if(!g){g={pixels:[],add:!own};groups.set(key,g);}g.pixels.push(i);}
 }
 for(const g of groups.values())if(g.pixels.length<=48)add("edge",g.pixels,g.add,40+Math.min(20,g.pixels.length));
 issues.sort((a,b)=>b.priority-a.priority);return {issues:issues.slice(0,12),area,truncated:total>12||overflow,total};
}
function issueMask(mask,remaining,issue){const out=mask.slice();let changed=0;for(const i of issue.pixels){if(!Number.isInteger(i)||i<0||i>=out.length||!remaining[i*4+3])continue;const v=issue.add?1:0;if(out[i]!==v){out[i]=v;changed++;}}return {mask:out,changed,clipped:false};}
window.MooliReview={scanMask,issueMask};
