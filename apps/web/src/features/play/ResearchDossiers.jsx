import React, { useEffect, useMemo, useState } from 'react';
import { STATUS, coverageLabel, metric, normalizeDossiers, validSource } from './researchDossiers.js';
import {AtlasMap,CartographicThumb} from './ResearchMap.jsx';
import {buildCatalog,groupMapCases,matchCase} from './researchAtlas.js';
import './researchDossiers.css';

const num=v=>Number.isInteger(v)?new Intl.NumberFormat('en-GB').format(v):'—';
const label=v=>String(v||'unknown').replaceAll('_',' ');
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
 return <><p className="rd-kicker">RETROSPECTIVE INVESTIGATION · OPEN</p><p>Reported scrap-metal supply chain. Historical presence does not establish material origin or conduct.</p><h3>External corroborations</h3><SourceList sources={sources}/><h3>SeaCommons archived evidence</h3>{rows.map(r=><article className="rd-context-card" key={r.name}><strong>{r.name}</strong><p>{r.window.join(' – ')} (end exclusive)</p><span className={'rd-status '+STATUS[r.status][1]}>{STATUS[r.status][0]}</span><div className="rd-matrix"><Layer title="AIS timestamps" value={num(r.ais?.distinct_observation_timestamps)} label={num(r.ais?.area_source_count)+' source labels'}/><Layer title="Recorded before report" value={num(r.ais?.area_rows_received_before_publication_day)} label="Not independent sources"/><Layer title="Intel records" value={metric(r.intel,'records')} label={coverageLabel(r.intel?.status)}/><Layer title="Canonical episodes" value={metric(r.episodes,'episodes')} label={coverageLabel(r.episodes?.status)}/></div><p>{r.date_quality}</p></article>)}<h3>Unresolved claims</h3><p className="rd-verdict">Cargo origin not established. Original manifests and test results are not available in this dossier. Missing historical coverage does not disprove the reported activity.</p></>;
}

