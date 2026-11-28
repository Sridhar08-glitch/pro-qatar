import { sniffBytes } from "@/lib/upload/validate";
import { clone, fail, ok, pageOf, snap, type CompanyHandler } from "./company";

/**
 * Mock handlers of the company "inbox" part: team, invitations, roles matrix, company profile, notification preferences, sessions,
 * government updates and the requested-documents inbox (with upload). Served from the snapshot with in-memory mutations.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
function init() {
  return {
  members: clone(snap.teamMembers) as any[],
  invitations: clone(snap.teamInvitations) as any[],
  company: clone(snap.company) as any,
  prefs: clone(snap.notificationPrefs) as any,
  updates: clone(snap.updates) as any[],
  slots: clone(snap.documentRequests) as any[],
  sessions: [{ id: "s-current", user_agent: "Mock browser", ip: "127.0.0.1", created_at: new Date().toISOString(), last_seen_at: new Date().toISOString(), current: true }] as any[],
  fileSeq: 5000,
  invSeq: 900,
  };
}
let cache: ReturnType<typeof init> | null = null;
const getState = () => (cache ??= init());
const CLIENT_ROLES = ["owner", "admin", "hr", "manager", "finance", "employee"];
const ROLES_MATRIX: Record<string, string[]> = {
  "client:owner": ["billing.pay", "billing.view", "company.edit", "company.view", "data.delete", "data.export", "documents.upload", "documents.view", "employees.manage", "employees.view", "reports.view", "requests.approve", "requests.create", "requests.view", "team.manage", "team.view", "updates.view", "wallet.topup"],
  "client:admin": ["billing.pay", "billing.view", "company.edit", "company.view", "documents.upload", "documents.view", "employees.manage", "employees.view", "reports.view", "requests.approve", "requests.create", "requests.view", "team.manage", "team.view", "updates.view", "wallet.topup"],
  "client:hr": ["company.view", "documents.upload", "documents.view", "employees.manage", "employees.view", "reports.view", "requests.create", "requests.view", "team.view", "updates.view"],
  "client:manager": ["billing.view", "company.view", "documents.view", "employees.view", "reports.view", "requests.approve", "requests.view", "team.view", "updates.view"],
  "client:finance": ["billing.pay", "billing.view", "company.view", "documents.view", "reports.view", "requests.view", "team.view", "updates.view", "wallet.topup"],
  "client:employee": ["documents.upload", "documents.view", "employees.view_self"],
};
const num = (s: string | undefined) => Number(s);

export const handle: CompanyHandler = async (req, path) => {
  const state = getState();
  const m = req.method;
  let r: RegExpExecArray | null;
  const json = (req.json ?? {}) as Record<string, any>;

  // ---- team
  if (m === "GET" && path === "/auth/roles") return ok(ROLES_MATRIX);
  if (m === "GET" && path === "/team/members") return ok(state.members.filter((x) => x.is_active !== false));
  if ((r = /^\/team\/members\/(\d+)$/.exec(path))) {
    const mem = state.members.find((x) => x.id === num(r![1]));
    if (!mem) return fail(404, "not_found", "Not found.");
    const owners = state.members.filter((x) => x.role === "owner" && x.is_active);
    const lastOwner = mem.role === "owner" && owners.length <= 1;
    if (m === "PATCH") {
      if (json.role && !CLIENT_ROLES.includes(json.role)) return fail(400, "validation_error", "Some fields are not valid.", { role: ["Not a valid choice."] });
      if (lastOwner && ((json.role && json.role !== "owner") || json.is_active === false)) return fail(409, "last_owner", "A company needs at least one owner.");
      Object.assign(mem, json);
      return ok(mem);
    }
    if (m === "DELETE") {
      if (lastOwner) return fail(409, "last_owner", "A company needs at least one owner.");
      mem.is_active = false;
      return { status: 204 };
    }
  }
  if (path === "/team/invitations") {
    if (m === "GET") return ok(state.invitations);
    if (m === "POST") {
      const email = String(json.email ?? "").trim();
      if (!/^\S+@\S+\.\S+$/.test(email)) return fail(400, "validation_error", "Some fields are not valid.", { email: ["Enter a valid email address."] });
      if (!CLIENT_ROLES.includes(json.role) || json.role === "owner") return fail(400, "validation_error", "Some fields are not valid.", { role: ["Not a valid choice."] });
      const inv = { id: ++state.invSeq, email, role: json.role, expires_at: new Date(Date.now() + 7 * 86_400_000).toISOString(), accepted_at: null, revoked_at: null, created_at: new Date().toISOString() };
      state.invitations.unshift(inv);
      return ok(inv, 201);
    }
  }
  if (m === "DELETE" && (r = /^\/team\/invitations\/(\d+)$/.exec(path))) {
    state.invitations = state.invitations.filter((x) => x.id !== num(r![1]));
    return { status: 204 };
  }

  // ---- approvals (decisions only; the list comes from /requests)
  if (m === "POST" && (r = /^\/requests\/([^/]+)\/(approve|reject)$/.exec(path))) return ok({ ref: r[1], approval: { status: r[2] === "approve" ? "approved" : "rejected" } });

  // ---- company profile and settings
  if (path === "/company") {
    if (m === "GET") return ok(state.company);
    if (m === "PATCH") {
      const c = state.company;
      if ("name" in json && !String(json.name).trim()) return fail(400, "validation_error", "Some fields are not valid.", { name: ["This field may not be blank."] });
      if ("name" in json) c.name.en = json.name;
      if ("name_ar" in json) c.name.ar = json.name_ar;
      if ("cr_no" in json) c.registrations.cr.number = json.cr_no;
      if ("tax_no" in json) c.registrations.tax.number = json.tax_no;
      if ("contact_name" in json) c.contact.name.en = json.contact_name;
      if ("contact_phone" in json) c.contact.phone = json.contact_phone;
      if ("contact_email" in json) c.contact.email = json.contact_email;
      if ("address_en" in json) c.address.en = json.address_en;
      if ("address_ar" in json) c.address.ar = json.address_ar;
      if ("approval_required" in json) c.approval.required = !!json.approval_required;
      if ("approval_threshold_minor" in json) c.approval.threshold_minor = Number(json.approval_threshold_minor);
      return ok(c);
    }
  }
  if (path === "/notification-preferences") {
    if (m === "GET") return ok(state.prefs);
    if (m === "PUT" || m === "PATCH") {
      state.prefs = { ...state.prefs, ...json, available_lead_days: state.prefs.available_lead_days };
      return ok(state.prefs);
    }
  }
  if (m === "GET" && path === "/auth/sessions") return ok(state.sessions);
  if (m === "DELETE" && (r = /^\/auth\/sessions\/(.+)$/.exec(path))) {
    state.sessions = state.sessions.filter((s) => s.id !== r![1]);
    return { status: 204 };
  }
  if (m === "POST" && path === "/auth/password/change") {
    if (String(json.new_password ?? "").length < 8) return fail(400, "weak_password", "The new password is too weak.", { new_password: ["This password is too short."] });
    return { status: 204 };
  }
  if (m === "GET" && path === "/me/export") return ok({ exported_at: new Date().toISOString(), company: state.company.name });
  if (m === "POST" && path === "/me/deletion-request") return ok({ deleted: Array.isArray(json.document_ids) ? json.document_ids.length : 0, retention_days: 30 });

  // ---- government updates
  if (m === "GET" && path === "/updates") {
    const a = req.query.get("authority");
    const only = req.query.get("dismissed") === "1";
    const all = req.query.get("include_dismissed") === "1";
    return ok(pageOf(state.updates.filter((u) => (!a || u.authority.code === a) && (all || (only ? !!u.dismissed : !u.dismissed))).map((u) => ({ ...u, dismissed: !!u.dismissed }))));
  }
  if (m === "GET" && (r = /^\/updates\/(\d+)$/.exec(path))) {
    const u = (snap.updateDetail as Record<string, any>)[r[1] ?? ""] ?? state.updates.find((x) => x.id === num(r![1]));
    return u ? ok({ ...u, read: state.updates.find((x) => x.id === u.id)?.read ?? u.read }) : fail(404, "not_found", "Not found.");
  }
  if (m === "POST" && (r = /^\/updates\/(\d+)\/read$/.exec(path))) {
    const u = state.updates.find((x) => x.id === num(r![1]));
    if (u) u.read = true;
    return { status: 204 };
  }

  if ((m === "POST" || m === "DELETE") && (r = /^\/updates\/(\d+)\/dismiss$/.exec(path))) {
    const u = state.updates.find((x) => x.id === num(r![1]));
    if (!u) return fail(404, "not_found", "Not found.");
    u.dismissed = m === "POST";
    return ok({ dismissed: u.dismissed, notice_id: u.id });
  }

  // ---- requested documents
  if (m === "GET" && path === "/rejection-reasons") return ok(snap.rejectionReasons);
  if (m === "GET" && path === "/document-requests") {
    let rows = state.slots as any[];
    const q = req.query;
    if (q.get("open")) rows = rows.filter((s) => s.status === "requested" || s.status === "rejected");
    if (q.get("status")) rows = rows.filter((s) => s.status === q.get("status"));
    if (q.get("request")) rows = rows.filter((s) => s.request === q.get("request"));
    return ok(pageOf(rows));
  }
  if (m === "POST" && (r = /^\/document-requests\/(\d+)\/upload$/.exec(path))) {
    const slot = state.slots.find((s) => s.id === num(r![1]));
    if (!slot) return fail(404, "not_found", "Not found.");
    if (slot.status === "approved") return fail(409, "conflict", "This document is already approved.");
    const files = (req.form?.getAll("files") ?? []).filter((f): f is File => f instanceof Blob);
    if (!files.length) return fail(400, "validation_error", "Some fields are not valid.", { files: ["No file was submitted."] });
    for (const f of files) {
      if (f.size > 10 * 1024 * 1024) return fail(413, "file_too_large", "The file is larger than 10 MB.");
      if (!sniffBytes(new Uint8Array(await f.slice(0, 16).arrayBuffer()))) return fail(415, "file_type_not_allowed", "Only PDF, JPG and PNG files are accepted.");
    }
    const first = files[0] as File;
    slot.current_file = { id: ++state.fileSeq, version: (slot.current_file?.version ?? 0) + 1, is_current: true, name: first.name || "file", content_type: first.type, size: first.size, uploaded_at: new Date().toISOString(), uploaded_by: "You", scan_status: "not_scanned", review_status: "pending" };
    slot.status = "uploaded";
    slot.rejection = null;
    return ok(slot);
  }
  return null;
};
