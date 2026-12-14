import { JobLog } from "../models/JobLog.js";
import { emit } from "./socket.js";

let activeBrowserSessionId = null;

export function setActiveBrowserSession(sessionId) {
  activeBrowserSessionId = sessionId ? String(sessionId) : null;
}

export function getActiveBrowserSessionId() {
  return activeBrowserSessionId;
}

// Log ek saath: console + MongoDB + live UI (socket)
export async function log(jobId, level, message) {
  const entry = {
    job: jobId || null,
    browserSession: activeBrowserSessionId,
    level,
    message,
    at: new Date(),
  };
  const tag = level.toUpperCase().padEnd(7);
  console.log(`[${entry.at.toISOString()}] ${tag} ${jobId ? `[job ${String(jobId).slice(-6)}] ` : ""}${message}`);
  emit("log", { jobId: jobId ? String(jobId) : null, browserSession: activeBrowserSessionId, level, message, at: entry.at });
  // try {
  //   await JobLog.create(entry);
  // } catch (e) {
  //   console.error("[logger] DB write failed:", e.message);
  // }
    // DB ka wait nahi, taaki automation slow na ho
  JobLog.create(entry).catch((e) => console.error("[logger] DB write failed:", e.message));
}
