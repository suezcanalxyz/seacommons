# Research learning example admission v1

Offline research only. No live ingestion, publication, lifecycle or retention changes.

The example gate is deliberately separate from operational classifiers. A candidate
must have explicit reviewed/redacted text, a stable incident group, canonical source
lineage, evidence IDs, evidence checksums and timezone-aware timestamps. Positive
examples require two independently reviewed lineages. This conservative training
rule must not be used to delay operational emergency triage. A hard negative is a
reviewed non-incident example, not merely an unconfirmed event.

The caller must supply a trusted human approval manifest mapping example IDs to the
SHA256 of the entire reviewed candidate. Never generate this manifest from candidate
flags, untrusted files, an LLM, or the legacy is_incident field. A changed example
requires a new review. The gate checks metadata syntax and approval consistency;
it cannot verify source authenticity, evidence bytes, redaction quality, or reviewer
identity by itself. Those must be verified before producing the approval manifest.

Group exact normalized text, evidence IDs/hashes and incident groups transitively
before splitting. Conflicting duplicate labels and duplicate IDs go to review.
The split is deterministic for a frozen manifest, not stable across arbitrary dataset
growth. Freeze each release, verify temporal holdout and semantic near-duplicates,
measure class balance, and preserve the independent evaluation corpus before training.
The manifest deliberately never marks a dataset ready for training.

Initial local audit (2026-12-02): 23 internal legacy dossiers, 88 evidence entries,
all 23 needs_review. No labels imported as ground truth. The legacy schema lacks
a trusted approval manifest. Raw dossiers and evidence were not copied or committed.

Tests: 12 synthetic unittest cases passed on the Windows research node. Full CI,
lint, security review and human approval remain required before merging. No model
weights or production code paths modified.

Rollback: discard this research branch or revert its additive files. No migrations,
services or production dependencies.


## Sequence / PLAY research milestone — 2026-12-02

Goal: a curated retrospective document collection of closed cases, with explicit
human review, redaction, source provenance and counter-evidence. This offline
learning gate does not grant publication permission; an independent publication
review must verify scope and privacy. No live tracking, automatic case
association, public location enrichment, or automated promotion is in scope.

The two-node sequence should consume versioned evidence metadata and immutable
review exports, not generate its own approvals. VM: lightweight aggregate
quality checks and retention. PC: bounded offline model evaluation on admitted
redacted examples, with resource and battery gates. A failed or unavailable
stage preserves the preceding artifact and records its reason. No auto-deploy.
News items are documents, not votes; distinguish publication date from event
date, group republished claims, record corrections, and invalidate approvals
when evidence changes.

Current measured readiness: the frozen archive has 4,112 verified parts and
41,106,622 records; the recent increment is not yet a merged raw dataset.
The aggregate audit had 7,768 hypotheses, 32 corroborated-stage records, and
zero explicit reviews. These counts do not establish case accuracy. The
retrospective document pilot contains seven source records across two historic
cases outside the verified archive interval; no database matches or independently
reviewed labels were created. The statistical ingestion quality model is not a
case classifier. Do not treat expired cases as negatives or synthetic faults as
real-world accuracy.

The existing full CI runs pytest. Five additional regression tests (17 total)
were executed successfully in an isolated VM directory: revised evidence
invalidates approval, expired labels are rejected, legacy verification claims
do not establish independent review, timestamps/source metadata are required,
and unresolved counter-evidence blocks admission. Remote CI and human review
remain outstanding. A future release needs a frozen independently reviewed
benchmark, a redaction and publication audit, and explicit release approval.
