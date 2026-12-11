import mongoose from "mongoose";
import { defaultSettings } from "../config/defaultSettings.js";

// Poori app ki ek hi settings document hoti hai (key = "main")
const settingSchema = new mongoose.Schema(
  {
    key: { type: String, default: "main", unique: true },
    portalUrl: { type: String, default: defaultSettings.portalUrl },
    ebiddingUrlParts: { type: [String], default: defaultSettings.ebiddingUrlParts },
    selectors: {
      row: { type: String, default: defaultSettings.selectors.row },
      radio: { type: String, default: defaultSettings.selectors.radio },
      bidInput: { type: String, default: defaultSettings.selectors.bidInput },
      saveButton: { type: String, default: defaultSettings.selectors.saveButton },
      messages: { type: String, default: defaultSettings.selectors.messages },
    },
    freightColumnIndex: { type: Number, default: defaultSettings.freightColumnIndex },
    autoFill: {
      enabled: { type: Boolean, default: true },
      add: { type: Number, default: 5 },
      mode: { type: String, enum: ["all", "selected"], default: "all" },
      autoSave: { type: Boolean, default: false },
    },
    rowPollMs: { type: Number, default: defaultSettings.rowPollMs },
    rowWaitMinutes: { type: Number, default: defaultSettings.rowWaitMinutes },
    slotWaitMinutes: { type: Number, default: defaultSettings.slotWaitMinutes },
    globalMaxBidCap: { type: Number, default: defaultSettings.globalMaxBidCap },
  },
  { timestamps: true }
);

export const Setting = mongoose.model("Setting", settingSchema);
