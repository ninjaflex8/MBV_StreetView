(() => {
  "use strict";

  // URL da API usada por todo o frontend.
  //
  // Ordem de resolução:
  //   1. `frontend/config.json` (campo `apiUrl`) quando preenchido — é o
  //      caminho de deploy (ex.: Netlify). Edite o arquivo ou gere-o no build.
  //   2. `http://localhost:3000` em localhost; a origem atual quando o
  //      backend de desenvolvimento também está servindo o frontend na porta 3000.
  //   3. Em produção (qualquer outro hostname) e sem `config.json`, a URL
  //      fica vazia e `window.MBV_API_CONFIGURADA` é `false`: o app NÃO tenta
  //      `localhost:3000` no navegador do visitante e desabilita as funções
  //      que dependem da API, com aviso.
  //
  // `window.MBV_API_READY` é uma Promise resolvida quando o `config.json`
  // já foi lido (ou quando se concluiu que não há configuração). Os módulos
  // que chamam a API devem aguardá-la antes do primeiro fetch.

  window.MBV_API_HEADERS = window.MBV_API_HEADERS || {};

  const hostname = window.location.hostname || "";
  const isLocalhost =
    hostname === "localhost" || hostname === "127.0.0.1" || hostname === "";
  const isBackendOrigin =
    window.location.port === "3000" &&
    (window.location.protocol === "http:" || window.location.protocol === "https:");
  window.MBV_API_URL = isLocalhost
    ? "http://localhost:3000"
    : isBackendOrigin ? window.location.origin : "";
  window.MBV_API_CONFIGURADA = isLocalhost || isBackendOrigin;

  function configJsonUrl() {
    try {
      const script =
        document.currentScript ||
        document.querySelector('script[src$="js/config.js"]');
      if (script && script.src) return new URL("../config.json", script.src).href;
    } catch (_) {
      // Cai no caminho relativo abaixo.
    }
    return "config.json";
  }

  window.MBV_API_READY = fetch(configJsonUrl())
    .then(response => {
      if (!response.ok) return null;
      return response.json();
    })
    .then(data => {
      const apiUrl =
        data && typeof data.apiUrl === "string" ? data.apiUrl.trim() : "";
      if (apiUrl) {
        window.MBV_API_URL = apiUrl.replace(/\/+$/, "");
        window.MBV_API_CONFIGURADA = true;
      }
    })
    .catch(() => {
      // Sem config.json (ou inválido): mantém o default por hostname.
    });

  // Distingue falha de conexão (rede/CORS: o fetch rejeita com TypeError)
  // de erro HTTP da API (resposta com status). Não tenta detectar CORS com
  // precisão — um TypeError pode ser rede fora do ar ou origem bloqueada —
  // mas a mensagem orienta a checar backend e porta do frontend.
  window.MBV_API_CONNECTION_ERROR_MESSAGE = function (error) {
    if (error instanceof TypeError) {
      return "Não foi possível conectar à API. Verifique se o backend está rodando e se o celular e o computador estão na mesma rede.";
    }
    return error && error.message
      ? error.message
      : "Não foi possível conectar à API.";
  };
})();
