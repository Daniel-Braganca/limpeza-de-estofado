# Project Status - Bragança Higi&Clean

Data da atualização: 2026-12-15

## Decisões confirmadas
- Nome do app/produto exibido: **Bragança Higi&Clean** (mesmo nome da empresa).
- Uso em Android e iPhone: **PWA instalável** (Adicionar à tela inicial). Sem loja/APK.
- Hospedagem alvo (gratuita): **Cloudflare Pages (web) + Render (API) + Neon (Postgres)**.
- WhatsApp padrão (Instagram): +55 22 99737-0144.
- Uploads em produção: **STORAGE_DRIVER=db** (arquivos no PostgreSQL) porque Render free não tem disco persistente.

## Status das etapas
- [x] Etapa 1 — Planejamento e arquitetura
- [x] Etapa 2 — Estrutura do projeto e identidade visual (base)
- [x] Etapa 3 — Banco de dados e autenticação (migration + seed executados; login validado)
- [x] Etapa 4 — Dashboard (endpoint real + UI integrada)
- [x] Etapa 5 — Cadastro de clientes (CRUD API + tela web validados)
- [x] Etapa 6 — Agenda (CRUD + calendário dia/semana/mês + status + conflito de horário)
- [x] Etapa 7 — Orçamentos (CRUD + itens + status + PDF com logo + WhatsApp)
- [x] Etapa 8 — Ordens de serviço (API + tela web + PDF/comprovante validados)
- [x] Etapa 9 — Financeiro e despesas (API + telas web validadas)
- [x] Etapa 10 — Produtos e estoque (API + tela web + consumo por OS validados)
- [x] Etapa 11 — Fotos e WhatsApp (upload/galeria antes-depois por OS + links WhatsApp)
- [x] Etapa 12 — Relatórios (visão gerencial + filtros por período + exportação PDF)
- [x] Etapa 13 — Testes, correções e preparação para publicação (configurações, storage DB, smoke tests)

## Ambiente local (validado em 2026-12-15)
- PostgreSQL **19 nativo do Windows** (serviço `postgresql-x64-19`) em `localhost:5432`.
- Senha do usuário `postgres`: `postgres` (backup do pg_hba em `C:\Program Files\PostgreSQL\19\data\pg_hba.conf.bak-estofaflow`).
- Banco `estofaflow`; migrations aplicadas (inclui `20261214020500_stored_files`).
- `.env` (raiz e `apps/api/.env`): `DATABASE_URL="postgresql://postgres:postgres@localhost:5432/estofaflow?schema=public"`.
- Comandos: `npm run dev:api` (terminal 1) e `npm run dev` (terminal 2) → http://localhost:5173
- Login: `admin@bragancahigieclean.com.br` / `admin123`.

## Concluído
- Monorepo `apps/web` + `apps/api`; tema azul-marinho; layout responsivo (sidebar desktop, bottom nav mobile, drawer).
- PWA (manifest/service worker) + logo original no login/menu e ícones.
- Prisma schema completo (clientes, serviços, orçamentos/itens, OS/itens/detalhes/fotos, agenda, recebíveis/pagamentos, despesas, produtos/movimentos, settings, arquivos armazenados).
- Auth: JWT access+refresh, guard global, rotas públicas (`/auth/login`, `/auth/refresh`, `/health`), `GET /auth/me`.
- Front: login real, proteção de rotas, sessão persistida, logout.
- **Clientes**: CRUD com busca, paginação, soft delete, máscaras (telefone/CPF/CEP), busca CEP (ViaCEP), link WhatsApp.
- **Dashboard**: métricas reais do mês, série de 6 meses e próximos agendamentos, tudo via API.
- **Agenda (Etapa 6)**: API `/appointments` (listar por período, detalhe, criar, editar, status, remover); bloqueio de conflito de horário (409); visões Dia/Semana/Mês; status Agendado→Confirmado→A caminho→Em execução→Concluído/Cancelado; WhatsApp de confirmação.
- **Orçamentos (Etapa 7)**: API `/quotes` (CRUD + status + PDF); itens com catálogo/descrição/tipo/qtde/valor; subtotal/desconto/total no servidor; PDF profissional (pdfkit) com logo; WhatsApp com resumo.
- **Ordens de Serviço (Etapa 8)**: API `/work-orders` (CRUD + status + PDF); criação por orçamento aprovado ou agendamento (vínculo único, 409 em duplicidade); itens/detalhes técnicos; status com transições validadas; recebível automático (PENDING) sem duplicidade; PDF/comprovante; exclusão protegida.
- **Serviços (catálogo)**: `/servicos` com CRUD, ativar/desativar, busca e preço base.
- **Financeiro (Etapa 9)**: `/finance` resumo/recebíveis/fluxo de caixa; baixa parcial/total com recálculo de saldo/status; bloqueios (valor acima do saldo, quitado, cancelado); exclusão de recebimento recalcula; tela com indicadores, gráfico, filtros e WhatsApp de cobrança.
- **Despesas (Etapa 9)**: `/expenses` CRUD com busca/filtro/período/total/resumo por categoria; tela com indicadores e formulário; alimenta fluxo de caixa/dashboard.
- **Produtos e Estoque (Etapa 10)**: `/products` CRUD + movimentações (entrada/saída/ajuste) com saldo automático, bloqueios e custo; consumo vinculado a OS; tela com abas Produtos/Movimentações, alertas de reposição e histórico.
- **Fotos e WhatsApp (Etapa 11)**:
  - Upload de fotos por OS (antes/depois) com compressão no cliente (`apps/web/src/lib/images.ts`, canvas JPEG máx. 1920px).
  - Armazenamento por driver: `local` (disco `apps/api/uploads`, servido em `/uploads`) ou `db` (bytes na tabela `StoredFile`, servido por middleware em `/uploads` e `/api/v1/uploads`).
  - Galeria por OS no detalhe da OS, com visualização e remoção.
  - WhatsApp: links/mensagens para orçamento, OS, agendamento, cobrança e fotos; templates editáveis em Configurações; links de fotos usam `API_PUBLIC_URL` (ou origem da requisição).
