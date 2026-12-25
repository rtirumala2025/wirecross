/**
 * Cognito Hosted UI with the OIDC authorization-code flow and PKCE.
 * The app client is public (no secret). Browser APIs run only inside functions that
 * are called from event handlers or effects.
 */
import { writeSession, type AuthSession } from "@/lib/auth/session";

export interface CognitoConfig {
  /** Hosted UI base, e.g. https://prefix.auth.us-east-2.amazoncognito.com */
  domain: string;
  clientId: string;
  /** Must be an allowed callback URL on the app client. */
  redirectUri: string;
}

export class AuthError extends Error {}

const PENDING_KEY = "wirecross.auth.pending";
const SCOPES = "openid email profile";

/** Returns null until all three public values are set, so guest mode keeps working. */
export function getCognitoConfig(): CognitoConfig | null {
  const domain = process.env.NEXT_PUBLIC_COGNITO_DOMAIN?.trim();
  const clientId = process.env.NEXT_PUBLIC_COGNITO_CLIENT_ID?.trim();
  const redirectUri = process.env.NEXT_PUBLIC_COGNITO_REDIRECT_URI?.trim();
  if (!domain || !clientId || !redirectUri) return null;
  return { domain: domain.replace(/\/+$/, ""), clientId, redirectUri };
}

interface PendingSignIn {
  verifier: string;
  state: string;
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function randomToken(byteLength: number): string {
  return base64UrlEncode(crypto.getRandomValues(new Uint8Array(byteLength)));
}

async function codeChallengeFor(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return base64UrlEncode(new Uint8Array(digest));
}

/** Stores the PKCE verifier and state for this tab, then sends the browser to Cognito. */
export async function beginSignIn(config: CognitoConfig, identityProvider?: "Google"): Promise<void> {
  const verifier = randomToken(32);
  const state = randomToken(16);
  const pending: PendingSignIn = { verifier, state };
  window.sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending));

  const params = new URLSearchParams({
    response_type: "code",
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    scope: SCOPES,
    state,
    code_challenge: await codeChallengeFor(verifier),
    code_challenge_method: "S256",
  });
  if (identityProvider) params.set("identity_provider", identityProvider);
  // Cross-origin hand-off to the Cognito Hosted UI. An absolute external URL, so the
  // Next.js router is not involved and the lint rule about internal routes does not apply.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign(`${config.domain}/oauth2/authorize?${params.toString()}`);
}

function takePendingSignIn(): PendingSignIn | null {
  const raw = window.sessionStorage.getItem(PENDING_KEY);
  window.sessionStorage.removeItem(PENDING_KEY); // one use only
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;
    const { verifier, state } = parsed as Record<string, unknown>;
    return typeof verifier === "string" && typeof state === "string" ? { verifier, state } : null;
  } catch {
    return null;
  }
}

function decodeJwtClaims(jwt: string): Record<string, unknown> {
  const payload = jwt.split(".")[1];
  if (!payload) throw new AuthError("Malformed ID token.");
  const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
  const bytes = Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
  const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
  if (typeof parsed !== "object" || parsed === null) throw new AuthError("Malformed ID token.");
  return parsed as Record<string, unknown>;
}

const claim = (claims: Record<string, unknown>, key: string): string => {
  const value = claims[key];
  return typeof value === "string" ? value.trim() : "";
};

/**
 * With email sign-up, `cognito:username` is a random UUID, so the part of the email before
 * the @ is the readable choice. It is also the only part the API stores.
 */
function pickHandle(claims: Record<string, unknown>): string {
  const handle =
    claim(claims, "preferred_username") || claim(claims, "name") || claim(claims, "email").split("@")[0];
  return handle.slice(0, 64) || "Signed in";
}

/**
 * Exchanges the one-time code for tokens (PKCE, no secret) and stores the session.
 * The claims are read only for display; the API verifies the token itself.
 */
export async function completeSignIn(config: CognitoConfig, code: string, state: string): Promise<AuthSession> {
  const pending = takePendingSignIn();
  if (!pending || pending.state !== state) {
    throw new AuthError("Sign-in state did not match. Please try again.");
  }

  const response = await fetch(`${config.domain}/oauth2/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: config.clientId,
      code,
      redirect_uri: config.redirectUri,
      code_verifier: pending.verifier,
    }),
  });
  if (!response.ok) throw new AuthError(`Token exchange failed (${response.status}).`);

  const tokens: unknown = await response.json();
  if (typeof tokens !== "object" || tokens === null) throw new AuthError("Unexpected token response.");
  const { id_token: idToken, expires_in: expiresIn } = tokens as Record<string, unknown>;
  if (typeof idToken !== "string" || typeof expiresIn !== "number") {
    throw new AuthError("Unexpected token response.");
  }

  const claims = decodeJwtClaims(idToken);
  if (claims.aud !== config.clientId || typeof claims.sub !== "string") {
    throw new AuthError("ID token does not match this app.");
  }

  const session: AuthSession = {
    idToken,
    sub: claims.sub,
    handle: pickHandle(claims),
    email: claim(claims, "email") || undefined,
    expiresAt: Date.now() + expiresIn * 1000,
  };
  writeSession(session);
  return session;
}

/** Ends the Hosted UI session and returns the browser to the home page. */
export function signOutUrl(config: CognitoConfig): string {
  const logoutUri = `${new URL(config.redirectUri).origin}/`;
  const params = new URLSearchParams({ client_id: config.clientId, logout_uri: logoutUri });
  return `${config.domain}/logout?${params.toString()}`;
}
