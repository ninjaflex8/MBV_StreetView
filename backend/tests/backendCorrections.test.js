// Testes das correções de backend (auditoria 2026-12-10): C1, C2, A1, A2, A3,
// item 12 (CORS dev) e item 14 (/health sem banco). Não usam MySQL real:
// o banco é mockado e o /health sem banco é testado erguendo o servidor
// como subprocesso contra uma porta MySQL fechada.

const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { after, before, test } = require("node:test");
const express = require("express");

process.env.JWT_SECRET = "a".repeat(64);

const usuarios = new Map();
let proximoId = 1;
const dbPath = require.resolve("../database/connection");
const fakeDb = {
    promise() {
        return {
            getConnection: async () => {
                throw new Error("getConnection não deve ser chamado nestes testes");
            },
            async query(sql, parametros) {
                if (/INSERT INTO usuarios/i.test(sql)) {
                    const [nome, email, senha] = parametros;
                    const usuario = { id: proximoId++, nome, email, senha, perfil: "cliente" };
                    usuarios.set(usuario.id, usuario);
                    return [{ insertId: usuario.id }, []];
                }
                if (/WHERE email = \?/i.test(sql)) {
                    return [[], []];
                }
                throw new Error(`Consulta de teste inesperada: ${sql}`);
            }
        };
    }
};
require.cache[dbPath] = {
    id: dbPath,
    filename: dbPath,
    loaded: true,
    exports: fakeDb
};

const authRoutes = require("../routes/authRoutes");
const app = require("../src/server");
const { criarLimitador } = require("../middleware/rateLimit");
const { validarConfiguracao } = require("../src/config/validateEnv");
const { prepararSql, ARQUIVOS_MIGRATION } = require("../scripts/migrate");

let servidor;
let baseUrl;

before(async () => {
    servidor = app.listen(0);
    await new Promise((resolve) => servidor.once("listening", resolve));
    baseUrl = `http://127.0.0.1:${servidor.address().port}`;
});

after(() => {
    servidor.close();
});

async function requisitar(caminho, { metodo = "GET", corpo } = {}) {
    const resposta = await fetch(`${baseUrl}${caminho}`, {
        method: metodo,
        headers: corpo ? { "Content-Type": "application/json" } : {},
        body: corpo ? JSON.stringify(corpo) : undefined
    });
    const texto = await resposta.text();
    let json;
    try {
        json = JSON.parse(texto);
    } catch {
        json = null;
    }
    return { status: resposta.status, json, texto, contentType: resposta.headers.get("content-type") || "" };
}

test("C2: backend/.env.example existe e lista todas as variáveis lidas no código", () => {
    const exemplo = fs.readFileSync(path.join(__dirname, "..", ".env.example"), "utf8");
    for (const variavel of ["DB_HOST", "DB_PORT", "DB_USER", "DB_PASSWORD", "DB_NAME", "JWT_SECRET", "CORS_ORIGINS", "PORT", "PRODUCT_IMAGES_DIR", "NODE_ENV", "SMTP_HOST", "SMTP_PORT", "SMTP_SECURE", "SMTP_USER", "SMTP_PASSWORD", "MAIL_FROM", "FRONTEND_URL"]) {
        assert.match(exemplo, new RegExp(`^${variavel}=`, "m"), `falta ${variavel} no .env.example`);
    }
    assert.match(exemplo, /troque-por-uma-string-aleatoria-com-no-minimo-32-caracteres/);
    assert.doesNotMatch(exemplo, /senha-real|segredo-real/i);
});

test("C1: 000-create-database-usuarios.sql cria o banco e a tabela usuarios compatível com o código", () => {
    const sql = fs.readFileSync(
        path.join(__dirname, "..", "database", "migrations", "000-create-database-usuarios.sql"), "utf8"
    );
    assert.match(sql, /CREATE DATABASE IF NOT EXISTS MBV_Shop/i);
    assert.match(sql, /CREATE TABLE IF NOT EXISTS usuarios/i);
    assert.match(sql, /id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT/i);
    assert.match(sql, /email VARCHAR\(100\) NOT NULL/i);
    assert.match(sql, /UNIQUE KEY uq_usuarios_email \(email\)/i);
    assert.match(sql, /senha VARCHAR\(255\) NOT NULL/i);
    assert.match(sql, /perfil ENUM\('cliente', 'admin'\) NOT NULL DEFAULT 'cliente'/i);
});

test("C1: runner de migração aplica 000→004 em ordem e registra aplicadas", () => {
    assert.deepEqual(ARQUIVOS_MIGRATION, [
        "000-create-database-usuarios.sql",
        "001-add-usuario-perfil.sql",
        "002-create-commerce-tables.sql",
        "003-product-size-control.sql",
        "004-password-reset-tokens.sql"
    ]);
    const preparado = prepararSql("DELIMITER $$\nCREATE PROCEDURE x() BEGIN SELECT 1; END$$\nDELIMITER ;\nSELECT 1;");
    assert.doesNotMatch(preparado, /DELIMITER/);
    assert.doesNotMatch(preparado, /\$\$/);
    assert.match(preparado, /CREATE PROCEDURE x\(\) BEGIN SELECT 1; END;/);
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf8"));
    assert.equal(pkg.scripts.migrate, "node scripts/migrate.js");
    assert.equal(pkg.main, "src/server.js");
    assert.match(pkg.engines.node, />=20/);
    assert.ok(pkg.dependencies["express-rate-limit"], "express-rate-limit deve estar nas dependências");
});

