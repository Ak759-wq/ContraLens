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
  const r = data.run;
  return (
    <>
      <section className="panel stack">
        <h3>Synthetic benchmark</h3>
        <p>
          Five-way classification across labeled pairs. Only synthetic examples
          are evaluated. Precision, recall and F1 combine both conflict classes.
          Latency is measured per pair.
        </p>
        {data.live && (
          <label>
            <input
              type="checkbox"
              checked={baseline}
              onChange={(e) => toggle(e.target.checked)}
            />{" "}
            Compare LLM-only and hybrid on held-out examples (uses API credits)
          </label>
        )}
        <div className="row">
          <B disabled={busy} onClick={run} variant="default">
            <Play />
            Run evaluation
          </B>
          <span>
            LLM-only · {r?.baseline?.model || r?.baselineStatus || "Not Run"}
            <br />
            Hybrid · {r?.hybrid?.model || r?.baselineStatus || "Not Run"}
          </span>
        </div>
      </section>
      {!r ? (
        <Empty>Run the benchmark to measure results.</Empty>
      ) : (
        <>
          {r.heldout && <Scores r={{ ...r, ...r.heldout }} />}
          {r.baseline && <Scores r={{ ...r, ...r.baseline }} />}
          {r.hybrid && <Scores r={{ ...r, ...r.hybrid }} />}
          <p>
            The original regression set assumes a shared event for many undated
            pairs. Its strict labels are preserved. A provisional conflict
            counts as a five-class error when the label requires a definite one.
          </p>
          <Scores r={r} />
        </>
      )}
    </>
  );
}
function Scores({ r }: { r: Run }) {
  const s = r.stats,
    failed = r.rows.filter((x) => x.prediction !== x.expected);
  return (
    <>
      <h3>{r.model}</h3>
      <p>
        {r.rows.length} pairs · {failed.length} errors · {time(r.date)}
        <br />
        End-to-end times include text processing per pair.{" "}
        {s.ruleMean !== undefined &&
          "Rule mean measures only the comparator on eligible pairs. "}
        {s.extractionAccuracy !== undefined &&
          "Extraction accuracy measures exact subject, predicate and value per statement. "}
        Citation validity checks text matches.
      </p>
      <div className="metrics">
        {Object.entries(s)
          .filter(([, v]) => typeof v === "number")
          .map(([k, v]) => (
            <div key={k}>
              <span>{k.replace(/([A-Z])/g, " $1")}</span>
              <strong>
                {["average", "p50", "p95", "ruleMean"].includes(k)
                  ? Number(v).toFixed(k === "ruleMean" ? 4 : 2) + " ms"
                  : (Number(v) * 100).toFixed(1) + "%"}
              </strong>
            </div>
          ))}
      </div>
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
      <section className="panel">
        <details open={failed.length < 8}>
          <summary className="bad">Failed examples ({failed.length})</summary>
          {failed.map((x) => (
            <div key={x.id} className="item">
              {x.left} / {x.right}
              <p>
                Expected {x.expected} · Predicted {x.prediction}
              </p>
            </div>
          ))}
        </details>
      </section>
    </>
  );
}
