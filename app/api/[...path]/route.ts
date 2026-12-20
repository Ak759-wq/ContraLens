import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  CaseInput,
  conflict,
  stamp,
  label,
  all,
  Invalid,
  statuses,
  events,
  Case,
} from "../../../lib/types";
import { session, create, log } from "../../../lib/store";
import { analyze } from "../../../lib/engine";
import { extract } from "../../../lib/extract";
import { clean, keyFor } from "../../../lib/normalize";
import { seal, restore } from "../../../lib/snapshot";
import type { State } from "../../../lib/store";
import { parse, digest } from "../../../lib/parser";
import { demos } from "../../../lib/demo";
import { evaluate } from "../../../lib/evaluation";
import { graph } from "../../../lib/graph";
import { assistant } from "../../../lib/assistant";
import { modelConfigured, model } from "../../../lib/model";
export const runtime = "nodejs";
export const maxDuration = 120;
const limits = new Map<string, number[]>();
function throttle(key: string, max: number) {
  const now = Date.now(),
    recent = (limits.get(key) || []).filter((n) => now - n < 60000);
  if (recent.length >= max)
    throw new Invalid("Too many requests. Try again in one minute.", 429);
  if (limits.size > 5000) limits.clear();
  limits.set(key, [...recent, now]);
}
async function handler(req: NextRequest) {
  const path = new URL(req.url).pathname.slice(5),
    [kind, id, action] = path.split("/"),
    method = req.method;
  const owner =
    z.uuid().safeParse(req.cookies.get("contra_session")?.value).data ||
    randomUUID();
  const live = modelConfigured();
  try {
    if (req.headers.get("sec-fetch-site") === "cross-site")
      throw new Invalid("Cross-site requests are blocked.", 403);
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0] || "local";
    throttle(ip, 180);
    if (
      live &&
      ["POST", "PATCH"].includes(method) &&
      path !== "cases/restore" &&
      kind !== "findings"
    )
      throttle(ip + "models", 40);
    if (req.body && req.headers.get("content-length") === null) {
      const reader = req.body.getReader();
      let length = 0;
      const chunks: Uint8Array[] = [];
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        length += value.byteLength;
        if (length > 4200000) {
          await reader.cancel();
          throw new Invalid("Maximum request size is 4.2 MB.", 413);
        }
        chunks.push(value);
      }
      req = new NextRequest(req.url, {
        headers: req.headers,
        method,
        body: new Uint8Array(Buffer.concat(chunks)),
        signal: req.signal,
      });
    }
    if (Number(req.headers.get("content-length")) > 4200000)
      throw new Invalid("Maximum upload size is 4 MB.");
    const multipart = req.headers
      .get("content-type")
      ?.startsWith("multipart/form-data");
    const browser =
      !process.env.DATABASE_URL &&
      (process.env.VERCEL || process.env.CONTRA_BROWSER === "1") &&
      req.headers.get("x-contra-browser") === "1";
    const signal = AbortSignal.any([req.signal, AbortSignal.timeout(95000)]);
    const form = multipart
      ? await req.formData().catch(() => {
          throw new Invalid("Invalid multipart upload.");
        })
      : undefined;
    const body = form
      ? Object.fromEntries(form.entries())
      : method === "GET" || (method === "DELETE" && !browser)
        ? {}
        : await req.json().catch(() => {
            throw new Invalid("Expected a JSON request.");
          });
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new Invalid("Invalid request.");
    const op = async (s: State) => {
      if (signal.aborted) throw new Invalid("Request cancelled.", 408);
      const cases = s.cases;
      if (
        (path === "cases" && method === "GET") ||
        (browser && path === "cases/restore" && method === "POST")
      )
        return {
          cases,
          live,
          model: live ? model() : "Deterministic rules",
          storage: process.env.DATABASE_URL
            ? "Supabase PostgreSQL"
            : browser
              ? "Browser demo · saved on this device"
              : process.env.VERCEL
                ? "Temporary demo · data can reset"
                : "Local demo",
          run: s.run,
        };
      if (path === "cases" && method === "POST") {
        if (cases.length >= 30)
          throw new Invalid("This workspace is limited to 30 cases.");
        const demo = z.number().int().min(0).max(2).optional().parse(body.demo);
        const c = await create(
          demo === undefined ? CaseInput.parse(body) : demos[demo],
          demo,
        );
        cases.push(c);
        return c;
      }
      if (path === "evaluation/results" && method === "GET")
        return s.run || null;
      if (path === "evaluation/run" && method === "POST") {
        throttle(ip + "benchmark", 5);
        s.run = await evaluate(live && body.baseline === true, signal);
        return s.run;
      }
      const c = cases.find((x) =>
        kind === "cases"
          ? x.id === id
          : kind === "findings"
            ? x.findings.some((f) => f.id === id)
            : kind === "evidence" && id !== "upload"
              ? x.docs.some((d) => d.id === id)
              : x.id === body.caseId,
      );
      if (!c) throw new Invalid("Case or record not found.", 404);
      if (kind === "cases" && method === "GET") {
        const values: Record<string, () => unknown> = {
          evidence: () => c.docs,
          claims: () => all(c),
          findings: () => c.findings,
          timeline: () => events(c),
          graph: () => graph(c),
        };
        if (!action) return c;
        if (Object.hasOwn(values, action)) return values[action]();
      }
      if (kind === "cases" && !action && method === "DELETE") {
        s.cases = cases.filter((x) => x.id !== c.id);
        return { deleted: c.id };
      }
      if (kind === "cases" && !action && method === "PATCH") {
        const update = CaseInput.partial()
          .extend({
            tolerance: z.number().min(0).max(50),
            archived: z.boolean(),
            aliases: z.record(label, label),
          })
          .partial()
          .strict()
          .parse(body);
        Object.assign(c, update);
        if (update.aliases || update.tolerance !== undefined) {
          for (const d of c.docs)
            for (const a of d.claims) {
              const k = clean(a.subject);
              a.entity = Object.hasOwn(c.aliases, k) ? clean(c.aliases[k]) : k;
              a.key = keyFor(a);
            }
          c.conversation = [];
          await analyze(c, live && c.demo === undefined, signal);
        }
        log(c, "Updated " + Object.keys(update).join(", "));
        return c;
      }
      if (kind === "findings" && action === "review" && method === "PATCH") {
        const f = c.findings.find((x) => x.id === id)!;
        const r = z
          .object({
            action: z.enum(["decision", "note", "undo"]),
            status: z.enum(statuses).optional(),
            note: z.string().trim().max(3000).default(""),
          })
          .parse(body);
        if (r.action === "note" && !r.note)
          throw new Invalid("Enter a note first.");
        if (r.action === "decision" && r.status === "Confirmed" && !conflict(f))
          throw new Invalid("Only conflicts can be confirmed.");
        if (r.action === "decision" && !r.status)
          throw new Invalid("Select a decision.");
        if (
          r.action === "decision" &&
          (r.status === "Pending" || r.status === f.status)
        )
          throw new Invalid(
            "Choose another decision or undo the current one.",
            409,
          );
        if (r.action === "note" && f.history.at(-1)?.note === r.note)
          throw new Invalid("Note already saved.", 409);
        if (r.action === "undo") {
          const stack: (typeof statuses)[number][] = ["Pending"];
          for (const h of f.history) {
            if (h.action === "decision") stack.push(h.status);
            if (h.action === "undo") stack.pop();
          }
          if (stack.length < 2)
            throw new Invalid("There is no decision to undo.");
          f.status = stack.at(-2)!;
        } else if (r.action === "decision") f.status = r.status!;
        f.history.push({
          id: randomUUID(),
          action: r.action,
          status: f.status,
          note: r.note,
          at: stamp(),
        });
        log(
          c,
          f.title + " · " + (r.action === "note" ? "Note added" : f.status),
        );
        return c;
      }
      if (
        (path === "evidence/upload" && method === "POST") ||
        (kind === "evidence" && method === "PATCH")
      ) {
        const old =
          method === "PATCH" ? c.docs.find((d) => d.id === id) : undefined;
        if (!old && c.docs.length >= 40)
          throw new Invalid("Limit of 40 documents per case.");
        const file = form?.get("file");
        const d = await parse(
          c.id,
          label.parse(file instanceof File ? file.name : body.name),
          file instanceof File
            ? file
            : z.string().min(1).max(100000).parse(body.text),
        );
        if (c.docs.some((x) => x.id !== old?.id && x.hash === d.hash))
          throw new Invalid(
            "Duplicate evidence. This document is already in the case.",
            409,
          );
        if (old && old.hash === d.hash && old.name === d.name) return c;
        if (old) d.id = old.id;
        await extract(
          d,
          c.aliases,
          live && c.demo === undefined,
          false,
          signal,
        );
        if (old) c.docs[c.docs.indexOf(old)] = d;
        else c.docs.push(d);
        await rerun(c, (old ? "Replaced " : "Added ") + d.name);
        return c;
      }
      if (kind === "evidence" && method === "DELETE") {
        c.docs = c.docs.filter((d) => d.id !== id);
        await rerun(c, "Removed document");
        return c;
      }
      if (
        kind === "cases" &&
        method === "POST" &&
        ["extract", "analyze"].includes(action)
      ) {
        if (action === "analyze" && !c.docs.length)
          throw new Invalid("Add evidence before analysis.");
        if (action === "extract") {
          const docs = c.docs.filter(
            (d) => !body.documentId || d.id === body.documentId,
          );
          if (!docs.length) throw new Invalid("No matching documents.", 404);
          for (const d of docs)
            await extract(
              d,
              c.aliases,
              live && c.demo === undefined,
              !!body.documentId,
              signal,
            );
        }
        await rerun(
          c,
          action === "extract" ? "Evidence reprocessed" : "Analysis completed",
        );
        return c;
      }
      if (path === "reports/generate" && method === "POST")
        return {
          generated: stamp(),
          notice:
            "Contradictions require contextual verification and do not establish wrongdoing.",
          limitations:
            "Coverage depends on extracted text, entity resolution and available context. Verify source records manually.",
          case: c,
        };
      if (path === "assistant" && method === "POST") {
        const question = z.string().trim().min(1).max(800).parse(body.question);
        const answer = await assistant(c, question, signal);
        c.conversation = [
          ...(c.conversation || []),
          { question, answer, at: stamp() },
        ].slice(-10);
        log(c, "Asked the investigation assistant");
        return { ...answer, conversation: c.conversation };
      }
      throw new Invalid("Unknown endpoint.", 404);
      async function rerun(current: Case, msg: string) {
        if (msg !== "Analysis completed") current.conversation = [];
        await analyze(current, live && current.demo === undefined, signal);
        if (req.signal.aborted) throw new Invalid("Request cancelled.", 408);
        if (all(current).length > 3000 || current.findings.length > 3000)
          throw new Invalid(
            "Limit of 3,000 claims or comparisons. Split this case.",
          );
        log(current, msg);
      }
    };
    async function local() {
      const scope = digest("browser/" + owner);
      if (method !== "GET" && body._scope !== scope)
        throw new Invalid("Your session changed. Reload before editing.", 409);
      const state = restore(owner, body._snapshot);
      delete body._scope;
      delete body._snapshot;
      const payload = await op(state);
      const snapshot =
        method === "GET" ||
        path === "cases/restore" ||
        path === "reports/generate"
          ? undefined
          : seal(owner, state);
      if (
        Buffer.byteLength(JSON.stringify(payload)) + (snapshot?.length || 0) >
        4200000
      )
        throw new Invalid(
          "Response exceeds the demo limit. Split this case.",
          413,
        );
      return { payload, snapshot, scope };
    }
    const data = browser ? await local() : await session(owner, op);
    const response = NextResponse.json(data, {
      headers: { "Cache-Control": "private, no-store" },
    });
    response.cookies.set("contra_session", owner, {
      httpOnly: true,
      sameSite: "lax",
      secure:
        req.nextUrl.protocol === "https:" ||
        req.headers.get("x-forwarded-proto") === "https",
      maxAge: 2592000,
      path: "/",
    });
    return response;
  } catch (e) {
    const [message, status] =
      e instanceof Invalid
        ? [e.message, e.status]
        : e instanceof z.ZodError
          ? [e.issues[0].message, 400]
          : [
              "Could not complete the request. Check storage and try again.",
              500,
            ];
    if (status === 500)
      console.error("Request failed", e instanceof Error ? e.name : "error");
    return NextResponse.json({ error: message }, { status });
  }
}
export { handler as GET, handler as PATCH, handler as POST, handler as DELETE };
