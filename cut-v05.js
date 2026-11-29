(()=>{'use strict';
const M=window.MooliMask,Q=window.MooliQuality,F=window.MooliFocus;let focus=null, focusFactor=1, focusCandidate=null, ghost=true, stroke=null, frame=0, sourceCrop=null;let firstPass=[],phase=0,backup=[],backupIndex=0;const ids=['aiMode','aiPositive','aiNegative','aiClear','aiRun','aiNext','aiApply','aiCancel','aiMask','localRun','roiSize','localTolerance','trimNoise','edgeMinus','edgePlus','brushAdd','brushRemove','maskUndo','brushSize','pointMode','aiRefine','autoSpecks','originalCandidate'];let roi=null, editMode='point', history=[];
let active=false, positive=true, prompts=[], candidates=[], selected=0, busy=false, job=0, worker=null;
const baseRender=render;
const note=s=>$('aiStatus').textContent=s;
function controls(){
  $('aiMode').disabled=!original||active||busy;
  for(const id of ids.slice(1))$(id).disabled=!active||busy;
  $('aiRun').disabled=!active||busy||!prompts.some(p=>p.label===1);
  $('aiNext').disabled=!active||busy||candidates.length<2;
  $('aiApply').disabled=!active||busy||!candidates.length;
  $('aiCancel').disabled=!active;
  $('aiMask').disabled=!active||busy;$('aiRefine').disabled=!active||busy||!candidates.length||!prompts.some(p=>p.label===1);$('autoSpecks').disabled=!active||busy||!candidates.length;$('originalCandidate').disabled=!active||busy||!backup.length;$('localRun').disabled=!active||busy||!prompts.some(p=>p.label===1);for(const id of ['trimNoise','edgeMinus','edgePlus','brushAdd','brushRemove','brushSize'])$(id).disabled=!active||busy||!candidates.length;$('maskUndo').disabled=!active||busy||!history.length;$('pointMode').disabled=!active||busy;for(const id of ['brushAdd','brushRemove','pointMode'])$(id).setAttribute('aria-pressed',String(editMode===({brushAdd:'add',brushRemove:'remove',pointMode:'point'})[id]));
  for(const id of ['focusAdd','focusErase','focusUndo','focusFit','focusWider','focusGhost','focusSave','focusNext','focusBrush','focusName'])$(id).disabled=!active||busy||!candidates.length; $('focusUndo').disabled=!active||busy||!history.length;$('focusNext').disabled=!active||busy||candidates.length<2;$('focusAdd').setAttribute('aria-pressed',String(editMode==='add'));$('focusErase').setAttribute('aria-pressed',String(editMode==='remove'));$('focusGhost').setAttribute('aria-pressed',String(ghost));$('aiPositive').setAttribute('aria-pressed',String(positive));
  $('aiNegative').setAttribute('aria-pressed',String(!positive));
}
function clearPrediction(){candidates=[];selected=0;history=[];editMode='point';firstPass=[];phase=0;backup=[];backupIndex=0;$('compareBox').hidden=true;$('focusPanel').hidden=true;focus=null;focusCandidate=null;stroke=null;sourceCrop=null;}
function invalidate(){$('maskQA').textContent='尚未生成遮罩。';job++;if(busy&&worker){worker.terminate();worker=null;}busy=false;clearPrediction();prompts=[];active=false;controls();}
render=function(){invalidate();baseRender();controls();};
function draw(){
  if(!original)return;
  ec.putImageData(remaining,0,0);
  if(candidates.length){
    let m=candidates[selected].mask,overlay=new ImageData(W,H),d=overlay.data;
    for(let i=0;i<m.length;i++)if(m[i]&&remaining.data[i*4+3]){let j=i*4;d[j]=30;d[j+1]=185;d[j+2]=125;d[j+3]=110;}
    ec.drawImage(surface(overlay),0,0);
  }
  if(prompts.length&&Number($('roiSize').value)<1){const b=M.regionBounds(W,H,prompts,Number($('roiSize').value));ec.strokeStyle='#3675bb';ec.lineWidth=Math.max(1,W/600);ec.setLineDash([6,4]);ec.strokeRect(b.x,b.y,b.w,b.h);ec.setLineDash([]);}for(const p of prompts){
    ec.beginPath();ec.fillStyle=p.label?'#20a675':'#e34c68';ec.arc(p.x,p.y,Math.max(5,W/100),0,Math.PI*2);ec.fill();
    ec.strokeStyle='white';ec.lineWidth=Math.max(2,W/400);ec.stroke();
  }
  controls();
}
function showCandidate(){
  const c=candidates[selected];if(!c)return;
  let {count,claimed,background,positiveMiss,negativeHit}=M.assess(c.mask,foreground.data,remaining.data,W,H,prompts);$('maskQA').textContent='遮罩检查：保留点遗漏 '+positiveMiss+' · 排除点误选 '+negativeHit+' · 已拆出像素 '+claimed.toLocaleString()+' · 背景像素 '+background.toLocaleString()+'。'+(positiveMiss||negativeHit?'请先修正标记冲突。':'标记检查通过，不代表部件语义正确。');
  const quality=Q.inspect(c.mask,foreground.data,remaining.data,W,H,prompts,c.box);$('qualityDetail').textContent='边界颜色对比 '+Math.round(quality.contrast*100)+'% · 触及推理边界 '+quality.touch+' 像素 · '+(quality.miss||quality.hit?'有标记冲突':'标记无冲突')+'。仅启发式指标，不是精度百分比。';compare(c,quality);showFocus(c,quality);const score=Number.isFinite(c.score)?' · 模型预测分数 '+c.score.toFixed(2):'';
  note((c.source||'AI')+' 候选 '+(selected+1)+' / '+candidates.length+' · '+count.toLocaleString()+' 个待提取像素 · '+claimed.toLocaleString()+' 个已拆出像素（自动排除）'+score+'。绿色为选区，请检查是否带入相邻部件。');
  $('aiApply').disabled=count===0;
  draw();if(count===0){$('aiApply').disabled=true;$('focusSave').disabled=true;}
}
function compare(c,q){const panel=$('compareBox');if(!q.bounds){panel.hidden=true;return;}const b=Q.refineBox(q.bounds,W,H,[]);const scale=Math.min(1,420/Math.max(b.w,b.h));const ww=Math.max(1,Math.round(b.w*scale)),hh=Math.max(1,Math.round(b.h*scale));const originalCanvas=$('compareOriginal'),cutCanvas=$('compareCut');for(const canvas of [originalCanvas,cutCanvas]){canvas.width=ww;canvas.height=hh;}originalCanvas.getContext('2d').drawImage(surface(foreground),b.x,b.y,b.w,b.h,0,0,ww,hh);const tmp=document.createElement('canvas');tmp.width=b.w;tmp.height=b.h;const ctx=tmp.getContext('2d'),d=ctx.createImageData(b.w,b.h);for(let y=0;y<b.h;y++)for(let x=0;x<b.w;x++){let i=(b.y+y)*W+b.x+x,k=i*4;if(c.mask[i]&&remaining.data[k+3])d.data.set(remaining.data.subarray(k,k+4),(y*b.w+x)*4);}ctx.putImageData(d,0,0);cutCanvas.getContext('2d').drawImage(tmp,0,0,ww,hh);panel.hidden=false;}

const fc=$('focusCanvas'),fx=fc.getContext('2d');
function setupCrop(){if(!focus)return;fc.width=focus.w;fc.height=focus.h;const x=document.createElement('canvas');x.width=focus.w;x.height=focus.h;const ctx=x.getContext('2d');ctx.drawImage(surface(foreground),focus.x,focus.y,focus.w,focus.h,0,0,focus.w,focus.h);sourceCrop=ctx.getImageData(0,0,focus.w,focus.h);}
function paintFocus(){
 if(!focus||!candidates.length||!sourceCrop)return;
 const mask=candidates[selected].mask,d=new ImageData(focus.w,focus.h),a=d.data,ref=sourceCrop.data;
 for(let y=0;y<focus.h;y++)for(let x=0;x<focus.w;x++){const i=(focus.y+y)*W+focus.x+x,k=i*4,j=(y*focus.w+x)*4;
 if(mask[i]&&remaining.data[k+3]){a[j]=remaining.data[k];a[j+1]=remaining.data[k+1];a[j+2]=remaining.data[k+2];a[j+3]=remaining.data[k+3];}
 else if(ghost&&ref[j+3]){a[j]=ref[j];a[j+1]=ref[j+1];a[j+2]=ref[j+2];a[j+3]=Math.round(ref[j+3]*(remaining.data[k+3] ? .25 : .10));}}
 fx.putImageData(d,0,0);
}
function showFocus(c,q){
 const panel=$('focusPanel'),fresh=focusCandidate!==c;
 if(fresh){focusCandidate=c;focusFactor=1;focus=F.focusBox(q.bounds||c.box||roi,W,H,prompts,focusFactor);setupCrop();editMode='remove';$('focusBrush').value='10';$('focusName').value=$('name').value; }
 if(!focus){focus=F.focusBox(q.bounds||roi,W,H,prompts);setupCrop();}
 panel.hidden=false;paintFocus();
 $('focusInfo').textContent='候选 '+(selected+1)+' / '+candidates.length+' · '+focus.w+' × '+focus.h+' 原图像素 · 自动局部放大';
 if(fresh)requestAnimationFrame(()=>{if(!panel.hidden)panel.scrollIntoView({block:'start',behavior:'auto'});});
}
function refocus(factor){if(!candidates.length||busy||stroke)return;const c=candidates[selected],q=Q.inspect(c.mask,foreground.data,remaining.data,W,H,prompts,c.box);focusFactor=factor;focus=F.focusBox(q.bounds||c.box||roi,W,H,prompts,factor);setupCrop();paintFocus();$('focusInfo').textContent='候选 '+(selected+1)+' / '+candidates.length+' · '+focus.w+' × '+focus.h+' 原图像素';}
function fp(ev){const r=fc.getBoundingClientRect();return F.mapPoint(focus,(ev.clientX-r.left)/r.width,(ev.clientY-r.top)/r.height);}
function brushRadius(){return Math.max(1,Math.round(Number($('focusBrush').value)*focus.w/Math.max(1,fc.getBoundingClientRect().width)/2));}
function queuePaint(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;paintFocus();});}
fc.addEventListener('pointerdown',ev=>{
 if(!active||busy||!focus||!candidates.length||stroke||ev.button>0)return;ev.preventDefault();
 if(editMode==='point')editMode='remove';const c=candidates[selected],old=c.mask;c.mask=old.slice();history.push(old);if(history.length>8)history.shift();
 const a=fp(ev);stroke={id:ev.pointerId,last:a,c,r:brushRadius(),add:editMode==='add'};F.paintLine(c.mask,remaining.data,W,H,a,a,stroke.r,stroke.add);try{fc.setPointerCapture(ev.pointerId);}catch{}controls();queuePaint();
});
fc.addEventListener('pointermove',ev=>{if(!stroke||stroke.id!==ev.pointerId)return;ev.preventDefault();const b=fp(ev);F.paintLine(stroke.c.mask,remaining.data,W,H,stroke.last,b,stroke.r,stroke.add);stroke.last=b;queuePaint();});
function finishStroke(ev){if(!stroke||stroke.id!==ev.pointerId)return;stroke=null;if(candidates.length)showCandidate();}
for(const type of ['pointerup','pointercancel','lostpointercapture'])fc.addEventListener(type,finishStroke);
$('focusAdd').onclick=()=>{editMode='add';controls();$('focusHelp').textContent='在淡色原画参考上涂抹，补回原有像素。';if(!ghost){ghost=true;paintFocus();controls();}};
$('focusErase').onclick=()=>{editMode='remove';controls();$('focusHelp').textContent='在扣图结果上直接涂抹，擦除误扣。';};
$('focusGhost').onclick=()=>{ghost=!ghost;paintFocus();controls();};
$('focusUndo').onclick=()=>$('maskUndo').click();
$('focusFit').onclick=()=>refocus(1);
$('focusWider').onclick=()=>refocus(Math.min(8,focusFactor*1.6));
$('focusNext').onclick=()=>$('aiNext').click();
$('focusName').oninput=()=>{$('name').value=$('focusName').value;};
$('focusSave').onclick=()=>{$('name').value=$('focusName').value;$('aiApply').click();};
function cancel(){
  job++;busy=false;active=false;prompts=[];clearPrediction();
  if(worker){worker.terminate();worker=null;}
  baseRender();controls();note('已退出 AI 模式。未修改图层。');
}
$('aiMode').onclick=()=>{if(!original)return;active=true;positive=true;points=[];prompts=[];clearPrediction();note('在左侧原画上点选要保留的部件，必要时标记不需要的区域。');draw();};
$('aiPositive').onclick=()=>{editMode='point';positive=true;controls();note('点击要保留的区域（绿色点）。');};
$('aiNegative').onclick=()=>{editMode='point';positive=false;controls();note('点击不要的相邻区域（红色点）。');};
$('aiClear').onclick=()=>{prompts=[];clearPrediction();draw();note('已清空标记和候选遮罩。');};
$('aiCancel').onclick=cancel;
e.addEventListener('pointerdown',ev=>{
  if($('viewPan').getAttribute('aria-pressed')==='true'){ev.stopImmediatePropagation();return;}if(!active)return;
  ev.preventDefault();ev.stopImmediatePropagation();
  if(busy)return;
  const r=e.getBoundingClientRect();
  const x=Math.max(0,Math.min(W-1,Math.floor((ev.clientX-r.left)*W/r.width)));
  const y=Math.max(0,Math.min(H-1,Math.floor((ev.clientY-r.top)*H/r.height)));
  if(editMode!=='point'&&candidates.length){editMask(m=>M.stamp(m,W,H,x,y,Number($('brushSize').value),editMode==='add'));return;}if(prompts.length>=24){note('最多24个标记，请先清空。');return;}
  prompts.push({x,y,label:positive?1:0});clearPrediction();draw();note('已有 '+prompts.length+' 个标记，点击生成候选。');
},true);
function getWorker(){
  if(worker)return worker;
  worker=new Worker('./sam-worker.js',{type:'module'});
  worker.onmessage=({data:m})=>{
    if(!active||!busy)return;
    if(m.type==='progress'){note('首次下载 AI 模型：'+(m.label||'')+(m.percent===null?'':' '+m.percent+'%'));return;}
    if(m.id!==job)return;
    if(m.type==='stage'){note(m.label);return;}
    busy=false;
    if(m.type==='error'){if(phase===2&&firstPass.length){candidates=firstPass;selected=0;phase=0;firstPass=[];showCandidate();note('二次推理失败，已保留首轮候选：'+m.label);}else{note('AI 运行失败：'+m.label+'。可尝试重新加载，或继续使用原有扣图工具。');controls();}return;}
    if(m.type==='result'){
      try{
        const fresh=m.candidates.slice(0,4).map(c=>({mask:M.expandMask(c.mask,roi,W,H),score:c.score,source:phase===2?'AI 二次局部':'AI 首轮',box:{...roi}}));
        const combined=phase===2?[...firstPass,...fresh]:fresh;
        for(const c of combined)c.rank=Q.rankMask(Q.inspect(c.mask,foreground.data,remaining.data,W,H,prompts,c.box),c.score);
        candidates=combined.sort((a,b)=>b.rank-a.rank).slice(0,6);
        selected=0;
        if(phase===1&&candidates.length&&$('autoRefine').checked){
          const q=Q.inspect(candidates[0].mask,foreground.data,remaining.data,W,H,prompts,roi);
          const next=Q.refineBox(q.bounds,W,H,prompts);
          if(next&&next.w*next.h<roi.w*roi.h*.80&&q.miss===0&&q.hit===0&&q.touch===0){firstPass=candidates.slice();phase=2;submit(next);return;}
        }
        phase=0;firstPass=[];backup=candidates.map(c=>({...c,mask:c.mask}));backupIndex=0;
      }catch(err){if(firstPass.length){candidates=firstPass;selected=0;firstPass=[];phase=0;showCandidate();note('二次遮罩异常，已恢复首轮。');return;}clearPrediction();note('局部遮罩转换失败：'+err.message);controls();return;}
      if(candidates.length)showCandidate();else{note('未获得有效遮罩。');controls();}
    }
  };
  worker.onerror=err=>{if(worker)worker.terminate();worker=null;busy=false;if(phase===2&&firstPass.length){candidates=firstPass;selected=0;phase=0;firstPass=[];showCandidate();note('二次推理线程退出，已恢复首轮候选。');return;}clearPrediction();note('AI 工作线程启动失败：'+(err.message||'浏览器或网络限制')+'。基础功能仍可使用。');controls();};
  return worker;
}
$('aiRun').onclick=()=>{
  if(!active||busy||!prompts.some(p=>p.label===1))return;
  clearPrediction();phase=1;submit(M.regionBounds(W,H,prompts,Number($('roiSize').value)));};
