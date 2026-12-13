import assert from "node:assert/strict";
import test from "node:test";
import { secondOrder, squareWave } from "../src/.vuepress/components/experiment-models.mjs";

test("step response, poles and final 2% crossing agree across damping regimes", () => {
  for (const zeta of [0.2, 0.45, 0.78, 0.99, 1, 1.01, 1.25]) {
    const { response, poles, settlingTime, peakTime, overshoot } = secondOrder(zeta, 3);
    assert.ok(Math.abs(response(0)) < 1e-10);
    assert.ok(Math.abs(poles[0].re * poles[1].re - poles[0].im * poles[1].im - 9) < 1e-10);
    if (zeta < 1) assert.ok(Math.abs(response(peakTime) - 1 - overshoot) < 1e-10);
    else assert.equal(peakTime, null);
    assert.ok(Math.abs(response(settlingTime - 0.00001) - 1) > 0.02);
    for (let t = settlingTime; t < 20; t += 0.01) {
      assert.ok(Math.abs(response(t) - 1) <= 0.020000001);
    }
  }
});

test("square-wave order counts harmonics by frequency and overshoot by jump size", () => {
  const fundamental = squareWave(1);
  assert.equal(fundamental.response(Math.PI / 2), 4 / Math.PI);
  const wave = squareWave(15);
  assert.deepEqual(wave.spectrum.map(({ k }) => k), [1, 3, 5, 7, 9, 11, 13, 15]);
  assert.ok(wave.overshoot > 0.089 && wave.overshoot < 0.091);
  assert.ok(wave.power > 0.97 && wave.power < 1);
  assert.equal(wave.response(0), 0);
});
