import { describe, expect, it } from "vitest";
import {
  MOTION,
  cursorForce,
  elevation,
  normDistance,
  pulseFront,
  rippleAt,
  smoothForce,
  tileOffset,
  tileTransform,
  transformCss,
  waveAt,
} from "@/lib/github/ledger-motion";

describe("tileOffset", () => {
  it("is deterministic and bounded", () => {
    for (let c = 0; c < 53; c++) {
      for (let r = 0; r < 7; r++) {
        const o = tileOffset(c, r);
        expect(o).toBe(tileOffset(c, r));
        expect(Math.abs(o)).toBeLessThanOrEqual(MOTION.offsetRad + 1e-9);
      }
    }
  });

  it("varies between tiles", () => {
    const set = new Set(Array.from({ length: 50 }, (_, i) => tileOffset(i, i % 7).toFixed(5)));
    expect(set.size).toBeGreaterThan(40);
  });
});

describe("normDistance", () => {
  it("is 0 at the centre and 1 at a corner", () => {
    expect(normDistance(26, 3, 53, 7)).toBe(0);
    expect(normDistance(0, 0, 53, 7)).toBeCloseTo(1);
    expect(normDistance(52, 6, 53, 7)).toBeCloseTo(1);
  });

  it("is aspect-corrected: one pitch across equals one pitch down", () => {
    expect(normDistance(27, 3, 53, 7)).toBeCloseTo(normDistance(26, 4, 53, 7));
  });

  it("handles a single tile", () => {
    expect(normDistance(0, 0, 1, 1)).toBe(0);
  });
});

describe("waveAt", () => {
  it("stays within lift [0, 1] and tilt [-1, 1]", () => {
    for (let t = 0; t < 40; t += 0.37) {
      for (let d = 0; d <= 1; d += 0.1) {
        const w = waveAt(d, t, 0.1);
        expect(w.lift).toBeGreaterThanOrEqual(0);
        expect(w.lift).toBeLessThanOrEqual(1);
        expect(Math.abs(w.tilt)).toBeLessThanOrEqual(1);
      }
    }
  });

  /** The distance (sampled) where the wave is highest at time t. */
  function crest(t: number): number {
    let best = 0;
    let at = 0;
    for (let d = 0; d <= 1.0001; d += 0.01) {
      const l = waveAt(d, t, 0).lift;
      if (l > best) [best, at] = [l, d];
    }
    return at;
  }

  it("travels outward: the crest moves from the centre to the corners across one cycle", () => {
    const c = MOTION.cycleSeconds;
    const samples = [0.05, 0.25, 0.45, 0.65].map((f) => crest(f * c));
    for (let i = 1; i < samples.length; i++) expect(samples[i]!).toBeGreaterThan(samples[i - 1]!);
    expect(samples[0]!).toBeLessThan(0.15);
  });

  it("reaches the farthest corner with real strength", () => {
    let peak = 0;
    for (let t = 0; t < MOTION.cycleSeconds; t += 0.02) peak = Math.max(peak, waveAt(1, t, 0).lift);
    expect(peak).toBeGreaterThan(0.4);
  });

  it("is periodic and continuous across the cycle seam", () => {
    const c = MOTION.cycleSeconds;
    const before = waveAt(0.5, c * 3 - 0.001, 0).lift;
    const after = waveAt(0.5, c * 3 + 0.001, 0).lift;
    expect(Math.abs(before - after)).toBeLessThan(0.02);
  });

  it("pulse front starts inside the centre and ends past the corners", () => {
    expect(pulseFront(0)).toBeLessThan(0);
    expect(pulseFront(0.999)).toBeGreaterThan(1);
  });
});

describe("cursorForce", () => {
  it("is 1 at the cursor, 0 at and beyond the radius, quadratic between", () => {
    expect(cursorForce(0, 100)).toBe(1);
    expect(cursorForce(100, 100)).toBe(0);
    expect(cursorForce(250, 100)).toBe(0);
    expect(cursorForce(50, 100)).toBeCloseTo(0.25);
  });

  it("guards a zero radius", () => {
    expect(cursorForce(0, 0)).toBe(0);
  });
});

describe("smoothForce", () => {
  it("rises quickly and releases within ~600 ms", () => {
    let f = 0;
    for (let t = 0; t < 200; t += 16) f = smoothForce(f, 1, 16);
    expect(f).toBeGreaterThan(0.95);
    for (let t = 0; t < 1000; t += 16) f = smoothForce(f, 0, 16);
    expect(f).toBe(0);
    let g = 1;
    for (let t = 0; t < 600; t += 16) g = smoothForce(g, 0, 16);
    expect(g).toBeLessThan(0.06);
  });

  it("is frame-rate independent", () => {
    let a = 1;
    for (let i = 0; i < 10; i++) a = smoothForce(a, 0, 10);
    expect(a).toBeCloseTo(smoothForce(1, 0, 100), 5);
  });
});

describe("rippleAt", () => {
  it("excludes the hovered tile and dies after rippleMs", () => {
    expect(rippleAt(0, 50)).toBe(0);
    expect(rippleAt(1, MOTION.rippleMs)).toBe(0);
  });

  it("peaks near the travelling front and never exceeds rippleLiftPx", () => {
    const age = 140; // front at 2 cells
    expect(rippleAt(2, age)).toBeGreaterThan(rippleAt(5, age));
    expect(rippleAt(2, age)).toBeLessThanOrEqual(MOTION.rippleLiftPx);
  });
});

describe("tileTransform", () => {
  const rest = { lift: 0, tilt: 0 };
  const crestWave = { lift: 1, tilt: 1 };

  it("rests flat with no wave, force or ripple", () => {
    const t = tileTransform(rest, 1, 0, 1, 0);
    expect(t.lift).toBe(0);
    expect(t.rot).toBe(0);
    expect(t.scale).toBe(1);
  });

  it("stays inside the brief's bounds", () => {
    const wave = tileTransform(crestWave, 1, 0, 1, 0);
    expect(wave.lift).toBeGreaterThanOrEqual(2);
    expect(wave.lift).toBeLessThanOrEqual(4);
    expect(Math.abs(wave.rot)).toBeLessThanOrEqual(2);
    expect(wave.scale).toBeCloseTo(1.01);
    const cursor = tileTransform(rest, MOTION.waveWhileCursor, 1, -1, 0);
    expect(cursor.lift).toBeGreaterThanOrEqual(5);
    expect(cursor.lift).toBeLessThanOrEqual(7);
    expect(cursor.rot).toBeCloseTo(-3);
    expect(cursor.scale).toBeCloseTo(1.04);
  });

  it("formats a stable CSS string", () => {
    expect(transformCss({ lift: 2, rot: 1, scale: 1.01 })).toBe("translate3d(0,-2.00px,0) rotate(1.00deg) scale(1.0100)");
  });
});

describe("elevation", () => {
  it("maps lift to [0, 1] in 0.05 steps", () => {
    expect(elevation(0)).toBe(0);
    expect(elevation(-3)).toBe(0);
    expect(elevation(MOTION.fullElevationPx)).toBe(1);
    expect(elevation(100)).toBe(1);
    expect(elevation(MOTION.fullElevationPx / 2)).toBe(0.5);
  });
});
