export const STATUS = {
  historical_area_time_match: ['Area & time match','match'],
  partial_coverage_no_area_match: ['Partial collection','limited'],
  period_before_subject_archive: ['Before archive','limited'],
  identity_unresolved: ['Identity unresolved','review'],
  no_subject_archive: ['No subject archive','limited'],
  no_observations_in_window: ['No observation in window','limited'],
  observed_window_no_area_match: ['No area match','limited'],
  query_error: ['Check unavailable','review'],
};
export function validSource(value) {
  try { const u=new URL(value); return u.protocol==='https:' && !u.username && !u.password ? u.href : null; }
  catch { return null; }
}
export function normalizeDossiers(value) {
  if (value?.schema!=='seacommons-research-dossiers-v2' || !Array.isArray(value.rows) || value.rows.length>24) throw new Error('Unsupported or obsolete dossier snapshot; import the current sourced export');
  if (value.rows.some(row=>!row || typeof row.name!=='string' || !Object.hasOwn(STATUS,row.status) || !Array.isArray(row.window) || row.review!=='needs_review' || row.origin!=='not_established' || !validSource(row.source?.url))) throw new Error('Invalid research context');
  for(const key of ['episodes','intel_groups']){
    const items=value.documentary?.[key];
    if(!Array.isArray(items)||items.length>5000||items.some(r=>!r||typeof r.id!=='string'||r.status!=='candidate_only'||!Array.isArray(r.sources)||r.sources.length===0||r.sources.some(s=>!validSource(s?.url))))throw new Error('Invalid sourced candidate collection');
    if(new Set(items.map(r=>r.id)).size!==items.length)throw new Error('Duplicate candidate identity');
  }
  if(value.editorial!==undefined && (!Array.isArray(value.editorial)||value.editorial.length>100||value.editorial.some(r=>!r||typeof r.id!=='string'||typeof r.title!=='string'||typeof r.date!=='string'||!['coverage_review','documented_report','typed_identity_lead'].includes(r.status)||!Array.isArray(r.sources)||!r.sources.length||r.sources.some(s=>!validSource(s.url))||!Array.isArray(r.metrics))))throw new Error('Invalid curated evidence selection');
  return value;
}
export function filterDossiers(rows,query,filter) {
  const q=query.trim().toLowerCase();
  return rows.filter(r=>(!q || [r.name,r.area,r.source?.kind].some(v=>String(v||'').toLowerCase().includes(q))) &&
    (filter==='all' || (filter==='match' ? r.status==='historical_area_time_match' : STATUS[r.status]?.[1]===filter)));
}
export function metric(layer,key) {
  if (!layer || ['outside_checkpoint','identity_unresolved','unavailable'].includes(layer.status)) return '—';
  return Number.isInteger(layer[key]) ? new Intl.NumberFormat('en-GB').format(layer[key]) : '—';
}
export const coverageLabel = value => ({window_in_checkpoint:'Window in checkpoint',partial_checkpoint:'Partial coverage',outside_checkpoint:'Outside checkpoint',identity_unresolved:'Identity unresolved',unavailable:'Unavailable'})[value] || 'Unavailable';
export function toCsv(rows) {
  const escape=v=>'"'+String(v??'').replace(/^[=+\-@\t\r]/,"'$&").replaceAll('"','""')+'"';
  const lines=[['Context','Area','Status','AIS timestamps','Intel records','Intel coverage','Episodes','Episode coverage','Review','External source','Cargo origin']];
  for (const r of rows) lines.push([r.name,r.area,STATUS[r.status][0],r.ais?.distinct_observation_timestamps??'',metric(r.intel,'records'),coverageLabel(r.intel?.status),metric(r.episodes,'episodes'),coverageLabel(r.episodes?.status),'Needs review',validSource(r.source?.url)||'','Not established']);
  return '\uFEFF'+lines.map(x=>x.map(escape).join(',')).join('\r\n');
}
