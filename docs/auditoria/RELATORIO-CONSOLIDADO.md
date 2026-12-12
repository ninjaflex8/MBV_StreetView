# Auditoria completa — MBV_StreetView (consolidado)

- Repositório: https://github.com/ninjaflex8/MBV_StreetView.git
- Commit auditado: 83481d8
- Data: 2026-12-10
- Clone local (só local, nada enviado ao GitHub): ~/workspace/mbv-streetview-auditoria/MBV_StreetView/
- Relatórios por frente: ~/workspace/mbv-streetview-auditoria/relatorios-frentes/ (testes-funcionais.md, frontend-ui-ux.md) e relatorio-backend-arquitetura-seguranca-banco.md na raiz da pasta de auditoria.
- Autorização: Marcos autorizou executar e testar localmente.

## 1. Situação geral

Diferente da Barbearia (site estático), aqui é um projeto full-stack real, em desenvolvimento:

- Frontend: HTML, CSS e JavaScript puro, sem build, em `frontend/` — publicado via Netlify (`netlify.toml` só publica o frontend).
- Backend: Node.js 20+ (testado em 24.22.1), Express 5.2.1, CommonJS, MySQL com `mysql2` (pool de 10), JWT e bcrypt, em `backend/`.
- Banco: migrações em `backend/database/migrations/` (001, 002, 003) + `MBV_DataBase.sql`.
- Loja com catálogo, detalhes, sacola, contas, pedidos e painel admin. Sem processamento de pagamento — o pedido é pendente e a confirmação no admin é operacional, com baixa de estoque. Isso está correto e bem comunicado na UI.

## 2. Verificação por execução (confirmado por mim e pelas frentes)

- `npm ci` no backend: OK, 130 pacotes.
- `npm test`: **21/21 passaram, 0 falharam** (~1,3 s). Ressalva decisiva: todos os testes usam banco falso em memória. Nenhum toca o MySQL real. Suíte verde não prova funcionamento ponta a ponta.
- Servidor real: **não sobe sem MySQL** — e não havia MySQL neste ambiente. `server.js` só chama `app.listen` dentro do callback de sucesso de `db.getConnection`, então nem o `GET /health` responde sem banco. Verificado por leitura em `backend/src/server.js:56,83-95`.
- Frontend estático servido localmente: `index.html`, páginas, CSS, JS e imagens retornam 200. Com a API fora, produto/login/sacola/checkout/admin falham nos fetch para `localhost:3000`.
- Nenhum endpoint real pôde ser testado com curl contra o servidor de verdade por falta de MySQL. Fluxos reais (login, pedido, admin) não foram executados ponta a ponta.

## 3. Achados críticos

### C1 — O projeto não é inicializável do zero: não existe DDL de `usuarios` nem do banco
`grep CREATE TABLE usuarios` = zero em todo o repo. `MBV_DataBase.sql` tem só `USE MBV_Shop; SELECT id, nome, email, senha FROM usuarios` (sem `;`, sem CREATE). O README admite que as migrations pressupõem banco e tabela já existentes, e a 002 exige `usuarios.id BIGINT UNSIGNED` e aborta se for `INT`. Clone novo não sobe mesmo com MySQL instalado.
Correção: versionar `000-create-database-usuarios.sql` com o `CREATE TABLE usuarios` exato + runner / `npm run migrate` com registro de versão.

### C2 — `backend/.env.example` não existe, mas o README manda copiá-lo
`README.md` ("Rodar localmente"): `Copy-Item backend\.env.example backend\.env`. Nenhum `.env*` versionado, embora o `.gitignore` tenha `!.env.example`. O primeiro passo documentado falha. Variáveis só se descobrem lendo o código: `DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME, JWT_SECRET, CORS_ORIGINS, PORT, PRODUCT_IMAGES_DIR`. Sem `JWT_SECRET` o login dá 500; sem DB o servidor nem sobe.
Correção: criar `backend/.env.example` com todas as variáveis e exemplos, sem segredo real.

