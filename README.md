# ContraLens

**HACKDAY 2.0 · FOR07 — Contradiction Hunter – Cross-Statement Fact Checker**

ContraLens compares fictional statements and records, explains where they disagree, and lets investigators verify the source before recording a decision. A contradiction does not establish deception or wrongdoing.

## Get started

Use Node.js 24 and npm. From this directory, run the following commands.

```sh
npm ci
npm run dev
```

Open [the workspace](http://localhost:3000/workspace) and choose **Try the demo investigation**. The warehouse case opens directly in Contradictions. The homepage's **Explore demo case** link also opens a demo. No account, model key or database is needed.

- The first visit offers three fictional case cards. **New case** starts an independent investigation with no documents.
- Overview, Cases and Engine Evaluation work with no active case. Selecting another tool on a fresh visit loads the fictional warehouse case in that view. Once a case is active, navigation keeps it selected.
- A demo link reopens the existing copy when available. Choose a demo card in Cases for a fresh copy. Keep the browser's private session cookie to retain access.

For a production build, run `npm run build` followed by `npm start`. See [DEMO.md](DEMO.md) for a short walkthrough.

## What to try

- Create or archive a case. Add text or drag multiple TXT, CSV, JSON or text-based PDF files into Evidence.
- Filter automated findings, compare excerpts, open a document, note a discrepancy, request clarification, confirm a conflict or undo a decision.
- Follow dates on the timeline and open the matching source. Compare attributes across the matrix or focus a finding in the React Flow graph.
- Adjust tolerance or resolve aliases in Settings. Review new results and export PDF or JSON.
- Use the evidence assistant for cited comparisons and run the synthetic evaluation.

## How it works

Next.js App Router and TypeScript serve the responsive React interface and a Node.js route handler. The client uses Tailwind, a local shadcn-style Button with Radix primitives, Lucide, Framer Motion, React Flow and Recharts. PDF.js, a record parser, an independent matching and comparison engine, Zod schemas and optional OpenRouter calls run on the server. Storage options include a browser-bound encrypted demo, a local data directory and PostgreSQL transactions. See [ARCHITECTURE.md](ARCHITECTURE.md).

## Configuration and deployment

Clone or import this Next.js directory on Vercel with Node.js 24 and the default build command. The public demo needs no secrets. For local overrides, copy `.env.example` to `.env.local`. Never commit it.

**Vercel setup for the existing project**

1. In Vercel, open **contralens → Settings → Environment Variables**. Select **Production** for each new value. Choose Preview separately only if you intend preview deployments to access it. Store credentials as sensitive server variables. Never use a `NEXT_PUBLIC_` prefix for secrets.
2. For live extraction, set `OPENROUTER_API_KEY` to your authorized OpenRouter key. Set `OPENROUTER_MODEL` to a model ID supporting structured JSON schemas. The supplied example selects `openrouter/free`. If the model variable is omitted, the code defaults to `openai/gpt-4.1-mini`, which requires credits. The original Vercel project also accepts its existing sensitive variable `Open_ROuter`. A nonblank `OPENROUTER_API_KEY` takes precedence. Provider calls send evidence outside the app and may cost money. Restrict deployment access and use spending limits before enabling this on a public site.
3. For durable records, apply `supabase/migrations/001_schema.sql` once in an authorized empty database. Under Supabase **Connect → Transaction pooler**, copy the PostgreSQL URI, replacing the password placeholder with a URL-encoded password. Set `DATABASE_URL` to that URI. The trusted server role must be able to read and write the RLS-protected tables. Never give a browser the pooler URI.
4. Save the variables, then open **Deployments → latest production deployment → Redeploy**. Test a newly created case with two synthetic statements. Settings shows the configured model and storage. Only successful model output activates hybrid mode. A demo case always runs local rules. A provider error is visible in the document status or case warning.
5. Without a database, Vercel's web UI retains an encrypted snapshot in IndexedDB in the same browser only. Clearing site data, an expired session cookie (30 days since last API use), or changing domains prevents recovery. Export first. A storage change does not import prior browser or temporary server cases. A local server defaults to `.data`, configurable via `CONTRA_DATA`. Set `CONTRA_BROWSER=1` to exercise browser mode locally.

## Verification

```sh
npm test
npx tsc --noEmit
npm run lint
npm run evaluate
npm run build
npm start
# In another terminal, with the server running
npx playwright install chromium
npm run test:browser
```

### Optional live API check

Run the following command only against an authorized instance with a configured server-side key. The provider may impose usage limits or charge credits depending on your chosen model.

```sh
SERVER=https://contralens.vercel.app node tests/live-api.cjs
```

The script creates an isolated fictional case, uploads two timestamped statements and verifies that OpenRouter extracted each quantity. It checks exact source spans, requires a hybrid contradiction, matches the generated report to the case and deletes the test case. A fallback response fails this check even when the HTTP call succeeds. This is separate from the larger model benchmark.

The browser script also accepts `CHROMIUM_PATH` and `SERVER`. Use an isolated test database when running tests with a database URI. The integration test creates synthetic sessions.

### Measured results

Open **Engine Evaluation → Run evaluation** for the primary 126-pair context-aware benchmark. At zero tolerance the deterministic pipeline matched **124/126 five-class labels (98.41%)**. Definite contradiction precision was **100%** (29/29) and recall was **96.67%** (29/30). Combined conflict F1 was **100%** when both levels of conflict counted as alerts. The engine matched 247/252 extraction targets (98.02%), verified 251/251 emitted source spans and abstained on 16/126 pairs (12.70%).

The separate **Historical regression comparison** preserves all 156 original labels. It scored 94/156 (60.26%) on five classes. All 62 discrepancies are provisional alerts where the labels assumed a shared event. See [EVALUATION.md](EVALUATION.md) for counts, errors and limitations, [benchmark.json](benchmark.json) for the measured run and [AUDIT.md](AUDIT.md) for the earlier audit.

The verification suite includes 68 automated checks and a Chromium workflow using two new fictional resupply documents. The workflow checks quantity and equipment conflicts, source offsets, saved reviews after reload, PDF and JSON, invalid and duplicate uploads, all three demos and touch navigation.

## Limitations and safe use

- Fictional evidence only. This build uses anonymous possession of a session cookie, with no user accounts, team permissions, immutable audit log or guaranteed recovery after cookie loss. Add authenticated ownership, retention controls, distributed limits and security review before handling sensitive records.
- Key-free extraction targets simple English sentences. Use repeated subjects and one fact per sentence, such as "Shipment K17 contained 120 crates." Ambiguous or compound wording, pronouns, implied context, OCR, indirect references and unfamiliar units can lead to missed or incorrect matches. Check every excerpt. CSV should have a header. JSON supports an object or a flat array of objects. Use subject, quantity, date, time, event, location, color, status and identity fields where relevant.
- A file may contain up to 4 MB, 60 PDF pages, 100,000 extracted characters, 2,000 records and 600 claims. Cases support up to 40 documents and 3,000 claims or comparisons. The interface loads case snapshots into memory. Use smaller cases on hosts with response-size limits. The graph bounds displayed neighborhoods.
- Source previews preserve extracted text and offsets, not original binary files or page layout. PDF reports use a standard Latin font. JSON retains complete Unicode text.
- Local tests cover the PostgreSQL API path and simulated provider responses. The Vercel production project uses OpenRouter with `openrouter/free` and browser storage. Hosted Supabase is unconfigured and untested. The local benchmark ran without service credentials. OpenRouter's free router can select different models per request. Quota, provider availability and extraction quality vary. The app falls back to rules on provider errors or missing verified claims.
