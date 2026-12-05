# TASK-001: Configurar Fundação, Core, Persistência, Frontend Base e Docker

- **ID:** TASK-001
- **Title:** Configurar Fundação, Core, Persistência, Frontend Base e Docker
- **Type:** Infrastructure / Feature
- **Priority:** Critical
- **Estimated Complexity:** XL

---

### Description
Estabelecer toda a fundação técnica do monorepo **AUREON** utilizando npm Workspaces com TypeScript Strict Mode, padrões de linting e formatação (ESLint + Prettier), backend Express com Pino, Helmet e tratamento global de erros, conexão SQLite com driver nativo `node:sqlite` e PRAGMAs de integridade, mecanismo de migrations SQL versionadas, aplicação web base em React + Vite + Styled Components + TanStack Query e containerização multi-stage com Docker e Docker Compose.

---

### Technical Context
- **Módulo:** Foundation / Core
- **Camada:** Infrastructure / Persistence / Backend / Frontend / DevOps
- **Entidade/Tabela:** `_migrations`
- **Endpoint/Serviço:** `/health`, `/api/v1`, Database Connection Manager, Migration Runner
- **Arquivos Envolvidos:**
  - `package.json`, `tsconfig.base.json`, `tsconfig.json`, `.gitignore`, `.editorconfig`
  - `.eslintrc.cjs` / `eslint.config.js`, `.prettierrc`, `.prettierignore`
  - `packages/shared/package.json`, `packages/shared/tsconfig.json`, `packages/shared/src/index.ts`
  - `apps/api/package.json`, `apps/api/tsconfig.json`, `apps/api/src/server.ts`, `apps/api/src/app.ts`
  - `apps/api/src/config/env.ts`, `apps/api/src/config/database.ts`
  - `apps/api/src/core/errors/app-error.ts`, `apps/api/src/utils/response.ts`
  - `apps/api/src/middlewares/error-handler.ts`, `apps/api/src/middlewares/request-logger.ts`
  - `apps/api/src/database/connection.ts`, `apps/api/src/database/types.ts`, `apps/api/src/database/migrator.ts`, `apps/api/src/database/migrations/`
  - `apps/web/package.json`, `apps/web/vite.config.ts`, `apps/web/src/main.tsx`, `apps/web/src/App.tsx`
  - `apps/web/src/styles/theme.ts`, `apps/web/src/styles/global.ts`, `apps/web/src/services/api-client.ts`
  - `apps/web/src/routes/index.tsx`, `apps/web/src/layouts/AppLayout.tsx`
  - `apps/web/src/components/common/{Button,Card,LoadingState,EmptyState}/index.tsx`
  - `Dockerfile`, `docker-compose.yml`, `.dockerignore`, `.env.example`

---

### Implementation Details
1. **Monorepo & Tooling:**
   - Configurar `package.json` raiz com `"workspaces": ["apps/*", "packages/*"]`, `"private": true` e scripts globais (`build`, `lint`, `format:check`, `dev`).
   - Criar `tsconfig.base.json` com `"strict": true`, `"noImplicitAny": true`, `"strictNullChecks": true`, `"target": "ES2022"`, `"moduleResolution": "NodeNext"` ou `"Bundler"`.
   - Configurar `packages/shared` para schemas, tipos e utilitários compartilhados.
   - Configurar `.gitignore` cobrindo `node_modules/`, `dist/`, `.turbo/`, `data/`, `backups/`, `logs/`, `*.db`, `*.db-wal`, `*.db-shm`, `.env`.
   - Configurar ESLint (proibindo `any` não justificado, regras de React Hooks e promises) e Prettier (ponto e vírgula, aspas simples, 2 espaços, largura 100, LF).
2. **Backend Express:**
   - Configurar `apps/api` com `express`, `helmet`, `pino`, `pino-http`, `zod`, `dotenv`.
   - Validar variáveis de ambiente (`PORT`, `NODE_ENV`, `DATA_DIR`, `LOG_LEVEL`) em `src/config/env.ts`.
   - Implementar `AppError`, middleware global `errorHandler` (`{ "success": false, "error": { "code", "message" } }`), helper de resposta (`{ "success": true, "data": {} }`) e endpoint `GET /health`.
