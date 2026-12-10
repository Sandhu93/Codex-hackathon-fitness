import assert from "node:assert/strict";

const baseUrl = new URL(process.env.ACL_SMOKE_URL ?? "http://127.0.0.1:4317");
assert(
  ["127.0.0.1", "localhost", "[::1]"].includes(baseUrl.hostname) &&
  ["http:", "https:"].includes(baseUrl.protocol) &&
  !baseUrl.username && !baseUrl.password,
  "The API smoke test uses a local clinic server.",
);

const username = process.env.ACL_SMOKE_USERNAME;
const password = process.env.ACL_SMOKE_PASSWORD;
assert(username && password, "Set ACL_SMOKE_USERNAME and ACL_SMOKE_PASSWORD to a seeded test login.");

async function request(path, options = {}) {
  return fetch(new URL(`/api/v1${path}`, baseUrl), {
    ...options,
    redirect: "error",
    signal: AbortSignal.timeout(5_000),
  });
}

const unauthenticated = await request("/me");
assert.equal(unauthenticated.status, 401, "Unauthenticated clinic access should return 401.");

const clinicCode = process.env.ACL_SMOKE_CLINIC;
const login = await request("/auth/login", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ username, password, ...(clinicCode ? { clinicCode } : {}) }),
});
assert.equal(login.status, 200, "The seeded test account should sign in.");
const cookie = login.headers.get("set-cookie");
assert(cookie, "The API did not return a session cookie.");
assert.match(cookie, /(?:^|;)\s*HttpOnly(?:;|$)/i);
const headers = { Cookie: cookie.split(";")[0] };

try {
  const me = await request("/me", { headers });
  assert.equal(me.status, 200);
  const identity = await me.json();
  assert(Array.isArray(identity.roles) && identity.roles.length > 0);

  const patients = await request("/patients", { headers });
  assert.equal(patients.status, 200);
  const records = (await patients.json()).patients;
  assert(Array.isArray(records) && records.length > 0, "The seeded role should see assigned patients.");

  const patient = records.find(({ code }) => code === "ACL-024");
  assert(patient?.id, "Seeded patient ACL-024 was not visible to this test account.");
  const limits = await request(`/patients/${encodeURIComponent(patient.id)}/limits`, { headers });
  assert.equal(limits.status, 200);
  const body = await limits.json();
  assert.equal(typeof body.limits?.maxCurrentChannelAMa, "number");
  assert.equal(typeof body.limits?.maxCurrentChannelBMa, "number");
  process.stdout.write("PASS clinic login, assigned patient access, and both current ceilings\n");
} finally {
  const logout = await request("/auth/logout", { method: "POST", headers });
  assert.equal(logout.status, 204);
}
