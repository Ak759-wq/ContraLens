import {
  all,
  Case,
  Claim,
  Verdict,
  Finding,
  norm,
  stamp,
  unique,
  Invalid,
} from "./types";
import { digest } from "./parser";
import { clean, eventKey } from "./normalize";
import { modelConfigured, classify } from "./model";
export function contextFor(a: Claim, b: Claim) {
  const entity =
    a.entity === b.entity ? a.entity : [a.entity, b.entity].join(" / ");
  const assumptions: string[] = [];
  const p = a.predicate;
  const relative =
    /^(yesterday|today|last |tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday)/i;
  const dated =
    a.date &&
    a.date === b.date &&
    /^\d{4}-\d\d-\d\d$/.test(a.date) &&
    Number.isFinite(Date.parse(a.date)) &&
    new Date(a.date).toISOString().startsWith(a.date);
  const instant = !!(
    dated &&
    a.time &&
    a.time === b.time &&
    /^(?:[01]\d|2[0-3]):[0-5]\d(?: UTC)?$/.test(a.time)
  );
  const namedEvent = !!(
    a.eventId &&
    /^(?:during\b|[a-z][\w -]*\d)/i.test(eventKey(a.eventId)) &&
    eventKey(a.eventId) === eventKey(b.eventId) &&
    !/^(before |after |arrived$|left$|departed$|received$|weighed$|started$|ended$|shipped$|delivered$|lifted$|occurred$)/i.test(
      a.eventId,
    )
  );
  const sequence = p === "Order" && a.key === b.key;
  const shared = instant || namedEvent || sequence;
  const time =
    p === "Date"
      ? "Reported dates are the attribute being compared."
      : instant
        ? "Same timestamp " + a.date + " " + a.time
        : sequence
          ? "Both accounts describe the same pair of ordered events."
          : namedEvent
            ? "Shared event · " + a.eventId
            : dated
              ? "Same calendar day. A shared instant is unverified."
              : a.date && relative.test(a.date)
                ? "Relative date without an absolute reference."
                : "No verified shared observation time.";
  if (!shared)
    assumptions.push(
      "Verify that both accounts refer to the same occurrence. The attribute may have changed.",
    );
  if (namedEvent && !instant)
    assumptions.push(
      "Check that the named event refers to a single operating period.",
    );
  if (sequence)
    assumptions.push("Check that these are the same instances of both events.");
  if (a.modality !== "certain" || b.modality !== "certain")
    assumptions.push(
      "At least one account is estimated, reported or uncertain.",
    );
  if (clean(a.subject) !== clean(b.subject) && !sequence)
    assumptions.push("Identity depends on an investigator mapping.");
  const context = [
    entity,
    p,
    time,
    a.location && p !== "Location" ? "Location · " + a.location : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return { shared, context, assumptions };
}
export function compare(
  a: Claim,
  b: Claim,
  tol = 0,
): { result: Verdict; reason: string; method: string } {
  const out = (result: Verdict, reason: string, method = "Context check") => ({
    result,
    reason,
    method,
  });
  if (a.key !== b.key)
    return out(
      "Unrelated claims",
      "The entity, attribute or event context differs.",
    );
  const missing = (msg: string) => out("Insufficient information", msg);
  if (
    [a, b].some(
      (x) =>
        x.polarity === "unknown" ||
        !x.entity ||
        /^(it|he|she|they|someone|unknown|this|that)$/i.test(x.entity) ||
        /^(unknown|unclear|unsure|n\/a|several|some)$/i.test(x.value),
    )
  )
    return missing("The reference or value is unclear.");
  const p = a.predicate;
  if (
    p === "Time" &&
    [a, b].some((x) => !/^(?:[01]\d|2[0-3]):[0-5]\d(?: UTC)?$/.test(norm(x)))
  )
    return missing("The reported time is unclear.");
  const notes = norm(a) + " and " + norm(b);
  const { shared } = contextFor(a, b);
  const qualified = [a, b].some((x) => x.modality !== "certain");
  const uncertain = !shared || qualified;
  function both(equal: boolean, reason: string, method: string) {
    return out(
      equal
        ? "Consistent"
        : uncertain
          ? "Possible contradiction"
          : "Contradiction",
      reason +
        (qualified ? " At least one statement is qualified." : "") +
        (!shared && !equal ? " Shared timing is unverified." : ""),
      method,
    );
  }
  if (
    p === "Status" &&
    [a, b].some(
      (x) =>
        x.polarity === "negative" &&
        /^(?:out of service|powered down|powered off|offline|stopped|disabled|inoperative|inactive|broken|damaged)$/i.test(
          x.value,
        ),
    ) &&
    clean(a.value) !== clean(b.value)
  )
    return missing(
      "A negated condition does not establish the operating state.",
    );
  if (
    p === "Status" &&
    [a, b].some((x) =>
      /^(ajar|partly open|partially open|fully open)$/i.test(x.value),
    )
  ) {
    if (a.polarity === "negative" || b.polarity === "negative")
      return missing(
        "Negating the degree of opening does not establish closure.",
      );
    const partial = [a, b].some((x) => norm(x) === "partially open");
    const full = [a, b].some((x) => norm(x) === "fully open");
    const compatible = !(
      [a, b].some((x) => x.normalizedValue === false) ||
      (partial && full)
    );
    return both(
      compatible,
      compatible
        ? "Open allows a more specific degree of opening. The descriptions can coexist."
        : "The stated degrees of opening cannot coexist at the same instant.",
      "Opening extent",
    );
  }
  if (a.polarity !== b.polarity && clean(a.value) === clean(b.value))
    return both(
      false,
      "One account explicitly negates the other.",
      "Explicit negation",
    );
  if (
    p !== "Status" &&
    [a, b].some((x) => x.polarity === "negative") &&
    a.value !== b.value
  )
    return missing("A negative statement leaves other values open.");
  if (p === "Quantity") {
    if (!a.range || !b.range || a.unit !== b.unit)
      return missing(
        "Units or quantities cannot be compared without additional information.",
      );
    function interval(x: Claim) {
      const [lo, hi] = x.range!,
        e = x.modality === "estimated" ? 0.05 : 0;
      return [lo * (1 - e), hi * (1 + e)];
    }
    const [l, r] = interval(a),
      [s, t] = interval(b);
    const agree =
      Math.max(l, s) <= Math.min(r, t) + (Math.max(r, t) * tol) / 100 + 1e-9;
    return both(
      agree,
      notes +
        (agree ? " overlap" : " do not overlap") +
        " after conversion, " +
        tol +
        "% tolerance and a 5% margin on estimates.",
      "Normalized intervals",
    );
  }
  if (p === "Date") {
    const ranges = [a, b].map((x) =>
      String(x.normalizedValue).split("…").sort(),
    );
    if (
      !ranges
        .flat()
        .every(
          (d) =>
            /^\d{4}-\d\d-\d\d$/.test(d) &&
            isFinite(Date.parse(d)) &&
            new Date(d).toISOString().slice(0, 10) === d,
        )
    )
      return missing(
        "A relative or ambiguous date needs a calendar reference.",
      );
    const [x, y] = ranges;
    const ok = x[0] <= y.at(-1)! && y[0] <= x.at(-1)!;
    return both(
      ok,
      notes + (ok ? " share a calendar date." : " have no date in common."),
      "Calendar overlap",
    );
  }
  const same =
    p === "Order" && a.entity !== b.entity
      ? a.normalizedValue !== b.normalizedValue
      : a.normalizedValue === b.normalizedValue;
  if (p === "Time" && norm(a).includes("UTC") !== norm(b).includes("UTC"))
    return missing("A time zone is missing.");
  if (p === "Description" && !same)
    return missing("The wording differs and needs semantic review.");
  if (p === "Location" && !same) {
    const x = norm(a),
      y = norm(b);
    if (x.includes(y + " ") || y.includes(x + " "))
      return missing(
        "One location may be a more specific description of the other.",
      );
    const numbered = /^(.+?) [a-z0-9]+$/i;
    const sites =
      numbered.exec(x)?.[1] && numbered.exec(x)?.[1] === numbered.exec(y)?.[1];
    const places = [x, y].every(
      (v) =>
        /^[a-z]{3,}$/.test(v) &&
        ![
          "here",
          "there",
          "home",
          "inside",
          "outside",
          "downtown",
          "nearby",
        ].includes(v),
    );
    if (!sites && !places)
      return out(
        "Possible contradiction",
        "Locations differ. Verify whether the places overlap.",
        "Location context",
      );
  }
  if (p === "Status")
    return both(
      same,
      a.value +
        " and " +
        b.value +
        (same
          ? " describe compatible states."
          : " describe mutually exclusive states."),
      "State vocabulary and polarity",
    );
  if (p === "Order")
    return both(
      same,
      "The sources " +
        (same ? "agree on" : "disagree on") +
        " the sequence of " +
        a.subject +
        " and " +
        a.qualifiers[0] +
        ".",
      "Relative event order",
    );
  return both(
    same,
    notes +
      (same
        ? " match after normalization."
        : " differ for the same reported attribute."),
    p + " comparison",
  );
}
export async function analyze(c: Case, live = false, signal?: AbortSignal) {
  delete c.modelWarning;
  const groups = new Map<string, Claim[]>(),
    old = new Map(c.findings.map((f) => [f.id, f]));
  for (const x of all(c)) {
    if (!groups.has(x.key)) groups.set(x.key, []);
    groups.get(x.key)!.push(x);
  }
  const found = new Map<string, Finding>(),
    pending: { id: string; left: string; right: string }[] = [];
  let count = 0;
  for (const [key, list] of groups) {
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        if (++count > 60000)
          throw new Invalid(
            "Too many comparisons. Narrow this case or split repeated records.",
          );
        const a = list[i],
          b = list[j];
        if (
          a.documentId === b.documentId &&
          a.sourceLocation.characterStart === b.sourceLocation.characterStart
        )
          continue;
        const verdict = compare(a, b, c.tolerance);
        const id = digest(
          [
            c.id,
            key,
            ...[a, b]
              .map((x) =>
                [
                  norm(x),
                  x.polarity,
                  x.modality,
                  x.predicate === "Order" ? x.entity : "",
                ].join(":"),
              )
              .sort(),
          ].join("|"),
        ).slice(0, 24);
        const prior = found.get(id);
        if (prior) {
          prior.claims = unique([...prior.claims, a.id, b.id]);
          continue;
        }
        const { result } = verdict;
        const { context, assumptions } = contextFor(a, b);
        if (result === "Insufficient information")
          assumptions.push(verdict.reason);
        if (found.size >= 3000)
          throw new Invalid("More than 3,000 comparisons. Split this case.");
        if (a.predicate === "Location" && result !== "Consistent")
          assumptions.push(
            "Verify the place names and whether they refer to distinct sites.",
          );
        const ai = [a, b].some((x) =>
          c.docs
            .find((d) => d.id === x.documentId)
            ?.status.includes("OpenRouter"),
        );

        const f: Finding = {
          ...verdict,
          context,
          assumptions,
          origin: ai ? "Hybrid analysis" : "Deterministic rule",
          id,
          title: a.subject + " · " + a.predicate,
          claims: [a.id, b.id],
          type: a.predicate,
          strength:
            result === "Insufficient information"
              ? "Uncertain"
              : result === "Possible contradiction" ||
                  assumptions.length > 0 ||
                  a.modality !== "certain" ||
                  b.modality !== "certain"
                ? "Moderate"
                : "Strong",
          question:
            "Which original record verifies the " +
            a.predicate.toLowerCase() +
            " for " +
            a.subject +
            " in this event?",
          status: "Pending",
          history: [],
          created: stamp(),
        };
        found.set(id, f);
        if (
          live &&
          modelConfigured() &&
          a.predicate === "Description" &&
          verdict.reason.includes("semantic review") &&
          result === "Insufficient information"
        ) {
          const previous = old.get(id);
          if (
            previous?.method === "OpenRouter semantic comparison" &&
            previous.claims[0] === a.id &&
            previous.claims[1] === b.id
          )
            Object.assign(f, {
              method: previous.method,
              semantic: previous.semantic,
              origin: previous.origin,
              assumptions: previous.assumptions,
              result: previous.result,
              reason: previous.reason,
              strength: previous.strength,
            });
          else
            pending.push({ id, left: a.sourceExcerpt, right: b.sourceExcerpt });
        }
      }
  }
  for (let i = 0; i < Math.min(40, pending.length); i += 10) {
    try {
      const batch = pending.slice(i, i + 10);
      const results = await classify(batch, signal);
      if (results.length !== batch.length)
        c.modelWarning = "Some model citations were invalid. Rules retained.";
      for (const v of results) {
        const f = found.get(v.id)!;
        Object.assign(f, {
          method: "OpenRouter semantic comparison",
          semantic: v.explanation,
          origin: "Hybrid analysis",
          assumptions: f.assumptions.filter((x) => x !== f.reason),
          result:
            v.result === "Contradiction" &&
            f.assumptions.some(
              (x) =>
                x.startsWith("Verify that both") ||
                x.startsWith("At least one"),
            )
              ? "Possible contradiction"
              : v.result,
          reason: v.explanation,
          strength:
            v.result === "Insufficient information" ? "Uncertain" : "Moderate",
        });
      }
    } catch {
      c.modelWarning = "Semantic review unavailable. Rules retained.";
      break;
    }
  }
  c.findings = [...found.values()]
    .map((f) => {
      const past = old.get(f.id);
      if (
        past &&
        past.result === f.result &&
        past.claims.slice().sort().join() === f.claims.slice().sort().join()
      )
        return {
          ...f,
          created: past.created,
          status: past.status,
          history: past.history,
        };
      return f;
    })
    .sort(
      (a, b) =>
        [
          "Contradiction",
          "Possible contradiction",
          "Insufficient information",
          "Consistent",
          "Unrelated claims",
        ].indexOf(a.result) -
        [
          "Contradiction",
          "Possible contradiction",
          "Insufficient information",
          "Consistent",
          "Unrelated claims",
        ].indexOf(b.result),
    );
  for (const past of old.values()) {
    if (!past.history.length) continue;
    const current = found.get(past.id);
    if (
      !current ||
      past.result !== current.result ||
      past.claims.slice().sort().join() !== current.claims.slice().sort().join()
    ) {
      c.superseded ??= [];
      c.superseded.push({
        id: past.id,
        title: past.title,
        history: past.history,
        at: stamp(),
      });
    }
  }
  return c;
}
