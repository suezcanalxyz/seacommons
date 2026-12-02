# Cross-modal evidence quality audit — 2026-12-02

Research-only. This additive module uses canonical public-safe projections and
retrospective samples. It does not change the radio decoder, AIS fusion,
satellite acquisition, incident lifecycle, publication, or production storage.
The timestamp regression helper is offline only; it is not wired into the live
radio association. Its frozen cutoff is explicit, so future points are not
silently included in a replay. Nearest time alone does not establish a match.

## Real baseline

- API runtime reported revision b919248166c3, AIS legacy/live and radio degraded.
- Radio mesh: 174 validated and persisted DSC messages since process start;
  zero strong AIS correlations and zero linked investigations.
- Latest bounded sample of 200 historical DSC records: 181 unknown category,
  18 safety, one routine; 80 syntactically valid nine-digit MMSIs; 200 aware
  reception/observation timestamps; zero valid coordinate pairs. 101 unmatched
  associations, 99 absent. No positional correlation prerequisites met.
- Extended field check: 198 individual station calls, one all-ships call,
  one geographic-area group call. Sender and recipient role fields, distress
  time, nature, position, telecommand and end-of-sequence were absent from the
  sampled public projection. Their absence is not proof of decoder corruption:
  some fields are optional by message format; the bridge also omits several
  fields represented by its decoder object.
- First maritime PLAY page of 200: 18 satellite flags; 13 historical flagged
  cases eligible for bounded review. Four historical timelines had 315 satellite
  entries (89 conflict, 21 unmatched candidates, 2 strong, 203 no association
  status). A later page refresh returned a different sample: 15 flags, 8
  historical cases, 4 examined, 357 entries (66 conflict, 1 strong, 290 no
  association status). These are separate changing catalog snapshots, not
  additive counts. The second sample was saved as a private review queue.
- No scene or detected object was inspected at pixel level; a provider-declared
  strong association is not independent identity proof. No new links confirmed.

## Precision work order

1. Reconcile deployed revision with main and the decoder bridge. Validate
   decoder message formats and expected field completeness; preserve sender,
   recipient, position provenance and original event timestamp only when
   actually decoded. Do not repair short MMSIs by padding or inference.
   Distinguish structured frames from incident evidence and retransmissions.
2. Replace latest-fix selection only after isolated replay tests with known
   event time, clock uncertainty, invalid timestamps, multiple candidates,
   shared lineage and no-look-ahead controls. Preserve identity-only and
   unmatched observations; do not lower existing thresholds to inflate matches.
3. Satellite: distinguish scene coverage from actual detections, use real
   acquisition timestamps, original assets, scene quality and resolution.
   Never substitute discovery time for a missing acquisition time when
   assessing correspondence. Provider identity may itself use AIS.
4. Review the existing historical dossier links through canonical evidence
   packets and contradiction records. Keep independent and derived evidence
   separate. Retain uncertainty, missing evidence and alternate explanations.
   Do not expose sensitive live locations or produce targeting enrichment.
5. Freeze a historical corpus with independently reviewed positives, hard
   negatives, unmatched/unknown examples and time-separated validation.
   Measure precision/recall only where labels are available.

## Verification

Eight synthetic unittest tests passed on the VM. The aggregate audit ran against
the real API and produced a private summary and review queue for four historical
dossiers. Source exports were not committed. All three live production services
remained active. No database writes, receiver configuration or production
deployment. Full CI, security review and human approval outstanding.

Rollback: discard this additive research branch. No production dependencies.
