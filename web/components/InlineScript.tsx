"use client";

/**
 * A script that runs from the server's HTML before React hydrates. On the client it is
 * inert data, which keeps React from warning about rendering a script tag.
 */
export function InlineScript({ html }: { html: string }) {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
