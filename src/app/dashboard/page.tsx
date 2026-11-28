"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { apiFetch, ApiError } from "@/lib/api";
import type { Account } from "@/types/auth";
import { Icon } from "@/components/icon";
import { PasswordField } from "@/components/password-field";
import { Modal } from "@/components/modal";
import { BonusSites } from "@/components/bonus-sites";
import { DepositLimits } from "@/components/deposit-limits";
import { AutomationPanel } from "@/components/automation-panel";
import { ThemeToggle } from "@/components/theme-toggle";
import "./appearance.css";
import { SitesPanel } from "@/components/sites-panel";
import type { Site } from "@/types/site";

type View = "overview" | "admins" | "sites" | "automation" | "deposit-limits" | "bonus" | "security";
const dateLabel = (value: string) => new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

async function loadDashboard() {
  const { user } = await apiFetch<{ user: Account }>("auth/me");
  const admins = user.role === "superadmin" ? (await apiFetch<{ admins: Account[] }>("admins")).admins : [];
  const sites = user.role === "admin" ? (await apiFetch<{ sites: Site[] }>("sites")).sites : [];
  return { user, admins, sites };
}

export default function DashboardPage() {
  const router = useRouter();
  const [account, setAccount] = useState<Account | null>(null);
  const [admins, setAdmins] = useState<Account[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [view, setView] = useState<View>("overview");
  const [menuOpen, setMenuOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Account | null>(null);

  const handleError = useCallback((error: unknown) => {
    if (error instanceof ApiError && error.status === 401) { router.replace("/login"); return; }
    setError(error instanceof Error ? error.message : "Something went wrong. Please try again.");
  }, [router]);
  const applyDashboard = useCallback(({ user, admins, sites }: Awaited<ReturnType<typeof loadDashboard>>) => { setAccount(user); setAdmins(admins); setSites(sites); }, []);
  const refresh = useCallback(() => loadDashboard().then(applyDashboard).catch(handleError), [applyDashboard, handleError]);

  useEffect(() => {
    void loadDashboard().then(applyDashboard).catch(handleError);
    const timer = setInterval(() => { void refresh(); }, 30000);
    return () => clearInterval(timer);
  }, [refresh, applyDashboard, handleError]);

  function navigate(next: View) { setView(next); setMenuOpen(false); setError(""); setNotice(""); }
  function openCreate() { setError(""); setNotice(""); setCreating(true); }

  async function createAdmin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy("create"); setError(""); setNotice("");
    try {
      await apiFetch("admins", { method: "POST", body: JSON.stringify({ username: data.get("username"), password: data.get("password") }) });
      form.reset(); setCreating(false);
      setNotice("Admin created. You can now share their username and initial password.");
      await refresh();
    } catch (error) { handleError(error); }
    finally { setBusy(null); }
  }

  async function changeUsername(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy("username"); setError(""); setNotice("");
    try {
      const result = await apiFetch<{ user: Account; message: string }>("auth/change-username", {
        method: "POST", body: JSON.stringify({ username: data.get("username") }),
      });
      setAccount(result.user);
      setNotice(result.message);
    } catch (error) { handleError(error); }
    finally { setBusy(null); }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setError(""); setNotice("");
    if (data.get("newPassword") !== data.get("confirmPassword")) { setError("New passwords do not match"); return; }
    setBusy("password");
    try {
      await apiFetch("auth/change-password", { method: "POST", body: JSON.stringify({ currentPassword: data.get("currentPassword"), newPassword: data.get("newPassword") }) });
      form.reset(); setNotice("Password updated. Your other sessions have been signed out.");
    } catch (error) { handleError(error); }
    finally { setBusy(null); }
  }

  async function deleteAdmin() {
    if (!deleting) return;
    setBusy("delete"); setError(""); setNotice("");
    try {
      await apiFetch(`admins/${deleting.id}`, { method: "DELETE" });
      setDeleting(null); setNotice("Admin permanently deleted."); await refresh();
    } catch (error) { handleError(error); }
    finally { setBusy(null); }
  }

  async function logout() {
    setBusy("logout"); setError("");
    try { await apiFetch("auth/logout", { method: "POST" }); router.replace("/login"); }
    catch (error) { handleError(error); }
    finally { setBusy(null); }
  }

  if (!account) return <main className="loading-screen"><div className="brand-mark"><Icon name="logo" width="25" height="25" /></div><h1>Opening your workspace</h1><p role="status"><span className="spinner" /> Getting everything ready...</p>{error && <div className="loading-error"><p role="alert">{error}</p><button className="secondary" onClick={() => { setError(""); void refresh(); }}>Try again<Icon name="refresh" width="16" height="16" /></button></div>}</main>;

  const isSuperadmin = account.role === "superadmin";
  const roleLabel = isSuperadmin ? "Superadmin" : "Admin";
  const filteredAdmins = admins.filter(admin => admin.username.toLowerCase().includes(search.trim().toLowerCase()));
  const title = view === "bonus" ? "Game Play" : view === "deposit-limits" ? "Deposite Limit" : view === "automation" ? "Automation" : view === "security" ? "Account settings" : view === "admins" ? "Admin management" : view === "sites" ? "Your sites" : "Workspace overview";
  const navigation = <><p className="nav-label">WORKSPACE</p><button className={`nav-item ${view === "overview" ? "active" : ""}`} aria-current={view === "overview" ? "page" : undefined} onClick={() => navigate("overview")}><Icon name="grid" />Overview<Icon name="chevron" className="nav-chevron" width="15" height="15" /></button>{isSuperadmin && <button className={`nav-item ${view === "admins" ? "active" : ""}`} aria-current={view === "admins" ? "page" : undefined} onClick={() => navigate("admins")}><Icon name="users" />Admins<span className="nav-count">{admins.length}</span></button>}{!isSuperadmin && <button className={`nav-item ${view === "sites" ? "active" : ""}`} aria-current={view === "sites" ? "page" : undefined} onClick={() => navigate("sites")}><Icon name="globe" />Sites<span className="nav-count">{sites.length}</span></button>}{!isSuperadmin && <button className={`nav-item ${view === "automation" ? "active" : ""}`} aria-current={view === "automation" ? "page" : undefined} onClick={() => navigate("automation")}><Icon name="spark" />Automation</button>}{!isSuperadmin && <button className={`nav-item ${view === "deposit-limits" ? "active" : ""}`} aria-current={view === "deposit-limits" ? "page" : undefined} onClick={() => navigate("deposit-limits")}><Icon name="calendar" />Deposite Limit</button>}{!isSuperadmin && <button className={`nav-item ${view === "bonus" ? "active" : ""}`} aria-current={view === "bonus" ? "page" : undefined} onClick={() => navigate("bonus")}><Icon name="globe" />Game Play</button>}<p className="nav-label second-label">PERSONAL</p><button className={`nav-item ${view === "security" ? "active" : ""}`} aria-current={view === "security" ? "page" : undefined} onClick={() => navigate("security")}><Icon name="shield" />Account settings</button></>;
  const errorAlert = error && <div role="alert" className="alert error"><Icon name="alert" /><span>{error}</span></div>;

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <aside className="sidebar">
        <div className="sidebar-brand-row"><Link className="brand brand-light" href="/dashboard"><span className="brand-mark"><Icon name="logo" /></span><span>Browser<span className="brand-second">Automation</span></span></Link><button className="mobile-menu-button icon-button" aria-label={menuOpen ? "Close navigation" : "Open navigation"} aria-expanded={menuOpen} aria-controls="workspace-navigation" onClick={() => setMenuOpen(!menuOpen)}><Icon name={menuOpen ? "close" : "menu"} /></button></div>
        <div className="workspace-switch"><span className="workspace-symbol">B</span><span><strong>My workspace</strong><small>{roleLabel} access</small></span><span className="status-dot" /></div>
        <nav id="workspace-navigation" className={`sidebar-nav ${menuOpen ? "is-open" : ""}`} aria-label="Workspace navigation">{navigation}</nav>
        <div className="sidebar-bottom"><div className="sidebar-note"><Icon name="spark" /><h3>A little more focus.</h3><p>Keep your team and access organized in one place.</p></div><div className="sidebar-account"><span className="avatar">{account.username.slice(0, 2).toUpperCase()}</span><span className="account-copy"><strong title={account.username}>{account.username}</strong><small>{roleLabel}</small></span><button className="icon-button" aria-label="Sign out" onClick={logout} disabled={busy !== null}><Icon name="logout" width="18" height="18" /></button></div></div>
      </aside>
      <div className="workspace-main">
        <header className="workspace-header"><div className="breadcrumbs"><span>Workspace</span><Icon name="chevron" width="14" height="14" /><strong>{view === "bonus" ? "Game Play" : view === "deposit-limits" ? "Deposite Limit" : view === "automation" ? "Automation" : view === "security" ? "Settings" : view === "admins" ? "Admins" : view === "sites" ? "Sites" : "Overview"}</strong></div><div className="header-account"><ThemeToggle /><span className="role-badge"><Icon name="shield" width="13" height="13" />{roleLabel}</span><button className="avatar avatar-button" aria-label="Open account settings" onClick={() => navigate("security")}>{account.username.slice(0, 2).toUpperCase()}</button><button className="icon-button header-logout" aria-label="Sign out" disabled={busy !== null} onClick={logout}><Icon name="logout" width="18" height="18" /></button></div></header>
        <main id="main-content" className="dashboard-content">
          <div className="page-heading"><div><h1>{title}<span className="heading-dot">.</span></h1>{view !== "sites" && view !== "automation" && view !== "deposit-limits" && view !== "bonus" && <p>{view === "security" ? "Manage your profile and keep your account secure." : view === "admins" ? "The right people. The right access. All in one place."  : <>Welcome back, <strong>{account.username}</strong>. Here is your workspace today.</>}</p>}</div>{isSuperadmin && view !== "security" && <button className="primary" onClick={openCreate} disabled={busy !== null}><Icon name="plus" width="18" height="18" />Create admin</button>}</div>
          {!creating && !deleting && errorAlert}
          {notice && <div role="status" className="alert success"><Icon name="check" /><span>{notice}</span><button className="icon-button" aria-label="Dismiss notification" onClick={() => setNotice("")}><Icon name="close" width="16" height="16" /></button></div>}
          {view === "overview" && <>

            <section className="stats-grid" aria-label="Account overview"><div className="stat-card"><div className="stat-top"><span>{isSuperadmin ? "Total admins" : "Total sites"}</span><span className="stat-icon"><Icon name={isSuperadmin ? "users" : "globe"} /></span></div><strong className="stat-value">{isSuperadmin ? String(admins.length).padStart(2, "0") : String(sites.length).padStart(2, "0")}</strong><p>{isSuperadmin ? "Admins with workspace access" : "Sites in your workspace"}</p></div><div className="stat-card"><div className="stat-top"><span>Account role</span><span className="stat-icon"><Icon name="shield" /></span></div><strong className="stat-value stat-value-text">{roleLabel}</strong><p>{isSuperadmin ? "Full workspace management" : "Personal workspace access"}</p></div><div className="stat-card"><div className="stat-top"><span>Member since</span><span className="stat-icon"><Icon name="calendar" /></span></div><strong className="stat-value stat-value-date">{dateLabel(account.created_at)}</strong><p>Your account creation date</p></div></section>
          </>}
          {isSuperadmin && view !== "security" && <section className="panel team-panel"><div className="section-heading"><div><h2>Workspace admins <span className="count-pill">{admins.length}</span></h2><p>Manage the people who have access to your workspace.</p></div><button className="icon-button refresh-button" aria-label="Refresh admin list" disabled={busy !== null} onClick={async () => { setBusy("refresh"); await refresh(); setBusy(null); }}><Icon name="refresh" className={busy === "refresh" ? "rotating" : ""} width="18" height="18" /></button></div><div className="table-toolbar"><label className="search-field"><Icon name="search" width="18" height="18" /><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search by username..." aria-label="Search admins by username" /></label><span className="table-count">{filteredAdmins.length} {filteredAdmins.length === 1 ? "admin" : "admins"}</span></div>{filteredAdmins.length === 0 ? <div className="empty-state"><span className="empty-icon"><Icon name={search ? "search" : "users"} width="26" height="26" /></span><h3>{search ? "No matching admins" : "Great teams start with one invite."}</h3><p>{search ? "Try another username or clear your search." : "Create your first admin and give them access to your workspace."}</p><button className={search ? "secondary" : "primary"} onClick={search ? () => setSearch("") : openCreate} disabled={busy !== null}>{search ? "Clear search" : <><Icon name="plus" width="17" height="17" />Create first admin</>}</button></div> : <><div className="desktop-admin-table"><table><thead><tr><th>ADMIN</th><th>ROLE</th><th>DATE ADDED</th><th className="text-right">ACTION</th></tr></thead><tbody>{filteredAdmins.map(admin => <tr key={admin.id}><td><div className="table-person"><span className="avatar">{admin.username.slice(0, 2).toUpperCase()}</span><span><strong>{admin.username}</strong><small>Workspace member</small></span></div></td><td><span className="admin-badge">Admin</span></td><td className="date-cell">{dateLabel(admin.created_at)}</td><td className="text-right"><button className="delete-button" aria-label={`Delete ${admin.username}`} disabled={busy !== null} onClick={() => { setError(""); setDeleting(admin); }}><Icon name="trash" width="16" height="16" /><span>Delete</span></button></td></tr>)}</tbody></table></div><div className="mobile-admin-list">{filteredAdmins.map(admin => <article key={admin.id} className="admin-mobile-card"><div className="table-person"><span className="avatar">{admin.username.slice(0, 2).toUpperCase()}</span><span><strong>{admin.username}</strong><small>Added {dateLabel(admin.created_at)}</small></span></div><div className="mobile-admin-actions"><span className="admin-badge">Admin</span><button className="delete-button" aria-label={`Delete ${admin.username}`} disabled={busy !== null} onClick={() => { setError(""); setDeleting(admin); }}><Icon name="trash" width="16" height="16" />Delete</button></div></article>)}</div><div className="table-footer"><Icon name="shield" width="14" height="14" />Only superadmins can manage workspace access.</div></>}</section>}
          {!isSuperadmin && view === "automation" && <AutomationPanel />}
          {!isSuperadmin && view === "deposit-limits" && <DepositLimits sites={sites} />}
          {!isSuperadmin && view === "bonus" && <BonusSites sites={sites} />}
          {!isSuperadmin && (view === "overview" || view === "sites") && <SitesPanel sites={sites} onRefresh={refresh} />}
          {view === "security" && <div className="settings-grid"><section className="panel profile-panel"><div className="profile-avatar">{account.username.slice(0, 2).toUpperCase()}</div><h2>{account.username}</h2><span className="role-badge"><Icon name="shield" width="13" height="13" />{roleLabel}</span><dl className="profile-details"><div><dt>Username</dt><dd>{account.username}</dd></div><div><dt>Account role</dt><dd>{roleLabel}</dd></div><div><dt>Joined</dt><dd>{dateLabel(account.created_at)}</dd></div></dl><div className="profile-note"><Icon name="lock" width="17" height="17" /><p>You can update your username and password here.</p></div></section><div className="settings-panels"><section className="panel username-panel"><div className="section-heading"><div><h2>Username</h2><p>Choose a unique username for your account.</p></div><span className="section-icon"><Icon name="user" /></span></div><form key={account.username} onSubmit={changeUsername} className="settings-form username-form" aria-busy={busy === "username"}><div className="field"><label htmlFor="account-username">Username</label><input id="account-username" name="username" defaultValue={account.username} required minLength={3} maxLength={40} pattern="[a-zA-Z0-9_][a-zA-Z0-9_.\-]{2,39}" autoComplete="username" autoCapitalize="none" spellCheck={false} aria-describedby="account-username-hint" disabled={busy !== null} /><span className="field-hint" id="account-username-hint">3-40 letters, numbers, underscores, dots or hyphens. Usernames are unique and case-insensitive.</span></div><div className="settings-form-footer"><span><Icon name="user" width="16" height="16" />Use your new username for your next sign-in.</span><button className="primary" disabled={busy !== null}>{busy === "username" ? <><span className="spinner" />Saving...</> : <>Save username<Icon name="arrow" width="16" height="16" /></>}</button></div></form></section><section className="panel password-panel"><div className="section-heading"><div><h2>Password &amp; security</h2><p>A strong password helps keep your workspace yours.</p></div><span className="section-icon"><Icon name="lock" /></span></div><form onSubmit={changePassword} className="settings-form" aria-busy={busy === "password"}><PasswordField label="Current password" name="currentPassword" autoComplete="current-password" placeholder="Enter your current password" /><div className="form-divider" /><PasswordField label="New password" name="newPassword" autoComplete="new-password" placeholder="Create a new password" hint="Use 8-128 characters. Avoid reusing passwords from other accounts." /><PasswordField label="Confirm new password" name="confirmPassword" autoComplete="new-password" placeholder="Enter your new password again" /><div className="settings-form-footer"><span><Icon name="shield" width="16" height="16" />Your other sessions will be signed out.</span><button className="primary" disabled={busy !== null}>{busy === "password" ? <><span className="spinner" />Updating...</> : <>Update password<Icon name="arrow" width="16" height="16" /></>}</button></div></form></section></div></div>}
          <footer className="dashboard-footer"><span>Browser Automation<span className="footer-separator">/</span>Your workspace, simplified.</span><span><span className="status-dot" />Signed in securely</span></footer>
        </main>
      </div>
      {creating && <Modal title="Create an admin" onClose={() => { setCreating(false); setError(""); }} busy={busy !== null}><p className="modal-description">Give someone access to your workspace. They can update their initial password after signing in.</p><form onSubmit={createAdmin} className="modal-form" aria-busy={busy === "create"}><div className="field"><label htmlFor="admin-username">Username</label><input id="admin-username" name="username" placeholder="e.g. alex.admin" required minLength={3} maxLength={40} pattern="[a-zA-Z0-9_][a-zA-Z0-9_.\-]{2,39}" autoCapitalize="none" autoComplete="off" spellCheck={false} aria-describedby="username-hint" /><span className="field-hint" id="username-hint">3-40 letters, numbers, underscores, dots or hyphens.</span></div><PasswordField label="Initial password" name="password" autoComplete="new-password" placeholder="Set an initial password" hint="Use 8-128 characters. Share it privately with the admin." />{errorAlert}<div className="modal-actions"><button type="button" className="secondary" disabled={busy !== null} onClick={() => { setCreating(false); setError(""); }}>Cancel</button><button className="primary" disabled={busy !== null}>{busy === "create" ? <><span className="spinner" />Creating...</> : <><Icon name="plus" width="17" height="17" />Create admin</>}</button></div></form></Modal>}
      {deleting && <Modal title="Delete this admin?" onClose={() => { setDeleting(null); setError(""); }} busy={busy !== null}><div className="delete-warning-icon"><Icon name="trash" width="25" height="25" /></div><p className="modal-description"><strong className="break-anywhere">{deleting.username}</strong> will permanently lose access. Their account and all active sessions will be removed. This action cannot be undone.</p>{errorAlert}<div className="modal-actions"><button autoFocus className="secondary" disabled={busy !== null} onClick={() => { setDeleting(null); setError(""); }}>Keep admin</button><button className="danger" disabled={busy !== null} onClick={deleteAdmin}>{busy === "delete" ? <><span className="spinner" />Deleting...</> : <><Icon name="trash" width="16" height="16" />Delete permanently</>}</button></div></Modal>}
    </div>
  );
}
