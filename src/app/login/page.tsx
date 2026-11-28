"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import { Icon } from "@/components/icon";
import { PasswordField } from "@/components/password-field";

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(""); setPending(true);
    const data = new FormData(event.currentTarget);
    try {
      await apiFetch("auth/login", { method: "POST", body: JSON.stringify({ username: data.get("username"), password: data.get("password") }) });
      router.replace("/dashboard");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unable to log in. Please try again.");
      setPending(false);
    }
  }

  return (
    <main className="login-layout">
      <section className="login-story" aria-label="Browser Automation workspace">
        <Link className="brand brand-light" href="/"><span className="brand-mark"><Icon name="logo" /></span><span>Browser<span className="brand-second">Automation</span></span></Link>
        <div className="story-body">
          <span className="story-tag"><span className="status-dot" /> A workspace built for control</span>
          <h1>Less repetition.<br />More <span>possibility.</span></h1>
          <p>Your people, access, and browser automation.<br className="desktop-break" /> One focused place to bring it all together.</p>
          <div className="browser-art" aria-hidden="true">
            <div className="art-chrome"><div className="window-dots"><i /><i /><i /></div><span><Icon name="lock" width="11" height="11" /> Your workspace</span><Icon name="plus" width="13" height="13" /></div>
            <div className="art-content"><div className="art-sidebar"><span className="art-mini-logo" /><i /><i /><i /></div><div className="art-canvas"><div className="art-caption"><span>Everything, connected.</span><Icon name="spark" width="16" height="16" /></div><div className="flow-line"><div className="flow-node"><Icon name="logo" /><span>Workspace</span></div><span className="flow-connector" /><div className="flow-node flow-node-accent"><Icon name="shield" /><span>Access</span></div><span className="flow-connector" /><div className="flow-node"><Icon name="users" /><span>Your team</span></div></div><div className="art-bottom"><span className="status-dot" /> One place. Clear control.<span className="art-lines"><i /><i /></span></div></div></div>
          </div>
          <div className="story-features"><span><Icon name="shield" width="16" height="16" /> Role-based access</span><span><Icon name="users" width="16" height="16" /> Team management</span></div>
        </div>
        <div className="story-footer"><span>Built to keep you moving.</span><span>Browser Automation</span></div>
      </section>
      <section className="login-form-side">
        <Link href="/" className="brand mobile-brand"><span className="brand-mark"><Icon name="logo" /></span><span>Browser<span className="brand-second">Automation</span></span></Link>
        <div className="login-form-wrap">
          <div className="login-lock"><Icon name="lock" width="23" height="23" /></div>
          <p className="eyebrow">WELCOME TO YOUR WORKSPACE</p>
          <h2>Good to have you back.</h2>
          <p className="login-description">Enter your credentials to access your dashboard.</p>
          <form onSubmit={login} className="login-form" aria-busy={pending}>
            <div className="field"><label htmlFor="username">Username</label><input id="username" name="username" autoComplete="username" placeholder="Enter your username" required minLength={3} maxLength={40} autoCapitalize="none" spellCheck={false} disabled={pending} /></div>
            <PasswordField label="Password" name="password" autoComplete="current-password" />
            {error && <div role="alert" className="alert error"><Icon name="alert" /><span>{error}</span></div>}
            <button className="primary login-submit" disabled={pending}>{pending ? <><span className="spinner" /> Signing in...</> : <>Sign in to workspace<Icon name="arrow" width="18" height="18" /></>}</button>
          </form>
          <div className="login-help"><span>Need access to a workspace?</span><p>Contact your superadmin to get started.</p></div>
          <p className="login-security"><Icon name="shield" width="15" height="15" /> Your workspace is protected with secure sign-in.</p>
        </div>
        <footer className="login-footer">A little less busywork. A lot more focus.</footer>
      </section>
    </main>
  );
}
