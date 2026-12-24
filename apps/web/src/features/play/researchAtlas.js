// View model over the same read-only documentary snapshot. Geography is optional.
export const categoryLabels={gap_episode:'AIS gaps',rendezvous_episode:'Maritime encounters',spoofing_episode:'Position integrity',identity_integrity_episode:'Identity integrity',unclassified_episode:'Unclassified observation',intel_subject_day:'Intel subject/day'};
export const contextInfo={
 Brindisi:{title:'The scrap-metal supply chain',subtitle:'Brindisi · Israel–Italy trade',description:'Reconstructing a reported commercial flow and testing the historical port-call evidence. The origin of the material remains unestablished.',location:{lat:40.6,lon:17.9,precision:'city_context',basis:'reported_investigation_area'},updated:'2026-12-23'},
 'Venezia-Marghera':{title:'A second port in the chain',subtitle:'Venice / Marghera · Port arrival',description:'A related inquiry into reported ferrous scrap shipments, supported by a historical area-time match. Cargo origin remains open.',location:{lat:45.5,lon:12.2,precision:'city_context',basis:'reported_investigation_area'},updated:'2026-12-16'}
};
export function coarseLocation(r){
 if(!r||r.precision!=='1_degree_cell'||r.basis!=='public_historical_observation')return null;
 const {lat,lon}=r;
 if(!Number.isFinite(lat)||!Number.isFinite(lon)||lat<=-90||lat>=90||lon<=-180||lon>=180||lat-Math.floor(lat)!==.5||lon-Math.floor(lon)!==.5)return null;
 return {lat,lon,precision:r.precision,basis:r.basis};
}
export function buildCatalog(snapshot){
 if(!snapshot)return [];
 const contexts=[...new Set(snapshot.rows.map(r=>r.area))].map(area=>{
  const items=snapshot.rows.filter(r=>r.area===area);
  const c=contextInfo[area];
  return {id:area,kind:'context',area,items,category:'Supply chains',title:c?.title||area,subtitle:c?.subtitle||area,description:c?.description||'Contextual investigation; findings remain under review.',location:c?.location||null,updated:c?.updated||items.map(r=>r.published).sort().at(-1)};
 });
 const episodes=(snapshot.documentary.episodes||[]).map(r=>({...r,kind:'episode',category:categoryLabels[r.family]||'Observation',title:r.sources[0]?.title||categoryLabels[r.family]||'Documentary candidate',subtitle:categoryLabels[r.family]||'Observation',location:coarseLocation(snapshot.geography?.episode_locations?.[r.id])}));
 const intel=(snapshot.documentary.intel_groups||[]).map(r=>({...r,kind:'intel',category:'Intel subject/day',title:r.sources[0]?.title||'Documentary Intel context',subtitle:'Intel subject/day',location:null}));
 return [...contexts,...episodes,...intel];
}
export function groupMapCases(cases){
 const groups=new Map();
 for(const r of cases){
  if(!r.location)continue;
  const {lat,lon}=r.location,kind=r.kind==='context'?'context':'cell',key=kind==='context'?r.id:'cell:'+lat+':'+lon;
  if(!groups.has(key))groups.set(key,{id:key,kind,lat,lon,cases:[]});
  groups.get(key).cases.push(r);
 }
 return [...groups.values()];
}
export function matchCase(r,q,kind){
 if(kind!=='all'&&r.kind!==kind)return false;
 const a=[r.title,r.category,r.subtitle,r.start_day,r.id,r.area,...(r.items||[]).map(v=>v.name),...(r.sources||[]).flatMap(v=>[v.title,v.source])];
 return a.join(' ').toLowerCase().includes(q.trim().toLowerCase());
}
