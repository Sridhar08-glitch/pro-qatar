"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import {
  Avatar,
  Badge,
  BarChart,
  Breadcrumbs,
  Button,
  Calendar,
  Card,
  CardBody,
  CardHeader,
  Checkbox,
  Combobox,
  CommandPalette,
  DocumentCard,
  DonutChart,
  Drawer,
  Dialog,
  EmptyState,
  IconButton,
  Input,
  LineChart,
  Menu,
  Pagination,
  PriceTag,
  ProgressBar,
  ProgressRing,
  RadioGroup,
  Select,
  SkeletonList,
  Sparkline,
  Stepper,
  Switch,
  Table,
  Tabs,
  Textarea,
  Timeline,
  Tooltip,
  Tracker,
  UploadDropzone,
  useCommandShortcut,
  useGridState,
  useToast,
  ICON_NAMES,
  Icon,
  type Column,
} from "@/components/ui";
import type { UploadEntry } from "@/hooks/useUpload";
import { FeeBreakdown } from "@/components/domain/FeeBreakdown";
import s from "./StyleGuide.module.css";

interface Row {
  id: string;
  name: string;
  value: number;
}
const ROWS: Row[] = [
  { id: "a", name: "Alpha", value: 42 },
  { id: "b", name: "Beta", value: 7 },
  { id: "c", name: "Gamma", value: 19 },
];
const FLOW = ["Request received", "Documents check", "Submitted", "In process", "Ready", "Delivered"].map((en, i) => ({ n: i + 1, label: { en, ar: ["تم استلام الطلب", "مراجعة المستندات", "تم التقديم", "قيد المعالجة", "جاهز", "تم التسليم"][i] ?? en } }));
const ENTRIES: UploadEntry[] = [
  { id: "1", name: "passport.pdf", size: 240_000, state: "uploading", progress: 0.45 },
  { id: "2", name: "qid-front.jpg", size: 880_000, state: "checking", progress: 1 },
  { id: "3", name: "qid-back.png", size: 910_000, state: "accepted", progress: 1 },
  { id: "4", name: "scan.pdf", size: 120_000, state: "rejected", progress: 1, reason: { code: "content" } },
];

