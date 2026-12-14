import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';

// Offline human-review drafts. Exact quote validation is not a semantic verdict.
const base='node_modules/.cache/flaneur/real-use-calibration-d1/';
const main=JSON.parse(await readFile(base+'context-evidence-private-v1.json','utf8'));
const materials=JSON.parse(await readFile(base+'context-materials-private-v1.json','utf8'));
const media=JSON.parse(await readFile(base+'ray-media-private-v1.json','utf8'));
const proof=JSON.parse(await readFile('docs/phase4/fixtures/ray-live-receipt-proof-v1.json','utf8'));
const rows=[...main.rows,...materials.rows];assert.equal(new Set(rows.map(r=>r.id)).size,11);
const defs=[
 {key:'ray-design-reference',id:proof.artifactId,layer:'source',snapshot:proof.snapshotId,
  quote:'One of my many weapons designs on the screen behind him.',contexts:['Q19'],
  draft:'Possible weapon-design reference for sketches; actual shapes and form language are not observed in captured text.'},
 {key:'portfolio-owner-context',id:'758a3f6a-be5a-467d-a7c2-09dce73cfc6e',layer:'user',
  quote:'Interesting hero interaction',contexts:['Q9','C2'],draft:'The owner noticed a hero interaction; gesture mechanics and full storytelling remain unspecified.'},
 {key:'rive-animation-property',id:'b1430a31-79b3-49cb-a302-b1ab7eb56b45',layer:'source',
  quote:'Rive animates 3D and vector graphics together smoothly, even on the low-end chips that ship in most cars.',contexts:['Q9'],
  draft:'Captured UI animation example; its claimed performance is source text, not a measured guarantee for apps/sites.'},
 {key:'materials-technique-property',id:'99a85389-db35-45c0-9fde-5276c1bc29fd',layer:'source',
  quote:'Procedural texturing gives the ultimate control over even the smallest of details.',contexts:['Q9'],
  draft:'Potential visual-detail technique reference; a browser implementation or app-specific transfer is not captured.'},
 {key:'profile-embedded-narrative',id:'c302ff15-e501-4ece-ae73-a8f0cefdbddb',layer:'source',
  quote:"I'm making a micro drama series on what Corbett went through and endured, focused on the most intense moment of his life.",contexts:['C2'],
  draft:'The captured profile contains a narrative-project passage in Activity; this is not independently verified authorship or Person expertise.'},
 {key:'kat-product-role',id:'5f82b2ab-8269-4f8e-a649-ce40e2f62041',layer:'extracted',snapshot:'51bdbc7d-e11e-4ad0-a623-9c29c836447f',
  quote:'Product Lead',contexts:['C1R'],draft:'Grounded product-role text; it does not establish current employer, deep-tech work or project novelty.'},
 {key:'pixel-owner-context',id:'a17d9fe3-3046-4f99-95c3-475d9793c2ee',layer:'user',
  quote:'highly detailed UI',contexts:['Q9','Q15'],draft:'Owner-authored UI interest supports the remembered purpose, without describing unobserved video behavior.'},
 {key:'figma-timing-property',id:'f249e4cc-28bd-4d1d-b326-35df5a34cbdf',layer:'source',
  quote:'how accurately it copied the timings.',contexts:['Q9','Q15'],draft:'The source discusses timing replication; relevance to a specific app interaction remains an inferred transfer.'},
 {key:'folio-generic-note',id:'83750351-5c8d-413e-9918-b7425ac3c6d2',layer:'user',
  quote:'good portfolio',contexts:['Q9'],draft:'Generic remembered value only; usable interaction evidence is absent from the active reader projection.'},
 {key:'layout-generic-note',id:'0fd6c35a-259e-453f-affe-f2e7b041eda5',layer:'user',
  quote:'good layout',contexts:['Q9'],draft:'Owner noticed layout, but its specific composition and interaction behavior are not described.'},
 {key:'rive-city-playable-property',id:'3de76dba-2cd8-4508-bed2-3a7a11dae380',layer:'source',
  quote:'The billboards are playable minigames.',contexts:['Q9'],draft:'Captured text describes an interactive element, without proving its runtime behavior or implementation details.'},
];
const drafts=defs.map(def=>{
 const row=rows.find(r=>r.id===def.id);assert.ok(row);
 const matches=row.evidence.filter(e=>e.layer===def.layer&&(!def.snapshot||e.provenance?.snapshotId===def.snapshot)&&e.text.includes(def.quote));
 assert.ok(matches.length,def.key+' has no actual evidence quote');
 // Repeated profile snapshots are historical copies, not independent support.
 const evidence=matches[0],index=evidence.text.indexOf(def.quote);
 assert.equal(index,evidence.text.lastIndexOf(def.quote),def.key+' quote is ambiguous within selected evidence');
 const start=Array.from(evidence.text.slice(0,index)).length,end=start+Array.from(def.quote).length;
 assert.equal(Array.from(evidence.text).slice(start,end).join(''),def.quote);
 return {key:def.key,candidateId:def.id,contexts:def.contexts,evidenceId:evidence.id,layer:evidence.layer,
  evidenceVerified:evidence.verified,provenance:evidence.provenance??null,startCodepoint:start,endCodepoint:end,
  offsetScope:'selected evidence text; add provenance start for representation coordinates when available',
  quote:def.quote,quoteSha256:createHash('sha256').update(def.quote).digest('hex'),
  claimType:'UNVALIDATED_INFERRED_CONTRIBUTION',relevanceVerdict:'UNKNOWN_NOT_ADJUDICATED',draft:def.draft,
  duplicateHistoricalWitnesses:matches.length-1};
});
const counts={};for(const row of rows)for(const e of row.evidence)counts[e.layer]=(counts[e.layer]??0)+1;
const report={version:1,scope:'Local human-review feasibility drafts, never runtime qualification or owner judgments',
 databaseAccess:false,providerCalls:false,rankingChanged:false,objects:rows.length,evidenceRecords:Object.values(counts).reduce((a,b)=>a+b,0),
 evidenceCounts:counts,quoteWitnesses:drafts.length,automaticSupportedVerdicts:0,
 rayMedia:{images:media.images.length,descriptionNodes:media.imageDescriptionNodes.length,mediaFetches:false,
  visualFormInspected:false,meaningfulFormDescriptionFound:false},drafts};
if(process.argv.length===3&&process.argv[2]==='--write'){
 await writeFile(base+'context-witness-drafts-private-v1.json',JSON.stringify(report,null,2)+'\n',{flag:'wx'});
 await writeFile('docs/phase4/fixtures/context-witness-feasibility-v1.json',JSON.stringify({...report,
  drafts:drafts.map(({quote,draft,...metadata})=>metadata)},null,2)+'\n',{flag:'wx'});
}else assert.equal(process.argv.length,2,'Only --write supported');
console.log(JSON.stringify({status:'witnesses_verified_locally',objects:report.objects,evidenceRecords:report.evidenceRecords,
 evidenceCounts:counts,quoteWitnesses:drafts.length,automaticSupportedVerdicts:0,databaseAccess:false,providerCalls:false,
 rawQuotesPublished:false,rayVisualFormInspected:false}));
