import React from 'react';
import snapshot from './archiveReviewSnapshot.json';

const count = (value) => value == null ? 'Not established' : Number(value).toLocaleString('en-GB');
const label = (value) => String(value || 'Not established').replaceAll('_', ' ');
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
      <p>Only public historical civil-safety reports. An event account does not establish an association with internal observations. SeaCommons reporting, detection time and external event date are separate. Unverified publication fields do not mean no report exists. Repeated reports may share one originating source.</p>
      <Table headers={['Case','External event date','What SeaCommons reported','SeaCommons report date (UTC)','SeaCommons detection','Original classification','External evidence','Sources','Review outcome']} rows={d.cases.map((c)=>({key:c.case+':'+c.event_date,values:[
        c.case,c.event_date,
        <>{c.seacommons_report?.summary || 'Not verified'}<p>{label(c.seacommons_report?.status)}</p>{c.seacommons_report?.publication_url && <a href={c.seacommons_report.publication_url} target="_blank" rel="noopener noreferrer">Publication</a>}<p>{c.seacommons_report?.review_note}</p></>,
        c.seacommons_report?.reported_at || 'Not established',c.seacommons_detection_date||'Not established',c.original_seacommons_classification||'Not established',
        <>{c.public_event_summary}<p>{c.review_basis}</p></>,
        <>{c.sources.map(s=><p key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.publisher}</a> ({label(s.access)})</p>)}</>,
        <>{label(c.documentary_status)}<p>Independent confirmation: {label(c.independent_confirmation)}</p><p>Classification: {label(c.classification_outcome)}</p></>
      ]}))}/>
    </section>
    <section className="future-section">
      <h2>Classification performance</h2>
      <Table headers={['True positive','False positive','True negative','False negative']} rows={[{key:'adjudication',values:['TP','FP','TN','FN'].map(k=>count(d.adjudication[k]))}]}/>
      <p>No independently adjudicated reference population has been established. Missing evidence is not a negative result.</p>
    </section>
  </>;
}
