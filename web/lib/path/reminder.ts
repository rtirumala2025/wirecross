/** A daily calendar event. The learner's own calendar does the reminding: no account, no messages from us. */

/** Returns "" unless the time is a real "HH:MM". `day` is YYYY-MM-DD and `stamp` an ISO time in UTC. */
export function reminderFile(time: string, day: string, stamp: string, url: string): string {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!match || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return "";
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//WireCross//Daily lesson//EN",
    "BEGIN:VEVENT",
    "UID:daily-lesson@wirecross",
    `DTSTAMP:${stamp.replace(/[-:]|\.\d+/g, "")}`,
    // No time zone, so it rings at this time wherever the learner is.
    `DTSTART:${day.replaceAll("-", "")}T${match[1]}${match[2]}00`,
    "DURATION:PT20M",
    "RRULE:FREQ=DAILY",
    "SUMMARY:WireCross: one lesson",
    `DESCRIPTION:Five minutes keeps your streak. ${url}`,
    `URL:${url}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "DESCRIPTION:WireCross: one lesson",
    "TRIGGER:PT0M",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