3. **SQLite & Migrations:**
   - Implementar `connection.ts` com `DatabaseSync` de `node:sqlite`, criando diretório de dados se necessário (`/app/data/aureon.db` ou `DATA_DIR`).
   - Executar PRAGMAs obrigatórios na abertura: `foreign_keys = ON`, `journal_mode = WAL`, `busy_timeout = 5000`, `synchronous = NORMAL`.
   - Implementar `checkDatabaseIntegrity()` (`PRAGMA integrity_check;`), `runTransaction<T>(fn)` (`BEGIN IMMEDIATE` / `COMMIT` / `ROLLBACK`) e fechamento gracioso (`SIGINT`, `SIGTERM`).
   - Implementar `migrator.ts` com tabela `_migrations`, leitura alfanumérica de `.sql` em `database/migrations/`, execução transacional idempotente no boot de `server.ts` com rollback e abort em caso de erro.
4. **Frontend Base (`apps/web`):**
   - Configurar React + TypeScript + Vite (`vite.config.ts` com proxy `/api -> http://localhost:3000`), `styled-components`, `react-router-dom`, `@tanstack/react-query`, `lucide-react`, `date-fns`, `decimal.js`.
   - Criar `theme.ts` (cores semânticas financeiras e breakpoints mobile `< 768px`, tablet `768px - 1024px`, desktop `> 1024px`), `ThemeProvider`, `global.ts`, `QueryClientProvider` e `api-client.ts`.
   - Implementar `AppLayout` responsivo com navegação (Dashboard, Finanças, Investimentos, Dividendos, Backup/Configurações) e componentes `Button`, `Card`, `LoadingState`, `EmptyState`.
5. **Docker & Compose:**
   - Criar `.dockerignore`, `.env.example` (`PORT=3000`, `NODE_ENV=production`, `DATA_DIR=/app/data`).
   - Criar `Dockerfile` multi-stage (`dependencies`, `builder`, `production` com Node.js compatível com `node:sqlite`).
   - Criar `docker-compose.yml` para o serviço `aureon` (`3000:3000`), volumes `./data:/app/data`, `./backups:/app/backups`, `./logs:/app/logs`, `restart: unless-stopped` e healthcheck em `/health`.

---

### Acceptance Criteria
- [ ] `npm install`, `npm run lint`, `npm run format:check` e build TypeScript strict executam sem erros em todos os workspaces, com `packages/shared` importável localmente.
- [ ] Servidor Express inicia, responde `GET /health` com status 200, aplica headers do Helmet, gera logs via Pino e formata erros/sucessos no contrato padrão sem expor stack traces em produção.
- [ ] Conexão SQLite ativa `foreign_keys = ON` e `journal_mode = WAL`, executa transações atômicas com rollback em falhas e valida integridade via `checkDatabaseIntegrity()`.
- [ ] Migration runner cria `_migrations`, aplica arquivos `.sql` pendentes em ordem de forma idempotente e aborta o boot em caso de falha.
- [ ] Aplicação web roda e compila via Vite, navega entre as seções principais com layout responsivo e renderiza os componentes base com o tema.
- [ ] `docker compose build` e `docker compose up -d` sobem o container saudável persistindo `./data/aureon.db`, backups e logs entre reinicializações.

---

### Dependencies
- **None**

---

### Traceability
- **PRD:** RF-001 a RF-006, RF-076, RF-077, RF-079, RN-002, RN-018, RNF-001, RNF-006, RNF-007, Seções 1.3, 5.4, 7.5, 8.1.
- **TechSpec:** Seções 2.1, 2.2, 2.3, 4, 5.1–5.5, 6.1, 6.3, 6.4, 8.4, 11, 13.1, 14, 17.
