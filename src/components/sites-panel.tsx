"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, ApiError } from "@/lib/api";
import type { Site } from "@/types/site";
import { Icon } from "./icon";
import { Modal } from "./modal";
import { SitesTable } from "./sites-table";
import { SiteAccounts } from "./site-accounts";

export function SitesPanel({ sites, onRefresh }: { sites: Site[]; onRefresh: () => Promise<void> }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Site | null>(null);
  const [deleting, setDeleting] = useState<Site | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [accountSite, setAccountSite] = useState<Site | null>(null);
  const filtered = sites.filter(site => `${site.name} ${site.url}`.toLowerCase().includes(search.trim().toLowerCase()));

  function openForm(site: Site | null = null) { setEditing(site); setError(""); setNotice(""); setFormOpen(true); }
  function handleError(error: unknown) {
    if (error instanceof ApiError && error.status === 401) { router.replace("/login"); return; }
    setError(error instanceof Error ? error.message : "Unable to save your changes. Please try again.");
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setPending(true); setError(""); setNotice("");
    try {
      await apiFetch(editing ? `sites/${editing.id}` : "sites", { method: editing ? "PATCH" : "POST", body: JSON.stringify({ name: data.get("name"), url: data.get("url"), periodHours: data.get("periodHours") ? Number(data.get("periodHours")) : null }) });
      setFormOpen(false); setNotice(editing ? "Site updated." : "Site added.");
      await onRefresh();
    } catch (error) { handleError(error); }
    finally { setPending(false); }
  }
  async function remove() {
    if (!deleting) return;
    setPending(true); setError(""); setNotice("");
    try {
      await apiFetch(`sites/${deleting.id}`, { method: "DELETE" });
      if (accountSite?.id === deleting.id) setAccountSite(null);
      setDeleting(null); setNotice("Site permanently deleted."); await onRefresh();
    } catch (error) { handleError(error); }
    finally { setPending(false); }
  }
  const errorAlert = error && <div role="alert" className="alert error"><Icon name="alert" /><span>{error}</span></div>;

  return <section className="panel sites-panel" aria-label="Your sites">
    <div className="section-heading"><div><h2>Your sites <span className="count-pill">{sites.length}</span></h2></div><button className="primary" onClick={() => openForm()} disabled={pending}><Icon name="plus" width="17" height="17" />Add site</button></div>
    <div className="table-toolbar"><label className="search-field"><Icon name="search" width="18" height="18" /><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search name or URL..." aria-label="Search sites by name or URL" /></label><button className="icon-button refresh-button" aria-label="Refresh sites" disabled={pending} onClick={async () => { setPending(true); try { await onRefresh(); } finally { setPending(false); } }}><Icon name="refresh" width="18" height="18" /></button></div>
    {!formOpen && !deleting && errorAlert}
    {notice && <div role="status" className="alert success site-notice"><Icon name="check" /><span>{notice}</span><button className="icon-button" aria-label="Dismiss site notification" onClick={() => setNotice("")}><Icon name="close" width="16" height="16" /></button></div>}
    {filtered.length ? <SitesTable sites={filtered} pending={pending} selectedId={accountSite?.id} onAccounts={site => setAccountSite(accountSite?.id === site.id ? null : site)} onEdit={openForm} onDelete={site => { setError(""); setNotice(""); setDeleting(site); }} /> : <div className="empty-state"><span className="empty-icon"><Icon name={search ? "search" : "globe"} width="27" height="27" /></span><h3>{search ? "No matching sites" : "Your next workflow starts with a site."}</h3><p>{search ? "Try another name or URL, or clear your search." : "Add your first website to keep it ready in your workspace."}</p><button className={search ? "secondary" : "primary"} onClick={search ? () => setSearch("") : () => openForm()} disabled={pending}>{search ? "Clear search" : <><Icon name="plus" width="17" height="17" />Add your first site</>}</button></div>}
    {accountSite && <SiteAccounts key={accountSite.id} site={sites.find(site => site.id === accountSite.id) ?? accountSite} onChanged={onRefresh} onClose={() => setAccountSite(null)} />}
    {formOpen && <Modal title={editing ? "Edit site" : "Add a site"} onClose={() => { setFormOpen(false); setError(""); }} busy={pending}><form className="modal-form site-form" onSubmit={save} aria-busy={pending}><div className="field"><label htmlFor="site-name">Site name</label><input id="site-name" name="name" placeholder="e.g. My store" defaultValue={editing?.name ?? ""} required maxLength={100} disabled={pending} /></div><div className="field"><label htmlFor="site-url">Website URL</label><input id="site-url" name="url" type="url" pattern="https?://.+" placeholder="https://example.com" defaultValue={editing?.url ?? ""} required maxLength={2048} autoCapitalize="none" autoCorrect="off" spellCheck={false} disabled={pending} /></div><div className="field"><label htmlFor="site-period">Automation period</label><select id="site-period" name="periodHours" defaultValue={editing?.period_hours ?? ""} disabled={pending}><option value="">Not scheduled</option><option value="1">Every 1 hour - 24 times a day</option><option value="2">Every 2 hours - 12 times a day</option></select></div>{errorAlert}<div className="modal-actions"><button className="secondary" type="button" onClick={() => { setFormOpen(false); setError(""); }} disabled={pending}>Cancel</button><button className="primary" disabled={pending}>{pending ? <><span className="spinner" />Saving...</> : editing ? "Save changes" : "Add site"}</button></div></form></Modal>}
    {deleting && <Modal title="Delete this site?" onClose={() => { setDeleting(null); setError(""); }} busy={pending}><div className="delete-warning-icon"><Icon name="trash" width="25" height="25" /></div><p className="modal-description"><strong className="break-anywhere">{deleting.name}</strong> will be permanently removed from your workspace. This cannot be undone.</p>{errorAlert}<div className="modal-actions"><button autoFocus className="secondary" disabled={pending} onClick={() => { setDeleting(null); setError(""); }}>Keep site</button><button className="danger" disabled={pending} onClick={remove}>{pending ? <><span className="spinner" />Deleting...</> : "Delete site"}</button></div></Modal>}
  </section>;
}
