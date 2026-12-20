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
    await p.getByLabel("Case name").fill("Fictional lighthouse resupply");
    await click("Create case");
    await wait("Drop files here");
    await p.locator("input[type=file]").setInputFiles([
      {
        name: "log.txt",
        mimeType: "text/plain",
        buffer: Buffer.from(
          "Locker 89 contained 47 packages on 2026-08-17 at 10:15.\nSignal tower R remained offline during the coastal inspection.",
        ),
      },
      {
        name: "other.txt",
        mimeType: "text/plain",
        buffer: Buffer.from(
          "Locker 89 contained 39 packages on August 17, 2026 at 10:15 AM.\nSignal tower R was operating during the coastal inspection.",
        ),
      },
    ]);
    await wait("other.txt");
    const uploads = p.locator("input[type=file]");
    await uploads.setInputFiles({
      name: "copy.txt",
      mimeType: "text/plain",
      buffer: Buffer.from(
        "Locker 89 contained 47 packages on 2026-08-17 at 10:15.\nSignal tower R remained offline during the coastal inspection.",
      ),
    });
    await wait("Duplicate evidence");
    await click("Dismiss message");
    await uploads.setInputFiles({
      name: "invalid.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("invalid"),
    });
    await wait("Unable to read");
    await click("Dismiss message");
    await wait("Documents (2)");
    await Promise.all([
      p.waitForResponse((r) => r.url().endsWith("/extract") && r.ok()),
      p.locator('[title="Reprocess"]').first().click(),
    ]);
    await Promise.all([
      p.waitForResponse((r) => r.url().endsWith("/analyze") && r.ok()),
      click("Run analysis"),
    ]);
    await click("Contradictions");
    await wait("Normalized intervals");
    await p.getByLabel("Search findings").fill("tower");
    await wait("State vocabulary");
    await wait("Shared event");
    await p.getByRole("button", { name: "log.txt · ¶ 2" }).first().click();
    await p
      .locator('[role="dialog"] mark')
      .getByText("offline")
      .or(p.locator('[role="dialog"] mark').filter({ hasText: "offline" }))
      .first()
      .waitFor();
    await click("Close");
    await p.getByLabel("Search findings").fill("");
    await p.getByLabel("All types").selectOption({ label: "Quantity" });
    await wait("Normalized intervals");
    await p
      .getByPlaceholder("Add an investigator note…")
      .fill("Ask for the supply sheet.");
    await click("Confirm inconsistency");
    await wait("decision · Confirmed");
    await p
      .locator(".item")
      .filter({ hasText: "Ask for the supply sheet." })
      .first()
      .waitFor();
    await p.reload({ waitUntil: "networkidle" });
    await click("Contradictions");
    await wait("Ask for the supply sheet.");
    await click("Undo decision");
    await wait("· undo · Pending");
    await click("Request clarification");
    await wait("decision · Clarification requested");
    await click("Claim Matrix");
    await p.getByText("47 packages", { exact: true }).first().click();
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
      if (ext === "JSON") {
        const cited = JSON.parse(raw).case;
        if (
          cited.docs.length !== 2 ||
          cited.findings.filter((f) => f.result === "Contradiction").length !==
            2
        )
          throw Error("Expected two definite conflicts");
        for (const d of cited.docs)
          for (const a of d.claims) {
            if (
              a.sourceExcerpt !==
              d.text.slice(
                a.sourceLocation.characterStart,
                a.sourceLocation.characterEnd,
              )
            )
              throw Error("Wrong excerpt");
          }
      }
      if (ext === "PDF" && raw.slice(0, 4).toString() !== "%PDF")
        throw Error("Invalid PDF");
    }
    await click("Engine Evaluation");
    await click("Run evaluation");
    await wait("Confusion matrix");
    await wait("Five-class accuracy");
    await wait("Definite recall");
    await p
      .getByText("Historical regression comparison", { exact: false })
      .click();
    await wait("156 pairs");
    await p
      .getByText("Historical regression comparison", { exact: false })
      .click();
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
      await p
        .getByRole("heading", { level: 1, name: item, exact: true })
        .waitFor();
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
    for (const mobile of [false, true]) {
      const other = await b.newPage({
        hasTouch: true,
        viewport: mobile
          ? { width: 375, height: 812 }
          : { width: 1366, height: 880 },
      });
      other.setDefaultTimeout(15000);
      const tap = (name) =>
        other.getByRole("button", { name, exact: true }).first().tap();
      const nav = async (name) => {
        if (mobile) await tap("Open menu");
        await tap(name);
        await other
          .getByRole("heading", { level: 1, name, exact: true })
          .waitFor();
      };
      await other.goto(origin + "/workspace", { waitUntil: "networkidle" });
      await other
        .getByText("Start an investigation", { exact: true })
        .waitFor();
      if (
        (await other.locator(".demoChoice").count()) !== 3 ||
        (await other.locator("nav button:disabled").count())
      )
        throw Error("Fresh workspace navigation");
      await nav("Engine Evaluation");
      await nav("Cases");
      await nav("Overview");
      if (mobile) {
        await nav("Evidence Graph");
        await other.getByText("Connected evidence").waitFor();
      } else {
        await tap("Try the demo investigation");
        await other
          .getByText("Normalized intervals", { exact: false })
          .first()
          .waitFor();
      }
      for (const name of [
        "Overview",
        "Cases",
        "Evidence",
        "Contradictions",
        "Timeline",
        "Evidence Graph",
        "Claim Matrix",
        "Investigation Assistant",
        "Reports",
        "Engine Evaluation",
        "Settings",
      ]) {
        await nav(name);
        if (
          await other.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          )
        )
          throw Error("Overflow on " + name);
      }
      await other.close();
    }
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
