import { useEffect, useRef, useState } from "react";
import { LIKELIHOOD_LABELS, MANDATE_LABELS, MODE_SHORT, ORIGIN_LABELS, STATUS_LABELS } from "./format";
import { Link } from "./router";

export function Brand() {
  return (
    <Link to="/" className="brand">
      <img src="../images/ISKCON_logo_2.png" alt="" width="34" height="34" />
      <span>
        Nitya Seva <small>Staff portal</small>
      </span>
    </Link>
  );
}

/** A link for people who can open the page it points to, plain content for everyone else. */
export function MaybeLink({ when, to, className, children }) {
  if (when) return <Link to={to} className={className}>{children}</Link>;
  return className ? <div className={className}>{children}</div> : children;
}

export function OriginBadge({ origin }) {
  if (!origin || origin === "website" || origin === "legacy") return null;
  return <span className="badge badge-origin">{ORIGIN_LABELS[origin]}</span>;
}

export function StatusBadge({ status }) {
  return <span className={`badge badge-${status}`}>{STATUS_LABELS[status] ?? status}</span>;
}

/** How the sevak pays, with the mandate state for auto-debits unless it's active. */
export function ModeBadge({ setup }) {
  if (!setup) return null;
  const status = setup.mandate?.status;
  const text = status && status !== "active" ? `${MODE_SHORT[setup.mode]} · ${MANDATE_LABELS[status]}` : MODE_SHORT[setup.mode];
  return <span className={`badge badge-mode badge-mode-${setup.mode}${status ? ` badge-mandate-${status}` : ""}`}>{text}</span>;
}

/** A dropdown of checkboxes; ticking several matches any of them. `options` is [[value, label], ...]. */
export function MultiSelect({ label, allLabel, options, selected, onChange }) {
  const ref = useRef(null);
  // Ticks show at once; the list catches up when the address changes.
  const [ticked, setTicked] = useState(selected);
  const key = selected.join(",");
  useEffect(() => setTicked(key ? key.split(",") : []), [key]);
  useEffect(() => {
    const close = (e) => {
      if (ref.current?.open && !ref.current.contains(e.target)) ref.current.open = false;
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);

  const change = (next) => {
    setTicked(next);
    onChange(next);
  };
  const picked = options.filter(([v]) => ticked.includes(v));
  const text = !picked.length ? allLabel : picked.length === 1 ? picked[0][1] : `${label}: ${picked.length} selected`;
  return (
    <details className={`multi${picked.length ? " multi-on" : ""}`} ref={ref}>
      <summary>{text}</summary>
      <div className="multi-menu" role="group" aria-label={label}>
        {options.map(([v, l]) => (
          <label key={v} className="multi-option">
            <input type="checkbox" checked={ticked.includes(v)} onChange={() => change(ticked.includes(v) ? ticked.filter((t) => t !== v) : [...ticked, v])} />
            {l}
          </label>
        ))}
        {picked.length > 0 && (
          <button type="button" className="link-btn" onClick={() => change([])}>
            Clear
          </button>
        )}
      </div>
    </details>
  );
}

/** Nothing for confirmed pledges: their status badge already says so. */
export function LikelihoodBadge({ likelihood }) {
  return likelihood && likelihood !== "giving" ? <span className={`badge badge-likely badge-likely-${likelihood}`}>{LIKELIHOOD_LABELS[likelihood]}</span> : null;
}

export function DueBadge({ due }) {
  return due ? <span className={`due due-${due.tone}`}>{due.text}</span> : null;
}

export function ErrorNote({ error }) {
  if (!error) return null;
  return (
    <p className="p-error" role="alert">
      {error.message ?? String(error)}
    </p>
  );
}

export function Loading({ label = "Loading…" }) {
  return <p className="p-muted p-loading">{label}</p>;
}

export function Empty({ children }) {
  return <p className="p-empty">{children}</p>;
}

export function Field({ label, hint, children, className = "" }) {
  return (
    <label className={`p-field ${className}`}>
      <span className="p-label">{label}</span>
      {children}
      {hint && <span className="p-hint">{hint}</span>}
    </label>
  );
}

export function PageHead({ title, sub, actions }) {
  return (
    <div className="p-head">
      <div>
        <h1>{title}</h1>
        {sub && <p className="p-muted">{sub}</p>}
      </div>
      {actions && <div className="p-head-actions">{actions}</div>}
    </div>
  );
}

export function Pager({ page, limit, total, onPage }) {
  const pages = Math.max(1, Math.ceil(total / limit));
  if (pages <= 1) return null;
  return (
    <nav className="p-pager" aria-label="Pages">
      <button className="pbtn pbtn-ghost" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Previous
      </button>
      <span className="p-muted">
        Page {page} of {pages}
      </span>
      <button className="pbtn pbtn-ghost" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        Next
      </button>
    </nav>
  );
}
