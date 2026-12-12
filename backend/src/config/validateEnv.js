// src/config/validateEnv.js — exige a configuração mínima do servidor em
// QUALQUER ambiente (development, test ou production), não só em produção.
// Lança Error com a lista exata do que falta; src/server.js chama esta
// função no boot e aborta antes de escutar. Os testes não importam
// server.js (mockam database/connection), então a validação não os afeta;
// NODE_ENV=test também a contorna no boot, caso o servidor seja erguido
// por um teste de integração.

function validarConfiguracao({ allowedOrigins = [] } = {}) {
    const faltando = ["DB_HOST", "DB_PORT", "DB_USER", "DB_PASSWORD", "DB_NAME", "JWT_SECRET"]
        .filter((nome) => !process.env[nome]);
    const problemas = [...faltando];
    if (process.env.JWT_SECRET && process.env.JWT_SECRET.length < 32) {
        problemas.push("JWT_SECRET (mínimo de 32 caracteres)");
    }
    if (allowedOrigins.length === 0) {
        problemas.push("CORS_ORIGINS (ao menos uma origem)");
    }
    if (problemas.length > 0) {
        throw new Error(
            `Configuração incompleta: ${problemas.join(", ")}. ` +
            "Configure as variáveis no arquivo backend/.env (veja backend/.env.example)."
        );
    }
}

module.exports = { validarConfiguracao };
