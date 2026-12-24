// Curated editorial view over existing evidence reviews. Worker associations never become investigations.
export const categoryLabels={gap_episode:'AIS gaps',rendezvous_episode:'Maritime encounters',spoofing_episode:'Position integrity',identity_integrity_episode:'Identity integrity',unclassified_episode:'Unclassified observation',intel_subject_day:'Intel subject/day'};
const LOCATIONS={
 Brindisi:{lat:40.6,lon:17.9,precision:'city_context',basis:'reported_investigation_area',label:'Brindisi'},
 'Venezia-Marghera':{lat:45.5,lon:12.2,precision:'city_context',basis:'reported_investigation_area',label:'Venezia-Marghera'},
 'black-sea':{lat:43.5,lon:33.5,precision:'region_context',basis:'reported_investigation_area',label:'Black Sea region'},
 bosphorus:{lat:41.5,lon:29.5,precision:'region_context',basis:'reported_investigation_area',label:'Bosphorus region'},
 mykonos:{lat:37.5,lon:25.5,precision:'region_context',basis:'reported_investigation_area',label:'Aegean Sea / Mykonos'},
};
export function coarseLocation(r){
 if(!r||r.precision!=='1_degree_cell'||r.basis!=='public_historical_observation')return null;
 const {lat,lon}=r;
 if(!Number.isFinite(lat)||!Number.isFinite(lon)||lat<=-90||lat>=90||lon<=-180||lon>=180||lat-Math.floor(lat)!==.5||lon-Math.floor(lon)!==.5)return null;
 return {lat,lon,precision:r.precision,basis:r.basis};
}
export function buildCatalog(snapshot){
 if(!snapshot)return [];
 const items=snapshot.rows.filter(r=>['Brindisi','Venezia-Marghera'].includes(r.area));
 const supply=items.some(r=>r.status==='historical_area_time_match')?[{id:'scrap-supply-chain',kind:'context',area:'Brindisi / Venezia-Marghera',items,category:'Supply chains',title:'Tracing the scrap-metal supply chain',subtitle:'Israel–Italy trade · Brindisi & Marghera',description:'One investigation, two Italian ports. Historical port-area matches and external documentation establish a research question, not the material’s origin.',location:LOCATIONS.Brindisi,locations:[...new Set(items.map(r=>r.area))].map(area=>LOCATIONS[area]),updated:'2026-12-23',status:'open_investigation'}]:[];
 const editorial=(snapshot.editorial||[]).filter(r=>r.sources?.length&&['coverage_review','documented_report','typed_identity_lead'].includes(r.status)).map(r=>({...r,kind:'editorial',subtitle:r.area,updated:r.date,location:LOCATIONS[r.location_key]||null,locations:LOCATIONS[r.location_key]?[LOCATIONS[r.location_key]]:[]}));
 // Deduplicate by stable review identity, not article headline.
 return [...new Map([...supply,...editorial].map(r=>[r.id,r])).values()];
}
export function groupMapCases(cases){
 const groups=new Map();
 for(const r of cases)for(const loc of r.locations||[]){
  const {lat,lon,label,precision}=loc,key='area:'+label;
  if(!groups.has(key))groups.set(key,{id:key,kind:'context',lat,lon,label,precision,observedCount:0,cases:[]});
  const g=groups.get(key);g.cases.push(r);
  if(r.kind==='context')g.observedCount+=(r.items||[]).filter(x=>x.area===label&&x.status==='historical_area_time_match').reduce((n,x)=>n+(x.ais?.distinct_observation_timestamps||0),0);
 }
 return [...groups.values()];
}
export function matchCase(r,q,kind){
 if(kind!=='all'&&r.category!==kind)return false;
 const a=[r.title,r.category,r.subtitle,r.date,r.id,r.area,...(r.items||[]).map(v=>v.name),...(r.sources||[]).flatMap(v=>[v.title,v.source])];
 return a.join(' ').toLowerCase().includes(q.trim().toLowerCase());
}
