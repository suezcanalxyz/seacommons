import React, { useEffect, useMemo, useState } from 'react';
import { STATUS, coverageLabel, metric, normalizeDossiers, validSource } from './researchDossiers.js';
import {AtlasMap,CartographicThumb} from './ResearchMap.jsx';
import {buildCatalog,groupMapCases,matchCase} from './researchAtlas.js';
import './researchDossiers.css';

const num=v=>Number.isInteger(v)?new Intl.NumberFormat('en-GB').format(v):'—';
const label=v=>String(v||'unknown').replaceAll('_',' ');
const TIERS={institutional:'Institutional / primary',reporting:'Published reporting',discovery:'Discovery / headline',sensor:'Satellite / context only'};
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
 const ordered=[...new Map(sources.filter(s=>validSource(s.url)).map(s=>[s.url,s])).values()].sort((a,b)=>(['institutional','reporting','sensor','discovery'].indexOf(a.tier)-['institutional','reporting','sensor','discovery'].indexOf(b.tier)));
 return <div className="rd-sources">{ordered.map(s=><a className="rd-source-link" key={s.url} href={validSource(s.url)} target="_blank" rel="noreferrer"><span className="rd-kicker">{TIERS[s.tier]||'External source'} · {s.source}</span><strong>{s.title||'Open original document'} <span aria-hidden="true">↗</span></strong><small>{s.published||''}</small><p>{label(s.relation)}</p></a>)}</div>;
}
function ContextDetail({area,rows}) {
 const citations=area==='all'?Object.values(contextSources).flat():(contextSources[area]||[]);
 const sources=[...citations,...rows.filter(r=>!citations.some(s=>s.url===r.source?.url)).map(r=>({tier:'reporting',title:r.source.kind,source:r.source.kind,url:r.source.url,published:r.published,relation:'Reported context; not independently established'}))];
 return <><p className="rd-kicker">RETROSPECTIVE INVESTIGATION · OPEN</p><p>Reported scrap-metal supply chain. Historical presence does not establish material origin or conduct.</p><h3>External corroborations</h3><SourceList sources={sources}/><h3>SeaCommons archived evidence · port chapters</h3>{rows.map(r=><article className="rd-context-card" key={r.name}><span className="rd-kicker">{r.area}</span><strong>{r.name}</strong><p>{r.window.join(' – ')} (end exclusive)</p><span className={'rd-status '+STATUS[r.status][1]}>{STATUS[r.status][0]}</span><div className="rd-matrix"><Layer title="AIS timestamps" value={num(r.ais?.distinct_observation_timestamps)} label={num(r.ais?.area_source_count)+' source labels'}/><Layer title="Recorded before report" value={num(r.ais?.area_rows_received_before_publication_day)} label="Not independent sources"/><Layer title="Intel records" value={metric(r.intel,'records')} label={coverageLabel(r.intel?.status)}/><Layer title="Canonical episodes" value={metric(r.episodes,'episodes')} label={coverageLabel(r.episodes?.status)}/></div><p>{r.date_quality}</p></article>)}<h3>Unresolved claims</h3><p className="rd-verdict">Cargo origin not established. Original manifests and test results are not available in this dossier. Missing historical coverage does not disprove the reported activity.</p></>;
}

