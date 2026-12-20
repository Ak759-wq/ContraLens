import { Atom, Raw, Claim, Doc } from "./types";
import { digest } from "./parser";
export const dateRx =
  /\b(?:\d{4}-\d\d?-\d\d?|\d\d?[\/-]\d\d?[\/-]\d{4}|(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2},?\s+\d{4}|yesterday|today|tomorrow|last (?:week|night|month|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b/i;
export const timeRx =
  /\b(?:[012]?\d:[0-5]\d\s*(?:am|pm)?|(?:1[012]|[1-9])\s*(?:am|pm))(?:\s*(?:UTC|GMT|EST|EDT|PST|PDT|CET))?\b/i;
export function iso(x: string) {
  if (!x) return "";
  if (/^\d+[-/]\d+[-/]\d{4}$/.test(x)) {
    const [a, b, y] = x.split(/[-/]/).map(Number);
    if (a <= 12 && b <= 12 && a !== b) return x;
    x = y + "-" + (a > 12 ? b : a) + "-" + (a > 12 ? a : b);
  }
  if (!/\d{4}/.test(x)) return x.toLowerCase();
  const d = new Date(x + " 00:00:00 UTC");
  if (!isFinite(+d)) return x;
  const day = x.match(/(?:^\d{4}-\d+-|^[a-z]+ )(\d+)/i)?.[1];
  return day && +day !== d.getUTCDate() ? x : d.toISOString().slice(0, 10);
}
export function clock(x: string) {
  const s = x.toUpperCase(),
    m = s.match(/^(\d+)(?::(\d+))?/);
  if (!m) return x;
  const h = +m[1],
    minutes = +(m[2] || 0);
  if (h > 23 || minutes > 59) return x;
  const offsets: Record<string, number> = {
    UTC: 0,
    GMT: 0,
    EST: -5,
    EDT: -4,
    PST: -8,
    PDT: -7,
    CET: 1,
  };
  const zone = s.match(/(UTC|GMT|EST|EDT|PST|PDT|CET)$/)?.[0];
  if (/AM|PM/.test(s) && (h < 1 || h > 12)) return x;
  const hour =
    (/AM|PM/.test(s) ? (h % 12) + (/PM/.test(s) ? 12 : 0) : h) -
    (zone ? offsets[zone] : 0);
  return (
    String((hour + 24) % 24).padStart(2, "0") +
    ":" +
    String(minutes).padStart(2, "0") +
    (zone ? " UTC" : "")
  );
}
export function clean(x: string) {
  return x
    .trim()
    .toLowerCase()
    .replace(/^(the|a|an)\s+/, "")
    .replace(/\bwhse\.?\b/g, "warehouse")
    .replace(/\bst\.?$/, "street")
    .replace(/\brd\.?$/, "road")
    .replace(/\bave\.?$/, "avenue")
    .replace(/\s+/g, " ");
}
const conversions: Record<string, [number, string]> = {
  kg: [1, "kg"],
  kilogram: [1, "kg"],
  g: [0.001, "kg"],
  gram: [0.001, "kg"],
  tonne: [1000, "kg"],
  m: [1, "m"],
  meter: [1, "m"],
  km: [1000, "m"],
  kilometer: [1000, "m"],
  cm: [0.01, "m"],
  l: [1, "L"],
  liter: [1, "L"],
  ml: [0.001, "L"],
  lb: [0.45359237, "kg"],
  pound: [0.45359237, "kg"],
  usd: [1, "USD"],
  eur: [1, "EUR"],
  gbp: [1, "GBP"],
  dollar: [1, "USD"],
  boxe: [1, "box"],
};
export function quantity(x: string) {
  const nums =
    x
      .replaceAll(",", "")
      .match(/\d+(?:\.\d+)?/g)
      ?.map(Number) || [];
  const u =
    x
      .match(/[a-z]+$/i)?.[0]
      ?.toLowerCase()
      .replace(/s$/, "") || "";
  const [factor, unit] = x.includes("$")
    ? [1, "USD"]
    : x.includes("€")
      ? [1, "EUR"]
      : x.includes("£")
        ? [1, "GBP"]
        : Object.hasOwn(conversions, u)
          ? conversions[u]
          : [1, u];
  const values = nums.map((n) => Number((n * factor).toPrecision(12)));
  return {
    unit,
    normalizedValue: values.length > 1 ? values.join("–") : (values[0] ?? x),
    range: values.length
      ? ([Math.min(...values), Math.max(...values)] as [number, number])
      : undefined,
  };
}
export const statusGroups = [
  ["intact|unbroken|undamaged", "broken|damaged"],
  ["fully open|partially open|partly open|ajar|open|opened", "closed|shut"],
  [
    "in service|in operation|powered on|powered up|online|engaged|enabled|active|on|operating|running|operational|functional|working",
    "out of service|out of order|shut down|powered down|powered off|offline|disengaged|disabled|inactive|off|stopped|inoperative|nonfunctional",
  ],
  ["present|there|seen", "absent|missing"],
  ["inside", "outside"],
  ["approved|passed|successful", "denied|failed|rejected"],
  ["true|yes", "false|no"],
  ["arrived|delivered|received", "undelivered"],
  ["locked", "unlocked"],
];
export function state(v: string) {
  for (const [i, g] of statusGroups.entries())
    for (const [side, str] of g.entries())
      if (str.split("|").includes(clean(v))) return [i, side] as const;
}
// Keep the literal event phrase for citations. Canonicalize only for matching.
export const eventPhrase =
  /\b(?:before|during|throughout|after)\s+(?:the\s+)?(?:[a-z]+\s+){0,2}?(?:maintenance|repairs?|inspection|loading|unloading|shift|audit|collision|delivery|shutdown|reboot|test|calibration|handover|drill|check|trial|outage|startup|survey|review|exercise|cycle|transfer|run|scan|count|checkup|visit)\b(?:\s+(?:#?[a-z]*\d+[\w-]*|[a-z])\b)?/i;
export function eventKey(value: string) {
  return clean(value)
    .replace(/^throughout /, "during ")
    .replace(/^(during|before|after) the /, "$1 ")
    .replace(/^departed$/, "left")
    .replace(/^happened$/, "occurred");
}
export function keyFor(r: Raw & { entity: string }) {
  const p = r.predicate;
  const order = [r.entity, clean(r.qualifiers[0] || "")].sort();
  return [
    p === "Order" ? order[0] : r.entity,
    eventKey(r.eventId),
    p,
    p === "Status" ? (state(r.value)?.[0] ?? clean(r.value)) : "",
    p === "Order" ? order[1] : "",
    p === "Date" ? "" : r.date,
    p === "Time" || p === "Date" ? "" : r.time,
    p === "Location" ? "" : clean(r.location),
  ].join("|");
}
export function anchor(
  input: Raw,
  doc: Doc,
  aliases: Record<string, string> = {},
  offset = 0,
): Claim | null {
  const parsed = Atom.safeParse(input);
  if (!parsed.success) return null;
  const r = parsed.data,
    start = doc.text.indexOf(r.sourceExcerpt, offset);
  const seg = doc.segments.find(
    (s) =>
      s.start <= start &&
      s.start + s.text.length >= start + r.sourceExcerpt.length,
  );
  function literal(value: string) {
    const hay = r.sourceExcerpt.toLowerCase(),
      needle = value.toLowerCase();
    let at = hay.indexOf(needle);
    while (at >= 0) {
      const end = at + needle.length;
      if (
        !/[\p{L}\p{N}]/u.test(hay[at - 1] || "") &&
        !/[\p{L}\p{N}]/u.test(hay[end] || "") &&
        !(
          doc.format !== "csv" &&
          /^\d/.test(needle) &&
          /\d[.,]$/.test(hay.slice(0, at))
        ) &&
        !(
          doc.format !== "csv" &&
          /\d$/.test(needle) &&
          /^[.,]\d/.test(hay.slice(end))
        )
      )
        return true;
      at = hay.indexOf(needle, at + 1);
    }
    return false;
  }
  if (
    !seg ||
    !literal(r.subject) ||
    !literal(r.value) ||
    !r.sourceExcerpt.toLowerCase().includes(r.value.toLowerCase()) ||
    !r.sourceExcerpt.toLowerCase().includes(r.subject.toLowerCase())
  )
    return null;
  if (
    [r.date, r.location, r.time, r.eventId, ...r.qualifiers].some(
      (x) => x && !literal(x),
    )
  )
    return null;
  if (
    r.predicate === "Order" &&
    (!r.qualifiers[0] ||
      !r.sourceExcerpt.toLowerCase().includes(r.qualifiers[0].toLowerCase()))
  )
    return null;
  const { page, paragraph, record } = seg;
  const entity = clean(
    Object.hasOwn(aliases, clean(r.subject))
      ? aliases[clean(r.subject)]
      : r.subject,
  );
  const { predicate: p, value: v } = r;
  const st = state(v),
    date = iso(r.date),
    time = clock(r.time);
  let normalizedValue =
    p === "Date"
      ? v
          .split(/\s+(?:to|through|and)\s+/i)
          .map(iso)
          .join("…")
      : p === "Time"
        ? clock(v)
        : p === "Status" && st
          ? Boolean(st[1] === 0) !== (r.polarity === "negative")
          : clean(v);
  if (
    p === "Status" &&
    /^(ajar|partly open|partially open|fully open)$/i.test(v)
  )
    normalizedValue =
      clean(v) === "fully open" ? "fully open" : "partially open";
  if (p === "Color" && normalizedValue === "grey") normalizedValue = "gray";
  const key = keyFor({ ...r, entity, date, time });
  return {
    ...r,
    id: digest(
      [doc.id, start, p, v, r.subject, r.sourceExcerpt].join("|"),
    ).slice(0, 24),
    documentId: doc.id,
    caseId: doc.caseId,
    entity,
    key,
    normalizedValue,
    date,
    time,
    sourceLocation: {
      page,
      paragraph,
      record,
      characterStart: start,
      characterEnd: start + r.sourceExcerpt.length,
    },
    ...(p === "Quantity" ? quantity(v) : {}),
  };
}
