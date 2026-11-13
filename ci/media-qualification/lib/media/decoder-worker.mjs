// Isolated candidate worker. stdin is bytes only; no URLs/env files/application imports.
const started=performance.now(),limit=Number(process.argv[3]);
let peak=process.memoryUsage().rss,finished=false;
const sample=()=>{peak=Math.max(peak,process.memoryUsage().rss);return peak;};
function end(body,code=0){
  if(finished)return;finished=true;
  process.stdout.write(JSON.stringify(body),()=>process.exit(code));
}
const monitor=setInterval(()=>{if(sample()>limit)end({type:'error',code:'MEDIA_MEMORY_LIMIT'},1);},10);
try{
  if(!Number.isInteger(limit)||limit<1024*1024||limit>384*1024*1024)throw new Error('MEDIA_DECODE_FAILED');
  if(sample()>limit)end({type:'error',code:'MEDIA_MEMORY_LIMIT'},1);
  else{
    const chunks=[];let size=0;
    for await(const chunk of process.stdin){size+=chunk.length;if(size>2_000_000)throw new Error('MEDIA_BYTE_LIMIT');chunks.push(chunk);}
    const {inspectCandidate}=await import('./decoder-bytes.mjs');
    const result=await inspectCandidate(Buffer.concat(chunks,size),process.argv[2]);
    sample();const usage=process.resourceUsage().maxRSS;
    if(Number.isFinite(usage))peak=Math.max(peak,usage*1024);
    if(peak>limit)end({type:'error',code:'MEDIA_MEMORY_LIMIT'},1);
    else end({type:'success',decoded:{byteHash:result.byteHash,byteLength:result.byteLength,mime:result.mime,
      width:result.width,height:result.height,validation:`static-image-v1/${result.decoder}`},
      metrics:{peakRssBytes:peak,elapsedMs:performance.now()-started}});
  }
}catch(error){
  const known=['MEDIA_BYTE_LIMIT','MEDIA_TYPE_INVALID','MEDIA_CONTAINER_INVALID','MEDIA_ANIMATION_UNSUPPORTED',
    'MEDIA_METADATA_UNSUPPORTED','MEDIA_DECODE_MISMATCH'];
  end({type:'error',code:known.includes(error.message)?error.message:'MEDIA_DECODE_FAILED'},1);
}finally{clearInterval(monitor);}
