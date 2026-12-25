"use client";

import { TriangleAlert } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { getCognitoConfig, signOutUrl } from "@/lib/auth/cognito";
import { markAccountDeleted } from "@/lib/auth/deleted-notice";
import type { AuthSession } from "@/lib/auth/session";
import { cloudSyncAvailable, deleteAccount } from "@/lib/storage/progress-store";

const WORD = "DELETE";

export function DeleteAccount({ session }: { session: AuthSession }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const config = getCognitoConfig();
    if (!config || typed !== WORD || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await deleteAccount(session);
      markAccountDeleted();
      // Also ends the sign-in page's own session, then returns to the home page.
      window.location.assign(signOutUrl(config));
    } catch {
      setBusy(false);
      setFailed(true);
    }
  }

  return (
    <section aria-labelledby="danger-title" className="rounded-lg border border-warning bg-panel p-4">
      <h2 id="danger-title" className="flex items-center gap-2 text-[15px] font-semibold">
        <TriangleAlert className="size-4 text-warning" aria-hidden />
        Danger zone
      </h2>
      <p className="mt-2 text-[13px] leading-5 text-muted">
        Deleting your account removes your sign-in, profile, lab progress, XP and streak. It cannot be undone.
      </p>
      {cloudSyncAvailable() ? (
        <button
          type="button"
          onClick={() => dialog.current?.showModal()}
          className="mt-3 h-10 rounded-lg border border-warning px-4 text-[13px] font-semibold text-warning hover:bg-elevated"
        >
          Delete Account
        </button>
      ) : (
        <p className="mt-3 text-[13px]">
          Deletion is unavailable in this build. Ask for it through the contact on the privacy page.
        </p>
      )}

      <dialog
        ref={dialog}
        aria-labelledby="delete-title"
        onClose={() => {
          setTyped("");
          setFailed(false);
        }}
        className="m-auto w-[min(24rem,calc(100%-2rem))] rounded-lg border border-line-hover bg-panel p-5 text-fg backdrop:bg-canvas/80"
      >
        <form onSubmit={submit} className="flex flex-col gap-3">
          <h2 id="delete-title" className="text-[18px] font-semibold">
            Delete your account?
          </h2>
          <p className="text-[13px] leading-5 text-muted">
            This removes your account and all cloud progress, and clears the copy saved in this browser.
          </p>
          <label htmlFor="confirm-delete" className="text-[13px] font-medium">
            Type <span className="font-mono">{WORD}</span> to confirm
          </label>
          <input
            id="confirm-delete"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            className="h-10 rounded-md border border-line-hover bg-terminal px-3 font-mono text-[13px]"
          />
          {failed && (
            <p role="alert" className="text-[13px] text-warning">
              We could not finish deleting your account. Please try again.
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              disabled={busy}
              className="h-10 rounded-lg px-4 text-[13px] font-medium text-muted hover:text-fg disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={typed !== WORD || busy}
              className="h-10 rounded-lg border border-warning px-4 text-[13px] font-semibold text-warning disabled:opacity-50"
            >
              {busy ? "Deleting…" : "Delete forever"}
            </button>
          </div>
        </form>
      </dialog>
    </section>
  );
}
