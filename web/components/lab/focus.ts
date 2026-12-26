/** Returns focus to whatever opens the coach: its top bar button, or the view tab on small screens. */
export function focusCoachOpener(tab: string) {
  const toggle = document.getElementById("coach-toggle");
  if (toggle?.offsetParent) toggle.focus();
  else document.getElementById(`view-${tab}`)?.focus();
}

/** Moves focus to content that the next render shows, so it is not lost to <body>. */
export function focusWhenShown(id: string) {
  requestAnimationFrame(() => document.getElementById(id)?.focus());
}
