import { describe, it, expect, vi, afterEach } from "vitest";
import { rules, extract } from "../lib/extract";
import { parse } from "../lib/parser";
import { compare } from "../lib/engine";
import { anchor } from "../lib/normalize";
import { restore, seal } from "../lib/snapshot";
import { create } from "../lib/store";
import { events, analysisMode } from "../lib/types";
import { randomUUID } from "node:crypto";
import { ask } from "../lib/model";
import { z } from "zod";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
describe("Context controls", () => {
  it.each([
    [
      "The blower remained offline during inspection.",
      "The blower was operating during the inspection.",
      "Contradiction",
    ],
    [
      "Valve L stayed out of service throughout the safety check.",
      "During the safety check, Valve L was operational.",
      "Contradiction",
    ],
    [
      "Rack K was powered down during trial 18.",
      "Rack K was running during trial 18.",
      "Contradiction",
    ],
    [
      "Motor Z remained inactive during maintenance.",
      "Motor Z was active during maintenance.",
      "Contradiction",
    ],
    [
      "Compressor T stayed offline.",
      "Compressor T was running.",
      "Possible contradiction",
    ],
    [
      "Line J was powered down during inspection 12.",
      "Line J was running during inspection 13.",
      "Unrelated claims",
    ],
    [
      "Meter S remained offline during testing.",
      "Meter R was operating during testing.",
      "Unrelated claims",
    ],
    [
      "Engine D remained offline during inspection.",
      "Engine D was operating after inspection.",
      "Unrelated claims",
    ],
    [
      "Pump H remained offline on June 7, 2025 at 15:45.",
      "Pump H was running on June 7, 2025 at 3:45 PM.",
      "Contradiction",
    ],
    [
      "Oven B was powered down during calibration.",
      "Oven B remained offline during calibration.",
      "Consistent",
    ],
    [
      "Motor X was offline during the test.",
      "Motor X was running during the test.",
      "Contradiction",
    ],
    [
      "Blower X was out of service.",
      "Blower X was working.",
      "Possible contradiction",
    ],
    [
      "Mixer S was operational before maintenance.",
      "Mixer S was offline during maintenance.",
      "Unrelated claims",
    ],
    ["The window was ajar.", "The window was open.", "Consistent"],
    [
      "The window was ajar.",
      "The window was fully open.",
      "Possible contradiction",
    ],
    ["Bus D was in Madrid.", "Bus D was in Lisbon.", "Possible contradiction"],
    [
      "Bus D was in Madrid on May 5, 2025 at 20:30.",
      "Bus D was in Lisbon on May 5, 2025 at 8:30 PM.",
      "Contradiction",
    ],
    [
      "Bus E was in Oslo on 2025-10-10 at 08:00.",
      "Bus E was in Bergen on 2025-10-10 at 17:00.",
      "Unrelated claims",
    ],
    [
      "Bag A held 50 units on Monday.",
      "Bag A held 80 units on Tuesday.",
      "Unrelated claims",
    ],
    [
      "Bag A held 50 units on Monday.",
      "Bag A held 80 units on Monday.",
      "Possible contradiction",
    ],
    [
      "Bin Z contained approximately 100 items.",
      "Bin Z contained exactly 102 items.",
      "Consistent",
    ],
    [
      "Ramp A was closed on 2026-02-15 at 13:10.",
      "Ramp A was reportedly open on 2026-02-15 at 13:10.",
      "Possible contradiction",
    ],
  ])("%s / %s", async (left, right, label) => {
    const [a, b] = await Promise.all(
      [left, right].map(async (t) => rules(await parse("test", "s", t))[0]),
    );
    expect(compare(a, b).result).toBe(label);
  });
  it("keeps atomic dates and times and merges arrival evidence", async () => {
    const c = await create({ name: "x", category: "Test", description: "" }, 0);
    const arrivals = events(c).filter((e) => e.title.includes("arrived"));
    expect(arrivals).toHaveLength(1);
    expect(arrivals[0].claims).toHaveLength(4);
    expect(arrivals[0].time).toBe("20:30");
    expect(arrivals[0].docs).toHaveLength(2);
    expect(
      c.findings
        .filter((f) => f.result === "Contradiction" && f.type !== "Order")
        .every((f) => f.context.includes("2025-05-14")),
    ).toBe(true);
  });
  it("does not allow invented context, partial numbers or invented qualifiers", async () => {
    const d = await parse("x", "t", "Panel G held 215 items.");
    const atom = rules(d)[0];
    for (const change of [
      { value: "15 items" },
      { subject: "Pan" },
      { eventId: "shift 8" },
      { qualifiers: ["likely"] },
    ])
      expect(anchor({ ...atom, ...change }, d)).toBeNull();
  });
  it("rebinds cached timestamps without losing the original offsets", async () => {
    const d = await parse(
      "a",
      "t",
      "Ship C arrived on March 2, 2025 at 7:10 PM.",
    );
    await extract(d, {});
    const ids = d.claims.map((a) => a.id);
    await extract(d, {});
    expect(d.claims.map((a) => a.id)).toEqual(ids);
    expect(d.claims[0].time).toBe("19:10");
  });
});
it.each([
  ["blob.txt", "%PDF-1"],
  ["data.json", '[{"invalid":{"x":3}}]'],
  ["wrong.csv", "a,b\n1,2,3"],
  ["file.txt", "\x00"],
  ["n.exe", "test"],
])("rejects invalid %s", async (n, text) => {
  await expect(parse("x", n, new File([text], n))).rejects.toThrow();
});
it("keeps a multiline CSV record together", async () => {
  const d = await parse(
    "x",
    "r.csv",
    new File(['subject,count,note\nM,22,"one\ntwo"\nV,12,single'], "r.csv"),
  );
  expect(rules(d).map((a) => a.value)).toEqual(["22", "12"]);
  expect(d.segments[0].text).toContain("one\ntwo");
});
it("rejects snapshot modification and another session", async () => {
  const c = await create(
    { name: "test", category: "test", description: "" },
    2,
  );
  const owner = randomUUID(),
    x = seal(owner, { cases: [c] });
  expect(restore(owner, x).cases[0].id).toBe(c.id);
  expect(() => restore(randomUUID(), x)).toThrow();
  expect(() => restore(owner, x.slice(1))).toThrow();
});
it("guards model cancellation and quota failure without retrying", async () => {
  vi.stubEnv("OPENROUTER_API_KEY", "fake-test");
  const mock = vi.fn(async () => new Response("", { status: 429 }));
  vi.stubGlobal("fetch", mock);
  const c = await create({ name: "X", category: "Y", description: "" });
  const d = await extract(
    await parse(c.id, "label", "Lamp X was inactive."),
    {},
    true,
  );
  c.docs.push(d);
  expect(analysisMode(c)).toContain("fallback");
  await expect(
    ask("test", {}, z.string(), AbortSignal.abort()),
  ).rejects.toThrow();
  expect(mock).toHaveBeenCalledTimes(1);
});