### F1 — API hardcoded para `localhost:3000`; o deploy Netlify nasce quebrado
`frontend/js/config.js:1`: `window.MBV_API_URL = "http://localhost:3000"`. `netlify.toml` publica só o frontend, sem redirects/headers nem variável de ambiente. O site publicado tem vitrine estática funcionando, mas produto, login, cadastro, sacola e admin tentam `fetch("http://localhost:3000")` no navegador do visitante (mixed content / conexão recusada).
Correção: ler a URL de um `config.js` gerado no build/deploy (ou `config.json`), com fallback que desabilita botões dependentes de API e avisa.

## 4. Achados altos

- **A1 (backend) — Sem rate limiting / proteção contra força bruta** em login, cadastro e pedidos. Senha mínima só 6 caracteres, sem complexidade. Correção: `express-rate-limit`, lockout, bcrypt 12 rounds (hoje 10).
- **A2 (backend) — Segredo JWT e credenciais sem exigência fora de produção; defaults inseguros.** `server.js:61-80` só exige `JWT_SECRET` ≥32 em produção. Em dev, `DB_USER=root`, `DB_PASSWORD=""`. Correção: exigir em qualquer ambiente e remover defaults.
- **A3 (backend) — Sem handler 404 nem error handler global.** Rota inexistente devolve HTML padrão do Express; erro não tratado vira 500 HTML inconsistente com a API JSON.
- **A4 (backend) — `status='cancelado'` existe no schema, mas nenhum código cancela pedido.** `002:98` tem o ENUM; `grep cancelado` em JS = zero. Sem cancelamento/estorno de estoque pela app.
- **A5 (backend) — Seed sem imagem válida e sem estoque.** Seed usa `imagens/camisa_pain.jpg`, mas a API só serve `/uploads`; e o seed não insere nenhuma variação — 8 produtos nascem com estoque zero e não podem ser comprados até cadastro manual.
- **A1 (frontend) — Sem API, a compra é impossível apesar do catálogo na página.** `product.js:288-314` só renderiza se `GET /produtos` responder; produtos estáticos não têm variações.
- **A2 (frontend) — "Meus pedidos" é página órfã.** Zero referências a `pedidos.html` em todo o frontend; botão "Olá, {nome}" tem `href="#"` e não faz nada.
- **A3 (frontend) — Carrossel com autoplay de 5 s e sem botão de pausa.** `carousel.js:14`. WCAG 2.2.2; JS ignora `prefers-reduced-motion`.
- **A4 (frontend) — CORS só aceita Live Server/WebStorm.** `server.js:14-22` default `localhost:5500` + `63342` em dev. Servir o frontend em outra porta quebra a API no navegador, com erro genérico.
- **A5 (frontend) — Sem JavaScript, o site perde a função (nenhum `<noscript>`).** Produto fica em "Carregando produto…", sacola/login/cadastro não funcionam, sem explicação.
- **/health inalcançável sem banco** (`server.js:56,95`) e **erro de conexão MySQL sem detalhe** (`server.js:85`, mensagem vazia).

## 5. Achados médios

Backend: sem paginação/filtro/busca e sem `GET /produtos/:id|/:slug` (detalhe baixa o catálogo inteiro no cliente); sem CSP/HSTS; JWT sem revogação (2h, sem refresh/blacklist, sem logout/troca de senha); promoção a admin só por SQL com e-mail pessoal hardcoded em `promote-user-to-admin.sql:4`; migrations sem runner nem tabela de versão; pedido pendente não reserva estoque (dois pendentes podem vender o mesmo item, só a confirmação falha).

Frontend: se `/produtos/categorias` falhar, o catálogo inteiro é descartado (`store.js:429-471`); admin sem proteção contra duplo envio (ao contrário de login/cadastro); dois `<main>` e dois `<h1>` no admin; identidade visual diverge do README (sem verde-oliva, accent é roxo `#6D28D9`); tabelas do admin sem `scope="col"` e com rolagem horizontal no mobile; card da API quebra se `categoria` vier nula e perde as tags da vitrine; `orders.js`/`admin.js` chamam `.trim()` sem guarda.

