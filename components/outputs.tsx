import Markdown from "react-markdown";
import { useState } from "react";
import { FileDown, Send, Play } from "lucide-react";
import { useApp, api, Source, Highlight, Empty, time } from "./shared";
import { Button as B } from "./ui/button";
import { all, Case, short, classes, where, conflict, norm } from "../lib/types";
import type { Run } from "../lib/evaluation";
export function Assistant() {
  const { c, busy, error, setBusy, data, refresh } = useApp(),
    [q, write] = useState("");
  const claims = new Map(all(c).map((a) => [a.id, a]));
  async function send(question: string) {
    write(question);
    setBusy("Searching case evidence");
    try {
      const result = await api<Pick<Case, "conversation">>(
        "assistant",
        "POST",
        { question, caseId: c.id },
      );
      refresh({
        ...data,
        cases: data.cases.map((x) =>
          x.id === c.id ? { ...x, conversation: result.conversation } : x,
        ),
      });
      write("");
    } catch (e) {
      error(String(e));
    } finally {
      setBusy("");
    }
  }
  return (
    <section className="panel stack">
      <p>
        Answers use only the active case. Check the quoted passages before
        acting.
      </p>
      <div className="row">
        {[
          "Which claims contradict each other?",
          "Which findings need clarification?",
          "Are the event sequences consistent?",
          "What information is missing?",
          "Which sources are consistent?",
        ].map((x) => (
          <B size="sm" key={x} disabled={busy} onClick={() => send(x)}>
            {x}
          </B>
        ))}
      </div>
      <form
        className="ask"
        onSubmit={(e) => {
          e.preventDefault();
          send(q);
        }}
      >
        <input
          aria-label="Question"
          placeholder="Ask about your evidence"
          maxLength={800}
          value={q}
          onChange={(e) => write(e.target.value)}
        />
        <B variant="default" disabled={busy || !q.trim()}>
          <Send />
          Ask
        </B>
      </form>
      {busy && <p role="status">Searching this case…</p>}
      {c.conversation
        ?.slice()
        .reverse()
        .map(({ answer, question, at }) => (
          <article key={at} className="item stack">
            <h3>{question}</h3>
            <small>
              {answer.mode || "Deterministic answer"} · {time(at)}
            </small>
            <Markdown
              skipHtml
              allowedElements={["p", "strong", "em", "ul", "ol", "li"]}
            >
              {answer.text}
            </Markdown>
            {(
              answer.groups || [
                { title: "", text: "", citations: answer.citations },
              ]
            ).map((g, i) => {
              const refs = g.citations
                .map((id) => claims.get(id))
                .filter((a) => a !== undefined);
              return refs.length ? (
                <div key={i} className="quote">
                  {g.title && <h3>{g.title}</h3>}
                  <p>{g.text}</p>
                  <div className="row">
                    {refs.map((a) => (
                      <Source key={a.id} a={a} />
                    ))}
                  </div>
                  <details>
                    <summary>Evidence excerpts ({refs.length})</summary>
                    {refs.map((a) => (
                      <p className="item" key={a.id}>
                        <Highlight a={a} />
                      </p>
                    ))}
                  </details>
                </div>
              ) : null;
            })}
          </article>
        ))}
    </section>
  );
}
type Report = {
  generated: string;
  notice: string;
  limitations: string;
  case: Case;
};
async function pdf(report: Report) {
  const { jsPDF } = await import("jspdf"),
    doc = new jsPDF({ unit: "mm" }),
    c = report.case;
  let y = 0;
  function page() {
    if (y) doc.addPage();
    doc
      .setFont("helvetica", "bold")
      .setFontSize(10)
      .setTextColor("#16428c")
      .text("CONTRALENS    /    INVESTIGATION REPORT", 16, 16);
    doc
      .setFontSize(9)
      .text(
        "CASE " + short(c.id) + "    /    " + doc.getNumberOfPages(),
        193,
        16,
        { align: "right" },
      );
    doc.setDrawColor("#ccd4dc").line(16, 20, 194, 20);
    y = 29;
  }
  function line(s: string, bold = false, size = 10) {
    doc.setFontSize(size).setFont("helvetica", bold ? "bold" : "normal");
    for (const l of doc.splitTextToSize(s, 175)) {
      if (y > 277) page();
      doc
        .setFont("helvetica", bold ? "bold" : "normal")
        .setFontSize(size)
        .setTextColor(bold ? "#132845" : "#3b485c")
        .text(l, 16, y);
      y += size * 0.48;
    }
    y += 2;
  }
  page();
  line(c.name, true, 19);
  line(c.category + "    /    " + report.generated);
  line(c.description);
  line(report.notice, true);
  line("Evidence inventory", true, 14);
  c.docs.forEach((d) => {
    line(short(d.id) + "    " + d.name + "    /    " + d.status, true);
    line("SHA-256   " + d.hash, false, 8);
  });
  line("Automated comparisons and review decisions", true, 14);
  for (const f of c.findings) {
    if (y > 234) page();
    line(f.title + "    /    " + f.result, true, 12);
    line(
      f.method +
        "    /    " +
        f.strength +
        "    /    Human review: " +
        f.status,
    );
    line(f.reason);
    line((f.origin || f.method) + " / " + (f.context || f.title));
    line(
      "Unresolved assumptions: " +
        (f.assumptions?.join(" ") || "None flagged."),
    );
    const quotes = f.claims.map((id) => {
      const a = all(c).find((a) => a.id === id)!;
      return short(a.documentId) + " " + where(a) + "    " + a.sourceExcerpt;
    });
    for (let i = 0; i < quotes.length; i += 2) {
      const columns = quotes
        .slice(i, i + 2)
        .map((q) => doc.setFontSize(9).splitTextToSize(q, 83));
      for (let j = 0; j < Math.max(...columns.map((ls) => ls.length)); j++) {
        if (y > 277) page();
        columns.forEach((ls, k) => {
          if (ls[j])
            doc
              .setFontSize(9)
              .setFont("helvetica", "italic")
              .setTextColor("#16428c")
              .text(ls[j], 16 + k * 91, y);
        });
        y += 4;
      }
      y += 3;
    }
    f.history.forEach((h) =>
      line(h.at + "    " + h.action + " / " + h.status + "    " + h.note),
    );
    if (["Pending", "Clarification requested"].includes(f.status))
      line(f.question);
  }
  if (c.superseded?.length) {
    line("Superseded decisions", true, 14);
    for (const past of c.superseded) {
      line(past.title + " / replaced " + past.at, true);
      past.history.forEach((h) =>
        line(h.at + "    " + h.action + " / " + h.status + "    " + h.note),
      );
    }
  }
  line("Claim index", true, 14);
  all(c).forEach((a) =>
    line(
      short(a.id) +
        " / " +
        short(a.documentId) +
        " " +
        where(a) +
        "    " +
        a.subject +
        " / " +
        a.predicate +
        " / " +
        a.value +
        " (" +
        norm(a) +
        ")",
    ),
  );
  line("Limitations", true, 14);
  line(report.limitations);
  line(report.notice, true);
  doc.save("ContraLens-" + short(c.id) + ".pdf");
}
export function Reports() {
  const { c, busy, setBusy, error } = useApp();
  async function generate(format: string) {
    setBusy("Generating report");
    try {
      const r = await api<Report>("reports/generate", "POST", { caseId: c.id });
      if (format === "pdf") await pdf(r);
      else {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(
          new Blob([JSON.stringify(r, null, 2)], { type: "application/json" }),
        );
        link.download = "ContraLens-" + short(c.id) + ".json";
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 3000);
      }
    } catch (e) {
      error(String(e));
    } finally {
      setBusy("");
    }
  }
  return (
    <section className="panel stack">
      <span className="mono">CASE-{short(c.id)} · INVESTIGATION REPORT</span>
      <h2>{c.name}</h2>
      <p>{c.description}</p>
      <div className="row">
        <B variant="default" disabled={busy} onClick={() => generate("pdf")}>
          <FileDown />
          Export PDF
        </B>
        <B disabled={busy} onClick={() => generate("json")}>
          <FileDown />
          Export JSON
        </B>
      </div>
      <h3>Report contents</h3>
      <p>
        {c.docs.length} documents · {all(c).length} claims ·{" "}
        {c.findings.filter(conflict).length} potential conflicts
      </p>
      {c.findings.map((f) => (
        <div key={f.id} className="row item between">
          {f.title}
          <span>
            {f.result} · {f.status}
          </span>
        </div>
      ))}
      {c.superseded?.map((past, i) => (
        <details key={i}>
          <summary>
            {past.title} · Superseded {time(past.at)}
          </summary>
          {past.history.map((h) => (
            <p key={h.id}>
              {time(h.at)} · {h.action} · {h.status} {h.note}
            </p>
          ))}
        </details>
      ))}
      <p>
        Includes source excerpts, detection methods, review decisions, pending
        questions and limitations. Contradictions require contextual
        verification and do not establish wrongdoing.
      </p>
    </section>
  );
}
export function Evaluation() {
  const { busy, setBusy, data, refresh, error } = useApp(),
    [baseline, toggle] = useState(false);
  async function run() {
    setBusy("Evaluating synthetic examples");
    try {
      const result = await api<Run>("evaluation/run", "POST", { baseline });
      refresh({ ...data, run: result });
    } catch (e) {
      error(String(e));
    } finally {
      setBusy("");
    }
  }
  const r =
    data.run?.heldout?.stats.definiteRecall !== undefined
      ? data.run
      : undefined;
  const skipped = !data.live
    ? "Not Run · OpenRouter key missing"
    : "Not Run · comparison off";
  return (
    <>
      <section className="panel stack">
        <div className="row between">
          <div>
            <h2>Context-aware benchmark</h2>
            <p>
              Five outcomes on fictional statement pairs. Runs the deterministic
              pipeline from text extraction to verdict.
            </p>
          </div>
          <B disabled={busy} onClick={run} variant="default">
            <Play />
            Run evaluation
          </B>
        </div>
        {data.live && (
          <label className="benchmarkOption">
            <input
              type="checkbox"
              checked={baseline}
              onChange={(e) => toggle(e.target.checked)}
            />
            Compare LLM-only and hybrid on the original 16 context examples.
            Provider limits and charges may apply.
          </label>
        )}
        <small>
          LLM-only · {r?.baseline?.model || r?.baselineStatus || skipped} &nbsp;
          / &nbsp; Hybrid · {r?.hybrid?.model || r?.baselineStatus || skipped}
        </small>
      </section>
      {!r ? (
        <Empty>
          {data.run
            ? "This saved run predates the expanded benchmark. Run evaluation to update it."
            : "Run evaluation to measure context-aware performance and compare historical results."}
        </Empty>
      ) : (
        <>
          <Scores r={r.heldout} date={r.date} />
          <details className="panel benchmarkDetails">
            <summary>
              Historical regression comparison · {r.rows.length} pairs
            </summary>
            <div className="stack">
              <p>
                Original labels are unchanged. {r.stats.matrix[0][1]} definite
                labels now receive provisional alerts because shared timing or
                event identity is unverified. These include undated counts,
                states and locations, and arrivals that may represent different
                trips. A provisional alert is a five-class error when the
                expected outcome is definite.
              </p>
              <Scores r={r} date={r.date} historical />
            </div>
          </details>
          {r.comparison && (
            <details className="panel benchmarkDetails">
              <summary>
                Model comparison · {r.comparison.rows.length} shared examples
              </summary>
              <div className="stack">
                {[r.comparison, r.baseline, r.hybrid].map(
                  (item) =>
                    item && <Scores key={item.model} r={item} date={r.date} />,
                )}
              </div>
            </details>
          )}
        </>
      )}
    </>
  );
}
function Scores({
  r,
  date,
  historical = false,
}: {
  r: Run["heldout"];
  date: string;
  historical?: boolean;
}) {
  const s = r.stats;
  const failed = r.rows.filter((x) => x.prediction !== x.expected);
  const misses = r.rows.filter(
    (x) => x.correctExtractions !== undefined && x.correctExtractions < 2,
  );
  const metrics: [string, number | null | undefined][] = [
    ["Five-class accuracy", s.accuracy],
    ["Definite precision", s.definitePrecision],
    ["Definite recall", s.definiteRecall],
    ["Combined conflict F1", s.f1],
    ["Extraction accuracy", s.extractionAccuracy],
    ["Citation validity", s.citationValidity],
    ["Abstention rate", s.abstention],
    ["False-positive rate", s.falsePositiveRate],
  ];
  const pct = (v: number) => (v * 100).toFixed(2) + "%";
  return (
    <>
      <div>
        <h3>
          {r.model} · {r.rows.length} pairs
        </h3>
        <p>
          {r.rows.length - failed.length} exact classifications ·{" "}
          {failed.length} errors · {time(date)}
        </p>
      </div>
      <div className="metrics evalMetrics">
        {metrics.map(([name, value]) => (
          <div key={name}>
            <span>{name}</span>
            <strong>{value == null ? "N/A" : pct(value)}</strong>
          </div>
        ))}
      </div>
      <div className="metricNotes">
        <p>
          <b>Definite precision and recall</b> count only “Contradiction”.
          Combined conflict F1 groups definite and possible contradictions.
          Combined precision {pct(s.precision)} · recall {pct(s.recall)}.
        </p>
        <p>
          {s.extractionAccuracy === undefined
            ? historical
              ? "The historical set has no extraction labels. "
              : "The direct model produces no atomic claims. "
            : "Extraction requires an exact subject, attribute and value per source. "}
          Citation validity checks quoted text. “Insufficient information”
          counts as abstention.
        </p>
        <small>
          End-to-end per pair · mean {s.average.toFixed(3)} ms · median{" "}
          {s.p50.toFixed(3)} ms · p95 {s.p95.toFixed(3)} ms{" "}
          {s.ruleMean !== undefined &&
            " · Comparator mean " +
              s.ruleMean.toFixed(4) +
              " ms per eligible pair"}
        </small>
      </div>
      <section className="panel">
        <details open={failed.length > 0 && failed.length <= 5}>
          <summary className={failed.length ? "bad" : "good"}>
            Classification failures ({failed.length})
          </summary>
          {failed.map((x) => (
            <div key={x.id} className="item">
              <small>
                {x.id} · {x.category}
              </small>
              <div>
                {x.left} / {x.right}
              </div>
              <p>
                Expected {x.expected} · Predicted {x.prediction}
              </p>
            </div>
          ))}
        </details>
        {misses.length > 0 && (
          <details className="extractionFailures">
            <summary>Pairs with extraction errors ({misses.length})</summary>
            {misses.map((x) => (
              <div key={x.id} className="item">
                <small>
                  {x.id} · {x.correctExtractions} of 2 sources matched
                </small>
                {x.left} / {x.right}
              </div>
            ))}
          </details>
        )}
      </section>
      <section className="panel scroll">
        <h3>Confusion matrix</h3>
        <table>
          <thead>
            <tr>
              <th>Actual ↓ / Predicted →</th>
              {classes.map((x) => (
                <th key={x}>{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {s.matrix.map((row, i) => (
              <tr key={i}>
                <th>{classes[i]}</th>
                {row.map((n, j) => (
                  <td key={j} className={i === j ? "good" : ""}>
                    {n}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="panel">
        <h3>Correct by category</h3>
        {s.categories.map((x) => (
          <div className="item row between" key={x.name}>
            {x.name}
            <b>
              {x.correct} / {x.total}
            </b>
          </div>
        ))}
      </section>
    </>
  );
}
