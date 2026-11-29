(()=>{'use strict';
const ids=['aiMode','aiPositive','aiNegative','aiClear','aiRun','aiNext','aiApply','aiCancel','aiMask'];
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
  $('aiMask').disabled=!active||busy;
  $('aiPositive').setAttribute('aria-pressed',String(positive));
  $('aiNegative').setAttribute('aria-pressed',String(!positive));
}
function clearPrediction(){candidates=[];selected=0;}
function invalidate(){job++;if(busy&&worker){worker.terminate();worker=null;}busy=false;clearPrediction();prompts=[];active=false;controls();}
render=function(){invalidate();baseRender();controls();};
function draw(){
  if(!original)return;
  ec.putImageData(remaining,0,0);
  if(candidates.length){
    let m=candidates[selected].mask,overlay=new ImageData(W,H),d=overlay.data;
    for(let i=0;i<m.length;i++)if(m[i]&&remaining.data[i*4+3]){let j=i*4;d[j]=30;d[j+1]=185;d[j+2]=125;d[j+3]=110;}
    ec.drawImage(surface(overlay),0,0);
  }
  for(const p of prompts){
    ec.beginPath();ec.fillStyle=p.label?'#20a675':'#e34c68';ec.arc(p.x,p.y,Math.max(5,W/100),0,Math.PI*2);ec.fill();
    ec.strokeStyle='white';ec.lineWidth=Math.max(2,W/400);ec.stroke();
  }
  controls();
}
function showCandidate(){
  const c=candidates[selected];if(!c)return;
  let count=0,claimed=0;for(let i=0;i<c.mask.length;i++)if(c.mask[i]){if(remaining.data[i*4+3])count++;else if(foreground.data[i*4+3])claimed++;}
  const score=Number.isFinite(c.score)?' · 模型预测分数 '+c.score.toFixed(2):'';
  note('候选 '+(selected+1)+' / '+candidates.length+' · '+count.toLocaleString()+' 个待提取像素 · '+claimed.toLocaleString()+' 个已拆出像素（自动排除）'+score+'。绿色为选区，请检查是否带入相邻部件。');
  $('aiApply').disabled=count===0;
  draw();if(count===0)$('aiApply').disabled=true;
}
function cancel(){
  job++;busy=false;active=false;prompts=[];clearPrediction();
  if(worker){worker.terminate();worker=null;}
  baseRender();controls();note('已退出 AI 模式。未修改图层。');
}
$('aiMode').onclick=()=>{if(!original)return;active=true;positive=true;points=[];prompts=[];clearPrediction();note('在左侧原画上点选要保留的部件，必要时标记不需要的区域。');draw();};
$('aiPositive').onclick=()=>{positive=true;controls();note('点击要保留的区域（绿色点）。');};
$('aiNegative').onclick=()=>{positive=false;controls();note('点击不要的相邻区域（红色点）。');};
$('aiClear').onclick=()=>{prompts=[];clearPrediction();draw();note('已清空标记和候选遮罩。');};
$('aiCancel').onclick=cancel;
e.addEventListener('pointerdown',ev=>{
  if(!active)return;
  ev.preventDefault();ev.stopImmediatePropagation();
  if(busy)return;
  const r=e.getBoundingClientRect();
  const x=Math.max(0,Math.min(W-1,Math.floor((ev.clientX-r.left)*W/r.width)));
  const y=Math.max(0,Math.min(H-1,Math.floor((ev.clientY-r.top)*H/r.height)));
  if(prompts.length>=24){note('最多24个标记，请先清空。');return;}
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
    if(m.type==='error'){note('AI 运行失败：'+m.label+'。可尝试重新加载，或继续使用原有扣图工具。');controls();return;}
    if(m.type==='result'){
      candidates=m.candidates.filter(c=>c.mask.length===W*H).sort((a,b)=>(b.score||0)-(a.score||0));
      selected=0;if(candidates.length)showCandidate();else{note('未获得有效遮罩。');controls();}
    }
  };
  worker.onerror=err=>{if(worker)worker.terminate();worker=null;busy=false;clearPrediction();note('AI 工作线程启动失败：'+(err.message||'浏览器或网络限制')+'。基础功能仍可使用。');controls();};
  return worker;
}
$('aiRun').onclick=()=>{
  if(!active||busy||!prompts.some(p=>p.label===1))return;
  clearPrediction();busy=true;const id=++job;draw();note('正在加载 AI 引擎，首次需下载模型文件。');
  try{
    const c=document.createElement('canvas');c.width=W;c.height=H;
    const x=c.getContext('2d');x.fillStyle='white';x.fillRect(0,0,W,H);x.drawImage(surface(foreground),0,0);
    getWorker().postMessage({type:'predict',id,image:c.toDataURL('image/png'),width:W,height:H,points:prompts});
  }catch(err){busy=false;note('无法启动 AI：'+err.message);controls();}
};
$('aiNext').onclick=()=>{if(candidates.length){selected=(selected+1)%candidates.length;showCandidate();}};
$('aiApply').onclick=()=>{
  if(!active||busy||!candidates.length)return;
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
    candidates=[{mask:m,score:NaN}];selected=0;busy=false;showCandidate();
  }catch(err){if(id===job){busy=false;note('遮罩读取失败：'+err.message);controls();}}
  finally{URL.revokeObjectURL(u);}
};
controls();
})();