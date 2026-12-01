# Shadow archive exchange — research-only rollout

Status: prototype, disabled by default; no production deployment authorized.

## Boundaries

Keep the existing canonical AIS ingest, durable spool, PostgreSQL, public
projection and edge publisher unchanged. The new exchange is copy-only,
uses the existing vessel_tracks_v1 row schema, and is not an authoritative
archive or a substitute for the canonical retention policy. The local journal
is a transport receipt/cache queue, not a second operational job database.
Do not enable _RETENTION_RELEASE_AUTHORIZED.

Cloudflare Tunnel health is transport health only. It does not imply a
private route, service authorization, or working application. Do not expose
PostgreSQL, Redis, Ollama or administrative ports publicly. Each worker must
have a separate revocable identity, workspace authorization and read-only
credentials scoped to approved objects. Never reuse live database credentials
on research nodes. Validate private object-store configuration and source
licensing/retention terms before copying operational data.

## Staged operation

1. Obtain fresh read-only disk, DB-table, spool and feed-freshness metrics.
   If a metric is unknown, the exporter remains paused.
2. Run the existing tests in CI, full lint/type checks and an isolated
   PostgreSQL + private object-store integration test; validate replay and
   concurrency. No production schema bootstrap from an exchange process.
3. On staging only, call read_window(engine, first, last) using SELECT-only
   credentials, followed by export_copy(rows, object_store). Each explicitly
   chosen ID interval is at most 2,000 IDs. Empty intervals are not exported.
   No cursor is declared complete from the largest ID; reconcile overlapping
   ranges, gaps, late commits and original source counts before any archive
   completeness claim. A receipt is returned only after PUT + GET + SHA256.
4. On an authorized research node use ImportJournal at a private persistent
   absolute path. Enqueue only verified manifest keys assigned by an
   authorized operator. Call run_one with a read-only object-store adapter
   and private cache path. Interrupted leases become available for retry;
   five failed attempts require review. Verify receipts before consuming
   data. No database or incident-state writes are performed.
5. For a live shadow canary, require human review, stable freshness and
   readiness, disk headroom, private data governance, and confirmed capacity.
   Start at one bounded batch per five minutes; pause immediately when
   readiness, feed freshness, p95 latency or disk headroom crosses the
   agreed baseline. Do not make a live ingestion request wait for upload.
   Suggested initial gate: >=10 GiB VM free disk, >=2 GiB available memory;
   treat these as proposed thresholds to be tuned with production metrics.
6. Only after a validated restore drill and approved retention policy may
   a separate reviewed change consider deleting canonical rows. A SQL DELETE
   does not itself return filesystem space; plan storage reclamation
   separately. Never run VACUUM FULL on a disk-starved production host.

## Target control plane (not implemented)

A persistent authorized registry advertises node heartbeat, capabilities,
free disk, workspace scope and transport readiness. It assigns research
manifest keys to available nodes. Offline nodes leave work queued. Separate
the transfer queue from live drift jobs; don't let the legacy generic job
claimer consume unknown job types. Use stable IDs and fenced leases;
publish only verified receipts and derived research outputs. Keep evidence
private and all incident lifecycle/publication changes behind existing gates.

The prototype does not implement a remote scheduler, cross-node manifest
publication or R2 credentials/ACLs. It has no production config changes.
A Windows synthetic test covers copy/hash/cache/retry/restart; it is not
evidence of live PostgreSQL/R2 throughput or actual data migration.

## Rollback

Do not deploy the prototype until the staging gates are met. To stop a
future research canary, disable only its exporter/importer; the Live API,
ingest, publisher and database stay running. Preserve source evidence and
verified receipts. Do not remove any original archive or backup.
