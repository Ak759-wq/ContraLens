import { useMemo, useState } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  Position,
  MarkerType,
} from "@xyflow/react";
import { graph } from "../lib/graph";
import { useApp, Highlight, Source, Flag, Empty, Filters } from "./shared";
import { all, events, unique, conflict, short } from "../lib/types";
import { Button as B } from "./ui/button";
export function Timeline() {
  const { c, go } = useApp(),
    [entity, fe] = useState(""),
    [doc, fd] = useState(""),
    [status, fs] = useState("");
  const groups = events(c).filter(
    (g) =>
      (!entity || g.claims.some((a) => a.entity === entity)) &&
      (!doc || g.docs.includes(doc)) &&
      (!status || !!g.conflicts.length === (status === "Conflict")),
  );
  const unknown = groups.filter((g) => g.date === "Undated");
  function entry(g: (typeof groups)[number]) {
    const sources = [
      ...new Map(
        g.claims.map((a) => [
          a.documentId + "-" + a.sourceLocation.characterStart,
          a,
        ]),
      ).values(),
    ];
    return (
      <details className="panel eventRow" key={g.id}>
        <summary>
          <b>
            {g.date} {g.time} · {g.title}
          </b>
          <small>
            {g.claims.length} claims ·{" "}
            {c.docs
              .filter((d) => g.docs.includes(d.id))
              .map((d) => d.name)
              .join(", ")}
          </small>
          <span className={g.conflicts.length ? "bad" : ""}>
            {g.conflicts.length
              ? g.conflicts.length + " flagged"
              : "No conflict flagged"}
          </span>
        </summary>
        {sources.map((a) => (
          <div className="item" key={a.id}>
            <Source a={a} />
            <p>
              <Highlight a={a} />
            </p>
          </div>
        ))}
        {g.conflicts.map((id) => (
          <B key={id} size="sm" onClick={() => go(3, id)}>
            <Flag f={c.findings.find((f) => f.id === id)!} />
          </B>
        ))}
      </details>
    );
  }
  return (
    <>
      <div className="row">
        <Filters
          value={entity}
          set={fe}
          label="All entities"
          options={unique(all(c).map((a) => a.entity))}
        />
        <Filters
          value={doc}
          set={fd}
          label="All documents"
          options={c.docs.map((d) => [d.id, d.name])}
        />
        <Filters
          value={status}
          set={fs}
          label="All events"
          options={["Conflict", "No conflict"]}
        />
      </div>
      {!groups.length && <Empty>No matching events.</Empty>}
      {groups.filter((g) => g.date !== "Undated").map(entry)}
      {!!unknown.length && (
        <details className="stack">
          <summary>Undated events ({unknown.length})</summary>
          {unknown.map(entry)}
        </details>
      )}
    </>
  );
}
export function Matrix() {
  const { c, open } = useApp(),
    claims = all(c),
    keys = unique(claims.map((x) => x.key));
  const incompatible = new Set(
    c.findings.filter(conflict).flatMap((f) => f.claims),
  );
  if (!claims.length) return <Empty>No extracted claims to compare.</Empty>;
  return (
    <>
      <p>
        Select a value for the original excerpt. A dash means no matching claim
        was extracted. Red marks potential conflicts.
      </p>
      <div className="panel scroll">
        <table>
          <thead>
            <tr>
              <th>Fact / context</th>
              {c.docs.map((d) => (
                <th key={d.id}>{d.name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {keys.map((k) => {
              const row = claims.filter((a) => a.key === k),
                a = row[0];
              return (
                <tr key={k}>
                  <th>
                    {a.entity} · {a.predicate}
                    <small>
                      {a.eventId} {a.predicate !== "Date" && a.date}{" "}
                      {a.qualifiers.join(" ")}
                    </small>
                  </th>
                  {c.docs.map((d) => {
                    const values = row.filter((x) => x.documentId === d.id);
                    return (
                      <td key={d.id}>
                        {values.length
                          ? values.map((v) => (
                              <button
                                className={
                                  incompatible.has(v.id) ? "bad" : "source"
                                }
                                key={v.id}
                                onClick={() => open(d, v)}
                              >
                                {v.polarity === "negative" ? "not " : ""}
                                {v.value}
                              </button>
                            ))
                          : "—"}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
export function Graph() {
  const { c, go, focus, open } = useApp(),
    initial = focus || c.findings.find(conflict)?.id || c.findings[0]?.id || "",
    [selected, pick] = useState(initial),
    [expand, widen] = useState(false),
    [q, search] = useState(""),
    [rel, filter] = useState("");
  const g = useMemo(() => graph(c), [c]),
    matches = g.nodes.filter((x) =>
      x.label.toLowerCase().includes(q.toLowerCase()),
    );
  const seed = selected || matches[0]?.id,
    near = new Set<string>();
  if (selected || q || g.nodes.length > 36) near.add(seed);
  for (let i = 0; i < 2; i++) {
    const ids = new Set(near);
    for (const e of g.edges)
      if (ids.has(e.source) || ids.has(e.target)) {
        near.add(e.source);
        near.add(e.target);
      }
  }
  const focusFinding = c.findings.find((f) => f.id === selected);
  if (focusFinding) {
    near.clear();
    near.add(selected);
    for (const id of focusFinding.claims) {
      near.add(id);
      const doc = all(c).find((a) => a.id === id)?.documentId;
      if (doc) near.add(doc);
    }
  }
  const central = new Set(near);
  if (expand)
    for (const e of g.edges)
      if (central.has(e.source) || central.has(e.target)) {
        near.add(e.source);
        near.add(e.target);
      }
  const links = g.edges.filter((e) => !rel || rel === e.label);
  const visible = g.nodes
    .filter(
      (x) =>
        (!near.size || near.has(x.id)) &&
        (!rel || links.some((e) => e.source === x.id || e.target === x.id)),
    )
    .sort((a, b) => Number(b.id === seed) - Number(a.id === seed))
    .slice(0, 60);
  const columns = ["Document", "Claim", "Finding", "Entity", "Event"];
  const nodes = columns.flatMap((kind, j) => {
    const list = visible.filter((x) => x.kind === kind);
    return list.map((x, i) => ({
      id: x.id,
      data: {
        label: (
          <>
            <small>{kind}</small>
            <span title={x.label}>
              {x.label.slice(0, 54)}
              {x.label.length > 54 ? "…" : ""}
            </span>
          </>
        ),
      },
      position: {
        x: j * 365,
        y: (i - (list.length - 1) / 2) * 135,
      },
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
      className:
        "gNode " +
        kind +
        (x.alert ? " alert" : "") +
        (selected === x.id ? " active" : ""),
      style: {
        opacity: expand && central.size && !central.has(x.id) ? 0.38 : 1,
      },
      draggable: false,
    }));
  });
  const ids = new Set(nodes.map((n) => n.id));
  const edges = links
    .filter((e) => ids.has(e.source) && ids.has(e.target))
    .map((e) => ({
      ...e,
      type: e.label === "Contains" ? "straight" : "default",
      style: {
        stroke: e.label.toLowerCase().includes("contradict")
          ? "var(--bad)"
          : selected && [e.source, e.target].includes(selected)
            ? "var(--accent)"
            : "var(--edge)",
        opacity:
          expand && (!central.has(e.source) || !central.has(e.target))
            ? 0.28
            : 1,
        strokeWidth: e.label.includes("contradict") ? 2.7 : 1.6,
      },
      labelStyle: { fontSize: 10, fill: "var(--ink)" },
      labelBgStyle: { fill: "var(--surface)" },
      markerEnd: { type: MarkerType.ArrowClosed },
    }));
  const n = g.nodes.find((x) => x.id === selected),
    f = c.findings.find((x) => x.id === selected),
    d = c.docs.find((x) => x.id === selected),
    a = all(c).find((x) => x.id === selected);
  return (
    <>
      <div className="row">
        <input
          aria-label="Search nodes"
          placeholder="Search nodes"
          value={q}
          onChange={(e) => {
            search(e.target.value);
            pick("");
          }}
        />
        <Filters
          label="All relationships"
          value={rel}
          set={filter}
          options={unique(g.edges.map((e) => e.label))}
        />
        <Filters
          label="Focus finding"
          value={f?.id || ""}
          set={(id) => {
            pick(id);
            widen(false);
            filter("");
            search("");
          }}
          options={c.findings.map((f) => [f.id, short(f.id) + " · " + f.title])}
        />
        <B
          onClick={() => {
            pick(initial);
            widen(false);
            filter("");
            search("");
          }}
        >
          Reset
        </B>
        <B
          aria-pressed={expand}
          disabled={!selected}
          onClick={() => widen(!expand)}
        >
          {expand ? "Focus selection" : "Expand neighborhood"}
        </B>
      </div>
      {q && (
        <div className="row">
          {matches.slice(0, 8).map((x) => (
            <B key={x.id} size="sm" onClick={() => pick(x.id)}>
              {x.label}
            </B>
          ))}
        </div>
      )}
      <div className="graphArea">
        <div className="canvas">
          {nodes.length ? (
            <ReactFlow
              key={selected + rel + q + expand}
              nodes={nodes}
              edges={edges}
              fitView
              minZoom={0.1}
              onNodeClick={(_, x) => pick(x.id)}
            >
              <Background />
              <Controls showInteractive={false} />
            </ReactFlow>
          ) : (
            <Empty>No matching nodes.</Empty>
          )}
        </div>
        {n && (
          <section className="panel stack">
            <small>{n.kind}</small>
            <h3>{n.label}</h3>
            {f && (
              <>
                <Flag f={f} />
                <p>{f.reason}</p>
                <B onClick={() => go(3, f.id)}>Review finding</B>
              </>
            )}
            {a && (
              <>
                <p>
                  <Highlight a={a} />
                </p>
                <Source a={a} />
              </>
            )}
            {d && <B onClick={() => open(d)}>Open source</B>}
            <h3>Connected evidence</h3>
            {g.edges
              .filter((e) => e.source === selected || e.target === selected)
              .map((e) => {
                const other = g.nodes.find(
                  (x) => x.id === (e.source === selected ? e.target : e.source),
                );
                return (
                  other && (
                    <button
                      className="source"
                      key={e.id}
                      onClick={() => pick(other.id)}
                    >
                      {other.kind} · {other.label}
                    </button>
                  )
                );
              })}
          </section>
        )}
      </div>
      <p>
        Showing {nodes.length} of {g.nodes.length} nodes. Select a node to
        isolate its nearby evidence.
      </p>
    </>
  );
}
