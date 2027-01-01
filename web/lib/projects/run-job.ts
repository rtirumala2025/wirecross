import type { Job, JobResult } from "./jobs";

const LIMIT_MS = 45_000;

/** Runs one job in its own worker and throws it away afterwards. */
export function runJobInWorker(job: Job): Promise<JobResult> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    const finish = (act: () => void) => {
      clearTimeout(timer);
      worker.terminate();
      act();
    };
    const timer = setTimeout(() => finish(() => reject(new Error("The sketch took too long to test. Look for a loop that never rests."))), LIMIT_MS);
    worker.onmessage = ({ data }: MessageEvent<{ ok: true; result: JobResult } | { ok: false; message: string }>) =>
      finish(() => (data.ok ? resolve(data.result) : reject(new Error(data.message))));
    worker.onerror = () => finish(() => reject(new Error("The test bench could not start. Reload the page and try again.")));
    worker.postMessage(job);
  });
}
