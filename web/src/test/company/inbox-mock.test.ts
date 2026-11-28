import { beforeEach, describe, expect, it } from "vitest";
import { handleMock, issueTokens, resetMockDb, type MockRequest } from "@/mocks/backend";
import { makeFile } from "../utils";

const OWNER = 102;
const token = issueTokens(OWNER).access;
const call = (method: string, path: string, opts: Partial<MockRequest> = {}) => handleMock({ method, path, query: new URLSearchParams(), token, ...opts });

beforeEach(() => resetMockDb());

describe("company inbox mock follows the contract", () => {
  it("answers /auth/me/ with the acting company context and permissions", async () => {
    const r = await call("GET", "/auth/me/");
    expect((r.body as { context: { permissions: string[] } }).context.permissions).toContain("team.manage");
  });
  it("invites and revokes team members, validating the e-mail", async () => {
    expect((await call("POST", "/team/invitations/", { json: { email: "nope", role: "hr" } })).status).toBe(400);
    const ok = await call("POST", "/team/invitations/", { json: { email: "new@example.com", role: "hr" } });
    expect(ok.status).toBe(201);
    const id = (ok.body as { id: number }).id;
    expect(((await call("GET", "/team/invitations/")).body as { email: string }[]).some((i) => i.email === "new@example.com")).toBe(true);
    expect((await call("DELETE", `/team/invitations/${id}/`)).status).toBe(204);
  });
  it("refuses to demote or remove the last owner", async () => {
    const members = (await call("GET", "/team/members/")).body as { id: number; role: string }[];
    const owner = members.find((m) => m.role === "owner");
    expect(owner).toBeTruthy();
    const r = await call("PATCH", `/team/members/${owner!.id}/`, { json: { role: "hr" } });
    expect(r.status).toBe(409);
    expect(r.body).toMatchObject({ error: { code: "last_owner" } });
  });
  it("saves notification preferences", async () => {
    const r = await call("PUT", "/notification-preferences/", { json: { sms: true, lead_days: [30, 7] } });
    expect(r.body).toMatchObject({ sms: true, lead_days: [30, 7] });
    expect((await call("GET", "/notification-preferences/")).body).toMatchObject({ sms: true });
  });
  it("uploads several files to an open slot and rejects a fake PDF", async () => {
    const slots = ((await call("GET", "/document-requests/")).body as { results: { id: number; status: string }[] }).results;
    const open = slots.find((s) => s.status === "requested");
    expect(open).toBeTruthy();
    const bad = new FormData();
    bad.append("files", makeFile("fake.pdf", "text"));
    expect((await call("POST", `/document-requests/${open!.id}/upload/`, { form: bad })).status).toBe(415);
    const good = new FormData();
    good.append("files", makeFile("a.pdf"));
    good.append("files", makeFile("b.png", "png"));
    const r = await call("POST", `/document-requests/${open!.id}/upload/`, { form: good });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ status: "uploaded" });
  });
  it("marks an update read", async () => {
    const list = ((await call("GET", "/updates/")).body as { results: { id: number; read: boolean }[] }).results;
    const u = list[0]!;
    expect((await call("POST", `/updates/${u.id}/read/`)).status).toBe(204);
    expect(((await call("GET", "/updates/")).body as { results: { id: number; read: boolean }[] }).results.find((x) => x.id === u.id)?.read).toBe(true);
  });
});
