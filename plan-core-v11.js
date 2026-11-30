function parsePlan(text,w,h){
 if(typeof text!=="string"||text.length>80000)throw Error("指令过长");
 let p;try{p=JSON.parse(text.trim().replace(/^```(?:json)?\s*/i,"").replace(/\s*```$/,""));}catch{throw Error("请粘贴完整 JSON 拆层指令");}
 if(p.schema!=="mooli-plan-v1"||!Array.isArray(p.parts)||p.parts.length<1||p.parts.length>16)throw Error("需要 mooli-plan-v1 格式，1～16 个部件");
 if(p.image){const {width,height}=p.image;if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0||Math.abs(Math.log((width/height)/(w/h)))>.04)throw Error("原画宽高比例与指令不匹配");}
 const norm=n=>typeof n==="number"&&Number.isFinite(n)&&n>=0&&n<=1000;
 const names=new Set();
 return p.parts.map((a,i)=>{
  if(!a||typeof a.name!=="string"||!a.name.trim()||a.name.length>60||names.has(a.name.trim()))throw Error("第 "+(i+1)+" 项名称无效或重复");
  names.add(a.name.trim());const b=a.box;
  if(!Array.isArray(b)||b.length!==4||!b.every(norm)||b[2]<=b[0]||b[3]<=b[1])throw Error(a.name+"：范围须为 [左,上,右,下]，0～1000");
  const read=(arr,min,max)=>{if(!Array.isArray(arr)||arr.length<min||arr.length>max||arr.some(v=>!Array.isArray(v)||v.length!==2||!v.every(norm)))throw Error(a.name+"：标记点格式错误");return arr;};
  const positive=read(a.positive,1,6),negative=read(a.negative||[],0,8);
  if(positive.some(([x,y])=>x<b[0]||x>b[2]||y<b[1]||y>b[3]))throw Error(a.name+"：保留点必须位于范围内");
  return {name:a.name.trim(),box:b.slice(),positive,negative};
 });
}
function planPixels(part,w,h){
 const map=([x,y],label)=>({x:Math.min(w-1,Math.floor(x*w/1000)),y:Math.min(h-1,Math.floor(y*h/1000)),label});
 const points=[...part.positive.map(v=>map(v,1)),...part.negative.map(v=>map(v,0))],b=part.box;
 return {points,box:{x:Math.floor(b[0]*w/1000),y:Math.floor(b[1]*h/1000),r:Math.min(w,Math.ceil(b[2]*w/1000)),b:Math.min(h,Math.ceil(b[3]*h/1000))}};
}
function rankPlan(mask,rgba,w,h,part,score){
 if(mask.length!==w*h)return null;
 const {points,box}=planPixels(part,w,h),out=new Uint8Array(mask.length);
 let area=0,raw=0,outside=0,l=w,t=h,r=-1,b=-1,miss=0,hit=0;
 for(let i=0;i<mask.length;i++){if(!mask[i])continue;raw++;if(!rgba[i*4+3])continue;out[i]=1;area++;const x=i%w,y=Math.floor(i/w);if(x<box.x||x>=box.r||y<box.y||y>=box.b)outside++;l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x);b=Math.max(b,y);}
 for(const p of points){const v=!!out[p.y*w+p.x];if(p.label&&!v)miss++;if(!p.label&&v)hit++;}
 if(area<4||miss||hit||outside/area>.35||area/Math.max(1,raw)<.55)return null;
 const rank=(Number.isFinite(score)?score:0)*45-60*outside/area-15*(1-area/Math.max(1,raw));
 return {mask:out,area,score,rank,bounds:{x:l,y:t,w:r-l+1,h:b-t+1},name:part.name,part};
}
function planDuplicate(a,b){if(a.mask.length!==b.mask.length)return false;let n=0;for(let i=0;i<a.mask.length;i++)if(a.mask[i]&&b.mask[i])n++;return n/Math.max(1,a.area+b.area-n)>=.78||(n/Math.max(1,Math.min(a.area,b.area))>=.94&&Math.min(a.area,b.area)/Math.max(a.area,b.area)>=.65);}
window.MooliPlan={parsePlan,planPixels,rankPlan,planDuplicate};