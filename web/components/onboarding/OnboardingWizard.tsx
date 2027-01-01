"use client";

import { getCognitoConfig } from "@/lib/auth/cognito";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { TRACKS } from "@/lib/curriculum/units";
import type { Profile } from "@/lib/engine/types";
import { saveProfile, useProgress, useProgressSync } from "@/lib/storage/progress-store";

interface Step {
  key: keyof Profile;
  /** Short name, used on the account page. */
  label: string;
  title: string;
  options: { value: string; label: string; note: string }[];
}

export const STEPS: Step[] = [
  {
    key: "skillLevel",
    label: "Skill level",
    title: "How much have you done before?",
    options: [
      { value: "beginner", label: "Total Beginner", note: "Start at Unit 1, lab 1." },
      { value: "basics", label: "Know the Basics", note: "Start at Unit 1 and move quickly." },
      { value: "vet", label: "CTF & Hardware Vet", note: getCognitoConfig() ? "All of Unit 1 opens at once. So does Unit 2 when you sign in." : "Units 1 and 2 open so you can test out." },
    ],
  },
  {
    key: "focusTrack",
    label: "Focus track",
    title: "What do you want to focus on?",
    options: [
      ...TRACKS.map((track) => ({ value: track.id, label: track.label, note: "Highlighted on your map." })),
      { value: "all", label: "All Tracks", note: "The whole curriculum." },
    ],
  },
  {
    key: "hardwareSetup",
    label: "Hardware",
    title: "What hardware do you have?",
    options: [
      { value: "browser", label: "Browser Sim Only", note: "Every lab runs here." },
      { value: "arduino", label: "Arduino Uno", note: "Live hardware mode is not wired yet." },
      { value: "raspberry-pi", label: "Raspberry Pi 3B+", note: "Live hardware mode is not wired yet." },
      { value: "mac-mini", label: "Mac mini", note: "Live hardware mode is not wired yet." },
    ],
  },
];

function Steps({ initial }: { initial: Partial<Profile> }) {
  const router = useRouter();
  const { syncProfile } = useProgressSync();
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Partial<Record<keyof Profile, string>>>(initial);
  const step = STEPS[index];
  const last = index === STEPS.length - 1;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!answers[step.key]) return;
    if (!last) return setIndex(index + 1);
    saveProfile(answers as Profile);
    syncProfile();
    router.push("/path");
  }

  return (
    <form onSubmit={submit} className="rounded-lg border border-line bg-panel p-5">
      <p className="text-xs text-muted tabular-nums">
        Step {index + 1} of {STEPS.length}
      </p>
      <div className="mt-2 flex gap-1.5" aria-hidden>
        {STEPS.map((item, i) => (
          <span key={item.key} className={`h-1 flex-1 rounded-full ${i <= index ? "bg-copper" : "bg-elevated"}`} />
        ))}
      </div>

      <fieldset key={step.key} className="panel-enter mt-5">
        <legend
          // Each new step takes focus; the first leaves it where the page put it.
          ref={(node) => {
            if (index > 0) node?.focus();
          }}
          tabIndex={-1}
          className="text-[18px] font-semibold"
        >
          {step.title}
        </legend>
        <div className="mt-3 divide-y divide-line overflow-hidden rounded-lg border border-line">
          {step.options.map((option) => (
            <label
              key={option.value}
              className="flex cursor-pointer items-start gap-3 border-l-2 border-l-transparent p-3 hover:bg-elevated has-checked:border-l-copper has-checked:bg-elevated"
            >
              <input
                type="radio"
                name={step.key}
                value={option.value}
                checked={answers[step.key] === option.value}
                onChange={() => setAnswers({ ...answers, [step.key]: option.value })}
                className="mt-1 accent-copper"
              />
              <span>
                <span className="block text-[15px] font-medium">{option.label}</span>
                <span className="block text-[13px] text-muted">{option.note}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="mt-5 flex justify-between gap-2">
        <button
          type="button"
          onClick={() => (index === 0 ? router.push("/path") : setIndex(index - 1))}
          className="h-10 rounded-lg px-4 text-[13px] font-medium text-muted hover:text-fg"
        >
          {index === 0 ? "Skip" : "Back"}
        </button>
        <button
          type="submit"
          disabled={!answers[step.key]}
          className="h-10 rounded-lg bg-copper px-5 text-[13px] font-semibold text-canvas enabled:hover:bg-copper-hover disabled:bg-elevated disabled:text-muted"
        >
          {last ? "Open my path" : "Continue"}
        </button>
      </div>
    </form>
  );
}

export function OnboardingWizard() {
  const { hydrated, progress } = useProgress();
  if (!hydrated) return <p className="py-16 text-center text-[13px] text-muted">Loading…</p>;
  // Mounted after hydration, so a redo starts from the saved answers.
  return <Steps initial={progress.profile ?? {}} />;
}
