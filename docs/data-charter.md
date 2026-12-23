# Developer Lens data charter

Version: **1.2.0**

Architecture: [`DEVELOPER_LENS_V2_ARCHITECTURE.md`](./DEVELOPER_LENS_V2_ARCHITECTURE.md)

Authority: G1 and G2 are approved 2026-08-03; standing G3 authorization is granted for Actions,
deployments, dependencies, Dependabot/code-scanning security aggregates, Projects, ownership, and
source structure within the capability matrix. G4 is approved 2026-08-04 only for the bounded
OpenAI `gpt-5.6-luna` contract below. These decisions authorize bounded implementation, not
automatic runtime activation, credential changes, external writes, or publication of private
output.

Development posture: the owner selected a demo-first D1-D3 lane on 2026-08-03. This charter gates
real/private data and later distribution; it does not block invented C0 fixtures or local synthetic
demo work. D3 is complete; hardening that is not part of the irreversible floor remains tracked in
[`POST_DEMO_HARDENING.md`](./POST_DEMO_HARDENING.md) and advances only as selected bounded work.

## Product boundary

Developer Lens is a local-first system-retrospective product. Its analytical subjects are
repositories, workflows, queues, releases, dependencies, and opaque modules—not people.
Deterministic local processing is the complete baseline product.

The product must never produce productivity, performance, effort, attendance, hours-worked,
availability, diligence, quality, worth, personality, sentiment, named bus-factor,
collaborator-surveillance, or individual-output metrics. Contributor and reviewer identity is not
an analysis target. Verified owner email may be compared ephemerally and emits only `is_self`.

Private repository metadata remains private even when the same repository is public on GitHub.
Repository names live only in an isolated local identity boundary; analytical and exported records
use installation- or pack-scoped aliases. Missing, refused, restricted, truncated, stale, failed,
deleted, or censored evidence is never converted to zero activity.

## Field classes

| Class | Meaning | Examples | Allowed lifetime and boundary |
|---|---|---|---|
| C0 | Invented synthetic public data | Allowlisted demo identities and repositories | May be tracked and published through the synthetic-only schema |
| C1 | Low-identifiability aggregates | Counts, distributions, coverage states, controlled enums | 36 rolling months; exportable only after suppression and schema validation |
| C2 | Local identifiers and provenance | Provider IDs, OIDs, exact source timestamps, local alias links | 13 months; local-only or remapped to pack-scoped aliases |
| C3 | High-sensitivity isolated metadata | Workflow, dependency, security, project, team, or module aliases | 90 days; isolated and excluded from ordinary exports |
| C4 | Ephemeral source-derived bytes | Subjects, paths, manifests, workflow YAML, CODEOWNERS, source AST | Process/worker lifetime only; never persisted, logged, or exported |
| X | Prohibited | Tokens, secrets, code, diffs, bodies, comments, logs, artifact/cache contents, binaries | Rejected before every sink |

The C1/C2/C3 periods are active owner policy under G2. Before the first real migration, create one
timestamped application-controlled backup, import atomically and idempotently into a new SQLite
target while leaving old JSON untouched, validate integrity/replay/rollback, and retain the old
JSON plus migration backup for a seven-day grace period after a successful report. Remove both
through application-controlled cleanup after the grace period. On failure, keep the old JSON and
return readers to it. Pseudonymous identifiers are not anonymous.

The selected-reader receipt is also published as one local C2 rollback marker,
`migration-selection-v1.json`. It contains only opaque artifact/source IDs, the exact success and
grace timestamps, task/key fingerprints, and integrity bindings; it contains no names, paths, or
prose. Publication is reconstructed only from the exact committed selected-store receipt and is
durably fail-closed. The marker survives seven-day cleanup of the old JSON and migration backup so
their absence can never re-authorize legacy fallback. It remains local, is never exported, and is
removed no later than the C2 13-month boundary or deletion of the whole task root.

Each selected task also owns one local content-free C1 revocation replay family. Its anchor,
mandatory atomic tail head, and immutable entries contain only opaque scope/subject/operation IDs,
the controlled capability code, ISO-week grain, keyed task/selection bindings, and integrity hashes.
They contain no raw task ID, repository/source name or alias, path, prose, exact timestamp, or
observed value. The head commits the expected final sequence and digest; an entry and its advanced
head are durable before its deletion transaction. Selected reads and restore verify that exact tail
and prove every entry applied before serving data. A single-use runtime grant initializes an empty
`initializing` family inside the pending receipt transaction; after that transaction commits, the
head is durably advanced to `committed` before selection-proof publication or service. Only an
empty `initializing` family may resume a rolled-back first attempt. A `committed` family cannot mint
a new receipt after the shorter C2 receipt lifetime. A missing, truncated, foreign, non-canonical,
or unapplied family fails closed and never authorizes legacy fallback. The family survives seven-day
cleanup so an older signed backup cannot resurrect revoked data, remains local and unexported, and
is removed no later than the C1 36-month boundary or deletion of the whole task root.

