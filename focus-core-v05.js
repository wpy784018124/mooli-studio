// Focused cutout editing helpers.
function focusBox(b,w,h,points=[],factor=1){
 if(!b)return {x:0,y:0,w,h};
 let left=b.x,top=b.y,right=b.x+b.w,bottom=b.y+b.h;
 for(const p of points)if(p.label){left=Math.min(left,p.x);top=Math.min(top,p.y);right=Math.max(right,p.x+1);bottom=Math.max(bottom,p.y+1);}
 const size=Math.min(Math.max(w,h),Math.max(32,Math.ceil(Math.max(right-left,bottom-top)*1.65*factor)));
 const cw=Math.min(w,size),ch=Math.min(h,size);
 return {x:Math.max(0,Math.min(w-cw,Math.floor((left+right-cw)/2))),y:Math.max(0,Math.min(h-ch,Math.floor((top+bottom-ch)/2))),w:cw,h:ch};
}
function mapPoint(box,rx,ry){return {x:box.x+Math.max(0,Math.min(box.w-1,Math.floor(rx*box.w))),y:box.y+Math.max(0,Math.min(box.h-1,Math.floor(ry*box.h)))};}
function paintLine(mask,remaining,w,h,a,b,r,add){
 const steps=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/Math.max(1,r*.5)));
 for(let i=0;i<=steps;i++){const x=Math.round(a.x+(b.x-a.x)*i/steps),y=Math.round(a.y+(b.y-a.y)*i/steps);
 for(let yy=Math.max(0,y-r);yy<=Math.min(h-1,y+r);yy++)for(let xx=Math.max(0,x-r);xx<=Math.min(w-1,x+r);xx++){if((xx-x)**2+(yy-y)**2>r*r)continue;const k=yy*w+xx;if(!add||remaining[k*4+3])mask[k]=add?1:0;}}
 return mask;
}
window.MooliFocus={focusBox,mapPoint,paintLine};
