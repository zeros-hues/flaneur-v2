import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {build} from 'esbuild';
import {loadCaptureEnvironment} from '../capture/next-env.mjs';
import {safeFailure} from '../phase0/environment.mjs';

// Explicit provider opt-in; only questions are sent. Never opens a database.
if(process.argv[2]!=='--live'){
 console.log(JSON.stringify({status:'prepared',providerCalls:false,command:'node scripts/retrieval/validate-people-routing.mjs --live [report-path]'}));
}else try{
 loadCaptureEnvironment(process.cwd());
 const fixture=JSON.parse(await readFile('docs/phase4/fixtures/people-query-routing-v1.json','utf8'));assert.equal(fixture.version,1);
 const built=await build({stdin:{contents:`export {planQuery} from './lib/retrieval/planner';export {generateText} from './lib/enrich/groq';`,resolveDir:process.cwd()},bundle:true,write:false,platform:'node',format:'esm'});
 const api=await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].text).toString('base64'));
 const results=[];
 for(const item of fixture.cases){
  const plan=await api.planQuery(item.question,fixture.referenceInstant,{plan:api.generateText});
  const abstained=plan.state==='clarification'&&item.allowedStates?.includes('clarification');
  const checks={stateAccepted:(item.allowedStates??['planned']).includes(plan.state),mode:abstained||plan.request?.mode===item.mode,
   kinds:abstained||!item.kinds||JSON.stringify(plan.request?.objectKinds)===JSON.stringify(item.kinds),
   constraints:abstained||item.constraints===undefined||JSON.stringify(plan.request?.constraints)===JSON.stringify(item.constraints),
   requiredFields:abstained||!item.requiredFields||item.requiredFields.every(field=>plan.request?.constraints.some(c=>c.field===field))};
  const result={id:item.id,question:item.question,plan,checks,passed:Object.values(checks).every(Boolean)};results.push(result);
  console.log(JSON.stringify({id:item.id,state:plan.state,mode:plan.request?.mode,objectKinds:plan.request?.objectKinds,checks,passed:result.passed}));
 }
 const report={recordedAt:new Date().toISOString(),fixtureVersion:fixture.version,results,passed:results.filter(r=>r.passed).length,total:results.length,sourceTextSent:false,databaseAccess:false};
 if(process.argv[3])await writeFile(process.argv[3],JSON.stringify(report,null,2)+'\n');
 if(report.passed!==report.total)process.exitCode=1;
 console.log(JSON.stringify({status:report.passed===report.total?'passed':'failed',passed:report.passed,total:report.total}));
}catch(error){safeFailure(error);process.exitCode=1;}
