// Native implementation loaded only by the prepared worker or synthetic tests.
import sharp from 'sharp';
import { createHash } from 'node:crypto';
export const candidateLimits=Object.freeze({encodedBytes:2_000_000,pixels:16_000_000});
const fail=code=>{throw new Error(code);};
const crcTable=Array.from({length:256},(_,i)=>{let c=i;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0);return c>>>0;});
function crc(bytes){let c=0xffffffff;for(const b of bytes)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
function pngFraming(bytes){
  let offset=8,ended=false,header=false,data=false;
  while(offset+12<=bytes.length){
    const length=bytes.readUInt32BE(offset),end=offset+12+length;
    if(end>bytes.length)fail('MEDIA_CONTAINER_INVALID');
    const type=bytes.toString('ascii',offset+4,offset+8);
    if(['acTL','fcTL','fdAT'].includes(type))fail('MEDIA_ANIMATION_UNSUPPORTED');
    if(crc(bytes.subarray(offset+4,end-4))!==bytes.readUInt32BE(end-4))fail('MEDIA_CONTAINER_INVALID');
    if(!header&&type!=='IHDR')fail('MEDIA_CONTAINER_INVALID');
    if(type==='IHDR'){
      if(header||length!==13)fail('MEDIA_CONTAINER_INVALID');header=true;
      if(bytes[offset+16]===16)fail('MEDIA_METADATA_UNSUPPORTED');
    }
    if(type==='IDAT')data=true;
    offset=end;
    if(type==='IEND'){ended=length===0&&offset===bytes.length;break;}
  }
  if(!ended||!header||!data)fail('MEDIA_CONTAINER_INVALID');
}
function jpegFraming(bytes){
  let offset=2,ended=false;
  while(offset<bytes.length){
    if(bytes[offset++]!==255)fail('MEDIA_CONTAINER_INVALID');
    while(bytes[offset]===255)offset++;
    const marker=bytes[offset++];
    if(marker===0xd9){ended=offset===bytes.length;break;}
    if(marker===0xd8||marker===0||marker===undefined||(marker>=0xd0&&marker<=0xd7))fail('MEDIA_CONTAINER_INVALID');
    if(marker===1)continue;
    if(offset+2>bytes.length)fail('MEDIA_CONTAINER_INVALID');
    const length=bytes.readUInt16BE(offset),end=offset+length;
    if(length<2||end>bytes.length)fail('MEDIA_CONTAINER_INVALID');
    if(marker===0xe2&&bytes.subarray(offset+2,offset+6).equals(Buffer.from('MPF\0')))fail('MEDIA_ANIMATION_UNSUPPORTED');
    offset=end;
    if(marker===0xda){
      while(offset<bytes.length){
        if(bytes[offset]!==255){offset++;continue;}
        let next=offset+1;while(bytes[next]===255)next++;
        if(bytes[next]===0||(bytes[next]>=0xd0&&bytes[next]<=0xd7)){offset=next+1;continue;}
        break;
      }
    }
  }
  if(!ended)fail('MEDIA_CONTAINER_INVALID');
}
export async function inspectCandidate(input,declaredMime){
  if(!Buffer.isBuffer(input)||!input.length||input.length>candidateLimits.encodedBytes)fail('MEDIA_BYTE_LIMIT');
  const bytes=Buffer.from(input);
  const png=bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  const jpeg=bytes.length>=3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
  const mime=png?'image/png':jpeg?'image/jpeg':null;
  if(!mime||mime!==declaredMime)fail('MEDIA_TYPE_INVALID');
  if(png)pngFraming(bytes);else jpegFraming(bytes);
  const options={limitInputPixels:candidateLimits.pixels,failOn:'warning',unlimited:false};
  const metadata=await sharp(bytes,options).metadata();
  if(!['jpeg','png'].includes(metadata.format)||!metadata.width||!metadata.height||metadata.width*metadata.height>candidateLimits.pixels||
    metadata.channels>4||metadata.depth!=='uchar'||(metadata.pages??1)!==1)fail('MEDIA_METADATA_UNSUPPORTED');
  const decoded=await sharp(bytes,options).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const {width,height,channels}=decoded.info;
  if(width!==metadata.width||height!==metadata.height||channels!==4||decoded.data.length!==width*height*4)fail('MEDIA_DECODE_MISMATCH');
  return {digestVersion:'sha256-received-bytes-v1',byteHash:createHash('sha256').update(bytes).digest('hex'),
    byteLength:bytes.length,mime,width,height,orientation:metadata.orientation??null,decoder:`sharp-${sharp.versions.sharp}/vips-${sharp.versions.vips}`};
}
