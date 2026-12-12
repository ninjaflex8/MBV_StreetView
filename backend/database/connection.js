require("dotenv").config();
const mysql = require("mysql2");

// Sem defaults: o servidor exige DB_HOST, DB_PORT, DB_USER, DB_PASSWORD e
// DB_NAME em qualquer ambiente e falha no boot com a lista do que falta
// (veja src/config/validateEnv.js). Não há mais usuário "root" nem senha
// vazia implícitos. Este módulo só cria o pool; a validação acontece no
// boot de src/server.js para não afetar os testes, que mockam este módulo.
const connectionPool = mysql.createPool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT ? Number(process.env.DB_PORT) : undefined,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

module.exports = connectionPool;
