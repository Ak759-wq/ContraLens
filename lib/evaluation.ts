import { dataset, Sample } from "./dataset";
import { anchor } from "./normalize";
import { extract } from "./extract";
import { parse } from "./parser";
import { analyze, compare } from "./engine";
import { Case, classes, stamp, unique, Verdict } from "./types";
import { modelConfigured, ask, model } from "./model";
import { heldout } from "./heldout";
import { z } from "zod";
import { randomUUID } from "node:crypto";
type Row = Sample & {
  prediction: Verdict;
  ms: number;
  ruleMs?: number;
  citations: number;
  verified: number;
  rejected: boolean;
  correctExtractions?: number;
};
async function measure(
  s: Sample & { gold?: string[] },
  live = false,
  signal?: AbortSignal,
): Promise<Row> {
  const start = performance.now(),
    id = randomUUID();
  const docs = await Promise.all(
    [s.left, s.right].map(async (text, i) =>
      extract(await parse(id, String(i), text), {}, live, true, signal),
    ),
  );
  if (live && docs.some((d) => !d.status.includes("OpenRouter")))
    throw Error("Model extraction unavailable or unverified");
  const c: Case = {
    id,
    name: "Evaluation",
    category: s.category,
    description: "",
    docs,
    archived: false,
    activity: [],
    findings: [],
    tolerance: 0,
    aliases: {},
  };
  const [a, b] = docs.map((d) => d.claims[0]);
  const valid =
    !s.citation ||
    !!(b && anchor({ ...b, sourceExcerpt: s.citation }, docs[1]));
  await analyze(c, live, signal);
  if (live && c.modelWarning) throw Error("Incomplete model review");
  const prediction: Verdict =
    !valid || !a || !b
      ? "Insufficient information"
      : c.findings.find((f) =>
          docs.every((d) => d.claims.some((a) => f.claims.includes(a.id))),
        )?.result || "Unrelated claims";
  const ms = performance.now() - start;
  const checks = docs.flatMap((d) =>
    d.claims.map(
      (x) =>
        d.text.slice(
          x.sourceLocation.characterStart,
          x.sourceLocation.characterEnd,
        ) === x.sourceExcerpt,
    ),
  );
  const correctExtractions = s.gold
    ? docs.filter(
        (d, i) =>
          d.claims.length === 1 &&
          [d.claims[0].entity, d.claims[0].predicate, d.claims[0].value].join(
            "|",
          ) === s.gold![i],
      ).length
    : undefined;
  let ruleMs: number | undefined;
  if (a && b && valid) {
    const before = performance.now();
    for (let i = 0; i < 10; i++) compare(a, b);
    ruleMs = (performance.now() - before) / 10;
  }
  return {
    ...s,
    prediction,
    ms,
    ruleMs,
    citations: checks.length,
    verified: checks.filter(Boolean).length,
    rejected: !valid,
    correctExtractions,
  };
}
async function direct(s: Sample, signal: AbortSignal): Promise<Row> {
  const start = performance.now();
  const result = await ask(
    "Classify the pair. Require a shared event or time for a definite contradiction over mutable attributes. Copy both source statements as leftQuote and rightQuote exactly.",
    { left: s.left, right: s.right },
    z.object({
      prediction: z.enum(classes),
      leftQuote: z.string(),
      rightQuote: z.string(),
    }),
    signal,
  );
  const verified =
    Number(result.leftQuote === s.left) + Number(result.rightQuote === s.right);
  return {
    ...s,
    prediction: verified === 2 ? result.prediction : "Insufficient information",
    verified,
    citations: 2,
    ms: performance.now() - start,
    rejected: verified !== 2,
  };
}
function stats(rows: Row[]) {
  const matrix = classes.map((label) =>
    classes.map(
      (pred) =>
        rows.filter((r) => r.expected === label && r.prediction === pred)
          .length,
    ),
  );
  const correct = rows.filter((x) => x.expected === x.prediction).length;
  const pos = (x: Verdict) =>
    x === "Contradiction" || x === "Possible contradiction";
  const tp = rows.filter((r) => pos(r.expected) && pos(r.prediction)).length,
    fp = rows.filter((r) => !pos(r.expected) && pos(r.prediction)).length;
  const definiteTP = matrix[0][0];
  const predictedDefinite = matrix.reduce((sum, row) => sum + row[0], 0);
  const actualDefinite = matrix[0].reduce((sum, n) => sum + n, 0);
  const positives = rows.filter((r) => pos(r.expected)).length;
  const precision = tp / (tp + fp || 1),
    recall = tp / (positives || 1);
  const latencies = rows.map((r) => r.ms).sort((a, b) => a - b),
    n = rows.length;
  const timed = rows.filter((r) => r.ruleMs !== undefined);
  return {
    ruleMean: timed.length
      ? timed.reduce((sum, r) => sum + r.ruleMs!, 0) / timed.length
      : undefined,
    extractionAccuracy: rows.every((r) => r.correctExtractions !== undefined)
      ? rows.reduce((sum, r) => sum + r.correctExtractions!, 0) / (2 * n)
      : undefined,
    accuracy: correct / n,
    definitePrecision: predictedDefinite
      ? definiteTP / predictedDefinite
      : null,
    definiteRecall: actualDefinite ? definiteTP / actualDefinite : null,
    precision,
    recall,
    f1: (2 * precision * recall) / (precision + recall || 1),
    falsePositiveRate: fp / (n - positives || 1),
    abstention:
      rows.filter((r) => r.prediction === "Insufficient information").length /
      n,
    citationValidity:
      rows.reduce((sum, r) => sum + r.verified, 0) /
      (rows.reduce((sum, r) => sum + r.citations, 0) || 1),
    average: latencies.reduce((a, b) => a + b, 0) / n,
    p50: latencies[Math.ceil(n * 0.5) - 1],
    p95: latencies[Math.ceil(n * 0.95) - 1],
    matrix,
    categories: unique(rows.map((x) => x.category)).map((name) => ({
      name,
      correct: rows.filter(
        (r) => r.category === name && r.expected === r.prediction,
      ).length,
      total: rows.filter((r) => r.category === name).length,
    })),
  };
}
function series(model: string, rows: Row[]) {
  return { model, rows, stats: stats(rows) };
}
export async function evaluate(baseline = false, signal?: AbortSignal) {
  const rows: Row[] = [],
    test: Row[] = [];
  for (const x of dataset) rows.push(await measure(x));
  for (const x of heldout) test.push(await measure(x));
  // Keep live comparisons at their original scope and request budget.
  const comparisonSet = heldout.slice(0, 16);
  const enabled = modelConfigured();
  async function trial(mode: "direct" | "hybrid") {
    if (!enabled || !baseline) return null;
    const timer = AbortSignal.any([
      AbortSignal.timeout(42000),
      ...(signal ? [signal] : []),
    ]);
    const results: Row[] = [];
    try {
      for (let i = 0; i < comparisonSet.length; i += 2) {
        timer.throwIfAborted();
        const batch = await Promise.all(
          comparisonSet
            .slice(i, i + 2)
            .map((x) =>
              mode === "direct" ? direct(x, timer) : measure(x, true, timer),
            ),
        );
        results.push(...batch);
      }
      return series(
        (mode === "direct" ? "LLM only · " : "Hybrid · ") + model(),
        results,
      );
    } catch {
      return null;
    }
  }
  const directRun = await trial("direct"),
    hybrid = await trial("hybrid");
  return {
    date: stamp(),
    ...series("Historical regression · original labels", rows),
    heldout: series("Context-aware benchmark", test),
    comparison:
      directRun || hybrid
        ? series(
            "Deterministic · comparison subset",
            test.slice(0, comparisonSet.length),
          )
        : null,
    baseline: directRun,
    hybrid,
    baselineStatus: !enabled
      ? "Not Run · OpenRouter key missing"
      : !baseline
        ? "Not Run · model comparison off"
        : "Not Run · provider unavailable, timed out or invalid output",
  };
}
export type Run = Awaited<ReturnType<typeof evaluate>>;
