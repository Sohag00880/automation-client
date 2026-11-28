"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch, ApiError } from "@/lib/api";
import type { Site } from "@/types/site";
import type { SiteAccount } from "@/types/site-account";
import { Icon } from "./icon";
import { Modal } from "./modal";

export function SiteAccounts({ site, onChanged, onClose }: { site: Site; onChanged: () => Promise<void>; onClose: () => void }) {
  const router = useRouter();
  const [accounts, setAccounts] = useState<SiteAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState<SiteAccount | null>(null);
  const [removing, setRemoving] = useState<SiteAccount | null>(null);
  const fail = useCallback((error: unknown) => { if (error instanceof ApiError && error.status === 401) router.replace("/login"); else setError(error instanceof Error ? error.message : "Unable to load accounts"); }, [router]);
  const load = useCallback(() => apiFetch<{ accounts: SiteAccount[] }>(`sites/${site.id}/accounts`).then(data => { setAccounts(data.accounts); setLoading(false); }).catch(error => { setLoading(false); fail(error); }), [site.id, fail]);
  useEffect(() => { void load(); const timer = setInterval(() => { void load(); }, 15000); return () => clearInterval(timer); }, [load]);
  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget; const data = new FormData(form);
    setBusy(true); setError(""); setNotice("");
    try { await apiFetch(`sites/${site.id}/accounts`, { method: "POST", body: JSON.stringify({ username: data.get("username"), password: data.get("password") }) }); form.reset(); setNotice("Account added. Open its browser and sign in once as this username."); await load(); await onChanged(); }
    catch (error) { fail(error); } finally { setBusy(false); }
  }
  async function edit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!editing) return;
    const data = new FormData(event.currentTarget);
    setBusy(true); setError(""); setNotice("");
    try {
      await apiFetch(`site-accounts/${editing.id}`, { method: "PATCH", body: JSON.stringify({ username: data.get("username"), password: data.get("password") }) });
      setEditing(null); setNotice("Account sign-in details updated."); await load(); await onChanged();
    } catch (error) { fail(error); } finally { setBusy(false); }
  }
  async function remove() {
    if (!removing) return; setBusy(true); setError("");
    try { await apiFetch(`site-accounts/${removing.id}`, { method: "DELETE" }); setRemoving(null); setNotice("Account and its saved session deleted."); await load(); await onChanged(); }
    catch (error) { fail(error); } finally { setBusy(false); }
  }
  const errorAlert = error && <div className="alert error" role="alert"><Icon name="alert" /><span>{error}</span></div>;
  return <section className="site-accounts-panel" aria-label={`Accounts for ${site.name}`}>
    <div className="section-heading"><div><p className="eyebrow">SITE ACCOUNTS</p><h2 className="break-anywhere">{site.name}</h2></div><button className="icon-button" onClick={onClose} aria-label="Close site accounts"><Icon name="close" /></button></div>
    <div className="site-accounts-body"><form className="add-site-account-form" onSubmit={add}><div className="field"><label htmlFor="site-account-username">Username on this website</label><input id="site-account-username" name="username" required maxLength={160} placeholder="e.g. alex@example.com" autoComplete="off" disabled={busy} /></div><div className="field"><label htmlFor="site-account-password">Password on this website</label><input id="site-account-password" name="password" type="password" maxLength={1024} placeholder="Save a password (optional)" autoComplete="new-password" disabled={busy} /></div><button className="primary" disabled={busy}>{busy ? "Please wait..." : <><Icon name="plus" width="16" height="16" />Add account</>}</button></form>
    {!removing && !editing && errorAlert}{notice && <p className="alert success" role="status">{notice}</p>}
    {loading ? <p className="account-loading" role="status">Loading accounts...</p> : accounts.length ? <div className="site-account-table-scroll"><table className="site-account-table"><thead><tr><th>USERNAME</th><th>PASSWORD</th><th>SAVED SESSION</th><th>LAST OPENED</th><th>ACTIONS</th></tr></thead><tbody>{accounts.map(account => <tr key={account.id}><td><strong className="break-anywhere">{account.username}</strong>{account.login_required && <span className="unsaved-session-label" role="status">Login required</span>}{account.is_open && <span className="browser-running"><span className="status-dot" />Browser running</span>}</td><td><span className={account.has_password ? "saved-session-label" : "unsaved-session-label"}>{account.has_password ? <><Icon name="lock" width="13" height="13" />Saved</> : "Not saved"}</span></td><td><span className={account.last_saved_at ? "saved-session-label" : "unsaved-session-label"}>{account.last_saved_at ? <><Icon name="shield" width="13" height="13" />Saved {new Date(account.last_saved_at).toLocaleString()}</> : "Not saved yet"}</span></td><td>{account.last_opened_at ? new Date(account.last_opened_at).toLocaleString() : "Never opened"}</td><td><div className="site-table-actions"><Link className="secondary" href={`/dashboard/accounts/${account.id}/finance`}><Icon name="calendar" width="15" height="15" />Accounting</Link><button className="primary account-open-button" onClick={() => router.push(`/dashboard/browser/${account.id}${!account.last_saved_at ? "?mode=login" : ""}`)} disabled={busy}><Icon name="external" width="15" height="15" />{account.last_saved_at ? "Open site" : "Open / Login"}</button>{account.login_required && account.last_saved_at && <button className="danger" disabled={busy} onClick={() => router.push(`/dashboard/browser/${account.id}?mode=login`)}>Login</button>}<button className="secondary" disabled={busy} aria-label={`Edit account ${account.username}`} onClick={() => { setError(""); setNotice(""); setEditing(account); }}><Icon name="edit" width="15" height="15" />Edit</button><button className="delete-button" disabled={busy} aria-label={`Remove account ${account.username}`} onClick={() => { setError(""); setRemoving(account); }}><Icon name="trash" width="16" height="16" /></button></div></td></tr>)}</tbody></table></div> : <div className="empty-state"><Icon name="users" width="27" height="27" /><h3>No accounts yet</h3><p>Add a username above, then sign in using its dedicated browser.</p></div>}
    </div>
    {editing && <Modal title="Edit site account" busy={busy} onClose={() => { setEditing(null); setError(""); }}><p className="modal-description">Update the username or saved password used for manual website sign-in.</p><form className="modal-form" onSubmit={edit}><div className="field"><label htmlFor="edit-site-account-username">Username</label><input id="edit-site-account-username" name="username" defaultValue={editing.username} required maxLength={160} autoComplete="off" disabled={busy} /></div><div className="field"><label htmlFor="edit-site-account-password">New password</label><input id="edit-site-account-password" name="password" type="password" maxLength={1024} placeholder={editing.has_password ? "Leave blank to keep the saved password" : "Enter a password to save"} autoComplete="new-password" disabled={busy} /><span className="field-hint">Leave blank to keep the current password. Saved sign-in details appear above the browser viewer.</span></div>{errorAlert}<div className="modal-actions"><button className="secondary" type="button" disabled={busy} onClick={() => { setEditing(null); setError(""); }}>Cancel</button><button className="primary" disabled={busy}>{busy ? "Saving..." : "Save changes"}</button></div></form></Modal>}
    {removing && <Modal title="Remove site account?" busy={busy} onClose={() => { setRemoving(null); setError(""); }}><p className="modal-description">Removing <strong className="break-anywhere">{removing.username}</strong> also deletes its saved browser session and closes its browser.</p>{errorAlert}<div className="modal-actions"><button className="secondary" disabled={busy} onClick={() => setRemoving(null)}>Keep account</button><button className="danger" disabled={busy} onClick={remove}>Remove account</button></div></Modal>}
  </section>;
}
