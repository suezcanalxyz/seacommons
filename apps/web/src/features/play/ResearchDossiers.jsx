import React, { useEffect, useMemo, useState } from 'react';
import { STATUS, coverageLabel, metric, normalizeDossiers, validSource } from './researchDossiers.js';
import './researchDossiers.css';

const num=v=>Number.isInteger(v)?new Intl.NumberFormat('en-GB').format(v):'—';
const label=v=>String(v||'unknown').replaceAll('_',' ');
const categories={gap_episode:'AIS gaps',rendezvous_episode:'Maritime encounters',spoofing_episode:'Position integrity',identity_integrity_episode:'Identity integrity',unclassified_episode:'Unclassified observation',intel_subject_day:'Intel subject/day'};
const title=r=>categories[r.family]||label(r.family);
const TIERS={institutional:'Institutional / primary',reporting:'Published reporting',discovery:'Discovery / headline'};
const contextSources={
 Brindisi:[
  {tier:'institutional',title:'UN Comtrade / WITS · 2024',source:'World Bank',url:'https://wits.worldbank.org/trade/comtrade/en/country/All/year/2024/tradeflow/Imports/partner/ISR/product/720449',relation:'National imports, not individual cargo origin'},
  {tier:'institutional',title:'UN Comtrade / WITS · 2025',source:'World Bank',url:'https://wits.worldbank.org/trade/comtrade/en/country/All/year/2025/tradeflow/Imports/partner/ISR/product/720449',relation:'Same trade code; 99,583 t vs 3,787 t in 2024'},
  {tier:'institutional',title:'Question time · 23 December 2026',source:'Camera dei deputati',url:'https://comunicazione.camera.it/archivio-prima-pagina/19-65214',relation:'Confirms institutional examination, not cargo origin'},
  {tier:'reporting',title:'Investigation · 21 October 2026',source:'Altreconomia',url:'https://altreconomia.it/litalia-e-il-primo-importatore-di-rottami-ferrosi-da-israele-una-crescita-problematica/',relation:'Trade and port context; shares statistical lineage'},
  {tier:'reporting',title:'Brindisi investigation · 16 December 2026',source:'la Repubblica',url:'https://www.repubblica.it/esteri/2026/12/16/news/rottami_gaza_israele_brindisi_inchiesta-425798427/amp/',relation:'Vessels and reported port call; cargo origin not established'},
  {tier:'reporting',title:'ARPA checks · 17 December 2026',source:'Rai TGR Puglia',url:'https://www.rainews.it/tgr/puglia/video/2026/12/nel-porto-rottami-ferrosi-provenienti-da-israele-ma-per-larpa-non-sono-piu-li-576c8095-3665-4c05-95e8-5a148e72e58a.html',relation:'Original sampling report and laboratory results not available'},
  {tier:'reporting',title:'Field report · 4 December 2026',source:'Euro-Med Human Rights Monitor',url:'https://euromedmonitor.org/en/article/7138/Gaza',relation:'Context of material removal; no specific shipment established'},
  {tier:'reporting',title:'Complaint filed · 15 December 2026',source:'ANSA',url:'https://www.ansa.it/sito/notizie/cronaca/2026/12/15/esposto-su-rottami-ferrosi-a-brindisi-detriti-dei-bombardamenti-di-gaza_cf01fdb0-4fa9-499a-a2cb-84346597f1ea.html',relation:'Request for investigation, not a finding'},
  {tier:'reporting',title:'Government response · 23 December 2026',source:'Sky TG24',url:'https://tg24.sky.it/mondo/2026/12/23/guerra-iran-usa-trump-news-diretta',relation:'Customs checks ongoing; government reports no evidence of Gaza origin'},
 ],
 'Venezia-Marghera':[
  {tier:'reporting',title:'Port arrival · 16 December 2026',source:'ANSA',url:'https://www.ansa.it/veneto/notizie/2026/12/16/consiglieri-veneziani-e-attivisti-in-presidio-contro-una-nave-da-israele_53b87a92-632f-4dac-b8bd-caa87d20fe1c.html',relation:'Reported port arrival; cargo origin not established'}
 ]
};
function Layer({title,value,label}) { return <div className="rd-layer"><span>{title}</span><strong>{value}</strong><small>{label}</small></div>; }
function SourceList({sources}) {
 const ordered=[...sources].sort((a,b)=>(['institutional','reporting','discovery'].indexOf(a.tier)-['institutional','reporting','discovery'].indexOf(b.tier)));
 return <div className="rd-sources">{ordered.map((s,i)=>validSource(s.url)&&<article key={s.url+i}><span className="rd-kicker">{TIERS[s.tier]||'External source'} · {s.source}</span><a href={validSource(s.url)} target="_blank" rel="noreferrer">{s.title||'Open original document'} ↗</a><small>{s.published||''}{s.basis?' · '+label(s.basis):''}{typeof s.text_available==='boolean'?' · '+(s.text_available?'Text retrieved':'Headline/context only'):''}</small><p>{label(s.relation)}</p></article>)}</div>;
}
function ContextDetail({area,rows}) {
 const citations=contextSources[area]||[];
 const sources=[...citations,...rows.filter(r=>!citations.some(s=>s.url===r.source?.url)).map(r=>({tier:'reporting',title:r.source.kind,source:r.source.kind,url:r.source.url,published:r.published,relation:'Reported context; not independently established'}))];
 return <><p className="rd-kicker">RETROSPECTIVE INVESTIGATION · OPEN</p><h2>{area}</h2><p>Reported scrap-metal supply chain. Historical presence does not establish material origin or conduct.</p><h3>External corroborations</h3><SourceList sources={sources}/><h3>SeaCommons archived evidence</h3>{rows.map(r=><article className="rd-context-card" key={r.name}><strong>{r.name}</strong><p>{r.window.join(' – ')} (end exclusive)</p><span className={'rd-status '+STATUS[r.status][1]}>{STATUS[r.status][0]}</span><div className="rd-matrix"><Layer title="AIS timestamps" value={num(r.ais?.distinct_observation_timestamps)} label={num(r.ais?.area_source_count)+' source labels'}/><Layer title="Recorded before report" value={num(r.ais?.area_rows_received_before_publication_day)} label="Not independent sources"/><Layer title="Intel records" value={metric(r.intel,'records')} label={coverageLabel(r.intel?.status)}/><Layer title="Canonical episodes" value={metric(r.episodes,'episodes')} label={coverageLabel(r.episodes?.status)}/></div><p>{r.date_quality}</p></article>)}<h3>Unresolved claims</h3><p className="rd-verdict">Cargo origin not established. Original manifests and test results are not available in this dossier. Missing historical coverage does not disprove the reported activity.</p></>;
}
export default function ResearchDossiers({apiBase,onClose,initialSnapshot}) {
 const [snapshot,setSnapshot]=useState(()=>initialSnapshot?normalizeDossiers(initialSnapshot):null), [error,setError]=useState(''), [busy,setBusy]=useState(false);
 const [query,setQuery]=useState(''), [lane,setLane]=useState('episodes'), [filter,setFilter]=useState('all'), [selected,setSelected]=useState(null), [limit,setLimit]=useState(60);
 const rows=useMemo(()=>{
  if(!snapshot)return [];
  const all=lane==='contexts'?[...new Set(snapshot.rows.map(r=>r.area))].map(area=>({id:area,area,items:snapshot.rows.filter(r=>r.area===area)})):snapshot.documentary[lane]||[];
  const q=query.trim().toLowerCase();
  return all.filter(r=>{
   if(lane==='contexts')return !q||[r.area,...r.items.map(x=>x.name)].join(' ').toLowerCase().includes(q);
   const fields=[title(r),r.start_day,r.id,r.verdict,...r.sources.flatMap(s=>[s.title,s.source])];
   return (filter==='all'||r.family===filter)&&(!q||fields.join(' ').toLowerCase().includes(q));
  });
 },[snapshot,lane,filter,query]);
 const active=rows.find(r=>r.id===selected)||rows[0];
 function accept(value) {setSnapshot(normalizeDossiers(value));setError('');setSelected(null);setLimit(60);}
 async function load() {
  setBusy(true);setError('');
  try {
   const url=new URL(apiBase+'/api/v1/operator/ingestion/research-dossiers',window.location.origin);
   if(url.origin!==window.location.origin)throw new Error('Authenticated checkpoint requires the operator origin. Import a private export.');
   const r=await fetch(url,{credentials:'same-origin',cache:'no-store'});
   if(!r.ok)throw new Error(r.status===401||r.status===403?'Operator sign-in required. Import the private checkpoint.':'Research checkpoint unavailable.');
   accept(await r.json());
  }catch(e){setError(e.message||'Unable to load research snapshot');}finally{setBusy(false);}
 }
 useEffect(()=>{if(!onClose)return;const key=e=>{if(e.key==='Escape')onClose();};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[onClose]);
 async function importFile(e){
  const file=e.target.files?.[0];e.target.value='';if(!file)return;
  try{if(file.size>5*1024*1024)throw new Error('Snapshot exceeds 5 MB');accept(JSON.parse(await file.text()));}catch(err){setError(err.message||'Invalid export');}
 }
 function selectRow(id){setSelected(id);if(window.innerWidth<=850)document.querySelector('.rd-detail')?.scrollIntoView({block:'start',behavior:'smooth'});}
 function choose(value){setLane(value);setFilter('all');setQuery('');setSelected(null);setLimit(60);}
 const groups=snapshot?[...new Set(snapshot.rows.map(r=>r.area))].length:0;
 const families=snapshot&&lane!=='contexts'?[...new Set(snapshot.documentary[lane].map(r=>r.family))]:[];
 return <main className="rd-shell" aria-label="PLAY retrospective research">
  <header className="rd-header"><div><p>SEACOMMONS / PLAY</p><h1>Research archive</h1><span>Only cases with external documentation · retrospective review</span></div>{onClose&&<button onClick={onClose}>Close ×</button>}</header>
  <div className="rd-actions">{window.location.protocol!=='file:'&&<button disabled={busy} onClick={load}>{busy?'Loading…':'Load operator checkpoint'}</button>}<label className="rd-file">Import private snapshot<input type="file" accept=".json,application/json" onChange={importFile}/></label></div>
  {error&&<p role="alert" className="rd-warning">{error}</p>}
  {!snapshot?<div className="rd-empty"><h2>No checkpoint loaded</h2><p>Load the authenticated research checkpoint or open its private export. Unsourced anomaly records are not loaded in this workspace.</p></div>:<>
   <div className="rd-summary"><Layer title="Documentary episodes" value={num(snapshot.documentary.episodes.length)} label={num(snapshot.documentary.counts?.episode_source_links)+' document links · candidates'}/><Layer title="Intel groups" value={num(snapshot.documentary.intel_groups.length)} label="Subject/day · may overlap episodes"/><Layer title="Investigations" value={num(groups)} label="Contextual dossiers · not incidents"/><Layer title="Confirmed by documentary worker" value="0" label="Candidate links are not event confirmation"/></div>
   <p className="rd-note">{snapshot.documentary.note} Context checkpoint: {snapshot.checked_at} UTC.</p>
   <nav className="rd-actions" aria-label="Research archive sections">{[['episodes','Episodes'],['intel_groups','Intel groups'],['contexts','Investigations']].map(([value,name])=><button key={value} aria-pressed={lane===value} className={lane===value?'rd-active':''} onClick={()=>choose(value)}>{name}</button>)}</nav>
   <div className="rd-filters"><input aria-label="Search dossiers" placeholder="Search category, date, vessel or source…" value={query} onChange={e=>{setQuery(e.target.value);setLimit(60);}}/>{lane!=='contexts'&&<select aria-label="Category" value={filter} onChange={e=>{setFilter(e.target.value);setLimit(60);}}><option value="all">All categories</option>{families.map(f=><option key={f} value={f}>{categories[f]||label(f)}</option>)}</select>}<span>{rows.length} records</span></div>
   <div className="rd-layout"><div className="rd-table-wrap"><table className="rd-table"><thead><tr><th>Case / category</th><th>Evidence</th><th>Sources</th></tr></thead><tbody>{rows.slice(0,limit).map(r=><tr key={r.id} className={r===active?'rd-selected':''}><td><button className="rd-name" onClick={()=>selectRow(r.id)}>{lane==='contexts'?r.area:title(r)}<small>{lane==='contexts'?r.items.map(x=>x.name).join(' · '):r.start_day+' · '+r.id}</small>{lane!=='contexts'&&r.sources[0]?.title&&<small className="rd-headline">{r.sources[0].title}</small>}</button></td><td><span className="rd-status review">{lane==='contexts'?'Investigation open':'Candidate · review'}</span><small>{lane==='contexts'?'Context only':label(r.verdict)}</small></td><td>{lane==='contexts'?r.items.length+' vessel contexts':r.sources.length+(r.sources.length===1?' link':' links')}</td></tr>)}</tbody></table>{!rows.length&&<p className="rd-empty">No sourced cases match this filter.</p>}{rows.length>limit&&<button onClick={()=>setLimit(n=>n+60)}>Show more · {Math.min(limit,rows.length)} of {rows.length}</button>}</div>
   {active&&<aside className="rd-detail" aria-label="Selected dossier">{lane==='contexts'?<ContextDetail area={active.area} rows={active.items}/>:<><p className="rd-kicker">DOCUMENTARY CANDIDATE · NEEDS REVIEW</p><h2>{title(active)}</h2><p>{active.start_day} – {active.end_day} · {active.id}</p><h3>External corroborations</h3><SourceList sources={active.sources}/><h3>SeaCommons evidence</h3><p>{label(active.verdict)}. {lane==='intel_groups'?'Grouped records: '+active.records+'. Receipt date, not event date.':'Internal episode detection; source timing and identity are candidate associations.'}</p><h3>Assessment</h3><p className="rd-verdict">Not a confirmed event. Verify original text, independence, event time, sensor coverage and alternative explanations before promotion.</p></>}</aside>}</div>
  </>}
 </main>;
}