## Sink contract

Every sink accepts a purpose-built strict schema. Unknown fields, field classes, capabilities,
coverage states, schema versions, and export classifications fail closed.

| Sink | Allowed contract | Required denial |
|---|---|---|
| Persistence | Typed C1/C2 tables and separately authorized C3 tables | C0 unless explicitly synthetic; all C4/X; provider response blobs; unclassified fields |
| Logs/errors | Stable codes and bounded numeric metadata | Names, paths, arguments, bodies, exception causes, source strings, all C2/C3/C4/X values |
| Local API | Resource-specific presentation schemas; C0/C1 and explicitly permitted local C2 | Generic records/files, C3 without endpoint consent, C4/X, unknown fields |
| Frontend | `PresentationView` only | Canonical/source records and any private field not required by the view |
| Export | Pre-redacted `ExportView`, pack-scoped IDs, manifest allowlist | Identity vault, raw IDs/OIDs, private paths, operational cursors, C4/X |
| Model | A compact C1 bundle of controlled feature/limitation/coverage codes, bounded numeric values and UTC windows, and request-scoped evidence IDs | Source prose, names, repository IDs or aliases, URLs, titles, labels, paths, bodies, comments, review text, dependencies, security details, tools, and C2/C3/C4/X |
| Public Pages | C0 constructors and the public-only schema | Every private schema/capability/table and all non-synthetic identifiers |
| Visitor's own log (`your-log.html`; owner decisions 2026-12-23 for the page and for the clip, constitution §6 item 7) | Commit dates and file paths the visitor opens in their own tab, as C4 in that tab's memory; folder names and weekly counts drawn on their screen; a clip of that map saved to their own device by their own click, with numbered weeks, and folder names they were shown and can replace | Every request, storage, address, log, usage or error event, and any other export; markup built from the file |

No runtime may serialize an upstream object wholesale. Classification is attached to registered
fields, not supplied by an untrusted caller. A field absent from the registry is prohibited.

Clarification (2026-08-04, non-weakening): an analysis pack is an `ExportView`. When the in-app
Query Lab reads a user-selected pack, the frontend row above still binds — browser code may query
only generated, registry-allowlisted `PresentationView` relations projected at pack build
(`PackPresentationView`), never arbitrary pack fact/feature tables. Raw pack SQL remains an
external expert workflow over the user's own exported artifact, outside the application's sinks.
The current builder writes only to a caller-selected directory, so its immutable `COMPLETE` output
is a user-directed export that Developer Lens cannot recall. A future app-owned pack must first use
the confined artifact catalogue and bind every owning scope before it may become `COMPLETE`.

### G4 OpenAI/Luna provider boundary

The owner approved this exact external boundary on 2026-08-04. Any broader provider, model, API,
payload class, hosted tool, retention posture, or automated schedule is a new owner decision.

- **Provider and route:** OpenAI only, model ID `gpt-5.6-luna`, one synchronous standard-tier
  `POST https://api.openai.com/v1/responses` request, and `store: false`. Conversation IDs,
  `previous_response_id`, background mode, streaming, Batch, Realtime, web/file search, Files,
  vector stores, embeddings, MCP, code interpreter, hosted shell, skills, and every other tool are
  outside the initial boundary.
- **Credential:** read only `Llm__OpenAi__ApiKey` from the process environment at call time. Reject
  a missing/blank value. Never print, persist, hash, return, or include it in errors, task cards,
  payloads, telemetry, tests, fixtures, screenshots, or tracked files; do not fall back to another
  environment-variable name.
- **Payload:** fixed local instructions plus a schema-validated, user-reviewable compact C1 evidence
  bundle. It may contain only schema/prompt revisions, request-scoped opaque evidence IDs,
  registered feature/coverage/limitation codes, controlled units/enums, bounded numeric values,
  counts, and bounded UTC intervals. C2/C3/C4/X and every denied Model-sink field above reject the
  whole request before the credential or network transport is used.
- **Local retrieval / RAG:** retrieval occurs locally over explicitly selected C1 analysis-pack
  facts. A deterministic or local-only index may rank the smallest relevant evidence set; its
  entries inherit source retention and deletion. No repository/source bytes are embedded or sent,
  and no hosted file, vector-store, embedding, retrieval, or web-search object is created.
