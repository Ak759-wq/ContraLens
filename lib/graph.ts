import { all, Case, conflict, short } from "./types";
export function graph(c: Case) {
  const nodes = new Map<
    string,
    { id: string; label: string; kind: string; alert: boolean }
  >();
  const edges: { source: string; target: string; label: string; id: string }[] =
    [];
  function node(id: string, label: string, kind: string, alert = false) {
    nodes.set(id, { id, label, kind, alert });
  }
  function link(source: string, target: string, label: string) {
    edges.push({ source, target, label, id: "edge" + edges.length });
  }
  for (const d of c.docs) node(d.id, d.name, "Document");
  for (const a of all(c)) {
    node(a.id, a.subject + " · " + a.value, "Claim");
    link(a.documentId, a.id, "Contains");
    const entity = "entity:" + a.entity;
    node(entity, a.entity, "Entity");
    link(a.id, entity, "Refers to");
    const date = a.date || a.eventId;
    if (date) {
      node("evt:" + date, date, "Event");
      link(a.id, "evt:" + date, "Refers to");
    }
    if (a.predicate === "Order" && a.qualifiers.length) {
      const other = "evt:" + a.qualifiers[0];
      node(other, a.qualifiers[0], "Event");
      link(a.id, other, "Occurs " + a.value.toLowerCase());
    }
  }
  for (const f of c.findings) {
    node(f.id, short(f.id) + " · " + f.title, "Finding", conflict(f));
    for (const id of f.claims) link(id, f.id, "Supports");
    if (conflict(f) && f.status !== "Dismissed")
      link(
        f.claims[0],
        f.claims[1],
        f.status === "Confirmed" ? "Contradicts" : "Potentially contradicts",
      );
  }
  return { nodes: [...nodes.values()], edges };
}
