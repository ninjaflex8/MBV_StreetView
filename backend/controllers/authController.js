const db = require("../database/connection");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const crypto = require("node:crypto");
const emailService = require("../services/emailService");

const MAX_PASSWORD_LENGTH = 50;
const MAX_PASSWORD_BYTES = 72;

function senhaValida(senha) {
  return senha.length >= 8 &&
      senha.length <= MAX_PASSWORD_LENGTH &&
      Buffer.byteLength(senha, "utf8") <= MAX_PASSWORD_BYTES;
}

exports.register = async (req, res) => {
  try {
    const { nome, email, senha } = req.body || {};

    if (
        typeof nome !== "string" ||
        typeof email !== "string" ||
        typeof senha !== "string"
    ) {
      return res.status(400).json({
        message: "Informe nome, e-mail e senha."
      });
    }

    const nomeLimpo = nome.trim();
    const emailLimpo = email.trim().toLowerCase();

    if (nomeLimpo.length < 3 || nomeLimpo.length > 30) {
      return res.status(400).json({
        message: "O nome deve ter entre 3 e 30 caracteres."
      });
    }

    if (
        !emailLimpo ||
        emailLimpo.length > 100 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLimpo)
    ) {
      return res.status(400).json({
        message: "Informe um e-mail válido, com até 100 caracteres."
      });
    }

    if (!senhaValida(senha)) {
      return res.status(400).json({
        message: "A senha deve ter entre 8 e 50 caracteres e até 72 bytes."
      });
    }

    const senhaHash = await bcrypt.hash(senha, 12);
    const [result] = await db.promise().query(
        `INSERT INTO usuarios (nome, email, senha, perfil)
         VALUES (?, ?, ?, 'cliente')`,
        [nomeLimpo, emailLimpo, senhaHash]
    );

    return res.status(201).json({
      message: "Usuário cadastrado com sucesso.",
      usuario: {
        id: result.insertId,
        nome: nomeLimpo,
        email: emailLimpo,
        perfil: "cliente"
      }
    });
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        message: "Este e-mail já está cadastrado."
      });
    }

    console.error("Erro ao cadastrar usuário:", err.code || err.message);
    return res.status(500).json({
      message: "Não foi possível realizar o cadastro."
    });
  }
};

exports.login = async (req, res) => {
  const { email, senha } = req.body || {};

  if (
      typeof email !== "string" ||
      typeof senha !== "string" ||
      !email.trim() ||
      !senha ||
      senha.length > MAX_PASSWORD_LENGTH ||
      Buffer.byteLength(senha, "utf8") > MAX_PASSWORD_BYTES
  ) {
    return res.status(400).json({
      message: "Informe um e-mail e uma senha válidos."
    });
  }

  if (!process.env.JWT_SECRET) {
    console.error("JWT_SECRET não está configurado.");
    return res.status(500).json({
      message: "Erro interno ao realizar o login."
    });
  }

  try {
    const emailLimpo = email.trim().toLowerCase();
    const [usuarios] = await db.promise().query(
        `SELECT id, nome, email, senha, perfil
         FROM usuarios
         WHERE email = ?
         LIMIT 1`,
        [emailLimpo]
    );

    if (usuarios.length === 0) {
      return res.status(401).json({
        message: "Usuário ou senha incorretos."
      });
    }

    const usuario = usuarios[0];
    const senhaCorreta = await bcrypt.compare(senha, usuario.senha);

    if (!senhaCorreta) {
      return res.status(401).json({
        message: "Usuário ou senha incorretos."
      });
    }

    const token = jwt.sign(
        { id: usuario.id, email: usuario.email },
        process.env.JWT_SECRET,
        { expiresIn: "2h", algorithm: "HS256" }
    );

    return res.status(200).json({
      message: "Login realizado com sucesso.",
      token,
      usuario: {
        id: usuario.id,
        nome: usuario.nome,
        email: usuario.email,
        perfil: usuario.perfil
      }
    });
  } catch (err) {
    console.error("Erro ao processar login:", err.code || err.message);
    return res.status(500).json({
      message: "Não foi possível realizar o login."
    });
  }
};

