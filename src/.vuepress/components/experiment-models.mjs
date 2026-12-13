// Unit step of ωₙ² / (s² + 2ζωₙs + ωₙ²), for positive ζ and ωₙ.
export function secondOrder(zeta, wn) {
  const a = zeta * wn;
  const b = wn * Math.sqrt(Math.abs(1 - zeta * zeta));
  const oscillates = zeta < 1;
  const poles = oscillates
    ? [{ re: -a, im: b }, { re: -a, im: -b }]
    : [{ re: -a + b, im: 0 }, { re: -a - b, im: 0 }];

  function response(t) {
    if (oscillates) {
      return 1 - Math.exp(-a * t) * (Math.cos(b * t) + (a / b) * Math.sin(b * t));
    }
    if (zeta === 1) return 1 - Math.exp(-a * t) * (1 + a * t);
    return 1 - ((a + b) * Math.exp((-a + b) * t) - (a - b) * Math.exp((-a - b) * t)) / (2 * b);
  }

  // The last extremum outside ±2% brackets the last crossing with its
  // successor. This also works for responses longer than the visible plot.
  const peakTime = oscillates ? Math.PI / b : null;
  let left = 0;
  let right = 1 / wn;
  if (peakTime) {
    const last = Math.ceil(Math.log(50) / (a * peakTime)) - 1;
    left = last * peakTime;
    right = left + peakTime;
  } else {
    while (response(right) < 0.98) right *= 2;
  }
  for (let i = 0; i < 40; i++) {
    const t = (left + right) / 2;
    if (Math.abs(response(t) - 1) > 0.02) left = t;
    else right = t;
  }
  return {
    poles, response, peakTime,
    overshoot: peakTime ? Math.exp(-a * peakTime) : 0,
    settlingTime: right,
  };
}

// N is the highest odd harmonic. The reference square wave jumps from −1 to +1.
export function squareWave(order) {
  const spectrum = Array.from({ length: (order + 1) / 2 }, (_, i) => {
    const k = 2 * i + 1;
    return { k, amplitude: 4 / (Math.PI * k) };
  });
  const response = (phase) => spectrum.reduce(
    (sum, { k, amplitude }) => sum + amplitude * Math.sin(k * phase), 0,
  );
  const peakPhase = Math.PI / (order + 1);
  return {
    spectrum, response, peakPhase,
    overshoot: (response(peakPhase) - 1) / 2,
    power: spectrum.reduce((sum, { amplitude }) => sum + amplitude ** 2 / 2, 0),
  };
}
