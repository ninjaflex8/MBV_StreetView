(() => {
  "use strict";

  const form = document.getElementById("resetPasswordForm");
  if (!form) return;

  const token = new URLSearchParams(window.location.search).get("token") || "";
  const passwordInput = document.getElementById("newPassword");
  const confirmInput = document.getElementById("confirmNewPassword");
  const submitButton = document.getElementById("resetPasswordButton");
  const message = document.getElementById("resetPasswordMessage");
  const showMessage = (text, type = "error") => {
    message.textContent = text;
    message.className = `message ${type}`;
  };

  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
    showMessage("Este link de redefinição é inválido. Solicite um novo link.");
    submitButton.disabled = true;
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (passwordInput.value !== confirmInput.value) {
      showMessage("As senhas não coincidem.");
      confirmInput.focus();
      return;
    }

    submitButton.disabled = true;
    submitButton.setAttribute("aria-busy", "true");
    showMessage("Salvando sua nova senha...", "success");
    try {
      await (window.MBV_API_READY || Promise.resolve());
      if (!window.MBV_API_CONFIGURADA) {
        showMessage("A API não está configurada. Configure a URL em frontend/config.json.");
        return;
      }
      const response = await fetch(`${window.MBV_API_URL}/auth/reset-password`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(window.MBV_API_HEADERS || {})
        },
        body: JSON.stringify({ token, senha: passwordInput.value })
      });
      const result = await response.json();
      if (!response.ok) {
        showMessage(result.message || "Não foi possível redefinir a senha.");
        return;
      }
      form.hidden = true;
      showMessage(result.message, "success");
    } catch (error) {
      showMessage(window.MBV_API_CONNECTION_ERROR_MESSAGE
          ? window.MBV_API_CONNECTION_ERROR_MESSAGE(error)
          : "Não foi possível conectar ao servidor.");
    } finally {
      submitButton.disabled = !/^[A-Za-z0-9_-]{43}$/.test(token) || form.hidden;
      submitButton.removeAttribute("aria-busy");
    }
  });
})();