const assessmentLabels={open_investigation:'Open investigation',documented_report:'Reviewed documentary record',coverage_review:'Historical coverage review',typed_identity_lead:'Worker · typed identity lead'};
function CaseCard({item,onOpen,spotlight=false,large=false}){
 const context=item.kind==='context';
 return <button className={'atlas-card '+(spotlight?'atlas-spotlight-card ':'')+(large?'atlas-large':'')} onClick={()=>onOpen(item)} aria-label={'Open '+item.title}>
  <div className="atlas-card-visual">
   {item.location?<CartographicThumb location={item.location} large={large}/>:<div className="atlas-document-visual"><span>{item.sources?.[0]?.source||'Documentary archive'}</span><strong>{item.category}</strong><i aria-hidden="true"/><span>Location unresolved</span></div>}
   <span className={'atlas-visual-tag '+(context?'open':'')}>{assessmentLabels[item.status]}</span>
  </div>
  <div className="atlas-card-copy"><div className="atlas-card-meta"><span>{item.subtitle}</span><time>{item.updated}</time></div><h3>{item.title}</h3><p>{item.description}</p><span className="atlas-card-action">Open dossier <span aria-hidden="true">↗</span></span></div>
 </button>;
}
function EvidencePanel({item,group,onSelect,onClose}){
 const isContext=item.kind==='context';
 return <aside className="atlas-panel" aria-label="Editorial dossier">
  <div className="atlas-panel-bar"><span>CASE DOSSIER / EVIDENCE</span><button aria-label="Close dossier" onClick={onClose}>×</button></div>
  <div className="atlas-panel-body">
   {group?.cases.length>1&&<div className="atlas-cell-index"><span>Distinct cases in this regional context</span>{group.cases.map(r=><button key={r.id} aria-pressed={r.id===item.id} onClick={()=>onSelect(r.id)}>{r.title}</button>)}</div>}
   <div className="atlas-panel-heading"><span className="atlas-overline">{item.category}</span><h2>{item.title}</h2><p>{item.subtitle} · {item.updated}</p><span className="atlas-status">{assessmentLabels[item.status]}</span></div>
   <div className="atlas-geo-note"><strong>{item.location?'Geographical evidence boundary':'Location not established'}</strong><p>{item.location?'Reported area / regional context only — no verified event coordinates or reconstructed route.':'No approved geometry; source and coverage review remain available.'}</p></div>
   {isContext?<ContextDetail area="all" rows={item.items}/>:<>
    <h3>Forensic assessment</h3><p>{item.assessment}</p>
    <h3>SeaCommons evidence</h3><div className="rd-matrix">{item.metrics.map(m=><Layer key={m.label} title={m.label} value={m.value??'—'} label={m.note}/>)}</div>
    <h3>Classification &amp; source lineage</h3><p className="rd-lineage">{item.archive}{item.classification?' / '+label(item.classification):''}{item.family?' / '+label(item.family):''}</p>{item.checked_at&&<p className="rd-kicker">Worker checked {item.checked_at.slice(0,16).replace('T',' ')} UTC</p>}
    <h3>External documents</h3><SourceList sources={item.sources}/>
   </>}
  </div>
 </aside>;
}
export default function ResearchDossiers({apiBase,onClose,initialSnapshot,initialView='map',allowOperatorLoad=true}) {
 const [snapshot,setSnapshot]=useState(()=>initialSnapshot?normalizeDossiers(initialSnapshot):null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [view,setView]=useState(initialView),[query,setQuery]=useState(''),[kind,setKind]=useState('all'),[selected,setSelected]=useState(null),[groupId,setGroupId]=useState(null),[basemap,setBasemap]=useState('satellite');
 const catalog=useMemo(()=>buildCatalog(snapshot),[snapshot]);
 const filtered=useMemo(()=>catalog.filter(r=>matchCase(r,query,kind)),[catalog,query,kind]);
 const groups=useMemo(()=>groupMapCases(filtered),[filtered]);
 const allGroups=useMemo(()=>groupMapCases(catalog),[catalog]);
 const active=catalog.find(r=>r.id===selected),activeGroup=allGroups.find(g=>g.id===groupId);
 const workerCases=catalog.filter(r=>r.worker),priorCases=catalog.filter(r=>!r.worker&&r.kind!=='context');
 const spotlight=catalog.find(r=>r.kind==='context'),secondary=workerCases[0]||priorCases[0];
 const highlighted=new Set([spotlight?.id,secondary?.id]);
 const categories=[...new Set(catalog.map(r=>r.category))];
 const counts=snapshot?.documentary?.counts||{};
 const articles=[...new Map(catalog.flatMap(r=>r.kind==='context'?Object.values(contextSources).flat():r.sources||[]).filter(s=>s.tier!=='sensor').map(s=>[s.url,s])).values()];
 function accept(value){setSnapshot(normalizeDossiers(value));setError('');setSelected(null);setGroupId(null);}
 async function load(){
  setBusy(true);setError('');try{
   const url=new URL(apiBase+'/api/v1/operator/ingestion/research-dossiers',window.location.origin);
   if(url.origin!==window.location.origin)throw new Error('Authenticated checkpoint requires the operator origin. Import a private export.');
   const r=await fetch(url,{credentials:'same-origin',cache:'no-store'});
   if(!r.ok)throw new Error(r.status===401||r.status===403?'Operator sign-in required. Import the private checkpoint.':'Research checkpoint unavailable.');
   accept(await r.json());
  }catch(e){setError(e.message||'Unable to load research snapshot');}finally{setBusy(false);}
 }
 function closePanel(){setSelected(null);setGroupId(null);}
 useEffect(()=>{const key=e=>{if(e.key==='Escape'){setSelected(null);setGroupId(null);}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[]);
 async function importFile(e){const file=e.target.files?.[0];e.target.value='';if(!file)return;try{if(file.size>5*1024*1024)throw new Error('Snapshot exceeds 5 MB');accept(JSON.parse(await file.text()));}catch(err){setError(err.message||'Invalid export');}}
 function chooseView(value){setView(value);setQuery('');setKind('all');closePanel();}
 function openCase(item){setView('map');setSelected(item.id);setGroupId(allGroups.find(g=>g.cases.some(r=>r.id===item.id))?.id||null);setQuery('');setKind('all');}
 function openGroup(g){setGroupId(g.id);setSelected(g.cases[0].id);}
 function setKindFilter(value){setKind(value);closePanel();}
 const filter=<select aria-label="Case category" value={kind} onChange={e=>setKindFilter(e.target.value)}><option value="all">All classifications</option>{categories.map(c=><option key={c}>{c}</option>)}</select>;
 return <main className={'atlas-shell '+(view==='map'?'atlas-osint':'')} aria-label="SeaCommons retrospective research">
  <header className="atlas-header"><button className="atlas-brand" onClick={()=>chooseView('home')} aria-label="SeaCommons homepage"><span className="atlas-brand-mark" aria-hidden="true"><i/><i/></span><span>SeaCommons<span className="atlas-brand-sub">Evidence archive</span></span></button><nav aria-label="Main views"><button aria-pressed={view==='home'} onClick={()=>chooseView('home')}>Investigations</button><button aria-pressed={view==='map'} onClick={()=>chooseView('map')}>PLAY / Evidence map</button></nav><div className="atlas-header-tools">{allowOperatorLoad&&window.location.protocol!=='file:'&&<button disabled={busy} onClick={load}>{busy?'Loading…':'Load checkpoint'}</button>}<label className="atlas-import">Import snapshot<input type="file" accept=".json,application/json" onChange={importFile}/></label>{onClose&&<button onClick={onClose}>Close</button>}</div></header>
  {error&&<p role="alert" className="atlas-error">{error}</p>}
  {!snapshot?<section className="atlas-empty"><h1>Research archive</h1><p>Load an authenticated checkpoint or import the private snapshot.</p></section>:view==='home'?<div className="atlas-home">
   <div className="atlas-home-heading"><div><h1>Investigations</h1></div><div><p>Documentary research and sensor evidence, selected from SeaCommons historical archives and the latest worker results.</p><button className="atlas-primary" onClick={()=>chooseView('map')}>Explore the evidence map ↗</button></div></div>
   {spotlight&&<section aria-label="Spotlight" className="atlas-spotlight"><div className="atlas-section-heading"><h2>Spotlight</h2><span>Selected investigations · not an incident count</span></div><div className="atlas-spotlight-grid"><CaseCard item={spotlight} onOpen={openCase} spotlight large/>{secondary&&secondary.id!==spotlight.id&&<CaseCard item={secondary} onOpen={openCase} spotlight/>}</div></section>}
   <section className="atlas-audit" aria-label="Worker provenance"><div><span className="rd-kicker">LATEST WORKER CHECKPOINT</span><strong>{num(snapshot.worker_audit?.episodes?.episodes_compared)} historical episodes compared</strong></div><div><span>Typed identity leads selected</span><strong>{workerCases.length}</strong></div><div><span>Intel records reviewed</span><strong>{num(snapshot.worker_audit?.intel?.records_reviewed)}</strong></div><div><span>Intel confirmed cases</span><strong>{num(snapshot.worker_audit?.intel?.confirmed)}</strong></div><p>Worker families describe sensor observations (e.g. AIS gap). Documentary verdicts classify the association. Editorial categories are research topics, not verified event classifications.</p></section><section className="atlas-archive" aria-label="Selected dossiers"><div className="atlas-section-heading"><h2>Selected dossiers</h2><span>{catalog.length} unique editorial records · {workerCases.length} typed worker leads</span></div><div className="atlas-filters"><input aria-label="Search cases" placeholder="Search investigations, sources, categories…" value={query} onChange={e=>setQuery(e.target.value)}/>{filter}<span>{filtered.length} matching dossiers</span></div><div className="atlas-card-grid">{filtered.filter(r=>query||kind!=='all'||!highlighted.has(r.id)).map(r=><CaseCard key={r.id} item={r} onOpen={openCase}/>)}</div>{!filtered.length&&<p className="atlas-no-results">No matching cases.</p>}</section>
   <section className="atlas-archive"><div className="atlas-section-heading"><h2>Document library</h2><span>Original source links · deduplicated</span></div><SourceList sources={articles}/></section>
   <footer className="atlas-footer"><span>{counts.episodes??0} documentary candidates and {counts.intel_groups??0} Intel groups retained for internal review, not shown as investigations.</span><span>Checkpoint {snapshot.checked_at.slice(0,16).replace('T',' ')} UTC</span></footer>
  </div>:<section className="atlas-workspace" aria-label="Map workspace">
   <div className="atlas-map-top"><div><h1>PLAY</h1><p>EVIDENCE WORKSTATION / HISTORICAL</p></div><div className="atlas-map-tools"><button aria-pressed={basemap==='satellite'} onClick={()=>setBasemap('satellite')}>SATELLITE</button><button aria-pressed={basemap==='chart'} onClick={()=>setBasemap('chart')}>CHART</button><button onClick={()=>chooseView('home')}>Investigations ↗</button></div></div>
   <div className={'atlas-map-layout '+(active?'has-panel':'')}><aside className="atlas-case-rail"><p className="rd-kicker">ARCHIVE FILTERS</p><input aria-label="Search dossiers" placeholder="Search evidence…" value={query} onChange={e=>{setQuery(e.target.value);closePanel();}}/>{filter}<h3>Selected dossiers</h3>{filtered.map(r=><button key={r.id} aria-pressed={r.id===selected} onClick={()=>openCase(r)}><small>{r.updated} · {r.category}</small><strong>{r.title}</strong><span>{assessmentLabels[r.status]}</span></button>)}<p className="atlas-review-note">{counts.episodes??0} episode candidates / {counts.intel_groups??0} Intel groups excluded from editorial promotion. Worker links are not verified cases.</p></aside><div className="atlas-map-zone"><AtlasMap groups={groups} activeGroup={groupId} onSelect={openGroup} basemap={basemap}/><div className="atlas-map-legend"><strong>Evidence geometry</strong><span><i className="legend-context"/> Archived area/time match</span><span><i className="legend-cell"/> Reported area / context only</span><small>No inferred tracks drawn. Satellite mosaic is basemap context; offline chart fallback.</small></div><div className="atlas-map-counter">{allGroups.length} contextual areas · {catalog.length} dossiers</div>{!groups.length&&<div className="atlas-map-none">No mapped matches.</div>}</div>{active&&<EvidencePanel item={active} group={activeGroup} onSelect={id=>setSelected(id)} onClose={closePanel}/>}</div>
   <div className="atlas-map-bottom"><span>SEA COMMONS / PROVENANCE &amp; UNCERTAINTY</span><span>{workerCases.length} typed identity leads · no automatic incident confirmation</span><button onClick={()=>chooseView('home')}>Browse investigations ↗</button></div>
  </section>}
 </main>;
}
