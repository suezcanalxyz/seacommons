import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeDossiers, filterDossiers, metric, toCsv, validSource } from './researchDossiers.js';
const row={name:'Example',area:'Harbour',status:'historical_area_time_match',review:'needs_review',origin:'not_established',window:['2026-01-01','2026-01-02'],ais:{distinct_observation_timestamps:1},intel:{status:'outside_checkpoint',records:0},episodes:{status:'window_in_checkpoint',episodes:0},source:{kind:'Public report',url:'https://example.org/report'}};
test('snapshot rejects unsupported schema and promotion',()=>{
  assert.equal(normalizeDossiers({schema:'seacommons-research-dossiers-v2',rows:[row],documentary:{episodes:[],intel_groups:[]}}).rows.length,1);
  assert.throws(()=>normalizeDossiers({schema:'seacommons-research-dossiers-v2',rows:[{...row,origin:'confirmed'}],documentary:{episodes:[],intel_groups:[]}}));
});
test('distinguish uncovered from an observed zero',()=>{
  assert.equal(metric(row.intel,'records'),'—'); assert.equal(metric(row.episodes,'episodes'),'0');
});
test('filter and CSV safe links',()=>{
  assert.equal(filterDossiers([row],'harbour','match').length,1);
  assert.equal(filterDossiers([row],'','limited').length,0);
  assert.equal(validSource('javascript:alert(1)'),null);
  assert.match(toCsv([{...row,name:'=HYPERLINK()'}]), /'=HYPERLINK/);
});

test('sourced documentary archive requires linked candidate sources',()=>{
  const base={schema:'seacommons-research-dossiers-v2',rows:[row],documentary:{episodes:[],intel_groups:[]}};
  const r={id:'EP-1',family:'gap_episode',status:'candidate_only',sources:[{url:'https://example.org/a',tier:'reporting'}]};
  assert.equal(normalizeDossiers({...base,documentary:{episodes:[r],intel_groups:[]}}).documentary.episodes.length,1);
  assert.throws(()=>normalizeDossiers({...base,documentary:{episodes:[{...r,sources:[]}],intel_groups:[]}}));
  assert.throws(()=>normalizeDossiers({...base,documentary:{episodes:[{...r,status:'confirmed'}],intel_groups:[]}}));
});
test('map locations never invented: only eligible coarse public cells and named context areas',async()=>{
 const {buildCatalog,groupMapCases}=await import('./researchAtlas.js');
 const rows=[{name:'SAROS B',area:'Brindisi',status:'historical_area_time_match',source:{url:'https://example.org/a'}}];
 const snapshot={rows,documentary:{episodes:[{id:'EP-1',family:'gap_episode',sources:[{url:'https://example.org/a'}]},{id:'EP-2',family:'gap_episode',sources:[{url:'https://example.org/b'}]},{id:'EP-3',family:'gap_episode',sources:[{url:'https://example.org/c'}]}],intel_groups:[{id:'IG-1',sources:[{url:'https://example.org/d'}]}]},geography:{episode_locations:{'EP-1':{lat:37.5,lon:24.5,precision:'1_degree_cell',basis:'public_historical_observation'},'EP-2':{lat:37.41234,lon:24.4321,precision:'1_degree_cell',basis:'public_historical_observation'},'EP-3':{lat:37.5,lon:24.5,precision:'1_degree_cell',basis:'public_historical_observation'}}}};
 const cases=buildCatalog(snapshot);
 assert.equal(cases.length,5);assert.equal(cases.filter(r=>r.location).length,3);
 assert.equal(groupMapCases(cases).length,2);
 assert.equal(groupMapCases(cases).find(g=>g.kind==='cell').cases.length,2);
 assert.equal(cases.find(r=>r.id==='IG-1').location,null);
});
