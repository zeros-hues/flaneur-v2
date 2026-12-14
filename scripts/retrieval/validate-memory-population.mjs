import {readFile,writeFile} from 'node:fs/promises';
import {build} from 'esbuild';
import {loadCaptureEnvironment} from '../capture/next-env.mjs';
import {safeFailure} from '../phase0/environment.mjs';

// Live opt-in sends only diagnostic questions. No database or source text access.
if(process.argv[2]!=='--live'){
 console.log(JSON.stringify({status:'prepared',providerCalls:false,command:'node scripts/retrieval/validate-memory-population.mjs --live [report-path]'}));
}else try{
 loadCaptureEnvironment(process.cwd());
 const controls=JSON.parse(await readFile('docs/phase4/fixtures/memory-population-routing-v1.json','utf8'));
 const base=JSON.parse(await readFile(`docs/phase4/fixtures/${controls.baseFixture}`,'utf8'));
 const cases=[...base.cases.map(c=>({...c,unrestricted:controls.unrestrictedBaseCases.includes(c.id)})),...controls.cases];
 const bundle=await build({stdin:{contents:"export {planQuery} from './lib/retrieval/planner';export {generateText} from './lib/enrich/groq';",resolveDir:process.cwd()},bundle:true,write:false,platform:'node',format:'esm'});
 const api=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
 const results=[];
 for(const item of cases){
  const plan=await api.planQuery(item.question,base.referenceInstant,{plan:api.generateText});
  const abstained=plan.state==='clarification'&&item.allowedStates?.includes('clarification');
  const kinds=plan.request?.objectKinds;
  const checks={state:(item.allowedStates??['planned']).includes(plan.state),mode:abstained||plan.request?.mode===item.mode,
   population:abstained||(item.unrestricted?(!kinds||(kinds.length===3&&['person','artifact','encounter'].every(k=>kinds.includes(k)))):!item.kinds||JSON.stringify(kinds)===JSON.stringify(item.kinds)),
   constraints:abstained||item.constraints===undefined||JSON.stringify(plan.request?.constraints)===JSON.stringify(item.constraints),
   requiredFields:abstained||!item.requiredFields||item.requiredFields.every(field=>plan.request?.constraints.some(c=>c.field===field))};
  const passed=Object.values(checks).every(Boolean);results.push({id:item.id,question:item.question,plan,checks,passed});
  console.log(JSON.stringify({id:item.id,state:plan.state,kinds,checks,passed}));
 }
 const result={fixtureVersion:controls.version,referenceInstant:base.referenceInstant,results,passed:results.filter(r=>r.passed).length,total:results.length,sourceTextSent:false,databaseAccess:false};
 if(process.argv[3])await writeFile(process.argv[3],JSON.stringify(result,null,2)+'\n');
 console.log(JSON.stringify({status:result.passed===result.total?'passed':'failed',passed:result.passed,total:result.total}));
 if(result.passed!==result.total)process.exitCode=1;
}catch(error){safeFailure(error);process.exitCode=1;}