## 6. Achados baixos

Backend: `package.json` `"main": "index.js"` inexistente, sem `engines`; `GET /auth/teste` público; `ajustarEstoque` sem checar teto; `validarProduto` aceita qualquer URL http(s); `criarProduto` via multipart rejeita `variacoes` como string JSON; `centavos()` trunca 3ª casa; `excluirVariacao` depende do FK; CHECKs só valem no MySQL 8.0.16+ (versão mínima não documentada); `.idea/dataSources/data_sources_history.xml` versionado; `npm audit` bloqueado por política da VM (403) — vulnerabilidades de dependências não verificadas por essa via.

Frontend: ícone do menu mobile não muda ao abrir; ordenação "Em destaque" frágil (depende de sort estável); login mostra "Verificando..." com estilo de sucesso; seletor de tema injetado via JS; metas de descrição ausentes em login/cadastro; `camisa_onepiace.jpg` (erro de digitação, funciona porque referência e arquivo coincidem); logo 1,4 MB servido a 39 px; `@import` do Google Fonts bloqueia renderização.

## 7. O que está correto / bom

- Autorização no backend, não só no frontend; perfil relido do banco a cada request; token com `perfil:"admin"` forjado é rejeitado (coberto por teste); cadastro força `'cliente'`.
- SQL parametrizado nas 51 chamadas `query()`; nenhum valor de usuário concatenado.
- Transações + `FOR UPDATE` onde importa; idempotência de pedido (UUID + sha256, UNIQUE); preço recalculado do banco, nunca confia no cliente.
- Upload bem defendido: 5 MB, MIME, checagem de magic bytes vs MIME, nome aleatório, remoção automática em erro.
- Validação consistente; erros não vazam stack; hash nunca devolvido.
- Schema 002 bem modelado: InnoDB, utf8mb4, FKs `ON DELETE RESTRICT`, CHECKs, UNIQUEs, índices, seed idempotente, migrations com guardas.
- Frontend: zero assets quebrados; sacola bem cuidada (validação de localStorage, limite de estoque, idempotência, drawer com focus trap/Escape); acessibilidade acima da média (skip-link, aria-live, labels, foco visível, prefers-reduced-motion, tema claro/escuro); contraste WCAG AA em todos os pares calculados; estados de erro/loading/vazio na maioria dos fluxos.
- Fluxo de pedido/estoque correto por desenho: pendente sem baixa → confirmação em transação com `FOR UPDATE` → baixa + movimentação `saida_pedido`.

## 8. README x realidade (divergências confirmadas)

- "Copie `backend\.env.example`" → arquivo não existe.
- "Node.js 20+" → nada impõe no `package.json`.
- "Pedidos não processam pagamentos" → correto, confirmado no código e bem comunicado na UI.
- "Acesso verificado no backend" → correto.
- "Migrations pressupõem banco e `usuarios` existentes" → correto, mas o DDL não está em lugar nenhum.
- "Configure URL HTTPS em `config.js`" → correto como instrução; hoje é `http://localhost:3000` hardcoded.
- "Sirva `frontend` com servidor local" → parcialmente falso: só funciona na porta 5500/63342 por causa do CORS.
- Visual "verde-oliva" → não existe no CSS; accent é roxo.
- `LEVANTAMENTO-ADMIN-PRODUTOS.md` desatualizado: afirma que não existe tela admin, perfil ignorado e catálogo estático — tudo já implementado; é documento histórico.

## 9. Cobertura de testes

21 testes, 21 passaram. `authProfiles` (perfil forjado, demissão, token expirado), `productVariants`, `productImageUpload`, `databaseConnection` (só checa que o pool expõe `getConnection`). Não cobertos: `criarPedido`/`confirmarPedido` (idempotência, concorrência), `ajustarEstoque`, categorias, brute-force, CORS, migrations contra MySQL real. Nenhum teste de integração com banco.

## 10. Prioridade sugerida

