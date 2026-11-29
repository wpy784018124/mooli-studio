// Pure mask operations. No model, network or image uploads.
function regionBounds(w,h,points,fraction){
 if(!points.length||fraction>=1)return {x:0,y:0,w,h};
 const a=points.find(p=>p.label===1)||points[0], size=Math.max(32,Math.round(Math.max(w,h)*fraction));
 let x=Math.max(0,Math.min(w-size,Math.round(a.x-size/2))),y=Math.max(0,Math.min(h-size,Math.round(a.y-size/2)));
 let x2=Math.min(w,x+size),y2=Math.min(h,y+size);
 for(const p of points){x=Math.min(x,Math.max(0,p.x-8));y=Math.min(y,Math.max(0,p.y-8));x2=Math.max(x2,Math.min(w,p.x+9));y2=Math.max(y2,Math.min(h,p.y+9));}
 return {x,y,w:x2-x,h:y2-y};
}
function expandMask(mask,box,w,h){
 if(mask.length!==box.w*box.h)throw Error('遮罩尺寸错误');
 const out=new Uint8Array(w*h);for(let y=0;y<box.h;y++)out.set(mask.subarray(y*box.w,(y+1)*box.w),(box.y+y)*w+box.x);return out;
}
function regionGrow(rgba,w,h,points,box,tolerance){
 const out=new Uint8Array(w*h),q=new Int32Array(box.w*box.h);
 const seeds=points.filter(p=>p.label===1&&p.x>=box.x&&p.y>=box.y&&p.x<box.x+box.w&&p.y<box.y+box.h&&rgba[(p.y*w+p.x)*4+3]>0);
 if(!seeds.length)return out;
 const negatives=points.filter(p=>!p.label);
 const refs=seeds.map(p=>Array.from(rgba.subarray((p.y*w+p.x)*4,(p.y*w+p.x)*4+3)));
 const neg=negatives.map(p=>({x:p.x,y:p.y,rgb:Array.from(rgba.subarray((p.y*w+p.x)*4,(p.y*w+p.x)*4+3))}));
 function distance(k,c){return Math.sqrt(((rgba[k]-c[0])**2+(rgba[k+1]-c[1])**2+(rgba[k+2]-c[2])**2)/3);}
 let n=0,j=0;
 function push(x,y,force=false){if(x<box.x||y<box.y||x>=box.x+box.w||y>=box.y+box.h)return;const i=y*w+x,k=i*4;if(out[i]||!rgba[k+3])return;
 if(neg.some(p=>p.x===x&&p.y===y))return;
 if(!force){const d=Math.min(...refs.map(c=>distance(k,c)));if(d>tolerance)return;if(neg.some(p=>distance(k,p.rgb)+4<d))return;}
 out[i]=1;q[n++]=i;}
 for(const p of seeds)push(p.x,p.y,true);
 while(j<n){const i=q[j++],x=i%w,y=Math.floor(i/w);push(x-1,y);push(x+1,y);push(x,y-1);push(x,y+1);}
 return out;
}
function seedComponents(mask,w,h,points){
 const out=new Uint8Array(mask.length),q=new Int32Array(mask.length);let n=0,j=0;
 function push(i){if(i>=0&&i<mask.length&&mask[i]&&!out[i]){out[i]=1;q[n++]=i;}}
 for(const p of points)if(p.label===1)push(p.y*w+p.x);
 if(!n)return mask.slice();
 while(j<n){const i=q[j++],x=i%w;if(x)push(i-1);if(x<w-1)push(i+1);push(i-w);push(i+w);}
 return out;
}
function edgeStep(mask,w,h,dir){
 const out=mask.slice();for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,a=mask[i],neighbors=[x?mask[i-1]:0,x<w-1?mask[i+1]:0,y?mask[i-w]:0,y<h-1?mask[i+w]:0];out[i]=dir>0?(a||neighbors.some(Boolean)?1:0):(a&&neighbors.every(Boolean)?1:0);}return out;
}
function stamp(mask,w,h,x,y,r,add){
 const out=mask.slice();for(let yy=Math.max(0,y-r);yy<=Math.min(h-1,y+r);yy++)for(let xx=Math.max(0,x-r);xx<=Math.min(w-1,x+r);xx++)if((xx-x)**2+(yy-y)**2<=r*r)out[yy*w+xx]=add?1:0;return out;
}
function assess(mask,rgba,remaining,w,h,points){
 let count=0,claimed=0,background=0,positiveMiss=0,negativeHit=0;
 for(let i=0;i<mask.length;i++)if(mask[i]){if(remaining[i*4+3])count++;else if(rgba[i*4+3])claimed++;else background++;}
 for(const p of points){const v=mask[p.y*w+p.x];if(p.label&&!v)positiveMiss++;if(!p.label&&v)negativeHit++;}
 return {count,claimed,background,positiveMiss,negativeHit};
}
window.MooliMask={regionBounds,expandMask,regionGrow,seedComponents,edgeStep,stamp,assess};
