/**
 * nav-flames-stacking.test.ts (TASK-369 regression) — the Portfolio flame crown must close *behind* the tab.
 * PrimaryNav drops [data-flames] the instant the pointer leaves, but the .nav-flames close transition keeps running
 * for ~340 ms. When the tab's z-index was gated on [data-flames], the shrinking flames painted over the tab for the
 * whole close. The tab's z-index must therefore be unconditional and above the flame layer's.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(resolve(process.cwd(), "app/globals.css"), "utf8");

const zIndexOf = (selector: string) => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // The selector may have several rules; the last z-index wins, as in the cascade.
  let last: number | null = null;
  for (const rule of css.matchAll(new RegExp(`(?:^|\\})\\s*${escaped}\\s*\\{([^}]*)\\}`, "gm"))) {
    const z = /z-index:\s*(-?\d+)/.exec(rule[1] ?? "");
    if (z) last = Number(z[1]);
  }
  return last;
};

describe("nav flames stacking", () => {
  it("keeps every nav tab above the flame layer at all times, not only while [data-flames] is set", () => {
    const flames = zIndexOf(".nav-flames");
    const tab = zIndexOf(".header-nav-link");
    expect(flames).not.toBeNull();
    expect(tab).not.toBeNull();
    expect(tab!).toBeGreaterThan(flames!);
  });

  it("does not gate the tab's z-index on the [data-flames] attribute", () => {
    expect(zIndexOf(".header-nav-link[data-flames]")).toBeNull();
  });
});
