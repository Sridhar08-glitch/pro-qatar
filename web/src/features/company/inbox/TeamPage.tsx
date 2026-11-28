"use client";
import { useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/Toast";
import { isApiError } from "@/lib/api/errors";
import { requestTitle } from "@/lib/api/types";
import { Av, CDialog, Chip, EmptyBlock, ErrorBlock, LoadingBlock, PageHead, Panel, useFmt } from "../kit";
import { RequirePerm } from "../Guard";
import { useCan, useCompany, type CompanyRole } from "../CompanyProvider";
import { useApprovalRequests, useCompanyInfo, useDecide, useInvitations, useMembers, useRoles, useTeamMutations } from "./api";
import { allowed, approvalBuckets, INVITE_ROLES, MATRIX, ROLE_ORDER } from "./logic";

function useErr() {
  const t = useTranslations("company.state");
  return (e: unknown) => (isApiError(e) ? e.message : t("errorText"));
}

/** Approval queue (requests above the company threshold wait for a manager). Also embedded in the team screen. */
export function ApprovalQueue({ wide }: { wide?: boolean }) {
  const t = useTranslations("company.inbox.approvals");
  const f = useFmt();
  const toast = useToast();
  const errText = useErr();
  const can = useCan();
  const q = useApprovalRequests();
  const co = useCompanyInfo();
  const decide = useDecide();
  const [rej, setRej] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const { pending, decided } = approvalBuckets(q.data ?? []);
  const canApprove = can("requests.approve");
  const threshold = co.data?.approval;
  const approve = (ref: string) =>
    decide.mutate({ ref, decision: "approve" }, { onSuccess: () => toast.success(t("approved", { ref })), onError: (e) => toast.error(errText(e)) });
  const reject = () => {
    if (!rej) return;
    decide.mutate(
      { ref: rej, decision: "reject", note },
      {
        onSuccess: () => {
          toast.success(t("rejected", { ref: rej }));
          setRej(null);
          setNote("");
        },
        onError: (e) => toast.error(errText(e)),
      },
    );
  };
  return (
    <>
      <Panel
        className={wide ? "s12" : "s7"}
        title={t("title")}
        sub={threshold ? (threshold.required ? t("policy", { amount: f.money(threshold.threshold_minor) }) : t("policyOff")) : undefined}
        actions={<Chip tone={pending.length ? "warn" : "ok"}>{t("waiting", { count: pending.length })}</Chip>}
      >
        {q.isLoading ? <LoadingBlock rows={2} /> : null}
        {q.isError ? <ErrorBlock onRetry={() => void q.refetch()} /> : null}
        {q.data && pending.length === 0 ? (
          <div className="empty">
            <svg className="illus" viewBox="0 0 120 90" aria-hidden="true">
              <circle cx="60" cy="45" r="30" fill="var(--ok-bg)" stroke="var(--ok)" strokeWidth="3" />
              <path d="m47 46 9 9 18-20" fill="none" stroke="var(--ok)" strokeWidth="5" strokeLinecap="round" />
            </svg>
            <h3>{t("nothing")}</h3>
            <p className="muted small">{t("nothingText")}</p>
          </div>
        ) : null}
        <div aria-live="polite">
          {pending.map((r) => (
            <div className="apv" key={r.ref} data-testid={`approval-${r.ref}`}>
              <div className="grow">
                <b>{f.L(requestTitle(r))}</b>
                <small>
                  <Link href={`/company/requests/${r.ref}`} className="mono">
                    {r.ref}
                  </Link>{" "}
                  · {f.money(r.fees.total_minor)}
                  {r.subjects.length ? ` · ${r.subjects.map((s) => s.name).join(", ")}` : ""}
                </small>
              </div>
              {canApprove ? (
                <>
                  <Button variant="ghost" size="sm" onClick={() => setRej(r.ref)}>
                    {t("reject")}
                  </Button>
                  <Button size="sm" icon="check" loading={decide.isPending && decide.variables?.ref === r.ref && decide.variables.decision === "approve"} onClick={() => approve(r.ref)}>
                    {t("approve")}
                  </Button>
                </>
              ) : (
                <Chip tone="warn">{t("needsManager")}</Chip>
              )}
            </div>
          ))}
        </div>
        {decided.length ? (
          <>
            <div className="sec-t" style={{ marginTop: 18 }}>
              {t("decided")}
            </div>
            {decided.map((r) => (
              <div className="apv" key={r.ref}>
                <div className="grow">
                  <b>{f.L(requestTitle(r))}</b>
                  <small className="mono">{r.ref}</small>
                </div>
                <Chip tone={r.approval.status === "approved" ? "ok" : "bad"}>{r.approval.status === "approved" ? t("statusApproved") : t("statusRejected")}</Chip>
              </div>
            ))}
          </>
        ) : null}
      </Panel>
      <CDialog
        open={rej !== null}
        onClose={() => setRej(null)}
        title={t("rejectTitle")}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRej(null)}>
              {t("cancel")}
            </Button>
            <Button loading={decide.isPending} onClick={reject}>
              {t("reject")}
            </Button>
          </>
        }
      >
        <p className="muted" style={{ marginBottom: 12 }}>
          {rej}
        </p>
        <label className="field">
          <span>{t("reason")}</span>
          <textarea className="input" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
      </CDialog>
    </>
  );
}