function submit(box){busy=true;const id=++job;draw();note(phase===2?'正在局部二次推理，保留首轮候选…':'正在加载 AI 引擎，首次需下载模型文件。');
  try{
    roi=box;const c=document.createElement('canvas');c.width=roi.w;c.height=roi.h;
    const x=c.getContext('2d');x.fillStyle='white';x.fillRect(0,0,roi.w,roi.h);x.drawImage(surface(foreground),roi.x,roi.y,roi.w,roi.h,0,0,roi.w,roi.h);
    getWorker().postMessage({type:'predict',id,image:c.toDataURL('image/png'),width:roi.w,height:roi.h,points:prompts.map(p=>({...p,x:p.x-roi.x,y:p.y-roi.y}))});
  }catch(err){busy=false;if(firstPass.length){candidates=firstPass;selected=0;phase=0;firstPass=[];showCandidate();}note('无法启动 AI：'+err.message);controls();}
}
$('aiNext').onclick=()=>{if(!busy&&!stroke&&candidates.length){selected=(selected+1)%candidates.length;backupIndex=selected;history=[];editMode='point';showCandidate();}};
$('aiApply').onclick=()=>{
  if(!active||busy||stroke||!candidates.length)return;
  if(layers.length>=64){note('当前最多64层，请先整理图层。');return;}
  const n=partition(candidates[selected].mask,$('name').value.trim()||'AI 部件');
  if(!n){note('候选没有可提取的剩余像素。');return;}
  $('name').value='';points=[];render();note('已提取 '+n.toLocaleString()+' 个原画像素，未生成或改写原画颜色。');
};
// Optional external mask: white selects, black/transparent excludes, exact canvas alignment.
$('aiMask').onchange=async ev=>{
  const f=ev.target.files[0];ev.target.value='';if(!f||!active||busy)return;
  const id=++job;busy=true;controls();let u=URL.createObjectURL(f);
  try{
    const i=await loadURL(u);if(id!==job||!active)return;
    if(i.width!==W||i.height!==H)throw Error('遮罩尺寸必须与当前画布一致：'+W+' × '+H);
    const d=imageData(i,W,H).data,m=new Uint8Array(W*H);
    for(let j=0;j<m.length;j++){const k=j*4;m[j]=d[k+3]>=128&&(d[k]+d[k+1]+d[k+2])/3>=128?1:0;}
    candidates=[{mask:m,score:NaN,source:'外部遮罩'}];selected=0;busy=false;showCandidate();
  }catch(err){if(id===job){busy=false;note('遮罩读取失败：'+err.message);controls();}}
  finally{URL.revokeObjectURL(u);}
};

