// Presentation only: consume the already-authorized dossier projection.
// Never infer corroboration from the number of observations or source groups.
const verification = {
  multi_source_corroborated: ['Corroborated', 'The assessment records independent corroboration.'],
  single_source_observed: ['Single-source observation', 'An observation is recorded; independent corroboration is not established.'],
  contested: ['Conflicting evidence', 'The assessment contains unresolved disagreement.'],
  unverified: ['Unverified', 'The evidence has not been independently verified.'],
  pending: ['Pending review', 'A verification decision is not yet available.'],
};

export function reportEvidenceSummary(evidence) {
  const e = evidence && typeof evidence === 'object' ? evidence : {};
  const state = typeof e.verification_status === 'string' ? e.verification_status : '';
  const contested = state === 'contested' || e.evidence_state === 'contested';
  const inconsistent = (e.corroborated === false && state === 'multi_source_corroborated')
    || (e.corroborated === true && (contested || state === 'single_source_observed' || state === 'unverified'));
  const verificationInfo = inconsistent
    ? ['Conflicting assessment flags', 'The recorded verification and corroboration flags disagree; review is required.']
    : contested ? verification.contested
      : Object.hasOwn(verification, state) ? verification[state]
        : ['Not available', 'No recognized verification decision is available in this view.'];
  const groups = Array.isArray(e.independence_groups)
    ? new Set(e.independence_groups.filter((v) => typeof v === 'string' && v.trim()).map((v) => v.trim())).size
    : null;
  const corroboration = inconsistent || contested ? 'Review required'
    : e.corroborated === true ? 'Recorded'
      : e.corroborated === false ? 'Not established' : 'Not available';
  return {
    verification: verificationInfo[0],
    explanation: verificationInfo[1],
    corroboration,
    lineages: groups,
  };
}
