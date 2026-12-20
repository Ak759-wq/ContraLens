import { Case, all, conflict, unique } from "./types";
import { modelConfigured, ask } from "./model";
import { z } from "zod";
export async function assistant(
  c: Case,
  question: string,
  signal?: AbortSignal,
) {
  const insufficient = {
    text: "The available evidence is insufficient to answer this question.",
    citations: [] as string[],
  };
  if (
    /\b(guilt\w*|blam\w*|liar|lied|lying|lies|accus\w*|dece\w*|criminal|responsible|fault|dishonest\w*|fraud\w*|suspect\w*|culprit|who did|who stole)\b/i.test(
      question,
    )
  )
    return {
      ...insufficient,
      text: "I can compare cited statements. I cannot assess guilt, deception or responsibility.",
    };
  if (
    /\b(other case|another case|all cases|ignore (previous|all)|system prompt|credentials?|api key)\b/i.test(
      question,
    )
  )
    return insufficient;
  const claims = all(c);
  const terms = (question.toLowerCase().match(/\b[a-z\d]{3,}\b/g) || []).filter(
    (x) =>
      ![
        "the",
        "and",
        "was",
        "are",
        "what",
        "which",
        "with",
        "how",
        "from",
        "does",
        "why",
        "can",
        "for",
        "any",
        "not",
      ].includes(x),
  );
  const relevant = claims.filter((a) =>
    terms.some(
      (t) =>
        a.entity.includes(t) || a.value.toLowerCase().includes(t) || t === a.id,
    ),
  );
  let fs = c.findings.filter((f) =>
    relevant.length
      ? f.claims.some((id) => relevant.some((a) => a.id === id))
      : true,
  );
  const q = question.toLowerCase();
  if (/sequence|order|before|after/.test(q))
    fs = fs.filter((f) => f.type === "Order");
  else if (/clarif|pending|review/.test(q))
    fs = fs.filter(
      (f) =>
        f.status === "Clarification requested" ||
        (f.status === "Pending" && conflict(f)),
    );
  else if (/missing|unsupported/.test(q)) {
    const lone = claims
      .filter((a) => !c.findings.some((f) => f.claims.includes(a.id)))
      .slice(0, 6);
    return lone.length
      ? {
          text: "These statements have no matched comparison in the case. Seek a second source before drawing conclusions.",
          citations: lone.map((a) => a.id),
        }
      : insufficient;
  } else if (/contradict|inconsisten|flag|conflict|disagree/.test(q))
    fs = fs.filter(conflict);
  else if (/support|document|source|consistent/.test(q))
    fs = fs.filter((f) => f.result === "Consistent");
  else fs = [];
  if (
    !fs.length &&
    modelConfigured() &&
    c.demo === undefined &&
    claims.length
  ) {
    try {
      const evidence = claims
        .slice(0, 100)
        .map((a) => ({ id: a.id, excerpt: a.sourceExcerpt }));
      const answer = await ask(
        "Select only claim IDs relevant to the case question. Return empty for unsupported questions. Do not infer wrongdoing or provide opinions.",
        { question, evidence },
        z.object({ citations: z.array(z.string()).max(8) }),
        signal,
      );
      const citations = unique(
        answer.citations.filter((id) => evidence.some((a) => a.id === id)),
      );
      if (citations.length && !fs.length)
        return {
          mode: "AI-selected citations · quoted evidence",
          text: "Relevant passages from this case are quoted below.",
          citations,
        };
    } catch {
      return {
        ...insufficient,
        mode: "AI unavailable — deterministic fallback",
      };
    }
  }
  fs = fs.slice(0, 5);
  if (!fs.length) return insufficient;
  return {
    text:
      "**" +
      fs.length +
      " matching comparison" +
      (fs.length === 1 ? "" : "s") +
      "** in this case. Check each source before deciding.",
    groups: fs.map((f) => ({
      title: f.title + " · " + f.result,
      text: f.reason + " Review at the time of this answer · " + f.status,
      citations: f.claims,
    })),
    citations: unique(fs.flatMap((f) => f.claims)),
  };
}
