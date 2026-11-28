import { describe, expect, it } from "vitest";
import { handleCompanyMock, snap, type MockMember } from "@/mocks/company";
import { resetPeopleMock } from "@/mocks/company-people";

const me: MockMember = { id: 1, email: "o@x.test", full_name: "Owner", memberships: [{ company: { id: 1, name: "Co", name_ar: "ش" }, role: "owner", employee_id: null }] };
const call = (method: string, path: string, json?: unknown, query = "") => handleCompanyMock({ method, path, query: new URLSearchParams(query), token: "t", json }, me);

describe("company people mock API (same shapes as the live API)", () => {
  it("lists, filters and creates employees", async () => {
    resetPeopleMock();
    const list = await call("GET", "/employees");
    expect((list?.body as { count: number }).count).toBe(snap.employees.length);
    const found = await call("GET", "/employees", undefined, "q=zzzz");
    expect((found?.body as { count: number }).count).toBe(0);
    const bad = await call("POST", "/employees", {});
    expect(bad?.status).toBe(400);
    const created = await call("POST", "/employees", { name: "Test Person", qid_number: "29600000001" });
    expect(created?.status).toBe(201);
    const id = (created?.body as { id: number }).id;
    const detail = await call("GET", `/employees/${id}`);
    expect((detail?.body as { lifecycle: { stages: unknown[] } }).lifecycle.stages.length).toBeGreaterThan(0);
    const patched = await call("PATCH", `/employees/${id}`, { job_title: "Driver" });
    expect((patched?.body as { job_title: string }).job_title).toBe("Driver");
    expect((await call("DELETE", `/employees/${id}`))?.status).toBe(204);
    expect((await call("GET", `/employees/${id}`))?.status).toBe(404);
  });
  it("imports a CSV with a dry run and reports problems", async () => {
    resetPeopleMock();
    const csv = "name,qid_number\nNew Hire,29611111111\n,29622222222";
    const dry = await call("POST", "/employees/import", { csv, dry_run: true });
    expect(dry?.body).toMatchObject({ rows: 2, created: 1, dry_run: true });
    expect((dry?.body as { errors: unknown[] }).errors).toHaveLength(1);
    expect((await call("GET", "/employees"))?.body).toMatchObject({ count: snap.employees.length });
    await call("POST", "/employees/import", { csv });
    expect((await call("GET", "/employees"))?.body).toMatchObject({ count: snap.employees.length + 1 });
    expect((await call("POST", "/employees/import", { csv: "foo\n1" }))?.status).toBe(400);
  });
  it("issues and revokes a self-service link", async () => {
    resetPeopleMock();
    const id = (snap.employees[0] as { id: number }).id;
    expect((await call("POST", `/employees/${id}/self-service-link`))?.body).toHaveProperty("token");
    expect((await call("DELETE", `/employees/${id}/self-service-link`))?.body).toEqual({ revoked: 1 });
  });
});
