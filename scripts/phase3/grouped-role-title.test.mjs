import assert from 'node:assert/strict';
import test from 'node:test';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';
const bundle=await build({stdin:{contents:`export {normalizeCapture} from './lib/retrieval/normalize';export {extractProfileFields} from './lib/retrieval/fields';export * from './lib/processing/parse-input';export {extractionProcessor} from './lib/processing/extraction';`,resolveDir:process.cwd()},bundle:true,write:false,platform:'node',format:'esm'});
const api=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const id='11111111-1111-4111-8111-111111111111',person='22222222-2222-4222-8222-222222222222';
const version=api.GROUPED_PROFILE_NORMALIZER_VERSION;
const link=(body,company='example')=>`<a href="https://www.linkedin.com/company/${company}/">${body}</a>`;
const child=(title='Designer',period='Jan 2020 - Present',extra='',company='example')=>`<li>${link(`<div><p>${title}</p><p>${period}</p></div>`,company)}${extra}</li>`;
const group=(children=child()+child('Design Lead','Jan 2018 - Jan 2020'),company='example')=>`<div componentkey="entity-collection-item-${company}">${link('<p>Example Studio</p><p>Full-time · 5 yrs</p>',company)}<ul>${children}</ul></div>`;
const html=(content,extra='')=>`<section aria-label="Primary content"><h1>Profile 😀</h1>${extra}<section componentkey="profile_ExperienceTopLevelSection">${content}</section></section>`;
function run(markup,v=version){const source=api.normalizeCapture(id,'profile_page',markup,v);const result=api.extractProfileFields(markup,source,person,'fixture');for(const f of result.fields)assert.equal(Array.from(source.text).slice(f.start,f.end).join(''),f.value);return {source,...result};}
const roles=r=>r.fields.filter(f=>f.field==='role');
test('explicit grouped child titles receive exact locators without employer/date facts',()=>{
 const result=run(html(group()));assert.deepEqual(roles(result).map(f=>f.value),['Designer','Design Lead']);
 assert.ok(result.fields.every(f=>f.field==='role'));
});
test('v1 and v2 keep grouped omission and normalized text stays identical',()=>{
 const markup=html(group());const current=run(markup);
 for(const old of [api.TEXT_NORMALIZER_VERSION,api.PROFILE_NORMALIZER_VERSION]){const result=run(markup,old);assert.equal(result.fields.length,0);assert.equal(current.source.text,result.source.text);}
});
test('optional employment-type paragraph before period remains structural only',()=>{
 const content=child('Engineer','Full-time') .replace('<p>Full-time</p>','<p>Full-time</p><p>May 2021 - Present</p>')+child('Lead');
 assert.deepEqual(roles(run(html(group(content)))).map(f=>f.value),['Engineer','Lead']);
});
test('repeated titles across groups retain distinct child offsets',()=>{
 const content=group(child('Designer','Jan 2020 - Present')+child('Lead','Jan 2018 - Jan 2020'))+
  group(child('Designer','Jan 2016 - Jan 2018','','second')+child('Lead','Jan 2014 - Jan 2016','','second'),'second');
 const result=roles(run(html(content)));assert.equal(result.length,4);assert.equal(new Set(result.map(f=>f.start)).size,4);
});
test('group title and topcard repetitions do not select an unrelated occurrence',()=>{
 const result=run(html(group(),'<p>Designer</p><p>Design Lead</p>'));
 assert.equal(roles(result).length,2);
 assert.ok(roles(result)[0].start>result.source.text.indexOf('Designer'));
});
test('duplicated entire children and repeated title inside one child fail closed',()=>{
 assert.equal(roles(run(html(group(child()+child())))).length,0);
 const result=roles(run(html(group(child('Designer','Jan 2020 - Present','<p>Designer</p>')+child('Lead')))));
 assert.deepEqual(result.map(f=>f.value),['Lead']);
});
test('company mismatch, missing group header and malformed lists are rejected',()=>{
 for(const content of [group(child()+child('Lead','Jan 2018 - Jan 2020','','other')),group().replace('<p>Example Studio</p>',''),group().replace('<ul>','<ul><div>noise</div>'),group().replace('<ul>','<ul></ul><ul>')])
  assert.equal(roles(run(html(content))).length,0);
});
test('nested lists and nested collection ownership do not become role children',()=>{
 for(const extra of ['<ul><li>Nested</li></ul>','<div componentkey="entity-collection-item-nested">'+link('<p>Wrong</p><p>Company</p><p>Jan 2021 - Present</p>')+'</div>'])
  assert.equal(roles(run(html(group(child('Designer','Jan 2020 - Present',extra)+child('Lead'))))).length,0);
});
test('hidden group/title/period and unrelated media structures fail closed',()=>{
 for(const content of [`<div hidden>${group()}</div>`,`<aside>${group()}</aside>`,group().replace('<p>Jan 2020 - Present</p>','<p hidden>Jan 2020 - Present</p>'),group().replace('<li>','<li hidden>')])
  assert.equal(roles(run(html(content))).length,0);
});
test('Unicode, inline title nodes and non-role media captions retain exact quotes',()=>{
 const content=group(child('Créative <span>😀</span> Engineer','May 2020 - Present','<figure><p>Caption role</p></figure>')+child('Lead'));
 assert.deepEqual(roles(run(html(content))).map(f=>f.value),['Créative 😀 Engineer','Lead']);
});
test('missing period and one-child lists are not sufficient grouping evidence',()=>{
 for(const content of [group(child()),group(child('Designer','An unrelated description')+child('Lead'))])
  assert.equal(roles(run(html(content))).length,0);
});
test('pinned v3 processor extracts children without changing old version selection',async()=>{
 const markup=html(group());const snapshot={id,contentGzip:gzipSync(markup),contentHash:createHash('sha256').update(markup).digest('hex'),sourceUrl:'https://www.linkedin.com/in/example/',adapterId:'linkedin',kind:'profile_page',normalizerVersion:version,subject:{personId:person,identityObservationId:id}};
 const inputFingerprint=api.parseFingerprint({...snapshot,textNormalizerVersion:version,identityObservationId:id});
 const result=await api.extractionProcessor(async()=>snapshot)({kind:'parse',snapshotId:id,inputFingerprint},async()=>true);
 assert.equal(result.result.fields.length,2);assert.equal(api.fieldExtractorVersion(version),'linkedin-field-evidence-v3');
 assert.equal(api.captureNormalizerVersion('profile_page',api.PROFILE_NORMALIZER_VERSION),api.PROFILE_NORMALIZER_VERSION);
 assert.equal(api.captureNormalizerVersion('profile_page',version),version);
 assert.notEqual(inputFingerprint,api.parseFingerprint({...snapshot,textNormalizerVersion:api.PROFILE_NORMALIZER_VERSION,identityObservationId:id}));
});
