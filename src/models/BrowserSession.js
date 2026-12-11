import mongoose from "mongoose";

const browserSessionSchema = new mongoose.Schema(
  {
    openedAt: { type: Date, required: true, default: Date.now, index: true },
    closedAt: { type: Date, default: null, index: true },
  },
  { timestamps: true }
);

export const BrowserSession = mongoose.model("BrowserSession", browserSessionSchema);
