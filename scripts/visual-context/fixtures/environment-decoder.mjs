import {createHash} from 'node:crypto';
// Synthetic protocol fixture, not an image decoder. Never print inherited values.
if(process.env.FLANEUR_DECODER_TEST_SECRET||process.env.DIRECT_URL||process.env.CAPTURE_SECRET||process.env.NODE_OPTIONS)process.exit(2);
const chunks=[];for await(const chunk of process.stdin)chunks.push(chunk);const bytes=Buffer.concat(chunks);
process.stdout.write(JSON.stringify({type:'success',decoded:{byteHash:createHash('sha256').update(bytes).digest('hex'),
  byteLength:bytes.length,mime:process.argv[2],width:1,height:1,validation:'synthetic-environment-fixture'},
  metrics:{peakRssBytes:0,elapsedMs:0}}));
