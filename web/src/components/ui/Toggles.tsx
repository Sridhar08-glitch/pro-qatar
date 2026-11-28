"use client";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useTheme } from "@/components/providers/ThemeProvider";
import { LOCALE_COOKIE } from "@/lib/i18n/config";
import { Button, IconButton } from "./Button";

export function LanguageToggle({ compact }: { compact?: boolean }) {
  const t = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();
  const next = locale === "ar" ? "en" : "ar";
  const switchTo = () => {
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
  };
  return (
    <Button variant="ghost" size="sm" icon={compact ? undefined : "globe"} onClick={switchTo} lang={next} title={t("switchLanguage")} data-testid="language-toggle">
      {locale === "ar" ? "English" : "العربية"}
    </Button>
  );
}

export function ThemeToggle() {
  const t = useTranslations("common");
  const { resolved, toggle } = useTheme();
  return <IconButton icon={resolved === "dark" ? "sun" : "moon"} label={resolved === "dark" ? t("lightMode") : t("darkMode")} onClick={toggle} data-testid="theme-toggle" />;
}
