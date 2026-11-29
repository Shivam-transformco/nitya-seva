import { useEffect, useState } from "react";

// Hash routes (#/pledges/123) need no server rewrites on static hosting.

function readHash() {
  const raw = window.location.hash.replace(/^#/, "") || "/";
  const [path, search = ""] = raw.split("?");
  return { path: path || "/", params: new URLSearchParams(search) };
}

const hashOf = (url) => new URL(url).hash || "#/";
const pathOf = (hash) => hash.replace(/^#/, "").split("?")[0] || "/";

/**
 * The page at each step of this tab's history (by `history.state.idx`), so a "←" link can tell whether the
 * page before was the one it points to. Kept in sessionStorage so it survives a reload.
 */
const VISITED_KEY = "portal-visited";
let visited = {};
let currentIdx;
try {
  visited = JSON.parse(sessionStorage.getItem(VISITED_KEY) ?? "{}");
} catch {
  visited = {};
}

/** Numbers a new history entry (one following the current) or picks up the number of one we went back or forward to. */
function trackEntry() {
  let idx = window.history.state?.idx;
  if (typeof idx !== "number") {
    idx = currentIdx === undefined ? 0 : currentIdx + 1;
    window.history.replaceState({ ...window.history.state, idx }, "");
    for (const k of Object.keys(visited)) if (Number(k) >= idx) delete visited[k];
  }
  visited[idx] = window.location.hash || "#/";
  currentIdx = idx;
  try {
    sessionStorage.setItem(VISITED_KEY, JSON.stringify(visited));
  } catch {
    // Private browsing: "←" links just go to their page.
  }
}
if (typeof window !== "undefined") trackEntry();

/** The page just before this one in the tab's history, if it's `to`'s page (with whatever filters it had). */
function previousIf(to) {
  const prev = visited[currentIdx - 1];
  return prev && pathOf(prev) === pathOf(to) ? prev : null;
}

/** Where each page was scrolled to when it was left, so back and forward return to the same spot. */
const scrollPositions = new Map();
/** Set when the change comes from a link or `navigate`, which start at the top; back and forward don't set it. */
let followingLink = false;

if (typeof window !== "undefined" && "scrollRestoration" in window.history) window.history.scrollRestoration = "manual";

/** Scrolls to `y` once the page is tall enough (its data loads after it renders), giving up after a couple of seconds. */
function restoreScroll(y) {
  const until = Date.now() + 2000;
  let cancelled = false;
  const USER_SCROLL = ["wheel", "touchstart", "keydown"];
  const cancel = () => {
    cancelled = true;
    USER_SCROLL.forEach((t) => window.removeEventListener(t, cancel));
  };
  USER_SCROLL.forEach((t) => window.addEventListener(t, cancel, { once: true, passive: true }));
  const attempt = () => {
    if (cancelled) return;
    const reachable = document.documentElement.scrollHeight - window.innerHeight >= y;
    window.scrollTo(0, reachable ? y : document.documentElement.scrollHeight);
    if (!reachable && Date.now() < until) requestAnimationFrame(attempt);
    else cancel();
  };
  requestAnimationFrame(attempt);
}

/** Marks the coming hash change as following a link, unless it's to the page already showing (no change fires). */
const markLink = (to) => {
  followingLink = `#${to}` !== (window.location.hash || "#/");
};

export function useRoute() {
  const [route, setRoute] = useState(readHash);
  useEffect(() => {
    const onChange = (e) => {
      // The browser doesn't scroll for a hash change, so this is still the old page's position.
      scrollPositions.set(hashOf(e.oldURL), window.scrollY);
      trackEntry();
      setRoute(readHash());
      const saved = scrollPositions.get(hashOf(e.newURL));
      if (!followingLink && saved) restoreScroll(saved);
      else window.scrollTo(0, 0);
      followingLink = false;
    };
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return route;
}

export function navigate(to) {
  markLink(to);
  window.location.hash = to;
}

/** Back to `to`'s page as it was left (filters, scroll) if that's where we came from; otherwise to `to`. */
export function goBack(to) {
  if (previousIf(to)) window.history.back();
  else navigate(to);
}

/** A "←" link that behaves like the browser's back button when the page before is the one it points to. */
export function BackLink({ to, ...props }) {
  const prev = previousIf(to);
  return (
    <a
      href={prev ?? `#${to}`}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        if (prev) {
          e.preventDefault();
          window.history.back();
        } else markLink(to);
      }}
      {...props}
    />
  );
}

export function Link({ to, onClick, ...props }) {
  return (
    <a
      href={`#${to}`}
      onClick={(e) => {
        // Opening in a new tab leaves this one where it is.
        if (!(e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0)) markLink(to);
        onClick?.(e);
      }}
      {...props}
    />
  );
}
