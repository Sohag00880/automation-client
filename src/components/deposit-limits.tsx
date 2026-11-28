"use client";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch, ApiError } from "@/lib/api";
import type { Site } from "@/types/site";
import { Icon } from "./icon";
import styles from "./deposit-limits.module.css";

type Selected = { id: string; name: string; url: string; account_count: number };
type Expired = { account_id: string; username: string; site_id: string; site_name: string; deposit_date: string; expires_at: string };
type Limits = { sites: Selected[]; expired: Expired[]; checked_at: string };
export function DepositLimits({ sites }: { sites: Site[] }) {
  const router = useRouter();
  const [data, setData] = useState<Limits | null>(null);
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const version = useRef(0);
  const fail = useCallback((e: unknown) => { if (e instanceof ApiError && e.status === 401) router.replace("/login"); else setError(e instanceof Error ? e.message : "Unable to load deposit limits"); }, [router]);
  const load = useCallback(async () => {
    const current = ++version.current;
    try { const result = await apiFetch<Limits>("deposit-limits"); if (version.current === current) { setData(result); setError(""); } }
    catch (e) { if (version.current === current) fail(e); }
  }, [fail]);
  const invalidate = useCallback(() => { version.current++; }, []);
  useEffect(() => {
    const initial = setTimeout(() => { void load(); }, 0);
    const interval = setInterval(() => { if (!document.hidden) void load(); }, 30000);
    const visible = () => { if (!document.hidden) void load(); };
    window.addEventListener("focus", visible); document.addEventListener("visibilitychange", visible);
    return () => { clearTimeout(initial); clearInterval(interval); invalidate(); window.removeEventListener("focus", visible); document.removeEventListener("visibilitychange", visible); };
  }, [load, invalidate]);
  async function update(siteId: string, method: "PUT" | "DELETE") {
    if (busy) return; setBusy(true); setError(""); invalidate();
    try { await apiFetch(`deposit-limits/${siteId}`, { method }); if (method === "PUT") setSelected(""); await load(); }
    catch (e) { fail(e); } finally { setBusy(false); }
  }
  function add(e: FormEvent) { e.preventDefault(); if (selected) void update(selected, "PUT"); }
  const available = sites.filter(site => !data?.sites.some(item => item.id === site.id));
  return <div className={styles.root}>
    <section className={`panel ${styles.configuration}`}><div className={styles.sectionHead}><div className={styles.heading}><span className={styles.symbol}><Icon name="globe" width="21" /></span><h2>Selected sites <span className={styles.count}>{data?.sites.length ?? 0}</span></h2></div><button className="icon-button" aria-label="Refresh deposit limits" disabled={busy} onClick={() => void load()}><Icon name="refresh" width="18" /></button></div>
      <form onSubmit={add} className={styles.form}><div className="field"><label htmlFor="limit-site">Site</label><select id="limit-site" value={selected} required disabled={busy || !data} onChange={e => setSelected(e.target.value)}><option value="">{available.length ? "Select site" : "No available sites"}</option>{available.map(site => <option key={site.id} value={site.id}>{site.name}</option>)}</select></div><button className="primary" disabled={busy || !selected || !data}><Icon name="plus" width="16" />Add site</button></form>
      {error && <div className={`alert error ${styles.error}`} role="alert">{error}</div>}
      {!data ? <p className={styles.empty} role="status">Loading…</p> : <div className={styles.chips}>{data.sites.map(site => <div className={styles.chip} key={site.id}><span className={styles.siteIcon}><Icon name="globe" width="17" /></span><div><strong>{site.name}</strong><span>{site.account_count} {site.account_count === 1 ? "account" : "accounts"}</span></div><button className="icon-button" disabled={busy} aria-label={`Remove ${site.name} from deposit limits`} onClick={() => void update(site.id, "DELETE")}><Icon name="close" width="16" /></button></div>)}{!data.sites.length && <p className={styles.empty}>No sites selected</p>}</div>}
    </section>
    <section className={`panel ${styles.results}`}><div className={styles.sectionHead}><div className={styles.heading}><span className={`${styles.symbol} ${styles.redSymbol}`}><Icon name="alert" width="21" /></span><h2>Expired limits <span className={`${styles.count} ${data?.expired.length ? styles.redCount : ""}`}>{data?.expired.length ?? 0}</span></h2></div></div>
      {data && (data.expired.length ? <div className={styles.scroll}><table><thead><tr><th>Site / Account</th><th>Last deposit</th><th>Expired at</th><th>Status</th><th /></tr></thead><tbody>{data.expired.map(account => <tr key={account.account_id}><td><strong>{account.username}</strong><span className={styles.siteName}>{account.site_name}</span></td><td>{new Date(`${account.deposit_date}T12:00:00Z`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Dhaka" })}</td><td>{new Date(account.expires_at).toLocaleString("en-GB", { timeZone: "Asia/Dhaka", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}</td><td><span className={styles.expired}><span />Limit expired</span></td><td><Link className="secondary" href={`/dashboard/accounts/${account.account_id}/finance`}>Accounting<Icon name="arrow" width="15" /></Link></td></tr>)}</tbody></table></div> : <div className={styles.clear}><span><Icon name="check" width="24" /></span><h3>No expired limits</h3></div>)}
    </section>
  </div>;
}
