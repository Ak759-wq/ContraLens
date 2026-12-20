"use client";
import { useEffect, useState, useRef } from "react";
import {
  LayoutDashboard,
  FolderOpen,
  Files,
  ScanSearch,
  CalendarDays,
  Network,
  Table2,
  MessagesSquare,
  NotebookText,
  ChartNoAxesCombined,
  Settings2,
  PanelLeft,
  Sun,
  Moon,
  Search,
  LoaderCircle,
  X,
  Menu,
} from "lucide-react";
import {
  App,
  Workspace,
  Logo,
  SourceView,
  api,
  pages,
  Modal,
} from "../../components/shared";
import { Button as B } from "../../components/ui/button";
import { Case, Claim, Doc, all, analysisMode } from "../../lib/types";
import { Cases, Overview, Settings } from "../../components/dashboard";
import { Evidence, Explorer } from "../../components/evidence";
import { Timeline, Graph, Matrix } from "../../components/views";
import { Assistant, Reports, Evaluation } from "../../components/outputs";
import "@xyflow/react/dist/style.css";
import "./workspace.css";
const icons = [
  LayoutDashboard,
  FolderOpen,
  Files,
  ScanSearch,
  CalendarDays,
  Network,
  Table2,
  MessagesSquare,
  NotebookText,
  ChartNoAxesCombined,
  Settings2,
];
const components = [
  Overview,
  Cases,
  Evidence,
  Explorer,
  Timeline,
  Graph,
  Matrix,
  Assistant,
  Reports,
  Evaluation,
  Settings,
];
export default function Work() {
  const [data, refresh] = useState<Workspace>(),
    [id, active] = useState(""),
    [page, view] = useState(0),
    [focus, select] = useState(""),
    [busy, setBusy] = useState(""),
    [err, error] = useState(""),
    [light, theme] = useState(false),
    [collapsed, collapse] = useState(false),
    [mobile, menu] = useState(false),
    [source, show] = useState<{ d: Doc; a?: Claim }>(),
    [q, search] = useState<string | null>(null);
  const init = useRef(false);
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        search("");
      }
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, []);
  useEffect(() => {
    if (init.current) return;
    init.current = true;
    theme(localStorage.theme === "light");
    collapse(localStorage.narrow === "1");
    const demo = new URLSearchParams(location.search).get("demo");
    api<Workspace>("cases")
      .then(async (d) => {
        let c =
          demo === null
            ? d.cases.find((x) => x.id === localStorage.caseId)
            : d.cases.find((x) => x.demo === Number(demo) && !x.archived);
        if (!c && demo !== null && ["0", "1", "2"].includes(demo)) {
          c = await api<Case>("cases", "POST", { demo: +demo });
          d.cases.push(c);
        }
        refresh(d);
        choose(
          (c || d.cases.find((x) => !x.archived) || d.cases[0])?.id || "",
          c && demo !== null ? 3 : 0,
        );
        if (demo !== null) history.replaceState(null, "", "/workspace");
      })
      .catch((e) => error(String(e)));
  }, []);
  function go(i: number, f = "") {
    view(i);
    select(f);
    menu(false);
    show(undefined);
    search(null);
    window.scrollTo(0, 0);
  }
  function choose(id: string, index = 0) {
    active(id);
    localStorage.caseId = id;
    go(index);
  }
  async function change(url: string, method = "POST", body: unknown = {}) {
    if (busy) return;
    setBusy(
      url.includes("/review")
        ? "Saving review"
        : url.startsWith("evidence")
          ? "Processing evidence and comparing claims"
          : "Saving and analyzing",
    );
    try {
      const x = await api<Case>(url, method, body);
      refresh(
        (d) =>
          d && {
            ...d,
            cases: d.cases.some((c) => c.id === x.id)
              ? d.cases.map((c) => (c.id === x.id ? x : c))
              : [...d.cases, x],
          },
      );
      return x;
    } catch (e) {
      error((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  const toast = err && (
    <div role="alert" className="toast">
      {err}
      <button aria-label="Dismiss message" onClick={() => error("")}>
        <X />
      </button>
    </div>
  );
  if (!data)
    return (
      <div className="loading">
        {err ? (
          <>
            <p>{err}</p>
            <B onClick={() => location.reload()}>Retry</B>
          </>
        ) : (
          <>
            <LoaderCircle className="animate-spin" />
            Opening workspace…
          </>
        )}
      </div>
    );
  const c = data.cases.find((x) => x.id === id) || data.cases[0],
    i = page,
    Page = components[i];
  async function openPage(index: number) {
    if (c || [0, 1, 9].includes(index)) {
      go(index);
      return;
    }
    // Only enter the fictional case on an explicit visit to a case tool.
    if (busy) return;
    menu(false);
    const demo = await change("cases", "POST", { demo: 0 });
    if (demo) choose(demo.id, index);
  }
  const open = (d: Doc, a?: Claim) => {
    search(null);
    show({ d, a });
  };
  const matches = (s: string) =>
    s.toLowerCase().includes(q?.toLowerCase() || "");
  return (
    <App.Provider
      value={{
        data,
        c,
        focus,
        change,
        go,
        choose,
        open,
        busy: !!busy,
        setBusy,
        refresh,
        error,
      }}
    >
      <div
        className={
          "workspace " +
          (light ? "light " : "") +
          (collapsed ? "narrow " : "") +
          (mobile ? "mobile" : "")
        }
        ref={() => {
          document.body.classList.toggle("light", light);
        }}
      >
        {toast}
        {mobile && (
          <button
            aria-label="Close menu"
            className="mobileShade"
            onClick={() => menu(false)}
          />
        )}
        <aside className="rail">
          <Logo />
          <nav>
            {pages.map((p, j) => {
              const Icon = icons[j];
              return (
                <button
                  key={p}
                  aria-current={i === j ? "page" : undefined}
                  aria-label={p}
                  title={p}
                  className={j === i ? "current" : ""}
                  onClick={() => openPage(j)}
                >
                  <Icon />
                  <span>{p}</span>
                </button>
              );
            })}
          </nav>
          <div className="railFoot">
            <small>{analysisMode(c)}</small>
            <span>{data.storage}</span>
            {!c && <p>Case tools open the fictional warehouse demo.</p>}
          </div>
        </aside>
        <div className="main">
          <header className="wheader">
            <B
              size="icon"
              variant="ghost"
              className="desk"
              title="Collapse sidebar"
              onClick={() => {
                collapse(!collapsed);
                localStorage.narrow = collapsed ? "0" : "1";
              }}
            >
              <PanelLeft />
            </B>
            <B
              variant="ghost"
              className="mob"
              title="Open menu"
              size="icon"
              onClick={() => menu(true)}
            >
              <Menu />
            </B>
            <select
              aria-label="Active investigation"
              value={c?.id || ""}
              onChange={(e) => choose(e.target.value)}
            >
              {!data.cases.length && <option value="">No active case</option>}
              {data.cases.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.archived ? "[Archived] " : ""}
                  {x.name}
                </option>
              ))}
            </select>
            <B
              className="find"
              onClick={() => search("")}
              title="Search workspace"
            >
              <Search />
              <span>
                Search <kbd>⌘ K</kbd>
              </span>
            </B>
            <B
              size="icon"
              title="Switch theme"
              onClick={() => {
                theme(!light);
                localStorage.theme = light ? "dark" : "light";
              }}
            >
              {light ? <Moon /> : <Sun />}
            </B>
          </header>
          <main
            key={[c?.id || "welcome", i, focus].join(":")}
            className="content stack"
          >
            <div className="row between">
              <h1>{pages[i]}</h1>
              <span className="mode">
                {c?.demo !== undefined ? "Fictional case · " : ""}
                {analysisMode(c)}
              </span>
            </div>
            {c?.modelWarning && (
              <p role="alert" className="warn">
                {c.modelWarning}
              </p>
            )}
            {!c && i === 0 ? <Cases welcome /> : <Page />}
          </main>
        </div>
        {source && <SourceView {...source} close={() => show(undefined)} />}
        {q !== null && (
          <Modal close={() => search(null)} title="Search workspace">
            <input
              autoFocus
              placeholder="Cases, documents, claims or findings"
              aria-label="Search workspace"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
            <div className="results">
              {data.cases
                .filter((x) => matches(x.name))
                .map((x) => (
                  <button key={x.id} onClick={() => choose(x.id)}>
                    Case · {x.name}
                  </button>
                ))}
              {c?.docs
                .filter((d) => matches(d.name))
                .map((d) => (
                  <button key={d.id} onClick={() => open(d)}>
                    Document · {d.name}
                  </button>
                ))}
              {c &&
                all(c)
                  .filter((a) => matches(a.id + a.sourceExcerpt))
                  .slice(0, 20)
                  .map((a) => (
                    <button
                      key={a.id}
                      onClick={() =>
                        open(
                          c.docs.find((d) => d.id === a.documentId)!,
                          a,
                        )
                      }
                    >
                      Claim · {a.sourceExcerpt}
                    </button>
                  ))}
              {c?.findings
                .filter((f) => matches(f.id + f.title + f.reason))
                .slice(0, 20)
                .map((f) => (
                  <button key={f.id} onClick={() => go(3, f.id)}>
                    Finding · {f.title}
                  </button>
                ))}
            </div>
          </Modal>
        )}
        {busy && (
          <div className="busy" role="status">
            <LoaderCircle className="animate-spin" />
            {busy}…
          </div>
        )}
      </div>
    </App.Provider>
  );
}
