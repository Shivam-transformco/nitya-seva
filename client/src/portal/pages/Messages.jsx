import { useState } from "react";
import { useApi } from "../api";
import { BackLink, navigate } from "../router";
import { ErrorNote, Loading, PageHead } from "../ui";

/** Ready-to-send updates for the team's WhatsApp group. */
export default function Messages({ params }) {
  const kinds = useApi("/messages");
  const kind = params.get("kind") || kinds.data?.[0]?.kind;
  const message = useApi(kind ? `/messages/${kind}` : null);
  const [copied, setCopied] = useState(false);
  const text = message.data?.text ?? "";

  async function copy() {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <>
      <p className="crumbs">
        <BackLink to="/reports">← Reports</BackLink>
      </p>
      <PageHead title="WhatsApp updates" sub="Made fresh each time from the portal. Share it, then pick the group in WhatsApp." />
      <ErrorNote error={kinds.error || message.error} />
      {kinds.data?.length > 1 && (
        <div className="tabs" role="tablist" aria-label="Updates">
          {kinds.data.map((k) => (
            <button key={k.kind} type="button" role="tab" aria-selected={k.kind === kind} onClick={() => navigate(`/messages?kind=${k.kind}`)}>
              {k.title}
            </button>
          ))}
        </div>
      )}
      <section className="p-card">
        <h2>{message.data?.title ?? kinds.data?.find((k) => k.kind === kind)?.title}</h2>
        <p className="p-muted">{kinds.data?.find((k) => k.kind === kind)?.description}</p>
        <div className="btn-row">
          {navigator.share && (
            <button type="button" className="pbtn" disabled={!text} onClick={() => navigator.share({ text }).catch(() => {})}>
              Share
            </button>
          )}
          <a className={`pbtn${navigator.share ? " pbtn-ghost" : ""}`} href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" aria-disabled={!text}>
            Open in WhatsApp
          </a>
          <button type="button" className="pbtn pbtn-ghost" disabled={!text} onClick={copy}>
            {copied ? "Copied" : "Copy"}
          </button>
          <button type="button" className="pbtn pbtn-ghost" onClick={message.reload} disabled={message.loading}>
            Refresh
          </button>
        </div>
        {message.loading && !text ? <Loading /> : <pre className="wa-preview" aria-label="Message">{text}</pre>}
      </section>
    </>
  );
}
