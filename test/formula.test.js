import test from "node:test";
import assert from "node:assert/strict";
import { computeThreeDigitFreightBid, computeBidAmount } from "../src/services/formula.service.js";

test("applies 3-digit freight formula when last two digits are at or below 50", () => {
  assert.equal(computeThreeDigitFreightBid(549), 539);
  assert.equal(computeThreeDigitFreightBid(250), 246);
});

test("adds one when last two digits are above 50", () => {
  assert.equal(computeThreeDigitFreightBid(578), 567);
  assert.equal(computeThreeDigitFreightBid(899), 882);
});

test("rejects freight outside the 3-digit whole-number range", () => {
  assert.throws(() => computeThreeDigitFreightBid(99), /3-digit whole freight/);
  assert.throws(() => computeThreeDigitFreightBid(1000), /3-digit whole freight/);
  assert.throws(() => computeThreeDigitFreightBid(578.5), /3-digit whole freight/);
});

test("formula mode uses the freight rule and honors caps", () => {
  assert.equal(
    computeBidAmount({ bidMode: "formula", maxBidCap: 0 }, 578, {}),
    567
  );
  assert.throws(
    () => computeBidAmount({ bidMode: "formula", maxBidCap: 560 }, 578, {}),
    /max cap/
  );
});