- **Relatórios (Etapa 12)**:
  - API `/reports/overview` + `/reports/export` (PDF) com período (`from/to`) e agregações.
  - Tela `/relatorios` com presets (este mês, mês passado, 30/90 dias, ano), indicadores, gráficos (recebimentos x despesas, formas de pagamento), rankings (serviços/clientes), status de orçamentos/OS e exportação PDF.
- **Configurações (Etapa 13)**:
  - Tela `/configuracoes`: dados da empresa, endereço, financeiro/documentos, logo (upload/remover), modelos de WhatsApp.
  - Logo usada no app e nos PDFs (resolvida por `FilesService.resolveImageSource`, com fallback para `apps/api/assets/logo.png`).
- **Correções desta rodada**:
  - Storage DB validado (upload + serving 200 em `/uploads/*` e `/api/v1/uploads/*`).
  - Templates de WhatsApp corrigidos (encoding/acentuação) e persistidos.
  - `render.yaml` preparado para produção free com `STORAGE_DRIVER=db`, `API_PUBLIC_URL`, `JWT_REFRESH_SECRET`.

## Smoke tests (2026-12-15)
- API: build OK; health OK; login OK; templates WhatsApp OK (acentuação correta).
- Relatórios: overview e export PDF OK (PDF gerado).
- Upload DB-driver (servidor teste `STORAGE_DRIVER=db`): upload de foto OK; download por `/uploads/*` = 200; download por `/api/v1/uploads/*` = 200; link WhatsApp de fotos OK; dados de teste removidos.
- Web: build OK (PWA gerado). Navegação browser validada em `/relatorios` e `/configuracoes` (sem erros de console relevantes além de 401 inicial esperado antes da sessão hidratar em alguns contextos).

## Pendências / próximos ajustes
- Confirmar dados reais da empresa (cidade/UF, e-mail, CNPJ/CPF, chave Pix, logo final) em Configurações — impacta PDFs e mensagens.
- Otimizar a imagem `apps/web/src/assets/brand/logo-app.png` (~1,16 MB) para reduzir o bundle PWA (o PDF já usa `apps/api/assets/logo.png` otimizada).
- Teste manual em celular real (instalação PWA Android/iPhone, câmera/galeria, compartilhamento WhatsApp).
- Definir `CORS_ORIGIN` e `API_PUBLIC_URL` reais no deploy (Render/Cloudflare Pages/Neon) e validar fluxo ponta a ponta em produção.
- Revisar textos com acentuação herdada em registros antigos do banco (o app passa a salvar corretamente; dados antigos podem ser editados manualmente).

## Próximas tarefas (pós-módulos)
1. Deploy de produção (Neon + Render + Cloudflare Pages) com variáveis reais.
2. Teste E2E em dispositivo móvel (PWA + fotos + WhatsApp + PDF).
3. Ajustes finais de UX/conteúdo (dados da empresa e logo otimizada).

## Credenciais iniciais (seed)
- E-mail: `admin@bragancahigieclean.com.br`
- Senha: `admin123` (alterar após primeiro acesso)
