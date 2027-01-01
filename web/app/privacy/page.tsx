import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { getCognitoConfig } from "@/lib/auth/cognito";

export const metadata: Metadata = {
  title: "Privacy · WireCross",
  description: "What WireCross stores, where it is kept and how to delete it.",
  alternates: { canonical: "/privacy" },
};

const REPO = "https://github.com/rtirumala2025/wirecross";
const accountsAvailable = getCognitoConfig() !== null;

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="py-6">
      <h2 id={id} className="text-[18px] font-semibold">
        {title}
      </h2>
      <div className="mt-2 flex flex-col gap-3 text-[15px] leading-[22px] [&_ul]:flex [&_ul]:list-disc [&_ul]:flex-col [&_ul]:gap-1 [&_ul]:pl-5">
        {children}
      </div>
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <div className="min-h-dvh">
      <SiteHeader />
      <main className="mx-auto max-w-2xl px-4 py-8">
        <h1 className="text-[28px] font-semibold tracking-tight">Privacy</h1>
        <p className="mt-2 text-[13px] text-muted">
          Last updated <time dateTime="2027-01-01">1 January 2027</time>
        </p>
        <p className="mt-4 text-[15px] leading-[22px]">
          You can use WireCross without an account. It has no ads, no analytics and no tracking scripts.
          {!accountsAvailable && " Accounts are not turned on yet; the account sections describe what happens once they are."}
        </p>

        <div className="mt-6 divide-y divide-line border-t border-line">
          <Section id="guests" title="If you use it as a guest">
            <p>
              Your lab progress, code, drill answers, review dates, onboarding answers, streak and light or dark theme are saved in your
              browser&apos;s local storage. They are not sent to us. Clearing your browser&apos;s site data
              removes them. You can save a copy as a file on the <Link href="/account#backup" className="underline">account page</Link>. That file stays with you.
              Pages you open are also kept there, so that they work without a connection.
            </p>
            <p>
              The site is hosted by Vercel, which, like any web host, keeps standard request logs such as IP
              address, browser and the pages requested.
            </p>
          </Section>

          <Section id="accounts" title="If you sign in">
            <p>
              Sign-in is handled by AWS Cognito and progress is kept in an AWS Aurora DSQL database, both in
              the <span className="font-mono text-[13px]">us-east-2</span> (Ohio) region. We store:
            </p>
            <ul>
              <li>your email address, and a password that Cognito keeps only in protected form</li>
              <li>a random account ID and a handle (from your name or the start of your email)</li>
              <li>your onboarding placement: skill level, focus track and hardware setup</li>
              <li>for each lab: status, attempts, coach tier used, XP, dates and the patch code that passed</li>
              <li>your total XP, streak and when you were last active</li>
            </ul>
            <p>
              Your browser also keeps a sign-in token, which expires after about an hour, and the sign-in page
              sets its own cookies. The local copy of your progress stays in the browser after you sign out.
              Drill answers and review dates stay in the browser even when you are signed in.
              So do the boards and challenges you make. A shared one travels inside its link, in a part that is never sent to us.
              Submitting a challenge for review opens a public GitHub form, which you post yourself.
              AWS keeps service logs, which can include errors from requests you make.
            </p>
          </Section>

          <Section id="google" title="Google Sign-In">
            <p>
              If you choose “Continue with Google”, we ask Google only for your basic profile and email address,
              and use them only to sign you in. We keep your email address and the identifier Google gives your
              account. We never sell or share them.
            </p>
          </Section>

          <Section id="sharing" title="Who else sees it">
            <p>
              We do not sell or share your data. It is processed only by the services that run the site: Vercel,
              AWS and, if you use it, Google.
            </p>
          </Section>

          <Section id="delete" title="Deleting your account">
            <p>
              You can delete your account at any time on the{" "}
              <Link href="/account" className="text-fg underline">
                Account page
              </Link>
              : choose Delete Account and confirm. This removes your sign-in, profile and all cloud progress,
              and clears the progress saved in that browser.
            </p>
            <p>
              We keep the random account ID and the time of deletion, with nothing else, so that a device still
              signed in cannot recreate your records. It stops having any effect after 24 hours and is removed
              in a later clean-up.
            </p>
          </Section>

          <Section id="contact" title="Contact">
            <p>
              The source code and the place to ask questions are on{" "}
              <a href={REPO} target="_blank" rel="noopener noreferrer" className="text-fg underline">
                GitHub
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
              . Issues there are public, so do not include personal details.
            </p>
          </Section>
        </div>
      </main>
    </div>
  );
}