1. C1 + C2 + F1 primeiro — hoje o projeto não é reproduzível do zero nem publicável como loja.
2. Depois A1/A2/A3 (backend) e A1/A2 (frontend) antes de qualquer exposição pública.
3. Na sequência: A4/A5, M1-M6 e os baixos.

Nada foi enviado ao GitHub. Mudanças, se houver correção, ficam só no clone local, aguardando revisão.

## 11. Correções aplicadas (2026-12-10) — validação final independente

Dois agentes corrigiram em paralelo no clone local; esta seção é a verificação independente do agente de validação final (não uma cópia dos relatórios das frentes). **Nenhum commit, push ou deploy foi feito**: `git log --oneline -1` continua em `83481d8` (branch `main`) e todas as mudanças seguem apenas na working tree.

### 11.1. Working tree verificada (`git status --short`)

Modificados (27): `LEVANTAMENTO-ADMIN-PRODUTOS.md`, `README.md`, `backend/controllers/authController.js`, `backend/controllers/commerceController.js`, `backend/database/connection.js`, `backend/database/migrations/002-create-commerce-tables.sql`, `backend/database/migrations/003-product-size-control.sql`, `backend/database/migrations/promote-user-to-admin.sql`, `backend/package-lock.json`, `backend/package.json`, `backend/routes/adminRoutes.js`, `backend/routes/authRoutes.js`, `backend/routes/orderRoutes.js`, `backend/src/server.js`, `frontend/css/style.css`, `frontend/index.html`, `frontend/js/carousel.js`, `frontend/js/config.js`, `frontend/js/login.js`, `frontend/js/orders.js`, `frontend/js/product.js`, `frontend/js/register.js`, `frontend/js/store.js`, `frontend/pages/areadelogin.html`, `frontend/pages/paginaderegistro.html`, `frontend/pages/produto.html`, `netlify.toml`.

Novos (não rastreados): `backend/.env.example`, `backend/database/migrations/000-create-database-usuarios.sql`, `backend/middleware/rateLimit.js`, `backend/scripts/` (`migrate.js`), `backend/src/config/validateEnv.js`, `backend/tests/backendCorrections.test.js`, `backend/tests/cancelarPedido.test.js`, `docs/` (esta auditoria), `frontend/config.json`, `frontend/js/static-catalog.js`.

### 11.2. Backend — o que foi feito e verificado

