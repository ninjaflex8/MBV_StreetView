// middleware/rateLimit.js — limitação de tentativas (express-rate-limit,
// armazenamento em memória, por processo).
// Limites:
//   - login: 5 tentativas / 15 min por IP + e-mail (dificulta força bruta
//     sem bloquear outros usuários do mesmo IP).
//   - cadastro: 10 tentativas / 1 h por IP (dificulta cadastro em massa).
//   - criação de pedido: 30 pedidos / 1 h por usuário autenticado.
//   - recuperação de senha: 3 pedidos / 1 h por IP e 10 redefinições / 15 min.
// As respostas de limite excedido são JSON { message }, como o resto da API.
// `criarLimitador` existe para os testes usarem limites pequenos.

const { rateLimit, ipKeyGenerator } = require("express-rate-limit");

function criarLimitador({ windowMs, limit, message, keyGenerator }) {
    return rateLimit({
        windowMs,
        limit,
        standardHeaders: "draft-7",
        legacyHeaders: false,
        keyGenerator,
        handler: (_req, res) => res.status(429).json({ message })
    });
}

const loginLimiter = criarLimitador({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    message: "Muitas tentativas de login. Tente novamente em 15 minutos.",
    keyGenerator: (req) => {
        const email = typeof req.body?.email === "string"
            ? req.body.email.trim().toLowerCase()
            : "";
        return `${ipKeyGenerator(req.ip)}:${email}`;
    }
});

const registerLimiter = criarLimitador({
    windowMs: 60 * 60 * 1000,
    limit: 10,
    message: "Muitas tentativas de cadastro. Tente novamente em 1 hora."
});

const criarPedidoLimiter = criarLimitador({
    windowMs: 60 * 60 * 1000,
    limit: 30,
    message: "Muitos pedidos em pouco tempo. Tente novamente em 1 hora.",
    keyGenerator: (req) => `usuario:${req.usuario?.id ?? ipKeyGenerator(req.ip)}`
});

const forgotPasswordLimiter = criarLimitador({
    windowMs: 60 * 60 * 1000,
    limit: 3,
    message: "Muitas solicitações de recuperação. Tente novamente em 1 hora."
});

const resetPasswordLimiter = criarLimitador({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    message: "Muitas tentativas de redefinição. Tente novamente em 15 minutos."
});

module.exports = {
    criarLimitador,
    loginLimiter,
    registerLimiter,
    criarPedidoLimiter,
    forgotPasswordLimiter,
    resetPasswordLimiter
};
