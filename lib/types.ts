import { z } from "zod";
export const predicates = [
  "Quantity",
  "Date",
  "Time",
  "Location",
  "Status",
  "Color",
  "Identity",
  "Order",
  "Description",
] as const;
export const classes = [
  "Contradiction",
  "Possible contradiction",
  "Consistent",
  "Insufficient information",
  "Unrelated claims",
] as const;
export const statuses = [
  "Pending",
  "Confirmed",
  "Dismissed",
  "Clarification requested",
] as const;
export const label = z.string().trim().min(1).max(140);
export const CaseInput = z.object({
  name: label,
  category: label.default("General"),
  description: z.string().max(2000).default(""),
});
export const Atom = z.object({
  subject: label,
  predicate: z.enum(predicates),
  value: z.string().min(1).max(220),
  eventId: z.string().max(120),
  date: z.string().max(60),
  time: z.string().max(60),
  location: z.string().max(120),
  modality: z.enum(["certain", "estimated", "possible", "reported"]),
  polarity: z.enum(["positive", "negative", "unknown"]),
  qualifiers: z.array(z.string().max(150)),
  sourceExcerpt: z.string().min(1).max(2000),
});
export type Raw = z.infer<typeof Atom>;
export type Loc = {
  page?: number;
  paragraph?: number;
  record?: number;
  characterStart: number;
  characterEnd: number;
};
export type Claim = Raw & {
  id: string;
  caseId: string;
  documentId: string;
  normalizedValue: string | number | boolean;
  unit?: string;
  sourceLocation: Loc;
  range?: [number, number];
  entity: string;
  key: string;
};
export type Doc = {
  id: string;
  caseId: string;
  hash: string;
  name: string;
  size: number;
  format: string;
  created: string;
  text: string;
  segments: {
    text: string;
    start: number;
    page?: number;
    paragraph?: number;
    record?: number;
  }[];
  status: string;
  claims: Claim[];
};
export type Answer = {
  text: string;
  citations: string[];
  groups?: { title: string; text: string; citations: string[] }[];
  mode?: string;
};
export type Verdict = (typeof classes)[number];
export type Status = (typeof statuses)[number];
export type Review = {
  id: string;
  status: Status;
  note: string;
  at: string;
  action: string;
};
export type Finding = {
  id: string;
  title: string;
  claims: string[];
  type: string;
  result: Verdict;
  strength: "Strong" | "Moderate" | "Uncertain";
  method: string;
  context: string;
  assumptions: string[];
  origin: "Deterministic rule" | "Semantic reasoning" | "Hybrid analysis";
  semantic?: string;
  reason: string;
  question: string;
  status: Status;
  history: Review[];
  created: string;
};
export type Case = z.infer<typeof CaseInput> & {
  modelWarning?: string;
  conversation?: { question: string; answer: Answer; at: string }[];
  superseded?: { title: string; id: string; history: Review[]; at: string }[];
  id: string;
  demo?: number;
  archived: boolean;
  docs: Doc[];
  findings: Finding[];
  aliases: Record<string, string>;
  tolerance: number;
  activity: { id: string; message: string; at: string }[];
};
export const conflict = (f: Finding) =>
  f.result === "Contradiction" || f.result === "Possible contradiction";
export const where = (c: Claim) =>
  [
    c.sourceLocation.page && "p. " + c.sourceLocation.page,
    c.sourceLocation.record && "Record " + c.sourceLocation.record,
    c.sourceLocation.paragraph && "¶ " + c.sourceLocation.paragraph,
  ]
    .filter(Boolean)
    .join(" · ");
export const norm = (c: Claim) => {
  const countable = [
    "crate",
    "box",
    "unit",
    "item",
    "pallet",
    "package",
    "bottle",
    "container",
    "bag",
    "parcel",
    "barrel",
    "carton",
    "hour",
    "piece",
    "vehicle",
  ];
  const u = c.unit || "";
  const plural =
    countable.includes(u) && c.normalizedValue !== 1
      ? u === "box"
        ? "boxes"
        : u + "s"
      : u;
  return String(c.normalizedValue) + (u ? " " + plural : "");
};
export const all = (c: Case) => c.docs.flatMap((d) => d.claims);
export const stamp = () => new Date().toISOString();
export const short = (id: string) => id.slice(0, 7).toUpperCase();
export function unique<T>(a: T[]) {
  return [...new Set(a)];
}
export function analysisMode(c?: Case) {
  if (
    c?.docs.some((d) => d.status.includes("OpenRouter")) ||
    c?.findings.some((f) => f.semantic)
  )
    return "Hybrid AI mode";
  if (
    c?.modelWarning ||
    c?.docs.some((d) => /model unavailable|model returned/.test(d.status))
  )
    return "AI unavailable — deterministic fallback";
  return "Deterministic mode";
}
export function events(c: Case) {
  const groups = new Map<string, Claim[]>();
  const flags = new Map<string, string[]>();
  for (const f of c.findings.filter(conflict))
    for (const id of f.claims) {
      if (!flags.has(id)) flags.set(id, []);
      flags.get(id)!.push(f.id);
    }
  for (const a of all(c)) {
    const event = a.eventId.trim().toLowerCase();
    const key = JSON.stringify([
      a.entity,
      a.date,
      a.time,
      event,
      a.predicate === "Order" ? a.qualifiers[0] : null,
      !a.date && !event
        ? [a.documentId, a.sourceLocation.characterStart]
        : null,
    ]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(a);
  }
  return [...groups]
    .map(([id, claims]) => {
      const a = claims[0];
      const title = [
        a.entity,
        a.eventId || unique(claims.map((x) => x.predicate)).join(", "),
      ].join(" · ");
      const docs = unique(claims.map((x) => x.documentId));
      const conflicts = unique(claims.flatMap((x) => flags.get(x.id) || []));
      return {
        id,
        title,
        date: a.date || "Undated",
        time: a.time,
        claims,
        docs,
        conflicts,
      };
    })
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}
export class Invalid extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
