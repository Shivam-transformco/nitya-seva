import { useState } from "react";
import { qs, useApi } from "../api";
import {
  FLAG_LABELS,
  FREQUENCIES,
  LIKELIHOODS,
  LIKELIHOOD_LABELS,
  MODE_LABELS,
  MODE_SHORT,
  ORIGIN_LABELS,
  STATUSES,
  STATUS_LABELS,
  can,
  currentMonth,
  dueLabel,
  formatDate,
  formatINR,
  monthLabel,
  perLabel,
  plural,
  unpaidLabel,
} from "../format";
import { Link, navigate } from "../router";
import { DueBadge, Empty, ErrorNote, LikelihoodBadge, Loading, ModeBadge, MultiSelect, OriginBadge, PageHead, Pager, StatusBadge } from "../ui";

const FILTER_KEYS = [
  "status",
  "assignedTo",
  "due",
  "overdue",
  "later",
  "flagged",
  "hidden",
  "mode",
  "mandate",
  "origin",
  "frequency",
  "likelihood",
  "minAmount",
  "maxAmount",
  "quietDays",
  "q",
  "sort",
  "page",
];

const CLEAR_VIEW = { due: "", overdue: "", later: "", flagged: "", hidden: "" };
const VIEWS = [
  { id: "all", label: "All", params: {} },
  { id: "due", label: "Due today", params: { due: "true", sort: "nextFollowUp" } },
  { id: "later", label: "Reach out later", params: { later: "true", sort: "nextFollowUp" } },
  { id: "overdue", label: "Payment overdue", params: { overdue: "true" } },
  { id: "hidden", label: "Hidden from counter", params: { hidden: "true" }, adminOnly: true },
  { id: "flagged", label: "Not genuine", params: { flagged: "true" } },
];

const QUIET_DAYS = [
  ["7", "a week"],
  ["30", "a month"],
  ["90", "3 months"],
  ["180", "6 months"],
];

/** Applies when focus leaves both boxes, or on Enter, so typing doesn't reload the list on every key. */
function AmountRange({ min, max, onChange }) {
  const [from, setFrom] = useState(min);
  const [to, setTo] = useState(max);
  const apply = () => {
    if (from !== min || to !== max) onChange({ minAmount: from, maxAmount: to });
  };
  return (
    <div
      className="amount-range"
      role="group"
      aria-label="Amount a month"
      onKeyDown={(e) => e.key === "Enter" && apply()}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && apply()}
    >
      <input type="number" min="0" inputMode="numeric" placeholder="₹ a month from" aria-label="Amount a month from" value={from} onChange={(e) => setFrom(e.target.value)} />
      <span aria-hidden="true">–</span>
      <input type="number" min="0" inputMode="numeric" placeholder="up to" aria-label="Amount a month up to" value={to} onChange={(e) => setTo(e.target.value)} />
    </div>
  );
}

/** Multi-choice filters travel as "a,b" in the address. */
const listOf = (value) => (value ? value.split(",") : []);
const toggled = (list, value) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

const total = (buckets, keys) =>
  buckets.filter((b) => keys.includes(b.key)).reduce((t, b) => ({ count: t.count + b.count, monthly: t.monthly + b.monthly }), { count: 0, monthly: 0 });

function SummaryGroup({ title, buckets, labels, active, onPick }) {
  if (!buckets.length) return null;
  const order = [...Object.keys(labels), "none"];
  const sorted = [...buckets].sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  return (
    <div className="summary-group">
      <span className="p-label">{title}</span>
      {sorted.map((b) => (
        <button key={b.key} type="button" className="summary-chip" aria-pressed={active.includes(b.key)} onClick={() => onPick(toggled(active, b.key))}>
          {labels[b.key] ?? "Not set"} <strong>{b.count}</strong>
          {b.monthly > 0 && <small>{formatINR(b.monthly)}/mo</small>}
        </button>
      ))}
    </div>
  );
}

