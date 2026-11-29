// Mooli Studio: local point-prompted segmentation; no image upload.
let engine=null, cache=null;
async function getEngine(){
  if(!engine) engine=(async()=>{
    const lib=await import('https://cdn.jsdelivr.net/npm/@xenova/transformers@2.14.0');
    lib.env.allowLocalModels=false;
    if(lib.env.backends?.onnx?.wasm)lib.env.backends.onnx.wasm.numThreads=1;
    const id='Xenova/slimsam-77-uniform';
    const [model,processor]=await Promise.all([
      lib.SamModel.from_pretrained(id,{quantized:true,progress_callback:p=>{
        self.postMessage({type:'progress',label:p.file||p.status,percent:Number.isFinite(p.progress)?Math.round(p.progress):null});
      }}),
      lib.AutoProcessor.from_pretrained(id)
    ]);
    return {lib,model,processor};
  })().catch(e=>{engine=null;throw e});
  return engine;
}
self.onmessage=async({data:m})=>{
  try{
    if(m.type!=='predict')return;
    const {lib,model,processor}=await getEngine();
    if(!cache||cache.image!==m.image){
      self.postMessage({type:'stage',id:m.id,label:'正在分析原画结构…'});
      const image=await lib.RawImage.read(m.image);
      const inputs=await processor(image);
      const embeddings=await model.get_image_embeddings(inputs);
      cache={image:m.image,inputs,embeddings};
    }
    const {inputs,embeddings}=cache;
    const [h,w]=inputs.reshaped_input_sizes[0];
    const coords=m.points.flatMap(p=>[p.x*w/m.width,p.y*h/m.height]);
    const input_points=new lib.Tensor('float32',coords,[1,1,m.points.length,2]);
    const input_labels=new lib.Tensor('int64',m.points.map(p=>BigInt(p.label)),[1,1,m.points.length]);
    self.postMessage({type:'stage',id:m.id,label:'正在生成候选遮罩…'});
    const outputs=await model({...embeddings,input_points,input_labels});
    const masks=await processor.post_process_masks(outputs.pred_masks,inputs.original_sizes,inputs.reshaped_input_sizes);
    const t=masks[0],dims=t.dims;
    const pixels=m.width*m.height;
    if(dims.at(-1)!==m.width||dims.at(-2)!==m.height||t.data.length%pixels!==0)throw Error('模型返回的遮罩尺寸不一致');
    const count=t.data.length/pixels;
    if(count<1||count>8)throw Error('模型返回的遮罩数量异常');
    const result=[];
    for(let i=0;i<count;i++){
      const mask=Uint8Array.from(t.data.subarray(i*pixels,(i+1)*pixels),v=>v?1:0);
      result.push({mask,score:Number(outputs.iou_scores.data[i])});
    }
    self.postMessage({type:'result',id:m.id,candidates:result},result.map(x=>x.mask.buffer));
  }catch(err){self.postMessage({type:'error',id:m.id,label:String(err?.message||err)});}
};
