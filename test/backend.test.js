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

  const invalidEventRange = await api("/api/events", {
    method: "POST",
    cookie: ongCookie,
    body: {
      title: "Horário inválido",
      description: "O término não pode anteceder o início.",
      start_at: "2027-01-10T12:00:00.000Z",
      end_at: "2027-01-10T11:00:00.000Z",
      location: "São Paulo",
    },
  });
  assert.equal(invalidEventRange.response.status, 400);

  const publicEvents = await api("/api/events?q=Mutirão");
  assert.equal(publicEvents.response.status, 200);
  assert.equal(publicEvents.result.items.length, 1);
  assert.equal(publicEvents.result.items[0].ong_name, "ONG de Teste");

  const ongPublications = await api("/api/profile/publications", { cookie: ongCookie });
  assert.equal(ongPublications.response.status, 200);
  assert.equal(ongPublications.result.events.length, 1);
  assert.equal(ongPublications.result.events[0].title, "Mutirão comunitário");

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

  const forbiddenEventPublish = await api("/api/events", {
    method: "POST",
    cookie: userCookie,
    body: {
      title: "Evento sem permissão",
      description: "Usuários não podem publicar eventos.",
      start_at: "2027-01-10T09:00:00.000Z",
      location: "São Paulo",
    },
  });
  assert.equal(forbiddenEventPublish.response.status, 403);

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
  const duplicateEventSignup = await api(`/api/events/${event.result.item.id}/participate`, {
    method: "POST",
    cookie: userCookie,
  });
  assert.equal(duplicateEventSignup.response.status, 409);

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

  const unauthenticatedProfileUpdate = await api("/api/profile", {
    method: "PATCH",
    body: { name: "Sem sessão", about: "Não deve salvar." },
  });
  assert.equal(unauthenticatedProfileUpdate.response.status, 401);

  const userProfileUpdate = await api("/api/profile", {
    method: "PATCH",
    cookie: login.cookie,
    body: {
      name: "Pessoa Voluntária Atualizada",
      about: "Quero apoiar ações de educação.",
      mission: "Usuários não podem alterar a missão da ONG.",
    },
  });
  assert.equal(userProfileUpdate.response.status, 200);
  assert.equal(userProfileUpdate.result.user.name, "Pessoa Voluntária Atualizada");
  assert.equal(userProfileUpdate.result.user.about, "Quero apoiar ações de educação.");
  assert.equal(userProfileUpdate.result.user.mission, "");

  const savedUserProfile = await api("/api/auth/me", { cookie: login.cookie });
  assert.equal(savedUserProfile.result.user.name, "Pessoa Voluntária Atualizada");
  assert.equal(savedUserProfile.result.user.about, "Quero apoiar ações de educação.");

  const ongProfileUpdate = await api("/api/profile", {
    method: "PATCH",
    cookie: ongCookie,
    body: {
      name: "ONG de Teste Atualizada",
      about: "Atuamos com educação comunitária.",
      mission: "Ampliar o acesso à educação.",
    },
  });
  assert.equal(ongProfileUpdate.response.status, 200);
  assert.equal(ongProfileUpdate.result.user.role, "ong");
  assert.equal(ongProfileUpdate.result.user.name, "ONG de Teste Atualizada");
  assert.equal(ongProfileUpdate.result.user.about, "Atuamos com educação comunitária.");
  assert.equal(ongProfileUpdate.result.user.mission, "Ampliar o acesso à educação.");

  const savedOngProfile = await api("/api/auth/me", { cookie: ongCookie });
  assert.equal(savedOngProfile.result.user.mission, "Ampliar o acesso à educação.");

  const profilePage = await fetch(`${baseUrl}/Pages/PerfilUser.html`);
  assert.equal(profilePage.status, 200);
  const profileMarkup = await profilePage.text();
  assert.match(profileMarkup, /id="profileEditor"/);
  assert.match(profileMarkup, /id="profileAbout"/);
  const ongProfilePage = await fetch(`${baseUrl}/Pages/PerfilOng.html`);
  assert.equal(ongProfilePage.status, 200);
  const ongProfileMarkup = await ongProfilePage.text();
  assert.match(ongProfileMarkup, /id="profileMission"/);
  assert.doesNotMatch(ongProfileMarkup, />\s*Doação\s*</);
  const privateSource = await fetch(`${baseUrl}/server.js`);
  assert.equal(privateSource.status, 404);
});
