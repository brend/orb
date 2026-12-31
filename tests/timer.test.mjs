import assert from "node:assert/strict";
import test from "node:test";
import { Timer } from "../dist/index.js";
import { ChargePool } from "../dist/core/ChargePool.js";

test("Timer preserves the remaining fraction when its interval changes", () => {
  const timer = new Timer(8);
  timer.advance(2);
  assert.equal(timer.isOver, false);
  assert.equal(timer.remainingFraction, 0.75);

  timer.setInterval(4);
  assert.equal(timer.remaining, 3);
  timer.advance(5);
  assert.equal(timer.isOver, true);
  assert.equal(timer.remainingFraction, 0);

  timer.reset();
  assert.equal(timer.remaining, 4);
  assert.equal(timer.remainingFraction, 1);
  assert.equal(timer.isOver, false);
  timer.complete();
  assert.equal(timer.remaining, 0);
  assert.equal(timer.isOver, true);
});

test("Timer rejects invalid intervals without changing an active countdown", () => {
  const timer = new Timer(4);
  timer.advance(1);
  for (const interval of [0, -1, NaN, Infinity]) {
    assert.throws(() => new Timer(interval), /interval must be positive/);
    assert.throws(
      () => timer.setInterval(interval),
      /interval must be positive/,
    );
    assert.equal(timer.interval, 4);
    assert.equal(timer.remaining, 3);
  }
});

test("ChargePool carries recharge progress across spends and restores multiple charges", () => {
  const pool = new ChargePool(3, 4);
  pool.advance(12);
  assert.equal(pool.available, 3);
  assert.equal(pool.spend(), true);
  pool.advance(3);
  assert.equal(pool.spend(), true);
  assert.equal(pool.spend(), true);
  assert.equal(pool.spend(), false);
  pool.advance(5);
  assert.equal(pool.available, 2);
  pool.advance(5);
  assert.equal(pool.available, 3);
  assert.equal(pool.timer.remaining, 4);
});

test("ChargePool spends bonuses first and grants a charge with each added slot", () => {
  const pool = new ChargePool(1, 4);
  pool.bonus = 1;
  assert.equal(pool.available, 2);
  assert.equal(pool.spend(), true);
  assert.equal(pool.bonus, 0);
  assert.equal(pool.charges, 1);
  assert.equal(pool.spend(), true);
  pool.addSlot();
  assert.equal(pool.capacity, 2);
  assert.equal(pool.available, 1);
});