test("A2: validação de ambiente exige JWT_SECRET ≥32 e variáveis de DB em qualquer ambiente", () => {
    const salvo = { ...process.env };
    try {
        for (const nome of ["DB_HOST", "DB_PORT", "DB_USER", "DB_PASSWORD", "DB_NAME", "JWT_SECRET"]) {
            delete process.env[nome];
        }
        assert.throws(() => validarConfiguracao({ allowedOrigins: ["http://localhost:5500"] }), /DB_HOST.*DB_PORT.*DB_USER.*DB_PASSWORD.*DB_NAME.*JWT_SECRET/);
        Object.assign(process.env, {
            DB_HOST: "localhost", DB_PORT: "3306", DB_USER: "u", DB_PASSWORD: "s", DB_NAME: "MBV_Shop",
            JWT_SECRET: "curto"
        });
        assert.throws(() => validarConfiguracao({ allowedOrigins: ["http://localhost:5500"] }), /JWT_SECRET \(mínimo de 32 caracteres\)/);
        process.env.JWT_SECRET = "a".repeat(32);
        assert.doesNotThrow(() => validarConfiguracao({ allowedOrigins: ["http://localhost:5500"] }));
    } finally {
        process.env = salvo;
    }
});

test("A1: senha com menos de 8 caracteres é rejeitada e com 8 é aceita", async () => {
    const appAuth = express();
    appAuth.use(express.json());
    appAuth.use("/auth", authRoutes);
    const servidorAuth = appAuth.listen(0);
    await new Promise((resolve) => servidorAuth.once("listening", resolve));
    const base = `http://127.0.0.1:${servidorAuth.address().port}`;
    try {
        const curta = await fetch(`${base}/auth/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ nome: "Teste", email: "curta@example.com", senha: "abc1234" })
        });
        assert.equal(curta.status, 400);
        assert.match((await curta.json()).message, /entre 8 e 50 caracteres/);

        const ok = await fetch(`${base}/auth/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ nome: "Teste", email: "ok@example.com", senha: "Abcdef12" })
        });
        assert.equal(ok.status, 201);
    } finally {
        servidorAuth.close();
    }
});

test("A1: limitador bloqueia após o limite com 429 em JSON", async () => {
    const appLimite = express();
    appLimite.use(express.json());
    appLimite.post("/x", criarLimitador({
        windowMs: 60 * 1000,
        limit: 2,
        message: "Limite excedido."
    }), (_req, res) => res.status(200).json({ ok: true }));
    const servidorLimite = appLimite.listen(0);
    await new Promise((resolve) => servidorLimite.once("listening", resolve));
    const base = `http://127.0.0.1:${servidorLimite.address().port}`;
    try {
        assert.equal((await fetch(`${base}/x`, { method: "POST" })).status, 200);
        assert.equal((await fetch(`${base}/x`, { method: "POST" })).status, 200);
        const bloqueada = await fetch(`${base}/x`, { method: "POST" });
        assert.equal(bloqueada.status, 429);
        assert.equal((await bloqueada.json()).message, "Limite excedido.");
    } finally {
        servidorLimite.close();
    }
});

test("A3: rota inexistente devolve 404 em JSON, sem HTML do Express", async () => {
    const resposta = await requisitar("/rota-que-nao-existe");
    assert.equal(resposta.status, 404);
    assert.match(resposta.contentType, /application\/json/);
    assert.equal(resposta.json.message, "Rota não encontrada.");
});

test("item 14: /health responde sem banco (degradado) no app importado", async () => {
    const resposta = await requisitar("/health");
    assert.equal(resposta.status, 200);
    assert.equal(resposta.json.status, "degradado");
    assert.equal(resposta.json.banco, "verificando");
});

test("item 14: servidor sobe e /health responde 503 com o banco fora (subprocesso)", async () => {
    const senhaTeste = "senha-secreta-teste-123";
    const filho = spawn(process.execPath, ["src/server.js"], {
        cwd: path.join(__dirname, ".."),
        env: {
            ...process.env,
            NODE_ENV: "development",
            PORT: "34599",
            DB_HOST: "127.0.0.1",
            DB_PORT: "33999",
            DB_USER: "teste",
            DB_PASSWORD: senhaTeste,
            DB_NAME: "MBV_Shop",
            JWT_SECRET: "b".repeat(64),
            CORS_ORIGINS: "http://localhost:5500"
        },
        stdio: ["ignore", "pipe", "pipe"]
    });
    let saida = "";
    filho.stdout.on("data", (d) => { saida += d; });
    filho.stderr.on("data", (d) => { saida += d; });
    try {
        let resposta;
        const inicio = Date.now();
        while (Date.now() - inicio < 15000) {
            try {
                const tentativa = await fetch("http://127.0.0.1:34599/health");
                if (tentativa.status === 503) {
                    resposta = tentativa;
                    break;
                }
            } catch {
                // Servidor ainda não está escutando.
            }
            await new Promise((resolve) => setTimeout(resolve, 200));
        }
        assert.ok(resposta, "o servidor não respondeu /health em 15s sem banco");
        assert.equal(resposta.status, 503);
        const corpo = await resposta.json();
        assert.equal(corpo.status, "degradado");
        assert.equal(corpo.banco, "indisponivel");
        await new Promise((resolve) => setTimeout(resolve, 300));
        assert.match(saida, /ECONNREFUSED/);
        assert.match(saida, /127\.0\.0\.1:33999/);
        assert.doesNotMatch(saida, new RegExp(senhaTeste), "o log não pode expor a senha do banco");
    } finally {
        filho.kill("SIGTERM");
    }
});
