const B = "http://127.0.0.1:8312/api/v1";
const r = await fetch(`${B}/auth/login/`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ identifier: "hamad.demo@example.com", password: "Demo-Pass-2026!" }) });
const { access } = await r.json();
const H = { Authorization: `Bearer ${access}` };
for (const p of process.argv.slice(2)) {
  const x = await fetch(`${B}/${p}`, { headers: H });
  console.log("==", p, x.status);
  console.log((await x.text()).slice(0, 1400));
}
