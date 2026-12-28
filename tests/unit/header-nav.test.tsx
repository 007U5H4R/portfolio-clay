/**
 * header-nav.test.tsx (TASK-192) — the origami header's logic layer: the active tab follows the real route, the five tabs are real
 * links to the existing routes, and the header carries exactly one theme switch that drives the one theme system.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { PrimaryNav } from "@/components/navigation/PrimaryNav";
import { ThemeToggle } from "@/components/navigation/ThemeToggle";
import { activeNavHref, allNavItems, navItems } from "@/lib/nav";
import { THEME_KEY } from "@/lib/theme";

const mockPath = { current: "/" };
const mockPush = vi.fn();
vi.mock("next/navigation", () => ({ usePathname: () => mockPath.current, useRouter: () => ({ push: mockPush }) }));

const FIVE = ["Home", "Experience", "Portfolio", "About", "Certifications"];

describe("activeNavHref (route → current tab)", () => {
  it("marks each of the five tabs for its own route", () => {
    for (const item of navItems) expect(activeNavHref(item.href)).toBe(item.href);
  });

  it("marks nothing on a route that is not a tab, a nested route, or a hidden tab's route", () => {
    expect(activeNavHref("/contact")).toBeUndefined();
    expect(activeNavHref("/work/some-case-study")).toBeUndefined();
    expect(activeNavHref(null)).toBeUndefined();
    for (const item of allNavItems.filter((i) => i.hidden)) expect(activeNavHref(item.href)).toBeUndefined();
  });
});

describe("PrimaryNav", () => {
  beforeEach(() => {
    // jsdom has no ResizeObserver; the strip only uses it to show the right-edge fade.
    (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class {
      observe() {}
      disconnect() {}
      unobserve() {}
    };
  });

  it("renders the five tabs as links to their routes, in order, with the label as real text", () => {
    mockPath.current = "/";
    render(<PrimaryNav />);
    const links = screen.getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(FIVE);
    expect(links.map((l) => l.getAttribute("href"))).toEqual(navItems.map((i) => i.href));
  });

  it.each(navItems.map((i) => [i.label, i.href] as const))("%s is the only aria-current tab on %s", (label, href) => {
    mockPath.current = href;
    render(<PrimaryNav />);
    const current = screen.getAllByRole("link").filter((l) => l.getAttribute("aria-current") === "page");
    expect(current.map((l) => l.textContent)).toEqual([label]);
  });

  it("no tab is current on a route that is not a tab", () => {
    mockPath.current = "/contact";
    render(<PrimaryNav />);
    expect(screen.getAllByRole("link").some((l) => l.hasAttribute("aria-current"))).toBe(false);
  });
});

describe("Phoenix Rising (TASK-369): a plain click on Portfolio plays, then navigates", () => {
  let wide = true;
  beforeEach(() => {
    (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class {
      observe() {}
      disconnect() {}
      unobserve() {}
    };
    wide = true;
    window.matchMedia = ((q: string) => ({
      matches: q.includes("min-width: 1280px") ? wide : false,
      media: q,
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
    mockPush.mockClear();
    mockPath.current = "/";
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const portfolio = () => screen.getByRole("link", { name: "Portfolio" });
  const layer = (c: HTMLElement) => c.querySelector(".nav-flames")!;
  // A listener above React's root sees the event after every React handler (ours and next/link's) has run.
  const clickPortfolio = (init: MouseEventInit = {}) => {
    let prevented = false;
    const spy = (e: Event) => {
      prevented = e.defaultPrevented;
      e.preventDefault(); // jsdom: never let a real navigation start
    };
    window.addEventListener("click", spy);
    fireEvent.click(portfolio(), { button: 0, ...init });
    window.removeEventListener("click", spy);
    return prevented;
  };

  it("intercepts a plain click, plays the sequence, and pushes /projects once after 1200 ms — repeat clicks are ignored", () => {
    const { container, rerender } = render(<PrimaryNav />);
    expect(clickPortfolio()).toBe(true);
    expect(layer(container)).toHaveAttribute("data-phoenix");
    expect(clickPortfolio()).toBe(true);
    act(() => void vi.advanceTimersByTime(1199));
    expect(mockPush).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(1));
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith("/projects");
    // The pose holds (and clicks stay swallowed) until the route actually changes.
    expect(layer(container)).toHaveAttribute("data-phoenix");
    expect(clickPortfolio()).toBe(true);
    mockPath.current = "/projects";
    rerender(<PrimaryNav />);
    expect(layer(container)).not.toHaveAttribute("data-phoenix");
    expect(mockPush).toHaveBeenCalledTimes(1);
  });

  it("drops the held pose after 2.5 s if the route never changes", () => {
    const { container } = render(<PrimaryNav />);
    clickPortfolio();
    act(() => void vi.advanceTimersByTime(1200 + 2499));
    expect(layer(container)).toHaveAttribute("data-phoenix");
    act(() => void vi.advanceTimersByTime(1));
    expect(layer(container)).not.toHaveAttribute("data-phoenix");
  });

  // Regression: Back / another link mid-sequence used to be overridden by the late push to /projects.
  it("a route change mid-sequence cancels the push and drops the pose", () => {
    const { container, rerender } = render(<PrimaryNav />);
    clickPortfolio();
    act(() => void vi.advanceTimersByTime(600));
    mockPath.current = "/contact";
    rerender(<PrimaryNav />);
    expect(layer(container)).not.toHaveAttribute("data-phoenix");
    act(() => void vi.advanceTimersByTime(5000));
    expect(mockPush).not.toHaveBeenCalled();
  });

  it.each([["metaKey"], ["ctrlKey"], ["shiftKey"], ["altKey"]] as const)("leaves a %s click to the native link", (key) => {
    const { container } = render(<PrimaryNav />);
    expect(clickPortfolio({ [key]: true })).toBe(false);
    expect(layer(container)).not.toHaveAttribute("data-phoenix");
  });

  it("does nothing special below 1280 px or with reduced motion (the media query fails)", () => {
    wide = false;
    const { container } = render(<PrimaryNav />);
    expect(clickPortfolio()).toBe(false);
    expect(layer(container)).not.toHaveAttribute("data-phoenix");
  });

  it("does nothing special when already on /projects", () => {
    mockPath.current = "/projects";
    const { container } = render(<PrimaryNav />);
    expect(clickPortfolio()).toBe(false);
    expect(layer(container)).not.toHaveAttribute("data-phoenix");
  });

  it("clears a pending navigation on unmount", () => {
    const { unmount } = render(<PrimaryNav />);
    clickPortfolio();
    unmount();
    act(() => void vi.advanceTimersByTime(2000));
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("only the Portfolio tab plays it", () => {
    const { container } = render(<PrimaryNav />);
    fireEvent.click(screen.getByRole("link", { name: "About" }), { button: 0 });
    expect(layer(container)).not.toHaveAttribute("data-phoenix");
  });
});

describe("the header's theme switch", () => {
  beforeEach(() => {
    const m = new Map<string, string>();
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      value: {
        getItem: (k: string) => m.get(k) ?? null,
        setItem: (k: string, v: string) => void m.set(k, String(v)),
        removeItem: (k: string) => void m.delete(k),
      },
    });
    document.documentElement.dataset.theme = "light";
    window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  });
  afterEach(() => {
    delete document.documentElement.dataset.theme;
  });

  it("two mounted switches stay in step: one `data-theme`, one stored key (no second theme state)", () => {
    render(
      <>
        <ThemeToggle />
        <ThemeToggle />
      </>,
    );
    const [a, b] = screen.getAllByRole("switch");
    act(() => {
      fireEvent.click(a!);
    });
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(window.localStorage.getItem(THEME_KEY)).toBe("dark");
    expect(a).toHaveAttribute("aria-checked", "true");
    expect(b).toHaveAttribute("aria-checked", "true");
  });
});
