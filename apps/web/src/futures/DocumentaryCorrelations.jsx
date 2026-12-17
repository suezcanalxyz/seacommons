import React, {useEffect, useState} from 'react';
import {fetchJson} from '../services/api/client.js';
import {resolveSiteApiBase} from '../site/liveApi.js';

const LIMIT=30;
const count=v=>v==null?'—':Number(v).toLocaleString('en-GB');
const human=v=>(v||'Unknown').replaceAll('_',' ');
const statusNames={
 official_registry_identity_date_candidate:'Official registry candidate',
 typed_identity_explicit_date_review:'Identifier + date mention',
 name_identity_explicit_date_review:'Name + date mention',
 typed_identity_topic_candidate:'Identifier + relevant topic',
 name_identity_topic_candidate:'Name + relevant topic',
 partial_subject_incident_candidate:'Partial identity / incident lead',
 identity_incident_topic_not_family_specific:'Incident context, different anomaly type',
 identity_title_context_review:'Title context only',
 identity_without_incident_context:'Identity only — not corroborated',
 identity_headline_only:'Headline only',
 identity_undated:'Identity, date unknown',
 identity_outside_window:'Identity outside time window',
 identity_event_date_outside_window:'Event outside time window',
 topic_date_context_only:'Topic/date context only',
 no_candidate_in_available_corpus:'No candidate in available sources',
 missing_identity_or_episode_date:'Missing identity or date'
};
const label=v=>statusNames[v]||human(v);
function Evidence({lead}) {
 return <article className="future-corr-evidence">
   <strong>{lead.url?<a href={lead.url} target="_blank" rel="noopener noreferrer">{lead.title||'Open source'}</a>:lead.title||'Source title unavailable'}</strong>
   <div>{human(lead.source)} · {lead.published?'Published '+lead.published.slice(0,10):'Publication date unknown'} · {lead.has_full_text?'Publisher text analysed':'Metadata / title only'}</div>
   <div>{label(lead.verdict)} · {lead.identity_basis==='typed'?'Identifier match':'Name match'} · {lead.matched_subjects}/{lead.subject_count} subjects</div>
   {lead.topics?.length>0&&<div>Topics: {lead.topics.map(human).join(', ')}</div>}
   {lead.date_mentions?.length>0&&<div>Date mentions (not verified incident dates): {lead.date_mentions.join(', ')}</div>}
 </article>;
}
export default function DocumentaryCorrelations({navigate}) {
 const [mode,setMode]=useState('near'),[family,setFamily]=useState(''),[outcome,setOutcome]=useState('');
 const [search,setSearch]=useState(''),[query,setQuery]=useState(''),[page,setPage]=useState(0),[nonce,setNonce]=useState(0);
 const [snapshot,setSnapshot]=useState({data:null,error:'',loading:true});
 const [expanded,setExpanded]=useState({});
 useEffect(()=>{
  let active=true, busy=false;
  async function load(){
   if(busy||document.visibilityState==='hidden')return;
   busy=true;
   setSnapshot(s=>({...s,loading:true}));
   try{
    const params=new URLSearchParams({mode,family,outcome,query,offset:String(page*LIMIT),limit:String(LIMIT)});
    const result=await fetchJson(resolveSiteApiBase(),'/api/v1/operator/ingestion/documentary-correlations?'+params,undefined,18000);
    if(!result?.summary?.generated_at||!Array.isArray(result.rows))throw new Error('Incomplete checkpoint');
    if(active)setSnapshot({data:result,error:'',loading:false});
   }catch(error){
    if(active)setSnapshot(s=>({data:[401,403].includes(error.status)?null:s.data,error:[401,403].includes(error.status)?'Sign in with an authorised Futures account to see these records.':'Worker checkpoint unavailable. Previously loaded results, if shown, are not current.',loading:false}));
   }finally{busy=false;}
  }
  setSnapshot({data:null,error:'',loading:true});
  load();
  const timer=window.setInterval(load,60000);
  document.addEventListener('visibilitychange',load);
  return ()=>{active=false;window.clearInterval(timer);document.removeEventListener('visibilitychange',load);};
 },[mode,family,outcome,query,page,nonce]);
 const data=snapshot.data, s=data?.summary;
 const stale=s?.generated_at&&Date.now()-Date.parse(s.generated_at)>15*60*1000;
 function change(setter,value){setter(value);setPage(0);setExpanded({});}
 return <section className="future-section future-corr" aria-label="External retrospective correlations" aria-busy={snapshot.loading}>
  <header className="future-corr-head"><div><span className="future-eyebrow">External documentary audit</span><h2>Retrospective correlations</h2><p>All checkpoint episodes, compared with external documents. A candidate is not a confirmed incident.</p></div><button type="button" className="future-corr-button" onClick={()=>setNonce(x=>x+1)} disabled={snapshot.loading}>Refresh</button></header>
  <div className="future-intelligence-freshness"><span>{s?'Archive '+s.archive_start+' → '+s.archive_end:'Awaiting worker checkpoint'}</span><small>{s?'Last completed comparison: '+new Date(s.generated_at).toLocaleString():'No verified update time'}{stale?' · Stale':''} · Auto-refresh every minute</small></div>
  {snapshot.error&&<p role="alert" className="future-inline-note">{snapshot.error} <button type="button" className="future-corr-button" onClick={()=>navigate('access')}>Account access</button></p>}
  {s&&<>
   <div className="future-intelligence-metrics future-corr-metrics">
    {[[s.episodes_compared,'Episodes compared'],[s.document_counts?.documents_compared,'External documents'],[s.episodes_with_any_identity_document,'Identity leads'],[s.episodes_with_near_identity_document,'Time-compatible candidates'],[s.confirmed,'Confirmed']].map(([value,name])=><article key={name} className="future-intelligence-metric"><span>{name}</span><strong>{count(value)}</strong></article>)}
   </div>
   <p className="future-inline-note">Publication-date proximity and an identity mention do not prove that the reported event is the same episode. The worker does not infer a confirmed case automatically.</p>
   <div className="future-corr-filters">
    <label>Scope<select value={mode} onChange={e=>change(setMode,e.target.value)}><option value="near">Time-compatible candidates</option><option value="identity">All identity leads</option><option value="all">All compared episodes</option></select></label>
    <label>Anomaly<select value={family} onChange={e=>change(setFamily,e.target.value)}><option value="">All anomaly types</option>{data.family_options.map(v=><option key={v} value={v}>{human(v)}</option>)}</select></label>
    <label>Review state<select value={outcome} onChange={e=>change(setOutcome,e.target.value)}><option value="">All states</option>{data.outcome_options.map(v=><option key={v} value={v}>{label(v)}</option>)}</select></label>
    <form onSubmit={e=>{e.preventDefault();change(setQuery,search.trim());}}><label>Search source or title<input value={search} maxLength={150} onChange={e=>setSearch(e.target.value)} placeholder="Publisher or article"/></label><button type="submit" className="future-corr-button">Search</button></form>
   </div>
   <div className="future-corr-scroll" tabIndex={0} aria-label="Correlation results table">
    <table className="future-corr-table"><thead><tr><th>SeaCommons episode</th><th>Anomaly</th><th>External result</th><th>Review status</th><th>Sources</th></tr></thead><tbody>
    {data.rows.map(row=>{
     const lead=row.evidence[0],open=!!expanded[row.episode_ref];
     return <React.Fragment key={row.episode_ref}><tr>
      <td><strong>{row.start_day||'Unknown date'}</strong>{row.end_day&&row.end_day!==row.start_day&&<small> to {row.end_day}</small>}<small>Ref {row.episode_ref}</small></td>
      <td>{human(row.family)}</td>
      <td>{lead?<>{lead.url?<a href={lead.url} target="_blank" rel="noopener noreferrer">{lead.title||'Open source'}</a>:lead.title}<small>{human(lead.source)} · {lead.published?'Published '+lead.published.slice(0,10):'Date unknown'}</small></>:<span className="future-corr-muted">{row.identity_documents?'No time-compatible source retained':'No identity-linked source'}</span>}</td>
      <td><span className={'future-corr-state'+(row.verdict.includes('candidate')?' is-candidate':'')}>{label(row.verdict)}</span></td>
      <td>{row.evidence.length?<button type="button" className="future-corr-button" aria-expanded={open} onClick={()=>setExpanded(old=>({...old,[row.episode_ref]:!open}))}>{open?'−':'+'} {count(row.near_documents)} details</button>:<span>{count(row.identity_documents)} identity</span>}</td>
     </tr>{open&&<tr className="future-corr-detail-row"><td colSpan={5}><div className="future-corr-details">{row.evidence.map((item,i)=><Evidence lead={item} key={i}/>)}{row.evidence_truncated&&<p>Showing up to 20 retained evidence documents for this episode.</p>}</div></td></tr>}</React.Fragment>;
    })}
    {!data.rows.length&&<tr><td colSpan={5}>No results match the current filters.</td></tr>}
    </tbody></table>
   </div>
   <footer className="future-corr-pagination"><span>{count(data.total)} matching episodes · {data.total?count(data.offset+1):'0'}–{count(Math.min(data.offset+data.rows.length,data.total))}</span><div><button className="future-corr-button" type="button" disabled={page===0||snapshot.loading} onClick={()=>{setPage(p=>Math.max(0,p-1));setExpanded({});}}>Previous</button><button className="future-corr-button" type="button" disabled={(page+1)*LIMIT>=data.total||snapshot.loading} onClick={()=>{setPage(p=>p+1);setExpanded({});}}>Next</button></div></footer>
  </>}
  {!s&&snapshot.loading&&<p role="status">Loading latest completed worker results…</p>}
 </section>;
}
