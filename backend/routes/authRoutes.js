const express = require("express");
const router = express.Router();

const authController = require("../controllers/authController");
const ola = require("../controllers/ola");
const authMiddleware = require("../middleware/authMiddlewares");
const {
    loginLimiter,
    registerLimiter,
    forgotPasswordLimiter,
    resetPasswordLimiter
} = require("../middleware/rateLimit");

router.post("/login", loginLimiter, authController.login);
router.get("/teste", ola.register);
router.post("/register", registerLimiter, authController.register);
router.post("/forgot-password", forgotPasswordLimiter, authController.solicitarRedefinicaoSenha);
router.post("/reset-password", resetPasswordLimiter, authController.redefinirSenha);

router.get("/me", authMiddleware, (req, res) => {
    return res.status(200).json({
        message: "Autenticação válida.",
        usuario: req.usuario
    });
});

module.exports = router;