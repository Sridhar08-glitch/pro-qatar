import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

afterEach(() => cleanup());

// jsdom gaps
if (typeof window !== "undefined") {
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  if (!window.matchMedia) {
    window.matchMedia = ((query: string) => ({ matches: false, media: query, onchange: null, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn() })) as unknown as typeof window.matchMedia;
  }
}

// next/navigation: tests control the URL through globalThis.__nav
declare global {
  var __nav: { push: ReturnType<typeof vi.fn>; replace: ReturnType<typeof vi.fn>; refresh: ReturnType<typeof vi.fn>; search: string; pathname: string };
}
globalThis.__nav = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), search: "", pathname: "/me/apply" };
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: globalThis.__nav.push, replace: globalThis.__nav.replace, refresh: globalThis.__nav.refresh, back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => globalThis.__nav.pathname,
  useSearchParams: () => new URLSearchParams(globalThis.__nav.search),
  redirect: vi.fn(),
}));
