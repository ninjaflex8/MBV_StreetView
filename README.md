# MBV StreetView

**Uma loja, uma marca e um projeto feito com vontade de aprender construindo algo real.**

A MBV StreetView é meu projeto pessoal de uma loja virtual de roupas e acessórios. A ideia é criar uma experiência de compra simples e familiar para quem visita a loja e, ao mesmo tempo, desenvolver uma ferramenta que me permita cuidar dos produtos e do estoque sem depender de alterações manuais no banco de dados.

Mais do que uma vitrine, este projeto reúne as partes que fazem uma loja funcionar: catálogo, detalhes dos produtos, sacola, contas de clientes, pedidos e um painel administrativo. Estou construindo tudo por etapas, preservando o que já funciona e aprendendo com cada melhoria.

## A experiência da loja

Na vitrine, o cliente pode explorar os produtos e usar os filtros disponíveis. Ao escolher **Ver produto**, acessa uma página com as informações e as opções disponíveis — como tamanho, cor e quantidade — antes de adicionar o item à sacola. A sacola existente é mantida no navegador, e o estoque é conferido pelo sistema.

A área administrativa é separada da loja. Nela, uma conta autorizada pode gerenciar produtos, categorias, variações, imagens e estoque, além de consultar pedidos e movimentações. O acesso é verificado no backend; esconder uma página ou botão no navegador não substitui essa proteção.

O visual segue a identidade da MBV: tons de creme, branco e carvão, com detalhes em roxo — a cor oficial da marca é o roxo `#6D28D9` (destaque, sobre fundo claro) e `#32105B` (roxo escuro, usado em barras e textos sobre roxo-claro), consistente nos temas claro e escuro. Não há verde-oliva no CSS: o README anterior citava verde-oliva por engano e foi corrigido em 2026-12-10 para refletir o roxo que o site realmente usa. A intenção é manter a navegação clara, acolhedora e familiar, sem sobrecarregar a experiência.

## O que o projeto usa

- **Loja:** HTML, CSS e JavaScript.
- **Servidor e API:** Node.js, Express e CommonJS.
- **Dados:** MySQL com `mysql2`.
- **Contas:** JWT e senhas protegidas com bcrypt.

O código está dividido entre `frontend/` e `backend/`. A loja e o painel usam a API existente; o painel não é um sistema separado nem cria uma segunda sacola.

## Compatibilidade de navegadores

O frontend é destinado às versões estáveis atuais de Chrome, Edge, Firefox e Safari, em computadores e celulares. Recursos visuais têm fallbacks quando possível, mas funcionalidades como login e catálogo dinâmico exigem JavaScript moderno, `fetch` e uma origem HTTP/HTTPS; abrir as páginas por `file://` não é suportado. Internet Explorer e navegadores sem suporte a JavaScript moderno não são compatíveis.

## Rodar localmente

É necessário ter Node.js 20 ou superior e um MySQL 8.0.16 ou superior disponível (as migrações usam `CHECK`s, que só valem a partir do MySQL 8.0.16). Na raiz do projeto, no PowerShell:

```powershell
if (-not (Test-Path backend\.env)) { Copy-Item backend\.env.example backend\.env }
Set-Location backend
npm ci
npm test
npm run migrate
npm run dev
```

Antes de iniciar o servidor, configure as credenciais do banco e as demais variáveis necessárias em `backend/.env` (todas estão listadas e comentadas em `backend/.env.example`). O servidor exige `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` e `JWT_SECRET` (com no mínimo 32 caracteres) em qualquer ambiente e falha no boot informando o que falta. Não compartilhe nem envie esse arquivo ao GitHub.

