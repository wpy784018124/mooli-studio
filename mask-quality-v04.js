// V0.4 candidate scoring; heuristics, not semantic certainty.
function inspect(mask,fg,rem,w,h,points,box){
 let area=0,available=0,claimed=0,bg=0,miss=0,hit=0,edge=0,contrast=0,touch=0,x0=w,y0=h,x1=-1,y1=-1;
 for(const p of points){const v=!!mask[p.y*w+p.x]&&!!rem[(p.y*w+p.x)*4+3];if(p.label&&!v)miss++;if(!p.label&&v)hit++;}
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;if(!mask[i])continue;area++;const k=i*4;if(!fg[k+3])bg++;else if(!rem[k+3])claimed++;else {available++;x0=Math.min(x,x0);y0=Math.min(y,y0);x1=Math.max(x,x1);y1=Math.max(y,y1);}
 if(box&&(x===box.x||y===box.y||x===box.x+box.w-1||y===box.y+box.h-1))touch++;
 if(x+1<w&&!mask[i+1]){edge++;contrast+=Math.abs(fg[k]-fg[k+4])+Math.abs(fg[k+1]-fg[k+5])+Math.abs(fg[k+2]-fg[k+6]);}
 if(x>0&&!mask[i-1]){edge++;contrast+=Math.abs(fg[k]-fg[k-4])+Math.abs(fg[k+1]-fg[k-3])+Math.abs(fg[k+2]-fg[k-2]);}
 if(y+1<h&&!mask[i+w]){edge++;const j=k+w*4;contrast+=Math.abs(fg[k]-fg[j])+Math.abs(fg[k+1]-fg[j+1])+Math.abs(fg[k+2]-fg[j+2]);}
 if(y>0&&!mask[i-w]){edge++;const j=k-w*4;contrast+=Math.abs(fg[k]-fg[j])+Math.abs(fg[k+1]-fg[j+1])+Math.abs(fg[k+2]-fg[j+2]);}
 }
 return {area,available,claimed,bg,miss,hit,touch,edge,contrast:contrast/Math.max(1,edge*765),bounds:available?{x:x0,y:y0,w:x1-x0+1,h:y1-y0+1}:null};
}
function rankMask(a,model){
 if(!a.available)return -1000;
 return (Number.isFinite(model)?Math.max(0,Math.min(1,model)):.5)*45+20*a.contrast-80*(a.miss+a.hit)-30*(a.bg+a.claimed)/Math.max(1,a.area)-20*Math.min(1,a.touch/Math.max(1,a.edge));
}
function refineBox(b,w,h,points){
 if(!b)return null;const pad=Math.max(20,Math.ceil(Math.max(b.w,b.h)*.35));let x=Math.max(0,b.x-pad),y=Math.max(0,b.y-pad),r=Math.min(w,b.x+b.w+pad),s=Math.min(h,b.y+b.h+pad);
 for(const p of points){x=Math.min(x,Math.max(0,p.x-8));y=Math.min(y,Math.max(0,p.y-8));r=Math.max(r,Math.min(w,p.x+9));s=Math.max(s,Math.min(h,p.y+9));}
 return {x,y,w:r-x,h:s-y};
}
function cleanSingletons(mask,w,h,points){
 const out=mask.slice(),keep=new Set(points.filter(p=>p.label).map(p=>p.y*w+p.x));let removed=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;if(!mask[i]||keep.has(i))continue;let n=0;for(let yy=Math.max(0,y-1);yy<=Math.min(h-1,y+1);yy++)for(let xx=Math.max(0,x-1);xx<=Math.min(w-1,x+1);xx++)if((xx!==x||yy!==y)&&mask[yy*w+xx])n++;if(!n){out[i]=0;removed++;}}
 return {mask:out,removed};
}
window.MooliQuality={inspect,rankMask,refineBox,cleanSingletons};
