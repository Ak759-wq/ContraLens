import { NextRequest } from "next/server";
import { it, expect, vi } from "vitest";
import { randomUUID } from "crypto";
import { GET } from "../app/api/[...path]/route";
it("creates, uploads, analyzes, reviews and exports with case and session isolation", async () => {
  vi.stubEnv("OPENROUTER_API_KEY", "");
  vi.stubEnv("Open_ROuter", "");
  const owner = randomUUID();
  async function call(
    path: string,
    method = "GET",
    data?: unknown,
    status = 200,
    key = owner,
  ) {
    const res = await GET(
      new NextRequest("http://localhost/api/" + path, {
        method,
        headers: { cookie: "contra_session=" + key },
        body: data instanceof FormData ? data : JSON.stringify(data),
      }),
    );
    const result = await res.json();
    expect(res.status, JSON.stringify(result.error)).toBe(status);
    return result;
  }
  expect((await call("cases")).cases).toEqual([]);
  await call("cases", "POST", { demo: 1 });
  const c = await call("cases", "POST", { name: "Test case" });
  await call("cases", "POST", { name: "" }, 400);
  await call("cases/" + c.id, "GET", undefined, 404, randomUUID());
  const payload = new FormData();
  payload.set("caseId", c.id);
  payload.set(
    "file",
    new File(
      ["Pallet B contained 18 items on May 10, 2025 at 12:30."],
      "a.txt",
    ),
  );
  await call("evidence/upload", "POST", payload);
  await call("evidence/upload", "POST", payload, 409);
  await call("evidence/upload", "POST", {
    caseId: c.id,
    name: "B",
    text: "Pallet B contained 8 items on May 10, 2025 at 12:30.",
  });
  await call("cases/" + c.id + "/extract", "POST", {});
  const result = await call("cases/" + c.id + "/analyze", "POST", {});
  expect(result.findings).toHaveLength(1);
  const f = result.findings[0],
    path = "findings/" + f.id + "/review";
  expect(f.result).toBe("Contradiction");
  await call(path, "PATCH", {
    action: "decision",
    status: "Confirmed",
    note: "Manifest checked.",
  });
  await call(path, "PATCH", { action: "decision", status: "Confirmed" }, 409);
  await call("cases/" + c.id + "/analyze", "POST", {});
  const report = await call("reports/generate", "POST", { caseId: c.id });
  expect(report.case.findings[0].history[0].note).toBe("Manifest checked.");
  expect(report.case.findings[0].status).toBe("Confirmed");
  expect(report.case.docs).toHaveLength(2);
  await call(path, "PATCH", { action: "undo" });
  const stored = await call("cases/" + c.id + "/findings");
  expect(stored[0].status).toBe("Pending");
  const replaced = await call("evidence/" + result.docs[1].id, "PATCH", {
    name: "Recount",
    text: "Pallet B held 18 items on May 10, 2025 at 12:30.",
  });
  expect(replaced.findings[0].result).toBe("Consistent");
  expect(replaced.superseded[0].history[0].note).toBe("Manifest checked.");
  const cases = await call("cases");
  expect(
    cases.cases[0].docs.some((d: { caseId: string }) => d.caseId === c.id),
  ).toBe(false);
  await call("evidence/" + result.docs[1].id, "DELETE");
  const remaining = await call("cases/" + c.id);
  expect(remaining.docs.length).toBe(1);
  expect(remaining.findings.length).toBe(0);
  await call("cases/" + c.id, "DELETE");
  await call("cases/" + c.id, "GET", undefined, 404);
});
