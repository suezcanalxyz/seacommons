# Research evidence catalogue v1

Offline only. This module catalogues existing internal investigation exports,
normalizes timezone-aware timestamps, and prepares review-only candidate dossiers.
It does not fetch remote content, verify claims, infer coordinates or change live
incident state. Exact platform status IDs may link an archived text; exact shared
references across cases indicate duplicated evidence, not corroboration or incident
identity. A metadata digest identifies the archived reference and is NOT a hash of
the original remote article. Provider labels do not establish independent lineage.

The local research run on 2026-12-02 produced 23 candidate dossiers, 88 reference
records (84 X, 4 news), 88 normalized timestamps and zero verified exact recovered
text links. 68 recovered texts remain unmatched. A separate inventory contains 30
trade records, not merged into the investigation schema. No examples were admitted
to training or published. Source exports were verified unchanged after the run.
Internal output is stored in a private local directory with 0600 files. Never commit
actual source exports, candidates, identifiers or private operational data to GitHub.

Review queue: validate original source/content; establish lineage; link claims to
evidence and internal events only when supported; explicitly evaluate contradictions;
review privacy. Human approvals must precede training admission via the separate
learning-example gate. No time-only or embedding-only promotion.

Tests: seven synthetic unittest cases passed on the isolated VM. Full CI, lint,
security review and human approval remain required. Rollback: discard this branch;
no migrations or live service changes.
