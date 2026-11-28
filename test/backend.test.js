const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { after, before, test } = require("node:test");
const { createDatabase } = require("../server/db");
const { createApp } = require("../server/app");

let temporaryDirectory;
let db;
let server;
let baseUrl;

async function api(route, { method = "GET", body, cookie } = {}) {
  const response = await fetch(`${baseUrl}${route}`, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const setCookie = response.headers.get("set-cookie");
  const sessionCookie = setCookie ? setCookie.split(";")[0] : cookie;
  const result = response.status === 204 ? null : await response.json();
  return { response, result, cookie: sessionCookie };
}

before(async () => {
  temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "socialgroups-test-"));
  process.env.DATABASE_FILE = path.join(temporaryDirectory, "test.sqlite");
  process.env.SESSION_SECRET = "test-only-session-secret";

  ({ db } = createDatabase());
  const app = createApp({ db });
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (db) db.close();
  if (temporaryDirectory) fs.rmSync(temporaryDirectory, { recursive: true, force: true });
  delete process.env.DATABASE_FILE;
  delete process.env.SESSION_SECRET;
});

test("cadastro, permissões, publicações e inscrições funcionam com SQLite", async () => {
  const health = await api("/api/health");
  assert.equal(health.response.status, 200);
  assert.equal(health.result.status, "ok");

  const blockedPublish = await api("/api/causes", {
    method: "POST",
    body: { title: "Causa sem autenticação" },
  });
  assert.equal(blockedPublish.response.status, 401);

  const ongSignup = await api("/api/auth/register", {
    method: "POST",
    body: {
      role: "ong",
      name: "ONG de Teste",
      email: "ong@example.test",
      password: "senha-segura-123",
      cnpj: "00.000.000/0001-00",
    },
  });
  assert.equal(ongSignup.response.status, 201);
  assert.equal(ongSignup.result.user.role, "ong");
  assert.equal("password_hash" in ongSignup.result.user, false);
  const ongCookie = ongSignup.cookie;

  const duplicateEmail = await api("/api/auth/register", {
    method: "POST",
    body: {
      role: "user",
      name: "Conta duplicada",
      email: "ONG@example.test",
      password: "senha-segura-789",
    },
  });
  assert.equal(duplicateEmail.response.status, 409);

  const cause = await api("/api/causes", {
    method: "POST",
    cookie: ongCookie,
    body: {
      title: "Apoio escolar",
      description: "Voluntariado para reforço escolar.",
      category: "Educação",
      needs: "Pessoas voluntárias",
    },
  });
  assert.equal(cause.response.status, 201);
  assert.equal(cause.result.item.ong_name, "ONG de Teste");

  const event = await api("/api/events", {
    method: "POST",
    cookie: ongCookie,
    body: {
      title: "Mutirão comunitário",
      description: "Ação aberta a voluntários.",
      start_at: "2027-01-10T09:00:00.000Z",
      location: "São Paulo",
    },
  });
  assert.equal(event.response.status, 201);

  const userSignup = await api("/api/auth/register", {
    method: "POST",
    body: {
      role: "user",
      name: "Pessoa Voluntária",
      email: "user@example.test",
      password: "senha-segura-456",
      birthDate: "2000-01-15",
    },
  });
  assert.equal(userSignup.response.status, 201);
  assert.equal(userSignup.result.user.birthDate, "2000-01-15");
  const userCookie = userSignup.cookie;

  const forbiddenPublish = await api("/api/causes", {
    method: "POST",
    cookie: userCookie,
    body: {
      title: "Sem permissão",
      description: "Usuários não podem publicar.",
      category: "Educação",
    },
  });
  assert.equal(forbiddenPublish.response.status, 403);

  const publicCauses = await api("/api/causes?q=escolar");
  assert.equal(publicCauses.response.status, 200);
  assert.equal(publicCauses.result.items.length, 1);

  const signup = await api(`/api/causes/${cause.result.item.id}/volunteer`, {
    method: "POST",
    cookie: userCookie,
  });
  assert.equal(signup.response.status, 201);

  const duplicateSignup = await api(`/api/causes/${cause.result.item.id}/volunteer`, {
    method: "POST",
    cookie: userCookie,
  });
  assert.equal(duplicateSignup.response.status, 409);

  const eventSignup = await api(`/api/events/${event.result.item.id}/participate`, {
    method: "POST",
    cookie: userCookie,
  });
  assert.equal(eventSignup.response.status, 201);

  const userActivities = await api("/api/profile/volunteer-signups", { cookie: userCookie });
  assert.equal(userActivities.result.items.length, 2);

  const loggedOut = await api("/api/auth/logout", { method: "POST", cookie: userCookie });
  assert.equal(loggedOut.response.status, 204);
  const expiredSession = await api("/api/auth/me", { cookie: userCookie });
  assert.equal(expiredSession.response.status, 401);

  const invalidLogin = await api("/api/auth/login", {
    method: "POST",
    body: { email: "user@example.test", password: "senha-incorreta" },
  });
  assert.equal(invalidLogin.response.status, 401);

  const login = await api("/api/auth/login", {
    method: "POST",
    body: { email: "USER@example.test", password: "senha-segura-456" },
  });
  assert.equal(login.response.status, 200);
  const activeProfile = await api("/api/auth/me", { cookie: login.cookie });
  assert.equal(activeProfile.result.user.name, "Pessoa Voluntária");

  const profilePage = await fetch(`${baseUrl}/Pages/PerfilUser.html`);
  assert.equal(profilePage.status, 200);
  const privateSource = await fetch(`${baseUrl}/server.js`);
  assert.equal(privateSource.status, 404);
});
