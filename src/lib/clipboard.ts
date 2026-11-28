export async function copyText(value: string) {
  if (navigator.clipboard?.writeText) {
    try { await navigator.clipboard.writeText(value); return; } catch { /* Try legacy copying on HTTP/unsupported devices. */ }
  }
  const focused = document.activeElement;
  const input = document.createElement("textarea");
  input.value = value; input.readOnly = true;
  input.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
  document.body.appendChild(input);
  try {
    input.select(); input.setSelectionRange(0, value.length);
    if (!document.execCommand("copy")) throw new Error("Copy failed. Select the value and copy manually.");
  } finally { input.remove(); if (focused instanceof HTMLElement) focused.focus({ preventScroll: true }); }
}
