import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const d=JSON.parse(readFileSync(new URL('./archiveReviewSnapshot.json',import.meta.url)));
test('dated snapshot never asserts a live connection or classification performance',()=>{
 assert.equal(d.mode,'dated_snapshot');
 assert.ok(Number.isFinite(Date.parse(d.generated_at)));
 assert.deepEqual(d.adjudication,{TP:null,FP:null,TN:null,FN:null});
});
test('case review keeps external reporting separate from internal classifications',()=>{
 assert.ok(d.cases.length>0);
 for(const c of d.cases){
  assert.equal(c.seacommons_detection_date,null);
  assert.equal(c.original_seacommons_classification,null);
  assert.equal(c.independent_confirmation,'not_established');
  assert.equal(c.classification_outcome,'indeterminate');
  for(const s of c.sources) assert.equal(new URL(s.url).protocol,'https:');
 }
});
test('coverage and discovery counts use separate denominators',()=>{
 assert.ok(d.structural_scan.vessel_tracks.rows>0);
 assert.ok(d.catalog_records>=d.distinct_urls);
 assert.equal(Object.values(d.catalogs).reduce((a,b)=>a+b,0),d.catalog_records);
});

test('SeaCommons editorial reporting is never inferred from an external event date',()=>{
 assert.equal(d.cases.length,14);
 for(const c of d.cases){
  assert.equal(c.seacommons_report.status,'publication_not_verified');
  assert.equal(c.seacommons_report.reported_at,null);
  assert.equal(c.seacommons_report.summary,null);
  assert.equal(c.seacommons_report.publication_url,null);
 }
});

test('chronology and lead-time are explicit and unknown rather than invented',()=>{
 for (const [i,c] of d.cases.entries()){
  if(i) assert.ok(d.cases[i-1].event_date<=c.event_date);
  assert.equal(c.external_publication_at,null);
  assert.equal(c.external_publication_precision,null);
  assert.equal(c.validation_at,null);
  assert.equal(c.lead_time_status,'not_established');
  assert.equal(c.detection_lead_time_minutes,null);
 }
});
