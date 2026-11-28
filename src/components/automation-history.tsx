"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, ApiError } from "@/lib/api";
import { Icon } from "./icon";
import { Modal } from "./modal";
import styles from "./automation-history.module.css";

type Run = { mode?: "now" | "period"; scheduled_for?: string | null; id: string; state: string; total: number; processed: number; message: string; started_at: string; finished_at: string | null };
type Entry = { id: string; site_name: string; username: string; state: string; message: string; finished_at: string };
type RunPage = { runs: Run[]; total: number; pageSize: number };
type Detail = { run: Run; accounts: Entry[]; total: number; pageSize: number };
const labels: Record<string, string> = { running: "Running", completed: "Completed", stopped: "Stopped", failed: "Failed", interrupted: "Interrupted", "login-required": "Login required", skipped: "Skipped" };
const date = (value: string) => new Date(value).toLocaleString();
const day = (value: string) => new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
const time = (value: string) => new Date(value).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
const duration = (run: Run) => {
  if (!run.finished_at) return "In progress";
  const seconds = Math.max(0, Math.round((new Date(run.finished_at).getTime() - new Date(run.started_at).getTime()) / 1000));
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
};

export function AutomationHistory({ running, onClose }: { running: boolean; onClose: () => void }) {
  const router = useRouter();
  const [data, setData] = useState<RunPage | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [entryPage, setEntryPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [deleting, setDeleting] = useState<Run | "all" | null>(null);
  const generation = useRef(0);
  useEffect(() => {
    let cancelled = false, fetching = false;
    const controller = new AbortController();
    const load = async () => {
      if (fetching) return;
      fetching = true;
      const request = ++generation.current;
      try {
        const runs = await apiFetch<RunPage>(`automation/history?page=${page}`, { signal: controller.signal });
        const details = selected ? await apiFetch<Detail>(`automation/history/${selected}?page=${entryPage}`, { signal: controller.signal }) : null;
        if (!cancelled && request === generation.current) { setData(runs); setDetail(details); setError(""); }
      } catch (error) {
        if (cancelled || request !== generation.current) return;
        if (error instanceof ApiError && error.status === 401) router.replace("/login");
        else if (error instanceof ApiError && error.status === 404) { setSelected(null); setDetail(null); setNotice("This history entry was deleted."); }
        else setError(error instanceof Error ? error.message : "Unable to load history.");
      } finally { fetching = false; if (!cancelled) setLoading(false); }
    };
    void load();
    const timer = setInterval(() => { void load(); }, 5000);
    return () => { cancelled = true; controller.abort(); clearInterval(timer); };
  }, [page, entryPage, selected, revision, router]);
  async function remove() {
    if (!deleting || busy) return;
    setBusy(true); setError("");
    generation.current++;
    try {
      await apiFetch(deleting === "all" ? "automation/history" : `automation/history/${deleting.id}`, { method: "DELETE" });
      if (deleting === "all" || selected === deleting.id) { setSelected(null); setDetail(null); }
      setDeleting(null); setPage(1); setRevision(value => value + 1);
      setNotice("History permanently deleted from the database.");
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) router.replace("/login");
      else setError(error instanceof Error ? error.message : "Unable to delete history.");
    } finally { setBusy(false); }
  }
  function open(run: Run) { setSelected(run.id); setEntryPage(1); setDetail(null); setLoading(true); setError(""); }
  const badge = (state: string) => <span className={`history-badge history-${state}`}><span aria-hidden="true" />{labels[state] ?? state}</span>;
  const deleteButton = (run: Run) => <button className="delete-button" disabled={busy || running || run.state === "running"} aria-label={`Delete run from ${date(run.started_at)}`} onClick={() => { setError(""); setDeleting(run); }}><Icon name="trash" width="15" height="15" />Delete</button>;
  return <section className={`panel automation-history ${styles.root}`} aria-label="Automation history">
    <div className="section-heading"><div className="history-heading"><span className="history-heading-icon"><Icon name="calendar" width="22" height="22" /></span><div><p className="eyebrow">ACTIVITY LOG</p><h2>Automation history {data && <span className="history-count">{data.total}</span>}</h2><p>A complete record of your automation runs.</p></div></div><div className="history-actions"><button className="danger history-delete-all" disabled={busy || running || !data?.total} onClick={() => { setError(""); setDeleting("all"); }}><Icon name="trash" width="15" height="15" />Delete all</button><button className="icon-button" onClick={onClose} disabled={busy} aria-label="Close automation history"><Icon name="close" /></button></div></div>
    <div className="history-body">
      {running && <p className="field-hint">Stop automation before deleting history.</p>}
      {error && <div role="alert" className="alert error">{error}</div>}
      {notice && <p role="status" className="alert success">{notice}</p>}
      {selected ? <>
        <div className="history-detail-nav"><button className="secondary" disabled={busy} onClick={() => { setSelected(null); setDetail(null); setError(""); }}><Icon name="arrow" className="history-back" width="15" height="15" />All runs</button><span>RUN DETAILS</span></div>
        {detail && <><div className="history-run-summary"><div className="history-run-top"><div><div className="history-run-title">{badge(detail.run.state)}<span className="history-mode-label">{detail.run.mode === "period" ? "Scheduled run" : "Start now"}</span><span className="history-run-id">RUN #{detail.run.id.slice(0, 8).toUpperCase()}</span></div><h3>{day(detail.run.started_at)} <span>at {time(detail.run.started_at)}</span></h3><p>{detail.run.message}</p>{detail.run.scheduled_for && <p>Scheduled for {new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", dateStyle: "medium", timeStyle: "short" }).format(new Date(detail.run.scheduled_for))} (Asia/Dhaka)</p>}</div>{deleteButton(detail.run)}</div><dl className="history-metrics"><div><dt><Icon name="users" width="15" height="15" />Accounts processed</dt><dd>{detail.run.processed}<span> / {detail.run.total}</span></dd></div><div><dt><Icon name="calendar" width="15" height="15" />Finished at</dt><dd className="history-metric-time">{detail.run.finished_at ? time(detail.run.finished_at) : "In progress"}</dd></div><div><dt><Icon name="refresh" width="15" height="15" />Duration</dt><dd>{duration(detail.run)}</dd></div></dl></div>
          <div className="history-results-heading"><h3>Account results</h3><span>{detail.total} {detail.total === 1 ? "account" : "accounts"}</span></div>
          <div className="history-table-scroll"><table className="history-account-results"><thead><tr><th>SITE / ACCOUNT</th><th>RESULT</th><th>DETAILS</th><th>FINISHED AT</th></tr></thead><tbody>{detail.accounts.map(entry => <tr key={entry.id}><td data-label="Account"><div className="history-account"><span className="history-site-icon"><Icon name="globe" width="18" height="18" /></span><div><strong>{entry.site_name}</strong><small>{entry.username}</small></div></div></td><td data-label="Result">{badge(entry.state)}</td><td data-label="Details" className="history-message">{entry.message}</td><td data-label="Finished at" className="history-time"><strong>{time(entry.finished_at)}</strong><small>{day(entry.finished_at)}</small></td></tr>)}</tbody></table></div>
          {!detail.accounts.length && <p className="history-empty">No account results recorded for this run yet.</p>}
          <div className="history-pagination"><span>{detail.total} account results</span><button className="secondary" disabled={entryPage === 1 || busy} onClick={() => { setEntryPage(value => value - 1); setLoading(true); }}>Previous</button><span>Page {entryPage}</span><button className="secondary" disabled={entryPage * detail.pageSize >= detail.total || busy} onClick={() => { setEntryPage(value => value + 1); setLoading(true); }}>Next</button></div>
        </>}
      </> : data?.runs.length ? <>
        <div className="history-table-scroll"><table><thead><tr><th>RUN / STARTED</th><th>STATUS</th><th>ACCOUNTS</th><th>ACTIONS</th></tr></thead><tbody>{data.runs.map(run => <tr key={run.id}><td data-label="Run"><strong>{day(run.started_at)}</strong><small>{time(run.started_at)} <span className="history-run-id">#{run.id.slice(0, 8).toUpperCase()}</span></small></td><td data-label="Status">{badge(run.state)}</td><td data-label="Accounts"><span className="history-account-total">{run.processed}<span> / {run.total}</span></span></td><td data-label="Actions"><div className="history-actions"><button className="secondary" disabled={busy} onClick={() => open(run)}>View details<Icon name="chevron" width="13" height="13" /></button>{deleteButton(run)}</div></td></tr>)}</tbody></table></div>
        <div className="history-pagination"><span>{data.total} saved runs</span><button className="secondary" disabled={page === 1 || busy} onClick={() => { setPage(value => value - 1); setLoading(true); }}>Previous</button><span>Page {page}</span><button className="secondary" disabled={page * data.pageSize >= data.total || busy} onClick={() => { setPage(value => value + 1); setLoading(true); }}>Next</button></div>
      </> : !loading && <div className="empty-state"><Icon name="calendar" width="26" height="26" /><h3>No saved history</h3><p>Your next automation run will appear here.</p></div>}
      {loading && <p role="status" className="history-empty"><span className="spinner" /> Loading history...</p>}
    </div>
    {deleting && <Modal title={deleting === "all" ? "Delete all automation history?" : "Delete this automation run?"} busy={busy} onClose={() => setDeleting(null)}><p className="modal-description">{deleting === "all" ? "All your saved automation runs and their account results will be permanently deleted from the database." : "This run and all its account results will be permanently deleted from the database."} This cannot be undone.</p>{error && <p role="alert" className="alert error">{error}</p>}<div className="modal-actions"><button className="secondary" autoFocus disabled={busy} onClick={() => setDeleting(null)}>Cancel</button><button className="danger" disabled={busy || running} onClick={() => void remove()}>{busy ? "Deleting..." : deleting === "all" ? "Delete all" : "Delete run"}</button></div></Modal>}
  </section>;
}
