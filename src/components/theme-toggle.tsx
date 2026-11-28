"use client";

import { useSyncExternalStore } from "react";
import { Icon } from "./icon";

const key = "browser-automation-theme";
function subscribe(update: () => void) {
  const storage = (event: StorageEvent) => {
    if (event.key !== key && event.key !== null) return;
    document.documentElement.dataset.theme = event.newValue === "dark" ? "dark" : "light";
    update();
  };
  window.addEventListener("storage", storage);
  window.addEventListener("themechange", update);
  return () => { window.removeEventListener("storage", storage); window.removeEventListener("themechange", update); };
}

export function ThemeToggle() {
  const dark = useSyncExternalStore(subscribe, () => document.documentElement.dataset.theme === "dark", () => false);
  function toggle() {
    const theme = dark ? "light" : "dark";
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem(key, theme); } catch { /* The current tab still supports switching when storage is unavailable. */ }
    window.dispatchEvent(new Event("themechange"));
  }
  return <button className="icon-button theme-toggle" type="button" onClick={toggle} aria-pressed={dark} title={dark ? "Switch to light mode" : "Switch to night mode"} aria-label={dark ? "Switch to light mode" : "Switch to night mode"}><Icon name={dark ? "sun" : "moon"} width="19" height="19" /></button>;
}
