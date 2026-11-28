import { render, type RenderOptions } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { QueryClientProvider } from "@tanstack/react-query";
import type { ReactElement, ReactNode } from "react";
import { vi } from "vitest";
import en from "../../messages/en.json";
import ar from "../../messages/ar.json";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { makeQueryClient } from "@/components/providers/QueryProvider";
import { ToastProvider } from "@/components/ui/Toast";
import type { UploadTransport } from "@/lib/api/endpoints/documents";
import type { AuthUser, DocumentSlot } from "@/lib/api/types";
import { tokenStore } from "@/lib/auth/token-store";
import { handleMock, issueTokens, resetMockDb } from "@/mocks/backend";
import type { Locale } from "@/lib/i18n/config";

export const MESSAGES = { en, ar } as const;

export const INDIVIDUAL: AuthUser = {
  id: "u-ind",
  name: "Noura Al-Emadi",
  email: "noura@example.test",
  phone: "+97455510001",
  roles: ["individual"],
  language: "en",
  email_verified: true,
  phone_verified: true,
};

export interface Options extends Omit<RenderOptions, "wrapper"> {
  locale?: Locale;
  user?: AuthUser | null;
}

export function Wrapper({ children, locale = "en", user = null }: { children: ReactNode; locale?: Locale; user?: AuthUser | null }) {
  document.documentElement.lang = locale;
  document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
  return (
    <NextIntlClientProvider locale={locale} messages={MESSAGES[locale]} timeZone="Asia/Qatar">
      <ThemeProvider initial="light">
        <QueryClientProvider client={makeQueryClient()}>
          <ToastProvider>
            <AuthProvider initialUser={user}>{children}</AuthProvider>
          </ToastProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </NextIntlClientProvider>
  );
}

export function renderUi(ui: ReactElement, { locale = "en", user = null, ...rest }: Options = {}) {
  return render(ui, { wrapper: ({ children }) => <Wrapper locale={locale} user={user}>{children}</Wrapper>, ...rest });
}

/** Routes fetch("/api/mock/v1/...") to the in-process mock API (same code the dev server runs). */
export function installMockFetch(): () => void {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url, "http://localhost");
    const path = url.pathname.replace(/^\/api\/mock\/v1/, "");
    const headers = new Headers(init?.headers);
    const auth = headers.get("authorization");
    const body = init?.body;
    const res = await handleMock({
      method: init?.method ?? "GET",
      path,
      query: url.searchParams,
      token: auth?.startsWith("Bearer ") ? auth.slice(7) : null,
      json: typeof body === "string" ? (JSON.parse(body) as unknown) : undefined,
      form: body instanceof FormData ? body : undefined,
    });
    return new Response(res.body === undefined ? null : JSON.stringify(res.body), { status: res.status, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  resetMockDb();
  const t = issueTokens(101);
  tokenStore.set(t.access, 1800);
  return () => {
    globalThis.fetch = original;
    tokenStore.clear();
  };
}

/** Upload transport that talks to the mock API directly (XHR is not used in jsdom tests). */
export const mockTransport: UploadTransport = async ({ slotId, file, onProgress, onChecking }) => {
  onProgress?.(0.5);
  const form = new FormData();
  form.append("files", file);
  onProgress?.(1);
  onChecking?.();
  const res = await handleMock({ method: "POST", path: `/document-requests/${slotId}/upload/`, query: new URLSearchParams(), token: tokenStore.get(), form });
  if (res.status >= 400) {
    const { parseErrorBody } = await import("@/lib/api/errors");
    throw parseErrorBody(res.status, res.body);
  }
  return res.body as DocumentSlot;
};

const PDF = [0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPG = [0xff, 0xd8, 0xff, 0xe0];
/** Builds a File with real magic bytes padded to `size` bytes. */
export function makeFile(name: string, kind: "pdf" | "png" | "jpg" | "text" = "pdf", size = 4096): File {
  const head = kind === "pdf" ? PDF : kind === "png" ? PNG : kind === "jpg" ? JPG : [0x68, 0x65, 0x6c, 0x6c, 0x6f];
  const bytes = new Uint8Array(size);
  bytes.set(head);
  const type = kind === "pdf" ? "application/pdf" : kind === "png" ? "image/png" : kind === "jpg" ? "image/jpeg" : "text/plain";
  return new File([bytes], name, { type });
}
export { vi };
