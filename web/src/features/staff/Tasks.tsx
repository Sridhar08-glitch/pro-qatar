"use client";
import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/forms/Input";
import * as A from "./api";
import { Panel, QueryBoundary, Seg, css as s, useCan, useLoc, useNotify } from "./kit";

/** "My tasks": tasks assigned to or created by me (GET /staff/tasks/). Managers and admins can switch to everyone's. */
export function MyTasks() {
  const t = useTranslations("staff.tasks");
  const { d } = useLoc();
  const qc = useQueryClient();
  const { ok, fail } = useNotify();
  const manager = useCan("audit"); // managers and admins hold staff.tasks.all
  const [status, setStatus] = useState<"open" | "done">("open");
  const [all, setAll] = useState(false);
  const [add, setAdd] = useState(false);
  const q = useQuery({ queryKey: ["staff", "tasks", status, all], queryFn: ({ signal }) => A.listTasks({ status, ...(all ? { scope: "all" } : {}) }, signal), retry: false });
  const refresh = () => qc.invalidateQueries({ queryKey: ["staff", "tasks"] });
  // the checkbox flips at once (optimistic) and settles on what the server says after the refetch
  const [flipped, setFlipped] = useState<Set<number>>(new Set());
  const flip = (id: number, on: boolean) => setFlipped((c) => { const n = new Set(c); if (on) n.add(id); else n.delete(id); return n; });
  const tick = useMutation({
    mutationFn: (x: A.StaffTask) => A.completeTask(x.id, x.done),
    onMutate: (x) => flip(x.id, true),
    onSuccess: async (r) => { ok(r.done ? t("done") : t("reopened")); await refresh(); },
    onError: fail,
    onSettled: (_r, _e, x) => flip(x.id, false),
  });
  const del = useMutation({ mutationFn: (id: number) => A.deleteTask(id), onSuccess: () => { ok(t("deleted")); void refresh(); }, onError: fail });
  const rows = q.data?.results ?? [];
  return (
    <Panel title={t("title")} id="ov-tasks" flush
      right={<><Seg label={t("filter")} value={status} onChange={setStatus} options={[["open", t("open")], ["done", t("doneTab")]]} /><Button size="sm" variant="soft" icon="plus" onClick={() => setAdd(true)}>{t("add")}</Button></>}>
      {manager ? <div className={s.toolbar}><Checkbox label={t("everyone")} checked={all} onChange={(e) => setAll(e.target.checked)} /></div> : null}
      <QueryBoundary q={q} rows={3}>
        {rows.length === 0 ? <div className={s.body}><EmptyState icon="check-circle" title={status === "open" ? t("emptyTitle") : t("emptyDone")} text={status === "open" ? t("emptyText") : undefined} /></div> : (
          <ul className={s.list} data-testid="task-list">
            {rows.map((x) => (
              <li key={x.id}>
                <Checkbox label={<span className={s.sr}>{t("tick", { title: x.title })}</span>} checked={x.done !== flipped.has(x.id)} onChange={() => tick.mutate(x)} />
                <div className={s.grow}>
                  <b style={x.done ? { textDecoration: "line-through" } : undefined}>{x.title}</b>
                  <div className={`${s.small} ${s.muted}`}>
                    {x.due_date ? d(x.due_date) : t("noDue")}
                    {x.assignee ? ` · ${x.assignee.name}` : ""}
                    {x.request ? <> · <Link className={`${s.lnk} ${s.mono}`} href={`/staff/requests/${x.request}`}>{x.request}</Link></> : null}
                    {x.company ? <> · <Link className={s.lnk} href={`/staff/companies/${x.company.id}`}>{x.company.name}</Link></> : null}
                    {x.individual ? ` · ${x.individual.name}` : ""}
                  </div>
                  {x.notes ? <div className={s.small}>{x.notes}</div> : null}
                </div>
                {x.overdue && !x.done ? <Badge tone="bad">{t("overdue")}</Badge> : null}
                <Button size="sm" variant="ghost" icon="x" aria-label={t("delete", { title: x.title })} loading={del.isPending && del.variables === x.id} onClick={() => del.mutate(x.id)} />
              </li>
            ))}
          </ul>
        )}
      </QueryBoundary>
      {add ? <AddTask onClose={() => setAdd(false)} onDone={() => { setAdd(false); void refresh(); }} /> : null}
    </Panel>
  );
}

function AddTask({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const t = useTranslations("staff.tasks");
  const tc = useTranslations("staff.common");
  const { bi } = useLoc();
  const { ok, fail } = useNotify();
  const assign = useCan("assign");
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [due, setDue] = useState("");
  const [who, setWho] = useState("");
  const [request, setRequest] = useState("");
  const team = useQuery({ queryKey: ["staff", "users-lite"], queryFn: () => A.listStaffUsers(), staleTime: 300_000, retry: false, enabled: assign });
  const create = useMutation({
    mutationFn: () => A.createTask({ title: title.trim(), ...(notes.trim() ? { notes: notes.trim() } : {}), ...(due ? { due_date: due } : {}), ...(who ? { assignee: Number(who) } : {}), ...(request.trim() ? { request: request.trim() } : {}) }),
    onSuccess: () => { ok(t("added")); onDone(); },
    onError: fail,
  });
  return (
    <Dialog open onClose={onClose} title={t("addTitle")} dismissOnScrim={false}
      footer={<><Button variant="ghost" onClick={onClose}>{tc("cancel")}</Button><Button loading={create.isPending} disabled={!title.trim()} onClick={() => create.mutate()}>{t("add")}</Button></>}>
      <div className={s.form}>
        <Input label={t("what")} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} required autoFocus />
        <div className={s.fgrid}>
          <Input label={t("due")} type="date" value={due} onChange={(e) => setDue(e.target.value)} optional />
          <Input label={t("request")} value={request} onChange={(e) => setRequest(e.target.value)} placeholder="PQ-12345" dir="ltr" optional hint={t("requestHint")} />
        </div>
        {assign ? <Select label={t("assignee")} value={who} onChange={(e) => setWho(e.target.value)} options={[{ value: "", label: t("me") }, ...(team.data ?? []).filter((u) => u.active).map((u) => ({ value: String(u.id), label: bi(u.name) }))]} /> : null}
        <Textarea label={t("notes")} value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} optional />
      </div>
    </Dialog>
  );
}