function CaseCard({item,onOpen,spotlight=false,large=false}){
 const context=item.kind==='context';
 return <button className={'atlas-card '+(spotlight?'atlas-spotlight-card ':'')+(large?'atlas-large':'')} onClick={()=>onOpen(item)} aria-label={'Open '+(context?item.area:item.title)}>
  <div className="atlas-card-visual">
   {item.location?<CartographicThumb location={item.location} large={large}/>:<div className="atlas-document-visual"><span>{item.sources?.[0]?.source||'Documentary archive'}</span><strong>{item.category}</strong><i aria-hidden="true"/><span>{item.sources?.length||0} source link{item.sources?.length===1?'':'s'}</span></div>}
   <span className={'atlas-visual-tag '+(context?'open':'')}>{context?'Investigation':item.location?'Historic observation':'Location not established'}</span>
  </div>
  <div className="atlas-card-copy"><div className="atlas-card-meta"><span>{context?item.subtitle:item.category}</span><time>{context?item.updated:item.start_day}</time></div><h3>{item.title}</h3>{context&&<p>{item.description}</p>}{!context&&<p>Documentary candidate · not a verified incident</p>}<span className="atlas-card-action">Open dossier <span aria-hidden="true">↗</span></span></div>
 </button>;
}
function EvidencePanel({item,group,onSelect,onClose}){
 const isContext=item.kind==='context';
 return <aside className="atlas-panel" aria-label="Editorial dossier">
  <div className="atlas-panel-bar"><span>{isContext?'INVESTIGATION':'DOCUMENTARY CANDIDATE'}</span><button aria-label="Close dossier" onClick={onClose}>×</button></div>
  <div className="atlas-panel-body">
   {group?.cases.length>1&&<div className="atlas-cell-index"><span>{group.cases.length} cases in this area</span>{group.cases.map(r=><button key={r.id} aria-pressed={r.id===item.id} onClick={()=>onSelect(r)}>{r.category} · {r.start_day}</button>)}</div>}
   <div className="atlas-panel-heading"><span className="atlas-overline">{item.category}</span><h2>{item.title}</h2><p>{isContext?item.subtitle:item.start_day+' – '+item.end_day}</p><span className="atlas-status">{isContext?'Open investigation':'Needs review'}</span></div>
   {item.location?<div className="atlas-geo-note"><strong>{isContext?'Reported investigation area':'Historical observation area'}</strong><p>{isContext?'City-level context, not a cargo route.':'One-degree public observation cell, not a verified event location.'}</p></div>:<div className="atlas-geo-note"><strong>Location not established</strong><p>This record has no approved map geometry. External sources and the historical candidate remain available.</p></div>}
   {isContext?<ContextDetail area={item.area} rows={item.items}/>:<>
    <h3>External documentation</h3><SourceList sources={item.sources}/>
    <h3>SeaCommons evidence</h3><p>{label(item.verdict)}. {item.kind==='intel'?'Grouped records: '+item.records+'. Receipt date, not event date.':'Internal episode detection; source timing and identity are candidate associations.'}</p>
    <h3>Assessment</h3><p className="rd-verdict">Not a confirmed event. Verify original text, independence, event time, sensor coverage and alternative explanations before promotion.</p>
   </>}
  </div>
 </aside>;
}
export default function ResearchDossiers({apiBase,onClose,initialSnapshot,initialView='map',allowOperatorLoad=true}) {
 const [snapshot,setSnapshot]=useState(()=>initialSnapshot?normalizeDossiers(initialSnapshot):null), [error,setError]=useState(''), [busy,setBusy]=useState(false);
 const [view,setView]=useState(initialView), [query,setQuery]=useState(''), [kind,setKind]=useState('all'), [mappedOnly,setMappedOnly]=useState(false), [selected,setSelected]=useState(null), [groupId,setGroupId]=useState(null), [limit,setLimit]=useState(18);
 const catalog=useMemo(()=>buildCatalog(snapshot),[snapshot]);
 const filtered=useMemo(()=>catalog.filter(r=>matchCase(r,query,kind)&&(!mappedOnly||r.location)),[catalog,query,kind,mappedOnly]);
 const groups=useMemo(()=>groupMapCases(filtered),[filtered]);
 const active=catalog.find(r=>r.id===selected),activeGroup=groups.find(g=>g.id===groupId)||groupMapCases(catalog).find(g=>g.id===groupId);
 const contexts=catalog.filter(r=>r.kind==='context');
 const episodeCount=catalog.filter(r=>r.kind==='episode').length,intelCount=catalog.filter(r=>r.kind==='intel').length;
 const mappedEpisodes=catalog.filter(r=>r.kind==='episode'&&r.location).length;
 const mappedContexts=contexts.filter(r=>r.location).length;
 const allGroups=useMemo(()=>groupMapCases(catalog),[catalog]);
 const spotlight=contexts.find(r=>r.area==='Brindisi')||contexts[0],secondary=contexts.find(r=>r.id!==spotlight?.id);
 function accept(value) {setSnapshot(normalizeDossiers(value));setError('');setSelected(null);setGroupId(null);setLimit(18);}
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
 function closePanel(){setSelected(null);setGroupId(null);}
 useEffect(()=>{const key=e=>{if(e.key==='Escape'){setSelected(null);setGroupId(null);}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[]);
 async function importFile(e){
  const file=e.target.files?.[0];e.target.value='';if(!file)return;
  try{if(file.size>5*1024*1024)throw new Error('Snapshot exceeds 5 MB');accept(JSON.parse(await file.text()));}catch(err){setError(err.message||'Invalid export');}
 }
 function chooseView(value){setView(value);setQuery('');setKind('all');setMappedOnly(false);closePanel();setLimit(18);}
 function openCase(item){setView('map');setSelected(item.id);setGroupId(allGroups.find(g=>g.cases.some(r=>r.id===item.id))?.id||null);setQuery('');setKind('all');setMappedOnly(false);}
 function openGroup(g){setGroupId(g.id);setSelected(g.cases[0].id);}
 function setKindFilter(value){setKind(value);setLimit(18);closePanel();}
 return <main className="atlas-shell" aria-label="SeaCommons retrospective research">
  <header className="atlas-header"><button className="atlas-brand" onClick={()=>chooseView('home')} aria-label="SeaCommons homepage"><span className="atlas-brand-mark" aria-hidden="true"><i/><i/></span><span>SeaCommons<span className="atlas-brand-sub">Research archive</span></span></button>
   <nav aria-label="Main views"><button aria-pressed={view==='home'} onClick={()=>chooseView('home')}>Investigations</button><button aria-pressed={view==='map'} onClick={()=>chooseView('map')}>PLAY <span className="atlas-nav-small">/ Map</span></button></nav>
   <div className="atlas-header-tools">{allowOperatorLoad&&window.location.protocol!=='file:'&&<button disabled={busy} onClick={load}>{busy?'Loading…':'Load checkpoint'}</button>}<label className="atlas-import">Import snapshot<input type="file" accept=".json,application/json" onChange={importFile}/></label>{onClose&&<button onClick={onClose}>Close</button>}</div>
  </header>
  {error&&<p role="alert" className="atlas-error">{error}</p>}
  {!snapshot?<section className="atlas-empty"><h1>Research archive</h1><p>Load an authenticated checkpoint or import the private snapshot. No unreviewed archive data is exposed publicly.</p></section>:view==='home'?<div className="atlas-home">
   <div className="atlas-home-heading"><div><h1>Investigations</h1></div><div><p>Maritime investigations connecting historical observations with external documentation.</p><button className="atlas-primary" onClick={()=>chooseView('map')}>Explore the map <span>↗</span></button></div></div>
   {spotlight&&<section aria-label="Spotlight" className="atlas-spotlight"><div className="atlas-section-heading"><h2>Spotlight</h2><span>Editorial selection · open research</span></div><div className="atlas-spotlight-grid"><CaseCard item={spotlight} onOpen={openCase} spotlight large/>{secondary&&<CaseCard item={secondary} onOpen={openCase} spotlight/>}</div></section>}
   <section className="atlas-archive" aria-label="All cases"><div className="atlas-section-heading"><h2>Research archive</h2><span>{episodeCount} episodes · {intelCount} Intel groups · {contexts.length} investigations</span></div><div className="atlas-filters"><input aria-label="Search cases" placeholder="Search investigations, sources, categories…" value={query} onChange={e=>{setQuery(e.target.value);setLimit(18);}}/><select aria-label="Case type" value={kind} onChange={e=>setKindFilter(e.target.value)}><option value="all">All cases</option><option value="context">Investigations</option><option value="episode">Documentary episodes</option><option value="intel">Intel groups</option></select><label className="atlas-check"><input type="checkbox" checked={mappedOnly} onChange={e=>{setMappedOnly(e.target.checked);setLimit(18);}}/>Mapped only</label><span>{filtered.length} records</span></div>
   <div className="atlas-card-grid">{filtered.slice(0,limit).map(r=><CaseCard key={r.id} item={r} onOpen={openCase}/>)}</div>{!filtered.length&&<p className="atlas-no-results">No matching cases.</p>}{filtered.length>limit&&<button className="atlas-more" onClick={()=>setLimit(n=>n+18)}>Load more · {Math.min(limit,filtered.length)} / {filtered.length}</button>}</section>
   <footer className="atlas-footer"><span>SeaCommons · Evidence, provenance and uncertainty</span><span>Checkpoint {snapshot.checked_at.slice(0,10)} · Candidates and Intel groups may overlap.</span></footer>
  </div>:<section className="atlas-workspace" aria-label="Map workspace">
   <div className="atlas-map-top"><div><h1>PLAY</h1><p>Retrospective investigations</p></div><div className="atlas-map-tools"><input aria-label="Search mapped cases" placeholder="Find a case or source…" value={query} onChange={e=>{setQuery(e.target.value);closePanel();}}/><select aria-label="Map case type" value={kind} onChange={e=>setKindFilter(e.target.value)}><option value="all">All mapped contexts</option><option value="context">Investigations</option><option value="episode">Historical observations</option><option value="intel">Intel groups</option></select><button onClick={()=>chooseView('home')}>All cases ↗</button></div></div>
   <div className={'atlas-map-layout '+(active?'has-panel':'')}><div className="atlas-map-zone"><AtlasMap groups={groups} activeGroup={groupId} onSelect={openGroup}/><div className="atlas-map-legend"><strong>Map evidence</strong><span><i className="legend-context"/> Investigation area</span><span><i className="legend-cell"/> Historical observation cell</span><small>Areas are contextual, not verified event locations.</small></div><div className="atlas-map-counter">{groups.reduce((n,g)=>n+g.cases.length,0)} mapped records · {groups.length} areas</div>{!groups.length&&<div className="atlas-map-none">No mapped matches. <button onClick={()=>chooseView('home')}>Explore all cases</button></div>}</div>{active&&<EvidencePanel item={active} group={activeGroup} onSelect={r=>setSelected(r.id)} onClose={closePanel}/>}</div>
   <div className="atlas-map-bottom"><span><strong>{mappedEpisodes}</strong> historical episodes · <strong>{mappedContexts}</strong> investigations on map</span><span>{episodeCount-mappedEpisodes} episodes and {intelCount} Intel groups without approved geometry</span><button onClick={()=>chooseView('home')}>Browse complete archive ↗</button></div>
  </section>}
 </main>;
}
