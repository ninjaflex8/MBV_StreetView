(() => {
  "use strict";

  const form = document.getElementById("forgotPasswordForm");
  if (!form) return;

  const emailInput = document.getElementById("forgotEmail");
  const submitButton = document.getElementById("forgotPasswordButton");
  const message = document.getElementById("forgotPasswordMessage");
  const showMessage = (text, type = "error") => {
    message.textContent = text;
    message.className = `message ${type}`;
  };

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    submitButton.disabled = true;
    submitButton.setAttribute("aria-busy", "true");
    showMessage("Enviando solicitação...", "success");

    await (window.MBV_API_READY || Promise.resolve());
    if (!window.MBV_API_CONFIGURADA) {
      showMessage("A API não está configurada. Configure a URL em frontend/config.json.");
      submitButton.disabled = false;
      submitButton.removeAttribute("aria-busy");
      return;
    }

    try {
      const response = await fetch(`${window.MBV_API_URL}/auth/forgot-password`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(window.MBV_API_HEADERS || {})
        },
        body: JSON.stringify({ email: emailInput.value.trim() })
      });
      const result = await response.json();
      if (!response.ok) {
        showMessage(result.message || "Não foi possível solicitar a redefinição.");
        return;
      }
      showMessage(result.message, "success");
      form.reset();
    } catch (error) {
      showMessage(window.MBV_API_CONNECTION_ERROR_MESSAGE
          ? window.MBV_API_CONNECTION_ERROR_MESSAGE(error)
          : "Não foi possível conectar ao servidor.");
    } finally {
      submitButton.disabled = false;
      submitButton.removeAttribute("aria-busy");
    }
  });
})();
