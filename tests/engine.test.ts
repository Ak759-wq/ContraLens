import { describe, it, expect } from "vitest";
import { jsPDF } from "jspdf";
import { parse } from "../lib/parser";
import { rules, extract } from "../lib/extract";
import { iso, anchor, clock, quantity } from "../lib/normalize";
import { compare, analyze } from "../lib/engine";
import { semantic } from "../lib/model";
import { create } from "../lib/store";
import { evaluate } from "../lib/evaluation";
import { assistant } from "../lib/assistant";
import { all } from "../lib/types";
async function first(text: string) {
  return rules(await parse("test", "input", text))[0];
}
describe("Normalization and verification", () => {
  it("uses ISO dates while preserving ambiguous dates", () => {
    expect(iso("May 7, 2025")).toBe("2025-05-07");
    expect(iso("11/09/2025")).toBe("11/09/2025");
    expect(iso("2024-02-29")).toBe("2024-02-29");
    expect(iso("2025-02-29")).toBe("2025-02-29");
    expect(iso("yesterday")).toBe("yesterday");
  });
  it("normalizes explicitly zoned times", () =>
    expect(clock("5:30 PM EST")).toBe("22:30 UTC"));
  it("converts quantities and preserves currency", () => {
    expect(quantity("1.5 tonnes").normalizedValue).toBe(1500);
    expect(quantity("$1,100").unit).toBe("USD");
  });
  it("anchors only true substrings", async () => {
    const d = await parse("a", "b", "The truck was blue.\nThe car was red.");
    const a = rules(d)[1];
    expect(
      d.text.slice(
        a.sourceLocation.characterStart,
        a.sourceLocation.characterEnd,
      ),
    ).toBe(a.sourceExcerpt);
    expect(anchor({ ...a, sourceExcerpt: "The car was green." }, d)).toBeNull();
    expect(anchor({ ...a, value: "blue" }, d)).toBeNull();
  });
  it("requires structured results with explanation and source references", () => {
    expect(
      semantic.safeParse({ results: [{ result: "Guilty", id: "1" }] }).success,
    ).toBe(false);
    expect(
      semantic.safeParse({
        results: [
          {
            result: "Consistent",
            id: "1",
            sources: ["left", "right"],
            explanation: "Both say blue.",
          },
        ],
      }).success,
    ).toBe(true);
  });
  it("allows explicit aliases without merging similar names", async () => {
    const a = await first("Jan was present."),
      d = await parse("a", "b", "Jane was absent.");
    expect(compare(a, rules(d)[0]).result).toBe("Unrelated claims");
    expect(compare(a, rules(d, { jane: "jan" })[0]).result).toBe(
      "Possible contradiction",
    );
  });
});
describe("Rule comparisons", () => {
  it.each([
    [
      "The truck held 42 boxes.",
      "The truck held 24 boxes.",
      "Possible contradiction",
    ],
    ["Truck A held 10-20 boxes.", "Truck A held 19 boxes.", "Consistent"],
    ["The truck held about 100 boxes.", "Truck held 102 boxes.", "Consistent"],
    ["Gate A was open.", "Gate A was not open.", "Possible contradiction"],
    [
      "Testing occurred before calibration.",
      "Testing occurred after calibration.",
      "Contradiction",
    ],
    [
      "Truck A arrived on June 1, 2025.",
      "Truck A arrived on June 2, 2025.",
      "Possible contradiction",
    ],
    ["Truck A weighed 10 kg.", "Truck A weighed 10000 g.", "Consistent"],
    ["Pump B was enabled.", "Pump B was disabled.", "Possible contradiction"],
    [
      "Truck A was at Dock 4.",
      "Truck A was at Dock 8.",
      "Possible contradiction",
    ],
    [
      "Truck A held 5 boxes on May 2, 2025.",
      "Truck A held 12 boxes on May 3, 2025.",
      "Unrelated claims",
    ],
    [
      "Truck A arrived at 8:00 PM.",
      "Truck B arrived at 9:00 PM.",
      "Unrelated claims",
    ],
    [
      "Testing occurred before calibration.",
      "Calibration occurred after testing.",
      "Consistent",
    ],
    [
      "Testing occurred before calibration.",
      "Calibration occurred before testing.",
      "Contradiction",
    ],
    [
      "On June 4, 2025, Truck B contained 8 items.",
      "On June 5, 2025, Truck B contained 2 items.",
      "Unrelated claims",
    ],
    [
      "The door was open on May 2, 2025.",
      "The door was closed on May 3, 2025.",
      "Unrelated claims",
    ],
    ["The driver was Alba.", "The driver was Jana.", "Possible contradiction"],
    ["It weighed 50 kg.", "It weighed 100 kg.", "Insufficient information"],
  ])("%s and %s", async (left, right, res) =>
    expect(compare(await first(left), await first(right)).result).toBe(res),
  );
  it("deduplicates and preserves all citations across reruns", async () => {
    const c = await create({
      name: "Test",
      category: "Inventory",
      description: "",
    });
    for (const t of [
      "Batch B contained 3 boxes.",
      "Batch B contained 7 boxes.",
      "Batch B held 3 boxes.",
    ])
      c.docs.push(await extract(await parse(c.id, "file", t), {}));
    await analyze(c);
    expect(
      c.findings.filter((f) => f.result === "Possible contradiction"),
    ).toHaveLength(1);
    expect(c.findings[0].claims).toHaveLength(3);
    const snapshot = JSON.stringify(c);
    await analyze(c);
    expect(JSON.stringify(c)).toBe(snapshot);
  });
  it("declines accusations and cites only current claims", async () => {
    const c = await create(
      { name: "test", category: "test", description: "" },
      0,
    );
    expect((await assistant(c, "Who is guilty?")).citations).toHaveLength(0);
    const r = await assistant(c, "Which findings conflict?");
    expect(r.citations.length).toBeGreaterThan(0);
    expect(r.citations.every((id) => all(c).some((a) => a.id === id))).toBe(
      true,
    );
  });
  it("evaluates the full synthetic dataset and detects invalid citations", async () => {
    const r = await evaluate();
    expect(r.rows).toHaveLength(156);
    const { rows, stats } = r.heldout;
    expect(rows.length).toBeGreaterThanOrEqual(100);
    const signature = (pair: { left: string; right: string }) =>
      [pair.left, pair.right].sort().join("\n");
    const original = new Set(r.rows.map(signature));
    expect(rows.some((x) => original.has(signature(x)))).toBe(false);
    expect(new Set(rows.map(signature)).size).toBe(rows.length);
    expect(new Set(rows.map((x) => x.id)).size).toBe(rows.length);
    expect(new Set(rows.map((x) => x.expected)).size).toBe(5);
    expect(rows.every((x) => x.correctExtractions !== undefined)).toBe(true);
    const predicted = rows.filter((x) => x.prediction === "Contradiction");
    const actual = rows.filter((x) => x.expected === "Contradiction");
    const hits = predicted.filter((x) => x.prediction === x.expected).length;
    expect(stats.definitePrecision).toBe(
      predicted.length ? hits / predicted.length : null,
    );
    expect(stats.definiteRecall).toBe(hits / actual.length);
    expect(stats.accuracy).toBe(
      rows.filter((x) => x.prediction === x.expected).length / rows.length,
    );
    expect(r.rows.filter((x) => x.rejected)).toHaveLength(12);
    expect(r.stats.matrix.flat().reduce((a, b) => a + b)).toBe(r.rows.length);
    expect(r.baseline).toBeNull();
  });
});
describe("Parsing", () => {
  it("reads PDF text and pages", async () => {
    const pdf = new jsPDF();
    pdf.text("Test record", 20, 30);
    pdf.addPage();
    pdf.text("The gate was open.", 20, 30);
    const d = await parse(
      "a",
      "test.pdf",
      new File([pdf.output("arraybuffer")], "test.pdf"),
    );
    expect(rules(d)[0].sourceLocation.page).toBe(2);
  });
  it.each([
    ["record.csv", "subject,quantity\nShipment K,24\nShipment L,45"],
    [
      "record.json",
      '[{"subject":"Shipment K","quantity":24},{"subject":"Shipment L","quantity":45}]',
    ],
  ])("reads %s", async (name, data) => {
    const d = await parse("a", name, new File([data], name));
    expect(rules(d)[1].value).toBe("45");
    expect(rules(d)[1].sourceLocation.record).toBe(2);
  });
  it("rejects invalid documents", async () => {
    await expect(parse("x", "blank", " ")).rejects.toThrow("No text");
    await expect(
      parse("x", "file.pdf", new File(["hello"], "file.pdf")),
    ).rejects.toThrow("Unable");
  });
});
