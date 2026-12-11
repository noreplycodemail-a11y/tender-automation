import mongoose from "mongoose";

const jobLogSchema = new mongoose.Schema({
  job: { type: mongoose.Schema.Types.ObjectId, ref: "BidJob", default: null, index: true },
  browserSession: { type: mongoose.Schema.Types.ObjectId, ref: "BrowserSession", default: null, index: true },
  level: { type: String, enum: ["info", "warn", "error", "success"], default: "info" },
  message: { type: String, required: true },
  at: { type: Date, default: Date.now, index: true },
});

export const JobLog = mongoose.model("JobLog", jobLogSchema);
