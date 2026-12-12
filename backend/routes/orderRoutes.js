const express = require("express");
const authMiddleware = require("../middleware/authMiddlewares");
const commerceController = require("../controllers/commerceController");
const { criarPedidoLimiter } = require("../middleware/rateLimit");

const router = express.Router();

router.use(authMiddleware);
router.get("/", commerceController.listarPedidos);
router.post("/", criarPedidoLimiter, commerceController.criarPedido);

module.exports = router;