- **C1**: `backend/database/migrations/000-create-database-usuarios.sql` (novo) — `CREATE DATABASE IF NOT EXISTS MBV_Shop` + `CREATE TABLE IF NOT EXISTS usuarios` com `id BIGINT UNSIGNED AUTO_INCREMENT`, `nome VARCHAR(30)`, `email VARCHAR(100)` UNIQUE, `senha VARCHAR(255)`, `perfil ENUM('cliente','admin') DEFAULT 'cliente'`. `backend/scripts/migrate.js` (novo) + `npm run migrate` no `package.json` — aplica 000→003 em ordem e registra em `migrations_aplicadas` (idempotente; trata `DELIMITER $$` das migrations 001–003). Verificado por leitura; **não executado contra MySQL real** (não há MySQL na VM — ver pendências).
- **C2**: `backend/.env.example` (novo) — lista todas as variáveis lidas no código: `NODE_ENV`, `PORT`, `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `JWT_SECRET`, `CORS_ORIGINS`, `PRODUCT_IMAGES_DIR`, sem segredo real. Verificado por leitura.
- **A2**: `backend/src/config/validateEnv.js` (novo) + `backend/database/connection.js` (sem defaults — `root`/senha vazia removidos) + `server.js` (validação em qualquer ambiente exceto `test`). Verificado por execução: boot sem env aborta com `Error: Configuração incompleta: DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME, JWT_SECRET. Configure as variáveis no arquivo backend/.env (veja backend/.env.example).`
- **A1**: `backend/middleware/rateLimit.js` (novo, `express-rate-limit` 8.7.6 no `package.json`) — aplicado em `authRoutes.js` (`loginLimiter` no `/login`, `registerLimiter` no `/register`) e `orderRoutes.js` (`criarPedidoLimiter` no `POST /`); `authController.js` passa a exigir senha mínima de 8 caracteres (`senhaValida`, mensagem "entre 8 e 50 caracteres") e `bcrypt.hash(senha, 12)`. Verificado por leitura + testes (limiter retorna 429 em JSON).
- **A3**: `server.js` — 404 JSON (`{"message":"Rota não encontrada."}`) + error handler global JSON; `/health` responde mesmo sem banco. Verificado por execução (ver 11.4).
- **A4**: `commerceController.js` — `cancelarPedido` (linha 936) + rota `POST /admin/pedidos/:id/cancelar` em `adminRoutes.js:30`. Pendente só muda o status; confirmado estorna estoque com movimentação de entrada; já cancelado retorna 409. Verificado por leitura + testes.
- **A5**: seed da 002 passa a usar `/imagens/...` (8 produtos, linhas 172–193) + `UPDATE` de compatibilidade para `imagens/...` sem barra; seed insere variações (`INSERT IGNORE INTO variacoes_produtos`, linha 207) e movimentações de entrada (`INSERT INTO movimentacoes_estoque`, linha 235); `server.js:65` serve `/imagens` a partir de `frontend/imagens`; `validarProduto` aceita `imagens/...` e `/imagens/...` (linhas 74–75). 003: `controla_tamanho` para acessórios (linhas 36, 62). `promote-user-to-admin.sql`: e-mail pessoal hardcoded trocado por placeholder `SEU_EMAIL_AQUI` (linha 5). `server.js`: CORS aceita `http://localhost:<qualquer-porta>` em dev (regex em `origemPermitidaEmDesenvolvimento`); exporta `app`.
- **README**: seções de backend reescritas (rodar localmente com `npm run migrate`, `.env.example`, exigência de env, `/health` degradado, migrações 000–003, seed com variações/estoque e `/imagens`, cancelamento de pedidos, deploy). Verificado: as edições dos dois agentes convivem sem conflito nem duplicação — o README está coeso (6 seções); nenhum ajuste de reconciliação foi necessário.

### 11.3. Frontend — o que foi feito e verificado

- **F1**: `frontend/config.json` (novo, `{"apiUrl": ""}`) + `frontend/js/config.js` — lê `config.json` via fetch; default `http://localhost:3000` só em localhost/127.0.0.1; fora disso sem URL a API fica desabilitada (`MBV_API_CONFIGURADA=false`); expõe `MBV_API_READY` (Promise) e `MBV_API_CONNECTION_ERROR_MESSAGE`. Verificado por leitura + serving (abaixo).
- **A1/A2**: `frontend/js/static-catalog.js` (novo, 8 produtos sem variações/estoque inventado) + `store.js` (aguarda `MBV_API_READY`; sem API mantém catálogo estático com aviso; checkout bloqueado; link "Ver meus pedidos" → `pages/pedidos.html`) + `product.js` (renderiza estático com aviso e controles desabilitados sem API). `index.html`: "Olá, {nome}" agora aponta para `pages/pedidos.html`.
- **A3**: `carousel.js` — botão play/pause (`data-carousel-toggle`, `aria-pressed`), pausado por padrão com `prefers-reduced-motion: reduce`.
- **A4**: `login.js`, `register.js`, `orders.js` aguardam `MBV_API_READY` e bloqueiam com aviso sem API.
- **A5**: `<noscript>` em `index.html`, `pages/produto.html`, `pages/areadelogin.html`, `pages/paginaderegistro.html`; `style.css` (`.carousel-toggle`, `.noscript-notice`); `netlify.toml` (comentário + `Cache-Control: no-cache` para `/config.json`).
- **README/LEVANTAMENTO**: "verde-oliva" corrigido para roxo `#6D28D9` / `#32105B`; `LEVANTAMENTO-ADMIN-PRODUTOS.md` marcado como documento histórico no topo.

### 11.4. Verificado por execução (validação final, 2026-12-10)

