/** Sharing and submitting. Nothing is sent from here: both end in something the author sends. */
import { SITE_URL } from "@/lib/site";
import { pack } from "@/lib/workshop/link";
import { KINDS, type Challenge } from "./types";

export const REPO = "https://github.com/rtirumala2025/wirecross";
/** GitHub refuses much longer addresses. */
const MAX_URL = 7500;

export const playPath = async (challenge: Challenge) => `/challenges/play#c=${await pack(challenge)}`;

/** A filled-in GitHub issue that the author still has to post. `pasteLink` means the challenge did not fit. */
export async function submission(challenge: Challenge): Promise<{ url: string; pasteLink: boolean }> {
  const link = `${SITE_URL}${await playPath(challenge)}`;
  const build = (body: string) =>
    `${REPO}/issues/new?${new URLSearchParams({ title: `Challenge: ${challenge.title}`, body: `${body}\n\nType: ${KINDS[challenge.kind].label}\nI made this myself, and it can be published on WireCross under the nickname "${challenge.author || "Anonymous"}".` })}`;
  const url = build(link);
  return url.length <= MAX_URL ? { url, pasteLink: false } : { url: build("(Paste your challenge link here. It has been copied for you.)"), pasteLink: true };
}
