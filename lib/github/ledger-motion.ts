/**
 * TASK-367 — The Builder's Ledger: the pure motion maths behind the paper heatmap.
 *
 * No DOM, no clock: the rAF engine in `LedgerGrid.tsx` feeds time and positions in and writes the
 * resulting transform out. Keeping it pure keeps it unit-tested and deterministic (the same tile
 * always gets the same offset, so a re-render or theme change never reshuffles the wave).
 *
 * Units: positions are in grid pitches (one tile + gap = 1), so the wave is aspect-corrected for
 * free — a 53×7 grid's radial wave is a circle, not an ellipse stretched to the box.
 */

export const MOTION = {
  /** One pulse's trip from the centre to past the farthest corner, in seconds (brief: 7–9 s). */
  cycleSeconds: 8,
  /** Half-width of the travelling ring, in normalised distance (0 = centre, 1 = farthest corner). */
  pulseWidth: 0.16,
  /** The weaker echo that trails the main pulse: half a cycle behind, at this strength. */
  secondaryPhase: 0.5,
  secondaryStrength: 0.4,
  /** Gentle radial falloff: the ring keeps this share of its strength when it reaches a corner. */
  edgeStrength: 0.7,
  /** The slow breath that swells and settles the whole wave. */
  envelopeSeconds: 23,
  waveLiftPx: 3,
  waveRotDeg: 1.5,
  waveScale: 0.01,
  /** Wave strength while the cursor is over the grid (the field takes over, the wave keeps going). */
  waveWhileCursor: 0.45,
  /** Wave strength on touch / coarse pointers: present, restrained. */
  waveOnTouch: 0.6,
  cursorRadiusPx: 110,
  cursorLiftPx: 6,
  cursorRotDeg: 3,
  cursorScale: 0.04,
  /** Time constant of the field's release; ~3τ ≈ 600 ms until a tile is back at rest. */
  releaseTauMs: 200,
  /** Time constant of the field's attack (fast, but not a snap). */
  attackTauMs: 60,
  rippleLiftPx: 1,
  rippleMs: 400,
  /** Cells per millisecond the hover ripple travels outward. */
  rippleSpeed: 1 / 70,
  /** Per-tile phase jitter, radians (±). */
  offsetRad: 0.15,
  /** The lift (px) that maps to full shadow depth (elevation 1). */
  fullElevationPx: 9,
} as const;

