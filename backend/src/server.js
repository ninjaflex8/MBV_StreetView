require("dotenv").config();
const express = require("express");
const fs = require("node:fs");
const path = require("node:path");
const cors = require("cors");
const db = require("../database/connection");
const authRoutes = require("../routes/authRoutes");
const adminRoutes = require("../routes/adminRoutes");
const productRoutes = require("../routes/productRoutes");
const orderRoutes = require("../routes/orderRoutes");
const { PORT } = require("./config/envs");
const { validarConfiguracao } = require("./config/validateEnv");
const productImagesDirectory = process.env.PRODUCT_IMAGES_DIR || path.join(__dirname, "..", "uploads");
const frontendDirectory = path.join(__dirname, "..", "..", "frontend");
// Imagens do seed (frontend/imagens), servidas em /imagens para que as URLs
// '/imagens/...' do seed resolvam pela API. Uploads novos continuam em
// /uploads; em produção, sem o frontend junto à API, esta rota só existe
// se o diretório estiver presente.
const legacyImagesDirectory = path.join(__dirname, "..", "..", "frontend", "imagens");

const app = express();
app.disable("x-powered-by");
const allowedOrigins = (process.env.CORS_ORIGINS || "http://localhost:5500,http://127.0.0.1:5500")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
if (process.env.NODE_ENV !== "production") {
  for (const origin of ["http://localhost:63342", "http://127.0.0.1:63342"]) {
    if (!allowedOrigins.includes(origin)) allowedOrigins.push(origin);
  }
}
// Em desenvolvimento, qualquer http://localhost:<porta> ou
// http://127.0.0.1:<porta> é aceito (a vitrine pode ser servida em outra
// porta além da 5500 do Live Server). Em produção, só CORS_ORIGINS.
const origemPermitidaEmDesenvolvimento = (origin) =>
    process.env.NODE_ENV !== "production" &&
    /^https?:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin);

app.use(cors({
  origin: (origin, callback) => {
    callback(null, !origin || allowedOrigins.includes(origin) || origemPermitidaEmDesenvolvimento(origin));
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  maxAge: 600
}));
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  next();
});
app.use(["/auth", "/admin", "/pedidos"], (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});
app.use(express.json({ limit: "20kb" }));
app.use("/uploads", express.static(productImagesDirectory, {
  fallthrough: false,
  immutable: true,
  maxAge: "1y",
  dotfiles: "deny",
  index: false
}));
if (fs.existsSync(legacyImagesDirectory)) {
  app.use("/imagens", express.static(legacyImagesDirectory, {
    fallthrough: false,
    immutable: true,
    maxAge: "1y",
    dotfiles: "deny",
    index: false
  }));
}
if (process.env.NODE_ENV !== "production" && fs.existsSync(frontendDirectory)) {
  app.use(express.static(frontendDirectory, {
    dotfiles: "deny",
    index: "index.html"
  }));
}
app.use("/auth", authRoutes);
app.use("/admin", adminRoutes);
app.use("/produtos", productRoutes);
app.use("/pedidos", orderRoutes);

// O /health responde mesmo com o banco fora: o boot não depende mais do
// MySQL. Enquanto a conexão não foi verificada, o status é "verificando";
// depois, "ok" (200) ou "indisponivel" (503, degradado).
let statusBanco = "verificando";
app.get("/health", (_req, res) => {
  if (statusBanco === "ok") {
    return res.status(200).json({ status: "ok", banco: "ok" });
  }
  if (statusBanco === "verificando") {
    return res.status(200).json({ status: "degradado", banco: "verificando" });
  }
  return res.status(503).json({ status: "degradado", banco: "indisponivel" });
});

app.use((_req, res) => {
  return res.status(404).json({ message: "Rota não encontrada." });
});

app.use((err, _req, res, _next) => {
  console.error("Erro não tratado:", err.code || err.message);
  if (err.status === 404 || err.statusCode === 404) {
    return res.status(404).json({ message: "Recurso não encontrado." });
  }
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ message: "Corpo da requisição inválido." });
  }
  return res.status(500).json({ message: "Erro interno do servidor." });
});

function iniciarServidor() {
  if (process.env.NODE_ENV !== "test") {
    validarConfiguracao({ allowedOrigins });
  }
  app.listen(PORT, () => {
    console.log(`Servidor rodando na porta ${PORT}`);
  });
  // Verificação do banco em segundo plano: o processo já está escutando e
  // o /health reflete o resultado. O erro é logado com código + host/porta,
  // sem expor a senha.
  db.getConnection((err, connection) => {
    if (err) {
      statusBanco = "indisponivel";
      console.error(
          `Erro ao conectar ao MySQL [${err.code || "sem código"}] em ` +
          `${process.env.DB_HOST || "host não configurado"}:${process.env.DB_PORT || 3306}: ${err.message}`
      );
      return;
    }
    connection.release();
    statusBanco = "ok";
    console.log("Conectado ao MySQL com sucesso!");
  });
}

if (require.main === module) {
  iniciarServidor();
}

module.exports = app;
module.exports.iniciarServidor = iniciarServidor;
