import { demos } from "./demo";
import postgres from "postgres";
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import { Case, Invalid, stamp, all } from "./types";
import { parse, digest } from "./parser";
import { analyze } from "./engine";
import { extract } from "./extract";

import type { Run } from "./evaluation";
const sql = process.env.DATABASE_URL
  ? postgres(process.env.DATABASE_URL, {
      max: 3,
      prepare: false,
      ssl: "require",
      connect_timeout: 8,
      idle_timeout: 10,
    })
  : null;
const dir =
  process.env.CONTRA_DATA || (process.env.VERCEL ? "/tmp/contralens" : ".data");
export function log(c: Case, message: string) {
  c.activity.unshift({ id: randomUUID(), message, at: stamp() });
}
export async function create(
  input: Pick<Case, "name" | "category" | "description">,
  demo?: number,
) {
  const c: Case = {
    name: input.name,
    category: input.category,
    description: input.description,
    id: randomUUID(),
    demo,
    archived: false,
    docs: [],
    findings: [],
    activity: [],
    aliases: {},
    tolerance: 0,
  };
  if (demo !== undefined) {
    for (const [n, t] of demos[demo].docs)
      c.docs.push(await extract(await parse(c.id, n, t), {}));
    await analyze(c);
  }
  log(c, demo === undefined ? "Case created" : "Synthetic evidence analyzed");
  return c;
}
export type State = { cases: Case[]; run?: Run };
async function read(owner: string): Promise<State | null> {
  if (sql) {
    const rows =
      await sql`select data from cases where owner_id=${owner} order by created_at`;
    const [run] =
      await sql`select data from evaluation_runs where owner_id=${owner} order by created_at desc limit 1`;
    return rows.length || run
      ? { cases: rows.map((r) => r.data), run: run?.data }
      : null;
  }
  try {
    return JSON.parse(await fs.readFile(dir + "/" + owner + ".json", "utf8"));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}
async function save(
  owner: string,
  s: State,
  prev: Map<string, string>,
  newRun: boolean,
) {
  if (!sql) {
    await fs.mkdir(dir, { recursive: true });
    const file = dir + "/" + owner + ".json",
      temp = file + "." + randomUUID();
    await fs.writeFile(temp, JSON.stringify(s), { mode: 0o600 });
    await fs.rename(temp, file);
    return;
  }
  await sql.begin(async (tx) => {
    const json = (x: unknown) => tx.json(JSON.parse(JSON.stringify(x)));
    for (const id of prev.keys())
      if (!s.cases.some((c) => c.id === id))
        await tx`delete from cases where id=${id} and owner_id=${owner}`;
    for (const c of s.cases) {
      if (prev.get(c.id) === c.activity[0].id) continue;
      if (prev.has(c.id)) {
        const changed =
          await tx`update cases set data=${json(c)},updated_at=now() where id=${c.id} and owner_id=${owner} and data->'activity'->0->>'id'=${prev.get(c.id)!} returning id`;
        if (!changed.length)
          throw new Invalid(
            "Case changed elsewhere. Refresh and try again.",
            409,
          );
      } else
        await tx`insert into cases (id,owner_id,data) values(${c.id},${owner},${json(c)})`;
      for (const table of [
        "documents",
        "findings",
        "entities",
        "events",
        "investigation_activity",
      ])
        await tx`delete from ${tx(table)} where case_id=${c.id}`;
      const claims = all(c),
        uid = (v: string) => digest(c.id + "|" + v);
      if (c.docs.length)
        await tx`insert into documents ${tx(c.docs.map((d) => ({ id: d.id, case_id: c.id, data: json(d) })))}`;
      if (claims.length) {
        for (const [table, values] of [
          ["entities", claims.map((x) => x.entity)],
          ["events", claims.map((x) => x.eventId || x.date || "Undated")],
        ] as const)
          await tx`insert into ${tx(table)} ${tx([...new Set(values)].map((name) => ({ id: uid(name), case_id: c.id, name })))}`;
        await tx`insert into source_excerpts ${tx(claims.map((a) => ({ id: a.id, document_id: a.documentId, data: json({ text: a.sourceExcerpt, ...a.sourceLocation }) })))}`;
        await tx`insert into claims ${tx(claims.map((a) => ({ id: a.id, document_id: a.documentId, excerpt_id: a.id, entity_id: uid(a.entity), event_id: uid(a.eventId || a.date || "Undated"), data: json(a) })))}`;
      }
      if (c.findings.length) {
        await tx`insert into findings ${tx(c.findings.map((f) => ({ id: f.id, case_id: c.id, data: json(f) })))}`;
        await tx`insert into claim_relationships ${tx(c.findings.flatMap((f) => f.claims.map((claim_id) => ({ finding_id: f.id, claim_id }))))}`;
        const rev = c.findings.flatMap((f) =>
          f.history.map((h) => ({ id: h.id, finding_id: f.id, data: json(h) })),
        );
        if (rev.length) await tx`insert into review_decisions ${tx(rev)}`;
      }
      await tx`insert into investigation_activity ${tx(c.activity.map((a) => ({ id: a.id, case_id: c.id, data: json(a) })))}`;
    }
    if (newRun && s.run) {
      const id = randomUUID();
      await tx`insert into evaluation_runs(id,owner_id,data) values (${id},${owner},${json(s.run)})`;
      await tx`insert into evaluation_results ${tx(s.run.rows.map((r) => ({ run_id: id, example_id: r.id, data: json(r) })))}`;
    }
  });
}
const locks = new Map<string, Promise<unknown>>();
export async function session<T>(owner: string, op: (s: State) => Promise<T>) {
  const next = (locks.get(owner) || Promise.resolve())
    .catch(() => {})
    .then(async () => {
      const state = await read(owner);
      const prev = new Map(
        (state?.cases || []).map((c) => [c.id, c.activity[0].id]),
      );
      const s = state || {
        cases: [] as Case[],
        run: undefined,
      };
      const old = s.run;
      const out = await op(s);
      if (
        old !== s.run ||
        prev.size !== s.cases.length ||
        s.cases.some((c) => prev.get(c.id) !== c.activity[0].id)
      )
        await save(owner, s, prev, old !== s.run);
      return out;
    });
  locks.set(owner, next);
  try {
    return await next;
  } finally {
    if (locks.get(owner) === next) locks.delete(owner);
  }
}
