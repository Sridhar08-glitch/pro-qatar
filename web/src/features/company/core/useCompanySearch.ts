"use client";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import type { Command } from "@/components/ui/CommandPalette";
import { api } from "@/lib/api/client";
import { results } from "@/lib/api/mappers";
import { requestTitle, type Page } from "@/lib/api/types";
import { pick, type Locale, type Localized } from "@/lib/i18n/config";
import { useCan } from "../CompanyProvider";
import { useCompanyRequests, useEmployeesLite } from "./hooks";

interface DocLite {
  id: number;
  name: Localized;
  owner: string;
}

/** Global search of the company dashboard (demo: employees, requests, documents) as extra entries of the command palette (Ctrl/Cmd+K). */
export function useCompanySearch(): Command[] {
  const t = useTranslations("company.shell");
  const router = useRouter();
  const locale = useLocale() as Locale;
  const can = useCan();
  const employees = useEmployeesLite();
  const requests = useCompanyRequests();
  const docs = useQuery({ queryKey: ["company", "search-docs"], queryFn: ({ signal }) => api<Page<DocLite> | DocLite[]>("/documents/", { query: { page_size: 200 }, signal }).then(results), enabled: can("documents.view"), staleTime: 60_000 });
  return useMemo(() => {
    const out: Command[] = [];
    for (const e of employees.data ?? []) out.push({ id: `emp-${e.id}`, label: pick(e.name, locale), group: t("searchEmployees"), icon: "user", keywords: `${e.job_title} ${e.department}`, run: () => router.push(`/company/employees/${e.id}`) });
    for (const r of requests.data ?? []) out.push({ id: `req-${r.ref}`, label: `${r.ref} · ${pick(requestTitle(r), locale)}`, group: t("searchRequests"), icon: "file", keywords: r.subjects.map((s) => s.name).join(" "), run: () => router.push(`/company/requests/${r.ref}`) });
    for (const d of docs.data ?? []) out.push({ id: `doc-${d.id}`, label: `${pick(d.name, locale)}${d.owner ? ` · ${d.owner}` : ""}`, group: t("searchDocuments"), icon: "stamp", run: () => router.push("/company/documents") });
    return out;
  }, [employees.data, requests.data, docs.data, locale, router, t]);
}
