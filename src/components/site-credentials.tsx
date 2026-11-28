"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, ApiError } from "@/lib/api";
import { copyText } from "@/lib/clipboard";
import { Icon } from "./icon";
import styles from "./site-credentials.module.css";

type Credentials = { username: string; password: string | null };

export function SiteCredentials({ accountId, username }: { accountId: string; username: string }) {
  const router = useRouter();
  const [credentials, setCredentials] = useState<Credentials | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState<"username" | "password" | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const load = async () => {
      try {
        const result = await apiFetch<Credentials>(`site-accounts/${accountId}/credentials`, { signal: controller.signal });
        if (!cancelled) { setCredentials(result); setError(""); }
      } catch (error) {
        if (cancelled) return;
        if (error instanceof ApiError && error.status === 401) router.replace("/login");
        else setError(error instanceof Error ? error.message : "Could not load sign-in details.");
      }
    };
    void load();
    window.addEventListener("focus", load);
    return () => { cancelled = true; controller.abort(); clearTimeout(timer.current); window.removeEventListener("focus", load); };
  }, [accountId, username, router]);
  async function copy(field: "username" | "password", value: string) {
    try { await copyText(value); clearTimeout(timer.current); setCopied(field); timer.current = setTimeout(() => setCopied(null), 2000); }
    catch (error) { setError(error instanceof Error ? error.message : "Could not copy."); }
  }
  return <section className={styles.root} aria-label="Saved website sign-in details">
    <div className={styles.heading}><span><Icon name="lock" width="19" height="19" /></span><div><h2>Website sign-in details</h2><p>Copy and use these details to sign in on the website below.</p></div></div>
    <div className={styles.fields}>
      {(["username", "password"] as const).map(field => {
        const value = field === "username" ? credentials?.username ?? username : credentials?.password;
        return <div key={field} className={styles.field}><label htmlFor={`saved-${field}`}>{field === "username" ? "Username" : "Password"}</label><input id={`saved-${field}`} type="text" readOnly autoComplete="off" spellCheck={false} value={value ?? ""} placeholder={credentials ? "No password saved" : "Loading..."} /><div className={styles.copyRow}><button type="button" title={`Copy ${field}`} aria-label={`Copy ${field}`} disabled={!value} onClick={() => { if (value) void copy(field, value); }}><Icon name={copied === field ? "check" : "copy"} width="15" height="15" /></button>{copied === field && <span role="status">Copied</span>}{field === "password" && credentials && !credentials.password && <small>Add a password using Edit on this site account.</small>}</div></div>;
      })}
    </div>
    {error && <p className={styles.error} role="alert">{error}</p>}
  </section>;
}
