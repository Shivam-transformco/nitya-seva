import { useEffect, useState } from "react";
import { api, onNotificationsChanged, onSessionEnded } from "./api";
import { ROLE_LABELS, can } from "./format";
import { Link, navigate, useRoute } from "./router";
import { Brand, Loading } from "./ui";
import Account from "./pages/Account";
import Activity from "./pages/Activity";
import AddPledge from "./pages/AddPledge";
import ChangePassword from "./pages/ChangePassword";
import Counter from "./pages/Counter";
import Dashboard from "./pages/Dashboard";
import Deleted from "./pages/Deleted";
import DuesMonth from "./pages/DuesMonth";
import Login from "./pages/Login";
import Messages from "./pages/Messages";
import Notifications from "./pages/Notifications";
import Overdue from "./pages/Overdue";
import PledgeDetail from "./pages/PledgeDetail";
import Pledges from "./pages/Pledges";
import Reports from "./pages/Reports";
import Staff from "./pages/Staff";
import Statements, { Statement } from "./pages/Statements";

const UNREAD_POLL_MS = 60_000;

export default function Portal() {
  // undefined while checking the session, null when logged out.
  const [user, setUser] = useState(undefined);

  useEffect(() => {
    api("/auth/me").then(setUser, () => setUser(null));
    return onSessionEnded(() => setUser(null));
  }, []);

  if (user === undefined) return <Loading label="Opening the portal…" />;
  if (!user) return <Login onLogin={setUser} />;
  if (user.mustChangePassword) {
    return (
      <div className="auth-wrap">
        <div className="auth-card">
          <Brand />
          <h1>Choose your password</h1>
          <p className="p-muted">You signed in with a temporary password. Please set your own before continuing.</p>
          <ChangePassword onDone={setUser} />
        </div>
      </div>
    );
  }
  return <Shell user={user} onUser={setUser} />;
}

function useUnreadCount() {
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    const refresh = () => api("/notifications?unread=true&limit=1").then((d) => setUnread(d.unread), () => {});
    refresh();
    const timer = setInterval(() => document.visibilityState === "visible" && refresh(), UNREAD_POLL_MS);
    const off = onNotificationsChanged(refresh);
    return () => {
      clearInterval(timer);
      off();
    };
  }, []);
  return unread;
}

function Shell({ user, onUser }) {
  const { path, params } = useRoute();
  const unread = useUnreadCount();
  const seesAll = can(user, "pledges.viewAll");
  const hasDashboard = can(user, "reports.view");

  async function logout() {
    await api("/auth/logout", { method: "POST" }).catch(() => {});
    navigate("/");
    onUser(null);
  }

  const nav = [
    hasDashboard && { to: "/", label: "Dashboard", match: (p) => p === "/" },
    user.role !== "viewer" && {
      to: "/pledges",
      label: seesAll ? "Pledges" : "My sevaks",
      match: (p) => p.startsWith("/pledges") || (!hasDashboard && p === "/"),
    },
    can(user, "staff.manage") && { to: "/staff", label: "Staff", match: (p) => p === "/staff" },
    can(user, "counter.manage") && { to: "/counter", label: "Counter", match: (p) => p === "/counter" },
    hasDashboard && {
      to: "/reports",
      label: "Reports",
      match: (p) => p.startsWith("/reports") || p === "/overdue" || p.startsWith("/statements") || p === "/messages",
    },
    can(user, "audit.view") && { to: "/activity", label: "Activity", match: (p) => p === "/activity" },
  ].filter(Boolean);

  return (
    <div className="shell">
      <header className="topbar">
        <div className="topbar-inner">
          <Brand />
          <nav className="mainnav" aria-label="Main">
            {nav.map((n) => (
              <Link key={n.to} to={n.to} className={n.match(path) ? "active" : undefined}>
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="topbar-right">
            <Link to="/notifications" className={`bell${path === "/notifications" ? " active" : ""}`} aria-label={`Notifications, ${unread} unread`}>
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                <path fill="currentColor" d="M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22Zm7-6V11a7 7 0 0 0-5.5-6.84V3.5a1.5 1.5 0 0 0-3 0v.66A7 7 0 0 0 5 11v5l-2 2v1h18v-1l-2-2Z" />
              </svg>
              {unread > 0 && <span className="bell-count">{unread > 99 ? "99+" : unread}</span>}
            </Link>
            <details className="account">
              <summary>
                <span className="avatar" aria-hidden="true">{user.name.slice(0, 1).toUpperCase()}</span>
                <span className="sr-only">Account menu</span>
              </summary>
              <div className="account-menu">
                <p>
                  <strong>{user.name}</strong>
                  <span className="p-muted">{ROLE_LABELS[user.role]}</span>
                </p>
                <Link to="/account" onClick={(e) => e.currentTarget.closest("details").removeAttribute("open")}>
                  Change password
                </Link>
                <button type="button" onClick={logout}>
                  Log out
                </button>
              </div>
            </details>
          </div>
        </div>
      </header>
      <main className="page">
        <Page path={path} params={params} user={user} onUser={onUser} />
      </main>
    </div>
  );
}

function Page({ path, params, user, onUser }) {
  const pledgeId = path.match(/^\/pledges\/([a-f0-9]{24})$/i)?.[1];
  const sevakId = path.match(/^\/statements\/([a-f0-9]{24})$/i)?.[1];
  const dueMonth = path.match(/^\/reports\/month\/(\d{4}-(?:0[1-9]|1[0-2]))$/)?.[1];
  const worksPledges = user.role !== "viewer";

  if (pledgeId && worksPledges) return <PledgeDetail id={pledgeId} user={user} />;
  if (dueMonth && worksPledges) return <DuesMonth key={dueMonth} month={dueMonth} />;
  if (path === "/overdue" && worksPledges) return <Overdue user={user} />;
  if (path === "/statements" && can(user, "statements.view")) return <Statements params={params} />;
  if (sevakId && can(user, "statements.view")) return <Statement sevakId={sevakId} params={params} />;
  if (path === "/" && can(user, "reports.view")) return <Dashboard user={user} />;
  if ((path === "/" || path === "/pledges") && worksPledges) return <Pledges params={params} user={user} />;
  if (path === "/pledges/new" && can(user, "pledges.manage")) return <AddPledge user={user} />;
  if (path === "/notifications") return <Notifications />;
  if (path === "/account") return <Account user={user} onUser={onUser} />;
  if (path === "/staff" && can(user, "staff.manage")) return <Staff user={user} />;
  if (path === "/reports" && can(user, "reports.view")) return <Reports user={user} />;
  if (path === "/messages" && can(user, "messages.share")) return <Messages params={params} />;
  if (path === "/counter" && can(user, "counter.manage")) return <Counter />;
  if (path === "/deleted" && can(user, "bin.manage")) return <Deleted params={params} user={user} />;
  if (path === "/activity" && can(user, "audit.view")) return <Activity params={params} />;
  return (
    <div className="p-card">
      <h1>Page not found</h1>
      <p>
        <Link to="/">Go to the start page</Link>
      </p>
    </div>
  );
}