/** Living style guide: every shared component, in the current language and theme (toggles are in the header). */
export function StyleGuide() {
  const t = useTranslations("styleguide");
  const toast = useToast();
  const [dialog, setDialog] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [palette, setPalette] = useState(false);
  const [tab, setTab] = useState("t1");
  const [radio, setRadio] = useState("a");
  const [combo, setCombo] = useState<string | null>(null);
  const [on, setOn] = useState(true);
  const [date, setDate] = useState<string | null>(null);
  const grid = useGridState(ROWS, { accessors: { name: (r) => r.name, value: (r) => r.value }, getId: (r) => r.id, pageSize: 2 });
  useCommandShortcut(() => setPalette(true));
  const cols: Column<Row>[] = [
    { key: "name", header: t("colName"), sortable: true, cell: (r) => r.name },
    { key: "value", header: t("colValue"), sortable: true, numeric: true, cell: (r) => r.value },
  ];
  const bars = ["Jan", "Feb", "Mar", "Apr", "May", "Jun"].map((label, i) => ({ label, value: [12, 18, 9, 24, 16, 30][i] ?? 0, value2: [5, 8, 4, 9, 7, 12][i] }));
  return (
    <div className={s.page}>
      <header className={s.head}>
        <h1 className="display">{t("title")}</h1>
        <p>{t("lead")}</p>
        <div className="row wrap" style={{ marginTop: 12 }}>
          <Button variant="ghost" size="sm" onClick={() => setPalette(true)}>
            {t("paletteOpen")}
          </Button>
          <span className="small muted">{t("shortcutHint")}</span>
        </div>
      </header>

      <section className={s.section} aria-labelledby="sg-buttons">
        <h2 id="sg-buttons">{t("buttons")}</h2>
        <div className={s.row}>
          {(["primary", "dark", "gold", "ghost", "soft", "danger", "whatsapp", "link"] as const).map((v) => (
            <Button key={v} variant={v}>
              {v}
            </Button>
          ))}
          <Button size="sm" icon="plus">sm</Button>
          <Button size="lg" iconEnd="arrow">lg</Button>
          <Button loading>loading</Button>
          <Button disabled>disabled</Button>
          <IconButton icon="bell" label={t("sampleLabel")} bordered badge />
        </div>
        <div className={s.row} aria-label="icons">
          {ICON_NAMES.map((n) => (
            <span key={n} title={n} style={{ color: "var(--ink-2)" }}>
              <Icon name={n} size={22} />
            </span>
          ))}
        </div>
      </section>

      <section className={s.section} aria-labelledby="sg-badges">
        <h2 id="sg-badges">{t("badges")}</h2>
        <div className={s.row}>
          {(["neutral", "ok", "warn", "bad", "info", "gold"] as const).map((tn) => (
            <Badge key={tn} tone={tn}>
              {tn}
            </Badge>
          ))}
          <Badge tone="ok" icon="check-circle">icon</Badge>
        </div>
        <div className={s.swatches} aria-hidden="true">
          {["--bg", "--bg-2", "--surface-2", "--line", "--ink", "--ink-3", "--accent", "--gold-500", "--ok", "--warn", "--bad", "--info"].map((v) => (
            <div key={v} className={s.sw}>
              <i style={{ background: `var(${v})` }} />
              <span>{v}</span>
            </div>
          ))}
        </div>
      </section>

      <section className={s.section} aria-labelledby="sg-cards">
        <h2 id="sg-cards">{t("cards")}</h2>
        <div className={s.grid2}>
          <Card>
            <CardHeader title={t("sampleLabel")} subtitle={t("sampleText")} action={<Avatar name={t("sampleName")} />} />
            <CardBody>
              <div className="stack">
                <ProgressBar value={64} label={t("sampleLabel")} />
                <ProgressBar value={90} tone="ok" label={t("sampleLabel")} />
                <ProgressBar value={30} tone="warn" label={t("sampleLabel")} />
              </div>
            </CardBody>
          </Card>
          <Card pad>
            <div className="row">
              <ProgressRing value={72} label={t("ring")} />
              <Sparkline values={[3, 5, 4, 8, 7, 11]} label={t("sampleLabel")} />
            </div>
          </Card>
        </div>
      </section>

      <section className={s.section} aria-labelledby="sg-forms">
        <h2 id="sg-forms">{t("forms")}</h2>
        <div className={s.grid2}>
          <Input label={t("sampleLabel")} hint={t("sampleText")} placeholder={t("sampleText")} />
          <Input label={t("sampleLabel")} error={t("sampleText")} defaultValue="x" required />
          <Select label={t("sampleLabel")} options={[{ value: "a", label: t("optionA") }, { value: "b", label: t("optionB") }]} placeholder={t("choose")} defaultValue="" />
          <Combobox label={t("sampleLabel")} items={[{ value: "a", label: t("optionA") }, { value: "b", label: t("optionB") }]} value={combo} onChange={setCombo} placeholder={t("choose")} />
          <Textarea label={t("sampleLabel")} optional />
          <div className="stack">
            <Checkbox label={t("sampleLabel")} hint={t("sampleText")} />
            <Switch label={t("sampleLabel")} checked={on} onChange={(e) => setOn(e.target.checked)} />
          </div>
          <RadioGroup legend={t("sampleLabel")} name="sg-radio" value={radio} onChange={setRadio} options={[{ value: "a", label: t("optionA"), hint: t("sampleText") }, { value: "b", label: t("optionB") }]} />
        </div>
      </section>

      <section className={s.section} aria-labelledby="sg-upload">
        <h2 id="sg-upload">{t("upload")}</h2>
        <UploadDropzone label={t("sampleLabel")} entries={ENTRIES} onFiles={() => undefined} onRetry={() => undefined} onRemove={() => undefined} />
      </section>

      <section className={s.section} aria-labelledby="sg-docs">
        <h2 id="sg-docs">{t("documents")}</h2>
        <div className={s.grid2}>
          {(["requested", "uploaded", "under_review", "approved", "rejected", "expired"] as const).map((st) => (
            <DocumentCard key={st} name={{ en: "Passport copy", ar: "نسخة جواز السفر" }} status={st} expiry={st === "approved" ? "2027-05-01" : null} rejectionReason={st === "rejected" ? { en: "The image is too blurry.", ar: "الصورة غير واضحة." } : null} />
          ))}
        </div>
      </section>

      <section className={s.section} aria-labelledby="sg-tracker">
        <h2 id="sg-tracker">{t("tracker")}</h2>
        <Tracker stages={FLOW} stage={3} eta="12 Dec" />
        <div style={{ maxWidth: 360 }}>
          <Tracker stages={FLOW} stage={4} vertical />
        </div>
        <Stepper label={t("sampleLabel")} current={2} steps={[{ id: 1, label: t("optionA") }, { id: 2, label: t("optionB") }, { id: 3, label: t("sampleLabel") }]} />
      </section>

      <section className={s.section} aria-labelledby="sg-prices">
        <h2 id="sg-prices">{t("prices")}</h2>
        <div className={s.row} style={{ alignItems: "flex-start", gap: 32 }}>
          <PriceTag amountMinor={45000} status="verified" lastVerifiedAt="2026-11-12" sourceUrl="https://example.test/source" />
          <PriceTag amountMinor={45000} status="indicative" sourceUrl="https://example.test/source" />
          <PriceTag amountMinor={null} status="to_confirm" />
        </div>
        <div style={{ maxWidth: 560 }}>
          <FeeBreakdown
            lines={[
              { id: 1, kind: "service_fee", description: { en: "Our service fee", ar: "رسوم خدمتنا" }, quantity: 1, unit_minor: 25000, amount_minor: 25000, authority: null, gov_paid_minor: null, receipt_url: null, at_cost: false },
              { id: 2, kind: "gov_fee", description: { en: "Government fee", ar: "الرسوم الحكومية" }, quantity: 1, unit_minor: 30000, amount_minor: 30000, authority: "MOI", gov_paid_minor: null, receipt_url: null, at_cost: true },
            ]}
            govStatus="indicative"
            govSourceUrl="https://example.test/source"
          />
        </div>
      </section>

      <section className={s.section} aria-labelledby="sg-tabs">
        <h2 id="sg-tabs">{t("tabsTable")}</h2>
        <Tabs label={t("tabs")} value={tab} onChange={setTab} tabs={[{ id: "t1", label: t("tab1"), count: 3 }, { id: "t2", label: t("tab2") }, { id: "t3", label: t("tab3") }]} />
        <Tabs label={t("tabs")} variant="underline" value={tab} onChange={setTab} tabs={[{ id: "t1", label: t("tab1") }, { id: "t2", label: t("tab2") }, { id: "t3", label: t("tab3") }]} />
        <Table caption={t("tabsTable")} columns={cols} rows={grid.visible} getId={(r) => r.id} sort={grid.sort} onSort={grid.toggleSort} selectable selected={grid.selected} onToggleRow={grid.toggleRow} onToggleAll={grid.toggleAllVisible} allSelected={grid.allVisibleSelected} />
        <Pagination page={grid.page} pages={grid.pages} onChange={grid.setPage} total={grid.total} />
        <Breadcrumbs label="breadcrumbs" items={[{ label: t("title"), href: "/styleguide" }, { label: t("tabsTable") }]} />
      </section>

      <section className={s.section} aria-labelledby="sg-overlays">
        <h2 id="sg-overlays">{t("overlays")}</h2>
        <div className={s.row}>
          <Button variant="soft" onClick={() => setDialog(true)}>{t("openDialog")}</Button>
          <Button variant="soft" onClick={() => setDrawer(true)}>{t("openDrawer")}</Button>
          <Button variant="soft" onClick={() => toast.success(t("toastTitle"), t("toastText"))}>{t("showToast")}</Button>
          <Menu label={t("menu")} trigger={(p) => <Button variant="ghost" iconEnd="chevron-down" {...p}>{t("menu")}</Button>} items={[{ id: "1", label: t("optionA"), icon: "check", onSelect: () => undefined }, { id: "2", label: t("optionB"), onSelect: () => undefined }, { id: "3", label: t("cancel"), danger: true, separatorBefore: true, onSelect: () => undefined }]} />
          <Tooltip text={t("sampleText")}>
            <Button variant="ghost">{t("hover")}</Button>
          </Tooltip>
        </div>
        <Dialog open={dialog} onClose={() => setDialog(false)} title={t("openDialog")} description={t("dialogText")} footer={<><Button variant="ghost" onClick={() => setDialog(false)}>{t("cancel")}</Button><Button onClick={() => setDialog(false)}>{t("confirm")}</Button></>}>
          <Input label={t("sampleLabel")} />
        </Dialog>
        <Drawer open={drawer} onClose={() => setDrawer(false)} title={t("openDrawer")}>
          <p>{t("dialogText")}</p>
        </Drawer>
      </section>

      <section className={s.section} aria-labelledby="sg-charts">
        <h2 id="sg-charts">{t("charts")}</h2>
        <div className={s.grid2}>
          <Card pad>
            <h3 style={{ fontSize: 15, marginBottom: 8 }}>{t("chartBar")}</h3>
            <BarChart data={bars} ariaLabel={t("chartBar")} series={[t("seriesA"), t("seriesB")]} />
          </Card>
          <Card pad>
            <h3 style={{ fontSize: 15, marginBottom: 8 }}>{t("chartLine")}</h3>
            <LineChart data={bars} ariaLabel={t("chartLine")} />
          </Card>
          <Card pad>
            <h3 style={{ fontSize: 15, marginBottom: 8 }}>{t("chartDonut")}</h3>
            <DonutChart ariaLabel={t("chartDonut")} center="74" segments={[{ label: t("seriesA"), value: 40, color: "var(--accent)" }, { label: t("seriesB"), value: 25, color: "var(--gold-500)" }, { label: t("sampleLabel"), value: 9, color: "var(--line-strong)" }]} />
          </Card>
        </div>
      </section>

      <section className={s.section} aria-labelledby="sg-cal">
        <h2 id="sg-cal">{t("calendarTimeline")}</h2>
        <div className={s.grid2}>
          <Card pad>
            <Calendar selected={date} onSelect={setDate} events={{ [new Date().toISOString().slice(0, 10)]: [{ tone: "warn", label: t("event") }] }} />
          </Card>
          <Card pad>
            <Timeline label={t("calendarTimeline")} events={[{ id: "1", title: t("event"), text: t("sampleText"), when: "09:12", tone: "ok", icon: "check-circle" }, { id: "2", title: t("event"), text: t("sampleText"), when: "08:40", tone: "warn", icon: "alert" }, { id: "3", title: t("event"), when: "08:00", tone: "info", icon: "chat" }]} />
          </Card>
        </div>
      </section>

      <section className={s.section} aria-labelledby="sg-states">
        <h2 id="sg-states">{t("states")}</h2>
        <div className={s.grid2}>
          <EmptyState icon="file" title={t("empty")} text={t("emptyText")} action={<Button variant="soft">{t("choose")}</Button>} />
          <SkeletonList rows={3} label={t("states")} />
        </div>
      </section>
      <CommandPalette open={palette} onClose={() => setPalette(false)} commands={[{ id: "1", label: t("optionA"), group: t("menu"), icon: "check", run: () => toast.success(t("optionA")) }, { id: "2", label: t("optionB"), group: t("menu"), run: () => toast.success(t("optionB")) }]} />
    </div>
  );
}
