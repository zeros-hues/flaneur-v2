import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';

// Coverage audit only: no database, environment, provider or application writes.
const fixture=JSON.parse(await readFile('docs/phase4/fixtures/resurface-qualification-v1.json','utf8'));
const overlay=JSON.parse(await readFile('docs/phase4/fixtures/resurface-judgments-v2.json','utf8'));
assert.equal(fixture.version,overlay.fixtureVersion);
for(const {contextId,...judgment} of overlay.additions){
 const context=fixture.contexts.find(c=>c.id===contextId);assert.ok(context);
 assert.ok(!context.judgments.some(j=>j.id===judgment.id));context.judgments.push(judgment);
}
const positive=label=>['USEFUL','SOMEWHAT USEFUL'].includes(label);
const profile=c=>c.kind==='artifact'&&c.sourceUrl!==null&&new URL(c.sourceUrl).hostname==='www.linkedin.com'&&new URL(c.sourceUrl).pathname.startsWith('/in/');
const candidates=new Map();
for(const context of fixture.contexts)for(const candidate of context.candidates){
 const previous=candidates.get(candidate.id);
 if(previous){assert.equal(previous.kind,candidate.kind);assert.equal(previous.sourceTokenLength,candidate.sourceTokenLength);}
 else candidates.set(candidate.id,candidate);
}
const people=[...candidates.values()].filter(c=>c.kind==='person');
const profiles=[...candidates.values()].filter(profile);
const otherArtifacts=[...candidates.values()].filter(c=>c.kind==='artifact'&&!profile(c));
const longOtherArtifacts=otherArtifacts.filter(c=>c.sourceTokenLength>500);
const positiveLabels=fixture.contexts.flatMap(context=>context.judgments.filter(j=>positive(j.label)).map(j=>({context:context.id,candidate:candidates.get(j.id)})));
const audit={fixtureVersion:fixture.version,judgmentRevision:overlay.judgmentRevision,contexts:fixture.contexts.length,distinctCandidates:candidates.size,
 personObjects:people.length,profileArtifacts:profiles.length,
 positivePersonLabels:positiveLabels.filter(j=>j.candidate?.kind==='person').length,
 positiveProfileArtifactLabels:positiveLabels.filter(j=>j.candidate&&profile(j.candidate)).length,
 positiveLongNonProfileArtifactLabels:positiveLabels.filter(j=>longOtherArtifacts.some(c=>c.id===j.candidate?.id)).length,
 maxNonProfileArtifactSourceTokens:Math.max(0,...otherArtifacts.map(c=>c.sourceTokenLength)),
 longNonProfileArtifacts:longOtherArtifacts.map(c=>({id:c.id,tokens:c.sourceTokenLength})),
 longProfileArtifacts:profiles.filter(c=>c.sourceTokenLength>500).map(c=>({id:c.id,tokens:c.sourceTokenLength})),
 longEncounters:[...candidates.values()].filter(c=>c.kind==='encounter'&&c.sourceTokenLength>500).length,
 limits:['Zero sourceTokenLength can mean no captured-source representation; it does not prove a short original page.','Repeated encounters are not independent long-document controls.','Useful design-context labels cannot substitute for positive people-query labels.'],
 independentPositiveControlsReady:positiveLabels.some(j=>j.candidate?.kind==='person'||(j.candidate&&profile(j.candidate)))&&positiveLabels.some(j=>longOtherArtifacts.some(c=>c.id===j.candidate?.id))};
if(process.argv[2])await writeFile(process.argv[2],JSON.stringify(audit,null,2)+'\n');
console.log(JSON.stringify(audit,null,2));
