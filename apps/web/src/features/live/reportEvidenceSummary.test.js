import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reportEvidenceSummary } from '../../components/reportEvidenceSummary.js';

test('missing or cutoff-withheld assessment is unknown, not negative', () => {
  assert.deepEqual(reportEvidenceSummary(undefined), {
    verification: 'Not available',
    explanation: 'No recognized verification decision is available in this view.',
    corroboration: 'Not available',
    lineages: null,
  });
  assert.equal(reportEvidenceSummary(null).lineages, null);
});

test('lineage count is deduplicated and does not establish corroboration', () => {
  const summary = reportEvidenceSummary({
    verification_status: 'single_source_observed', corroborated: false,
    independence_groups: ['source-a', 'source-a', ' source-b ', '', null],
  });
  assert.equal(summary.lineages, 2);
  assert.equal(summary.corroboration, 'Not established');
  assert.equal(summary.verification, 'Single-source observation');
  assert.equal(reportEvidenceSummary({ independence_groups: [] }).lineages, 0);
});

test('conflicting flags cannot appear as independently corroborated', () => {
  for (const evidence of [
    { verification_status: 'multi_source_corroborated', corroborated: false },
    { verification_status: 'contested', corroborated: true },
    { evidence_state: 'contested', corroborated: true },
    { verification_status: 'unverified', corroborated: true },
  ]) {
    assert.equal(reportEvidenceSummary(evidence).corroboration, 'Review required');
    assert.equal(reportEvidenceSummary(evidence).verification, 'Conflicting assessment flags');
  }
});

test('explicit recorded corroboration is distinct from raw count', () => {
  const summary = reportEvidenceSummary({ verification_status: 'multi_source_corroborated', corroborated: true });
  assert.equal(summary.verification, 'Corroborated');
  assert.equal(summary.corroboration, 'Recorded');
  assert.equal(summary.lineages, null);
});

test('unknown verification codes and lineage identifiers are not surfaced by summary', () => {
  const summary = reportEvidenceSummary({ verification_status: 'internal-unknown', independence_groups: ['private-lineage'] });
  assert.equal(summary.verification, 'Not available');
  assert.equal(summary.lineages, 1);
  assert.doesNotMatch(JSON.stringify(summary), /internal-unknown|private-lineage/);
});

test('LIVE and PLAY use the shared presentation; PLAY hides current assessment at historical cutoff', () => {
  const read = (relative) => readFileSync(new URL(relative, import.meta.url), 'utf8');
  assert.match(read('../../components/ConePanel.jsx'), /<CaseReportOverview/);
  const play = read('../play/PlayTimeline.jsx');
  assert.match(play, /<CaseReportOverview/);
  assert.match(play, /evidence=\{globalState\.cutoff \? undefined :/);
  assert.match(read('../../components/ReportPanel.jsx'), /<ReportEvidenceOverview evidence=\{evidence\}/);
});