export function ApprovalsPage() {
  const t = useTranslations("company.inbox.approvals");
  return (
    <RequirePerm any={["requests.approve", "team.view"]}>
      <PageHead title={t("pageTitle")} sub={t("pageSub")}>
        <Button href="/company/team" variant="ghost" icon="users">
          {t("toTeam")}
        </Button>
      </PageHead>
      <div className="g12">
        <ApprovalQueue wide />
      </div>
    </RequirePerm>
  );
}

function InviteDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTranslations("company.inbox.team");
  const tr = useTranslations("company.inbox.roles");
  const toast = useToast();
  const errText = useErr();
  const { invite } = useTeamMutations();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<CompanyRole>("hr");
  const [fieldErr, setFieldErr] = useState<string | null>(null);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setFieldErr(t("emailInvalid"));
      return;
    }
    setFieldErr(null);
    invite.mutate(
      { email, role },
      {
        onSuccess: () => {
          toast.success(t("invited", { email }));
          setEmail("");
          onClose();
        },
        onError: (er) => setFieldErr(isApiError(er) ? (er.fields?.email?.[0] ?? er.message) : errText(er)),
      },
    );
  };
  return (
    <CDialog
      open={open}
      onClose={onClose}
      title={t("inviteTitle")}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button type="submit" form="invf" loading={invite.isPending}>
            {t("sendInvite")}
          </Button>
        </>
      }
    >
      <form id="invf" noValidate className="stack" onSubmit={submit}>
        <label className="field">
          <span>{t("workEmail")}</span>
          <input className={fieldErr ? "input invalid" : "input"} name="mail" type="email" dir="ltr" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!fieldErr} aria-describedby="inv-err" />
        </label>
        <label className="field">
          <span>{t("role")}</span>
          <select className="input" name="role" value={role} onChange={(e) => setRole(e.target.value as CompanyRole)}>
            {INVITE_ROLES.map((k) => (
              <option key={k} value={k}>
                {tr(k)}
              </option>
            ))}
          </select>
        </label>
        <div className="err" id="inv-err" role="alert">
          {fieldErr}
        </div>
      </form>
    </CDialog>
  );
}

