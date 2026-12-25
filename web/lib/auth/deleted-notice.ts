/** Carries "your account was deleted" across the sign-out redirect, in this tab only. */
const KEY = "wirecross.account.deleted";

let pending: boolean | undefined;

export function markAccountDeleted(): void {
  try {
    window.sessionStorage.setItem(KEY, "1");
  } catch {
    // Without storage the banner is simply not shown.
  }
}

/** Read once per page load, so a reload does not repeat the message. */
export function takeDeletedNotice(): boolean {
  if (pending === undefined) {
    try {
      pending = window.sessionStorage.getItem(KEY) !== null;
      window.sessionStorage.removeItem(KEY);
    } catch {
      pending = false;
    }
  }
  return pending;
}
