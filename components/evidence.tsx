import { useState, useRef } from "react";
import {
  FileText,
  UploadCloud,
  RefreshCw,
  Pencil,
  Trash2,
  Plus,
  ScanSearch,
  Undo2,
} from "lucide-react";
import { Button as B } from "./ui/button";
import {
  useApp,
  Modal,
  Empty,
  Filters,
  Flag,
  Highlight,
  Source,
  time,
} from "./shared";
import {
  Doc,
  all,
  norm,
  short,
  statuses,
  Status,
  unique,
  classes,
} from "../lib/types";
export function Evidence() {
  const { c, change, busy, open, go, error } = useApp();
  const [edit, set] = useState<Doc | null | undefined>(),
    [q, search] = useState(""),
    [progress, show] = useState(""),
    [drag, over] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  async function upload(files: FileList) {
    const issues: string[] = [];
    for (const [i, file] of [...files].entries()) {
      show("Processing " + (i + 1) + " of " + files.length + " · " + file.name);
      if (file.size > 4000000 || !/[.](pdf|csv|json|txt)$/i.test(file.name)) {
        issues.push(
          file.name + " must be PDF, CSV, JSON or TXT and under 4 MB.",
        );
        continue;
      }
      const data = new FormData();
      data.set("caseId", c.id);
      data.set("file", file);
      await change("evidence/upload", "POST", data);
    }
    show("");
    if (issues.length) error(issues.join(" "));
    if (input.current) input.current.value = "";
  }
  const docs = c.docs.filter((d) =>
    (d.name + d.text).toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <>
      <div className="row between">
        <input
          placeholder="Search evidence"
          aria-label="Search evidence"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <div className="row">
          <B
            disabled={busy || !c.docs.length}
            onClick={() => change("cases/" + c.id + "/analyze")}
          >
            <ScanSearch />
            Run analysis
          </B>
          <B variant="default" onClick={() => set(null)}>
            <Plus />
            Add statement
          </B>
        </div>
      </div>
      <input
        hidden
        type="file"
        multiple
        accept=".pdf,.txt,.json,.csv"
        ref={input}
        onChange={(e) => e.target.files && upload(e.target.files)}
      />
      <button
        disabled={busy}
        className={"drop " + (drag ? "drag" : "")}
        onDragOver={(e) => {
          e.preventDefault();
          over(true);
        }}
        onDragLeave={() => over(false)}
        onDrop={(e) => {
          e.preventDefault();
          over(false);
          if (!busy) upload(e.dataTransfer.files);
        }}
        onClick={() => input.current?.click()}
      >
        <UploadCloud size={28} />
        <strong>{progress || "Drop files here or browse evidence"}</strong>
        <span>
          PDF, TXT, JSON or CSV · 4 MB per file · Analysis runs automatically
        </span>
      </button>
      <section className="panel">
        <div className="row between">
          <h3>Documents ({docs.length})</h3>
          <B size="sm" onClick={() => go(6)}>
            Claim matrix
          </B>
        </div>
        {docs.map((d) => (
          <div key={d.id} className="item row between">
            <button className="docLink" onClick={() => open(d)}>
              <FileText />
              <span>
                <b>{d.name}</b>
                <small>
                  DOC-{short(d.id)} · {d.format} · {time(d.created)}
                </small>
              </span>
            </button>
            <div className="row">
              <span className={d.claims.length ? "good" : "warn"}>
                {d.claims.length} claims · {d.status}
              </span>
              {d.format === "statement" && (
                <B size="icon" title="Edit statement" onClick={() => set(d)}>
                  <Pencil />
                </B>
              )}
              <B
                size="icon"
                disabled={busy}
                title="Reprocess"
                onClick={() =>
                  change("cases/" + c.id + "/extract", "POST", {
                    documentId: d.id,
                  })
                }
              >
                <RefreshCw />
              </B>
              <B
                size="icon"
                disabled={busy}
                title="Remove document"
                onClick={() =>
                  confirm("Remove " + d.name + " and associated findings?") &&
                  change("evidence/" + d.id, "DELETE")
                }
              >
                <Trash2 />
              </B>
            </div>
          </div>
        ))}
        {!docs.length && (
          <Empty>
            {q
              ? "No matching evidence."
              : "Add a statement or upload a text-based document to begin."}
          </Empty>
        )}
      </section>
      {edit !== undefined && (
        <Modal
          close={() => set(undefined)}
          title={edit ? "Edit statement" : "New statement"}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const values = Object.fromEntries(new FormData(e.currentTarget));
              if (
                await change(
                  edit ? "evidence/" + edit.id : "evidence/upload",
                  edit ? "PATCH" : "POST",
                  { ...values, caseId: c.id },
                )
              )
                set(undefined);
            }}
          >
            <label>
              Source name
              <input
                name="name"
                defaultValue={edit?.name}
                required
                maxLength={140}
                placeholder="Receiving log"
              />
            </label>
            <label>
              Statement
              <textarea
                rows={8}
                required
                name="text"
                maxLength={100000}
                defaultValue={edit?.text}
                placeholder="Shipment K17 contained 120 crates."
              />
            </label>
            <p>
              Use fictional data only. For rules mode, use one clear statement
              per sentence and repeat the subject. Editing may replace affected
              reviews.
            </p>
            <B variant="default" disabled={busy}>
              {busy ? "Analyzing…" : "Save and analyze"}
            </B>
          </form>
        </Modal>
      )}
    </>
  );
}
export function Explorer() {
  const { c, change, focus, busy, go } = useApp();
  const [selected, pick] = useState(focus),
    [q, search] = useState(""),
    [type, ft] = useState(""),
    [status, fs] = useState(""),
    [strength, fe] = useState(""),
    [doc, fd] = useState(""),
    [result, fr] = useState(""),
    [date, sort] = useState(false),
    [draft, editDraft] = useState({ id: "", note: "" });
  const claims = all(c);
  const list = c.findings.filter(
    (f) =>
      (!type || f.type === type) &&
      (!result || result === f.result) &&
      (!status || status === f.status) &&
      (!strength || strength === f.strength) &&
      (!doc ||
        claims.some((a) => a.documentId === doc && f.claims.includes(a.id))) &&
      (
        f.title +
        f.reason +
        claims
          .filter((a) => f.claims.includes(a.id))
          .map((a) => a.sourceExcerpt)
          .join()
      )
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  if (date) list.sort((a, b) => b.created.localeCompare(a.created));
  const f = list.find((x) => x.id === selected) || list[0];
  const note = draft.id === f?.id ? draft.note : "";
  function write(note: string) {
    editDraft({ id: f.id, note });
  }
  async function review(action: string, status?: Status) {
    if (
      await change("findings/" + f.id + "/review", "PATCH", {
        action,
        status,
        note,
      })
    )
      write("");
  }
  return (
    <>
      <div className="row filters">
        <input
          aria-label="Search findings"
          placeholder="Search findings"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <Filters
          label="All types"
          value={type}
          set={ft}
          options={unique(c.findings.map((f) => f.type))}
        />
        <Filters
          label="All outcomes"
          value={result}
          set={fr}
          options={[...classes]}
        />
        <Filters
          label="All reviews"
          value={status}
          set={fs}
          options={[...statuses]}
        />
        <Filters
          label="All strengths"
          value={strength}
          set={fe}
          options={["Strong", "Moderate", "Uncertain"]}
        />
        <Filters
          label="All documents"
          value={doc}
          set={fd}
          options={c.docs.map((d) => [d.id, d.name])}
        />
        <select aria-label="Sort" onChange={(e) => sort(!!+e.target.value)}>
          <option value="0">Relevance</option>
          <option value="1">Newest</option>
        </select>
      </div>
      {!f ? (
        <Empty>
          {c.findings.length
            ? "No matching findings."
            : "Add comparable statements about the same event to see findings."}
        </Empty>
      ) : (
        <div className="split">
          <aside className="panel list">
            {list.map((x) => (
              <button
                key={x.id}
                onClick={() => {
                  pick(x.id);
                  write("");
                }}
                className={x.id === f.id ? "chosen" : ""}
              >
                <Flag f={x} />
                <b>{x.title}</b>
                <small>
                  {x.claims
                    .slice(0, 2)
                    .map((id) => claims.find((a) => a.id === id)?.value)
                    .join(" · ")}
                </small>
                <small>
                  {x.status} · {x.strength}
                </small>
              </button>
            ))}
          </aside>
          <section className="panel stack" key={f.id}>
            <div className="row between">
              <Flag f={f} />
              <span className="mono">
                F-{short(f.id)} · {f.status}
              </span>
            </div>
            <h2>{f.title}</h2>
            <div className="pair">
              {f.claims.map((id) => {
                const a = claims.find((x) => x.id === id)!;
                return (
                  <div className="quote" key={id}>
                    <small>
                      Claim{" "}
                      {f.claims.indexOf(id) === 0
                        ? "A"
                        : f.claims.indexOf(id) === 1
                          ? "B"
                          : f.claims.indexOf(id) + 1}{" "}
                      · {a.entity} · {a.predicate}
                    </small>
                    <Source a={a} />
                    <blockquote>
                      “<Highlight a={a} />”
                    </blockquote>
                    <small>
                      DOC-{short(a.documentId)} · CL-{short(a.id)}
                    </small>
                    <p>
                      Normalized · {norm(a)} · {a.modality} · {a.polarity}{" "}
                      {a.qualifiers.join(", ")}
                    </p>
                  </div>
                );
              })}
            </div>
            <div className="reasoning">
              <h3>
                {f.method} · {f.strength} evidence
              </h3>
              <p>{f.reason}</p>
              <dl>
                <dt>Compared context</dt>
                <dd>{f.context || "Reanalyse this case for context."}</dd>
                <dt>Analysis</dt>
                <dd>{f.origin || f.method}</dd>
                {f.semantic && (
                  <>
                    <dt>Semantic result</dt>
                    <dd>{f.semantic}</dd>
                  </>
                )}
                <dt>Assumptions</dt>
                <dd>
                  {f.assumptions?.join(" ") ||
                    "No additional assumptions flagged."}
                </dd>
                <dt>Follow-up</dt>
                <dd>{f.question}</dd>
              </dl>
            </div>
            <div>
              <h3>Investigator review</h3>
              <p>
                Confirmation applies only to the inconsistency. It does not
                establish wrongdoing.
              </p>
            </div>
            <textarea
              aria-label="Investigator notes"
              placeholder="Add an investigator note…"
              value={note}
              onChange={(e) => write(e.target.value)}
            />
            <div className="row">
              <B disabled={busy || !note.trim()} onClick={() => review("note")}>
                Save note
              </B>
              <B
                disabled={
                  busy ||
                  f.status === "Confirmed" ||
                  !["Contradiction", "Possible contradiction"].includes(
                    f.result,
                  )
                }
                variant="default"
                onClick={() => review("decision", "Confirmed")}
              >
                Confirm inconsistency
              </B>
              <B
                disabled={busy || f.status === "Dismissed"}
                onClick={() => review("decision", "Dismissed")}
              >
                Dismiss false positive
              </B>
              <B
                disabled={busy || f.status === "Clarification requested"}
                onClick={() => review("decision", "Clarification requested")}
              >
                Request clarification
              </B>
              {f.status !== "Pending" && (
                <B disabled={busy} onClick={() => review("undo")}>
                  <Undo2 />
                  Undo decision
                </B>
              )}
              <B onClick={() => go(5, f.id)}>View graph</B>
            </div>
            {f.history
              .slice()
              .reverse()
              .map((h) => (
                <div className="item" key={h.id}>
                  <small>
                    {time(h.at)} · {h.action} · {h.status}
                  </small>
                  {h.note}
                </div>
              ))}
          </section>
        </div>
      )}
    </>
  );
}
