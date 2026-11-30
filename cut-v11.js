(()=>{'use strict';
const M=window.MooliMask,Q=window.MooliQuality,F=window.MooliFocus,S=window.MooliSmart,R=window.MooliReview,B=window.MooliBatch,P=window.MooliPlan;let batch=null,batchRunning=false,batchKeep=false,batchSelected=null;let proposal=null,review=null,reviewWorker=null,reviewId=0,reviewPending=null;let focus=null, focusFactor=1, focusCandidate=null, ghost=true, stroke=null, frame=0, sourceCrop=null,focusPixels=null, cursor=null, precise=true, dirty=null;let firstPass=[],phase=0,backup=[],backupIndex=0;const ids=['aiMode','aiPositive','aiNegative','aiClear','aiRun','aiNext','aiApply','aiCancel','aiMask','localRun','roiSize','localTolerance','trimNoise','edgeMinus','edgePlus','brushAdd','brushRemove','maskUndo','brushSize','pointMode','aiRefine','autoSpecks','originalCandidate'];let roi=null, editMode='point', history=[];
let active=false, positive=true, prompts=[], candidates=[], selected=0, busy=false, job=0, worker=null;
const baseRender=render;
const note=s=>$('aiStatus').textContent=s;
function controls(){ $('planStart').disabled=!original||busy||!!stroke;$('planText').disabled=busy;$('planFile').disabled=busy;$('planCopy').disabled=!original;$('batchStart').disabled=!original||busy||!!stroke;$('batchStop').disabled=!batchRunning;$('batchDensity').disabled=batchRunning;for(const b of $('batchList').querySelectorAll('button'))b.disabled=busy||!!stroke;if((review&&(!candidates.length||review.c!==candidates[selected]||review.base!==candidates[selected].mask))||(reviewPending&&(!candidates.length||reviewPending.c!==candidates[selected]||reviewPending.base!==candidates[selected].mask)))resetReview('遮罩已修改，点击重新检查。');if(proposal&&(!candidates.length||proposal.c!==candidates[selected]||proposal.base!==candidates[selected].mask))clearProposal();
  $('aiMode').disabled=!original||active||busy;
  for(const id of ids.slice(1))$(id).disabled=!active||busy;
  $('aiRun').disabled=!active||busy||!prompts.some(p=>p.label===1);
  $('aiNext').disabled=!active||busy||candidates.length<2;
  $('aiApply').disabled=!active||busy||!candidates.length;
  $('aiCancel').disabled=!active;
  $('aiMask').disabled=!active||busy;$('aiRefine').disabled=!active||busy||!candidates.length||!prompts.some(p=>p.label===1);$('autoSpecks').disabled=!active||busy||!candidates.length;$('originalCandidate').disabled=!active||busy||!backup.length;$('localRun').disabled=!active||busy||!prompts.some(p=>p.label===1);for(const id of ['trimNoise','edgeMinus','edgePlus','brushAdd','brushRemove','brushSize'])$(id).disabled=!active||busy||!candidates.length;$('maskUndo').disabled=!active||busy||!history.length;$('pointMode').disabled=!active||busy;for(const id of ['brushAdd','brushRemove','pointMode'])$(id).setAttribute('aria-pressed',String(editMode===({brushAdd:'add',brushRemove:'remove',pointMode:'point'})[id]));
  for(const id of ['focusAdd','focusErase','focusUndo','focusFit','focusWider','focusGhost','focusSave','focusNext','focusBrush','focusName'])$(id).disabled=!active||busy||!candidates.length; for(const id of ['focusEdgeMinus','focusEdgePlus','focusCloser','focusPrecision','focusStamp','focusLeft','focusRight','focusUp','focusDown'])$(id).disabled=!active||busy||!candidates.length||!!stroke;$('focusStamp').disabled=!active||busy||!candidates.length||!cursor||!!stroke;$('focusPrecision').setAttribute('aria-pressed',String(precise));$('focusPrecision').textContent=precise?'精准定位 · 切换':'直接涂抹 · 切换';$('focusUndo').disabled=!active||busy||!history.length||!!stroke;$('focusNext').disabled=!active||busy||candidates.length<2;$('focusAdd').setAttribute('aria-pressed',String(editMode==='add'));$('focusErase').setAttribute('aria-pressed',String(editMode==='remove'));$('focusGhost').setAttribute('aria-pressed',String(ghost));$('aiPositive').setAttribute('aria-pressed',String(positive));
  $('aiNegative').setAttribute('aria-pressed',String(!positive));for(const id of ['smartAdd','smartErase','smartSnap','smartRadius','smartTolerance'])$(id).disabled=!active||busy||!!stroke||!cursor||!candidates.length;$('smartAccept').disabled=!proposal||busy||!!stroke;$('smartReject').disabled=!proposal||busy||!!stroke;$('reviewRun').disabled=!active||busy||!!stroke||!candidates.length||!!reviewPending;$('reviewApply').disabled=!proposal||!proposal.review||busy||!!stroke;$('reviewDismiss').disabled=!proposal||!proposal.review||busy||!!stroke;
}
function clearPrediction(){batchSelected=null;resetReview();clearProposal();candidates=[];selected=0;history=[];editMode='point';firstPass=[];phase=0;backup=[];backupIndex=0;$('compareBox').hidden=true;$('focusPanel').hidden=true;focus=null;focusCandidate=null;stroke=null;sourceCrop=null;focusPixels=null;cursor=null;dirty=null;}
function invalidate(){if(!batchKeep){batch=null;batchSelected=null;$('batchList').replaceChildren();$('planReport').textContent='';$('batchStatus').textContent='导入原画并去除背景后，开始本地自动拆分。';}batchRunning=false;$('maskQA').textContent='尚未生成遮罩。';job++;if(busy&&worker){worker.terminate();worker=null;}busy=false;clearPrediction();prompts=[];active=false;controls();}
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
  const c=candidates[selected];if(!c)return;if(proposal&&(proposal.c!==c||proposal.base!==c.mask))clearProposal();
  let {count,claimed,background,positiveMiss,negativeHit}=M.assess(c.mask,foreground.data,remaining.data,W,H,prompts);$('maskQA').textContent='遮罩检查：保留点遗漏 '+positiveMiss+' · 排除点误选 '+negativeHit+' · 已拆出像素 '+claimed.toLocaleString()+' · 背景像素 '+background.toLocaleString()+'。'+(positiveMiss||negativeHit?'请先修正标记冲突。':'标记检查通过，不代表部件语义正确。');
  const quality=Q.inspect(c.mask,foreground.data,remaining.data,W,H,prompts,c.box);$('qualityDetail').textContent='边界颜色对比 '+Math.round(quality.contrast*100)+'% · 触及推理边界 '+quality.touch+' 像素 · '+(quality.miss||quality.hit?'有标记冲突':'标记无冲突')+'。仅启发式指标，不是精度百分比。';compare(c,quality);showFocus(c,quality);const score=Number.isFinite(c.score)?' · 模型预测分数 '+c.score.toFixed(2):'';
  note((c.source||'AI')+' 候选 '+(selected+1)+' / '+candidates.length+' · '+count.toLocaleString()+' 个待提取像素 · '+claimed.toLocaleString()+' 个已拆出像素（自动排除）'+score+'。绿色为选区，请检查是否带入相邻部件。');
  $('aiApply').disabled=count===0;
  draw();if(count===0){$('aiApply').disabled=true;$('focusSave').disabled=true;}
}
function compare(c,q){const panel=$('compareBox');if(!q.bounds){panel.hidden=true;return;}const b=Q.refineBox(q.bounds,W,H,[]);const scale=Math.min(1,420/Math.max(b.w,b.h));const ww=Math.max(1,Math.round(b.w*scale)),hh=Math.max(1,Math.round(b.h*scale));const originalCanvas=$('compareOriginal'),cutCanvas=$('compareCut');for(const canvas of [originalCanvas,cutCanvas]){canvas.width=ww;canvas.height=hh;}originalCanvas.getContext('2d').drawImage(surface(foreground),b.x,b.y,b.w,b.h,0,0,ww,hh);const tmp=document.createElement('canvas');tmp.width=b.w;tmp.height=b.h;const ctx=tmp.getContext('2d'),d=ctx.createImageData(b.w,b.h);for(let y=0;y<b.h;y++)for(let x=0;x<b.w;x++){let i=(b.y+y)*W+b.x+x,k=i*4;if(c.mask[i]&&remaining.data[k+3])d.data.set(remaining.data.subarray(k,k+4),(y*b.w+x)*4);}ctx.putImageData(d,0,0);cutCanvas.getContext('2d').drawImage(tmp,0,0,ww,hh);panel.hidden=false;}

const fc=$('focusCanvas'),fx=fc.getContext('2d');
function setupCrop(){if(!focus)return;fc.width=focus.w;fc.height=focus.h;const x=document.createElement('canvas');x.width=focus.w;x.height=focus.h;const ctx=x.getContext('2d');ctx.drawImage(surface(foreground),focus.x,focus.y,focus.w,focus.h,0,0,focus.w,focus.h);sourceCrop=ctx.getImageData(0,0,focus.w,focus.h);focusPixels=new ImageData(focus.w,focus.h);dirty=null;cursor={x:focus.x+Math.floor(focus.w/2),y:focus.y+Math.floor(focus.h/2)};}
function paintFocus(region=null){
 if(!focus||!candidates.length||!sourceCrop)return;
 const mask=candidates[selected].mask,d=focusPixels,a=d.data,ref=sourceCrop.data;const l=region?Math.max(0,region.x-focus.x):0,t=region?Math.max(0,region.y-focus.y):0,r=region?Math.min(focus.w,region.x+region.w-focus.x):focus.w,b=region?Math.min(focus.h,region.y+region.h-focus.y):focus.h;if(r<=l||b<=t)return;
 for(let y=t;y<b;y++)for(let x=l;x<r;x++){const i=(focus.y+y)*W+focus.x+x,k=i*4,j=(y*focus.w+x)*4;
 if(mask[i]&&remaining.data[k+3]){a[j]=remaining.data[k];a[j+1]=remaining.data[k+1];a[j+2]=remaining.data[k+2];a[j+3]=remaining.data[k+3];}
 else if(ghost&&ref[j+3]){a[j]=ref[j];a[j+1]=ref[j+1];a[j+2]=ref[j+2];a[j+3]=Math.round(ref[j+3]*(remaining.data[k+3] ? .25 : .10));}else{a[j]=a[j+1]=a[j+2]=a[j+3]=0;}if(proposal&&proposal.c===candidates[selected]&&proposal.base===mask&&proposal.mask[i]!==mask[i]){a[j]=proposal.mask[i]?35:238;a[j+1]=proposal.mask[i]?190:75;a[j+2]=proposal.mask[i]?115:100;a[j+3]=205;}}
 fx.putImageData(d,0,0,l,t,r-l,b-t);updateCursor();
}
function showFocus(c,q){
 const panel=$('focusPanel'),fresh=focusCandidate!==c;
 if(fresh){focusCandidate=c;focusFactor=1;focus=F.focusBox(q.bounds||c.box||roi,W,H,prompts,focusFactor);setupCrop();editMode='remove';$('focusBrush').value='10';$('focusName').value=$('name').value; }
 if(!focus){focus=F.focusBox(q.bounds||roi,W,H,prompts);setupCrop();}
 panel.hidden=false;paintFocus();
 $('focusInfo').textContent='候选 '+(selected+1)+' / '+candidates.length+' · '+focus.w+' × '+focus.h+' 原图像素 · 自动局部放大';
 if(fresh)requestAnimationFrame(()=>{if(!panel.hidden&&candidates[selected]===c){panel.scrollIntoView({block:'start',behavior:'auto'});updateCursor();if(!reviewPending&&!review&&$('reviewAuto').checked)runReview();}});
}
function refocus(factor){if(!candidates.length||busy||stroke)return;clearProposal();const c=candidates[selected],q=Q.inspect(c.mask,foreground.data,remaining.data,W,H,prompts,c.box);focusFactor=factor;focus=F.focusBox(q.bounds||c.box||roi,W,H,prompts,factor);setupCrop();paintFocus();$('focusInfo').textContent='候选 '+(selected+1)+' / '+candidates.length+' · '+focus.w+' × '+focus.h+' 原图像素';}
function fp(ev){const r=fc.getBoundingClientRect();return F.mapPoint(focus,(ev.clientX-r.left)/r.width,(ev.clientY-r.top)/r.height);}
function brushRadius(){return Math.max(0,Math.round((Number($('focusBrush').value)*focus.w/Math.max(1,fc.getBoundingClientRect().width)-1)/2));}
function updateCursor(){
 const el=$('focusCursor');if(!cursor||!focus||!candidates.length){el.hidden=true;return;}
 const r=fc.getBoundingClientRect(),rad=brushRadius(),diam=Math.max(4,(2*rad+1)*r.width/focus.w);
 el.hidden=false;el.style.left=((cursor.x-focus.x+.5)/focus.w*100)+'%';el.style.top=((cursor.y-focus.y+.5)/focus.h*100)+'%';el.style.width=diam+'px';el.style.height=diam+'px';el.dataset.mode=editMode==='add'?'add':'remove';
 $('focusCoordinate').textContent='原图坐标 '+cursor.x+', '+cursor.y+' · 笔刷直径 '+(rad*2+1)+' px';
}
function queuePaint(a,b,r){const box={x:Math.min(a.x,b.x)-r,y:Math.min(a.y,b.y)-r,w:Math.abs(a.x-b.x)+2*r+1,h:Math.abs(a.y-b.y)+2*r+1};if(dirty){const x=Math.min(dirty.x,box.x),y=Math.min(dirty.y,box.y);dirty={x,y,w:Math.max(dirty.x+dirty.w,box.x+box.w)-x,h:Math.max(dirty.y+dirty.h,box.y+box.h)-y};}else dirty=box;if(!frame)frame=requestAnimationFrame(()=>{frame=0;const region=dirty;dirty=null;if(region)paintFocus(region);});}
function moveCursor(x,y){if(proposal)clearProposal(true);if(!focus)return;cursor={x:Math.max(focus.x,Math.min(focus.x+focus.w-1,x)),y:Math.max(focus.y,Math.min(focus.y+focus.h-1,y))};updateCursor();}
function resetReview(message='等待检查当前候选。'){reviewId++;if(reviewWorker){reviewWorker.terminate();reviewWorker=null;}reviewPending=null;review=null;$('reviewList').replaceChildren();$('reviewInfo').textContent=message;$('reviewApply').disabled=true;$('reviewDismiss').disabled=true;}
function renderReview(result){const list=$('reviewList');list.replaceChildren();$('reviewInfo').textContent=result.issues.length?'发现 '+result.issues.length+' 处待核查建议'+(result.truncated?'（仅显示优先项）':'')+'。疑似问题不等于实际错误。':'未发现规则覆盖范围内的明显问题；仍需检查部件完整性。';const titles={fragment:'疑似孤立碎片',hole:'疑似内部小缺口',edge:'疑似边界偏差',positive:'保留点未选中',negative:'排除点被选中'};result.issues.forEach((issue,i)=>{const b=document.createElement('button');b.type='button';b.textContent=(i+1)+' · '+titles[issue.type]+' · '+issue.pixels.length+'px';b.onclick=()=>previewIssue(i);list.append(b);});}
function runReview(){if(!active||busy||stroke||!candidates.length||reviewPending)return;resetReview('正在检查当前候选…');clearProposal(true);const c=candidates[selected],id=++reviewId,q=Q.inspect(c.mask,foreground.data,remaining.data,W,H,prompts,c.box);reviewPending={c,base:c.mask,id};controls();try{reviewWorker=new Worker('./review-worker-v08.js');reviewWorker.onmessage=({data:m})=>{if(!reviewPending||m.id!==id||id!==reviewId)return;const pending=reviewPending;reviewPending=null;if(reviewWorker){reviewWorker.terminate();reviewWorker=null;}if(candidates[selected]!==pending.c||pending.base!==pending.c.mask){resetReview('候选已改变，请重新检查。');controls();return;}if(m.error){resetReview('检查失败：'+m.error);controls();return;}review={...pending,result:m.result};renderReview(m.result);controls();};reviewWorker.onerror=()=>{if(id!==reviewId)return;resetReview('独立检查线程启动失败，可点击重试。');controls();};reviewWorker.postMessage({id,mask:c.mask,rgba:foreground.data,remaining:remaining.data,w:W,h:H,points:prompts,bounds:q.bounds});}catch(err){resetReview('无法启动检查：'+err.message);controls();}}
function previewIssue(i){if(!review||busy||stroke||review.c!==candidates[selected]||review.base!==review.c.mask)return;const issue=review.result.issues[i];if(!issue)return;clearProposal();const q=R.issueMask(review.base,remaining.data,issue);if(!q.changed){$('reviewInfo').textContent='该建议已无可修改像素，请重新检查。';return;}focus=F.focusBox(issue.bounds,W,H,[],2.2);setupCrop();precise=true;editMode=issue.add?'add':'remove';cursor={x:issue.bounds.x+Math.floor(issue.bounds.w/2),y:issue.bounds.y+Math.floor(issue.bounds.h/2)};proposal={...q,c:review.c,base:review.base,review:true};$('reviewInfo').textContent='正在预览第 '+(i+1)+' 处：'+(issue.add?'绿色为建议补回':'红色为建议擦除')+'，共 '+q.changed+' 个像素。';$('smartInfo').textContent='自动检查建议，确认后才修改。';paintFocus();controls();$('focusCanvas').scrollIntoView({block:'center',behavior:'auto'});}
$('reviewRun').onclick=runReview;$('reviewApply').onclick=()=>{if(!proposal?.review)return;$('smartAccept').click();runReview();};$('reviewDismiss').onclick=()=>{clearProposal(true);if(review)renderReview(review.result);controls();};
function clearProposal(redraw=false){proposal=null;$('smartInfo').textContent='点错扣或漏扣区域，选择智能修正；绿色为补回，红色为擦除。';$('smartAccept').disabled=true;$('smartReject').disabled=true;$('reviewApply').disabled=true;$('reviewDismiss').disabled=true;if(redraw&&focus&&candidates.length)paintFocus();}
function suggestSmart(mode){if(!active||busy||stroke||!cursor||!candidates.length)return;const c=candidates[selected],r=Math.max(2,Math.round(Number($('smartRadius').value)*focus.w/Math.max(1,fc.getBoundingClientRect().width))),tol=Number($('smartTolerance').value);clearProposal();const q=mode==='snap'?S.snapBoundary(c.mask,foreground.data,remaining.data,W,H,cursor,r,tol):S.smartPatch(c.mask,foreground.data,remaining.data,W,H,cursor,r,tol,mode==='add');if(q.changed){const cap=Math.min(160,r);for(let y=Math.max(0,cursor.y-cap);y<=Math.min(H-1,cursor.y+cap);y++)for(let x=Math.max(0,cursor.x-cap);x<=Math.min(W-1,cursor.x+cap);x++){if(x>=focus.x&&x<focus.x+focus.w&&y>=focus.y&&y<focus.y+focus.h)continue;const i=y*W+x;if(q.mask[i]!==c.mask[i]){q.mask[i]=c.mask[i];q.changed--;q.clipped=true;}}}if(!q.changed){$('smartInfo').textContent=q.reason||'没有找到当前视野内可修正的像素';paintFocus();controls();return;}proposal={...q,c,base:c.mask};$('smartInfo').textContent='建议修改 '+q.changed.toLocaleString()+' 个原图像素'+(q.clipped?' · 已触及局部搜索上限，可扩大范围后重试':'')+'。检查颜色标记后再应用。';paintFocus();controls();}
$('smartAdd').onclick=()=>suggestSmart('add');$('smartErase').onclick=()=>suggestSmart('erase');$('smartSnap').onclick=()=>suggestSmart('snap');$('smartReject').onclick=()=>{clearProposal(true);controls();};$('smartAccept').onclick=()=>{if(!proposal||busy||stroke)return;const q=proposal;if(q.c!==candidates[selected]||q.base!==q.c.mask){clearProposal(true);controls();return;}clearProposal();editMask(()=>q.mask);$('smartInfo').textContent='已修正 '+q.changed.toLocaleString()+' 个像素，可撤销。';};$('smartRadius').oninput=()=>{clearProposal(true);controls();};$('smartTolerance').oninput=()=>{clearProposal(true);controls();};
function stampCursor(){if(!cursor||busy||stroke||!candidates.length)return;const a={...cursor},r=brushRadius();editMask(m=>F.paintLine(m.slice(),remaining.data,W,H,a,a,r,editMode==='add'));}
$('focusStamp').onclick=stampCursor;
for(const [id,dx,dy] of [['focusLeft',-1,0],['focusRight',1,0],['focusUp',0,-1],['focusDown',0,1]])$(id).onclick=()=>{if(cursor&&!stroke)moveCursor(cursor.x+dx,cursor.y+dy);};
$('focusBrush').oninput=updateCursor;
$('focusPrecision').onclick=()=>{precise=!precise;controls();$('focusHelp').textContent=precise?'拖动十字准星只定位，不会修改图层；点击应用笔刷才修改。':'直接涂抹模式：手指滑过即修改。';};
$('focusEdgeMinus').onclick=()=>$('edgeMinus').click();
$('focusEdgePlus').onclick=()=>$('edgePlus').click();
$('focusCloser').onclick=()=>refocus(Math.max(.15,focusFactor/1.6));
window.addEventListener('resize',updateCursor);
fc.addEventListener('pointerdown',ev=>{
 if(!active||busy||!focus||!candidates.length||stroke||ev.button>0)return;ev.preventDefault();
 if(editMode==='point')editMode='remove';const a=fp(ev);moveCursor(a.x,a.y);if(precise){stroke={id:ev.pointerId,locate:true};try{fc.setPointerCapture(ev.pointerId);}catch{}controls();return;}const c=candidates[selected],old=c.mask;c.mask=old.slice();history.push(old);if(history.length>8)history.shift();
 stroke={id:ev.pointerId,last:a,c,r:brushRadius(),add:editMode==='add'};F.paintLine(c.mask,remaining.data,W,H,a,a,stroke.r,stroke.add);try{fc.setPointerCapture(ev.pointerId);}catch{}controls();queuePaint(a,a,stroke.r);
});
fc.addEventListener('pointermove',ev=>{if(!stroke||stroke.id!==ev.pointerId)return;ev.preventDefault();const b=fp(ev);moveCursor(b.x,b.y);if(stroke.locate)return;const a=stroke.last;F.paintLine(stroke.c.mask,remaining.data,W,H,a,b,stroke.r,stroke.add);stroke.last=b;queuePaint(a,b,stroke.r);});
function finishStroke(ev){if(!stroke||stroke.id!==ev.pointerId)return;const locate=stroke.locate;stroke=null;if(locate){controls();return;}if(candidates.length)showCandidate();}
for(const type of ['pointerup','pointercancel','lostpointercapture'])fc.addEventListener(type,finishStroke);
$('focusAdd').onclick=()=>{editMode='add';controls();$('focusHelp').textContent=precise?'移动准星到遗漏位置，再点击应用笔刷。':'在淡色原画参考上涂抹，补回原有像素。';updateCursor();if(!ghost){ghost=true;paintFocus();controls();}};
$('focusErase').onclick=()=>{editMode='remove';controls();$('focusHelp').textContent=precise?'移动准星到多余位置，再点击应用笔刷。':'在扣图结果上直接涂抹，擦除误扣。';updateCursor();};
$('focusGhost').onclick=()=>{ghost=!ghost;paintFocus();controls();};
$('focusUndo').onclick=()=>$('maskUndo').click();
$('focusFit').onclick=()=>refocus(1);
$('focusWider').onclick=()=>refocus(Math.min(8,focusFactor*1.6));
$('focusNext').onclick=()=>$('aiNext').click();
$('focusName').oninput=()=>{$('name').value=$('focusName').value;};
$('focusSave').onclick=()=>{$('name').value=$('focusName').value;$('aiApply').click();};
function cancel(){if(batchRunning){stopBatch();return;}batchSelected=null;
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
  worker.onmessage=({data:m})=>{if(batchRunning){handleBatch(m);return;}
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
  worker.onerror=err=>{if(batchRunning){finishBatch('自动扫描中断：'+(err.message||'浏览器线程退出'),true);return;}if(worker)worker.terminate();worker=null;busy=false;if(phase===2&&firstPass.length){candidates=firstPass;selected=0;phase=0;firstPass=[];showCandidate();note('二次推理线程退出，已恢复首轮候选。');return;}clearPrediction();note('AI 工作线程启动失败：'+(err.message||'浏览器或网络限制')+'。基础功能仍可使用。');controls();};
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
  if(proposal){$('smartInfo').textContent='请先应用或取消智能修正建议，再保存图层。';return;}
  if(layers.length>=64){note('当前最多64层，请先整理图层。');return;}
  const n=partition(candidates[selected].mask,$('name').value.trim()||'AI 部件');
  if(!n){note('候选没有可提取的剩余像素。');return;}
  $('name').value='';points=[];if(batchSelected&&batch){if(batch.parts){const result=batch.results.find(x=>x.name===batchSelected.name);if(result)result.status='已保存';}batch.list=batch.list.filter(x=>x!==batchSelected);batchKeep=true;}batchSelected=null;try{render();}finally{batchKeep=false;}if(batch){renderBatch();if(batch.parts)renderPlanReport();}note('已提取 '+n.toLocaleString()+' 个原画像素，未生成或改写原画颜色。');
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
 if(!active||busy||stroke||!candidates.length)return;clearProposal();
 const c=candidates[selected];history.push(c.mask);if(history.length>8)history.shift();
 c.mask=fn(c.mask);showCandidate();
}
$('maskUndo').onclick=()=>{if(history.length&&candidates.length&&!stroke&&!busy){clearProposal();candidates[selected].mask=history.pop();showCandidate();}};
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

function batchNote(s){$('batchStatus').textContent=s;}
function renderBatch(){
 const list=$('batchList');list.replaceChildren();if(!batch)return;
 for(const [i,item] of batch.list.entries()){
  const b=document.createElement('button');b.type='button';b.className='batch-item';
  const thumb=document.createElement('canvas'),box=item.bounds,scale=Math.min(1,92/Math.max(box.w,box.h));
  thumb.width=Math.max(1,Math.round(box.w*scale));thumb.height=Math.max(1,Math.round(box.h*scale));
  const ctx=thumb.getContext('2d'),d=ctx.createImageData(thumb.width,thumb.height);
  for(let y=0;y<thumb.height;y++)for(let x=0;x<thumb.width;x++){const sx=box.x+Math.min(box.w-1,Math.floor((x+.5)*box.w/thumb.width)),sy=box.y+Math.min(box.h-1,Math.floor((y+.5)*box.h/thumb.height)),j=sy*batch.w+sx;if(item.mask[j])d.data.set(batch.rgba.subarray(j*4,j*4+4),(y*thumb.width+x)*4);}
  ctx.putImageData(d,0,0);const label=document.createElement('span');label.textContent=item.name||('候选 '+(i+1));b.append(thumb,label);b.disabled=busy;b.onclick=()=>openBatch(item,i);list.append(b);
 }
}
function finishBatch(message,kill=false){
 batchRunning=false;busy=false;active=false;job++;if(kill&&worker){worker.terminate();worker=null;}if(batch)batch.image=null;renderBatch();if(batch?.parts)renderPlanReport();draw();batchNote(message+' · '+(batch?.list.length||0)+' 个候选，可点击精修。');controls();
}
function stopBatch(){if(batchRunning)finishBatch('已停止，保留已完成结果',true);}
function sendBatch(){
 if(!batchRunning||!batch)return;const total=batch.parts?.length||batch.seeds.length;if(batch.index>=total){finishBatch('本轮扫描完成');return;}
 const part=batch.parts?.[batch.index],seed=batch.seeds[batch.index],id=++job;batch.id=id;batchNote((part?'指令拆分 '+part.name:'本地扫描')+' '+(batch.index+1)+' / '+total+' · 已发现 '+batch.list.length+' 个候选');
 try{getWorker().postMessage({type:'predict',id,image:batch.image,width:batch.w,height:batch.h,points:part?P.planPixels(part,batch.w,batch.h).points:[seed]});}catch(err){finishBatch('推理启动失败：'+err.message,true);}
}
function handleBatch(m){
 if(!batchRunning||!batch)return;
 if(m.type==='progress'){batchNote('首次下载本地模型：'+(m.label||'')+(Number.isFinite(m.percent)?' '+m.percent+'%':''));return;}
 if(m.id!==batch.id)return;
 if(m.type==='stage'){batchNote('扫描 '+(batch.index+1)+' / '+(batch.parts?.length||batch.seeds.length)+' · '+m.label);return;}
 if(m.type==='error'){finishBatch('推理失败：'+m.label,true);return;}
 if(m.type!=='result')return;
 try{const seed=batch.seeds[batch.index];if(batch.parts){const part=batch.parts[batch.index],ranked=(m.candidates||[]).map(v=>P.rankPlan(v.mask,batch.rgba,batch.w,batch.h,part,v.score)).filter(Boolean).sort((a,b)=>b.rank-a.rank);const best=ranked.find(v=>!batch.list.some(old=>P.planDuplicate(old,v)));if(best){batch.list.push(best);batch.results.push({name:part.name,status:'待确认'});}else batch.results.push({name:part.name,status:ranked.length?'与其他部件重复，待重新定位':'无合格遮罩，待调整标记'});renderPlanReport();}else for(const item of m.candidates||[]){const packed=B.packCandidate(item.mask,batch.rgba,batch.w,batch.h,seed,item.score);B.addCandidate(batch.list,packed,16);}batch.index++;renderBatch();const current=batch;setTimeout(()=>{if(batchRunning&&batch===current)sendBatch();},30);}catch(err){finishBatch('候选处理失败：'+err.message,true);}
}
function startBatch(){
 if(!original||busy||stroke)return;
 if(candidates.length&&!confirm('开始自动拆分会放弃当前未保存的精修候选，已保存图层不受影响。继续？'))return;
 if(batchRunning)return;
 clearPrediction();batchSelected=null;prompts=[];points=[];active=true;busy=true;batchRunning=true;$('planReport').textContent='';
 try{
  const ratio=Math.min(1,640/Math.max(W,H)),sw=Math.max(1,Math.round(W*ratio)),sh=Math.max(1,Math.round(H*ratio));
  const cv=document.createElement('canvas');cv.width=sw;cv.height=sh;const ctx=cv.getContext('2d',{willReadFrequently:true});ctx.drawImage(surface(remaining),0,0,sw,sh);const rgba=ctx.getImageData(0,0,sw,sh).data;
  const dense=$('batchDensity').value==='detail',seeds=B.autoSeeds(rgba,sw,sh,dense?5:4,dense?5:4);
  ctx.clearRect(0,0,sw,sh);ctx.fillStyle='white';ctx.fillRect(0,0,sw,sh);ctx.drawImage(surface(foreground),0,0,sw,sh);
  batch={w:sw,h:sh,rgba,seeds,index:0,list:[],image:cv.toDataURL('image/png'),id:0};renderBatch();draw();
  if(!seeds.length){finishBatch('未找到有效前景');return;}sendBatch();
 }catch(err){finishBatch('自动布点失败：'+err.message,true);}
}
function openBatch(item,i){
 if(!batch||busy||stroke||!batch.list.includes(item))return;
 if(candidates.length&&!confirm('切换候选将放弃当前未保存的精修，继续？'))return;
 clearPrediction();active=true;batchSelected=item;const mask=B.upscaleMask(item.mask,batch.w,batch.h,W,H,remaining.data);
 if(!mask.some(Boolean)){batch.list=batch.list.filter(x=>x!==item);batchSelected=null;active=false;renderBatch();batchNote('该候选已被其他图层覆盖。');controls();return;}
 prompts=item.part?P.planPixels(item.part,W,H).points:[];candidates=[{mask,score:item.score,source:item.name||('自动扫描候选 '+(i+1)),box:{x:0,y:0,w:W,h:H}}];backup=candidates.map(c=>({...c,mask:c.mask}));selected=0;$('name').value=item.name||('候选 '+(i+1));showCandidate();batchNote('正在精修候选 '+(i+1)+'；保存后可继续选择其他候选。');
}

function renderPlanReport(){if(!batch?.parts)return;$('planReport').textContent=batch.parts.map(p=>p.name+'：'+(batch.results.find(r=>r.name===p.name)?.status||'尚未处理')).join('\n');}
function planPrompt(){
return '请分析我附上的同一张完整角色原画，生成用于 Mooli Cut 的可见像素拆层 JSON，不生成图片。画布左上为(0,0)，右下为(1000,1000)，坐标按整张图归一化，不按人物外框。最多16个实际存在且独立可见的部件，优先小配饰、眼睛、耳朵、前发、侧发、衣服、尾巴，角色左右请统一按画面左右命名。每个部件提供紧贴完整可见轮廓的 box=[左,上,右,下]，1～6个落在部件内部且远离边缘的 positive 点，0～8个落在附近不需要的部件内部的 negative 点。点格式 [x,y]。不要给同一部件重复命名，不猜测不可见部位，不把整张脸和眼睛当同一候选，不要人为补绘。只返回合法 JSON，格式示例（坐标仅示意，必须根据真实图片重新判断）：{"schema":"mooli-plan-v1","parts":[{"name":"画面左眼","box":[200,300,350,480],"positive":[[270,390]],"negative":[[180,390],[380,390]]}]}。当前软件画布 '+W+'×'+H+'，请保证使用与软件中同一张完整图、同样裁剪比例。';}
$('planCopy').onclick=async()=>{const s=planPrompt();try{await navigator.clipboard.writeText(s);$('planNotice').textContent='已复制指令。把同一张原画和指令一起发到 ChatGPT，再复制返回 JSON。';}catch{$('planText').value=s;$('planNotice').textContent='系统未允许自动复制，已将提示词放入文本框，请手动全选复制。返回 JSON 后覆盖文本框。';}};
$('planFile').onchange=async ev=>{const f=ev.target.files[0];if(!f)return;try{if(f.size>80000)throw Error('文件超过80KB');$('planText').value=await f.text();$('planNotice').textContent='已读取指令文件，点击执行。';}catch(e){$('planNotice').textContent=e.message;}finally{ev.target.value='';}};
$('planStart').onclick=()=>{
 if(!original||busy||stroke)return;
 let parts;try{parts=P.parsePlan($('planText').value,W,H);}catch(err){$('planNotice').textContent='指令无效：'+err.message;return;}
 if(candidates.length&&!confirm('开始新拆层会放弃当前未保存的候选，已保存图层不受影响。继续？'))return;
 clearPrediction();prompts=[];points=[];active=true;busy=true;batchRunning=true;
 try{
 const ratio=Math.min(1,1024/Math.max(W,H)),sw=Math.max(1,Math.round(W*ratio)),sh=Math.max(1,Math.round(H*ratio)),cv=document.createElement('canvas');cv.width=sw;cv.height=sh;const ctx=cv.getContext('2d',{willReadFrequently:true});ctx.drawImage(surface(remaining),0,0,sw,sh);const rgba=ctx.getImageData(0,0,sw,sh).data;
 ctx.clearRect(0,0,sw,sh);ctx.fillStyle='white';ctx.fillRect(0,0,sw,sh);ctx.drawImage(surface(foreground),0,0,sw,sh);
 batch={w:sw,h:sh,rgba,seeds:[],parts,results:[],index:0,list:[],image:cv.toDataURL('image/png'),id:0};renderBatch();renderPlanReport();draw();$('planNotice').textContent='已验证 '+parts.length+' 个命名部件；正在本地执行，不上传图像。结果在下方候选区。';sendBatch();
 }catch(err){finishBatch('指令执行失败：'+err.message,true);}
};
$('batchStart').onclick=startBatch;$('batchStop').onclick=stopBatch;
controls();
})();