/** Where the pledges on screen stand; clicking a chip narrows the list to it. */
function Summary({ data, filters, onFilter }) {
  if (!data) return null;
  const giving = total(data.shownByStatus, ["confirmed"]);
  const following = total(data.shownByStatus, ["new", "contacted"]);
  const paused = total(data.shownByStatus, ["paused"]);
  return (
    <section className="p-card summary" aria-label="Where these pledges stand">
      <div className="summary-totals">
        <div>
          <strong>{data.count}</strong>
          <span className="p-muted">{data.count === 1 ? "pledge" : "pledges"}</span>
        </div>
        <div>
          <strong>{formatINR(giving.monthly)}</strong>
          <span className="p-muted">a month confirmed ({plural(giving.count, "sevak")})</span>
        </div>
        <div>
          <strong>{formatINR(following.monthly)}</strong>
          <span className="p-muted">a month still being followed up ({following.count})</span>
        </div>
        {paused.count > 0 && (
          <div>
            <strong>{formatINR(paused.monthly)}</strong>
            <span className="p-muted">a month paused ({paused.count})</span>
          </div>
        )}
      </div>
      <SummaryGroup title="Status" buckets={data.byStatus} labels={STATUS_LABELS} active={listOf(filters.status)} onPick={(s) => onFilter({ status: s.join(",") })} />
      <SummaryGroup
        title="How likely"
        buckets={data.byLikelihood}
        labels={LIKELIHOOD_LABELS}
        active={listOf(filters.likelihood)}
        onPick={(l) => onFilter({ likelihood: l.join(",") })}
      />
      <SummaryGroup
        title="How they pay"
        buckets={data.byMode}
        labels={{ ...MODE_SHORT, none: "Not recorded" }}
        active={listOf(filters.mode)}
        onPick={(m) => onFilter({ mode: m.join(","), mandate: "" })}
      />
    </section>
  );
}

