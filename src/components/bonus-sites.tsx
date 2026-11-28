"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch, ApiError } from "@/lib/api";
import type { Site } from "@/types/site";
import type { SiteAccount } from "@/types/site-account";
import { Icon } from "./icon";
import styles from "./bonus-sites.module.css";

function SiteInformation({ site }: { site: Site }) {
  const router = useRouter();
  const [accounts, setAccounts] = useState<SiteAccount[] | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [savedText, setSavedText] = useState(site.game_text ?? "");
  const [draft, setDraft] = useState(site.game_text ?? "");
  const [editing, setEditing] = useState(!site.game_text);
  const [savingText, setSavingText] = useState(false);
  const [running, setRunning] = useState(false);
  const [textError, setTextError] = useState("");
  const [notice, setNotice] = useState("");
  const [results, setResults] = useState<{ account: string; success: boolean; message: string }[]>([]);
  async function saveText(text: string) {
    setSavingText(true); setTextError(""); setNotice("");
    try {
      const result = await apiFetch<{ text: string }>(`sites/${site.id}/game-text`, { method: "PUT", body: JSON.stringify({ text }) });
      setSavedText(result.text); setDraft(result.text); setEditing(!result.text);
      setNotice(result.text ? "Text saved." : "Text deleted.");
    } catch (e) { setTextError(e instanceof Error ? e.message : "Could not save text"); }
    finally { setSavingText(false); }
  }
  async function copyText() {
    setTextError(""); setNotice("");
    try { await navigator.clipboard.writeText(savedText); setNotice("Text copied."); }
    catch { setTextError("Could not copy text. Check browser clipboard access."); }
  }
  async function deleteHistory() {
    setTextError("");
    try {
      await apiFetch(`sites/${site.id}/game-history`, { method: "DELETE" });
      setResults([]); setNotice("");
    } catch (e) { setTextError(e instanceof Error ? e.message : "Could not delete history"); }
  }
  async function startAutomation() {
    setRunning(true); setResults([]); setTextError(""); setNotice("Automation is running for this site's accounts...");
    try {
      await apiFetch(`sites/${site.id}/game-start`, { method: "POST" });
    } catch (e) { setTextError(e instanceof Error ? e.message : "Could not start automation"); setNotice(""); setRunning(false); }
  }
  useEffect(() => {
    let cancelled = false;
    let polling = false;
    async function poll() {
      if (polling) return;
      polling = true;
      try {
        const status = await apiFetch<{ running: boolean; message: string; results: { account: string; success: boolean; message: string }[] }>(`sites/${site.id}/game-status`);
        if (cancelled) return;
        setRunning(status.running);
        setResults(status.results);
        setNotice(status.message === "Ready" ? "" : status.message);
      } catch (e) { if (!cancelled) setTextError(e instanceof Error ? e.message : "Could not read automation status"); }
      finally { polling = false; }
    }
    void poll();
    const timer = setInterval(() => { void poll(); }, 1000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [site.id]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const result = await apiFetch<{ accounts: SiteAccount[] }>(`sites/${site.id}/accounts`);
        if (!cancelled) { setAccounts(result.accounts); setError(""); }
      } catch (e) {
        if (cancelled) return;
        if (e instanceof ApiError && e.status === 401) router.replace("/login");
        else setError(e instanceof Error ? e.message : "Unable to load accounts");
      }
    }
    void load();
    const timer = setInterval(() => { if (!document.hidden) void load(); }, 30000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [site.id, retry, router]);
  return <section className={`panel ${styles.card}`} aria-label={site.name}>
    <header className={styles.header}><span className={styles.symbol}><Icon name="globe" width="22" /></span><div className={styles.title}><h2>{site.name}</h2><a href={site.url} target="_blank" rel="noopener noreferrer">{site.url}<Icon name="external" width="13" /></a></div><span className={styles.count}><Icon name="users" width="15" />{accounts?.length ?? site.account_count ?? "—"}</span></header>
    <div className={styles.automation}>
      <div className={styles.automationHeader}><strong>Automation text</strong><button className="primary" disabled={running || savingText || !savedText.trim() || !accounts?.length || editing} onClick={() => { void startAutomation(); }}>{running ? "Running..." : "Start automation"}</button></div>
      {editing ? <div className={styles.editor}><label htmlFor={`game-text-${site.id}`}>Text to copy and paste during automation</label><textarea id={`game-text-${site.id}`} value={draft} maxLength={10000} rows={3} disabled={savingText || running} onChange={event => setDraft(event.target.value)} /><div className={styles.actions}><button className="primary" disabled={savingText || running || !draft.trim()} onClick={() => { void saveText(draft); }}>{savingText ? "Saving..." : "Save text"}</button>{savedText && <button className="secondary" disabled={savingText} onClick={() => { setDraft(savedText); setEditing(false); }}>Cancel</button>}</div></div> : <div className={styles.savedText}><pre>{savedText}</pre><div className={styles.actions}><button className="secondary" aria-label={`Copy automation text for ${site.name}`} title="Copy text" onClick={() => { void copyText(); }}><Icon name="copy" width="16" /></button><button className="secondary" disabled={running || savingText} onClick={() => { setDraft(savedText); setEditing(true); }}><Icon name="edit" width="16" />Edit</button><button className="danger" disabled={running || savingText} onClick={() => { void saveText(""); }}><Icon name="trash" width="16" />Delete</button></div></div>}
      {notice && <p role="status">{notice}</p>}{textError && <p className={styles.required} role="alert">{textError}</p>}
      {results.length > 0 && <button className="danger" disabled={running} onClick={() => { void deleteHistory(); }}><Icon name="trash" width="16" />Delete site history</button>}
      {results.length > 0 && <ul className={styles.results}>{results.map((result, index) => <li key={index}><strong>{result.account}</strong>: {result.success ? "Completed - session saved and browser closed" : result.message}</li>)}</ul>}
    </div>
    {error ? <div className={styles.error} role="alert"><span>{error}</span><button className="secondary" onClick={() => setRetry(value => value + 1)}>Retry</button></div> : !accounts ? <p className={styles.empty} role="status">Loading accounts…</p> : accounts.length ? <div className={styles.scroll}><table><thead><tr><th>Account</th><th>Password</th><th>Login status</th><th>Browser</th></tr></thead><tbody>{accounts.map(account => <tr key={account.id}><td><div className={styles.person}><span className={styles.avatar}><Icon name="user" width="17" /></span><strong>{account.username}</strong></div></td><td><span className={styles.password}><Icon name="lock" width="14" />{account.has_password ? "••••••••" : "Not saved"}</span></td><td>{account.login_required ? <span className={styles.required}>Login required</span> : <span className={styles.neutral}>{account.last_saved_at ? "Session saved" : "Not checked"}</span>}</td><td><div className={styles.actions}><Link className="secondary" href={`/dashboard/game-play/${account.id}`}><Icon name="external" width="15" />Open site</Link>{(account.login_required || !account.last_saved_at) && <Link className={`danger ${styles.login}`} href={`/dashboard/browser/${account.id}?mode=login`}>Login</Link>}</div></td></tr>)}</tbody></table></div> : <p className={styles.empty}>No accounts</p>}
  </section>;
}

export function BonusSites({ sites }: { sites: Site[] }) {
  const [deleting, setDeleting] = useState(false);
  const [historyError, setHistoryError] = useState("");
  async function deleteAllHistory() {
    setDeleting(true); setHistoryError("");
    try { await apiFetch("sites/game-history", { method: "DELETE" }); }
    catch (e) { setHistoryError(e instanceof Error ? e.message : "Could not delete history"); }
    finally { setDeleting(false); }
  }
  return <div className={styles.root}>
    {sites.length > 0 && <div className={styles.actions}><button className="danger" disabled={deleting} onClick={() => { void deleteAllHistory(); }}><Icon name="trash" width="16" />{deleting ? "Deleting..." : "Delete all automation history"}</button></div>}
    {historyError && <p role="alert" className={styles.error}>{historyError}</p>}
    {sites.length ? sites.map(site => <SiteInformation key={site.id} site={site} />) : <section className="panel"><div className={styles.empty}><Icon name="globe" width="26" /><h2>No sites</h2></div></section>}
  </div>;
}
