const { createDatabase } = require("./server/db");
const { createApp } = require("./server/app");

if (!process.env.SESSION_SECRET) {
  console.error("Configure o segredo SESSION_SECRET antes de iniciar o servidor.");
  process.exit(1);
}

const { db, filename } = createDatabase();
const app = createApp({ db });
const port = Number(process.env.PORT) || 5000;

const server = app.listen(port, "0.0.0.0", () => {
  console.log(`SocialGroups disponível na porta ${port}.`);
  console.log(`Banco SQLite: ${filename}`);
});

function shutDown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on("SIGTERM", shutDown);
process.on("SIGINT", shutDown);
