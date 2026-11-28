"use client";

import { Suspense, useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { apiFetch, ApiError, browserStreamUrl } from "@/lib/api";
import type { SiteAccount } from "@/types/site-account";
import { SiteCredentials } from "@/components/site-credentials";
import { Icon } from "@/components/icon";

type AccountDetails = SiteAccount & { site_name: string; site_url: string };
type ViewerStatus = { account: AccountDetails; completion?: { saved: boolean; message: string } };

export default function BrowserPage({ previewOnly = false }: { previewOnly?: boolean }) {
  return <Suspense fallback={<main className="loading-screen"><span className="spinner" /><p>Opening browser viewer...</p></main>}><BrowserViewer previewOnly={previewOnly} /></Suspense>;
}

function BrowserViewer({ previewOnly }: { previewOnly: boolean }) {
  const { accountId } = useParams<{ accountId: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const mode = searchParams.get("mode");
  const gameStart = !previewOnly && mode === "reflex-game";
  const manualLogin = !previewOnly && mode === "login";
  const canvas = useRef<HTMLCanvasElement>(null);
  const socket = useRef<WebSocket | null>(null);
  const decoding = useRef(false);
  const addressFocused = useRef(false);
  const scrollTarget = useRef({ x: 640, y: 400 });
  const manualClosing = useRef(false);
  const [account, setAccount] = useState<AccountDetails | null>(null);
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(true);
  const [recovering, setRecovering] = useState(false);
  const [reconnect, setReconnect] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [address, setAddress] = useState("");
  const [text, setText] = useState("");
  const [showText, setShowText] = useState(false);
  const [actualSize, setActualSize] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hasFrame, setHasFrame] = useState(false);

  const send = useCallback((input: unknown) => { if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify(input)); }, []);
  useEffect(() => {
    let cancelled = false;
    let automationCompleted = false;
    let ws: WebSocket | undefined;
    let retries = 0;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let connectTimer: ReturnType<typeof setTimeout> | undefined;
    let stableTimer: ReturnType<typeof setTimeout> | undefined;
    let statusTimer: ReturnType<typeof setInterval> | undefined;
    let checkingStatus = false;
    function clearTimers() { clearTimeout(retryTimer); clearTimeout(connectTimer); clearTimeout(stableTimer); clearInterval(statusTimer); }
    function completed(message: string) {
      if (cancelled) return;
      automationCompleted = true; clearTimers();
      setNotice(message); setConnected(false); setConnecting(false); setRecovering(false);
      router.replace("/dashboard");
    }
    function failed(message: string) {
      if (cancelled) return;
      clearTimers(); setConnected(false); setConnecting(false); setRecovering(false); setNotice(""); setError(message);
    }
    function recoverConnection() {
      if (cancelled || automationCompleted || manualClosing.current) return;
      if (retries >= 3) { failed("Could not reconnect automatically. Check your connection and close any other viewer for this account, then retry Reconnect."); return; }
      retries++;
      setConnected(false); setConnecting(true); setRecovering(true); setError("");
      setNotice(`Viewer connection interrupted. Reconnecting (${retries}/3)...`);
      retryTimer = setTimeout(async () => {
        if (cancelled || automationCompleted || manualClosing.current) return;
        try {
          // Recover the stream only. Reopening the browser would restart a finished run.
          const status = await apiFetch<ViewerStatus>(`site-accounts/${accountId}`);
          if (cancelled || automationCompleted || manualClosing.current) return;
          if (status.completion?.saved) { completed(status.completion.message); return; }
          if (status.account.login_required && !status.account.is_open) { completed("Login required. Open this account to sign in manually."); return; }
          if (!status.account.is_open) { failed("The server browser is closed. Return to the dashboard to open it again."); return; }
          openStream(status.account);
        } catch (error) {
          if (cancelled) return;
          if (error instanceof ApiError && error.status === 401) { router.replace("/login"); return; }
          if (error instanceof ApiError && [403, 404].includes(error.status)) { failed(error.message); return; }
          recoverConnection();
        }
      }, 1000 * 2 ** (retries - 1));
    }
    function openStream(details: AccountDetails) {
      if (cancelled || automationCompleted || manualClosing.current) return;
      const current = new WebSocket(browserStreamUrl(accountId));
      ws = current; current.binaryType = "arraybuffer"; socket.current = current;
      connectTimer = setTimeout(() => { if (current.readyState === WebSocket.CONNECTING) current.close(); }, 10000);
      current.onopen = () => {
        if (cancelled || ws !== current) return;
        clearTimeout(connectTimer);
        setConnected(true); setConnecting(false); setRecovering(false); setNotice(""); setError("");
        stableTimer = setTimeout(() => { retries = 0; }, 10000);
      };
      current.onmessage = async event => {
        if (cancelled || ws !== current) return;
        if (typeof event.data === "string") {
          const message = JSON.parse(event.data);
          if (message.type === "status") { if (!addressFocused.current) setAddress(message.url === "about:blank" ? details.site_url : message.url); if (message.error) setError(message.error); }
          if (message.type === "error") setError(message.message);
          if (message.type === "automation" && !gameStart && !previewOnly) setNotice(message.message);
          if (message.type === "game" && (gameStart || previewOnly)) setNotice(message.message);
          if (message.type === "completed" && message.saved === true) completed(message.message);
          return;
        }
        if (decoding.current) return;
        decoding.current = true;
        try {
          const image = await createImageBitmap(new Blob([event.data], { type: "image/jpeg" }));
          if (!cancelled && ws === current) { canvas.current?.getContext("2d")?.drawImage(image, 0, 0, 1280, 800); setHasFrame(true); }
          image.close();
        } finally { decoding.current = false; }
      };
      current.onclose = () => {
        if (cancelled || ws !== current || automationCompleted) return;
        clearTimeout(connectTimer); clearTimeout(stableTimer);
        if (socket.current === current) socket.current = null;
        setConnected(false);
        if (manualClosing.current) { setConnecting(false); return; }
        recoverConnection();
      };
      current.onerror = () => { /* onclose handles bounded automatic recovery. */ };
    }
    async function connect() {
      try {
        const result = await apiFetch<ViewerStatus>(`site-accounts/${accountId}`);
        if (cancelled) return;
        manualClosing.current = false;
        setAccount(result.account); setAddress(result.account.site_url);
        await apiFetch(`site-accounts/${accountId}/open`, { method: "POST", body: JSON.stringify({ manualLogin, gameStart, previewOnly }) });
        if (cancelled) return;
        // Confirm closure independently of the stream: its final message can be
        // lost when the browser closes or the viewer connection drops.
        statusTimer = setInterval(async () => {
          if (cancelled || automationCompleted || manualClosing.current || checkingStatus) return;
          checkingStatus = true;
          try {
            const status = await apiFetch<ViewerStatus>(`site-accounts/${accountId}`);
            if (cancelled || automationCompleted || manualClosing.current) return;
            if (status.account.login_required && !status.account.is_open) completed("Login required. Open this account to sign in manually.");
          } catch { /* Stream recovery handles connection and authentication errors. */ }
          finally { checkingStatus = false; }
        }, 2000);
        openStream(result.account);
        if (gameStart) {
          try {
            const game = await apiFetch<{ message: string }>(`site-accounts/${accountId}/game-start`, { method: "POST" });
            if (!cancelled) setNotice(game.message);
          } catch (e) { if (!cancelled) setError(e instanceof Error ? e.message : "Could not click specialBox"); }
        }
      } catch (error) {
        if (cancelled) return;
        setConnecting(false);
        if (error instanceof ApiError && error.status === 401) router.replace("/login");
        else setError(error instanceof Error ? error.message : "Could not open browser");
      }
    }
    void connect();
    return () => { cancelled = true; clearTimers(); ws?.close(); if (socket.current === ws) socket.current = null; };
  }, [accountId, reconnect, router, manualLogin, gameStart, previewOnly]);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      scrollTarget.current = { x: (event.clientX - rect.left) * 1280 / rect.width, y: (event.clientY - rect.top) * 800 / rect.height };
      send({ type: "scroll", delta: event.shiftKey ? 0 : event.deltaY, deltaX: event.shiftKey ? event.deltaX || event.deltaY : event.deltaX, ...scrollTarget.current });
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, [account?.id, send]);

  function keyDown(event: KeyboardEvent<HTMLCanvasElement>) {
    if (!connected || ["Control", "Meta", "Shift", "Alt"].includes(event.key)) return;
    event.preventDefault();
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) send({ type: "text", text: event.key });
    else {
      const key = event.key === " " ? "Space" : event.key;
      const modifiers = [event.ctrlKey && "Control", event.metaKey && "Meta", event.altKey && "Alt", event.shiftKey && "Shift"].filter(Boolean);
      send({ type: "key", key: [...modifiers, key].join("+") });
    }
  }
  async function resetSavedSession() {
    setBusy(true);
    try {
      await apiFetch(`site-accounts/${accountId}/reset-session`, { method: "POST" });
      setError(""); setHasFrame(false); setConnecting(true);
      if (manualLogin) setReconnect(value => value + 1);
      else router.replace(`/dashboard/browser/${accountId}?mode=login`);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not reset saved session"); }
    finally { setBusy(false); }
  }
  async function save(close = false) {
    if (close) manualClosing.current = true;
    setBusy(true); setError(""); setNotice("");
    try { await apiFetch(`site-accounts/${accountId}/${close ? "close" : "save"}`, { method: "POST" }); if (close) router.push("/dashboard"); else setNotice("Browser session saved securely."); }
    catch (error) { if (close) manualClosing.current = false; setError(error instanceof Error ? error.message : "Could not save session"); }
    finally { setBusy(false); }
  }
  function navigate(event: FormEvent) { event.preventDefault(); setError(""); send({ type: "navigate", url: address }); canvas.current?.focus(); }
  function typeText(event: FormEvent) { event.preventDefault(); if (text) { send({ type: "text", text }); setText(""); canvas.current?.focus(); } }

  return <main className="remote-browser-page">
    <header className="remote-browser-header"><Link href="/dashboard" className="secondary"><Icon name="arrow" className="back-arrow" width="16" height="16" />Dashboard</Link><div className="remote-account-title"><strong>{account?.site_name ?? "Site browser"}</strong><span><Icon name="user" width="13" height="13" />{account?.username ?? "Loading account..."}</span></div><span className={`remote-connection ${connected ? "is-connected" : ""}`}><span className="status-dot" />{connected ? "Connected" : recovering ? "Reconnecting..." : connecting ? "Starting browser..." : "Disconnected"}</span><div className="remote-save-actions"><button className="secondary" disabled={!connected || busy} onClick={() => { void save(); }}><Icon name="shield" width="15" height="15" />Save session</button><button className="primary" disabled={!account || busy || connecting} onClick={() => { void save(true); }}>{busy ? "Saving..." : "Save & close"}</button></div></header>
    <div className="remote-browser-body">
      {!previewOnly && account && <SiteCredentials key={accountId} accountId={accountId} username={account.username} />}
      {previewOnly ? <p className="remote-browser-help">Game Play - Site preview</p> : <p className="remote-browser-help">This is your account&apos;s browser on the server. Sign in as <strong>{account?.username ?? "this account"}</strong> on the website. Saved sessions are reused across your devices; website expiry or security checks can require login again.</p> }
      {error && <div className="alert error" role="alert"><Icon name="alert" /><span>{error}</span>{!connected && !connecting && error.includes("Saved browser session could not be decrypted") && <button className="primary" disabled={busy} onClick={() => { void resetSavedSession(); }}>{busy ? "Resetting..." : "Reset saved session & login"}</button>}{!connected && !connecting && <button className="secondary" onClick={() => { setConnecting(true); setError(""); setHasFrame(false); setReconnect(value => value + 1); }}>Reconnect</button>}</div>}
      {notice && <p className="alert success" role="status"><Icon name="check" />{notice}</p>}
      <section className="remote-browser-window" aria-label="Remote website browser">
        <div className="remote-navigation"><button className="icon-button" aria-label="Back in remote browser" disabled={!connected} onClick={() => send({ type: "back" })}><Icon name="arrow" className="back-arrow" width="17" height="17" /></button><button className="icon-button" aria-label="Reload website" disabled={!connected} onClick={() => send({ type: "reload" })}><Icon name="refresh" width="17" height="17" /></button><button className="secondary remote-home" disabled={!connected} onClick={() => send({ type: "navigate", url: account?.site_url })}>Site home</button><form className="remote-address-form" onSubmit={navigate}><label className="sr-only" htmlFor="remote-address">Website address</label><input id="remote-address" type="url" value={address} onChange={event => setAddress(event.target.value)} onFocus={() => { addressFocused.current = true; }} onBlur={() => { addressFocused.current = false; }} disabled={!connected} required /><button className="icon-button" disabled={!connected} aria-label="Go to website address"><Icon name="arrow" width="16" height="16" /></button></form><button className="secondary" onClick={() => setActualSize(!actualSize)}>{actualSize ? "Fit screen" : "100% size"}</button></div>
        <p className="remote-browser-help">To scroll navigation tabs sideways, point at the tab bar in the preview, then use Scroll left/right. You can also use Shift + mouse wheel over the tabs.</p><div className="remote-scroll-controls" role="group" aria-label="Scroll remote website"><button type="button" className="secondary" disabled={!connected} onClick={() => send({ type: "scroll", delta: -550, x: 640, y: 400 })}>Scroll up</button><button type="button" className="secondary" disabled={!connected} onClick={() => send({ type: "scroll", delta: 550, x: 640, y: 400 })}>Scroll down</button><button type="button" className="secondary" disabled={!connected} onClick={() => send({ type: "scroll", deltaX: -350, ...scrollTarget.current })}>Scroll left</button><button type="button" className="secondary" disabled={!connected} onClick={() => send({ type: "scroll", deltaX: 350, ...scrollTarget.current })}>Scroll right</button></div><div className="remote-canvas-scroll"><canvas ref={canvas} width={1280} height={800} className={`remote-canvas ${actualSize ? "actual-size" : ""}`} tabIndex={0} role="application" aria-label="Remote browser screen. Click to focus a field, then type. Use the typing controls below on mobile." onPointerMove={event => {
          const rect = event.currentTarget.getBoundingClientRect();
          scrollTarget.current = { x: (event.clientX - rect.left) * 1280 / rect.width, y: (event.clientY - rect.top) * 800 / rect.height };
        }} onKeyDown={keyDown} onPaste={event => { event.preventDefault(); send({ type: "text", text: event.clipboardData.getData("text").slice(0, 10000) }); }} onPointerDown={event => { if (!connected) return; event.preventDefault(); event.currentTarget.focus(); const rect = event.currentTarget.getBoundingClientRect(); scrollTarget.current = { x: (event.clientX - rect.left) * 1280 / rect.width, y: (event.clientY - rect.top) * 800 / rect.height }; send({ type: "click", x: (event.clientX - rect.left) * 1280 / rect.width, y: (event.clientY - rect.top) * 800 / rect.height }); }} />{!hasFrame && <div className="remote-screen-placeholder" role="status"><span className="spinner" />{connecting ? "Starting your isolated browser..." : "Waiting for browser screen..."}</div>}</div>
        <div className="remote-input-tools"><form onSubmit={typeText} className="remote-type-form"><label className="sr-only" htmlFor="remote-text">Text to type into selected website field</label><input id="remote-text" type={showText ? "text" : "password"} autoComplete="off" placeholder="Click a website field above, then type here" value={text} maxLength={10000} onChange={event => setText(event.target.value)} disabled={!connected} /><button className="icon-button" type="button" aria-label={showText ? "Hide typed text" : "Show typed text"} onClick={() => setShowText(!showText)}><Icon name={showText ? "eyeOff" : "eye"} /></button><button className="primary" disabled={!connected || !text}>Type</button></form><div className="remote-key-tools"><button className="secondary" disabled={!connected} onClick={() => send({ type: "text", text: account?.username })}>Type username</button>{["Tab", "Enter", "Backspace"].map(key => <button key={key} className="secondary" disabled={!connected} onClick={() => send({ type: "key", key })}>{key}</button>)}<button className="secondary" disabled={!connected} onClick={() => send({ type: "key", key: "Control+A" })}>Select all</button></div></div>
      </section>
      <p className="remote-browser-footnote">Sessions autosave every 5 seconds. Use Save &amp; close when finished. Closing this tab disconnects the viewer; an idle browser saves and closes after 5 minutes. “Saved” describes browser storage, not a guarantee that the website still considers you signed in.</p>
    </div>
  </main>;
}
