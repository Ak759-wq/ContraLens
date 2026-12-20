import { useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  ResponsiveContainer,
  LabelList,
} from "recharts";
import {
  Archive,
  RotateCcw,
  Pencil,
  Trash2,
  Plus,
  FilePlus,
  Network,
  ArrowRight,
} from "lucide-react";
import { Button as B } from "./ui/button";
import {
  useApp,
  Modal,
  Empty,
  Flag,
  Filters,
  time,
  api,
  Workspace,
} from "./shared";
import {
  analysisMode,
  all,
  Case,
  conflict,
  events,
  unique,
  short,
} from "../lib/types";
import { demos } from "../lib/demo";
export function Cases({ welcome = false }: { welcome?: boolean } = {}) {
  const { c, choose, change, busy, refresh, error, data } = useApp();
  const [editing, set] = useState<Case | null | undefined>(),
    [q, search] = useState(""),
    [filter, by] = useState(""),
    [archive, toggle] = useState(false);
  const list = data.cases.filter(
    (x) =>
      x.archived === archive &&
      (!filter || filter === x.category) &&
      (x.name + x.category + x.description)
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  async function create(demo: number) {
    const x = await change("cases", "POST", { demo });
    if (x) choose(x.id, 3);
  }
  async function remove(x: Case) {
    if (
      !confirm(
        "Permanently delete " + x.name + " with all evidence and decisions?",
      )
    )
      return;
    try {
      await api("cases/" + x.id, "DELETE");
      const d = await api<Workspace>("cases");
      refresh(d);
      if (x.id === c?.id) choose(d.cases[0]?.id || "", 1);
    } catch (e) {
      error(String(e));
    }
  }
  const start = (
    <B
      variant={welcome ? "outline" : "default"}
      disabled={busy}
      onClick={() => set(null)}
    >
      <Plus />
      New case
    </B>
  );
  const examples = (
    <div className="demoChoices">
      {demos.map((d, i) => (
        <button
          key={d.name}
          disabled={busy}
          onClick={() => create(i)}
          className="demoChoice"
        >
          <span
            className="demoImage"
            style={{ backgroundImage: "url(/" + i + ".webp)" }}
          />
          <span className="demoSummary">
            <small>
              Case 0{i + 1} · {d.category}
            </small>
            <strong>{d.name}</strong>
            <span>{d.description}</span>
            <small>
              {d.docs.length} documents <ArrowRight size={16} />
            </small>
          </span>
        </button>
      ))}
    </div>
  );
  return (
    <>
      {!c && (
        <section className="panel introCase">
          <h2>{welcome ? "Start an investigation" : "No cases here yet"}</h2>
          <p>
            Two records give different counts for the same shipment. Compare the
            original statements and review the discrepancy.
          </p>
          <div className="row">
            <B disabled={busy} variant="default" onClick={() => create(0)}>
              Try the demo investigation <ArrowRight />
            </B>
            {start}
          </div>
        </section>
      )}
      {c && (
        <>
          <div className="row between">
            <div className="row">
              <input
                aria-label="Search cases"
                placeholder="Search cases"
                value={q}
                onChange={(e) => search(e.target.value)}
              />
              <Filters
                label="All categories"
                value={filter}
                set={by}
                options={unique(data.cases.map((x) => x.category))}
              />
              <B onClick={() => toggle(!archive)}>
                {archive ? "Active" : "Archived"} cases
              </B>
            </div>
            {start}
          </div>
          <section className="panel">
            {list.map((x) => (
              <div className="row item between" key={x.id}>
                <button className="caseLink" onClick={() => choose(x.id)}>
                  <span className="mono">
                    {x.demo !== undefined ? "DEMO · " : ""}CASE-{short(x.id)} ·{" "}
                    {x.category}
                  </span>
                  <h3>{x.name}</h3>
                  <p>{x.description}</p>
                  <small>
                    {x.docs.length} documents ·{" "}
                    {x.findings.filter(conflict).length} potential conflicts
                  </small>
                </button>
                <div className="row">
                  <B size="icon" title="Edit case" onClick={() => set(x)}>
                    <Pencil />
                  </B>
                  <B
                    size="icon"
                    title={archive ? "Restore" : "Archive"}
                    onClick={() =>
                      confirm(
                        (archive ? "Restore " : "Archive ") + x.name + "?",
                      ) &&
                      change("cases/" + x.id, "PATCH", { archived: !archive })
                    }
                  >
                    {archive ? <RotateCcw /> : <Archive />}
                  </B>
                  <B title="Delete case" size="icon" onClick={() => remove(x)}>
                    <Trash2 />
                  </B>
                  <B onClick={() => choose(x.id)}>
                    Open
                    <ArrowRight />
                  </B>
                </div>
              </div>
            ))}
            {!list.length && (
              <Empty>
                No cases here yet. Create a case or choose a fictional demo
                below.
              </Empty>
            )}
          </section>
        </>
      )}
      <div className="demoHeading">
        <h3>{c ? "Load a fresh demo case" : "Explore fictional cases"}</h3>
        {!c && (
          <p>
            Choose a case to open its contradictions. Case tools in the menu
            open the warehouse demo until you select a case.
          </p>
        )}
      </div>
      {examples}
      <p>
        {data.storage}.{" "}
        {data.storage.startsWith("Browser") &&
          "Clearing site data, cookie expiry or a different browser will remove access. Export reports before leaving."}{" "}
        Use fictional evidence only.{" "}
        {data.live && "New investigations send evidence to OpenRouter."}
      </p>
      {editing !== undefined && (
        <Modal
          title={editing ? "Edit case" : "New case"}
          close={() => set(undefined)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const x = await change(
                editing ? "cases/" + editing.id : "cases",
                editing ? "PATCH" : "POST",
                Object.fromEntries(new FormData(e.currentTarget)),
              );
              if (x) {
                set(undefined);
                if (!editing) choose(x.id, 2);
              }
            }}
          >
            <label>
              Case name
              <input
                name="name"
                required
                maxLength={140}
                defaultValue={editing?.name}
              />
            </label>
            <label>
              Category
              <input
                name="category"
                required
                maxLength={140}
                defaultValue={editing?.category || "General"}
              />
            </label>
            <label>
              Description
              <textarea
                name="description"
                maxLength={2000}
                defaultValue={editing?.description}
              />
            </label>
            <B variant="default" disabled={busy}>
              {editing ? "Save changes" : "Create case"}
            </B>
          </form>
        </Modal>
      )}
    </>
  );
}
export function Overview() {
  const { c, go } = useApp(),
    fs = c.findings,
    alerts = fs.filter(conflict),
    claims = all(c),
    dates = events(c).filter((d) => d.date !== "Undated");
  const next =
    alerts.find((f) => f.status === "Pending") ||
    alerts.find((f) => f.status === "Clarification requested");
  const step = !c.docs.length
    ? 0
    : !claims.length
      ? 1
      : !fs.length
        ? 2
        : next
          ? 3
          : 4;
  const bars = unique(alerts.map((f) => f.type)).map((type) => ({
    type,
    count: alerts.filter((f) => f.type === type).length,
  }));
  const metrics: [string, number, number][] = [
    ["Documents", c.docs.length, 2],
    ["Extracted claims", claims.length, 6],
    ["Potential conflicts", alerts.length, 3],
    [
      "Consistent claims",
      unique(
        fs.filter((f) => f.result === "Consistent").flatMap((f) => f.claims),
      ).length,
      3,
    ],
    [
      "Ambiguous claims",
      unique(
        fs
          .filter((f) =>
            ["Possible contradiction", "Insufficient information"].includes(
              f.result,
            ),
          )
          .flatMap((f) => f.claims),
      ).length,
      3,
    ],
    [
      "Pending reviews",
      alerts.filter((f) =>
        ["Pending", "Clarification requested"].includes(f.status),
      ).length,
      3,
    ],
    [
      "Completed reviews",
      fs.filter((f) => ["Confirmed", "Dismissed"].includes(f.status)).length,
      3,
    ],
  ];
  return (
    <>
      <div className="row between">
        <div>
          <h2>{c.name}</h2>
          <p>{c.description}</p>
        </div>
        <div className="row">
          <B onClick={() => go(5)}>
            <Network />
            Graph
          </B>
          <B variant="default" onClick={() => go(2)}>
            <FilePlus />
            Add evidence
          </B>
        </div>
      </div>
      <section className="workflow">
        <ol>
          {["Evidence", "Extract claims", "Analyse", "Review", "Report"].map(
            (title, i) => (
              <li key={title} aria-current={step === i ? "step" : undefined}>
                {i > 0 && <ArrowRight size={14} />}
                {title}
              </li>
            ),
          )}
        </ol>
        <button
          className="source"
          onClick={() => go(step < 3 ? 2 : step === 3 ? 3 : 8, next?.id)}
        >
          {
            [
              "Add your first statement",
              "Check text and reprocess",
              "Add a comparable account",
              next?.status === "Pending"
                ? "Review next conflict"
                : "Check requested clarification",
              "Prepare report",
            ][step]
          }{" "}
          →
        </button>
      </section>
      <div className="metrics">
        {metrics.map(([name, n, page], i) => (
          <button key={name} onClick={() => go(page)}>
            <span>{name}</span>
            <strong
              className={["", "", "bad", "good", "warn", "warn", "good"][i]}
            >
              {n}
            </strong>
          </button>
        ))}
      </div>
      <div className="pair">
        <section className="panel">
          <h3>Conflicts by category</h3>
          {bars.length ? (
            <div style={{ height: 210 }}>
              <ResponsiveContainer>
                <BarChart
                  layout="vertical"
                  data={bars}
                  margin={{ right: 32, top: 10 }}
                >
                  <XAxis type="number" hide />
                  <YAxis
                    type="category"
                    dataKey="type"
                    axisLine={false}
                    tickLine={false}
                    width={90}
                    tick={{ fill: "var(--muted)", fontSize: 12 }}
                  />
                  <Bar
                    dataKey="count"
                    fill="var(--accent)"
                    maxBarSize={16}
                    radius={[0, 3, 3, 0]}
                  >
                    <LabelList
                      dataKey="count"
                      position="right"
                      fill="var(--ink)"
                      fontSize={12}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <Empty>No conflicts detected.</Empty>
          )}
        </section>
        <section className="panel">
          <h3>Recent findings</h3>
          {fs
            .slice()
            .sort((a, b) => b.created.localeCompare(a.created))
            .slice(0, 5)
            .map((f) => (
              <button
                className="item row between"
                key={f.id}
                onClick={() => go(3, f.id)}
              >
                {f.title}
                <Flag f={f} />
              </button>
            ))}
          {!fs.length && (
            <Empty>
              Findings appear after comparable claims are extracted.
            </Empty>
          )}
        </section>
        <section className="panel">
          <h3>Document coverage</h3>
          <p>
            {c.docs.filter((d) => d.claims.length).length} of {c.docs.length}{" "}
            documents yielded claims
          </p>
          {c.docs.map((d) => (
            <button
              className="item row between"
              key={d.id}
              onClick={() => go(2)}
            >
              {d.name}
              <small>
                {d.claims.length} · {d.status}
              </small>
            </button>
          ))}
        </section>
        <section className="panel">
          <h3>Activity</h3>
          {c.activity.slice(0, 5).map((a) => (
            <div className="item row between" key={a.id}>
              {a.message}
              <small>{time(a.at)}</small>
            </div>
          ))}
        </section>
        <section className="panel">
          <h3>Timeline</h3>
          {dates.slice(0, 4).map((d) => (
            <button
              className="item row between"
              key={d.id}
              onClick={() => go(4)}
            >
              {d.date} {d.time} · {d.title}
              <small>{d.claims.length} claims</small>
            </button>
          ))}
          {!dates.length && <Empty>No dated events.</Empty>}
        </section>
      </div>
    </>
  );
}
export function Settings() {
  const { data, c, change, busy } = useApp(),
    [msg, set] = useState("");
  const entities = unique(all(c).map((a) => a.entity));
  const variants = new Map<string, string>(),
    similar: string[][] = [];
  for (const name of entities) {
    const normalized = name.replace(/[\s-]/g, ""),
      first = variants.get(normalized);
    if (first) similar.push([first, name]);
    else variants.set(normalized, name);
    if (similar.length === 6) break;
  }
  return (
    <>
      <section className="panel stack">
        <h3>Analysis settings</h3>
        <p>
          {data.storage} ·{" "}
          {c.demo !== undefined
            ? "Synthetic case · deterministic rules"
            : analysisMode(c)}{" "}
          {data.live && " · Configured model · " + data.model}
        </p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const fields = new FormData(e.currentTarget),
              aliases = { ...c.aliases };
            const a = String(fields.get("alias")),
              b = String(fields.get("canonical")).trim();
            if (a && b) aliases[a] = b;
            const result = await change("cases/" + c.id, "PATCH", {
              aliases,
              tolerance: Number(fields.get("tol")),
            });
            set(result ? "Saved and reanalyzed." : "");
          }}
        >
          <label>
            Numerical tolerance (%)
            <input
              name="tol"
              type="number"
              min={0}
              max={50}
              step=".1"
              defaultValue={c.tolerance}
              required
            />
          </label>
          <p>
            Estimates additionally use a 5% margin. Strength labels describe
            rule support, not probabilities.
          </p>
          <h3>Entity resolution</h3>
          <p>
            Only merge subjects you have verified as referring to the same
            entity.
          </p>
          {similar.map(([a, b]) => (
            <p className="warn" key={a + b}>
              Check spelling variants in the original documents before merging “
              {a}” and “{b}”.
            </p>
          ))}
          <div className="row">
            <select name="alias" aria-label="Source entity">
              <option value="">Select subject</option>
              {unique(
                all(c).map((a) =>
                  a.subject.toLowerCase().replace(/^(the|a|an) /, ""),
                ),
              ).map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <input
              name="canonical"
              maxLength={120}
              placeholder="Canonical name"
              aria-label="Canonical name"
            />
          </div>
          {Object.entries(c.aliases).map(([a, b]) => (
            <div key={a} className="row">
              {a} → {b}
              <B
                type="button"
                onClick={() =>
                  change("cases/" + c.id, "PATCH", {
                    aliases: Object.fromEntries(
                      Object.entries(c.aliases).filter(([x]) => x !== a),
                    ),
                  })
                }
              >
                Remove alias
              </B>
            </div>
          ))}
          <div className="row">
            <B variant="default" disabled={busy}>
              Save and reanalyze
            </B>
            <span className="good">{msg}</span>
          </div>
        </form>
      </section>
      <section className="panel">
        <h3>Privacy and verification</h3>
        <p>
          Use fictional evidence only. This workspace is linked to a browser
          cookie.{" "}
          {data.storage.startsWith("Browser") &&
            "Encrypted browser storage is local to this device. Clearing site data or losing the session cookie removes access. Export your reports regularly. "}
          {data.live
            ? "New cases send evidence to OpenRouter for extraction and semantic review."
            : "Rules run on this server. OpenRouter is not configured."}{" "}
          Inspect exact quotes before confirming findings. No finding
          establishes wrongdoing.
        </p>
      </section>
    </>
  );
}
