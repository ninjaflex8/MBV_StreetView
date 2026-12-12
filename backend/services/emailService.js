const nodemailer = require("nodemailer");

function configurada() {
  const obrigatorias = ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASSWORD", "MAIL_FROM", "FRONTEND_URL"];
  if (obrigatorias.some((nome) => !process.env[nome])) return false;
  try {
    const frontendUrl = new URL(process.env.FRONTEND_URL);
    return ["http:", "https:"].includes(frontendUrl.protocol) &&
        Number.isInteger(Number(process.env.SMTP_PORT)) &&
        Number(process.env.SMTP_PORT) > 0;
  } catch {
    return false;
  }
}

function escaparHtml(valor) {
  return String(valor).replace(/[&<>"']/g, (caractere) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;"
  })[caractere]);
}

async function enviarEmailRedefinicao({ email, nome, token }) {
  if (!configurada()) {
    throw new Error("Configure SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, MAIL_FROM e FRONTEND_URL.");
  }
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT),
    secure: process.env.SMTP_SECURE === "true",
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASSWORD
    }
  });
  const url = new URL("pages/redefinir-senha.html", `${process.env.FRONTEND_URL.replace(/\/+$/, "")}/`);
  url.searchParams.set("token", token);
  const nomeSeguro = escaparHtml(nome || "cliente");

  await transporter.sendMail({
    from: process.env.MAIL_FROM,
    to: email,
    subject: "Redefinição de senha — MBV StreetView",
    text: `Olá, ${nome || "cliente"}.\n\nUse este link para redefinir sua senha. Ele expira em 30 minutos e só pode ser usado uma vez:\n${url.href}\n\nSe você não pediu a redefinição, ignore este e-mail.`,
    html: `<p>Olá, ${nomeSeguro}.</p><p>Recebemos um pedido para redefinir a senha da sua conta MBV StreetView.</p><p><a href="${url.href}">Redefinir minha senha</a></p><p>O link expira em 30 minutos e só pode ser usado uma vez. Se você não pediu a redefinição, ignore este e-mail.</p>`
  });
}

module.exports = { configurada, enviarEmailRedefinicao };
