import test from "node:test";
import assert from "node:assert/strict";
import { findPortalDropdownOptions } from "../src/utils/portalDropdown.js";

test("matches dropdown option by case-insensitive label or code", () => {
  const options = ["LUCKNOW 6601", "AYODHYA 6602"];

  assert.deepEqual(findPortalDropdownOptions("lucknow", options).map((item) => item.text), ["LUCKNOW 6601"]);
  assert.deepEqual(findPortalDropdownOptions("6602", options).map((item) => item.text), ["AYODHYA 6602"]);
});

test("matches underscore-separated env values to dropdown labels", () => {
  const matches = findPortalDropdownOptions("TANDA_CEMENT_WORKS", ["TANDA CEMENT WORKS"]);

  assert.deepEqual(matches.map((item) => item.text), ["TANDA CEMENT WORKS"]);
});

test("keeps ambiguous dropdown matches visible to the caller", () => {
  const matches = findPortalDropdownOptions("LUCKNOW", ["LUCKNOW 6601", "LUCKNOW HUB 6617"]);

  assert.equal(matches.length, 2);
});
