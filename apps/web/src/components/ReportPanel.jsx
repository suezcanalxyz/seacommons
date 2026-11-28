import React from 'react';
import { reportEvidenceSummary } from './reportEvidenceSummary.js';
import './reportPanel.css';

export function ReportRow({ label, value, color, mono }) {
  return (
    <div className="cone-row">
      <span>{label}</span>
      <strong style={color ? { color } : mono ? { fontFamily: 'monospace', fontSize: 10 } : {}}>
        {value ?? '—'}
      </strong>
    </div>
  );
}

export function ReportPanelHeader({ kicker, title, onClose, children }) {
  return (
    <div className="cone-panel-header report-panel-header">
      <div>
        <span className="section-kicker">{kicker}</span>
        <strong>{title}</strong>
      </div>
      {children}
      <button className="cone-close-btn" type="button" aria-label="Close report" onClick={onClose}>×</button>
    </div>
  );
}

function EvidenceIcon({ kind }) {
  const paths = {
    verification: <><path d="M12 3 4 6v6c0 4 3 7 8 9 5-2 8-5 8-9V6z" /><path d="m9 12 2 2 4-4" /></>,
    corroboration: <><circle cx="8" cy="12" r="4" /><circle cx="16" cy="12" r="4" /></>,
    lineages: <><rect x="9" y="3" width="6" height="5" rx="1" /><rect x="3" y="16" width="6" height="5" rx="1" /><rect x="15" y="16" width="6" height="5" rx="1" /><path d="M12 8v4m-6 4v-4h12v4" /></>,
  };
  return <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">{paths[kind]}</svg>;
}

export function ReportEvidenceOverview({ evidence }) {
  const summary = reportEvidenceSummary(evidence);
  return (
    <section className="sc-report-evidence" aria-label="Evidence assessment">
      <h3>Evidence assessment</h3>
      <dl className="sc-report-evidence__grid">
        <div><dt><EvidenceIcon kind="verification" /> Verification</dt><dd>{summary.verification}</dd></div>
        <div><dt><EvidenceIcon kind="corroboration" /> Independent corroboration</dt><dd>{summary.corroboration}</dd></div>
        <div><dt><EvidenceIcon kind="lineages" /> Recorded lineages</dt><dd>{summary.lineages ?? 'Not available'}</dd></div>
      </dl>
      <p>{summary.explanation} Lineage count is documentation, not a confidence score.</p>
    </section>
  );
}

export function CaseReportOverview({ title, summary, category, color, event, status, evidence = {}, children }) {
  return (
    <>
      <div className="intel-report-title">
        <span style={{ background: color }} />
        <strong>{title}</strong>
      </div>
      {summary && (
        <p className="intel-report-summary">{summary}</p>
      )}
      <ReportRow label="Category" value={category} color={color} />
      <ReportRow label="Event" value={event} />
      <ReportRow label="Status" value={status} color={color} />
      <ReportEvidenceOverview evidence={evidence} />
      {children}
    </>
  );
}