export function TeamPage() {
  const t = useTranslations("company.inbox.team");
  const tr = useTranslations("company.inbox.roles");
  const f = useFmt();
  const toast = useToast();
  const errText = useErr();
  const { can, me } = useCompany();
  const manage = can("team.manage");
  const members = useMembers();
  const invites = useInvitations(true);
  const roles = useRoles();
  const m = useTeamMutations();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [removing, setRemoving] = useState<number | null>(null);
  const active = (members.data ?? []).filter((x) => x.is_active);
  const myUser = me?.id;
  const rm = active.find((x) => x.id === removing);
  return (
    <RequirePerm any={["team.view"]}>
      <PageHead title={t("title")} sub={t("sub")}>
        {manage ? (
          <Button icon="plus" onClick={() => setInviteOpen(true)}>
            {t("invite")}
          </Button>
        ) : null}
      </PageHead>
      <div className="g12">
        {can("requests.approve") || can("requests.view") ? <ApprovalQueue /> : null}
        <Panel className="s5" title={t("members")} sub={t("membersSub", { count: active.length })}>
          {members.isLoading ? <LoadingBlock rows={3} /> : null}
          {members.isError ? <ErrorBlock onRetry={() => void members.refetch()} /> : null}
          {active.map((x) => {
            const name = f.ar ? (x.user.full_name_ar ?? x.user.full_name) : x.user.full_name;
            return (
              <div className="nx" key={x.id} data-testid={`member-${x.id}`}>
                <Av name={x.user.full_name} />
                <div className="t">
                  <b>{name}</b>
                  <small dir="ltr">{x.user.email}</small>
                </div>
                {manage && x.user.id !== myUser ? (
                  <>
                    <select className="input" style={{ width: "auto", minHeight: 36 }} aria-label={t("changeRole", { name })} value={x.role} onChange={(e) => m.update.mutate({ id: x.id, role: e.target.value }, { onSuccess: () => toast.success(t("roleChanged", { name })), onError: (er) => toast.error(errText(er)) })}>
                      {ROLE_ORDER.map((k) => (
                        <option key={k} value={k}>
                          {tr(k)}
                        </option>
                      ))}
                    </select>
                    <Button variant="ghost" size="sm" aria-label={t("remove", { name })} onClick={() => setRemoving(x.id)}>
                      <Icon name="x" size={16} />
                    </Button>
                  </>
                ) : (
                  <Chip tone={x.role === "owner" ? "gold" : "info"}>{tr(x.role)}</Chip>
                )}
              </div>
            );
          })}
          {invites.data && invites.data.length ? (
            <>
              <div className="sec-t" style={{ marginTop: 16 }}>
                {t("pendingInvites")}
              </div>
              {invites.data.map((i) => (
                <div className="nx" key={i.id} data-testid={`invite-${i.id}`}>
                  <Av name={i.email} />
                  <div className="t">
                    <b dir="ltr">{i.email}</b>
                    <small>{t("expires", { date: f.date(i.expires_at) })}</small>
                  </div>
                  <Chip tone="plain">{tr(i.role)}</Chip>
                  {manage ? (
                    <Button variant="ghost" size="sm" onClick={() => m.revoke.mutate(i.id, { onSuccess: () => toast.success(t("revoked")), onError: (er) => toast.error(errText(er)) })}>
                      {t("revoke")}
                    </Button>
                  ) : null}
                </div>
              ))}
            </>
          ) : null}
          {members.data && active.length === 0 ? <EmptyBlock icon="users" title={t("emptyTitle")} text={t("emptyText")} /> : null}
        </Panel>
        <Panel className="s12" title={t("matrixTitle")} sub={t("matrixSub")}>
          <div className="table-wrap">
            <table className="matrix">
              <caption className="sr-only">{t("matrixTitle")}</caption>
              <thead>
                <tr>
                  <th />
                  {ROLE_ORDER.map((k) => (
                    <th key={k}>{tr(k)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {MATRIX.map((row) => (
                  <tr key={row.id}>
                    <td>{t(`perm.${row.id}`)}</td>
                    {ROLE_ORDER.map((k) => (
                      <td key={k}>
                        {allowed(roles.data, k, row.perms) ? (
                          <span className="perm-y" role="img" aria-label={t("allowed")}>
                            <Icon name="check-circle" size={20} />
                          </span>
                        ) : (
                          <span className="perm-n" role="img" aria-label={t("notAllowed")}>
                            –
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {roles.isError ? <p className="muted small">{t("matrixUnavailable")}</p> : null}
        </Panel>
      </div>
      <InviteDialog open={inviteOpen} onClose={() => setInviteOpen(false)} />
      <CDialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        dismissOnScrim={false}
        title={t("removeTitle")}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRemoving(null)}>
              {t("cancel")}
            </Button>
            <Button
              variant="danger"
              loading={m.remove.isPending}
              onClick={() =>
                removing !== null &&
                m.remove.mutate(removing, {
                  onSuccess: () => {
                    toast.success(t("removed"));
                    setRemoving(null);
                  },
                  onError: (er) => {
                    toast.error(isApiError(er) && er.code === "last_owner" ? t("lastOwner") : errText(er));
                    setRemoving(null);
                  },
                })
              }
            >
              {t("removeConfirm")}
            </Button>
          </>
        }
      >
        <p>{t("removeText", { name: rm ? (f.ar ? (rm.user.full_name_ar ?? rm.user.full_name) : rm.user.full_name) : "" })}</p>
      </CDialog>
    </RequirePerm>
  );
}
