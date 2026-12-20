# Architecture

## Request and persistence boundaries

The landing page uses three original illustrated case scenes and static excerpts taken directly from the synthetic seed records. The workspace reads the same records through the API. Browser state tracks navigation, theme and selected case. The server validates changes and computes claims, decisions and analysis. The selected storage mode determines where records survive between requests.

`app/api/[...path]/route.ts` validates operations and resolves resources only within the current session. An HttpOnly, SameSite cookie contains a random UUID. The handler rejects cross-site requests, enforces bounded sizes and maintains per-process request limits. Only the server reads database and model secrets. All uploaded text is treated as untrusted data. No model has tools or executable actions. The UI renders text through React.

`lib/store.ts` serializes operations within a session. Local writes use a temporary file and rename. With PostgreSQL, a transaction saves the case snapshot and refreshes the relational projection for changed cases only. A previous activity ID detects competing case updates. Evaluation runs have separate rows. RLS is enabled without direct public access. Only a trusted backend role should connect. Case deletion cascades through dependent tables.

## Browser fallback and ownership

With no database configured, Vercel's web UI sends `x-contra-browser: 1`. GET cases establishes the current cookie and an opaque storage scope. POST cases/restore opens the existing snapshot. Writes include the previous envelope, and successful mutations return a replacement. The browser uses Web Locks where available to serialize IndexedDB read, request and write operations. Snapshots are compressed and authenticated with AES-256-GCM using a fresh nonce and a cookie-derived key. The Node handler checks scope, decryption, output length and structural limits. Browser submissions stay separate from database and filesystem sessions. Possession of the session cookie and the browser data grants access. This is a convenience for fictional demos, without identity recovery, trusted audit integrity or multi-user synchronization.

A raw snapshot is limited to 3.1 MB. A combined upload and snapshot must fit the 4.2 MB request cap. The server limits response size too. Direct API consumers without the browser header use the server store, which is ephemeral on Vercel unless PostgreSQL is connected. Use an isolated database and authenticated access before operating a durable workspace. Local throttles are per process.

## Evidence and matching

1. `lib/parser.ts` hashes original bytes, validates content, extracts pages or records and assigns offsets in the preserved text. CSV parsing uses Papa Parse. PDF.js reads the text layer. The service rejects duplicate hashes within a case.
2. `lib/extract.ts` builds atomic candidates from structured fields and English patterns. A bounded case-specific cache uses document hash, format and mode. Manual reprocessing of a document bypasses this cache. Optional live extraction requests structured atoms for documents up to 40,000 characters.
3. `lib/normalize.ts` locates each literal excerpt in its source segment and checks subject, value and supplied date, time and location. Unsupported extractions are rejected. Claims retain their source, modality and normalized value. Normalization covers ISO dates, explicit time zones, numeric ranges, common units and currencies, status vocabulary, aliases and location abbreviations. Unknown dates stay unresolved. No exchange rates are inferred.
4. `lib/engine.ts` indexes claims by entity, event, predicate and contextual attributes. Within a group it checks polarity, interval overlap, event sequence, state and other attributes. Different observations are separated by date or time where available. Tolerance uses a percentage of the larger upper bound and estimated quantities get a 5% margin. Multiple references to the same value pair feed one finding. Very large groups have an explicit comparison cap.
5. `lib/model.ts` performs optional semantic adjudication of unresolved description pairs, batched in tens up to 40 per analysis. It validates outcomes, pair IDs, explanations and both source labels. Each attempt times out after 12 seconds. Transient failures receive at most one retry. A 429, authorization failure or schema violation falls back immediately. Request cancellation and an overall model budget bound processing. Evidence-only prompts restrict claims and neutral reasoning. Unsupported semantic results remain uncertain. Model output still needs human verification.
6. Definite conflicts over mutable facts require a common full timestamp or explicit shared event, matched entity and predicate, comparable units, and unqualified statements. A comparison of the order of two named events relies on the same event pair. A weekday or shared calendar date alone cannot establish simultaneity. The explorer surfaces assumptions about repeated events and places. Strong evidence indicates an unqualified rule comparison. Moderate covers qualifications, possible conflicts or semantic suggestions. Uncertain covers insufficient evidence. Strength has no probability interpretation.
7. Stable comparison IDs and unchanged citation sets retain reviews on analysis. Changing the source set or outcome moves prior decisions into the case's superseded history. The report separates automated outcomes and human actions. Confirmation is restricted to conflicts.

## Views and endpoints

All paths below start with `/api`. JSON failures return an error string and an appropriate HTTP status.

| Endpoint | Operation |
| --- | --- |
| GET, POST cases | Read the session and mode, create a case or seed a demonstration |
| GET, PATCH, DELETE cases/:id | Read, rename, archive, configure or delete |
| GET cases/:id/evidence, claims, findings, timeline, graph | Retrieve the corresponding case view |
| POST evidence/upload | Multipart file and caseId or JSON statement with name, text and caseId |
| PATCH, DELETE evidence/:id | Replace a statement or remove evidence |
| POST cases/:id/extract, analyze | Reprocess documents or compare cached claims |
| PATCH findings/:id/review | Record a note, decision or undo |
| POST assistant | Retrieve cited evidence for caseId and question |
| POST reports/generate | Return a timestamped case snapshot for JSON and browser PDF export |
| POST evaluation/run, GET evaluation/results | Measure the benchmark and retrieve the latest session result |

The assistant uses a limited intent vocabulary and optional structured claim selection. It cites the selected case's source excerpts and declines guilt requests. It does not make autonomous decisions. The graph omits distant nodes when necessary. Global search, keyboard navigation and the claim matrix provide direct access to the same source data.

## Derived views

Atomic facts stay intact. Timeline entries group compatible entity, normalized time, date and event keys. Untimed, unnamed events stay separate by source offset. Graph columns follow documents, extracted claims, findings, entities and events. Focus starts on a finding and expands by one neighborhood. The assistant renders fixed Markdown, plain-text evidence and citations restricted to the active case. The latest ten exchanges are part of the snapshot. Changing evidence or analysis settings clears the conversation so references cannot silently point to removed documents. Decisions and notes are timestamped independently of the engine label. PDFs and JSON use the same server report response.
