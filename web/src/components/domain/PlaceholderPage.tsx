import { getTranslations } from "next-intl/server";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { EmptyState } from "@/components/ui/EmptyState";
import { Button } from "@/components/ui/Button";
import { ROUTES } from "@/config/routes";

/**
 * Placeholder for a screen that is not built yet (route map, guard and layout are already in place).
 * Ports replace the page file with the real implementation; see ARCHITECTURE.md "How to add a page".
 */
export async function PlaceholderPage({ id }: { id: string }) {
  const t = await getTranslations();
  const def = ROUTES.find((r) => r.id === id);
  const title = t(`routes.${id}`);
  return (
    <div data-testid="placeholder" data-route-id={id} style={{ display: "grid", gap: 20, maxWidth: 900, marginInline: "auto", padding: def?.area === "site" ? "40px 20px" : 0 }}>
      <Breadcrumbs label={t("common.breadcrumbs")} items={[{ label: t("common.home"), href: "/" }, { label: title }]} />
      <h1 style={{ fontSize: 28 }}>{title}</h1>
      <EmptyState icon="flag" title={t("placeholder.title")} text={t("placeholder.text")} action={<Button href="/" variant="soft">{t("common.home")}</Button>} />
    </div>
  );
}
