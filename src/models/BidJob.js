import mongoose from "mongoose";

export const JOB_STATUS = [
  "queued", // queue me hai
  "running", // automation isko chala raha hai
  "filled", // amount fill ho gaya, Save manually karna hai (autoSubmit off)
  "submitted", // portal confirmed
  "unverified", // Save clicked, no clear reply
  "failed",
  "cancelled",
];

const bidJobSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },

    // Tender ko pehchanne ka unique data (row ke kisi cell me ye text milna chahiye)
    matchValue: { type: String, required: true, trim: true },
    matchColumn: { type: Number, default: null }, // null = kisi bhi column me dhundo
    matchType: { type: String, enum: ["exact", "contains"], default: "exact" },

    // Bid amount kaise nikalna hai
    bidMode: { type: String, enum: ["fixed", "formula"], default: "fixed" },
    fixedAmount: { type: Number, default: null },
    multiplier: { type: Number, default: 1 }, // formula: freight * multiplier + addAmount
    addAmount: { type: Number, default: 0 },
    minBid: { type: Number, default: 0 },
    maxBidCap: { type: Number, default: 0 }, // 0 = job level cap nahi

    autoSubmit: { type: Boolean, default: true }, // true = Save button enable hote hi click

    status: { type: String, enum: JOB_STATUS, default: "queued", index: true },
    phase: { type: String, default: "" }, // human readable current step

    result: {
      rowId: String,
      freight: Number,
      bidAmount: Number,
      slotDetectedAt: Date,
      filledAt: Date,
      clickedAt: Date,
      slotToClickMs: Number, // slot khulne se Save click tak kitne ms
      portalMessage: String,
      screenshot: String,
    },
    error: { type: String, default: "" },
    startedAt: Date,
    finishedAt: Date,
  },
  { timestamps: true }
);

export const BidJob = mongoose.model("BidJob", bidJobSchema);
