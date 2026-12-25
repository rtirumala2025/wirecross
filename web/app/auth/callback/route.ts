import { NextResponse, type NextRequest } from "next/server";

/**
 * Cognito returns here after the Hosted UI. The code is redeemed in the browser, because
 * only the browser tab holds the PKCE verifier, so this route just passes the result to /login.
 */
export function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const target = new URL("/login", origin);

  const code = searchParams.get("code");
  const state = searchParams.get("state");
  if (searchParams.has("error") || !code || !state) {
    target.searchParams.set("error", searchParams.get("error") === "access_denied" ? "cancelled" : "failed");
  } else {
    target.searchParams.set("code", code);
    target.searchParams.set("state", state);
  }
  return NextResponse.redirect(target);
}