exports.solicitarRedefinicaoSenha = async (req, res) => {
  const email = req.body?.email;
  if (
      typeof email !== "string" ||
      !email.trim() ||
      email.trim().length > 100 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  ) {
    return res.status(400).json({ message: "Informe um e-mail válido." });
  }

  if (!emailService.configurada()) {
    return res.status(503).json({
      message: "A recuperação de senha ainda não está configurada. Entre em contato com a loja."
    });
  }

  const respostaGenerica = {
    message: "Se o e-mail estiver cadastrado, enviaremos um link para redefinir a senha."
  };

  try {
    const emailLimpo = email.trim().toLowerCase();
    const [usuarios] = await db.promise().query(
        "SELECT id, nome, email FROM usuarios WHERE email = ? LIMIT 1",
        [emailLimpo]
    );
    if (usuarios.length === 0) return res.status(202).json(respostaGenerica);

    const usuario = usuarios[0];
    const token = crypto.randomBytes(32).toString("base64url");
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    await db.promise().query(
        "DELETE FROM tokens_redefinicao_senha WHERE usuario_id = ?",
        [usuario.id]
    );
    await db.promise().query(
        `INSERT INTO tokens_redefinicao_senha (usuario_id, token_hash, expira_em)
         VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 30 MINUTE))`,
        [usuario.id, tokenHash]
    );

    try {
      await emailService.enviarEmailRedefinicao({
        email: usuario.email,
        nome: usuario.nome,
        token
      });
    } catch (err) {
      await db.promise().query(
          "DELETE FROM tokens_redefinicao_senha WHERE token_hash = ?",
          [tokenHash]
      );
      console.error("Erro ao enviar e-mail de redefinição:", err.code || err.message);
      return res.status(202).json(respostaGenerica);
    }

    return res.status(202).json(respostaGenerica);
  } catch (err) {
    console.error("Erro ao solicitar redefinição de senha:", err.code || err.message);
    return res.status(500).json({
      message: "Não foi possível processar a solicitação de redefinição."
    });
  }
};

exports.redefinirSenha = async (req, res) => {
  const { token, senha } = req.body || {};
  if (
      typeof token !== "string" ||
      !/^[A-Za-z0-9_-]{43}$/.test(token) ||
      typeof senha !== "string" ||
      !senhaValida(senha)
  ) {
    return res.status(400).json({
      message: "O link ou a senha é inválido. A senha deve ter entre 8 e 50 caracteres."
    });
  }

  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  let senhaHash;
  try {
    senhaHash = await bcrypt.hash(senha, 12);
  } catch (err) {
    console.error("Erro ao proteger a nova senha:", err.code || err.message);
    return res.status(500).json({ message: "Não foi possível redefinir a senha." });
  }

  let conexao;
  let transacaoAberta = false;
  try {
    conexao = await db.promise().getConnection();
    await conexao.beginTransaction();
    transacaoAberta = true;
    const [tokens] = await conexao.query(
        `SELECT id, usuario_id
         FROM tokens_redefinicao_senha
         WHERE token_hash = ? AND usado_em IS NULL AND expira_em > UTC_TIMESTAMP()
         LIMIT 1
         FOR UPDATE`,
        [tokenHash]
    );

    if (tokens.length === 0) {
      await conexao.rollback();
      transacaoAberta = false;
      return res.status(400).json({ message: "O link de redefinição é inválido ou expirou." });
    }

    const tokenValido = tokens[0];
    const [resultadoUsuario] = await conexao.query(
        "UPDATE usuarios SET senha = ? WHERE id = ?",
        [senhaHash, tokenValido.usuario_id]
    );
    if (resultadoUsuario.affectedRows !== 1) {
      throw new Error("A conta associada ao token de redefinição não foi encontrada.");
    }

    await conexao.query(
        `UPDATE tokens_redefinicao_senha
         SET usado_em = UTC_TIMESTAMP()
         WHERE usuario_id = ? AND usado_em IS NULL`,
        [tokenValido.usuario_id]
    );
    await conexao.commit();
    transacaoAberta = false;
    return res.status(200).json({ message: "Senha redefinida. Você já pode entrar com a nova senha." });
  } catch (err) {
    if (transacaoAberta && conexao) {
      try {
        await conexao.rollback();
      } catch (rollbackErr) {
        console.error("Erro ao reverter redefinição de senha:", rollbackErr.code || rollbackErr.message);
      }
    }
    console.error("Erro ao redefinir senha:", err.code || err.message);
    return res.status(500).json({ message: "Não foi possível redefinir a senha." });
  } finally {
    if (conexao) conexao.release();
  }
};