Em desenvolvimento, abra `http://localhost:3000` depois de iniciar o backend: ele também serve a pasta `frontend` na mesma origem, inclusive as páginas de redefinição de senha. Para testar em um telefone na mesma rede Wi-Fi, abra `http://<IPv4-do-computador>:3000` (consulte `ipconfig` no Windows); o firewall do Windows pode pedir autorização para o Node.js em redes privadas. O telefone e o computador precisam estar na mesma rede, e `localhost` no telefone aponta para o próprio telefone, não para o computador. Alternativamente, sirva `frontend/` com o Live Server do VS Code; nesse caso, `frontend/config.json` (`{ "apiUrl": "" }` por padrão) usa a API local quando o site está em `localhost`. Abrir as páginas diretamente por `file://` pode impedir a comunicação com a API.

Em desenvolvimento o backend aceita qualquer origem `http://localhost:<porta>` (a vitrine pode ser servida em outra porta além da 5500 do Live Server); em produção só entram as origens de `CORS_ORIGINS`. O servidor responde `GET /health` mesmo com o banco fora do ar (nesse caso, com status degradado); as demais rotas precisam do MySQL.

## Banco e primeiro acesso administrativo

As migrações estão em `backend/database/migrations/` e são aplicadas em ordem por `npm run migrate` (a partir de `backend/`), que registra cada migração aplicada em `migrations_aplicadas`:

1. `000-create-database-usuarios.sql` — cria o banco `MBV_Shop` e a tabela `usuarios`
2. `001-add-usuario-perfil.sql`
3. `002-create-commerce-tables.sql` — tabelas do comércio e seed dos 8 produtos, com variações e estoque inicial
4. `003-product-size-control.sql`
5. `004-password-reset-tokens.sql` — tokens temporários de uso único para redefinição de senha

Faça backup e confira o schema antes de executá-las. O seed cadastra variações com estoque para os 8 produtos (tamanhos P/M/G para camisetas e jaqueta; tamanho único para os bonés) e serve as imagens do seed em `/imagens/...` pela API. As combinações de tamanho, cor e estoque do seed usam a cor genérica "Única"; ajuste-as no painel conforme os produtos reais, pois o sistema não inventa essas informações.

Para conceder acesso administrativo, use `promote-user-to-admin.sql` somente após substituir o campo indicado pelo e-mail da conta existente que deve receber a permissão. O cadastro público cria clientes e não concede acesso de administrador.

O painel admin permite confirmar e cancelar pedidos (`POST /admin/pedidos/:id/confirmar` e `POST /admin/pedidos/:id/cancelar`). O cancelamento de um pedido pendente só muda o status; o de um pedido confirmado estorna o estoque com movimentação de entrada. Pedidos já cancelados não podem ser cancelados novamente.

A recuperação de senha envia um link de uso único, válido por 30 minutos, ao e-mail cadastrado. Para habilitá-la, configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` e `FRONTEND_URL` em `backend/.env`; sem SMTP, o endpoint informa que a recuperação ainda não está configurada.

## Em desenvolvimento

O fluxo de pedidos registra solicitações pendentes, mas **não processa pagamentos**. A confirmação no painel representa uma ação operacional e atualiza o estoque; não comprova que um pagamento foi recebido. Integrações reais de pagamento e frete e a preparação do ambiente de produção ainda precisam ser feitas antes de operar uma loja real.

Para publicar, configure a URL HTTPS da API em `frontend/config.json` (`{ "apiUrl": "https://sua-api.exemplo.com" }`; deixe `"apiUrl": ""` para manter o comportamento local). Sem URL configurada, o site publicado exibe o catálogo estático e desabilita login, sacola/checkout e admin com aviso, em vez de tentar `localhost:3000` no navegador do visitante. No Netlify, edite `frontend/config.json` antes do deploy ou gere-o no build (o `netlify.toml` publica a pasta `frontend`, incluindo o `config.json`). Também defina as origens permitidas pelo backend e use armazenamento persistente para imagens. Também é necessário validar as migrações no MySQL do ambiente de destino. Até lá, o projeto deve ser tratado como uma aplicação em desenvolvimento.
