import { Setting } from "../models/Setting.js";

let cache = null;

export async function getSettings() {
  if (cache) return cache;
  let doc = await Setting.findOne({ key: "main" });
  if (!doc) doc = await Setting.create({ key: "main" });
  cache = doc.toObject();
  return cache;
}

export async function updateSettings(patch) {
  const doc = (await Setting.findOne({ key: "main" })) || new Setting({ key: "main" });
  doc.set(patch);
  await doc.save();
  cache = doc.toObject();
  return cache;
}

export async function resetSettings() {
  await Setting.deleteOne({ key: "main" });
  cache = null;
  return getSettings();
}
