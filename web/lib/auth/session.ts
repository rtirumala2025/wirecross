/** A signed-in browser session. Holds the ID token the API checks; no access or refresh token. */
export interface AuthSession {
  idToken: string;
  /** Cognito user id (UUID). Display only: the API takes identity from the verified token. */
  sub: string;
  handle: string;
  /** Shown on the account page. */
  email?: string;
  /** Epoch milliseconds. */
  expiresAt: number;
}

/** Dispatched on window whenever this tab writes or removes the session. */
export const AUTH_CHANGE_EVENT = "wirecross:auth-change";

const SESSION_KEY = "wirecross.auth.session";
/** Set while a session ended on its own, so the UI can ask for a new sign-in. */
const EXPIRED_KEY = "wirecross.auth.expired";

const isAuthSession = (value: unknown): value is AuthSession => {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.idToken === "string" &&
    typeof v.sub === "string" &&
    typeof v.handle === "string" &&
    typeof v.expiresAt === "number"
  );
};

/** Call from effects or event handlers only, never during render. */
export function readSession(): AuthSession | null {
  if (typeof window === "undefined") return null;
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? "null");
    if (!isAuthSession(parsed)) return null;
    if (parsed.expiresAt <= Date.now()) {
      // Expired: drop it quietly so the next read sees a clean signed-out state.
      window.localStorage.removeItem(SESSION_KEY);
      window.localStorage.setItem(EXPIRED_KEY, "1");
      return null;
    }
    return parsed;
  } catch {
    // Storage blocked or value corrupt: treat as signed out.
    return null;
  }
}

export function sessionExpired(): boolean {
  try {
    return window.localStorage.getItem(EXPIRED_KEY) !== null;
  } catch {
    return false;
  }
}

export function writeSession(session: AuthSession): void {
  try {
    window.localStorage.removeItem(EXPIRED_KEY);
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Storage full or blocked: the user stays signed out after a reload.
  }
  window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
}

function clearSession(expired: boolean): void {
  try {
    window.localStorage.removeItem(SESSION_KEY);
    if (expired) window.localStorage.setItem(EXPIRED_KEY, "1");
    else window.localStorage.removeItem(EXPIRED_KEY);
  } catch {
    // Nothing to remove if storage is blocked.
  }
  window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
}

/** Signing out on purpose. */
export const removeSession = () => clearSession(false);

/** The API no longer accepts the token. Progress stays in this browser. */
export const expireSession = () => clearSession(true);
