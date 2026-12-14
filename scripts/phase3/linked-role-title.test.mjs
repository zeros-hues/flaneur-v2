import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';
const built=await build({stdin:{contents:"export {extractProfileFields} from './lib/retrieval/fields';export {normalizeCapture} from './lib/retrieval/normalize';",resolveDir:process.cwd()},bundle:true,write:false,platform:'node',format:'esm'});
const api=await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].text).toString('base64'));
const id='11111111-1111-4111-8111-111111111111';
const header=(title='Design Engineer',company='Example Studio',period='Mar 2021 - Mar 2022 · 1 yr')=>`<div><p>${title}</p><p>${company}</p><p>${period}</p></div>`;
const link=body=>`<a href="https://www.linkedin.com/company/example/">${body}</a>`;
const row=body=>`<div componentkey="entity-collection-item-example">${body}</div>`;
function extract(content,extra=''){
 const html=`<section aria-label="Primary content"><p>Saved profile</p>${extra}<section componentkey="profile_ExperienceTopLevelSection">${content}</section></section>`;
 const source=api.normalizeCapture(id,'profile_page',html);
 return {source,...api.extractProfileFields(html,source,id,'diagnostic-fingerprint')};
}
const roles=result=>result.fields.filter(f=>f.field==='role');
test('whole company-linked single-role header yields only its exact title',()=>{
 const result=extract(row(link(header())));assert.deepEqual(roles(result).map(f=>f.value),['Design Engineer']);
 const field=roles(result)[0];assert.equal(Array.from(result.source.text).slice(field.start,field.end).join(''),field.quote);
 assert.equal(result.fields.some(f=>f.field==='organization'),false);
});
test('ordinary unlinked title remains supported',()=>{
 assert.deepEqual(roles(extract(row('<p>Design Engineer</p>'+link('<p>Example Studio</p>')))).map(f=>f.value),['Design Engineer']);
});
test('company-label-only and arbitrary multi-paragraph links are not role headers',()=>{
 for(const body of ['<p>Example Studio</p>','<p>Example Studio</p><p>Mar 2021 - Present</p>',header('Example Studio','Some text','An unrelated project')])
  assert.equal(roles(extract(row(link(body)))).length,0);
});
test('grouped roles and nested row attribution remain unsupported',()=>{
 assert.equal(roles(extract(row(link(header())+'<ul><li><p>Other role</p></li></ul>'))).length,0);
 assert.equal(roles(extract(row(link('<p>Example Studio</p>'+row(header()))))).length,0);
});
test('repeated titles remain ambiguous rather than selecting an occurrence',()=>{
 const result=extract(row(link(header())),'<p>Design Engineer</p>');assert.equal(roles(result).length,0);
 assert.ok(result.omitted.some(o=>o.code==='AMBIGUOUS_OR_MISSING_FIELD_QUOTE'));
});
test('hidden headers and media/recommendation contexts do not become roles',()=>{
 for(const body of [`<div hidden>${link(header())}</div>`,`<figure>${link(header())}</figure>`,`<aside>${link(header())}</aside>`])
  assert.equal(roles(extract(row(body))).length,0);
});
test('company and title must be distinct',()=>{
 assert.equal(roles(extract(row(link(header('Example Studio','Example Studio'))))).length,0);
});
test('title outside a row-scoped company header cannot borrow its period',()=>{
 assert.equal(roles(extract(link(row(header())))).length,0);
});
test('recommended or media titles outside Experience cannot become roles',()=>{
 assert.equal(roles(extract('',`<aside>${row(link(header()))}</aside>`)).length,0);
});
