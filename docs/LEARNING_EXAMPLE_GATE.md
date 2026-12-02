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
