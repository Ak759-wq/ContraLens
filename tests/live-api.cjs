// This explicit smoke test uses the target server's OpenRouter configuration.
// It never reads a local provider credential or includes one in the request.
const assert = require("node:assert/strict");
const { request } = require("playwright");
async function main() {
  const url = process.env.SERVER;
  if (!url)
    throw Error(
      "Set SERVER to your ContraLens deployment. This test can use model credits.",
    );
  const client = await request.newContext({
    baseURL: url,
    proxy: process.env.HTTPS_PROXY
      ? { server: process.env.HTTPS_PROXY }
      : undefined,
    extraHTTPHeaders: { "x-contra-browser": "1" },
    timeout: 60000,
  });
  let scope, snapshot, caseId;
  async function call(path, method = "GET", data = {}) {
    const response = await client.fetch("/api/" + path, {
      method,
      ...(method === "GET"
        ? {}
        : { data: { ...data, _scope: scope, _snapshot: snapshot } }),
    });
    assert.ok(
      response.ok(),
      method + " " + path + " returned HTTP " + response.status(),
    );
    const result = await response.json();
    if (result.scope) {
      if (scope) assert.equal(result.scope, scope, "Session changed");
      scope = result.scope;
      if (result.snapshot) snapshot = result.snapshot;
      return result.payload;
    }
    return result;
  }
  try {
    const settings = await call("cases");
    assert.ok(settings.live, "Server reports no OpenRouter configuration");
    console.log("Configured model:", settings.model);
    const c = await call("cases", "POST", { name: "Fictional vessel test" });
    caseId = c.id;
    const values = [12, 17];
    for (const count of values) {
      const text =
        "Vessel L held " + count + " barrels on April 2, 2026 at 14:00.";
      const updated = await call("evidence/upload", "POST", {
        caseId,
        name: "Account " + count,
        text,
      });
      const d = updated.docs.at(-1);
      console.log(d.name, d.status);
      assert.match(
        d.status,
        /^OpenRouter/,
        "A fallback does not count as a live response: " + d.status,
      );
      const claim = d.claims.find(
        (a) => a.predicate === "Quantity" && a.normalizedValue === count,
      );
      assert.ok(claim, "Missing normalized quantity");
      const { characterStart, characterEnd } = claim.sourceLocation;
      assert.equal(
        text.slice(characterStart, characterEnd),
        claim.sourceExcerpt,
      );
      assert.equal(claim.date, "2026-04-02");
      assert.equal(claim.time, "14:00");
    }
    const result = await call("cases/" + caseId + "/analyze", "POST");
    const f = result.findings.find((x) => x.type === "Quantity");
    assert.ok(f, "Missing comparison");
    assert.equal(f.origin, "Hybrid analysis");
    assert.equal(f.result, "Contradiction");
    assert.equal(f.claims.length, 2);
    const report = await call("reports/generate", "POST", { caseId });
    assert.deepEqual(report.case.findings, result.findings);
    console.log(
      "Passed live extraction, two verified citations, hybrid contradiction and report consistency.",
    );
  } finally {
    try {
      if (caseId) await call("cases/" + caseId, "DELETE");
    } finally {
      await client.dispose();
    }
  }
}
main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
