import { runJob, type Job } from "./jobs";

self.onmessage = async ({ data }: MessageEvent<Job>) => {
  try {
    self.postMessage({ ok: true, result: await runJob(data) });
  } catch (error) {
    self.postMessage({ ok: false, message: String(error) });
  }
};
