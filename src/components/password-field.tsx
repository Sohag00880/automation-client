"use client";

import { useState } from "react";
import { Icon } from "./icon";

export function PasswordField({ label, name, autoComplete, placeholder = "Enter your password", hint }: { label: string; name: string; autoComplete: string; placeholder?: string; hint?: string }) {
  const [visible, setVisible] = useState(false);
  return <div className="field"><label htmlFor={name}>{label}</label><div className="password-input"><input id={name} name={name} type={visible ? "text" : "password"} autoComplete={autoComplete} placeholder={placeholder} required minLength={8} maxLength={128} aria-describedby={hint ? `${name}-hint` : undefined} /><button type="button" className="password-toggle" aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`} aria-pressed={visible} onClick={() => setVisible(!visible)}><Icon name={visible ? "eyeOff" : "eye"} /></button></div>{hint && <span id={`${name}-hint`} className="field-hint">{hint}</span>}</div>;
}
