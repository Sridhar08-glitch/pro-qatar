"use client";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useAuth } from "@/components/auth/AuthProvider";
import { Icon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/Toast";
import { requestsApi } from "@/lib/api";
import { fieldErrors, isApiError } from "@/lib/api/errors";
import type { CreateRequestInput, Service, ServiceRequest } from "@/lib/api/types";
import { isValidQatarPhone } from "@/lib/format";
import { pick, type Locale } from "@/lib/i18n/config";
import * as p from "./api";
import { useFamily, useIndividual } from "./hooks";
import { OcrScan } from "./OcrScan";
import { Ico } from "./ui";

const PLATE = ["veh-renew", "veh-new", "veh-transfer", "veh-inspect", "fines"];
const SPONSORED = ["family-visa", "parents-visa", "family-renew", "domestic-visa", "visit-family"];
const DOCTYPE = ["attest-mofa", "attest-embassy", "translate", "notarise"];

function Fld({ id, label, error, hint, children }: { id: string; label: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className={`field ${error ? "invalid" : ""}`} htmlFor={id}>
      <span>{label}</span>
      {children}
      {hint ? <span className="hint">{hint}</span> : null}
      {error ? <span className="err" role="alert" style={{ display: "block" }}>{error}</span> : null}
    </label>
  );
}

/**
 * Details step: who it is for, the contact number, the QID (optionally read from a photo), delivery choice and address, and the extra
 * facts some services need (plate number, sponsored person, which document). Extra facts travel in the request note to the officer.
 */
export function ApplyDetails({ title, serviceIds, bundleId, service, defaultFor, onCreated, onBack }: { title: string; serviceIds: string[]; bundleId?: string | null; service?: Service; defaultFor?: string | null; onCreated: (r: ServiceRequest) => void; onBack: () => void }) {
  const t = useTranslations("apply.details");
  const tp = useTranslations("personal");
  const locale = useLocale() as Locale;
  const toast = useToast();
  const { user } = useAuth();
  const family = useFamily();
  const ind = useIndividual();
  const [who, setWho] = useState<string>(defaultFor && /^\d+$/.test(defaultFor) ? defaultFor : "self");
  const [phone, setPhone] = useState<string>("");
  const [qid, setQid] = useState<string | null>(null);
  const [delivery, setDelivery] = useState<"courier" | "pickup">("courier");
  const [address, setAddress] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [plate, setPlate] = useState("");
  const [sponsored, setSponsored] = useState("");
  const [rel, setRel] = useState("spouse");
  const [docType, setDocType] = useState("birth");
  const [errs, setErrs] = useState<Record<string, string>>({});
  const has = (list: string[]) => serviceIds.some((id) => list.includes(id));
  const phoneVal = phone || user?.phone || "";
  const qidVal = qid ?? ind.data?.qid_number ?? "";
  const addrVal = address ?? ind.data?.delivery_address ?? "";
  const selfSelected = who === "self";

  const create = useMutation({
    mutationFn: async () => {
      if (phone && phone !== user?.phone) await p.patchMe({ phone }).catch(() => undefined);
      if (selfSelected && qid !== null && qid !== ind.data?.qid_number) await p.patchIndividual({ qid_number: qid }).catch(() => undefined);
      const extra: string[] = [];
      if (has(PLATE) && plate.trim()) extra.push(`${tp("apply.plate")}: ${plate.trim()}`);
      if (has(SPONSORED) && sponsored.trim()) extra.push(`${tp("apply.sponsored")}: ${sponsored.trim()} (${tp(`apply.rel.${rel}`)})`);
      if (has(DOCTYPE)) extra.push(`${tp("apply.docType")}: ${tp(`apply.doc.${docType}`)}`);
      const note = [...extra, notes.trim()].filter(Boolean).join("\n");
      const input: CreateRequestInput = {
        ...(bundleId ? { bundle: bundleId } : { service: serviceIds[0] }),
        family_ids: selfSelected ? undefined : [Number(who)],
        note: note || undefined,
        delivery: { method: delivery, ...(delivery === "courier" && addrVal.trim() ? { address: addrVal.trim() } : {}) },
      };
      return requestsApi.createRequest(input);
    },
    onSuccess: onCreated,
    onError: (e) => {
      const code = isApiError(e) ? e.code : "";
      setErrs(fieldErrors(e));
      toast.error(t("failed"), code === "quote_required" ? t("quoteRequired") : e instanceof Error ? e.message : undefined);
    },
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const n: Record<string, string> = {};
    if (phoneVal.trim() && !isValidQatarPhone(phoneVal) && phone) n.phone = t("phoneInvalid");
    if (qid !== null && qid.trim() && !/^\d{11}$/.test(qid.trim()) && qid !== ind.data?.qid_number) n.qid = tp("fam.qidError");
    if (has(PLATE) && !/\d{3,}/.test(plate)) n.plate = tp("apply.plateError");
    if (has(SPONSORED) && sponsored.trim().length < 3) n.sponsored = tp("apply.sponsoredError");
    setErrs(n);
    if (Object.keys(n).length === 0) create.mutate();
  };

  return (
    <form onSubmit={submit} noValidate aria-labelledby="details-h" className="stack-lg">
      <div className="page-h" style={{ marginTop: 0 }}>
        <h1 id="details-h" style={{ fontSize: 22 }}>{t("title")}</h1>
        <p>{tp("apply.detailsLead", { service: title })}</p>
      </div>
      {bundleId ? (
        <div className="banner info" role="note">
          <span className="ic"><Icon name="sparkle" size={22} /></span>
          <div className="grow"><b>{tp("apply.packBanner", { n: serviceIds.length })}</b></div>
        </div>
      ) : null}
      <OcrScan
        onResult={(r) => {
          if (r.qid) setQid(r.qid);
        }}
      />
      <div className="formgrid">
        <Fld id="ap-who" label={tp("apply.for")}>
          <select id="ap-who" className="input" value={who} onChange={(e) => setWho(e.target.value)}>
            <option value="self">{user?.name ?? t("me")} ({t("me")})</option>
            {(family.data ?? []).map((m) => (
              <option key={m.id} value={String(m.id)}>{pick(m.name, locale)} ({t(`relation.${m.relation}`)})</option>
            ))}
          </select>
        </Fld>
        {selfSelected ? (
          <Fld id="ap-qid" label={tp("apply.qid")} error={errs.qid} hint={tp("apply.qidHint")}>
            <input id="ap-qid" className={`input ${qid !== null && qid !== ind.data?.qid_number ? "ocr-filled" : ""}`} value={qidVal} onChange={(e) => setQid(e.target.value.replace(/\s/g, ""))} inputMode="numeric" maxLength={14} dir="ltr" style={{ textAlign: "start" }} autoComplete="off" />
          </Fld>
        ) : null}
        <Fld id="ap-phone" label={t("phone")} error={errs.phone} hint={t("phoneHint")}>
          <input id="ap-phone" className="input" value={phoneVal} onChange={(e) => setPhone(e.target.value)} inputMode="tel" dir="ltr" style={{ textAlign: "start" }} autoComplete="tel" placeholder="5512 7741" />
        </Fld>
        {has(PLATE) ? (
          <Fld id="ap-plate" label={tp("apply.plate")} error={errs.plate}>
            <input id="ap-plate" className="input" value={plate} onChange={(e) => setPlate(e.target.value)} inputMode="numeric" autoComplete="off" placeholder="482 193" />
          </Fld>
        ) : null}
        {has(SPONSORED) ? (
          <>
            <Fld id="ap-sp" label={tp("apply.sponsored")} error={errs.sponsored}>
              <input id="ap-sp" className="input" value={sponsored} onChange={(e) => setSponsored(e.target.value)} autoComplete="off" />
            </Fld>
            <Fld id="ap-rel" label={tp("apply.relationship")}>
              <select id="ap-rel" className="input" value={rel} onChange={(e) => setRel(e.target.value)}>
                {["spouse", "child", "parent", "worker"].map((r) => (
                  <option key={r} value={r}>{tp(`apply.rel.${r}`)}</option>
                ))}
              </select>
            </Fld>
          </>
        ) : null}
        {has(DOCTYPE) ? (
          <Fld id="ap-doc" label={tp("apply.docType")}>
            <select id="ap-doc" className="input" value={docType} onChange={(e) => setDocType(e.target.value)}>
              {["birth", "marriage", "degree", "other"].map((r) => (
                <option key={r} value={r}>{tp(`apply.doc.${r}`)}</option>
              ))}
            </select>
          </Fld>
        ) : null}
      </div>
      <div>
        <h2 style={{ fontSize: 16, margin: "6px 0 10px" }}>{tp("apply.deliveryTitle")}</h2>
        <div className="choice" role="radiogroup" aria-label={tp("apply.deliveryTitle")}>
          {(["courier", "pickup"] as const).map((m) => (
            <button key={m} type="button" className="opt" role="radio" aria-checked={delivery === m} onClick={() => setDelivery(m)}>
              <span className="rd" />
              <Icon name={m === "courier" ? "truck" : "pin"} size={22} />
              <div className="grow">
                <div className="t">{m === "courier" ? t("deliveryHome") : t("deliveryPickup")}</div>
                <div className="s">{m === "courier" ? t("deliveryHomeHint") : t("deliveryPickupHint")}</div>
              </div>
            </button>
          ))}
        </div>
      </div>
      {delivery === "courier" ? (
        <Fld id="ap-addr" label={tp("apply.address")} hint={tp("apply.addressHint")}>
          <input id="ap-addr" className="input" value={addrVal} onChange={(e) => setAddress(e.target.value)} autoComplete="street-address" />
        </Fld>
      ) : null}
      <Fld id="ap-notes" label={`${t("notes")} (${tp("common.optional")})`}>
        <textarea id="ap-notes" className="input" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
      </Fld>
      {service ? (
        <p className="tiny muted" style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <Ico name="clock" size={14} />
          {service.days.min !== null && service.days.max !== null ? tp("apply.timing", { min: service.days.min, max: service.days.max }) : tp("apply.timingTbc")}
        </p>
      ) : null}
      <div className="wiz-foot">
        <button type="button" className="btn ghost" onClick={onBack} style={{ flex: "0 0 auto", minWidth: 96 }}>{t("back")}</button>
        <button type="submit" className="btn primary" disabled={create.isPending}>
          {create.isPending ? tp("common.saving") : t("continue")} <span className="flip"><Icon name="arrow" size={18} /></span>
        </button>
      </div>
    </form>
  );
}
