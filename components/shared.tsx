import { createContext, useContext, ReactNode } from "react";
import {
  Case,
  Claim,
  Doc,
  Finding,
  short,
  where,
  conflict,
} from "../lib/types";
import { Fingerprint, FileText, X } from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import { Button as B } from "./ui/button";
import type { Run } from "../lib/evaluation";
export const pages = [
  "Overview",
  "Cases",
  "Evidence",
  "Contradictions",
  "Timeline",
  "Evidence Graph",
  "Claim Matrix",
  "Investigation Assistant",
  "Reports",
  "Engine Evaluation",
  "Settings",
];
export type Workspace = {
  cases: Case[];
  live: boolean;
  model: string;
  storage: string;
  run?: Run;
};
export type Context = {
  c: Case;
  data: Workspace;
  focus: string;
  go: (i: number, id?: string) => void;
  open: (d: Doc, a?: Claim) => void;
  change: (
    url: string,
    method?: string,
    body?: unknown,
  ) => Promise<Case | undefined>;
  busy: boolean;
  choose: (id: string, page?: number) => void;
  refresh: (d: Workspace) => void;
  error: (s: string) => void;
  setBusy: (s: string) => void;
};
export const App = createContext<Context>(null!);
export const useApp = () => useContext(App);
let scope = "";
export async function api<T>(
  url: string,
  method = "GET",
  data?: unknown,
): Promise<T> {
  async function send(path: string, verb: string, input?: unknown) {
    const form = input instanceof FormData;
    const res = await fetch("/api/" + path, {
      method: verb,
      headers: {
        "x-contra-browser": "1",
        ...(!form ? { "Content-Type": "application/json" } : {}),
      },
      body: form ? input : JSON.stringify(input),
      signal: AbortSignal.timeout(121000),
    });
    const x = await res
      .json()
      .catch(() => ({
        error: "Request failed. Check the upload size and try again.",
      }));
    if (!res.ok || x.error) throw Error(x.error);
    return x;
  }
  async function run() {
    if (method === "GET") {
      const x = await send(url, method);
      if (!x.scope) {
        scope = "";
        return x;
      }
      scope = x.scope;
      const snapshot = await (await import("idb-keyval")).get(scope);
      if (!snapshot) return x.payload;
      return (
        await send("cases/restore", "POST", {
          _scope: scope,
          _snapshot: snapshot,
        })
      ).payload;
    }
    if (!scope) return send(url, method, data);
    const store = await import("idb-keyval");
    const prev = await store.get(scope);
    const body =
      data instanceof FormData
        ? data
        : { ...(data as object), _scope: scope, _snapshot: prev };
    if (body instanceof FormData) {
      body.set("_scope", scope);
      if (prev) body.set("_snapshot", prev);
    }
    const x = await send(url, method, body);
    if (x.scope !== scope)
      throw Error("Storage changed. Reload the workspace.");
    if (x.snapshot)
      await store.set(scope, x.snapshot).catch(() => {
        throw Error("Browser save failed. Check site storage and try again.");
      });
    return x.payload;
  }
  return navigator.locks
    ? navigator.locks.request("contralens-save", run)
    : run();
}
export function Logo() {
  return (
    <a href="/" className="logo">
      <Fingerprint strokeWidth={1.65} />
      ContraLens
    </a>
  );
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog.Root open onOpenChange={(v) => !v && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="shade" />
        <Dialog.Content aria-describedby={undefined} className="dialog">
          <div className="row between">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close asChild>
              <B size="icon" variant="ghost" aria-label="Close">
                <X />
              </B>
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}
export function Filters({
  value,
  set,
  options,
  label,
}: {
  value: string;
  set: (s: string) => void;
  options: (string | [string, string])[];
  label: string;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => set(e.target.value)}
    >
      <option value="">{label}</option>
      {options.map((o) =>
        typeof o === "string" ? (
          <option key={o}>{o}</option>
        ) : (
          <option key={o[0]} value={o[0]}>
            {o[1]}
          </option>
        ),
      )}
    </select>
  );
}
export function Highlight({ a, full = false }: { a: Claim; full?: boolean }) {
  const { c } = useApp(),
    d = c.docs.find((d) => d.id === a.documentId)!;
  const i = a.sourceExcerpt.search(
      new RegExp(
        "(?<![\\p{L}\\p{N}])" +
          a.value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") +
          "(?![\\p{L}\\p{N}])",
        "iu",
      ),
    ),
    s = a.sourceLocation;
  return (
    <>
      {full && d.text.slice(0, s.characterStart)}
      <span className={full ? "excerpt" : ""}>
        {a.sourceExcerpt.slice(0, i)}
        <mark>{a.sourceExcerpt.slice(i, i + a.value.length)}</mark>
        {a.sourceExcerpt.slice(i + a.value.length)}
      </span>
      {full && d.text.slice(s.characterEnd)}
    </>
  );
}
export function Source({ a }: { a: Claim }) {
  const { c, open } = useApp(),
    d = c.docs.find((x) => x.id === a.documentId)!;
  return (
    <button className="source" onClick={() => open(d, a)}>
      <FileText />
      {d.name} · {where(a)}
    </button>
  );
}
export function Flag({ f }: { f: Finding }) {
  return (
    <span
      className={
        f.result === "Consistent" ? "good" : conflict(f) ? "bad" : "warn"
      }
    >
      {f.result}
    </span>
  );
}
export function time(x: string) {
  return new Date(x).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}
export function SourceView({
  d,
  a,
  close,
}: {
  d: Doc;
  a?: Claim;
  close: () => void;
}) {
  return (
    <Modal title={d.name} close={close}>
      <p className="mono">
        DOC-{short(d.id)} · {d.format.toUpperCase()} · {d.size.toLocaleString()}{" "}
        bytes · {time(d.created)}
      </p>
      <p className="mono">SHA-256 · {d.hash}</p>
      <div
        className="sourceText"
        ref={(e) => {
          if (a && e)
            e.scrollTop = Math.max(
              0,
              (e.querySelector("mark")?.offsetTop || 0) - 100,
            );
        }}
      >
        {a ? <Highlight a={a} full /> : d.text}
      </div>
      <h3>Extracted claims ({d.claims.length})</h3>
      {d.claims.map((x) => (
        <p key={x.id}>
          <span className="mono">{where(x)}</span> · {x.subject} / {x.predicate}{" "}
          · <strong>{x.value}</strong>
        </p>
      ))}
    </Modal>
  );
}
