// scripts/migrate.js — aplica as migrações 000 -> 004 em ordem e registra
// cada migração aplicada na tabela `migrations_aplicadas` (idempotente:
// migrações já registradas são ignoradas).
//
// Uso:   cd backend && npm run migrate
// Requer backend/.env com DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME
// (veja backend/.env.example). Não cria usuário nem altera dados de
// produtos/usuários além do seed idempotente da migração 002.
//
// As migrações 001-003 usam `DELIMITER $$` + procedures temporárias, que o
// cliente mysql não aceita literalmente: o preparo abaixo remove as linhas
// DELIMITER e converte os terminadores `$$` em `;`, mantendo o corpo das
// procedures intacto para o servidor MySQL interpretar.

const fs = require("node:fs");
const path = require("node:path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const mysql = require("mysql2/promise");

const DIRETORIO_MIGRATIONS = path.join(__dirname, "..", "database", "migrations");
const ARQUIVOS_MIGRATION = [
    "000-create-database-usuarios.sql",
    "001-add-usuario-perfil.sql",
    "002-create-commerce-tables.sql",
    "003-product-size-control.sql",
    "004-password-reset-tokens.sql"
];

// Remove linhas `DELIMITER ...` e troca o terminador `$$` por `;`.
// Os arquivos não usam `$$` em nenhum outro contexto.
function prepararSql(conteudo) {
    return conteudo
        .split("\n")
        .filter((linha) => !/^\s*DELIMITER\b/i.test(linha))
        .join("\n")
        .replace(/\$\$/g, ";");
}

function validarConfiguracao() {
    const faltando = ["DB_HOST", "DB_PORT", "DB_USER", "DB_PASSWORD", "DB_NAME"]
        .filter((nome) => !process.env[nome]);
    if (faltando.length > 0) {
        throw new Error(
            `Variáveis de banco ausentes no backend/.env: ${faltando.join(", ")}. ` +
            "Copie backend/.env.example para backend/.env e preencha os valores."
        );
    }
}

function nomeBancoSeguro(nomeBanco) {
    return `\`${nomeBanco.replace(/`/g, "``")}\``;
}

async function migrar() {
    validarConfiguracao();
    const nomeBanco = process.env.DB_NAME;
    const banco = nomeBancoSeguro(nomeBanco);
    const conexao = await mysql.createConnection({
        host: process.env.DB_HOST,
        port: Number(process.env.DB_PORT),
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        multipleStatements: true
    });
    try {
        // 000 é idempotente (CREATE DATABASE/TABLE IF NOT EXISTS) e precisa
        // rodar antes da tabela de controle existir.
        const sql000 = prepararSql(fs.readFileSync(
            path.join(DIRETORIO_MIGRATIONS, ARQUIVOS_MIGRATION[0]), "utf8"
        ));
        await conexao.query(sql000);
        await conexao.query(
            `CREATE TABLE IF NOT EXISTS ${banco}.migrations_aplicadas (
                nome VARCHAR(255) NOT NULL,
                aplicado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (nome)
            )`
        );
        const [aplicadas] = await conexao.query(
            `SELECT nome FROM ${banco}.migrations_aplicadas`
        );
        const jaAplicadas = new Set(aplicadas.map((linha) => linha.nome));
        for (const arquivo of ARQUIVOS_MIGRATION) {
            if (jaAplicadas.has(arquivo)) {
                console.log(`Ignorada (já aplicada): ${arquivo}`);
                continue;
            }
            if (arquivo !== ARQUIVOS_MIGRATION[0]) {
                const sql = prepararSql(fs.readFileSync(
                    path.join(DIRETORIO_MIGRATIONS, arquivo), "utf8"
                ));
                await conexao.query(sql);
            }
            await conexao.query(
                `INSERT INTO ${banco}.migrations_aplicadas (nome) VALUES (?)`,
                [arquivo]
            );
            console.log(`Aplicada: ${arquivo}`);
        }
        console.log("Migrações concluídas.");
    } finally {
        await conexao.end();
    }
}

if (require.main === module) {
    migrar().catch((err) => {
        console.error("Falha ao aplicar migrações:", err.code || err.message);
        process.exitCode = 1;
    });
}

module.exports = { prepararSql, ARQUIVOS_MIGRATION, validarConfiguracao };