$('aiRefine').onclick=()=>{if(!candidates.length||busy)return;const q=Q.inspect(candidates[selected].mask,foreground.data,remaining.data,W,H,prompts,roi),b=Q.refineBox(q.bounds,W,H,prompts);if(!b){note('没有可细化的区域。');return;}firstPass=candidates.slice();phase=2;submit(b);};
$('autoSpecks').onclick=()=>{if(!candidates.length)return;const q=Q.cleanSingletons(candidates[selected].mask,W,H,prompts);if(!q.removed){note('未找到独立单像素杂物。');return;}editMask(()=>q.mask);note('移除 '+q.removed+' 个孤立单像素，可撤销。');};
$('originalCandidate').onclick=()=>{if(!backup.length)return;const i=Math.min(selected,backup.length-1);editMask(()=>backup[i].mask.slice());};
function editMask(fn){
 if(!active||busy||!candidates.length)return;
 const c=candidates[selected];history.push(c.mask);if(history.length>8)history.shift();
 c.mask=fn(c.mask);showCandidate();
}
$('maskUndo').onclick=()=>{if(history.length&&candidates.length){candidates[selected].mask=history.pop();showCandidate();}};
$('trimNoise').onclick=()=>{if(!prompts.some(p=>p.label===1)){note('需要至少一个保留点来判断主区域。');return;}editMask(m=>M.seedComponents(m,W,H,prompts));};
$('edgeMinus').onclick=()=>editMask(m=>M.edgeStep(m,W,H,-1));
$('edgePlus').onclick=()=>editMask(m=>M.edgeStep(m,W,H,1));
$('brushAdd').onclick=()=>{editMode='add';controls();note('点击画布补回局部像素。');};
$('brushRemove').onclick=()=>{editMode='remove';controls();note('点击画布移除局部像素。');};
$('pointMode').onclick=()=>{editMode='point';controls();note('点选模式：添加新标记会清除现有候选。');};
$('roiSize').onchange=()=>{clearPrediction();draw();note('局部范围已更改，请重新生成。');};
$('localRun').onclick=()=>{
 if(!active||busy||!prompts.some(p=>p.label===1))return;
 clearPrediction();busy=true;controls();const id=++job;note('正在进行本地颜色连通分割…');
 // Allow the UI to paint before CPU work. No remote model is called.
 setTimeout(()=>{if(!active||id!==job)return;try{
  const box=M.regionBounds(W,H,prompts,Number($('roiSize').value));
  const tol=Number($('localTolerance').value);
  const mask=M.regionGrow(remaining.data,W,H,prompts,box,tol);
  candidates=[{mask,score:NaN,source:'本地颜色算法（非 AI）'}];selected=0;busy=false;showCandidate();
 }catch(err){busy=false;controls();note('本地算法失败：'+err.message);}},30);
};
$('viewZoom').onchange=()=>{e.style.width=(Number($('viewZoom').value)*100)+'%';e.style.maxWidth='none';};
$('viewPan').onclick=()=>{const on=$('viewPan').getAttribute('aria-pressed')!=='true';$('viewPan').setAttribute('aria-pressed',String(on));e.style.touchAction=on?'pan-x pan-y':'none';note(on?'移动视图模式：滑动画布定位。':'编辑模式：点击画布进行操作。');};
e.addEventListener('pointerdown',ev=>{if($('viewPan').getAttribute('aria-pressed')==='true')ev.stopImmediatePropagation();},true);
controls();
})();