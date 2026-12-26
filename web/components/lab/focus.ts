/** Returns focus to whatever opens the coach: its top bar button, or the view tab on small screens. */
export function focusCoachOpener(tab: string) {
  const toggle = document.getElementById("coach-toggle");
  if (toggle?.offsetParent) toggle.focus();
  else document.getElementById(`view-${tab}`)?.focus();
}
