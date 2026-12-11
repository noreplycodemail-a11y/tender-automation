import { EventEmitter } from "node:events";
import { BidJob } from "../models/BidJob.js";
import { getSettings } from "./settings.service.js";
import * as browser from "./browser.service.js";
import { runJob, CancelledError } from "./bidding.service.js";
import { log } from "./logger.service.js";
import { emit } from "./socket.js";
import { sleep } from "../utils/sleep.js";

/**
 * Queue runner. Ek time pe sirf ek job chalta hai (ek slot = ek bid).
 * Start dabane par queue ke jobs (purane pehle) ek-ek karke chalte hain;
 * queue khali ho to naye job ka wait karta rehta hai jab tak Stop na ho.
 */
class AutomationManager extends EventEmitter {
  constructor() {
    super();
    this.running = false;
    this.loopPromise = null;
    this.currentJobId = null;
    this.cancelCurrent = false;
  }

  snapshot() {
    return { running: this.running, currentJobId: this.currentJobId };
  }

  broadcast() {
    emit("automation", this.snapshot());
  }

  async init() {
    // Server crash/restart me adhoora reh gaye jobs ko fail mark karo
    const res = await BidJob.updateMany(
      { status: "running" },
      { status: "failed", error: "Interrupted by server restart", finishedAt: new Date() }
    );
    if (res.modifiedCount) await log(null, "warn", `${res.modifiedCount} interrupted bid(s) marked failed`);
  }

  async start() {
    if (this.running) return;
    const settings = await getSettings();
    if (!browser.isOpen()) throw new Error("Open the browser and log in first");
    if (!browser.getEbiddingPage(settings)) throw new Error("Open the E-Bidding page in the browser");
    this.running = true;
    this.broadcast();
    await log(null, "success", "Bot started");
    this.loopPromise = this.loop().finally(() => {
      this.running = false;
      this.currentJobId = null;
      this.broadcast();
    });
  }

  async stop() {
    if (!this.running) return;
    this.running = false;
    this.cancelCurrent = true;
    this.broadcast();
    await log(null, "warn", "Stop requested");
    await this.loopPromise?.catch(() => {});
    this.cancelCurrent = false;
  }

  async loop() {
    while (this.running) {
      const job = await BidJob.findOneAndUpdate(
        { status: "queued" },
        { status: "running", phase: "Starting", startedAt: new Date(), error: "" },
        { sort: { createdAt: 1 }, new: true }
      );
      if (!job) {
        await sleep(1500);
        continue;
      }
      await this.execute(job);
    }
  }

  async setJob(job, patch) {
    Object.assign(job, patch);
    await BidJob.updateOne({ _id: job._id }, patch);
    emit("job", { id: String(job._id), status: job.status, phase: job.phase, error: job.error });
  }

  async execute(job) {
    this.currentJobId = String(job._id);
    this.cancelCurrent = false;
    this.broadcast();
    emit("job", { id: String(job._id), status: "running", phase: "Starting" });
    await log(job._id, "info", `Started order ${job.name}`);

    const reporter = {
      log: (level, msg) => log(job._id, level, msg),
      phase: (phase) => this.setJob(job, { phase }),
    };

    try {
      const settings = await getSettings();
      const page = browser.getEbiddingPage(settings);
      if (!page) throw new Error("E-Bidding tab was closed");

      const { finalStatus, ...result } = await runJob({
        job: job.toObject(),
        settings,
        page,
        reporter,
        isCancelled: () => this.cancelCurrent || !this.running,
      });
      await this.setJob(job, {
        status: finalStatus,
        phase: { submitted: "Confirmed by portal", unverified: "Check on portal", filled: "Filled, press Save yourself" }[finalStatus],
        result,
        finishedAt: new Date(),
      });
      await log(job._id, "success", `Finished: ${finalStatus}`);
    } catch (e) {
      const cancelled = e instanceof CancelledError;
      await this.setJob(job, {
        status: cancelled ? "cancelled" : "failed",
        phase: cancelled ? "Cancelled" : "Failed",
        error: cancelled ? "" : e.message,
        finishedAt: new Date(),
      });
      await log(job._id, cancelled ? "warn" : "error", cancelled ? "Cancelled" : `Failed: ${e.message}`);
    } finally {
      this.currentJobId = null;
      this.broadcast();
    }
  }
}

export const automation = new AutomationManager();