- **Output:** require a strict structured schema containing hypotheses, counter-hypotheses or
  abstentions, controlled statement/limitation codes, confidence bands, and only evidence IDs that
  appeared in the request. Unknown IDs, unknown fields, free-form source citations, actions, tools,
  unsupported recommendations, or schema violations reject the entire response. Model output is
  always a C1 hypothesis, never an observed fact, and reaches no API, frontend, export, or public
  sink before local validation and a purpose-built presentation mapping.
- **Provider data handling:** OpenAI's published [API data controls](https://developers.openai.com/api/docs/guides/your-data)
  say API content is not used to train models unless the customer opts in. Under the ordinary
  non-ZDR posture approved here, abuse-monitoring logs may include prompts/responses by default for
  up to 30 days (with documented legal and service-protection exceptions), and encrypted prompt-
  cache application state may remain on GPU-local storage for up to 24 hours even with
  `store: false`. `store: false` prevents the ordinary 30-day Responses application state; it is
  not a Zero Data Retention claim. Revalidate these terms before every runtime task.
- **Spend and failure:** every activation card fixes one request maximum, no automatic retry,
  `max_output_tokens <= 2,000`, input UTF-8 bytes `<= 16,000` as a conservative token ceiling, and
  an estimated price ceiling of USD 0.01. Revalidate the official
  [model](https://developers.openai.com/api/docs/models/gpt-5.6-luna) and
  [pricing](https://developers.openai.com/api/docs/pricing) pages before the request. A changed
  model/price/term, estimated over-budget request, timeout, rate limit, provider error, or malformed
  response stops without retry; provider response bodies are discarded from error reporting.
- **Local state and deletion:** the initial runtime keeps prompt, response, and numeric usage in
  process memory only and creates no request/response cache or telemetry. A later reviewed task may
  retain only validated C1 output under the existing C1 lifetime. Revocation deletes every local
  retrieval index, output, receipt, and descendant, but Developer Lens cannot recall provider abuse
  logs, prompt-cache state, user-copied output, or other provider-held copies.

G4 approval does not flip the capability registry. `cap.external.model` remains
`never_authorized` until a bounded activation card, invented payload/output canaries, injected
transport tests, review, and the exact hosted gate prove the implementation. No live request is an
authority-documentation step.

## Consent, refusal, and deletion

Capabilities are individually registered with purpose, retained minimum, class ceiling, consent
gate, proposed retention, deletion cascade, and refusal behavior. The authoritative inventory is
[`source-capability-matrix.md`](./source-capability-matrix.md).

Refusal prevents discovery and collection for that capability. Revocation stops collection and
deletes source observations, dependent facts/features, graph projections, caches, model outputs,
and application-controlled packs/backups, leaving only a content-free tombstone. Developer Lens
must disclose that it cannot recall user-copied exports, provider-held copies, filesystem snapshots,
or guarantee physical-media erasure.

For a selected migrated task, the content-free revocation replay family is that durable tombstone
authority across stale local filesystem snapshots. It carries no source content and is not a reader,
fallback, or collection authorization. It remains only through the bounded C1 lifetime above.

## Fixture and verification rule

All fixtures are invented. Privacy tests use unique adversarial canaries for credentials, paths,
identities, repository metadata, titles, labels, bodies, review text, subjects, CI names,
dependencies, source, and security details. They are rejected inputs and must not survive into any
persistent, log, API, frontend, export, model, screenshot, bundle, or Pages golden output.

Tests and implementation work must not inspect `.developer-lens/`, `public/data`, `dist`, caches,
browser profiles, credentials, real account activity, untracked private inputs, or generated
operational datasets outside a named task card that states the exact read boundary, selected local
scope, purpose, retained fields, rollback/deletion behavior, and proving checks. G2 and the seven
currently named G3 source decisions are approved; their executable definitions remain
`never_authorized` until a bounded implementation slice supplies and tests an activation path. The
same activation rule applies to the approved, provider-specific G4 boundary above.

## Change control

Implementation within the approved classes, sinks, purposes, lifetimes, deletion rules, and
private/synthetic boundary needs a bounded task card and focused tests, not another owner decision.
A change to those policy boundaries requires a separate reviewed architecture decision before
dependent implementation; record alternatives, data effect, migration effect, and rollback.

A future sensitive source may be named without another G3 owner question only through a reviewed
capability-registry/matrix change that stays within this charter, uses explicitly selected local
scope and existing read-only least-privilege access, and does not weaken the rejected-capability or
prohibited-field list. A new class, sink, external transmission boundary, credential mutation, or
prohibited surface remains a new owner decision. G4 covers only the OpenAI/Luna boundary above;
expanding it requires a new explicit owner decision.
