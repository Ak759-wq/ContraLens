# ContraLens audit checklist

Baseline on Node 24 and Next 16.5.3 passed the production build and 33 tests. The original synthetic evaluation reproduced 153 correct of 156 with errors on operational state, partially open state and ungrounded location timing. The server actually parses documents, applies rules and stores reviews. The dashboard derives counts from records. The public Vercel instance had no configured OpenRouter key or durable database, so its model path was inactive. A configured key alone was sufficient to display a live label. Temporary server files and implicit sample creation could reset the workspace.

1. **Critical** — require context for mutable claims, resolve operational and opening states, reject partial source matches, preserve uncertainty and review provenance.
2. **Critical** — replace temporary server storage in the browser workflow, stop implicit seeding, enforce case isolation, bound requests and model calls, expose fallback reasons.
3. **High** — consolidate event timestamps, focus graph neighborhoods, separate cited answers, fix duplicate reviews and verify reports. Replace first-claim scoring and assumed model citation counts with explicit measurements.
4. **Presentation** — align all home sections with the illustrated hero. Improve responsive navigation and review density. Retest the deployed workflow, document limitations and retain legacy scores.

## Release verification

- The app now checks time, event, entity, place, polarity, uncertainty and normalized units. The finding panel shows context, origin, rule, assumptions, references and review history. OpenRouter requests have cancellation, retry bounds, rate-limit handling and schema checks. Model failure tests use mocks. The original build had no provider credentials. Hosted Supabase remains unverified.
- Browser saves use an encrypted IndexedDB snapshot tied to the session cookie. There is no initial automatic seeding. The PostgreSQL API integration passed against a local PostgreSQL server. The public demo must be used only for fictional data. It still lacks authentication, account recovery, shared analyst access, distributed abuse controls and an immutable audit trail.
- Home chapters continue the hero's cobalt harbor, cream typography and gold accents. The desk illustration accompanies an interactive walkthrough. A selected case shows both source accounts and a review link. A second waterfront illustration closes the page. Layout checks at widths 360, 390, 900, 1280 and 1440 found no horizontal overflow.
- Timeline grouping keeps all underlying claims. Graph focus, neighborhood expansion, review filters, dashboard next action, case-specific assistant history and reports use the same evidence. The browser test waits for the persisted decision before reloading.
- 58 tests passed, along with TypeScript, lint and the optimized Next.js build. Production was updated on the existing Vercel project. Both the local production build and public deployment passed the Playwright workflow. An additional public walkthrough checked new manual statements using 14:00 and 2:00 PM, blank and duplicate uploads, dismissal, reload, undo, deletion and provider status.
- JSON references were checked against the underlying text. PDFs for Inventory (4 pages), Insurance (3), Inspection (3) and a new fictional case (2) were rendered and checked for report content and text within page boundaries. The new case included a decision, note, undo and clarification. These checks cover the tested Latin-script examples.
- The unchanged 156-pair set scored 94 exact classifications versus 153 previously. All 62 differences from ground truth are provisional alerts instead of definite contradictions. Combined detection recall improved from 98.44% to 100%. Separate challenge accuracy was 15/16. See EVALUATION.md for methodology and measured latency, README.md for configuration and DEMO.md for manual verification.

## Changed files

### Modified

- `.env.example`
- `ARCHITECTURE.md`
- `DEMO.md`
- `EVALUATION.md`
- `README.md`
- `app/api/[...path]/route.ts`
- `app/home.css`
- `app/page.tsx`
- `app/workspace/page.tsx`
- `app/workspace/workspace.css`
- `benchmark.json`
- `components/dashboard.tsx`
- `components/evidence.tsx`
- `components/outputs.tsx`
- `components/shared.tsx`
- `components/views.tsx`
- `lib/assistant.ts`
- `lib/demo.ts`
- `lib/engine.ts`
- `lib/evaluation.ts`
- `lib/extract.ts`
- `lib/graph.ts`
- `lib/model.ts`
- `lib/normalize.ts`
- `lib/parser.ts`
- `lib/store.ts`
- `lib/types.ts`
- `package-lock.json`
- `package.json`
- `tests/api.test.ts`
- `tests/browser.cjs`
- `tests/engine.test.ts`
- `tests/model.test.ts`

### Added

- `AUDIT.md`
- `eslint.config.mjs`
- `lib/heldout.ts`
- `lib/snapshot.ts`
- `public/harbor.webp`
- `public/office.webp`
- `tests/context.test.ts`

### Regenerated for the private preview only

- `public/ContraLens.zip`

## API verification follow-up

This follow-up adds `tests/live-api.cjs` and expands the unit tests for environment variable precedence, safe error reporting and unsupported quotes. The live test creates an isolated fictional case and fails if extraction falls back to rules. The server accepts an existing sensitive variable with a legacy spelling. The recommended key name for new installations is `OPENROUTER_API_KEY`. Provider authentication, credit and rate-limit problems have distinct status messages. The model key and raw provider errors stay on the server.
