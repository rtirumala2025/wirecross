"use client";

import { CalendarPlus } from "lucide-react";
import { useState } from "react";
import { reminderFile } from "@/lib/path/reminder";
import { SITE_URL } from "@/lib/site";
import { localDay } from "@/lib/storage/progress-store";

function download(time: string) {
  const text = reminderFile(time, localDay(), new Date().toISOString(), `${SITE_URL}/path`);
  if (!text) return false;
  const url = URL.createObjectURL(new Blob([text], { type: "text/calendar" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "wirecross-reminder.ics";
  link.click();
  // Some browsers read the address only after the click returns.
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}

export function Reminder() {
  const [time, setTime] = useState("18:00");
  const [message, setMessage] = useState("");
  return (
    <section id="reminder" aria-labelledby="reminder-title" className="mt-4 scroll-mt-20 rounded-lg border border-line bg-panel p-4">
      <h2 id="reminder-title" className="text-[15px] font-semibold">
        A daily reminder
      </h2>
      <p className="mt-1 text-[13px] leading-5 text-muted">Add a repeating event to your own calendar. We never send you anything, and you can delete it there.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <label className="flex min-h-11 items-center gap-2 text-[13px] font-medium">
          Time
          <input type="time" value={time} onChange={(event) => setTime(event.target.value)} className="h-11 rounded-md border border-line-hover bg-canvas px-2 text-[13px]" />
        </label>
        <button
          type="button"
          onClick={() => setMessage(download(time) ? "Saved. Open the file to add it to your calendar." : "Choose a time first.")}
          className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-line-hover px-4 text-[13px] font-semibold hover:border-muted"
        >
          <CalendarPlus className="size-4" aria-hidden />
          Get the reminder
        </button>
      </div>
      <p aria-live="polite" className="mt-2 text-[13px] leading-5 text-muted empty:mt-0">
        {message}
      </p>
    </section>
  );
}
