# ContraLens evaluation

Run `npm run evaluate` on Node.js 24 or select **Engine Evaluation → Run evaluation** with model comparison off. No active case or service credentials are required. [benchmark.json](benchmark.json) contains the captured zero-tolerance run. The CLI retains all context-aware rows under `heldout` and only historical failures under `rows`. Both summaries use every pair in their respective datasets.

## Primary result · context-aware benchmark

The deterministic pipeline matched **124 of 126 five-class verdicts (98.41%)**. The two errors concern certainty and a missed paraphrase. It detected all 59 conflict pairs when the two levels of conflict were grouped together.

| Measure | Context-aware · 126 | Historical regression · 156 |
| --- | ---: | ---: |
| Five-class accuracy | 124/126 (98.41%) | 94/156 (60.26%) |
| Definite contradiction precision | 29/29 (100%) | 1/1 (100%) |
| Definite contradiction recall | 29/30 (96.67%) | 1/63 (1.59%) |
| Combined conflict precision | 59/59 (100%) | 64/64 (100%) |
| Combined conflict recall | 59/59 (100%) | 64/64 (100%) |
| Combined conflict F1 | 100% | 100% |
| False positives among actual non-conflicts | 0/67 | 0/92 |
| Exact extractions by source | 247/252 (98.02%) | No extraction labels |
| Valid emitted source spans | 251/251 (100%) | 300/300 (100%) |
| Abstention rate | 16/126 (12.70%) | 38/156 (24.36%) |
| Mean processing time per pair | 0.1685 ms | 0.4505 ms |
| Median / p95 per pair | 0.1418 / 0.3122 ms | 0.3061 / 0.7438 ms |

### Context-aware confusion matrix

Rows give the reference label and columns give the predicted verdict. “Definite” corresponds to the app's “Contradiction” class.

| Reference ↓ / Prediction → | Definite | Possible | Consistent | Insufficient | Unrelated |
| --- | ---: | ---: | ---: | ---: | ---: |
| Definite | 29 | 1 | 0 | 0 | 0 |
| Possible | 0 | 29 | 0 | 0 | 0 |
| Consistent | 0 | 0 | 28 | 1 | 0 |
| Insufficient | 0 | 0 | 0 | 15 | 0 |
| Unrelated | 0 | 0 | 0 | 0 | 23 |

### What the measures mean

- Five-class accuracy requires an exact verdict. Definite precision divides correct definite predictions by all definite predictions. Definite recall divides them by all gold definite pairs.
- Combined conflict F1 is the harmonic mean of precision and recall after grouping definite and possible alerts. It measures whether a pair was flagged. It ignores errors in certainty and distinctions among the other three labels.
- Abstention means the predicted class was insufficient information, including correct abstentions.
- Each source must yield exactly one claim matching the labeled normalized entity, predicate and literal value to count as a correct extraction. This metric does not score every time or event field.
- Citation validity checks whether character offsets reproduce the exact excerpt. A missed extraction adds no citation. A valid span alone cannot establish interpretation or factual truth. The pipeline rejected all 12 deliberately invalid proposed quotes in the historical set.

### Errors and limitations

- **hold-66** compares a box truck in New York and Chicago at the same instant. Both places were extracted, but the location rule remains conservative with multiword names. It returned possible instead of definite.
- **hold-94** pairs “The quality check was successful” with “The quality check passed.” Extraction missed the standalone verb “passed”, leading to insufficient information instead of consistent.
- The four other missed extraction targets did not change the verdicts. In **hold-56** and **hold-92** the value was shortened from “switched off” to “off”. In **hold-113** both color descriptions beginning with “in” were read as locations. Identity was still ambiguous.
- The former freezer miss, **hold-15**, now produces two anchored status claims and a definite conflict. “Remained” previously attached the state to the subject. The parser now separates state verbs, groups equivalent operating states and retains event phrases. The same unit can change state across observations. A named event assumes a single relevant operating period, so repeated inspections with the same description still require human review.

## Dataset separation and scoring

[lib/heldout.ts](lib/heldout.ts) retains the original 16 public pairs, including the known freezer case, and adds 110 hand-labeled synthetic pairs. Ten new pairs cover each of 11 areas spanning shared events, different timestamps, uncertain timing, changing conditions, location, quantities, estimates and ranges, paraphrases, negation, ambiguous identities and missing context. Expected verdicts and both extraction targets were written independently of engine output before scoring the new pairs. The additional pairs scored 108/110. The original 16 scored 16/16. These are public synthetic examples with no external adjudication. They cannot establish accuracy on real investigations.

Development tests in `tests/` exercise separate examples, including state changes, dates, aliases, review persistence, provider failures and source checks. Dataset integrity tests check uniqueness, separation and metric arithmetic. Browser workflows and development tests contribute no benchmark examples or points.

For each pair, the evaluator parses the two texts, bypasses the extraction cache, validates anchors, constructs a case and analyzes candidate matches. It scores the first prioritized finding spanning both sources. Missing claims or rejected quotes produce insufficient information. Extracted claims with no matching key are unrelated. Times are local wall-clock observations through classification, excluding storage, transport, reporting and rendering. Machine load and warm-up affect timing.

## Historical regression comparison

[lib/dataset.ts](lib/dataset.ts) keeps all 156 original inputs and labels unchanged. It contains twelve families of twelve and twelve additional examples. The earlier pre-context scorer recorded 153/156 (98.08%) on these labels. It used the first extracted claim and different matching assumptions. The current pipeline scores 94/156.

**All 62 disagreements are definite labels predicted as possible.** The legacy labels assume the same observation. Twelve counts can change, twelve arrival-date pairs may describe separate trips, twelve state pairs and twelve negations may concern different periods, and twelve location pairs allow movement. Two additional pairs concern an undated pump state and an undated cab journey. That makes 60 template pairs plus two individual examples. Matching the entity does not establish the event.

Only one of the 63 historical definite labels remains definite, an ordering conflict about the same two named events. The remaining gold possible pair, 41 consistent, 38 insufficient and 13 unrelated pairs were classified correctly. The historical 100% definite precision rests on **one** prediction. Combined F1 hides the loss of definite recall.

## Optional provider comparison

The recorded benchmark used local deterministic rules with no OpenRouter key or hosted database. Production has OpenRouter configured with `openrouter/free`. Hosted Supabase is unconfigured. Production browser snapshots remain bound to the browser and session. Provider failures or missing verified output trigger deterministic fallback in normal use.

With an authorized key, `npm run evaluate -- --baseline` or the opt-in UI comparison uses the original 16 context pairs for the LLM-only, hybrid and corresponding deterministic subset. Providers receive raw text without labels. LLM-only must return a verdict and two exact quotes. Hybrid uses model extraction with deterministic comparison and optional semantic review. Incomplete provider runs receive no score. Each provider series has a 42-second budget and two pairs in flight. The free router can vary by provider and quota. A live smoke test checks connectivity separately and contributes no benchmark scores.
