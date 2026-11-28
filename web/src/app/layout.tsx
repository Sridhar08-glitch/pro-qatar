import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import localFont from "next/font/local";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";
import { Providers } from "@/components/providers/Providers";
import { dirOf, normalizeLocale, normalizeTheme, THEME_COOKIE, type Locale } from "@/lib/i18n/config";
import "@/styles/base.css";

// Font loading strategy: fonts are self-hosted in src/fonts (OFL licensed, latin and arabic subsets only), so builds work offline,
// no third-party request at runtime, display swap, and the CSS variables are consumed by tokens.css.
const inter = localFont({ src: "../fonts/inter-latin.woff2", weight: "400 700", display: "swap", variable: "--f-inter" });
const fraunces = localFont({ src: "../fonts/fraunces-latin.woff2", weight: "600 700", display: "swap", variable: "--f-fraunces" });
const arabic = localFont({
  src: [
    { path: "../fonts/plex-arabic-400.woff2", weight: "400" },
    { path: "../fonts/plex-arabic-600.woff2", weight: "600" },
    { path: "../fonts/plex-arabic-700.woff2", weight: "700" },
  ],
  display: "swap",
  variable: "--f-arabic",
});
const mono = localFont({ src: "../fonts/jetbrains-mono-500.woff2", weight: "500", display: "swap", variable: "--f-mono" });

export const metadata: Metadata = {
  title: { default: "ProQatar", template: "%s | ProQatar" },
  description: "Government paperwork in Qatar for companies and individuals: request, upload, pay and track in one place.",
  icons: { icon: "/favicon.svg" },
};
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#ffffff" }, { media: "(prefers-color-scheme: dark)", color: "#130b0e" }], width: "device-width", initialScale: 1, viewportFit: "cover" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = normalizeLocale(await getLocale()) as Locale;
  const messages = await getMessages();
  const theme = normalizeTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <html lang={locale} dir={dirOf(locale)} data-theme={theme === "system" ? undefined : theme} className={`${inter.variable} ${fraunces.variable} ${arabic.variable} ${mono.variable}`} suppressHydrationWarning>
      <body>
        <NextIntlClientProvider locale={locale} messages={messages} timeZone="Asia/Qatar">
          <Providers theme={theme}>{children}</Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
