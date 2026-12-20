import { Raw, Claim, Doc, Invalid } from "./types";
import { digest } from "./parser";
import {
  keyFor,
  anchor,
  dateRx,
  eventPhrase,
  timeRx,
  statusGroups,
  clean,
} from "./normalize";
import Papa from "papaparse";
import { modelConfigured, ProviderError, model, modelExtract } from "./model";
const verb =
  /\s+(?:wasn't|isn't|didn't|wasn’t|didn’t|was|were|is|are|remains?|remained|stays?|stayed|became|continues? to be|continued to be|kept|(?=powered (?:down|up|on|off)\b)|has|had|holds?|held|weighs?|weighed|contains?|contained|carried|carries|delivered|shipped|received|included|includes|counted|reported|saw|arrived|started|ended|occurred|happened|took place|lifted|lifts|did|costs?|left|departed|at|in|during|throughout|before|after|may|might|could|will|seems?)\b|[:=]/i;
const quantityRx =
  /(?:[$€£]\s*)?\b\d[\d,]*(?:\.\d+)?(?:\s*(?:-|–|to)\s*\d+(?:\.\d+)?)?(?:\s+(?:crates?|cartons?|parcels?|pallets?|boxes|box|units?|items?|packages?|bags?|kg|kilograms?|grams?|g|lbs?|pounds?|tonnes?|m|km|cm|kilometers?|meters?|liter[s]?|ml|l|USD|GBP|EUR|dollars?|people|vehicles?|barrels?|pieces?|bottles?|containers?|hours?))?\b/i;
const states = new RegExp("\\b(" + statusGroups.flat().join("|") + ")\\b", "i");
export function rules(doc: Doc, aliases: Record<string, string> = {}) {
  const claims: Claim[] = [];
  const seen = new Set<string>();
  const headers =
    doc.format === "csv"
      ? Papa.parse<string[]>(doc.text.split("\n", 1)[0]).data[0]
      : [];
  for (const seg of doc.segments) {
    const sentences =
      doc.format === "json" || doc.format === "csv"
        ? [{ index: 0, 0: seg.text }]
        : seg.text.matchAll(/(?:[^.!?\n]|\.(?=\d))+(?:[.!?]|$)/g);
    for (const m of sentences) {
      const line = (
          doc.format === "json" || doc.format === "csv" ? seg.text : m[0]
        ).trim(),
        sourceExcerpt = line;
      if (!line) continue;
      const date = line.match(dateRx)?.[0] || "",
        time = line.match(timeRx)?.[0]?.trim() || "";
      const phase = line.match(eventPhrase)?.[0] || "";
      const evt =
        line
          .match(
            /\b(arrived|started|ended|left|departed|shipped|received|delivered|lifted|weighed)\b/i,
          )?.[1]
          ?.toLowerCase() || "";
      let sentence = line;
      if (phase && line.toLowerCase().startsWith(phase.toLowerCase()))
        sentence = line.slice(phase.length).replace(/^[ ,]+/, "");
      if (date && sentence.toLowerCase().startsWith("on " + date.toLowerCase()))
        sentence = sentence.slice(3 + date.length).replace(/^[ ,]+/, "");
      if (time && sentence.toLowerCase().startsWith("at " + time.toLowerCase()))
        sentence = sentence.slice(3 + time.length).replace(/^[ ,]+/, "");
      const part = sentence
        .split(verb)[0]
        .trim()
        .replace(/^According to [^,]+,\s*/i, "");
      let subject = part === sentence ? "" : part,
        location = "";
      const modality =
        /\b(maybe|possibly|might|could|may have|perhaps|unclear|unknown|unsure)\b/i.test(
          line,
        )
          ? "possible"
          : /\b(about|approx(?:imately)?|roughly|around|nearly|estimated)\b/i.test(
                line,
              )
            ? "estimated"
            : /\breportedly\b/i.test(line)
              ? "reported"
              : "certain";
      const polarity =
        /\b(not|never|no|wasn't|isn't|didn't|wasn’t|didn’t)\b/i.test(line)
          ? "negative"
          : "positive";
      const add = (
        predicate: Raw["predicate"],
        value: string,
        qualifiers: string[] = [],
        eventId = evt,
      ) => {
        if (!subject || !value) return;
        const r = anchor(
          {
            subject,
            predicate,
            value,
            eventId: predicate === "Order" ? eventId : phase || eventId,
            date,
            time,
            location,
            polarity,
            modality,
            qualifiers,
            sourceExcerpt,
          },
          doc,
          aliases,
          seg.start + m.index,
        );
        if (r && !seen.has(r.id)) {
          seen.add(r.id);
          claims.push(r);
          if (claims.length > 600)
            throw new Invalid("More than 600 claims. Split the document.");
        }
      };
      if (doc.format === "csv" || doc.format === "json") {
        let record: Record<string, unknown> = {};
        if (doc.format === "csv") {
          const values = Papa.parse<string[]>(seg.text).data[0];
          record = Object.fromEntries(
            headers.map((h, i) => [h.toLowerCase().trim(), values[i]]),
          );
        } else {
          try {
            record = Object.fromEntries(
              Object.entries(JSON.parse(seg.text)).map(([k, v]) => [
                k.toLowerCase(),
                v,
              ]),
            );
          } catch {}
        }
        subject = String(
          record.subject ?? record.entity ?? record.name ?? record.id ?? "",
        );
        if (subject) {
          location = String(record.location || "");
          for (const [k, v] of Object.entries(record)) {
            const pred: Raw["predicate"] | undefined = (
              {
                quantity: "Quantity",
                count: "Quantity",
                amount: "Quantity",
                location: "Location",
                date: "Date",
                time: "Time",
                status: "Status",
                color: "Color",
                identity: "Identity",
              } as Record<string, Raw["predicate"]>
            )[k];
            if (
              pred === "Date" &&
              (record.quantity ||
                record.count ||
                record.status ||
                record.location) &&
              !record.event
            )
              continue;
            if (pred && v != null)
              add(pred, String(v), [], String(record.event || ""));
          }
          break;
        }
        break;
      }
      const rest = sentence
        .slice(sentence.indexOf(subject) + subject.length)
        .replace(/[.?!]$/, "");
      const observation =
        /\b(contained|held|counted|weighed|lifted|contains|had|was|is|were|are|has|included|weighs|holds|remains?|remained|stays?|stayed|became|continued|continues?|kept|powered)\b/i.test(
          sentence,
        ) &&
        !/\b(date|occurred|arrived|happened|event|incident|inspection|audit|scheduled|departure|arrival|delivery|accident|collision)\b/i.test(
          subject + " " + evt,
        );
      if (date && !observation) {
        const ds = [...line.matchAll(new RegExp(dateRx, "ig"))];
        add(
          "Date",
          ds.length === 2 && /\b(to|through|and)\b/i.test(line)
            ? line.slice(ds[0].index, ds[1].index + ds[1][0].length)
            : date,
        );
      }
      if (time && !observation) add("Time", time);
      const order = observation
        ? null
        : rest.match(/\b(before|after)\s+([\w -]+)/i);
      if (order) add("Order", order[1], [order[2].trim()], "");
      const loc = rest.match(
        /\b(?:at|in|inside|located near|location[: ])\s+((?:the )?[a-z][\w -]*?)(?=[,.]|\s+(?:on|at|around|during|throughout|and|with|before|after)\b|$)/i,
      );
      if (
        loc &&
        !dateRx.test(loc[1]) &&
        !/^(service|operation|motion)$/i.test(loc[1]) &&
        !/^(?:the )?(?:morning|evening|afternoon|night)$/i.test(loc[1])
      ) {
        location = loc[1].trim();
        add("Location", location);
      }
      const residue = rest
        .replace(phase || "\\0", "")
        .replace(new RegExp(dateRx, "ig"), "")
        .replace(time, "")
        .replace(loc?.[0] || "\0", "");
      const q = residue.match(quantityRx)?.[0];
      if (q && !order && (!date || /[a-z$€£]/i.test(q)))
        add("Quantity", q.trim());
      const color = residue.match(
        /\b(red|blue|black|white|green|orange|grey|gray|yellow|silver|purple|brown)\b/i,
      );
      if (color) add("Color", color[0]);
      const stat =
        rest.match(/\b(in service|in operation|powered on)\b/i) ||
        residue.replace(/\bon\s*$/i, "").match(states) ||
        (!date && residue.match(states));
      if (
        stat &&
        !order &&
        !q &&
        (!loc || /^(in service|in operation)$/i.test(loc[0])) &&
        ((!date && !time) || observation) &&
        !color
      )
        add(
          "Status",
          stat[0],
          [],
          ["arrived", "received", "delivered"].includes(clean(stat[0]))
            ? ""
            : evt,
        );
      if (!stat && !date && !time && !q && !order && !loc && !color) {
        const description = rest.match(
          /^\s*(?:was|is|were|are|did|:|=)\s+(?:not\s+)?(.+)$/i,
        )?.[1];
        if (description)
          add(
            /driver|name|operator|owner/i.test(subject)
              ? "Identity"
              : "Description",
            description,
          );
      }
    }
  }
  return claims;
}
const cache = new Map<string, Claim[]>();
function safeAtom(atom: Raw) {
  const text = atom.sourceExcerpt;
  const negated = /\b(not|never|no|wasn't|isn't|didn't|wasn’t|didn’t)\b/i.test(
    text,
  );
  if (negated !== (atom.polarity === "negative")) return false;
  if (
    atom.modality === "certain" &&
    /\b(about|approx(?:imately)?|roughly|might|could|reportedly|possibly|estimated|unclear)\b/i.test(
      text,
    )
  )
    return false;
  if (
    atom.eventId &&
    (/^(?:\d+|\d\d?:\d\d|\d{4}-\d\d-\d\d)$/.test(atom.eventId) ||
      [atom.value, atom.subject, atom.date, atom.time, atom.location].includes(
        atom.eventId,
      ))
  )
    return false;
  if (
    (atom.date && atom.date.match(dateRx)?.[0] !== atom.date) ||
    (atom.time && atom.time.match(timeRx)?.[0]?.trim() !== atom.time)
  )
    return false;
  return true;
}
export async function extract(
  d: Doc,
  aliases: Record<string, string>,
  live = false,
  force = false,
  signal?: AbortSignal,
) {
  const key = [d.caseId, d.hash, d.format, live ? model() : "local"].join("/");
  if (!force && cache.has(key)) {
    const cached = cache.get(key)!;
    d.claims = cached
      .filter(
        (x) =>
          d.text.slice(
            x.sourceLocation.characterStart,
            x.sourceLocation.characterEnd,
          ) === x.sourceExcerpt,
      )
      .map((x) => {
        const k = clean(x.subject),
          entity = Object.hasOwn(aliases, k) ? clean(aliases[k]) : k;
        const id = digest(
          [
            d.id,
            x.sourceLocation.characterStart,
            x.predicate,
            x.value,
            x.subject,
            x.sourceExcerpt,
          ].join("|"),
        ).slice(0, 24);
        return {
          ...structuredClone(x),
          entity,
          id,
          documentId: d.id,
          key: keyFor({ ...x, entity }),
        };
      });
    d.status = d.claims.length
      ? "Cached " + (live ? "OpenRouter" : "rules")
      : "No claims · check wording";
    return d;
  }
  let list = rules(d, aliases),
    status = "Rules";
  if (live && modelConfigured()) {
    try {
      const atoms = await modelExtract(d.text, signal);
      const valid = atoms
        .filter(safeAtom)
        .map((a) => {
          // A model can omit the phase or return just the noun. Preserve the
          // literal temporal relation from the cited sentence in either case.
          const phase = a.sourceExcerpt.match(eventPhrase)?.[0];
          if (
            a.predicate === "Status" &&
            phase &&
            (!a.eventId ||
              phase.toLowerCase().includes(a.eventId.toLowerCase()))
          ) {
            return anchor({ ...a, eventId: phase }, d, aliases);
          }
          return anchor(a, d, aliases);
        })
        .filter((a): a is Claim => !!a);
      if (valid.length) {
        list = [...new Map(valid.map((a) => [a.id, a])).values()];
        status = "OpenRouter · " + (atoms.length - valid.length) + " rejected";
      } else status = "Rules · model returned no anchored claims";
    } catch (e) {
      // Do not forward provider bodies or credentials to the client.
      const reasons: Record<number, string> = {
        400: "request rejected",
        401: "authentication failed",
        402: "insufficient credits",
        403: "access denied",
        404: "model unavailable",
        429: "rate limit",
      };
      const reason =
        e instanceof ProviderError
          ? reasons[e.status] || "provider error"
          : d.text.length > 40000
            ? "document too long"
            : e instanceof Error &&
                ["TimeoutError", "AbortError"].includes(e.name)
              ? "timeout or cancellation"
              : "no validated response";
      status = "Rules · model unavailable (" + reason + ")";
    }
  }
  if (list.length > 600)
    throw new Invalid("More than 600 claims. Split the document.");
  if (!live || status.startsWith("OpenRouter")) {
    if (cache.size >= 40) cache.delete(cache.keys().next().value!);
    cache.set(key, structuredClone(list));
  }
  d.claims = list;
  d.status = list.length ? status : status + " · No claims · check wording";
  return d;
}