/** Deterministic per-tile phase offset in [-offsetRad, offsetRad] (integer hash, no Math.random). */
export function tileOffset(col: number, row: number): number {
  let h = Math.imul(col + 1, 374761393) ^ Math.imul(row + 1, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  const unit = (h >>> 0) / 0xffffffff; // [0, 1]
  return (unit * 2 - 1) * MOTION.offsetRad;
}

/** Centre-relative distance normalised to [0, 1] (0 = grid centre, 1 = the farthest corner). */
export function normDistance(col: number, row: number, cols: number, rows: number): number {
  const cx = (cols - 1) / 2;
  const cy = (rows - 1) / 2;
  const max = Math.hypot(cx, cy);
  return max === 0 ? 0 : Math.hypot(col - cx, row - cy) / max;
}

export type Wave = {
  /** How far the passing ring raises the tile, in [0, 1]. */
  lift: number;
  /** The tilt as the ring passes, in [-1, 1]: the leading edge leans out, the trailing edge back. */
  tilt: number;
};

/** Where a pulse's ring is at `phase` ∈ [0, 1): it starts just inside the centre and leaves past the corners. */
export function pulseFront(phase: number): number {
  const w = MOTION.pulseWidth;
  return -w + phase * (1 + 3 * w);
}

function ring(normDist: number, phase: number): Wave {
  const x = (normDist - pulseFront(phase)) / MOTION.pulseWidth;
  const g = Math.exp(-x * x); // Gaussian radial envelope around the front
  return { lift: g, tilt: Math.sin(x * 1.6) * g }; // travelling sine under the envelope → a lean, not a bob
}

/**
 * The radial breathing wave for one tile at time `t` (seconds). A dominant ring travels from the
 * grid's geometric centre outward to past the farthest corner every `cycleSeconds`, with a weaker
 * echo half a cycle behind; a slow envelope breathes the whole thing. Distances are normalised by
 * the farthest corner and measured in grid pitches, so the ring is a true circle on any aspect.
 */
export function waveAt(normDist: number, t: number, offset: number): Wave {
  const phase = (((t / MOTION.cycleSeconds) % 1) + 1) % 1;
  const d = normDist + offset * 0.1; // ±0.015: enough to break up the ring's edge, never its shape
  const a = ring(d, phase);
  const b = ring(d, (phase + MOTION.secondaryPhase) % 1);
  const s = MOTION.secondaryStrength;
  const breath = 0.78 + 0.22 * Math.sin((t * 2 * Math.PI) / MOTION.envelopeSeconds);
  const falloff = 1 - (1 - MOTION.edgeStrength) * Math.min(1, Math.max(0, normDist));
  const k = (breath * falloff) / (1 + s);
  return { lift: (a.lift + s * b.lift) * k, tilt: (a.tilt + s * b.tilt) * k };
}

/** Cursor field strength at a pixel distance: (1 − d/r)² inside the radius, 0 outside. */
export function cursorForce(distPx: number, radiusPx: number = MOTION.cursorRadiusPx): number {
  if (!(radiusPx > 0) || distPx >= radiusPx) return 0;
  const k = 1 - Math.max(0, distPx) / radiusPx;
  return k * k;
}

/**
 * Moves a tile's field value toward its target: a fast attack when the cursor arrives, an
 * exponential release (~600 ms) when it leaves. Frame-rate independent.
 */
export function smoothForce(current: number, target: number, dtMs: number): number {
  const tau = target > current ? MOTION.attackTauMs : MOTION.releaseTauMs;
  const next = target + (current - target) * Math.exp(-Math.max(0, dtMs) / tau);
  return Math.abs(next - target) < 0.01 ? target : next; // 0.01 ≈ 0.06 px: below visible, lets the loop idle
}

/**
 * The hover ripple's lift (px) at `distCells` from the hovered tile, `ageMs` after it started: a
 * ring travelling outward that fades over `rippleMs`. The hovered tile itself (distance 0) is
 * excluded — the cursor field already raises it.
 */
export function rippleAt(distCells: number, ageMs: number): number {
  if (distCells < 0.5 || ageMs < 0 || ageMs >= MOTION.rippleMs) return 0;
  const front = ageMs * MOTION.rippleSpeed;
  const ring = Math.exp(-((distCells - front) ** 2) * 1.5);
  return MOTION.rippleLiftPx * ring * (1 - ageMs / MOTION.rippleMs);
}

export type TileTransform = { lift: number; rot: number; scale: number };

/**
 * Combines the three sources into one transform.
 * - `wave` from `waveAt`, scaled by `waveStrength` (1; 0.45 while the cursor is in; 0.6 on touch).
 * - `force` in [0, 1] from the cursor field; `side` (−1 | 1) tilts the tile away from the cursor.
 * - `ripple` in px.
 * Paper only ever lifts off the sheet; it never sinks into it.
 */
export function tileTransform(wave: Wave, waveStrength: number, force: number, side: number, ripple: number): TileTransform {
  const up = wave.lift * waveStrength;
  return {
    lift: up * MOTION.waveLiftPx + force * MOTION.cursorLiftPx + ripple,
    rot: wave.tilt * waveStrength * MOTION.waveRotDeg + force * MOTION.cursorRotDeg * side,
    scale: 1 + up * MOTION.waveScale + force * MOTION.cursorScale,
  };
}

/** Elevation in [0, 1] for the shadow: a lifted tile casts a longer, softer shadow. Steps of 0.05 so most frames write nothing. */
export function elevation(lift: number): number {
  return Math.round(Math.min(1, Math.max(0, lift / MOTION.fullElevationPx)) * 20) / 20;
}

/** The CSS transform string, rounded so unchanged frames produce identical strings (cheap skip). */
export function transformCss({ lift, rot, scale }: TileTransform): string {
  return `translate3d(0,${(-lift).toFixed(2)}px,0) rotate(${rot.toFixed(2)}deg) scale(${scale.toFixed(4)})`;
}
