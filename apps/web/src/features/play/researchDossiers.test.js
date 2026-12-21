import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeDossiers, filterDossiers, metric, toCsv, validSource } from './researchDossiers.js';
const row={name:'Example',area:'Harbour',status:'historical_area_time_match',review:'needs_review',origin:'not_established',window:['2026-01-01','2026-01-02'],ais:{distinct_observation_timestamps:1},intel:{status:'outside_checkpoint',records:0},episodes:{status:'window_in_checkpoint',episodes:0},source:{kind:'Public report',url:'https://example.org/report'}};
test('snapshot rejects unsupported schema and promotion',()=>{
  assert.equal(normalizeDossiers({schema:'seacommons-research-dossiers-v1',rows:[row]}).rows.length,1);
  assert.throws(()=>normalizeDossiers({schema:'seacommons-research-dossiers-v1',rows:[{...row,origin:'confirmed'}]}));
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
