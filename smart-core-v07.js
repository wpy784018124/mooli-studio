// Local color-aware mask proposals, never committed automatically.
function smartPatch(mask,rgba,remaining,w,h,seed,radius,tol,add){
 const sx=seed.x,sy=seed.y,si=sy*w+sx,desired=add?1:0;
 if(sx<0||sx>=w||sy<0||sy>=h)return {mask,changed:0,clipped:false,reason:"坐标无效"};
 if(!remaining[si*4+3])return {mask,changed:0,clipped:false,reason:"该处没有可编辑的剩余原画像素"};
 if(mask[si]===desired)return {mask,changed:0,clipped:false,reason:add?"这里已经保留，请点遗漏区域":"这里已透明，请点误扣区域"};
 radius=Math.max(2,Math.min(160,Math.round(radius)));tol=Math.max(1,Math.min(100,tol));
 const x0=Math.max(0,sx-radius),y0=Math.max(0,sy-radius),x1=Math.min(w-1,sx+radius),y1=Math.min(h-1,sy+radius),bw=x1-x0+1,bh=y1-y0+1;
 const seen=new Uint8Array(bw*bh),q=new Int32Array(bw*bh),ref=si*4;
 const out=mask.slice();let n=0,j=0,clipped=false,adjacent=false;
 function distance(a,b){return Math.sqrt(((rgba[a]-rgba[b])**2+(rgba[a+1]-rgba[b+1])**2+(rgba[a+2]-rgba[b+2])**2)/3);}
 function push(x,y,from){
  if(x<x0||x>x1||y<y0||y>y1)return;
  const i=y*w+x,k=i*4,local=(y-y0)*bw+x-x0;
  if(seen[local]||!remaining[k+3]||mask[i]===desired)return;
  if((x-sx)**2+(y-sy)**2>radius*radius)return;
  if(distance(k,ref)>tol||distance(k,from)>Math.max(8,tol*.8))return;
  seen[local]=1;q[n++]=i;out[i]=desired;
 }
 push(sx,sy,ref);
 while(j<n){const i=q[j++],x=i%w,y=Math.floor(i/w),k=i*4;
  for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]){
   const xx=x+dx,yy=y+dy;if(xx<0||xx>=w||yy<0||yy>=h)continue;
   const ni=yy*w+xx,nk=ni*4;
   if(mask[ni]===desired&&remaining[nk+3])adjacent=true;
   if((xx-sx)**2+(yy-sy)**2>radius*radius&&mask[ni]!==desired&&remaining[nk+3]&&distance(nk,ref)<=tol&&distance(nk,k)<=Math.max(8,tol*.8))clipped=true;
   push(xx,yy,k);
  }
 }
 return {mask:out,changed:n,clipped,adjacent,reason:n?"":"未找到合适区域"};
}
function snapBoundary(mask,rgba,remaining,w,h,seed,radius,tol){
 // Suggest only one-pixel boundary changes where local same-class color support strongly outweighs opposite class.
 const out=mask.slice();let changed=0,added=0,removed=0;radius=Math.max(2,Math.min(160,Math.round(radius)));
 const sx=seed.x,sy=seed.y;
 function d(a,b){return Math.sqrt(((rgba[a]-rgba[b])**2+(rgba[a+1]-rgba[b+1])**2+(rgba[a+2]-rgba[b+2])**2)/3);}
 for(let y=Math.max(1,sy-radius);y<=Math.min(h-2,sy+radius);y++)for(let x=Math.max(1,sx-radius);x<=Math.min(w-2,sx+radius);x++){
  if((x-sx)**2+(y-sy)**2>radius*radius)continue;
  const i=y*w+x,k=i*4;if(!remaining[k+3])continue;
  const own=mask[i]?1:0;let same=0,opp=0,ds=0,do_=0,orthOpp=0;
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;const j=(y+dy)*w+x+dx,z=j*4;if(!remaining[z+3])continue;const dist=d(k,z);if(mask[j]===own){same++;ds+=dist;}else{opp++;do_+=dist;if(!dx||!dy)orthOpp++;}}
  if(same>=2&&opp>=3&&orthOpp>=1&&do_/opp<=tol&&ds/same-do_/opp>=Math.max(12,tol*.6)){
   out[i]=1-own;changed++;if(own)removed++;else added++;
  }
 }
 return {mask:out,changed,added,removed,clipped:false,reason:changed?"":"没有找到足够明确的边界修正"};
}
window.MooliSmart={smartPatch,snapBoundary};
