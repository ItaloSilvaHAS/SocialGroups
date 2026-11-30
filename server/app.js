const path = require("node:path");
const bcrypt = require("bcryptjs");
const express = require("express");
const session = require("express-session");
const { SQLiteSessionStore } = require("./sqlite-session-store");

const publicUser = ({ id, role, name, email, birth_date, cnpj, about, mission, created_at }) => ({
  id,
  role,
  name,
  email,
  birthDate: birth_date,
  cnpj,
  about,
  mission,
  createdAt: created_at,
});

function requireAuth(req, res, next) {
  if (!req.session.account) {
    return res.status(401).json({ error: "Faça login para continuar." });
  }
  next();
}

function requireRole(role) {
  return (req, res, next) => {
    if (!req.session.account) {
      return res.status(401).json({ error: "Faça login para continuar." });
    }
    if (req.session.account.role !== role) {
      return res.status(403).json({ error: "Sua conta não tem permissão para esta ação." });
    }
    next();
  };
}

function startSession(req, account) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((error) => {
      if (error) return reject(error);
      req.session.account = { id: account.id, role: account.role };
      req.session.save((saveError) => (saveError ? reject(saveError) : resolve()));
    });
  });
}

function cleanText(value, maxLength) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLength);
}

function optionalHttpUrl(value) {
  const text = cleanText(value, 500);
  if (!text) return null;
  try {
    const url = new URL(text);
    return ["http:", "https:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function makeContentRouter(db, type) {
  const isCause = type === "cause";
  const table = isCause ? "causes" : "events";
  const router = express.Router();
  const selectItem = `
    SELECT content.*, users.name AS ong_name
    FROM ${table} AS content
    JOIN users ON users.id = content.ong_id
  `;

  function readPayload(body, current = {}) {
    const input = { ...current, ...body };
    const payload = {
      title: cleanText(input.title, 120),
      description: cleanText(input.description, 5000),
      status: input.status === "draft" ? "draft" : "published",
    };

    if (isCause) {
      payload.needs = cleanText(input.needs, 2000);
      payload.category = cleanText(input.category, 80);
      payload.donation_url = optionalHttpUrl(input.donation_url);
      if (input.donation_url && !payload.donation_url) {
        return { error: "Informe um link de doação válido (http ou https)." };
      }
      if (!payload.category) return { error: "Informe a categoria da causa." };
    } else {
      payload.start_at = cleanText(input.start_at, 40);
      payload.end_at = cleanText(input.end_at, 40) || null;
      payload.location = cleanText(input.location, 200);
      payload.location_url = optionalHttpUrl(input.location_url);
      if (input.location_url && !payload.location_url) {
        return { error: "Informe um link de localização válido (http ou https)." };
      }
      if (!payload.start_at || !Number.isFinite(Date.parse(payload.start_at))) {
        return { error: "Informe uma data e hora válidas para o evento." };
      }
      if (payload.end_at && !Number.isFinite(Date.parse(payload.end_at))) {
        return { error: "Informe uma data e hora válidas para o término." };
      }
      if (payload.end_at && Date.parse(payload.end_at) <= Date.parse(payload.start_at)) {
        return { error: "O término precisa acontecer depois do início." };
      }
      if (!payload.location) return { error: "Informe o local do evento." };
    }

    if (!payload.title || !payload.description) {
      return { error: "Título e descrição são obrigatórios." };
    }
    return { payload };
  }

  router.get("/", (req, res) => {
    const search = cleanText(req.query.q, 100);
    const category = cleanText(req.query.category, 80);
    const city = cleanText(req.query.city, 100);
    const rows = isCause
      ? db.prepare(`
          ${selectItem}
          WHERE content.status = 'published'
            AND (? = '' OR content.title LIKE ? OR content.description LIKE ?)
            AND (? = '' OR content.category = ?)
          ORDER BY content.created_at DESC
        `).all(search, `%${search}%`, `%${search}%`, category, category)
      : db.prepare(`
          ${selectItem}
          WHERE content.status = 'published'
            AND (? = '' OR content.title LIKE ? OR content.description LIKE ?)
            AND (? = '' OR content.location LIKE ?)
          ORDER BY content.start_at ASC
        `).all(search, `%${search}%`, `%${search}%`, city, `%${city}%`);
    res.json({ items: rows });
  });

  router.get("/:id", (req, res) => {
    const item = db.prepare(`
      ${selectItem}
      WHERE content.id = ? AND content.status = 'published'
    `).get(req.params.id);
    if (!item) return res.status(404).json({ error: "Publicação não encontrada." });
    res.json({ item });
  });

  router.post("/", requireRole("ong"), (req, res) => {
    const result = readPayload(req.body || {});
    if (result.error) return res.status(400).json({ error: result.error });
    const fields = Object.keys(result.payload);
    const columns = ["ong_id", ...fields];
    const values = [req.session.account.id, ...fields.map((field) => result.payload[field])];
    const insert = db.prepare(`
      INSERT INTO ${table} (${columns.join(", ")})
      VALUES (${columns.map(() => "?").join(", ")})
    `);
    const created = db.prepare(`${selectItem} WHERE content.id = ?`).get(insert.run(...values).lastInsertRowid);
    res.status(201).json({ item: created });
  });

  router.patch("/:id", requireRole("ong"), (req, res) => {
    const existing = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(req.params.id);
    if (!existing) return res.status(404).json({ error: "Publicação não encontrada." });
    if (existing.ong_id !== req.session.account.id) {
      return res.status(403).json({ error: "Você só pode editar publicações da sua ONG." });
    }
    const result = readPayload(req.body || {}, existing);
    if (result.error) return res.status(400).json({ error: result.error });
    const fields = Object.keys(result.payload);
    db.prepare(`
      UPDATE ${table}
      SET ${fields.map((field) => `${field} = ?`).join(", ")}
      WHERE id = ?
    `).run(...fields.map((field) => result.payload[field]), req.params.id);
    const updated = db.prepare(`${selectItem} WHERE content.id = ?`).get(req.params.id);
    res.json({ item: updated });
  });

  router.delete("/:id", requireRole("ong"), (req, res) => {
    const existing = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(req.params.id);
    if (!existing) return res.status(404).json({ error: "Publicação não encontrada." });
    if (existing.ong_id !== req.session.account.id) {
      return res.status(403).json({ error: "Você só pode excluir publicações da sua ONG." });
    }
    db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(req.params.id);
    res.status(204).end();
  });

  return router;
}

function createApp({ db }) {
  const app = express();
  const root = path.resolve(__dirname, "..");
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "100kb" }));
  app.use(session({
    name: "socialgroups.sid",
    secret: process.env.SESSION_SECRET,
    store: new SQLiteSessionStore(db),
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: "auto",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    },
  }));

  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));

  app.post("/api/auth/register", async (req, res, next) => {
    try {
      const body = req.body || {};
      const role = body.role;
      const name = cleanText(body.name, 120);
      const email = cleanText(body.email, 254).toLowerCase();
      const password = typeof body.password === "string" ? body.password : "";
      const birthDate = cleanText(body.birthDate, 10) || null;
      const cnpj = cleanText(body.cnpj, 30) || null;
      const parsedBirthDate = birthDate ? new Date(`${birthDate}T00:00:00.000Z`) : null;

      if (!["user", "ong"].includes(role)) {
        return res.status(400).json({ error: "Escolha uma conta de usuário ou ONG." });
      }
      if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({ error: "Informe nome e e-mail válidos." });
      }
      if (password.length < 8 || password.length > 72) {
        return res.status(400).json({ error: "A senha deve ter entre 8 e 72 caracteres." });
      }
      if (role === "ong" && !cnpj) {
        return res.status(400).json({ error: "Informe o CNPJ da ONG." });
      }
      if (birthDate && (
        !/^\d{4}-\d{2}-\d{2}$/.test(birthDate) ||
        Number.isNaN(parsedBirthDate.getTime()) ||
        parsedBirthDate.toISOString().slice(0, 10) !== birthDate
      )) {
        return res.status(400).json({ error: "Informe uma data de nascimento válida." });
      }
      if (db.prepare("SELECT id FROM users WHERE email = ?").get(email)) {
        return res.status(409).json({ error: "Este e-mail já está cadastrado." });
      }

      const passwordHash = await bcrypt.hash(password, 12);
      const result = db.prepare(`
        INSERT INTO users (role, name, email, password_hash, birth_date, cnpj)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(role, name, email, passwordHash, role === "user" ? birthDate : null, role === "ong" ? cnpj : null);
      const account = db.prepare("SELECT * FROM users WHERE id = ?").get(result.lastInsertRowid);
      await startSession(req, account);
      res.status(201).json({ user: publicUser(account) });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/auth/login", async (req, res, next) => {
    try {
      const body = req.body || {};
      const email = cleanText(body.email, 254).toLowerCase();
      const password = typeof body.password === "string" ? body.password : "";
      const account = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
      if (!account || !(await bcrypt.compare(password, account.password_hash))) {
        return res.status(401).json({ error: "E-mail ou senha inválidos." });
      }
      await startSession(req, account);
      res.json({ user: publicUser(account) });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/auth/me", requireAuth, (req, res) => {
    const account = db.prepare("SELECT * FROM users WHERE id = ?").get(req.session.account.id);
    if (!account) return res.status(401).json({ error: "Sua sessão não está mais válida." });
    res.json({ user: publicUser(account) });
  });

  app.post("/api/auth/logout", requireAuth, (req, res, next) => {
    req.session.destroy((error) => {
      if (error) return next(error);
      res.clearCookie("socialgroups.sid", {
        path: "/",
        httpOnly: true,
        sameSite: "lax",
        secure: req.secure,
      });
      res.status(204).end();
    });
  });

  app.patch("/api/profile", requireAuth, (req, res) => {
    const body = req.body || {};
    const account = db.prepare("SELECT * FROM users WHERE id = ?").get(req.session.account.id);
    const name = body.name === undefined ? account.name : cleanText(body.name, 120);
    const about = body.about === undefined ? account.about : cleanText(body.about, 2000);
    const mission = account.role !== "ong" || body.mission === undefined
      ? account.mission
      : cleanText(body.mission, 2000);
    if (!name) return res.status(400).json({ error: "O nome não pode ficar vazio." });
    db.prepare("UPDATE users SET name = ?, about = ?, mission = ? WHERE id = ?")
      .run(name, about, mission, account.id);
    const updated = db.prepare("SELECT * FROM users WHERE id = ?").get(account.id);
    res.json({ user: publicUser(updated) });
  });

  app.get("/api/profile/volunteer-signups", requireRole("user"), (req, res) => {
    const items = db.prepare(`
      SELECT signups.id, 'cause' AS type, causes.title, signups.status, signups.created_at AS createdAt
      FROM volunteer_signups AS signups
      JOIN causes ON causes.id = signups.cause_id
      WHERE signups.user_id = ?
      UNION ALL
      SELECT signups.id, 'event' AS type, events.title, signups.status, signups.created_at AS createdAt
      FROM volunteer_signups AS signups
      JOIN events ON events.id = signups.event_id
      WHERE signups.user_id = ?
      ORDER BY createdAt DESC
    `).all(req.session.account.id, req.session.account.id);
    res.json({ items });
  });

  app.get("/api/profile/publications", requireRole("ong"), (req, res) => {
    const causes = db.prepare("SELECT * FROM causes WHERE ong_id = ? ORDER BY created_at DESC")
      .all(req.session.account.id);
    const events = db.prepare("SELECT * FROM events WHERE ong_id = ? ORDER BY created_at DESC")
      .all(req.session.account.id);
    res.json({ causes, events });
  });

  app.delete("/api/profile/volunteer-signups/:id", requireRole("user"), (req, res) => {
    const result = db.prepare("DELETE FROM volunteer_signups WHERE id = ? AND user_id = ?")
      .run(req.params.id, req.session.account.id);
    if (!result.changes) return res.status(404).json({ error: "Inscrição não encontrada." });
    res.status(204).end();
  });

  app.post("/api/causes/:id/volunteer", requireRole("user"), (req, res) => {
    const cause = db.prepare("SELECT id FROM causes WHERE id = ? AND status = 'published'").get(req.params.id);
    if (!cause) return res.status(404).json({ error: "Causa não encontrada." });
    try {
      const result = db.prepare(`
        INSERT INTO volunteer_signups (user_id, cause_id) VALUES (?, ?)
      `).run(req.session.account.id, cause.id);
      res.status(201).json({ id: result.lastInsertRowid, status: "pending" });
    } catch (error) {
      if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
        return res.status(409).json({ error: "Você já se inscreveu nesta causa." });
      }
      throw error;
    }
  });

  app.post("/api/events/:id/participate", requireRole("user"), (req, res) => {
    const event = db.prepare("SELECT id FROM events WHERE id = ? AND status = 'published'").get(req.params.id);
    if (!event) return res.status(404).json({ error: "Evento não encontrado." });
    try {
      const result = db.prepare(`
        INSERT INTO volunteer_signups (user_id, event_id) VALUES (?, ?)
      `).run(req.session.account.id, event.id);
      res.status(201).json({ id: result.lastInsertRowid, status: "pending" });
    } catch (error) {
      if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
        return res.status(409).json({ error: "Você já se inscreveu neste evento." });
      }
      throw error;
    }
  });

  app.use("/api/causes", makeContentRouter(db, "cause"));
  app.use("/api/events", makeContentRouter(db, "event"));
  app.use("/api", (_req, res) => res.status(404).json({ error: "Rota da API não encontrada." }));
  app.get(["/", "/index.html"], (_req, res) => res.sendFile(path.join(root, "index.html")));
  for (const directory of ["Pages", "css", "js", "imagens"]) {
    app.use(`/${directory}`, express.static(path.join(root, directory), {
      dotfiles: "ignore",
      extensions: ["html"],
    }));
  }

  app.use((error, _req, res, _next) => {
    console.error(error);
    if (res.headersSent) return;
    res.status(500).json({ error: "Ocorreu um erro no servidor." });
  });

  return app;
}

module.exports = { createApp };
