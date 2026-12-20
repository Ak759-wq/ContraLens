import { expect, it, vi, afterEach } from "vitest";
import { extract } from "../lib/extract";
import { parse } from "../lib/parser";
import { create } from "../lib/store";
import { analyze } from "../lib/engine";
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
it("anchors structured model claims and calls semantic review for unresolved descriptions", async () => {
  vi.stubEnv("OPENROUTER_API_KEY", "test-only");
  const c = await create({
    name: "Demo",
    category: "Fiction",
    description: "",
  });
  const fetcher = vi.fn(async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)),
      data = JSON.parse(body.messages[1].content);
    const atom = {
      subject: "Pump",
      predicate: "Description",
      value: data.text?.includes("noisy") ? "noisy" : "silent",
      eventId: "",
      date: "",
      time: "",
      location: "",
      polarity: "positive",
      modality: "certain",
      qualifiers: [],
      sourceExcerpt: data.text,
    };
    const value = data.text
      ? {
          claims: [
            atom,
            { ...atom, value: "busy", sourceExcerpt: "Pump was busy." },
          ],
        }
      : {
          results: [
            {
              id: data[0].id,
              result: "Possible contradiction",
              explanation: "The accounts differ about sound.",
              sources: ["left", "right"],
            },
          ],
        };
    return Response.json({
      choices: [{ message: { content: JSON.stringify(value) } }],
    });
  });
  vi.stubGlobal("fetch", fetcher);
  for (const text of ["Pump was noisy.", "Pump was silent."]) {
    const d = await extract(await parse(c.id, "test", text), {}, true);
    expect(d.claims).toHaveLength(1);
    expect(d.status).toContain("1 rejected");
    c.docs.push(d);
  }
  await analyze(c, true);
  expect(c.findings[0].method).toContain("OpenRouter");
  await analyze(c, true);
  expect(fetcher).toHaveBeenCalledTimes(3);
});
it("falls back to rules after two failed attempts", async () => {
  vi.stubEnv("OPENROUTER_API_KEY", "test-only");
  const fetcher = vi.fn(async () =>
    Response.json({ error: "unavailable" }, { status: 503 }),
  );
  vi.stubGlobal("fetch", fetcher);
  const d = await extract(
    await parse("test", "file", "Door A was locked."),
    {},
    true,
  );
  expect(d.status).toContain("unavailable");
  expect(d.claims[0].value).toBe("locked");
  expect(fetcher).toHaveBeenCalledTimes(2);
});
it("accepts the production spelling and prioritizes the canonical variable", async () => {
  vi.stubEnv("OPENROUTER_API_KEY", undefined);
  vi.stubEnv("Open_ROuter", " dummy-alias ");
  const tokens: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init: RequestInit) => {
      tokens.push(new Headers(init.headers).get("Authorization")!);
      return Response.json(
        { error: { message: "private provider response" } },
        { status: 402 },
      );
    }),
  );
  for (const key of ["", "dummy-preferred"]) {
    vi.stubEnv("OPENROUTER_API_KEY", key);
    const d = await extract(
      await parse("sample", "fiction", "Pump G was offline."),
      {},
      true,
      true,
    );
    expect(d.status).toBe("Rules · model unavailable (insufficient credits)");
    expect(d.claims[0].value).toBe("offline");
    expect(JSON.stringify(d)).not.toContain("dummy-");
  }
  expect(tokens).toEqual(["Bearer dummy-alias", "Bearer dummy-preferred"]);
});
it("retains deterministic claims when the model cannot cite a literal source", async () => {
  vi.stubEnv("OPENROUTER_API_KEY", "test-only");
  const source = "Valve D was open.";
  const claim = {
    subject: "Valve D",
    predicate: "Status",
    value: "closed",
    sourceExcerpt: "Valve D was closed.",
    date: "",
    time: "",
    eventId: "",
    location: "",
    qualifiers: [],
    modality: "certain",
    polarity: "positive",
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({
        choices: [
          { message: { content: JSON.stringify({ claims: [claim] }) } },
        ],
      }),
    ),
  );
  const d = await extract(
    await parse("test", "fiction", source),
    {},
    true,
    true,
  );
  expect(d.status).toContain("no anchored claims");
  expect(d.claims).toHaveLength(1);
  expect(d.claims[0].sourceExcerpt).toBe(source);
  expect(d.claims[0].value).toBe("open");
});
