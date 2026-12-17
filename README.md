# Estofaflow / Bragança Higi&Clean

Sistema de gestão para limpeza e higienização de estofados.

## Estrutura
- pps/web - Frontend React + Vite + Tailwind (PWA, instalável Android/iPhone)
- pps/api - Backend NestJS + Prisma + PostgreSQL
- pps/web/src/assets/brand - logomarca original (não alterar)

## Requisitos
- Node.js 20+
- PostgreSQL 15+ (ou Docker)

## Desenvolvimento
1. Copie .env.example para .env e ajuste.
2. Instale dependências: 
pm install
3. Suba o banco (opção Docker): docker compose up -d
4. Gere o cliente Prisma e rode migrations: 
pm run prisma:migrate -w apps/api
5. Rode seed: 
pm run prisma:seed -w apps/api
6. API: 
pm run dev:api
7. Web: 
pm run dev

## Deploy gratuito (sugestão)
- **Banco:** Neon (Postgres gratuito) ou Supabase Postgres
- **API:** Render (Web Service free) ou Railway (trial) apontando para pps/api
- **Web (PWA):** Cloudflare Pages ou Vercel apontando para pps/web
- Configure VITE_API_URL no front e DATABASE_URL/JWT_SECRET/CORS_ORIGIN na API.
- PWA exige HTTPS (os provedores acima já fornecem).

## Instalação no celular
- **Android (Chrome):** abrir o link -> menu -> "Instalar app" / "Adicionar à tela inicial".
- **iPhone (Safari):** abrir o link -> Compartilhar -> "Adicionar à Tela de Início".
