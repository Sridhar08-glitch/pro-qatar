"use client";
import Link from "next/link";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/ui/icons";
import { formatMoney } from "@/lib/format";
import { pick, type Locale } from "@/lib/i18n/config";
import type { EstimateItem } from "./api";
import { DialogClose, SiteDialog } from "./SiteDialog";
import { EnquiryForm } from "./EnquiryForm";
import { useEstimate, useSiteCatalogue } from "./hooks";
import { isVehicleService, packUnit } from "./lib";
import { EstimateSummaryLines } from "./EstimateSummary";

interface Cart {
  svcs: string[];
  buns: string[];
  emp: number;
  veh: number;
}
export interface QuoteOpenOptions {
  svc?: string;
  bun?: string;
  note?: string;
}
interface QuoteApi {
  cart: Cart;
  count: number;
  items: EstimateItem[];
  hasService: (id: string) => boolean;
  hasPack: (id: string) => boolean;
  toggleService: (id: string) => void;
  togglePack: (id: string) => void;
  setCount: (k: "emp" | "veh", n: number) => void;
  clear: () => void;
  openQuote: (o?: QuoteOpenOptions) => void;
}
const Ctx = createContext<QuoteApi | null>(null);

export function useQuote(): QuoteApi {
  const v = useContext(Ctx);
  if (!v) throw new Error("useQuote must be used inside <QuoteProvider>");
  return v;
}

const clamp = (n: number) => Math.max(1, Math.min(500, Math.round(Number.isFinite(n) ? n : 1)));

/** The quote basket (services and packs, number of employees and vehicles) shared by the whole public site, plus the quote dialog. */
export function QuoteProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<Cart>({ svcs: [], buns: [], emp: 12, veh: 6 });
  const [dialog, setDialog] = useState<QuoteOpenOptions | null>(null);
  const toggle = useCallback((k: "svcs" | "buns", id: string) => setCart((c) => ({ ...c, [k]: c[k].includes(id) ? c[k].filter((x) => x !== id) : [...c[k], id] })), []);
  const api = useMemo<QuoteApi>(() => {
    const items: EstimateItem[] = [
      ...cart.buns.map((id) => ({ bundle: id, quantity: packUnit(id) === "emp" ? cart.emp : packUnit(id) === "veh" ? cart.veh : 1 })),
      ...cart.svcs.map((id) => ({ service: id, quantity: isVehicleService(id) ? cart.veh : 1 })),
    ];
    return {
      cart,
      count: cart.svcs.length + cart.buns.length,
      items,
      hasService: (id) => cart.svcs.includes(id),
      hasPack: (id) => cart.buns.includes(id),
      toggleService: (id) => toggle("svcs", id),
      togglePack: (id) => toggle("buns", id),
      setCount: (k, n) => setCart((c) => ({ ...c, [k]: clamp(n) })),
      clear: () => setCart((c) => ({ ...c, svcs: [], buns: [] })),
      openQuote: (o = {}) => {
        setCart((c) => ({ ...c, svcs: o.svc && !c.svcs.includes(o.svc) ? [...c.svcs, o.svc] : c.svcs, buns: o.bun && !c.buns.includes(o.bun) ? [...c.buns, o.bun] : c.buns }));
        setDialog(o);
      },
    };
  }, [cart, toggle]);
  return (
    <Ctx.Provider value={api}>
      {children}
      <QuoteDialog open={dialog !== null} options={dialog ?? {}} onClose={() => setDialog(null)} />
    </Ctx.Provider>
  );
}

/** Floating pill: items in the quote, the estimate and the shortcut to review or request. */
export function QuotePill() {
  const t = useTranslations("site.quote");
  const locale = useLocale() as Locale;
  const q = useQuote();
  const est = useEstimate(q.items, q.cart.emp, q.count > 0);
  if (!q.count) return null;
  const total = est.data && !est.data.gov_fee_to_confirm && !est.data.fee_to_confirm ? est.data.total_minor : null;
  return (
    <div className="quote-pill" role="region" aria-label={t("pillLabel")}>
      <span className="qp-ic">
        <Icon name="receipt" size={18} />
      </span>
      <span className="qp-tx">
        <b>{t("items", { count: q.count })}</b>
        <small>{total !== null ? t("estimate", { amount: formatMoney(total, locale) }) : est.data ? t("estimatePartial") : t("estimating")}</small>
      </span>
      <Link className="btn gold sm" href="/estimator">
        {t("review")}
      </Link>
      <button className="btn primary sm" type="button" onClick={() => q.openQuote()}>
        {t("request")}
      </button>
    </div>
  );
}

function QuoteDialog({ open, options, onClose }: { open: boolean; options: QuoteOpenOptions; onClose: () => void }) {
  const t = useTranslations("site.quote");
  const locale = useLocale() as Locale;
  const q = useQuote();
  const { byId, catalogue } = useSiteCatalogue();
  const [done, setDone] = useState(false);
  const est = useEstimate(q.items, q.cart.emp, open && q.count > 0);
  const close = () => {
    setDone(false);
    onClose();
  };
  const names = [
    ...q.cart.buns.map((id) => pick(catalogue?.bundles.find((b) => b.id === id)?.name, locale) || id),
    ...q.cart.svcs.map((id) => pick(byId.get(id)?.name, locale) || id),
  ];
  const appendix = names.length ? `${t("appendixTitle")}\n${[...q.cart.buns.map((id) => `- pack ${id}`), ...q.cart.svcs.map((id) => `- ${id}`)].join("\n")}\n${t("appendixCounts", { emp: q.cart.emp, veh: q.cart.veh })}` : undefined;
  return (
    <SiteDialog open={open} onClose={close} label={t("title")}>
      {done ? (
        <div className="done">
          <span className="done-ic">
            <Icon name="check-circle" size={44} />
          </span>
          <h3>{t("doneTitle")}</h3>
          <p className="muted">{t("doneText")}</p>
          <div className="row center">
            <Link className="btn primary" href="/track" onClick={close}>
              {t("goTrack")}
            </Link>
            <button className="btn ghost" type="button" onClick={close} data-autofocus="">
              {t("close")}
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="dlg-h">
            <div>
              <span className="eyebrow">{t("title")}</span>
              <h3>{t("heading")}</h3>
            </div>
            <DialogClose onClick={close} />
          </div>
          {q.count ? (
            <>
              <ul className="q-sum">
                {names.map((n) => (
                  <li key={n}>
                    <span>{n}</span>
                  </li>
                ))}
              </ul>
              <div aria-live="polite">{est.data ? <EstimateSummaryLines est={est.data} compact /> : <p className="muted small">{t("estimating")}</p>}</div>
            </>
          ) : (
            <p className="muted">{t("empty")}</p>
          )}
          <EnquiryForm
            topic="quote"
            messageRequired={q.count === 0}
            messageLabel={q.count ? t("notesOptional") : t("notesRequired")}
            initialMessage={options.note ?? ""}
            appendix={appendix}
            note={t("note")}
            submitLabel={t("send")}
            autoFocusName
            onDone={() => {
              setDone(true);
              q.clear();
            }}
            extra={
              <button className="btn ghost" type="button" onClick={close}>
                {t("cancel")}
              </button>
            }
          />
        </>
      )}
    </SiteDialog>
  );
}