export function PledgeRows({ items, showAssignee, sort }) {
  if (!items.length) return <Empty>No pledges match.</Empty>;
  return (
    <ul className="rows">
      {items.map((p) => (
        <li key={p._id}>
          <Link to={`/pledges/${p._id}`} className="row">
            <span className="row-main">
              <strong>{p.sevak?.name ?? "Unknown sevak"}</strong>
              <span className="p-muted">
                {p.sevak?.phone} · {p.seva}
              </span>
              {p.followUpReason && p.nextFollowUpAt && !p.flag && (
                <span className="row-reason">
                  Reach out {formatDate(p.nextFollowUpAt)}: {p.followUpReason}
                </span>
              )}
            </span>
            <span className="row-amount">
              {p.amount ? (
                <>
                  {formatINR(p.amount)}
                  <small>{perLabel(p.frequency)}</small>
                </>
              ) : (
                <small>Amount not set</small>
              )}
            </span>
            <span className="row-meta">
              <StatusBadge status={p.status} />
              <LikelihoodBadge likelihood={p.likelihood} />
              <OriginBadge origin={p.origin} />
              {!p.flag && <ModeBadge setup={p.paymentSetup} />}
              {p.flag && <span className="badge badge-flag">{FLAG_LABELS[p.flag.reason]}</span>}
              {!p.flag && p.hiddenFromCounter && <span className="badge badge-hidden">Off counter</span>}
              {!p.flag && <DueBadge due={dueLabel(p.nextFollowUpAt)} />}
              {p.owing?.unpaid.length > 0 && (
                <span className="badge badge-due-missed">{unpaidLabel(p.owing.missedInRow, p.owing.unpaid)}</span>
              )}
              {p.owing?.dueNow && (
                <span className="badge badge-due-due">
                  {formatINR(p.owing.dueNow.amount)} due by {p.owing.dueNow.day} {monthLabel(currentMonth()).split(" ")[0]}
                </span>
              )}
            </span>
            <span className="row-side p-muted">
              {showAssignee && <span>{p.assignee ? p.assignee.name : "Unassigned"}</span>}
              {sort === "lastContact" ? (
                <span>{p.lastContactAt ? `Last contact ${formatDate(p.lastContactAt)}` : "Never contacted"}</span>
              ) : (
                <span>{formatDate(p.createdAt)}</span>
              )}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function Pledges({ params, user }) {
  const isAdmin = can(user, "pledges.viewAll");
  const filters = Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) ?? ""]));
  const staff = useApi(isAdmin ? "/users" : null);
  const list = useApi(`/pledges${qs(filters)}`);
  const summary = useApi(`/pledges/summary${qs({ ...filters, page: "", sort: "" })}`);
  const [search, setSearch] = useState(filters.q);
  const view =
    filters.flagged === "true"
      ? "flagged"
      : filters.hidden === "true"
        ? "hidden"
        : filters.overdue === "true"
          ? "overdue"
          : filters.due === "true"
            ? "due"
            : filters.later === "true"
              ? "later"
              : "all";

  const update = (changes) => {
    const next = { ...filters, page: "", ...changes };
    navigate(`/pledges${qs(next)}`);
  };

  function submitSearch(e) {
    e.preventDefault();
    const q = search.trim();
    update({ q: q.length >= 2 ? q : "" });
  }

  return (
    <>
      <PageHead
        title={isAdmin ? "Pledges" : "My sevaks"}
        sub={isAdmin ? "Everyone who has offered Nitya Seva." : "Sevaks assigned to you for follow-up."}
        actions={
          <>
            {can(user, "bin.manage") && (
              <Link to="/deleted" className="pbtn pbtn-ghost pbtn-small">
                Recently deleted
              </Link>
            )}
            {can(user, "pledges.manage") && (
              <Link to="/pledges/new" className="pbtn pbtn-small">
                Add pledge
              </Link>
            )}
          </>
        }
      />

      <div className="tabs" role="tablist">
        {VIEWS.filter((v) => isAdmin || !v.adminOnly).map((v) => (
          <button key={v.id} role="tab" aria-selected={view === v.id} onClick={() => update({ ...CLEAR_VIEW, ...v.params })}>
            {v.label}
          </button>
        ))}
      </div>

      <div className="filters">
        <form className="search" onSubmit={submitSearch} role="search">
          <input type="search" placeholder="Search name, phone or email" aria-label="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
          <button className="pbtn pbtn-ghost">Search</button>
        </form>
        <MultiSelect
          label="Status"
          allLabel="All statuses"
          options={STATUSES.map((s) => [s, STATUS_LABELS[s]])}
          selected={listOf(filters.status)}
          onChange={(s) => update({ status: s.join(",") })}
        />
        <MultiSelect
          label="How they pay"
          allLabel="Any payment mode"
          options={[...Object.entries(MODE_LABELS), ["pending", "Mandate not active yet"], ["none", "Not recorded"]]}
          selected={[...listOf(filters.mode), ...(filters.mandate === "submitted" ? ["pending"] : [])]}
          onChange={(m) => update({ mode: m.join(","), mandate: "" })}
        />
        <MultiSelect
          label="Came from"
          allLabel="Any source"
          options={Object.entries(ORIGIN_LABELS)}
          selected={listOf(filters.origin)}
          onChange={(o) => update({ origin: o.join(",") })}
        />
        <MultiSelect
          label="How often"
          allLabel="Any frequency"
          options={FREQUENCIES.map((f) => [f, f])}
          selected={listOf(filters.frequency)}
          onChange={(f) => update({ frequency: f.join(",") })}
        />
        {isAdmin && (
          <MultiSelect
            label="Assigned to"
            allLabel="Anyone"
            options={[["none", "Unassigned"], ...(staff.data ?? []).map((u) => [u._id, u.name])]}
            selected={listOf(filters.assignedTo)}
            onChange={(a) => update({ assignedTo: a.join(",") })}
          />
        )}
        <MultiSelect
          label="How likely"
          allLabel="Any level"
          options={[["giving", LIKELIHOOD_LABELS.giving], ...LIKELIHOODS.map((l) => [l, LIKELIHOOD_LABELS[l]]), ["none", "Level not set"]]}
          selected={listOf(filters.likelihood)}
          onChange={(l) => update({ likelihood: l.join(",") })}
        />
        <select aria-label="Not contacted in" value={filters.quietDays} onChange={(e) => update({ quietDays: e.target.value })}>
          <option value="">Any last contact</option>
          {QUIET_DAYS.map(([days, label]) => (
            <option key={days} value={days}>
              Not contacted in {label}
            </option>
          ))}
        </select>
        <AmountRange key={`${filters.minAmount}-${filters.maxAmount}`} min={filters.minAmount} max={filters.maxAmount} onChange={update} />
        <select aria-label="Sort" value={filters.sort || "newest"} onChange={(e) => update({ sort: e.target.value })}>
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="nextFollowUp">Next follow-up</option>
          <option value="amount">Highest amount</option>
          <option value="likelihood">Most likely first</option>
          <option value="lastContact">Longest since contact</option>
          <option value="lastPaid">Longest since paid</option>
        </select>
      </div>

      <Summary data={summary.data} filters={filters} onFilter={update} />

      <section className="p-card p-card-flush">
        <ErrorNote error={list.error} />
        {list.data ? (
          <>
            <p className="p-muted rows-count">{plural(list.data.total, "pledge")}</p>
            <PledgeRows items={list.data.items} showAssignee={isAdmin} sort={filters.sort} />
            <Pager page={list.data.page} limit={list.data.limit} total={list.data.total} onPage={(page) => update({ page: String(page) })} />
          </>
        ) : (
          list.loading && <Loading />
        )}
      </section>
    </>
  );
}
