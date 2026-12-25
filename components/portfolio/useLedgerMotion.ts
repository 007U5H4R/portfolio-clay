"use client";

import { useEffect, type RefObject } from "react";
import {
  MOTION,
  cursorForce,
  elevation,
  rippleAt,
  smoothForce,
  tileOffset,
  tileTransform,
  transformCss,
  waveAt,
} from "@/lib/github/ledger-motion";

/**
 * TASK-367 — The Builder's Ledger motion engine: the radial breathing wave, the cursor field and the
 * hover ripple, driven by ONE requestAnimationFrame loop (maths in `lib/github/ledger-motion.ts`).
 *
 * It writes each tile's `transform` and its `--bl-e` elevation (which deepens the CSS shadow)
 * straight to the DOM, only when the rounded value changes. No React state per frame. It runs only
 * while the grid is on screen (IntersectionObserver), the tab is visible and reduced motion is off;
 * the cursor field and ripple run only for a fine pointer, and touch gets a restrained wave.
 * A theme change re-renders nothing here: tile colours are CSS variables, so the loop keeps going.
 */

const MAX_RIPPLES = 4;

type Ripple = { c: number; r: number; start: number };

export function useLedgerMotion(gridRef: RefObject<HTMLDivElement | null>, cols: number) {
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const tiles = Array.from(grid.querySelectorAll<HTMLElement>("[data-c]"));
    const n = tiles.length;
    if (n === 0) return;

    const col = new Int16Array(n);
    const row = new Int16Array(n);
    const nd = new Float32Array(n);
    const off = new Float32Array(n);
    const cx = new Float32Array(n);
    const cy = new Float32Array(n);
    const force = new Float32Array(n);
    const written: string[] = new Array<string>(n).fill("");
    const writtenE = new Float32Array(n).fill(-1);
    tiles.forEach((el, i) => {
      const c = Number(el.dataset.c);
      const r = Number(el.dataset.r);
      col[i] = c;
      row[i] = r;
      off[i] = tileOffset(c, r);
    });

    // Tile centres relative to the grid, from layout offsets (unaffected by the tiles' transforms).
    // The wave's origin is the geometric centre of the full 7 × cols lattice, measured in pixels, and
    // each tile's distance is normalised by the farthest corner. Tiles are square on one pitch, so the
    // ring is a true circle; re-measuring on every resize keeps the centre exact at every breakpoint.
    const measure = () => {
      tiles.forEach((el, i) => {
        cx[i] = el.offsetLeft + el.offsetWidth / 2;
        cy[i] = el.offsetTop + el.offsetHeight / 2;
      });
      const first = tiles[0]!;
      const pitchX = cols > 1 ? (grid.scrollWidth - first.offsetWidth) / (cols - 1) : 0;
      const pitch = pitchX > 0 ? pitchX : first.offsetHeight;
      const ox = first.offsetLeft - col[0]! * pitch + first.offsetWidth / 2; // centre of column 0
      const oy = first.offsetTop - row[0]! * pitch + first.offsetHeight / 2; // centre of row 0
      const midX = ox + ((cols - 1) * pitch) / 2;
      const midY = oy + (6 * pitch) / 2;
      const max = Math.hypot(midX - ox, midY - oy) || 1;
      for (let i = 0; i < n; i++) nd[i] = Math.hypot(cx[i]! - midX, cy[i]! - midY) / max;
    };
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(grid);

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const fine = window.matchMedia("(pointer: fine)");

    let visible = false;
    let raf = 0;
    let last = 0;
    let t = 0;
    let waveStrength = 1;
    let pointer: { x: number; y: number } | null = null;
    let hovered = -1;
    const ripples: Ripple[] = [];

    const frame = (now: number) => {
      const dt = Math.min(50, Math.max(0, now - last));
      last = now;
      t += dt / 1000;
      const target = pointer ? MOTION.waveWhileCursor : fine.matches ? 1 : MOTION.waveOnTouch;
      waveStrength += (target - waveStrength) * (1 - Math.exp(-dt / 250));

      let px = 0;
      let py = 0;
      if (pointer) {
        const rect = grid.getBoundingClientRect();
        px = pointer.x - rect.left - grid.clientLeft;
        py = pointer.y - rect.top - grid.clientTop;
      }
      while (ripples.length && now - ripples[0]!.start >= MOTION.rippleMs) ripples.shift();

      for (let i = 0; i < n; i++) {
        const tx = cx[i]!;
        const goal = pointer ? cursorForce(Math.hypot(tx - px, cy[i]! - py)) : 0;
        const f = smoothForce(force[i]!, goal, dt);
        force[i] = f;
        let ripple = 0;
        for (const rp of ripples) ripple += rippleAt(Math.hypot(col[i]! - rp.c, row[i]! - rp.r), now - rp.start);
        const side = tx >= px ? 1 : -1; // tilt away from the cursor
        const tf = tileTransform(waveAt(nd[i]!, t, off[i]!), waveStrength, f, side, ripple);
        const css = transformCss(tf);
        if (css !== written[i]) {
          tiles[i]!.style.transform = css;
          written[i] = css;
        }
        const e = elevation(tf.lift); // drives the cast shadow in CSS (--bl-e)
        if (e !== writtenE[i]) {
          tiles[i]!.style.setProperty("--bl-e", String(e));
          writtenE[i] = e;
        }
      }
      raf = requestAnimationFrame(frame);
    };

    const start = () => {
      if (raf || !visible || document.hidden || reduce.matches) return;
      grid.dataset.live = "";
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };
    const stop = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      delete grid.dataset.live;
    };
    /** Reduced motion: the grid rests flat. */
    const settle = () => {
      tiles.forEach((el, i) => {
        el.style.transform = "";
        el.style.removeProperty("--bl-e");
        written[i] = "";
        writtenE[i] = -1;
        force[i] = 0;
      });
    };

    const io = new IntersectionObserver(
      ([entry]) => {
        visible = entry?.isIntersecting ?? false;
        if (visible) start();
        else stop();
      },
      { rootMargin: "100px 0px" },
    );
    io.observe(grid);

    const onVisibility = () => (document.hidden ? stop() : start());
    const onReduce = () => {
      if (reduce.matches) {
        stop();
        settle();
      } else start();
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch" || !fine.matches) return;
      pointer = { x: e.clientX, y: e.clientY };
      const el = (e.target as Element | null)?.closest<HTMLElement>("[data-c]");
      const i = el ? tiles.indexOf(el) : -1;
      if (i !== hovered) {
        hovered = i;
        if (i >= 0) {
          ripples.push({ c: col[i]!, r: row[i]!, start: performance.now() });
          if (ripples.length > MAX_RIPPLES) ripples.shift();
        }
      }
    };
    const onLeave = () => {
      pointer = null;
      hovered = -1;
    };

    document.addEventListener("visibilitychange", onVisibility);
    reduce.addEventListener("change", onReduce);
    grid.addEventListener("pointermove", onMove);
    grid.addEventListener("pointerleave", onLeave);

    return () => {
      stop();
      io.disconnect();
      resize.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      reduce.removeEventListener("change", onReduce);
      grid.removeEventListener("pointermove", onMove);
      grid.removeEventListener("pointerleave", onLeave);
    };
  }, [gridRef, cols]);
}
