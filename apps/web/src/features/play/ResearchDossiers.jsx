import React, { useEffect, useMemo, useState } from 'react';
import { STATUS, coverageLabel, filterDossiers, metric, normalizeDossiers, toCsv, validSource } from './researchDossiers.js';
import './researchDossiers.css';

const num=v=>Number.isInteger(v)?new Intl.NumberFormat('en-GB').format(v):'—';
function Layer({title,value,label}) { return <div className="rd-layer"><span>{title}</span><strong>{value}</strong><small>{label}</small></div>; }
export default function ResearchDossiers({apiBase,onClose}) {
  const [snapshot,setSnapshot]=useState(null), [error,setError]=useState(''), [busy,setBusy]=useState(false);
  const [query,setQuery]=useState(''), [filter,setFilter]=useState('all'), [selected,setSelected]=useState(null);
  const rows=useMemo(()=>filterDossiers(snapshot?.rows||[],query,filter),[snapshot,query,filter]);
  const active=rows.find(r=>r===selected)||rows[0];
  useEffect(()=>{
    const key=e=>{ if(e.key==='Escape') onClose(); };
    window.addEventListener('keydown',key);return ()=>window.removeEventListener('keydown',key);
  },[onClose]);
  function accept(value) { setSnapshot(normalizeDossiers(value));setError('');setSelected(null); }
  async function load() {
    setBusy(true);setError('');
    try {
      const url=new URL(apiBase+'/api/v1/operator/ingestion/research-dossiers',window.location.origin);
      if (url.origin!==window.location.origin) throw new Error('Authenticated snapshot requires the operator origin. Import a private export instead.');
      const r=await fetch(url,{credentials:'same-origin',cache:'no-store'});
      if (!r.ok) throw new Error(r.status===401||r.status===403?'Operator sign-in required. Import a private snapshot for review.':'Research checkpoint unavailable.');
      accept(await r.json());
    } catch(e) {setError(e.message||'Unable to load research snapshot');} finally {setBusy(false);}
  }
  async function importFile(e) {
    const file=e.target.files?.[0];e.target.value='';
    if(!file)return;
    try{if(file.size>256*1024)throw new Error('Snapshot exceeds 256 KB');accept(JSON.parse(await file.text()));}
    catch(err){setError(err.message||'Invalid export');}
  }
  function exportRows() {
    const url=URL.createObjectURL(new Blob([toCsv(rows)],{type:'text/csv;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download='seacommons-research-dossiers.csv';a.click();URL.revokeObjectURL(url);
  }
  return <section className="rd-shell" role="dialog" aria-modal="true" aria-label="Research dossiers">
    <header className="rd-header"><div><p>SEACOMMONS / PLAY</p><h1>Research dossiers</h1><span>Retrospective evidence review · separate from published incidents</span></div><button autoFocus onClick={onClose}>Close ×</button></header>
    <div className="rd-actions"><button disabled={busy} onClick={load}>{busy?'Loading…':'Load operator checkpoint'}</button><label className="rd-file">Import private snapshot<input type="file" accept=".json,application/json" onChange={importFile}/></label>{snapshot&&<button onClick={exportRows}>Export filtered CSV</button>}</div>
    {error&&<p role="alert" className="rd-warning">{error}</p>}
    {!snapshot?<div className="rd-empty"><h2>No checkpoint loaded</h2><p>Load the authenticated research checkpoint or open a private exported snapshot. No sample cases are shown as real data.</p></div>:<>
    <div className="rd-summary"><Layer title="Research contexts" value={num(snapshot.counts?.contexts)} label="Not incident totals"/><Layer title="Area & time matches" value={num(snapshot.counts?.area_matches)} label="Historical observations"/><Layer title="Cargo origin established" value={num(snapshot.counts?.origin_established)} label="Independent evidence required"/><Layer title="Historical cutoff" value={snapshot.cutoff_exclusive} label="Exclusive; not live"/></div>
    <p className="rd-note">{snapshot.independence_note} Checkpoint: {snapshot.checked_at} UTC.</p>
    <div className="rd-filters"><input aria-label="Search dossiers" placeholder="Search vessel, area or source…" value={query} onChange={e=>setQuery(e.target.value)}/><select aria-label="Evidence status" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All evidence states</option><option value="match">Area & time matches</option><option value="limited">Coverage limitations</option><option value="review">Needs identity / data review</option></select><span>{rows.length} contexts</span></div>
    <div className="rd-layout"><div className="rd-table-wrap"><table className="rd-table"><thead><tr><th>Context / area</th><th>Evidence status</th><th>AIS</th><th>Intel</th><th>Episodes</th><th>External</th></tr></thead><tbody>{rows.map((r,i)=><tr key={r.name+i} className={r===active?'rd-selected':''}><td><button className="rd-name" onClick={()=>setSelected(r)}>{r.name}<small>{r.area}</small></button></td><td><span className={'rd-status '+STATUS[r.status][1]}>{STATUS[r.status][0]}</span></td><td>{num(r.ais?.distinct_observation_timestamps)}</td><td>{metric(r.intel,'records')}<small>{coverageLabel(r.intel?.status)}</small></td><td>{metric(r.episodes,'episodes')}<small>{coverageLabel(r.episodes?.status)}</small></td><td>{validSource(r.source?.url)?<a href={validSource(r.source.url)} target="_blank" rel="noreferrer">Source ↗</a>:'—'}</td></tr>)}</tbody></table>{!rows.length&&<p className="rd-empty">No contexts match this filter.</p>}</div>
    {active&&<aside className="rd-detail" aria-label="Selected dossier"><p className="rd-kicker">RESEARCH CONTEXT · NEEDS REVIEW</p><h2>{active.name}</h2><p>{active.area} · {active.window.join(' – ')} (end exclusive)</p><span className={'rd-status '+STATUS[active.status][1]}>{STATUS[active.status][0]}</span><h3>Evidence matrix</h3><div className="rd-matrix"><Layer title="AIS timestamps" value={num(active.ais?.distinct_observation_timestamps)} label={num(active.ais?.area_source_count)+' source labels'}/><Layer title="Before report publication" value={num(active.ais?.area_rows_received_before_publication_day)} label="AIS records, not independent sources"/><Layer title="Intel records" value={metric(active.intel,'records')} label={coverageLabel(active.intel?.status)}/><Layer title="Canonical episodes" value={metric(active.episodes,'episodes')} label={coverageLabel(active.episodes?.status)}/></div><h3>External documentation</h3><p>{active.source?.kind} · published {active.published}</p><p>{active.date_quality}</p>{validSource(active.source?.url)&&<a href={validSource(active.source.url)} target="_blank" rel="noreferrer">Read original source ↗</a>}<h3>Assessment</h3><p>Historical presence, derived signals and reporting do not establish cargo origin. A missing observation does not exclude activity.</p><p className="rd-verdict">Cargo origin: not established</p><h3>Next review</h3><p>Check source independence, authoritative cargo and port documentation, archive coverage and identity. Do not promote this context to a public incident without human review.</p></aside>}</div></>}
  </section>;
}
