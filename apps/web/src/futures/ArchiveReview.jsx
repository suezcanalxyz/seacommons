import React from 'react';
import snapshot from './archiveReviewSnapshot.json';

const count = (value) => value == null ? 'Not established' : Number(value).toLocaleString('en-GB');
const label = (value) => String(value || 'Not established').replaceAll('_', ' ');
function formatLead(minutes) {
  const magnitude = Math.abs(Math.round(minutes));
  return (minutes > 0 ? '+' : minutes < 0 ? '−' : '') + Math.floor(magnitude / 60) + ' h ' + magnitude % 60 + ' min';
}
const tableStyle = { width: '100%', borderCollapse: 'collapse', minWidth: 720, textAlign: 'left', fontSize: 13 };
const cell = { padding: '12px 10px', verticalAlign: 'top', borderBottom: '1px solid var(--f-line)' };
function Table({ headers, rows }) {
  return <div style={{ overflowX: 'auto' }}><table style={tableStyle}>
    <thead><tr>{headers.map((header) => <th scope="col" style={cell} key={header}>{header}</th>)}</tr></thead>
    <tbody>{rows.map(({ key, values }) => <tr key={key}>{values.map((value, i) => <td style={cell} key={headers[i]}>{value}</td>)}</tr>)}</tbody>
  </table></div>;
}
export default function ArchiveReview() {
  const d = snapshot;
  return <>
    <section className="future-page-head">
      <span className="future-eyebrow">Intelligence / Retrospective research</span>
      <h1>Archive review.</h1>
      <p>Historical data coverage and public documentary review. A dated snapshot, not a live feed or an automated incident-matching result.</p>
      <p>Snapshot: {new Date(d.generated_at).toLocaleString('en-GB', { timeZone: 'UTC' })} UTC. Documentary review: {d.documentary_review_date}.</p>
    </section>
    <section className="future-section">
      <h2>Coverage</h2>
      <Table headers={['Measure','Count','Meaning']} rows={[
        {key:'ais',values:['AIS records',count(d.structural_scan.vessel_tracks?.rows),'Structural scan at the original checkpoint boundary']},
        {key:'source',values:['Source observations',count(d.structural_scan.source_observations?.rows),'Structural scan at the original checkpoint boundary']},
        {key:'episodes',values:['Internal episodes',count(d.episode_total),'Existing archive classifications; not validated incidents']},
        {key:'documents',values:['Distinct documentary URLs',count(d.distinct_urls),'Bibliographic records, not independent confirmations']}
      ]}/>
      <h3>External discovery</h3>
      <Table headers={['Catalog','State','Query windows','Successful pages']} rows={d.query_coverage.map((q)=>({key:q.catalog+':'+q.state,values:[q.catalog,label(q.state),count(q.query_windows),count(q.successful_pages)]}))}/>
    </section>
    <section className="future-section">
      <h2>Documentary case review</h2>
      <p>Historical public civil-safety cases, sorted by event date. Dates are UTC where an exact time is available. External reporting, SeaCommons reporting, and independently adjudicated results are distinct.</p>
      <p className="future-factual-note">Detection lead time is shown only when the comparison has been verified. A positive value means earlier than external publication; a negative value means later. An unknown time is not zero.</p>
      <Table headers={['Case / event date','SeaCommons report & timing','External report & timing','Detection lead time','Validation']} rows={d.cases.map((c)=>({key:c.case+':'+c.event_date,values:[
        <><strong>{c.case}</strong><p><time dateTime={c.event_date}>{c.event_date}</time></p></>,
        <><strong>{c.seacommons_report?.summary || 'Report not verified'}</strong><p>Reported: {c.seacommons_report?.reported_at || 'Unknown'}</p><p>Detection: {c.seacommons_detection_date||'Unknown'}</p><p>Classification: {c.original_seacommons_classification||'Unknown'}</p>{c.seacommons_report?.publication_url && <a href={c.seacommons_report.publication_url} target="_blank" rel="noopener noreferrer">Publication</a>}</>,
        <><strong>{c.public_event_summary}</strong><p>News published: {c.external_publication_at || 'Unknown'}</p><details><summary>Sources ({c.sources.length})</summary>{c.sources.map(s=><p key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.publisher}</a> ({label(s.access)})</p>)}<p>{c.review_basis}</p></details></>,
        <><strong>{c.lead_time_status === 'verified' && Number.isFinite(c.detection_lead_time_minutes) ? formatLead(c.detection_lead_time_minutes) : 'Not established'}</strong><p>{c.lead_time_status === 'verified' && Number.isFinite(c.detection_lead_time_minutes) ? 'Reviewed comparison' : 'Insufficient verified evidence'}</p></>,
        <><strong>{label(c.classification_outcome)}</strong><p>Validated: {c.validation_at || 'Not established'}</p><details><summary>Evidence status</summary><p>{label(c.documentary_status)}</p><p>Independent confirmation: {label(c.independent_confirmation)}</p><p>{c.seacommons_report?.review_note}</p></details></>
      ]}))}/>
    </section>
    <section className="future-section">
      <h2>Classification performance</h2>
      <Table headers={['True positive','False positive','True negative','False negative']} rows={[{key:'adjudication',values:['TP','FP','TN','FN'].map(k=>count(d.adjudication[k]))}]}/>
      <p>No independently adjudicated reference population has been established. Missing evidence is not a negative result.</p>
    </section>
  </>;
}
