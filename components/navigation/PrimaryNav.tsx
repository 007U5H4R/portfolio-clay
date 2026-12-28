"use client";

import {
  useCallback,
  useEffect,
  useRef,
  type FocusEvent as ReactFocusEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { activeNavHref, navItems } from "@/lib/nav";

/** Keep a scrolled-to tab this far clear of the strip's edges (the right-edge fade is 32 px). */
const EDGE_CLEARANCE_PX = 40;

/** The tab that grows origami flames on hover / keyboard focus (TASK-369). */
const FLAME_HREF = "/projects";
/** The seven flames, centre out: the right side mirrors the left in CSS, so four assets ship. */
const FLAMES = ["c", "l1", "r1", "l2", "r2", "l3", "r3"] as const;
/** The phoenix's wings, hinged at the shoulders: one Kie.ai wing image, mirrored for the right. */
const PHOENIX_WINGS = ["l", "r"] as const;
/** Paper bits flung out in the full pose; each has its own vector in CSS. */
const PHOENIX_BITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"] as const;
/** Phoenix Rising (TASK-369): ignite → emerge → unfold → full pose, then navigate. Matches the CSS keyframes. */
const PHOENIX_MS = 1200;
/** If the route never changes after the push, drop the held pose after this long anyway. */
const PHOENIX_HOLD_MS = 2500;
/** Where the crown (and so the phoenix) exists: the one-row header, with motion allowed. */
const PHOENIX_MQ = "(min-width: 1280px) and (prefers-reduced-motion: no-preference)";

/**
 * The primary nav (Design.md §4.1; TKT-71, TASK-112): Fraunces 18, ≥ 44 px hit areas, a physical terracotta paper strip
 * (`.hn-strip`, TASK-145.1) under the `aria-current="page"` tab. Every width shows the tabs — there is no
 * hamburger (Tushar 2026-09-27, TASK-112). ≥ 1440 they sit centred in the single header row; below
 * 1440 they are the header's second row, a horizontally scrollable strip (`.header-tabs`) with a
 * paper fade at the right edge while more tabs lie beyond it (`data-more`).
 *
 * Client for `usePathname()` (the one per-route value a static build cannot know, TP1) and for the
 * strip's horizontal scroll: the active tab is brought into view on load / route change, and a
 * focused tab on keyboard focus. Both set the strip's own `scrollLeft` — never `scrollIntoView`,
 * which could also move the page vertically. It still server-renders, so the links are in the
 * static HTML (EVAL-015 no-JS check).
 */
export function PrimaryNav() {
  const pathname = usePathname();
  const router = useRouter();
  const stripRef = useRef<HTMLElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const flamesRef = useRef<HTMLSpanElement>(null);
  const phoenixTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Clears the phoenix off the layer; set while a sequence plays or holds. */
  const phoenixEnd = useRef<(() => void) | null>(null);

  /** Stop the sequence wherever it is: cancel the pending push (or hold), drop the pose. */
  const stopPhoenix = useCallback(() => {
    if (phoenixTimer.current) clearTimeout(phoenixTimer.current);
    phoenixTimer.current = null;
    const end = phoenixEnd.current;
    phoenixEnd.current = null;
    end?.();
  }, []);

  /**
   * Plant the flame layer at the tab's base and unfold it. Attributes + CSS vars only, no React
   * state, so hovering never re-renders the nav. Measured on every open because the strip below
   * 1280 scrolls horizontally.
   */
  const openFlames = useCallback((tab: HTMLElement) => {
    const layer = flamesRef.current;
    const host = layer?.offsetParent;
    if (!layer || !host) return;
    const t = tab.getBoundingClientRect();
    const h = host.getBoundingClientRect();
    layer.style.setProperty("--fx", `${t.left - h.left + t.width / 2}px`);
    layer.style.setProperty("--fy", `${t.bottom - h.top}px`);
    layer.style.setProperty("--fw", `${t.width}px`);
    layer.setAttribute("data-open", "");
    tab.setAttribute("data-flames", "");
  }, []);

  const closeFlames = useCallback((tab: HTMLElement) => {
    flamesRef.current?.removeAttribute("data-open");
    tab.removeAttribute("data-flames");
  }, []);

  const flameHandlers = {
    onPointerEnter: (event: ReactPointerEvent<HTMLAnchorElement>) => {
      if (event.pointerType === "mouse" || event.pointerType === "pen") openFlames(event.currentTarget);
    },
    onPointerLeave: (event: ReactPointerEvent<HTMLAnchorElement>) => {
      if (event.currentTarget.matches(":focus-visible")) return;
      closeFlames(event.currentTarget);
    },
    onFocus: (event: ReactFocusEvent<HTMLAnchorElement>) => {
      if (event.currentTarget.matches(":focus-visible")) openFlames(event.currentTarget);
    },
    onBlur: (event: ReactFocusEvent<HTMLAnchorElement>) => {
      if (!event.currentTarget.matches(":hover")) closeFlames(event.currentTarget);
    },
    /**
     * Phoenix Rising: a plain primary click (or Enter, which fires one) plays the sequence, then
     * navigates. Modified clicks, reduced motion, < 1280, and the page we're already on keep the
     * native link. Repeat clicks while it plays are swallowed. The pose holds after the push until
     * the route changes; a route change mid-sequence (Back, another link) cancels the push.
     */
    onClick: (event: ReactMouseEvent<HTMLAnchorElement>) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (phoenixTimer.current) {
        event.preventDefault();
        return;
      }
      const layer = flamesRef.current;
      if (!layer || pathname === FLAME_HREF || !window.matchMedia(PHOENIX_MQ).matches) return;
      event.preventDefault();
      const tab = event.currentTarget;
      openFlames(tab);
      layer.setAttribute("data-phoenix", "");
      // The phoenix spent the crown: close it with the pose, or it would snap back open.
      phoenixEnd.current = () => {
        layer.removeAttribute("data-phoenix");
        closeFlames(tab);
      };
      phoenixTimer.current = setTimeout(() => {
        router.push(FLAME_HREF);
        phoenixTimer.current = setTimeout(stopPhoenix, PHOENIX_HOLD_MS);
      }, PHOENIX_MS);
    },
  };

  // Any route change (the push landing, or Back / another link mid-sequence) and unmount end it.
  useEffect(() => stopPhoenix, [pathname, stopPhoenix]);

  /** Horizontal "nearest" scroll of one tab inside the strip; a no-op when nothing overflows. */
  const reveal = useCallback((tab: HTMLElement | null, behavior: ScrollBehavior) => {
    const strip = stripRef.current;
    if (!strip || !tab || strip.scrollWidth <= strip.clientWidth) return;
    const s = strip.getBoundingClientRect();
    const t = tab.getBoundingClientRect();
    let delta = 0;
    if (t.left < s.left + EDGE_CLEARANCE_PX) delta = t.left - s.left - EDGE_CLEARANCE_PX;
    else if (t.right > s.right - EDGE_CLEARANCE_PX) delta = t.right - s.right + EDGE_CLEARANCE_PX;
    if (delta !== 0) strip.scrollTo({ left: strip.scrollLeft + delta, behavior });
  }, []);

  // `data-more` on the wrapper while tabs lie past the right edge: it shows the paper fade.
  const syncMore = useCallback(() => {
    const strip = stripRef.current;
    const wrap = wrapRef.current;
    if (!strip || !wrap) return;
    const more = strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 1;
    if (more) wrap.setAttribute("data-more", "");
    else wrap.removeAttribute("data-more");
  }, []);

  useEffect(() => {
    const strip = stripRef.current;
    if (!strip) return;
    reveal(strip.querySelector<HTMLElement>('[aria-current="page"]'), "instant");
    syncMore();
  }, [pathname, reveal, syncMore]);

  useEffect(() => {
    const strip = stripRef.current;
    if (!strip) return;
    const observer = new ResizeObserver(syncMore);
    observer.observe(strip);
    strip.addEventListener("scroll", syncMore, { passive: true });
    return () => {
      observer.disconnect();
      strip.removeEventListener("scroll", syncMore);
    };
  }, [syncMore]);

  return (
    <div ref={wrapRef} className="header-tabs">
      <nav
        ref={stripRef}
        aria-label="Primary"
        className="header-nav"
        onFocus={(event) =>
          reveal(
            event.target as HTMLElement,
            window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
          )
        }
      >
        {navItems.map((item) => {
          const active = activeNavHref(pathname) === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className="header-nav-link focus-ring"
              {...(item.href === FLAME_HREF ? flameHandlers : {})}
            >
              <span className="nt-shadow" aria-hidden="true" />
              <span className="nt-lift">
                <span className="nt-paper" aria-hidden="true">
                  <span className="nt-under" />
                </span>
                <span className="nt-label">{item.label}</span>
                <span className="hn-strip" aria-hidden="true" />
              </span>
            </Link>
          );
        })}
      </nav>
      {/* TASK-369: decorative origami flames for the Portfolio tab — a sibling of the nav, so the
          strip's horizontal scroll (overflow-y: hidden below 1280) never clips them. */}
      <span ref={flamesRef} className="nav-flames" aria-hidden="true">
        {FLAMES.map((f) => (
          <span key={f} className="nav-flame" data-flame={f} />
        ))}
        <span className="nav-phoenix-glow" />
        <span className="nav-phoenix">
          {PHOENIX_WINGS.map((s) => (
            <span key={s} className="nav-phoenix-wing" data-side={s} />
          ))}
          <span className="nav-phoenix-body" />
        </span>
        {PHOENIX_BITS.map((b) => (
          <span key={b} className="nav-phoenix-bit" data-bit={b} />
        ))}
      </span>
    </div>
  );
}
