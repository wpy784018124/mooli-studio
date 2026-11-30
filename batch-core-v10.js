// Local automatic candidate generation; no semantic labels or uploads.
function autoSeeds(rgba,w,h,cols,rows){
 const pts=[];for(let gy=0;gy<rows;gy++)for(let gx=0;gx<cols;gx++){
 const l=Math.floor(gx*w/cols),r=Math.floor((gx+1)*w/cols),t=Math.floor(gy*h/rows),b=Math.floor((gy+1)*h/rows);let best=null;
 const cx=(l+r-1)/2,cy=(t+b-1)/2,step=Math.max(1,Math.floor(Math.min(r-l,b-t)/10));
 for(let y=t;y<b;y+=step)for(let x=l;x<r;x+=step){
 let i=(y*w+x)*4;if(rgba[i+3]<32)continue;
 let contrast=0,n=0,opaque=0;for(const [dx,dy] of [[-2,0],[2,0],[0,-2],[0,2]]){let xx=x+dx,yy=y+dy;if(xx<0||xx>=w||yy<0||yy>=h)continue;let j=(yy*w+xx)*4;n++;if(rgba[j+3]>=32){opaque++;contrast+=(Math.abs(rgba[i]-rgba[j])+Math.abs(rgba[i+1]-rgba[j+1])+Math.abs(rgba[i+2]-rgba[j+2]))/3;}}
 if(!opaque&&n)continue;
 const score= Math.min(40,contrast/Math.max(1,opaque))*.35-20*Math.hypot((x-cx)/Math.max(1,r-l),(y-cy)/Math.max(1,b-t))+6*opaque/Math.max(1,n);
 if(!best||score>best.score)best={x,y,score};
 }if(best)pts.push({x:best.x,y:best.y,label:1});
 }return pts;
}
function packCandidate(mask,rgba,w,h,seed,score){
 if(mask.length!==w*h||!mask[seed.y*w+seed.x])return null;
 let area=0,valid=0,fg=0,l=w,t=h,r=-1,b=-1;
 const out=new Uint8Array(mask.length);
 for(let i=0;i<mask.length;i++){if(rgba[i*4+3]>=32)fg++;if(!mask[i])continue;area++;if(rgba[i*4+3]<32)continue;out[i]=1;valid++;const x=i%w,y=Math.floor(i/w);l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);}
 if(!out[seed.y*w+seed.x]||valid<Math.max(8,Math.round(w*h*.00008))||valid>fg*.85||valid/Math.max(1,area)<.65)return null;
 return {mask:out,area:valid,score:Number.isFinite(score)?score:0,bounds:{x:l,y:t,w:r-l+1,h:b-t+1},seed};
}
function overlap(a,b){let n=0;for(let i=0;i<a.mask.length;i++)if(a.mask[i]&&b.mask[i])n++;return n/Math.max(1,a.area+b.area-n);}
function addCandidate(list,c,cap=16){if(!c)return false;const hits=[];for(let i=0;i<list.length;i++)if(overlap(list[i],c)>=.82)hits.push(i);if(hits.some(i=>list[i].score>=c.score))return false;for(let i=hits.length-1;i>=0;i--)list.splice(hits[i],1);list.push(c);list.sort((a,b)=>b.score-a.score);if(list.length>cap)list.length=cap;return list.includes(c);}
function upscaleMask(mask,sw,sh,w,h,remaining){const out=new Uint8Array(w*h);for(let y=0;y<h;y++){const sy=Math.min(sh-1,Math.floor((y+.5)*sh/h));for(let x=0;x<w;x++){const i=y*w+x,sx=Math.min(sw-1,Math.floor((x+.5)*sw/w));if(remaining[i*4+3]&&mask[sy*sw+sx])out[i]=1;}}return out;}
window.MooliBatch={autoSeeds,packCandidate,overlap,addCandidate,upscaleMask};
