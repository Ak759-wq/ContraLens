# Reproducing the evaluation

Run `npm run evaluate` with Node.js 24 or choose **Engine Evaluation → Run evaluation** in a case. The local CLI prints the original set's failures and all new challenge rows. The interface presents metrics, confusion matrices, categories and failed examples for every completed run. `benchmark.json` captures one key-free run with a numerical tolerance of zero. The optional live runs were **Not Run** because no OpenRouter key was configured at the time of this benchmark. A single live smoke test is separate from this comparison.

## Datasets and interpretation

- The 156 original synthetic pairs in `lib/dataset.ts` are unchanged. Twelve families of 12 template pairs and 12 special examples are development regressions. The previous scorer checked the first claim per source. The new scorer parses both texts, extracts with cache bypass, validates anchors, builds the case, runs candidate matching and analysis, then takes the highest-priority finding spanning both sources. These examples target one comparison per pair. Missing extractions or invalid proposed citations yield insufficient information. If both claims exist without a shared comparison key, they are unrelated.
- The 16 challenge pairs in `lib/heldout.ts` were authored separately after the context rules were written. Each has a literal subject, predicate and value target per source. They test equipment, timing, place, specificity, estimates, units, entity ambiguity, negation and modality. They are synthetic, small, and now public. They are not an independently adjudicated field sample.
- The test suite separately exercises the parsers, viewer offsets, upload and review endpoints, provider failures, snapshot isolation and explicit event rules. The Playwright workflow uses a new case and all three fictional demos. None of these checks are averaged into benchmark scores.

## Measured results

| Metric | Original scorer, 156 | Current pipeline, same 156 | Current challenge, 16 |
| --- | ---: | ---: | ---: |
| Exact five-class accuracy | 153/156 (98.08%) | 94/156 (60.26%) | 15/16 (93.75%) |
| Combined conflict precision | 100% | 100% | 100% |
| Combined conflict recall | 98.44% | 100% | 87.50% |
| Combined conflict F1 | 99.21% | 100% | 93.33% |
| False-positive rate | 0% | 0% | 0% |
| Abstention rate | 24.36% | 24.36% | 18.75% |
| Valid emitted source spans | 100% | 100% | 100% |
| Exact extraction by source | Unlabeled | Unlabeled | 31/32 (96.88%) |
| Mean comparator ms per eligible pair | Unmeasured | 0.0050 | 0.0033 |
| Mean processing ms per pair | 0.1372 | 0.2540 | 0.0958 |
| Median / p95 processing ms | 0.0618 / 0.2065 | 0.1301 / 0.4350 | 0.0806 / 0.2009 |

Precision, recall and F1 merge definite and possible contradictions into one positive class. False-positive rate divides false alerts by actual negatives. Abstentions are predictions of insufficient information. Span validity measures whether the stored offsets reproduce the excerpt exactly. It cannot verify meaning or account for missed claims. All 12 proposed invalid excerpts in the original set were rejected. The extraction metric requires exactly one claim with the target normalized entity, predicate and literal value. It does not score every context field.

Times are local wall-clock observations. The new pipeline timer ends after classification and excludes network delivery to a browser, persistence, reporting and display. Rule timing repeats the comparator ten times on the first eligible pair of extracted claims and reports mean time per call. Workloads and warm-up differ between runs. The original scorer excluded case aggregation.

## Why the labels differ

All 62 original-set errors are definite labels downgraded to possible. The old set assumes a common observation for unanchored counts, dates, states, negations and places. No legacy label was changed. A shared subject alone cannot establish simultaneity.

- “Out of service” versus “running” maps to incompatible operating states. An explicit common operating period supports a definite conflict. The actual pump pair lacks that evidence and stays provisional.
- “Ajar” is compatible with “open”. “Fully open” is more specific and incompatible with a partial opening at the same instant.
- The cab pair has no time or event metadata. Different cities remain provisional. A common timestamp produces a conflict for distinct cities and separate observation times keep journeys apart.
- The independent challenge miss was “The freezer remained offline during inspection.” The rules missed the predicate after “remained”, so the engine abstained. That failure remains visible.

## Optional comparison

With an authorized key in the shell, `npm run evaluate -- --baseline` enables both provider modes. The UI checkbox is also opt-in. Both modes receive the same 16 raw pairs, without labels or gold targets. The LLM-only baseline emits a class and two exact source quotes. An invalid quote leads to abstention. It emits no atomic claims, so extraction and rule timing are unavailable. Hybrid runs the same two-document pipeline with validated live extraction, deterministic comparisons and optional semantic review. Failed or incomplete provider series receive no score. Each series has a 42-second budget with two pairs in flight. Timing includes model calls when used. Provider output and latency can vary. Simulated provider tests are excluded.
