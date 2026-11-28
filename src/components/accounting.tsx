"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch, ApiError } from "@/lib/api";
import { Icon } from "./icon";
import { ThemeToggle } from "./theme-toggle";
import { Modal } from "./modal";
import styles from "./accounting.module.css";

type Totals = { deposit: string; withdrawal: string; income: string };
type Entry = { id: string; account_id: string; username: string; kind: "deposit" | "withdrawal"; amount: string; entry_date: string; note: string };
type Data = { target: { id: string; name: string; site_id: string; site_name: string }; totals: Totals; accounts: (Totals & { id: string; username: string })[]; entries: Entry[]; count: number };
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const money = (value: string) => new Intl.NumberFormat("en-BD", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value));
export function Accounting({ scope, id, initialMonth }: { scope: "accounts" | "sites"; id: string; initialMonth?: string }) {
  const router = useRouter();
  const [month, setMonth] = useState(() => initialMonth && /^20\d{2}-(0[1-9]|1[0-2])$/.test(initialMonth) ? initialMonth : today().slice(0, 7));
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [editor, setEditor] = useState<Entry | "deposit" | "withdrawal" | null>(null);
  const [removing, setRemoving] = useState<Entry | "all" | null>(null);
  const version = useRef(0);
  const endpoint = `finance/${scope}/${id}`;
  const fail = useCallback((e: unknown) => { if (e instanceof ApiError && e.status === 401) router.replace("/login"); else setError(e instanceof Error ? e.message : "Unable to load accounting"); }, [router]);
  const load = useCallback(async () => {
    const current = ++version.current;
    try { const next = await apiFetch<Data>(`${endpoint}?month=${month}&page=${page}`); if (version.current === current) { setData(next); setError(""); } }
    catch (e) { if (version.current === current) fail(e); }
  }, [endpoint, month, page, fail]);
  const invalidate = useCallback(() => { version.current++; }, []);
  useEffect(() => { const timer = setTimeout(() => { void load(); }, 0); return () => { clearTimeout(timer); invalidate(); }; }, [load, invalidate]);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = new FormData(event.currentTarget); const entry = typeof editor === "object" ? editor : null;
    setBusy(true); setError("");
    try { await apiFetch(`finance/accounts/${id}/entries${entry ? `/${entry.id}` : ""}`, { method: entry ? "PATCH" : "POST", body: JSON.stringify(Object.fromEntries(form)) }); setEditor(null); await load(); }
    catch (e) { fail(e); } finally { setBusy(false); }
  }
  async function remove() {
    if (!removing) return; setBusy(true); setError("");
    try { await apiFetch(removing === "all" ? `${endpoint}?month=${month}` : `finance/accounts/${removing.account_id}/entries/${removing.id}`, { method: "DELETE" }); setRemoving(null); if (page !== 1) setPage(1); else await load(); }
    catch (e) { fail(e); } finally { setBusy(false); }
  }
  const existing = typeof editor === "object" ? editor : null;
  const titleMonth = new Date(`${month}-01T12:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  return <main className={styles.root}><div className={styles.wrap}>
    <header className={styles.top}><Link href="/dashboard" className={styles.back}><Icon name="arrow" width="17" />Dashboard</Link><ThemeToggle /></header>
    <div className={styles.heading}><div><span className={styles.eyebrow}>{scope === "sites" ? "SITE OVERVIEW" : data?.target.site_name || "ACCOUNT"}</span><h1>{data?.target.name || "Accounting"}</h1><span className={styles.muted}>Monthly accounting · BDT</span></div><div className={styles.month}><label htmlFor="ledger-month">Month</label><input id="ledger-month" type="month" min="2000-01" max="2099-12" value={month} disabled={busy || !!editor || !!removing} onChange={e => { if (/^20\d{2}-(0[1-9]|1[0-2])$/.test(e.target.value)) { setMonth(e.target.value); setPage(1); setData(null); } }} /></div></div>
    {scope === "accounts" && data && <Link className={styles.siteLink} href={`/dashboard/sites/${data.target.site_id}/finance`}>Site monthly summary <Icon name="arrow" width="15" /></Link>}
    {error && <p className={styles.error} role="alert">{error}</p>}
    {!data ? <div className={styles.empty} role="status">{error ? <button onClick={() => void load()}>Try again</button> : "Loading accounting…"}</div> : <>
      <section className={styles.stats} aria-label="Monthly totals">{([ ["Total deposit", data.totals.deposit, "deposit"], ["Total withdrawal", data.totals.withdrawal, "withdrawal"], ["Net income", data.totals.income, Number(data.totals.income) < 0 ? "loss" : "income"] ]).map(([label, value, type]) => <article key={label} className={`${styles.stat} ${styles[type]}`}><span>{label}</span><strong>৳ {money(value)}</strong><small>{titleMonth}</small></article>)}</section>
      {scope === "sites" && <section className={styles.panel}><div className={styles.panelHead}><h2>Accounts</h2><span className={styles.count}>{data.accounts.length}</span></div><div className={styles.scroll}><table><thead><tr><th>Account</th><th>Deposit</th><th>Withdrawal</th><th>Net income</th><th /></tr></thead><tbody>{data.accounts.map(account => <tr key={account.id}><td><strong>{account.username}</strong></td><td>৳ {money(account.deposit)}</td><td>৳ {money(account.withdrawal)}</td><td className={Number(account.income) < 0 ? styles.negative : styles.positive}>৳ {money(account.income)}</td><td><Link className={styles.siteLink} href={`/dashboard/accounts/${account.id}/finance?month=${month}`}>View <Icon name="arrow" width="14" /></Link></td></tr>)}</tbody></table>{!data.accounts.length && <div className={styles.empty}>No accounts</div>}</div></section>}
      <section className={styles.panel}><div className={styles.panelHead}><div><h2>Transactions <span className={styles.count}>{data.count}</span></h2><span className={styles.muted}>{titleMonth}</span></div><div className={styles.actions}>{scope === "accounts" && <><button className={styles.secondary} disabled={busy} onClick={() => { setError(""); setEditor("deposit"); }}><Icon name="plus" width="15" />Deposit</button><button className={styles.primary} disabled={busy} onClick={() => { setError(""); setEditor("withdrawal"); }}><Icon name="plus" width="15" />Withdrawal</button></>}<button className={styles.delete} disabled={busy || !data.count} onClick={() => { setError(""); setRemoving("all"); }}><Icon name="trash" width="15" />Delete all history</button></div></div>
      <div className={styles.scroll}><table><thead><tr><th>Date</th>{scope === "sites" && <th>Account</th>}<th>Type</th><th>Amount</th><th>Note</th><th>Actions</th></tr></thead><tbody>{data.entries.map(entry => <tr key={entry.id}><td className={styles.date}>{entry.entry_date}</td>{scope === "sites" && <td>{entry.username}</td>}<td><span className={`${styles.badge} ${entry.kind === "deposit" ? styles.depositBadge : styles.withdrawBadge}`}>{entry.kind === "deposit" ? "Deposit" : "Withdrawal"}</span></td><td><strong>৳ {money(entry.amount)}</strong></td><td className={styles.note}>{entry.note || "—"}</td><td><div className={styles.actions}>{scope === "accounts" && <button className={styles.iconButton} aria-label={`Edit ${entry.kind} on ${entry.entry_date}`} onClick={() => { setError(""); setEditor(entry); }}><Icon name="edit" width="17" /></button>}<button className={`${styles.iconButton} ${styles.delete}`} aria-label={`Delete ${entry.kind} on ${entry.entry_date}`} onClick={() => { setError(""); setRemoving(entry); }}><Icon name="trash" width="17" /></button></div></td></tr>)}</tbody></table>{!data.count && <div className={styles.empty}><Icon name="calendar" width="30" /><h3>No transactions</h3><span>{titleMonth}</span></div>}</div>
      {data.count > 50 && <footer className={styles.pagination}><span>{data.count} transactions</span><div className={styles.actions}><button disabled={page === 1 || busy} onClick={() => setPage(page - 1)}>Previous</button><span>{page} / {Math.ceil(data.count / 50)}</span><button disabled={page * 50 >= data.count || busy} onClick={() => setPage(page + 1)}>Next</button></div></footer>}</section>
    </>}
    {editor && <Modal title={existing ? "Edit transaction" : `Add ${editor}`} busy={busy} onClose={() => { setEditor(null); setError(""); }}><form className={styles.form} onSubmit={save}><label>Type<select name="kind" defaultValue={existing?.kind || String(editor)} disabled={busy}><option value="deposit">Deposit</option><option value="withdrawal">Withdrawal</option></select></label><label>Amount (BDT)<input name="amount" type="number" step="0.01" min="0.01" max="999999999999.99" defaultValue={existing?.amount} required disabled={busy} autoFocus /></label><label>Date<input name="entry_date" type="date" required min={`${month}-01`} max={new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).toISOString().slice(0, 10)} defaultValue={existing?.entry_date || (today().startsWith(month) ? today() : `${month}-01`)} disabled={busy} /></label><label>Note<textarea name="note" maxLength={500} defaultValue={existing?.note} disabled={busy} rows={3} /></label>{error && <p className={styles.error} role="alert">{error}</p>}<div className={styles.formActions}><button type="button" disabled={busy} onClick={() => setEditor(null)}>Cancel</button><button className={styles.primary} disabled={busy}>{busy ? "Saving…" : "Save transaction"}</button></div></form></Modal>}
    {removing && <Modal title={removing === "all" ? "Delete monthly history?" : "Delete transaction?"} busy={busy} onClose={() => { setRemoving(null); setError(""); }}><div className={styles.form}><p>{removing === "all" ? `${data?.target.name} · ${titleMonth}. All ${scope === "sites" ? "account " : ""}deposits and withdrawals for this month will be permanently deleted.` : `৳ ${money(removing.amount)} · ${removing.entry_date}. This transaction will be permanently deleted.`}</p>{error && <p className={styles.error} role="alert">{error}</p>}<div className={styles.formActions}><button disabled={busy} onClick={() => setRemoving(null)}>Cancel</button><button className={styles.danger} disabled={busy} onClick={() => void remove()}>{busy ? "Deleting…" : "Delete permanently"}</button></div></div></Modal>}
  </div></main>;
}