- `cd backend && npm test`: **34/34 passaram, 0 falharam** (~3,4 s; antes da correção: 21/21). 13 testes novos: `backendCorrections.test.js` (C2, C1, runner, A2, A1 senha/limiter, A3 404, `/health` degradado com e sem subprocesso) e `cancelarPedido.test.js` (404, 409, pendente sem tocar estoque, confirmado com estorno). Nenhuma falha; nomes/mensagens de erro: nenhum.
- `node --check` em 8 JS do frontend (`config.js`, `static-catalog.js`, `store.js`, `product.js`, `carousel.js`, `login.js`, `register.js`, `orders.js`): todos OK.
- Frontend servido com `python3 -m http.server 8124`: HTTP 200 em `index.html`, `config.json` (`{"apiUrl":""}`), `pages/produto.html`, `pages/areadelogin.html`, `pages/paginaderegistro.html`, `pages/pedidos.html`, `js/config.js`, `js/static-catalog.js`, `css/style.css`.
- Boot do servidor sem env (`NODE_ENV=development PORT=3456`, sem `.env`): aborta listando o que falta (ver 11.2, A2). Boot com env e MySQL fora (`DB_PORT=39999`): escuta na porta 3457, loga `Erro ao conectar ao MySQL [ECONNREFUSED]`, `GET /health` → **503 `{"status":"degradado","banco":"indisponivel"}`**, `GET /rota-inexistente` → **404 `{"message":"Rota não encontrada."}`**. Nenhuma senha exposta nas respostas ou logs. Servidores de teste encerrados após a verificação (portas 3457 e 8124 livres ao final).

### 11.5. O que ficou PENDENTE (não verificado ou não corrigido)

- **Migrações e fluxos reais contra MySQL não executados**: não há MySQL na VM. `npm run migrate` (000→003), o seed real, login/pedido/confirmação/cancelamento ponta a ponta e o `/health` 200 com banco OK continuam sem prova por execução — só cobertos por testes com banco mockado. É o passo seguinte obrigatório antes de qualquer uso real.
- **Teste em navegador real não feito**: fallback estático, play/pause do carrossel, `config.json` e fluxos de login/sacola foram verificados por leitura + `node --check` + serving estático, não por execução no DOM.
- **`admin.js` NÃO aguarda `MBV_API_READY` (confirmado)**: `grep -c MBV_API_READY frontend/js/admin.js` = 0, e `start()` (linha 641) é chamado imediatamente ao carregar, fazendo `api("/auth/me")` e `loadCategories()/loadProducts()/loadDashboard()` sem esperar a leitura do `config.json`. Em deploy sem `config.json`, usa a URL default por hostname (vazia → caminho relativo, erro tratado na UI), mas o fetch inicial acontece antes da configuração estar pronta.
- **Frontend não prefixa `/imagens/` com a origem da API (confirmado)**: `store.js:21-23` (`imageUrlForBrowser`), `product.js:178-188` (`resolveImageUrl`) e `admin.js:35` (`resolveImageUrl`) só prefixam `/uploads/` com `window.MBV_API_URL`; URLs `/imagens/...` vindas da API são resolvidas contra a origem do próprio frontend. Hoje funciona porque as 9 imagens existem em `frontend/imagens/` e o Netlify publica a pasta `frontend` inteira — mas o `/imagens` servido pelo backend fica redundante para o frontend, e a renderização quebra se o frontend for servido sem a pasta `imagens`. Pendência de consistência/robustez (baixa), não de quebra atual.
- **`npm audit` bloqueado**: vulnerabilidades de dependências continuam não verificadas por essa via (403 por política da VM, conforme a auditoria original); não re-testado nesta validação.
- Ressalvas herdadas da auditoria que as correções não endereçaram (fora do escopo desta rodada): pedido pendente não reserva estoque; JWT sem revogação/refresh/logout; sem paginação/busca nem `GET /produtos/:id`; sem CSP/HSTS; `GET /auth/teste` público; `package.json` sem `engines` e `"main": "index.js"` inexistente.

Confirmação final: nenhum commit, push ou deploy foi feito nesta validação — HEAD segue em `83481d8`, branch `main`, mudanças só no clone local.
