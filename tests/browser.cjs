const { chromium } = require("playwright");
const fs = require("fs");
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ["--no-sandbox"],
  });
  const p = await b.newPage({
    viewport: { width: 1380, height: 870 },
    acceptDownloads: true,
  });
  p.setDefaultTimeout(15000);
  fs.mkdirSync(".test-output", { recursive: true });
  let errs = [];
  p.on("pageerror", (x) => {
    console.error(x);
    errs.push(x);
  });
  p.on("response", (r) => {
    if (r.status() >= 400) console.log(r.status(), r.url());
  });
  function button(name) {
    return p.getByRole("button", { name, exact: true }).first();
  }
  async function click(name) {
    await button(name).click();
  }
  async function shot(name) {
    await p.waitForTimeout(450);
    await p.screenshot({ path: ".test-output/" + name + ".png" });
  }
  async function wait(text) {
    await p
      .getByText(text, { exact: false })
      .first()
      .waitFor({ state: "visible" });
  }
  try {
    await p.goto(process.env.SERVER || "http://127.0.0.1:3000", {
      waitUntil: "networkidle",
    });
    await click("Next case");
    await wait("Insurance claim inconsistency");
    await click("Previous case");
    await click("Compare excerpts from Warehouse inventory discrepancy");
    await p.getByText("Review in workspace").click();
    await wait("Normalized intervals");
    await click("View graph");
    await shot("graph");
    await click("Cases");
    await click("New case");
    await p.getByLabel("Case name").fill("Fictional depot");
    await click("Create case");
    await wait("Drop files here");
    await p.locator("input[type=file]").setInputFiles([
      {
        name: "log.txt",
        mimeType: "text/plain",
        buffer: Buffer.from(
          "Shipment B contained 100 boxes.\nThe gate was closed.",
        ),
      },
      {
        name: "other.txt",
        mimeType: "text/plain",
        buffer: Buffer.from(
          "Shipment B contained 110 boxes.\nThe gate was open.",
        ),
      },
    ]);
    await wait("other.txt");
    await Promise.all([p.waitForResponse((r) => r.url().endsWith("/extract") && r.ok()),p.locator('[title="Reprocess"]').first().click()]);
    await Promise.all([p.waitForResponse((r) => r.url().endsWith("/analyze") && r.ok()),click("Run analysis")]);
    await click("Contradictions");
    await wait("Normalized intervals");
    await p.getByLabel("Search findings").fill("gate");
    await wait("State vocabulary");
    await p.getByLabel("Search findings").fill("");
    await p.getByLabel("All types").selectOption({ label: "Quantity" });
    await wait("Normalized intervals");
    await p
      .getByPlaceholder("Add an investigator note…")
      .fill("Check manifest.");
    await click("Confirm inconsistency");
    await wait("decision · Confirmed");
    await p.locator(".item").filter({hasText:"Check manifest."}).first().waitFor();
    await p.reload({ waitUntil: "networkidle" });
    await click("Contradictions");
    await wait("Check manifest.");
    await click("Undo decision");
    await wait("· undo · Pending");
    await click("Request clarification");
    await wait("decision · Clarification requested");
    await click("Claim Matrix");
    await p.getByText("100 boxes", { exact: true }).first().click();
    await p.getByRole("dialog").waitFor();
    await click("Close");
    await click("Evidence Graph");
    await wait("Connected evidence");
    await click("Expand neighborhood");
    await click("Focus selection");
    await click("Investigation Assistant");
    await click("Which claims contradict each other?");
    await wait("log.txt · ¶ 1");
    await p.locator("summary").first().click();
    await p.reload({ waitUntil: "networkidle" });
    await click("Investigation Assistant");
    await wait("log.txt · ¶ 1");
    await click("Reports");
    for (const ext of ["PDF", "JSON"]) {
      const [download] = await Promise.all([
        p.waitForEvent("download"),
        click("Export " + ext),
      ]);
      const path = ".test-output/report." + ext.toLowerCase();
      await download.saveAs(path);
      const raw = fs.readFileSync(path);
      if (
        ext === "JSON" &&
        JSON.parse(raw).case.findings[0].status !== "Clarification requested"
      )
        throw Error("Missing review");
      if (ext === "PDF" && raw.slice(0, 4).toString() !== "%PDF")
        throw Error("Invalid PDF");
    }
    await click("Engine Evaluation");
    await click("Run evaluation");
    await wait("Confusion matrix");
    await shot("bench");
    await click("Switch theme");
    await click("Overview");
    await shot("light");
    await p.setViewportSize({ width: 390, height: 844 });
    await shot("phone");
    for (const item of [
      "Cases",
      "Evidence",
      "Timeline",
      "Contradictions",
      "Evidence Graph",
      "Claim Matrix",
      "Settings",
      "Engine Evaluation",
      "Investigation Assistant",
      "Reports",
    ]) {
      await click("Open menu");
      await click(item);
      await p.waitForTimeout(120);
      if (
        await p.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        )
      )
        throw Error("Overflow on " + item);
    }
    await p.setViewportSize({ width: 1380, height: 870 });
    const origin = new URL(p.url()).origin;
    for (const i of [0, 1, 2]) {
      await p.goto(origin + "/workspace?demo=" + i, {
        waitUntil: "networkidle",
      });
      await click("Reports");
      const files = {};
      for (const ext of ["JSON", "PDF"]) {
        const [d] = await Promise.all([
          p.waitForEvent("download"),
          click("Export " + ext),
        ]);
        const file = ".test-output/case-" + i + "." + ext.toLowerCase();
        await d.saveAs(file);
        files[ext] = fs.readFileSync(file);
      }
      const c = JSON.parse(files.JSON).case;
      if (
        c.demo !== i ||
        !c.docs.length ||
        !c.findings.length ||
        files.PDF.slice(0, 4).toString() !== "%PDF"
      )
        throw Error("Invalid demo " + i);
      const claims = c.docs.flatMap((d) => d.claims);
      for (const f of c.findings) {
        if (
          !f.origin ||
          !f.context ||
          !f.assumptions ||
          f.claims.some((id) => !claims.some((a) => a.id === id))
        )
          throw Error("Finding mismatch");
      }
      for (const d of c.docs)
        for (const a of d.claims)
          if (
            d.text.slice(
              a.sourceLocation.characterStart,
              a.sourceLocation.characterEnd,
            ) !== a.sourceExcerpt
          )
            throw Error("Broken citation");
      await click("Timeline");
      await wait("Undated events");
      if (!i) {
        const arrivals = p.locator(".eventRow").filter({ hasText: "arrived" });
        if ((await arrivals.count()) !== 1)
          throw Error("Duplicated arrival event");
        await arrivals.locator("summary").click();
        await wait("Receiving log · ¶ 1");
      }
      console.log(
        "Verified demo",
        i,
        c.docs.length,
        claims.length,
        c.findings.length,
      );
    }
    const other = await b.newPage();
    await other.goto(origin + "/workspace", { waitUntil: "networkidle" });
    await other
      .getByText("No cases here yet", { exact: false })
      .waitFor({ timeout: 10000 });
    await other.close();
    if (errs.length) throw Error("Browser errors");
    console.log("Passed all browser checks");
  } catch (e) {
    await shot("problem");
    console.log(await p.locator("body").innerText());
    throw e;
  } finally {
    await b.close();
  }
})();
