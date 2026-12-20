"use client";
import { useState, useEffect, useRef } from "react";
import {
  ArrowUpRight,
  ArrowRight,
  ArrowDown,
  ArrowLeft,
  MoveDown,
  Plus,
  Minus,
  X,
  FolderOpen,
  FileText,
  MapPin,
} from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { Logo } from "../components/shared";
import { demos } from "../lib/demo";
import "./home.css";
const examples = [
  ["120 crates", "96 crates"],
  ["blue", "black"],
  ["2000 kg", "1.5 tonnes"],
];
const links = [
  ["How it works", "method"],
  ["Demo cases", "demos"],
  ["Principles", "principles"],
];
function Comparison({ index }: { index: number }) {
  return (
    <div className="documents">
      {demos[index].docs.slice(0, 2).map(([name, text], i) => {
        const term = examples[index][i],
          line = text.split("\n").find((x) => x.includes(term))!,
          [before, after] = line.split(term);
        return (
          <div key={name}>
            <small>
              <FileText size={16} />
              {name}
            </small>
            <p>
              {before}
              <mark>{term}</mark>
              {after}
            </p>
            <small>
              Source 0{i + 1} · ¶ {text.split("\n").indexOf(line) + 1}
            </small>
          </div>
        );
      })}
    </div>
  );
}
function Launch({ children = "Launch investigation" }: { children?: string }) {
  return (
    <a className="pill" href="/workspace">
      {children}
      <ArrowUpRight />
    </a>
  );
}

