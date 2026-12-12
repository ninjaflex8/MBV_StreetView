const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { after, before, test } = require("node:test");
const bcrypt = require("bcrypt");
const express = require("express");

process.env.JWT_SECRET = "password-reset-test-secret-0123456789";

const usuarios = new Map();
const tokens = new Map();
const enviados = [];
let falharEnvio = false;
const dbPath = require.resolve("../database/connection");

function executarQuery(sql, parametros = []) {
    if (/SELECT id, nome, email FROM usuarios WHERE email = \?/i.test(sql)) {
        const usuario = [...usuarios.values()].find((item) => item.email === parametros[0]);
        return Promise.resolve([[usuario ? { id: usuario.id, nome: usuario.nome, email: usuario.email } : undefined].filter(Boolean), []]);
    }
    if (/DELETE FROM tokens_redefinicao_senha WHERE usuario_id = \?/i.test(sql)) {
        for (const [hash, token] of tokens) {
            if (token.usuarioId === Number(parametros[0])) tokens.delete(hash);
        }
        return Promise.resolve([{ affectedRows: 1 }, []]);
    }
    if (/INSERT INTO tokens_redefinicao_senha/i.test(sql)) {
        const [usuarioId, hash] = parametros;
        tokens.set(hash, { id: hash, usuarioId: Number(usuarioId), expiresAt: Date.now() + 30 * 60 * 1000, usedAt: null });
        return Promise.resolve([{ insertId: tokens.size }, []]);
    }
    if (/DELETE FROM tokens_redefinicao_senha WHERE token_hash = \?/i.test(sql)) {
        tokens.delete(parametros[0]);
        return Promise.resolve([{ affectedRows: 1 }, []]);
    }
    if (/SELECT id, usuario_id\s+FROM tokens_redefinicao_senha/i.test(sql)) {
        const token = tokens.get(parametros[0]);
        const valido = token && token.usedAt === null && token.expiresAt > Date.now();
        return Promise.resolve([valido ? [{ id: token.id, usuario_id: token.usuarioId }] : [], []]);
    }
    if (/UPDATE usuarios SET senha = \? WHERE id = \?/i.test(sql)) {
        const usuario = usuarios.get(Number(parametros[1]));
        if (!usuario) return Promise.resolve([{ affectedRows: 0 }, []]);
        usuario.senha = parametros[0];
        return Promise.resolve([{ affectedRows: 1 }, []]);
    }
    if (/UPDATE tokens_redefinicao_senha\s+SET usado_em = UTC_TIMESTAMP\(\)/i.test(sql)) {
        for (const token of tokens.values()) {
            if (token.usuarioId === Number(parametros[0]) && token.usedAt === null) token.usedAt = Date.now();
        }
        return Promise.resolve([{ affectedRows: 1 }, []]);
    }
    throw new Error(`Consulta inesperada no teste de redefinição: ${sql}`);
}

const fakeDb = {
    promise() {
        return {
            query: executarQuery,
            async getConnection() {
                return {
                    beginTransaction: async () => {},
                    query: executarQuery,
                    commit: async () => {},
                    rollback: async () => {},
                    release: () => {}
                };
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

const emailService = require("../services/emailService");
emailService.configurada = () => true;
emailService.enviarEmailRedefinicao = async (dados) => {
    if (falharEnvio) throw new Error("Falha SMTP simulada");
    enviados.push(dados);
};

const authRoutes = require("../routes/authRoutes");
const app = express();
app.use(express.json());
app.use("/auth", authRoutes);

let server;
let baseUrl;
let senhaOriginalHash;

async function requisitar(caminho, corpo) {
    const resposta = await fetch(`${baseUrl}${caminho}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(corpo)
    });
    return { status: resposta.status, json: await resposta.json() };
}

before(async () => {
    senhaOriginalHash = await bcrypt.hash("SenhaInicial123", 4);
    usuarios.set(1, {
        id: 1,
        nome: "Cliente Teste",
        email: "cliente@example.com",
        senha: senhaOriginalHash
    });
    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
    await new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
    });
});

test("pedido de recuperação usa resposta genérica e envia token sem armazená-lo em texto puro", async () => {
    const existente = await requisitar("/auth/forgot-password", { email: "CLIENTE@example.com" });
    const inexistente = await requisitar("/auth/forgot-password", { email: "nao-existe@example.com" });

    assert.equal(existente.status, 202);
    assert.equal(inexistente.status, 202);
    assert.deepEqual(existente.json, inexistente.json);
    assert.equal(enviados.length, 1);
    assert.equal(enviados[0].email, "cliente@example.com");
    const token = enviados[0].token;
    const hash = crypto.createHash("sha256").update(token).digest("hex");
    assert.equal(tokens.has(hash), true);
    assert.equal(tokens.has(token), false);
    assert.match(token, /^[A-Za-z0-9_-]{43}$/);
});

test("redefinição aceita token uma vez, atualiza o hash e rejeita reutilização", async () => {
    const token = enviados[0].token;
    const novaSenha = "NovaSenhaSegura123";
    const redefinida = await requisitar("/auth/reset-password", { token, senha: novaSenha });

    assert.equal(redefinida.status, 200);
    assert.equal(await bcrypt.compare(novaSenha, usuarios.get(1).senha), true);
    assert.notEqual(usuarios.get(1).senha, senhaOriginalHash);
    assert.equal((await requisitar("/auth/reset-password", { token, senha: "OutraSenha123" })).status, 400);
});

test("link expirado e senha curta são rejeitados", async () => {
    const token = crypto.randomBytes(32).toString("base64url");
    const hash = crypto.createHash("sha256").update(token).digest("hex");
    tokens.set(hash, { id: hash, usuarioId: 1, expiresAt: Date.now() - 1, usedAt: null });

    const expirado = await requisitar("/auth/reset-password", { token, senha: "SenhaNova123" });
    const senhaCurta = await requisitar("/auth/reset-password", { token, senha: "curta" });
    assert.equal(expirado.status, 400);
    assert.equal(senhaCurta.status, 400);
});

test("falha no envio não revela se a conta existe e remove o token pendente", async () => {
    falharEnvio = true;
    try {
        const resultado = await requisitar("/auth/forgot-password", { email: "cliente@example.com" });
        assert.equal(resultado.status, 202);
        assert.equal(resultado.json.message, "Se o e-mail estiver cadastrado, enviaremos um link para redefinir a senha.");
        assert.equal(tokens.size, 0);
    } finally {
        falharEnvio = false;
    }
});
