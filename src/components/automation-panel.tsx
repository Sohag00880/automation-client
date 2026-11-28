"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, ApiError } from "@/lib/api";
import { AutomationHistory } from "./automation-history";
import { Icon } from "./icon";

type QueueAccount = { id: string; site_name: string; username: string };
type Automation = {
  enabled: boolean; running: boolean; stopping: boolean; total: number; processed: number;
  current: QueueAccount | null; message: string;
  results: (QueueAccount & { state: "completed" | "login-required" | "failed" | "skipped" | "stopped"; message: string })[];
};

type Schedule = { enabled: boolean; timezone: string; next_run_at: string | null; sites: { id: string; name: string; period_hours: 1 | 2; next_run_at: string | null; account_count: number }[] };
type AutomationResponse = { automation: Automation; schedule?: Schedule };
const scheduledTime = (value: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(value));

export function AutomationPanel() {
  const router = useRouter();
  const [historyOpen, setHistoryOpen] = useState(false);
  const [schedule, setSchedule] = useState<Schedule | null>(null);
  const [status, setStatus] = useState<Automation | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  const version = useRef(0);
  const mounted = useRef(false);
  const fail = useCallback((error: unknown) => {
    if (error instanceof ApiError && error.status === 401) router.replace("/login");
    else setError(error instanceof Error ? error.message : "Unable to update automation.");
  }, [router]);
  useEffect(() => {
    mounted.current = true;
    let loading = false;
    const load = async () => {
      if (loading || pending.current) return;
      loading = true;
      const requestVersion = ++version.current;
      try {
        const result = await apiFetch<AutomationResponse>("automation");
        if (mounted.current && requestVersion === version.current) { setStatus(result.automation); setSchedule(result.schedule ?? null); setError(""); }
      } catch (error) { if (mounted.current && requestVersion === version.current) fail(error); }
      finally { loading = false; }
    };
    void load();
    const timer = setInterval(() => { void load(); }, 2000);
    return () => { mounted.current = false; clearInterval(timer); };
  }, [fail]);
  async function update(action: "toggle" | "start" | "period") {
    if (!status || pending.current) return;
    pending.current = true; ++version.current; setBusy(true); setError("");
    try {
      const result = await apiFetch<AutomationResponse>(action === "start" ? "automation/start" : action === "period" ? "automation/period" : "automation", {
        method: action === "toggle" ? "PATCH" : "POST",
        ...(action === "toggle" ? { body: JSON.stringify({ enabled: !(status.enabled || schedule?.enabled) }) } : {}),
      });
      if (mounted.current) { setStatus(result.automation); setSchedule(result.schedule ?? null); }
    } catch (error) { if (mounted.current) fail(error); }
    finally { pending.current = false; if (mounted.current) setBusy(false); }
  }
  const enabled = status?.enabled || schedule?.enabled || false;
  return <><section className="panel automation-panel" aria-label="Site automation">
    <div className="section-heading"><div><p className="eyebrow">WORKFLOW CONTROL</p><h2>Site automation <span className={`automation-state ${status?.running ? "is-running" : ""}`}>{status?.stopping ? "Stopping" : status?.running ? "Running" : schedule?.enabled ? "Waiting" : status?.enabled ? "Ready" : "Off"}</span></h2></div>
      <button role="switch" aria-label="Automation start" aria-checked={enabled} className={`automation-toggle ${enabled ? "is-on" : ""}`} disabled={!status || busy || status.stopping} onClick={() => void update("toggle")}><span className="automation-toggle-track"><span /></span>{status?.stopping ? "Stopping..." : schedule?.enabled && !status?.running ? "Schedule on" : enabled ? "Automation on" : "Automation off"}</button>
    </div>
    <div className="automation-body">
      {error && <div role="alert" className="alert error"><Icon name="alert" /><span>{error}</span></div>}
      {enabled && <div className="automation-modes"><button className="primary" disabled={busy || status?.running} onClick={() => void update("start")}><Icon name="arrow" width="17" height="17" />{status?.running ? "Run in progress" : "Start now"}</button><button className={`secondary ${schedule?.enabled ? "period-active" : ""}`} disabled={busy || status?.running || schedule?.enabled} onClick={() => void update("period")}><Icon name="calendar" width="17" height="17" />{schedule?.enabled ? "Period mode active" : "Start in period"}</button></div>}
      {schedule?.enabled && <div className="period-schedule-card"><div className="period-schedule-title"><Icon name="calendar" width="18" height="18" /><strong>{status?.running ? "Scheduled automation running" : "Waiting for the next scheduled time"}</strong><span>Asia/Dhaka</span></div><p>{schedule.next_run_at ? <>Next start: <strong>{scheduledTime(schedule.next_run_at)}</strong></> : "Add accounts to a site with a saved period to schedule its next run."}</p><div className="period-site-list">{schedule.sites.map(site => <div key={site.id}><strong>{site.name}</strong><span>Every {site.period_hours} {site.period_hours === 1 ? "hour" : "hours"} / {24 / site.period_hours} times daily</span><small>{site.account_count ? site.next_run_at ? scheduledTime(site.next_run_at) : "Waiting" : "No accounts yet"}</small></div>)}</div></div>}
      <p className="automation-message" role="status">{schedule?.enabled && !status?.running ? "Automation is idle until the next scheduled start." : status?.message ?? "Loading automation controls..."}</p>
      {status?.current && <div className="automation-current"><span className="spinner" /><div><small>CURRENT ACCOUNT</small><strong>{status.current.site_name} <span>/</span> {status.current.username}</strong></div><span>{status.processed + 1} / {status.total}</span></div>}
      {!!status?.total && <div className="automation-progress"><progress max={status.total} value={status.processed} aria-label="Accounts processed" /><span>{status.processed} of {status.total} accounts processed</span></div>}
      <button className="secondary history-open-button" aria-expanded={historyOpen} onClick={() => setHistoryOpen(value => !value)}><Icon name="calendar" width="16" height="16" />{historyOpen ? "Hide history" : "Automation history"}</button>

    </div>
  </section>{historyOpen && <AutomationHistory running={status?.running ?? false} onClose={() => setHistoryOpen(false)} />}</>;
}