const stages = [
  [
    "Extract claims",
    "Each statement is broken into individual claims with a link to the original passage.",
    "The receiving log",
    "Shipment K17 contained 120 crates on May 14, 2025 at 20:30.",
    "Quantity · 120 crates",
  ],
  [
    "Match context",
    "Names, units and dates are standardized so the comparison stays focused on the same event.",
    "Arrival time",
    "20:30 and 8:30 PM",
    "Same time · 20:30",
  ],
  [
    "Compare accounts",
    "The engine checks matching claims for incompatible values and flags uncertain wording for review.",
    "Shipment K17",
    "120 crates and 96 crates",
    "Difference · 24 crates",
  ],
  [
    "Verify findings",
    "Inspect both sources, record your decision and include the review history in your report.",
    "Investigator review",
    "Which count does the signed manifest support?",
    "Awaiting verification",
  ],
];
function Method() {
  const [step, setStep] = useState(0);
  const still = useReducedMotion();
  const [, , source, quote, detail] = stages[Math.max(0, step)];
  return (
    <section className="method band" id="method">
      <div className="methodInside">
        <div>
          <div className="kicker">
            How it works
            <i />
          </div>
          <h2>
            From statements
            <br />
            to <em>evidence.</em>
          </h2>
          <div className="steps">
            {stages.map(([title, body], i) => (
              <div key={title} className={step === i ? "activeStep" : ""}>
                <button
                  onClick={() => setStep(step === i ? -1 : i)}
                  aria-expanded={step === i}
                  aria-controls={"step" + i}
                >
                  <span>0{i + 1}</span>
                  {title}
                  {step === i ? <Minus /> : <Plus />}
                </button>
                <p id={"step" + i} hidden={step !== i}>
                  {body}
                </p>
              </div>
            ))}
          </div>
        </div>
        {step >= 0 && (
          <motion.aside
            className="deskNote"
            key={step}
            initial={still ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            aria-live="polite"
          >
            <small>
              <FileText size={15} />
              {source}
            </small>
            <p>{quote}</p>
            <span>{detail}</span>
          </motion.aside>
        )}
      </div>
    </section>
  );
}
export default function Home() {
  const [index, slide] = useState(0),
    [menu, toggle] = useState(false),
    [inspect, look] = useState(false);
  const item = demos[index];
  const start = useRef<{ x: number; y: number } | null>(null);
  const header = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const inspectButton = useRef<HTMLButtonElement>(null);
  function leaveCompare() {
    look(false);
    inspectButton.current?.focus({ preventScroll: true });
  }
  useEffect(() => {
    if (!menu) return;
    function outside(e: PointerEvent) {
      if (!header.current?.contains(e.target as Node)) toggle(false);
    }
    window.addEventListener("pointerdown", outside);
    return () => window.removeEventListener("pointerdown", outside);
  }, [menu]);
  function next(n: number) {
    slide((index + n + 3) % 3);
  }
  useEffect(() => {
    function close(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (menu) {
          toggle(false);
          trigger.current?.focus();
        } else if (inspect) leaveCompare();
      }
    }
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [menu, inspect]);
  return (
    <main className="home">
      <section
        className="hero"
        id="home"
        aria-label="Featured cases"
        onTouchStart={(e) => {
          const t = e.touches[0];
          start.current =
            e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
        }}
        onTouchEnd={(e) => {
          if (!start.current) return;
          const t = e.changedTouches[0],
            dx = t.clientX - start.current.x,
            dy = t.clientY - start.current.y;
          start.current = null;
          if (!menu && Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 2)
            next(dx > 0 ? -1 : 1);
        }}
      >
        <div className="scene">
          {demos.map((_, i) => (
            <div
              className={i === index ? "show" : ""}
              key={i}
              style={{ backgroundImage: "url(/" + i + ".webp)" }}
            />
          ))}
        </div>
        <header ref={header}>
          <Logo />
          <nav>
            {links.map(([label, id]) => (
              <a key={id} href={"#" + id}>
                {label}
              </a>
            ))}
          </nav>
          <div className="actions">
            <Launch>Open workspace</Launch>
            <button
              aria-label={menu ? "Close menu" : "Open menu"}
              aria-expanded={menu}
              className="menuButton"
              ref={trigger}
              onClick={() => toggle(!menu)}
            >
              {menu ? <X /> : <span />}
            </button>
          </div>
          {menu && (
            <div className="menuPanel" onClick={() => toggle(false)}>
              {links.map(([label, id]) => (
                <a key={id} href={"#" + id}>
                  {label}
                  <ArrowDown />
                </a>
              ))}
              <a href="/workspace">
                Workspace
                <ArrowUpRight />
              </a>
              <a href={"/workspace?demo=" + index}>
                Explore demo case
                <ArrowUpRight />
              </a>
              {process.env.NEXT_PUBLIC_INCLUDE_SOURCE === "1" && (
                <a href="/ContraLens.zip" download>
                  Download source
                  <ArrowDown />
                </a>
              )}
            </div>
          )}
        </header>
        {!inspect ? (
          <div className="intro">
            <div className="kicker">
              <i />
              Forensic contradiction intelligence
              <i />
            </div>
            <h1>
              Every statement tells a story. <br />
              Not every story{" "}
              <em>
                agrees.
                <svg
                  aria-hidden="true"
                  viewBox="0 0 199 11"
                  fill="currentColor"
                  preserveAspectRatio="none"
                >
                  <path d="M1 9 Q82 -4 183 3 Q219 6 171 6 Q99 3 1 10Z" />
                </svg>
              </em>
            </h1>
            <p>
              Compare statements, trace conflicting claims to their sources and
              see where the evidence needs a closer look.
            </p>
            <div className="heroActions">
              <Launch />
              <a className="under" href={"/workspace?demo=" + index}>
                Explore demo case <ArrowRight />
              </a>
            </div>
          </div>
        ) : (
          <div className="inspect">
            <button
              className="closeInspect"
              autoFocus
              aria-label="Close comparison"
              onClick={leaveCompare}
            >
              <X />
            </button>
            <div className="kicker">
              Case file 0{index + 1} · Potential conflict
            </div>
            <h2>{item.name}</h2>
            <Comparison index={index} />
            <a className="under" href={"/workspace?demo=" + index}>
              Review in workspace <ArrowRight />
            </a>
          </div>
        )}
        <footer>
          <button
            className="casePreview"
            ref={inspectButton}
            aria-expanded={inspect}
            aria-label={"Compare excerpts from " + item.name}
            onClick={() => look(!inspect)}
          >
            <span className="caseIcon">
              <FolderOpen />
            </span>
            <span aria-live="polite">
              <small>
                Case file 0{index + 1} <i /> {item.site}
              </small>
              <strong>
                {item.name} <ArrowUpRight />
              </strong>
            </span>
          </button>
          <a className="down" href="#method">
            Scroll to explore <MoveDown />
          </a>
          <div className="carousel">
            <span>
              0{index + 1}{" "}
              <i>
                <b style={{ transform: "translateX(" + index * 100 + "%)" }} />
              </i>{" "}
              03
            </span>
            <button aria-label="Previous case" onClick={() => next(-1)}>
              <ArrowLeft />
            </button>

            <button aria-label="Next case" onClick={() => next(1)}>
              <ArrowRight />
            </button>
          </div>
        </footer>
      </section>
      <Method />
      <section id="demos" className="band demos">
        <div className="kicker">
          <i />
          Fictional demo cases
          <i />
        </div>
        <h2>
          One case. <em>Two accounts.</em>
        </h2>
        <div className="casePicker" role="group" aria-label="Choose a case">
          {demos.map((x, i) => (
            <button
              key={x.name}
              aria-pressed={index === i}
              onClick={() => slide(i)}
            >
              <span>0{i + 1}</span>
              {x.category}
            </button>
          ))}
        </div>
        <div className="caseSpread" aria-live="polite">
          <div
            className="caseArt"
            style={{ backgroundImage: "url(/" + index + ".webp)" }}
          >
            <small>
              <MapPin size={16} />
              {item.site}
            </small>
            <h3>{item.name}</h3>
          </div>
          <div className="transcript">
            <Comparison index={index} />
            <a href={"/workspace?demo=" + index} className="under">
              Explore demo case <ArrowUpRight />
            </a>
          </div>
        </div>
      </section>
      <section className="band principles" id="principles">
        <div className="kicker">
          <i />
          Our principles
          <i />
        </div>
        <h2>
          People make <em>the call.</em>
        </h2>
        <p>
          A discrepancy is a question to investigate. Every comparison links to
          its source, and every review records a human decision. Conflicting
          statements alone cannot establish intent or wrongdoing.
        </p>
        <Launch />
      </section>
      <footer className="end">
        <Logo />
        <a href="#home">
          Back to top <ArrowDown />
        </a>
      </footer>
    </main>
  );
}
