# Plano de Implementação — Suporte a Múltiplas Contas de Usuário no Aureon

## Descrição do Objetivo

Evoluir o **Aureon** da arquitetura atual *single-user* (com apenas um PIN local global e dados sem proprietário) para uma plataforma **multi-usuário (multi-tenant lógico)** no mesmo banco SQLite local (`aureon.db`), garantindo:

- **Autenticação real por usuário/e-mail e senha**, com sessão baseada em **JWT assinado em Cookie `HttpOnly`** (e suporte opcional a `Bearer` token).
- **Migração estrutural separada de dados sensíveis**: a migration pública versionada (`016_multi_user_accounts.sql`) cria **apenas o schema** multi-usuário (sem senhas, hashes ou chaves no Git). A migration privada com as credenciais iniciais (`<admin-user>` / `<senha-inicial>`) e atribuição dos registros existentes ficará isolada em uma **pasta ignorada pelo `.gitignore`** (`apps/api/src/database/local-migrations/`, com suporte configurável via `LOCAL_MIGRATIONS_DIR`), executada automaticamente pelo `migrator.ts`.
- **Auto-cadastro aberto desde o início (`/register`)**: novos usuários podem se cadastrar livremente como `member` (ou serem criados pelo administrador em `/settings/users`), podendo o administrador restringir o auto-cadastro posteriormente nas configurações do sistema (`registration_mode`: `'open'` | `'admin_only'`).
- **Isolamento estrito de dados por usuário (`user_id`)** em todos os domínios: Finanças (categorias, receitas, despesas, regras de recorrência, caixa), Cartões de Crédito/VR e faturas, Investimentos (ativos, cotações, operações, posições, renda fixa), Dividendos, Snapshots Patrimoniais e Preferências do Usuário.
- **Portabilidade JSON por conta** (cada usuário exporta e importa apenas os seus próprios dados, sem colisões de IDs) e **Backup físico SQLite restrito a administradores**.
- **Interface React completa** para Login, Cadastro (`/register`), Minha Conta & Segurança, Painel de Usuários (Admin) e isolamento do cache no navegador.

---

## Revisão Necessária do Usuário

> [!IMPORTANT]
> **1. Credenciais/Chaves Fora do Git e Substituição do PIN Local Global**
> - **Nenhuma senha, hash de senha ou chave secreta será commitada no repositório.** A migration `016_multi_user_accounts.sql` conterá exclusivamente definições de tabelas, colunas e índices.
> - A migration privada que cria a conta administradora inicial **`<admin-user>`** (e-mail inicial `<admin-email>`, senha **`<senha-inicial>`** com hash `scrypt`) e transfere os dados legados existentes para ela será colocada em `apps/api/src/database/local-migrations/` (ou no diretório definido por `LOCAL_MIGRATIONS_DIR`, como `./data/local-migrations`), ambos **ignorados pelo `.gitignore`** (e fora da imagem Docker quando usado via volume `./data`).
> - O antigo modelo de PIN local global ([`local-auth.ts`](../apps/api/src/middlewares/local-auth.ts) / `X-Local-Pin`) será substituído por autenticação com sessão (`requireAuth`) e **confirmação da senha da conta logada** em ações destrutivas (importação JSON, restauração física de backup, alteração de senha e exclusão de conta).
> - Como a senha inicial tem 7 caracteres, o schema de validação de senha adotará mínimo de **6 caracteres** no cadastro/alteração e validação livre na tela de login.
> - Os documentos [`prd.md`](prd.md) e [`techspec.md`](techspec.md) serão atualizados para refletir o modelo multi-usuário.

> [!WARNING]
> **2. Recriação de Tabelas na Migration `016_multi_user_accounts.sql`**
> Para suportar múltiplos usuários no SQLite sem conflitos e com total compatibilidade em ambientes com ou sem a pasta ignorada (`local-migrations/`):
> - `016_multi_user_accounts.sql` recriará tabelas com restrições `UNIQUE` hoje incompatíveis com múltiplos usuários, preservando todos os índices existentes (como `idx_income_recurrence_month` e `idx_expenses_recurrence_month`):
>   - `assets`: `ticker UNIQUE` → `UNIQUE(user_id, ticker)` (catálogo totalmente isolado por usuário)
>   - `investment_positions`: `asset_id UNIQUE` → `UNIQUE(user_id, asset_id)`
>   - `patrimonial_snapshots`: `reference_date UNIQUE` → `UNIQUE(user_id, reference_date)`
>   - `settings`: separada em `system_settings` (global) e `user_settings(user_id, key)` (por usuário)
>   - `financial_categories`: recebe `user_id`, `is_default` e `fallback_key` (`'income_other' | 'expense_other'`) para não depender de IDs globais fixos como `'cat_exp_other'` ao criar novas contas.
> - Na migration pública `016`, `user_id` é adicionado como `TEXT REFERENCES users(id) ON DELETE CASCADE` permitindo vínculo posterior pela migration local privada (`UPDATE ... SET user_id = 'usr_admin' WHERE user_id IS NULL`), e **todas as queries dos repositories filtram estritamente `WHERE user_id = ?`** (jamais retornando registros órfãos). Em bancos novos sem migration local (ex.: testes ou clone limpo), qualquer criação via API/helper já grava `user_id` obrigatório e o 1º usuário cadastrado pode receber `role = 'admin'`.

> [!CAUTION]
> **3. Separação entre Backup Físico (`.db`) e Exportação JSON**
> - O arquivo físico `aureon.db` contém os dados de **todos os usuários** e hashes de senha. Portanto, criar, listar, baixar e restaurar backups físicos `.db` será restrito a usuários com papel **`admin`**.
> - Usuários comuns (`member`) terão acesso à **Exportação/Importação JSON da própria conta** em [`BackupSettingsPage.tsx`](../apps/web/src/features/backup/pages/BackupSettingsPage.tsx), operando estritamente sobre `WHERE user_id = ?` e com remapeamento de UUIDs na importação para evitar colisões com registros de outras contas no mesmo banco.

> [!NOTE]
> **4. Cookie `HttpOnly` em Rede Local (HTTP) vs HTTPS**
> Conforme [`docker-compose.yml`](../docker-compose.yml) e [`origin-validator.ts`](../apps/api/src/middlewares/origin-validator.ts), o Aureon é acessado também pela rede local via HTTP (`http://192.168.x.x:3002`). Usar `Secure: true` fixo impediria o envio do cookie de sessão em HTTP na LAN. O plano usa `COOKIE_SECURE=auto` (marca `Secure` apenas quando `req.secure` / `X-Forwarded-Proto: https` ou quando `COOKIE_SECURE=true`), mantendo `HttpOnly: true` e `SameSite: 'lax'`.

---

## Arquitetura Alvo

### Fluxo de Autenticação e Isolamento

```mermaid
flowchart TD
    A["Cliente acessa App / API"] --> B{"GET /api/v1/auth/status"}
    B -->|"Sem cookie válido"| C["Frontend redireciona para /login (ou /register)"]
    C --> D["POST /api/v1/auth/login (ou /register)"]
    D --> E["Valida scrypt + is_active -> gera JWT (uid, tv, role) em Cookie HttpOnly"]
    B -->|"Cookie válido"| F["App autenticado"]
    E --> F
    F --> G["Requisições API -> requireAuth verifica JWT + token_version no SQLite -> popula req.user"]
    G --> H["Controllers passam req.user.id aos Services -> Repositories filtram WHERE user_id = ?"]
```

### Escopo de Dados por Entidade

```mermaid
erDiagram
    users ||--o{ user_settings : "possui"
    users ||--o{ financial_categories : "possui"
    users ||--o{ credit_cards : "possui"
    users ||--o{ recurring_rules : "possui"
    users ||--o{ income : "possui"
    users ||--o{ expenses : "possui"
    users ||--o{ cash_transactions : "possui"
    users ||--o{ assets : "possui"
    users ||--o{ investment_transactions : "possui"
    users ||--o{ investment_positions : "possui"
    users ||--o{ dividends : "possui"
    users ||--o{ fixed_income_investments : "possui"
    users ||--o{ patrimonial_snapshots : "possui"
    credit_cards ||--o{ credit_card_invoices : "gera"
    assets ||--o{ asset_prices : "registra"
    recurring_rules ||--o{ recurring_exclusions : "exclui_mes"
```

---

## Mudanças Propostas

### 1. Banco de Dados, Configuração e Migrations (`apps/api/src/database` & `config`)

#### [MODIFY] [.gitignore](../.gitignore), [.dockerignore](../.dockerignore), [env.ts](../apps/api/src/config/env.ts), [.env.example](../.env.example) & [docker-compose.yml](../docker-compose.yml)
- Atualizar `.gitignore` (e `.dockerignore`) para ignorar `apps/api/src/database/local-migrations/` (lembrando que `data/` e `.env` já estão no `.gitignore` e `.dockerignore`), impedindo qualquer commit acidental de migrations com credenciais, hashes ou chaves locais.
- Adicionar variáveis opcionais ao schema Zod em `env.ts`:
  - `AUTH_JWT_SECRET`: string opcional (`min(32)` quando fornecida). Se omitida no `.env`, um segredo CSPRNG de 64 bytes hex será gerado em runtime e persistido em `system_settings` (`auth_jwt_secret`, fora do Git), garantindo sessões persistentes entre reinícios sem expor segredos no repositório.
  - `AUTH_SESSION_TTL_HOURS`: inteiro positivo com default `168` (7 dias).
  - `COOKIE_SECURE`: `'auto' | 'true' | 'false'` com default `'auto'`.
  - `LOCAL_MIGRATIONS_DIR`: caminho opcional para pasta privada de migrations locais (ex.: `/app/data/local-migrations` em Docker via volume `./data:/app/data`, ou fallback automático para `apps/api/src/database/local-migrations`).
- Atualizar `.env.example` e `docker-compose.yml` documentando essas variáveis opcionais.

#### [MODIFY] [migrator.ts](../apps/api/src/database/migrator.ts) & [apps/api/package.json](../apps/api/package.json)
- Estender `runMigrations(db, migrationsDir, localMigrationsDir?)` para executar:
  1. Primeiro, as migrations públicas versionadas em `DEFAULT_MIGRATIONS_DIR` (`apps/api/src/database/migrations/`).
  2. Em seguida, se o diretório privado existir (`LOCAL_MIGRATIONS_DIR` ou `DEFAULT_LOCAL_MIGRATIONS_DIR`), executar os arquivos `.sql` dessa pasta ignorada pelo Git, registrando-os em `_migrations` com prefixo `local:` (ex.: `local:001_seed_admin.sql`). Se a pasta não existir (ex.: CI ou clone limpo), ignora silenciosamente sem erro.
- Atualizar o script `build` em `apps/api/package.json` para copiar também `src/database/local-migrations/*.sql` apenas se a pasta existir localmente (sem falhar no CI/Docker quando omitida).

#### [NEW] [016_multi_user_accounts.sql](../apps/api/src/database/migrations/016_multi_user_accounts.sql) *(Commitada — apenas DDL, sem senhas/chaves)*
Migration estrutural pública compatível com [`migrator.ts`](../apps/api/src/database/migrator.ts):

1. **Criar tabela `users`** (sem inserir nenhum usuário hardcoded no Git):
   ```sql
   PRAGMA foreign_keys = OFF;

   CREATE TABLE IF NOT EXISTS users (
     id TEXT PRIMARY KEY,
     name TEXT NOT NULL,
     username TEXT NOT NULL COLLATE NOCASE UNIQUE,
     email TEXT COLLATE NOCASE UNIQUE,
     password_hash TEXT NOT NULL,
     role TEXT NOT NULL CHECK(role IN ('admin', 'member')) DEFAULT 'member',
     is_active INTEGER NOT NULL DEFAULT 1,
     token_version INTEGER NOT NULL DEFAULT 1,
     last_login_at TEXT,
     created_at TEXT NOT NULL DEFAULT (datetime('now')),
     updated_at TEXT NOT NULL DEFAULT (datetime('now'))
   );
   ```

2. **Separar `settings` em `system_settings` e `user_settings`**:
   - Criar `system_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT (datetime('now')))`.
   - Criar `user_settings (user_id TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (user_id, key), FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE)`.
   - Copiar `allowed_origins` de `settings` para `system_settings` e inserir `registration_mode = 'open'`.
   - Preservar temporariamente `app_currency` e `cdi_annual_rate` existentes em `system_settings` com prefixo `_legacy_` (`_legacy_app_currency`, `_legacy_cdi_annual_rate`) para que a migration privada local transfira para `user_settings` do admin inicial; descartar `local_pin_hash` e `require_pin_on_startup`.
   - Remover a antiga tabela `settings` (`DROP TABLE settings;`).

3. **Adicionar coluna `user_id TEXT REFERENCES users(id) ON DELETE CASCADE` e recriar `UNIQUE` constraints e índices**:
   - `financial_categories`: adicionar `user_id`, `is_default INTEGER NOT NULL DEFAULT 0`, `fallback_key TEXT CHECK(fallback_key IN ('income_other', 'expense_other'))`; marcar os seeds iniciais (`cat_inc_salary`, ..., `cat_exp_other`) com `is_default = 1`, `cat_inc_other` com `fallback_key = 'income_other'` e `cat_exp_other` com `fallback_key = 'expense_other'`; criar `idx_financial_categories_user_type(user_id, category_type)`.
   - `credit_cards`, `credit_card_invoices`, `recurring_rules`, `income`, `expenses`, `cash_transactions`, `investment_transactions`, `dividends`, `fixed_income_investments`: adicionar `user_id` + índices compostos por `(user_id, ...)`.
   - `assets`: recriar trocando `ticker UNIQUE` por `UNIQUE(user_id, ticker)` + `idx_assets_user_type(user_id, asset_type)`.
   - `investment_positions`: recriar trocando `asset_id UNIQUE` por `UNIQUE(user_id, asset_id)` + `idx_inv_positions_user_asset(user_id, asset_id)`.
   - `patrimonial_snapshots`: recriar trocando `reference_date UNIQUE` por `UNIQUE(user_id, reference_date)` + `idx_snapshots_user_date(user_id, reference_date)`.
   - Preservar integralmente todos os índices parciais/únicos existentes (como `idx_income_recurrence_month` e `idx_expenses_recurrence_month`).

#### [NEW - LOCAL ONLY / .gitignore] `001_seed_admin.sql` *(Em pasta ignorada pelo Git: `apps/api/src/database/local-migrations/` ou `data/local-migrations/`)*
Arquivo **NÃO versionado no Git** contendo exclusivamente a inicialização local com credenciais privadas:
1. Insere a conta administradora inicial (`'usr_admin'`, `role = 'admin'`, `password_hash` `scrypt` da senha inicial configurada localmente).
2. Transfere todos os registros legados (`WHERE user_id IS NULL`) em `financial_categories`, `credit_cards`, `credit_card_invoices`, `recurring_rules`, `income`, `expenses`, `cash_transactions`, `assets`, `investment_transactions`, `investment_positions`, `dividends`, `fixed_income_investments` e `patrimonial_snapshots` para o `user_id` do admin inicial.
3. Transfere `_legacy_app_currency` e `_legacy_cdi_annual_rate` de `system_settings` para `user_settings` do admin inicial (com defaults `'BRL'` e `'14.15'`) e remove as chaves `_legacy_*`.
4. *(Opcional)* Se desejar pré-configurar `auth_jwt_secret` ou `allowed_origins` específicos no ambiente local, eles também residem aqui ou no `.env` (ambos fora do Git).

---

### 2. Módulo de Autenticação, Sessão, Segurança e Usuários (`apps/api/src/modules/auth` & `middlewares`)

#### [NEW] [express.d.ts](../apps/api/src/types/express.d.ts)
Estender `Express.Request` com `user?: AuthenticatedUser`:
```ts
export interface AuthenticatedUser {
  id: string;
  name: string;
  username: string;
  email: string | null;
  role: 'admin' | 'member';
}
```

#### [NEW] Módulo `apps/api/src/modules/auth/`
Implementação pura em Node.js 24 (`node:crypto`), sem dependências nativas externas (mantendo build rápido em `node:24-alpine` no [`Dockerfile`](../Dockerfile)):
- **`crypto.utils.ts`**:
  - `hashPassword(password)` e `verifyPassword(password, storedHash)` usando `crypto.scryptSync(password, salt, 64)` (`N=16384, r=8, p=1`) + `crypto.timingSafeEqual`.
  - Assinatura e verificação de **JWT HS256** utilizando `node:crypto` (`createHmac('sha256', secret)` + validação de `exp`, `iat`, `sub`, `tv` [token_version] e `role`).
  - Parser e builder de cookie (`aureon_session`) para `HttpOnly`, `SameSite=Lax`, `Path=/`, `MaxAge`, `Secure` conforme `COOKIE_SECURE`.
- **`user-seed.service.ts`**:
  - `seedDefaultsForNewUser(db, userId)`: executado em transação ao criar qualquer novo usuário (seja via `/register` ou via Admin `POST /users`):
    - Cria as 11 categorias padrão (Salário, Freelance, Rendimentos, Outras Receitas [`fallback_key = 'income_other'`], Moradia, Alimentação, Transporte, Saúde, Lazer, Educação, Outras Despesas [`fallback_key = 'expense_other'`]) com `randomUUID()`.
    - Grava `app_currency = 'BRL'` e `cdi_annual_rate = '14.15'` em `user_settings`.
- **`auth.repository.ts`**, **`auth.service.ts`**, **`auth.schema.ts`**, **`auth.controller.ts`**, **`auth.routes.ts`**, **`users.routes.ts`**:
  - **Rotas de autenticação (`/api/v1/auth`)**:
    - `GET /status`: público; retorna `{ authenticated, user, registrationMode }`.
    - `POST /login`: público (com `authRateLimiter`); aceita `{ identifier, password }` (busca por `username` ou `email` case-insensitive), verifica `is_active === 1`, valida senha via `scrypt`, atualiza `last_login_at` e seta cookie `aureon_session` (retornando `{ user }` sem `password_hash`).
    - `POST /register`: público (com `authRateLimiter`); habilitado quando `system_settings.registration_mode === 'open'` (default inicial). Caso o banco ainda não possua nenhum usuário (ex.: ambiente limpo sem `local-migrations`), o primeiro usuário cadastrado assume `role: 'admin'`; nos demais casos assume `role: 'member'`. Executa `seedDefaultsForNewUser` e autentica imediatamente via cookie `HttpOnly`. Retorna `403 REGISTRATION_DISABLED` se o admin alterar `registration_mode` para `'admin_only'`.
    - `POST /logout`: limpa o cookie `aureon_session`.
    - `GET /me` *(requer `requireAuth`)*: retorna o usuário autenticado.
    - `PATCH /me` *(requer `requireAuth`)*: atualiza `name` e `email` (validando unicidade de `email`).
    - `POST /change-password` *(requer `requireAuth`)*: valida `currentPassword`, atualiza `password_hash`, **incrementa `token_version`** (invalidando sessões antigas em outros navegadores/dispositivos) e reemite novo cookie para a sessão atual.
  - **Rotas administrativas de contas (`/api/v1/users`)** *(requer `requireAuth` + `requireAdmin`)*:
    - `GET /`: lista todas as contas (`id`, `name`, `username`, `email`, `role`, `is_active`, `last_login_at`, `created_at`).
    - `POST /`: cria novo usuário (`name`, `username`, `email`, `password`, `role`) + `seedDefaultsForNewUser`.
    - `PATCH /:id`: edita nome, e-mail, papel (`role`), status (`is_active`) ou redefine senha (`newPassword`). Proteções: impede o admin de desativar a própria conta ou rebaixar/desativar o último admin ativo; incrementa `token_version` ao desativar, alterar papel ou redefinir senha.
    - `DELETE /:id`: exige `{ currentPassword }` do admin e exclui a conta em transação única (`ON DELETE CASCADE` remove todos os dados vinculados; bloqueia auto-exclusão e exclusão do último admin).

#### [NEW] [auth.middleware.ts](../apps/api/src/middlewares/auth.middleware.ts)
- `resolveAuthenticatedUser(req)`: extrai JWT do cookie `aureon_session` ou header `Authorization: Bearer <token>`, valida assinatura HMAC e expiração, consulta `users` no banco verificando `is_active === 1` e `user.token_version === payload.tv`.
- `requireAuth`: se inválido/ausente, encaminha `AppError.unauthorized(..., 'AUTH_REQUIRED' | 'INVALID_SESSION')`; caso contrário popula `req.user`.
- `requireAdmin`: verifica `req.user?.role === 'admin'`; caso contrário lança `AppError.forbidden('Acesso restrito a administradores.', 'ADMIN_REQUIRED')`.

#### [MODIFY] Middlewares existentes & App wiring
- [`origin-validator.ts`](../apps/api/src/middlewares/origin-validator.ts):
  - Consultar `system_settings` (`allowed_origins`) em vez da antiga tabela `settings`.
  - Quando `Origin` for permitido, adicionar `Access-Control-Allow-Credentials: true` e incluir `Authorization` em `Access-Control-Allow-Headers`.
- [`rate-limiter.ts`](../apps/api/src/middlewares/rate-limiter.ts):
  - Adicionar `authRateLimiter` (ex.: máx. 10 tentativas por minuto por chave `${ip}:${identifier}` em `/login` e `/register`).
- [`request-logger.ts`](../apps/api/src/middlewares/request-logger.ts):
  - Manter redação de `req.headers.authorization`, `req.headers.cookie` e campos sensíveis nos logs.
- [`local-auth.ts`](../apps/api/src/middlewares/local-auth.ts):
  - Substituir/deprecar `requireLocalPin` por `requirePasswordConfirmation` (valida `currentPassword` da conta autenticada em ações destrutivas como restore/import/exclusão de conta).
- [`app.ts`](../apps/api/src/app.ts):
  - Montar `/api/v1/auth` e `/api/v1/users`.
  - Aplicar `requireAuth` nas rotas protegidas: `/settings`, `/finance`, `/credit-cards`, `/investments`, `/dividends`, `/dashboard`, `/backup`, `/users`.
  - Manter `/health` e `GET /api/v1` públicos.

---

### 3. Configurações do Sistema e do Usuário (`apps/api/src/modules/settings`)

#### [MODIFY] [settings.repository.ts](../apps/api/src/modules/settings/repositories/settings.repository.ts), [settings.service.ts](../apps/api/src/modules/settings/services/settings.service.ts), [settings.controller.ts](../apps/api/src/modules/settings/controllers/settings.controller.ts), [settings.routes.ts](../apps/api/src/modules/settings/routes/settings.routes.ts)
- `SettingsRepository`:
  - Métodos globais em `system_settings`: `getSystem(key)`, `setSystem(key, value)`, `getAllSystem()`.
  - Métodos por usuário em `user_settings`: `getUser(userId, key)`, `setUser(userId, key, value)`, `getAllUser(userId)`.
- `SettingsService`:
  - `getUserSettings(userId)`: retorna `{ appCurrency, cdiAnnualRate }`.
  - `updateUserSettings(userId, input)`: atualiza preferências do próprio usuário.
  - `getSystemSettings()` & `updateSystemSettings(input)`: lê/atualiza `allowedOrigins` e `registrationMode` (`'open' | 'admin_only'`, default `'open'`) — acessível via `GET /api/v1/settings/system` e `PUT /api/v1/settings/system` apenas com `requireAdmin`.
- Remover rotas legadas de PIN (`POST /settings/pin`, `DELETE /settings/pin`, `POST /auth/verify-pin`).

---

### 4. Isolamento Multi-Tenant nos Módulos de Negócio (`apps/api/src/modules/*`)

Em **todos** os módulos abaixo, cada método de Controller extrai `const userId = req.user!.id;` e repassa para o Service, que por sua vez repassa para todos os Repositories e SQLs internos. **Nenhuma busca por `:id` pode ocorrer sem filtro `AND user_id = ?`** (retornando `404` caso o recurso pertença a outro usuário, evitando ataques IDOR).

#### A. Módulo Finance (`apps/api/src/modules/finance`)
- **Repositories a modificar**:
  - [`category.repository.ts`](../apps/api/src/modules/finance/repositories/category.repository.ts): adicionar `userId` em `findAll`, `findByType`, `findById`, `create`, `update`, `delete`; adicionar `findFallbackByType(userId, type)` buscando `WHERE user_id = ? AND fallback_key = ?` (`'income_other' | 'expense_other'`). Retornar `is_protected` (`Boolean(fallback_key)`).
  - [`income.repository.ts`](../apps/api/src/modules/finance/repositories/income.repository.ts): filtrar `user_id = ?` em `findAll`, `findById`, `findByPeriod`, `sumByPeriod`, `findExistingRuleIdsForMonth`, `findByMonthWithRule`, `findDueWithoutCash` (atenção ao `LEFT JOIN cash_transactions`), `findByRuleId`, `deleteByRuleId`, `update`, `delete`, e preencher `user_id` em `create`.
  - [`expense.repository.ts`](../apps/api/src/modules/finance/repositories/expense.repository.ts): mesmo escopo estrito por `user_id` em todos os métodos.
  - [`cash-transaction.repository.ts`](../apps/api/src/modules/finance/repositories/cash-transaction.repository.ts): filtrar `user_id = ?` em `findAll`, `findById`, `findByPeriod`, `findByReference`, `delete`, `deleteByReference`, e preencher `user_id` em `create`.
  - [`recurring-rule.repository.ts`](../apps/api/src/modules/finance/repositories/recurring-rule.repository.ts): filtrar `user_id = ?` em `findById`, `findByCreditCardId`, `findActiveUpToDate`, `update`, `deleteByCreditCardId`, `deleteById`; validar ownership da regra em `addExclusion` / `findExcludedRuleIdsForMonth(userId, occurrenceMonth)` via `INNER JOIN recurring_rules`.
- **Services & Materializer**:
  - [`recurrence-materializer.ts`](../apps/api/src/modules/finance/services/recurrence-materializer.ts): `settleDueRecurrences(userId, referenceDate)`, `ensureForMonth(userId, year, month, referenceDate)`, `ensureForRange(userId, ...)`, `ensureForInvoiceMonth(userId, ...)` — propagando `userId` em todas as chamadas de repositório.
  - [`finance.service.ts`](../apps/api/src/modules/finance/services/finance.service.ts):
    - Receber `userId` em todos os métodos públicos.
    - Em `deleteCategory(userId, id, options)`: usar `categoryRepo.findFallbackByType(userId, existing.category_type)` e restringir os `UPDATE` em `expenses`, `income` e `recurring_rules` com `AND user_id = ?`.
    - Em `countCategoryUsages(userId, categoryId, categoryType)`: incluir `AND user_id = ?`.
    - Em `getExpenseAnalytics(userId, filter)`: incluir `WHERE e.user_id = ? AND ...` na query SQL direta.
    - Em `getSummary(userId, ...)`: chamar `invoiceRepo.sumAllPendingCreditCardExpenses(userId)`.
- [`finance.controller.ts`](../apps/api/src/modules/finance/controllers/finance.controller.ts): passar `req.user!.id` em todos os handlers.

#### B. Módulo Credit Cards (`apps/api/src/modules/credit-cards`)
- **Repositories**:
  - [`credit-card.repository.ts`](../apps/api/src/modules/credit-cards/repositories/credit-card.repository.ts): escopo por `userId` em `findAll`, `findById`, `create`, `update`, `delete`.
  - [`invoice.repository.ts`](../apps/api/src/modules/credit-cards/repositories/invoice.repository.ts): incluir `user_id` em `upsert` e filtrar `AND user_id = ?` em `findByCardAndMonth`, `listExpensesForInvoice`, `sumExpensesForInvoice`, `sumVrIncomesUpToDate`, `sumVrIncomesUpToMonth`, `sumVrExpensesUpToMonth`, `sumPendingByCard`, `sumAllPendingCreditCardExpenses`, `listDistinctPendingMonthsByCard`, `updateExpensesPaymentStatus`.
- **Service & Controller**:
  - [`credit-card.service.ts`](../apps/api/src/modules/credit-cards/services/credit-card.service.ts):
    - Passar `userId` para todos os métodos (`listCards`, `listAlerts`, `createCard`, `updateCard`, `deleteCard`, `getInvoiceDetails`, `payInvoice`, `reopenInvoice`, `getAnalytics`).
    - Corrigir SQLs diretos em `syncVrIncome` (buscar `income` e categoria `'income'` somente do `userId`) e `deleteCard` (`WHERE credit_card_id = ? AND user_id = ?`).
    - Em `getAnalytics`: validar posse do cartão e filtrar `WHERE e.user_id = ?`.
  - [`credit-card.controller.ts`](../apps/api/src/modules/credit-cards/controllers/credit-card.controller.ts): passar `req.user!.id`.

#### C. Módulo Investments (`apps/api/src/modules/investments`)
- **Repositories**:
  - [`asset.repository.ts`](../apps/api/src/modules/investments/repositories/asset.repository.ts): escopo por `userId` em `findAll`, `findById`, `findByTicker` (`WHERE user_id = ? AND UPPER(ticker) = UPPER(?)`), `create`, `update`, `delete`.
  - [`asset-price.repository.ts`](../apps/api/src/modules/investments/repositories/asset-price.repository.ts): validar ownership via `INNER JOIN assets a ON a.id = ap.asset_id` com `WHERE a.user_id = ?` (especialmente em `findLatestForAllAssets(userId)` e `findHistoryByAssetId`).
  - [`investment-transaction.repository.ts`](../apps/api/src/modules/investments/repositories/investment-transaction.repository.ts): escopo `userId` em `findAll`, `findById`, `findByAssetIdChronological`, `create`, `update`, `delete`.
  - [`investment-position.repository.ts`](../apps/api/src/modules/investments/repositories/investment-position.repository.ts): escopo `userId` em `findAll`, `findOpenPositions`, `findByAssetId`, `upsertPosition` (`ON CONFLICT(user_id, asset_id) DO UPDATE ...`), `deleteByAssetId`.
  - [`fixed-income.repository.ts`](../apps/api/src/modules/investments/repositories/fixed-income.repository.ts): escopo `userId` em `findAll`, `findById`, `create`, `delete`; substituir `getSetting`/`setSetting` de `settings` para `user_settings` filtrando `(user_id, key)`.
- **Services & Controllers**:
  - [`investment.service.ts`](../apps/api/src/modules/investments/services/investment.service.ts): passar `userId` em todos os métodos; corrigir query direta de `cash_transactions` em `updateTransaction` para incluir `AND user_id = ?`.
  - [`quote.service.ts`](../apps/api/src/modules/investments/services/quote.service.ts): validar que `asset_id` pertence ao `userId`.
  - [`fixed-income.service.ts`](../apps/api/src/modules/investments/services/fixed-income.service.ts): passar `userId` para `getCdiAnnualRate`, `updateSettings`, `list`, `create`, `redeem`, `delete`.
  - [`investment.controller.ts`](../apps/api/src/modules/investments/controllers/investment.controller.ts), [`quote.controller.ts`](../apps/api/src/modules/investments/controllers/quote.controller.ts), [`fixed-income.controller.ts`](../apps/api/src/modules/investments/controllers/fixed-income.controller.ts): extrair e passar `req.user!.id`.

#### D. Módulo Dividends (`apps/api/src/modules/dividends`)
- [`dividend.repository.ts`](../apps/api/src/modules/dividends/repositories/dividend.repository.ts): adicionar `user_id` em `create` e filtrar `d.user_id = ?` em `findAll`, `findById`, `findUpcoming`, `findHistory`, `findByAsset`, `update`, `updateStatus`, `delete`.
- [`dividend.service.ts`](../apps/api/src/modules/dividends/services/dividend.service.ts) & [`dividend.controller.ts`](../apps/api/src/modules/dividends/controllers/dividend.controller.ts): propagar `userId`, validar posse do `asset_id` e vincular `cash_transactions` ao `userId`.

#### E. Módulo Dashboard (`apps/api/src/modules/dashboard`)
- [`snapshot.repository.ts`](../apps/api/src/modules/dashboard/repositories/snapshot.repository.ts): escopar `findAll`, `findByDate`, `findLatest`, `findByPeriod`, `upsert` (`ON CONFLICT(user_id, reference_date) DO UPDATE ...`) por `userId`.
- [`dashboard.service.ts`](../apps/api/src/modules/dashboard/services/dashboard.service.ts) & [`dashboard.controller.ts`](../apps/api/src/modules/dashboard/controllers/dashboard.controller.ts): passar `userId` para `getSummary`, `getEvolution`, `getUpcomingEvents` e todos os serviços/repositórios agregados.

---

### 5. Backup Físico e Portabilidade JSON (`apps/api/src/modules/backup`)

#### [MODIFY] [backup.routes.ts](../apps/api/src/modules/backup/routes/backup.routes.ts) & [backup.controller.ts](../apps/api/src/modules/backup/controllers/backup.controller.ts)
- **Rotas de Backup Físico `.db` (somente Admin)**:
  - `POST /api/v1/backup` → `requireAuth, requireAdmin`
  - `GET /api/v1/backup` → `requireAuth, requireAdmin`
  - `GET /api/v1/backup/:filename/download` → `requireAuth, requireAdmin`
  - `POST /api/v1/backup/restore` → `requireAuth, requireAdmin, sensitiveRateLimiter` + validação da senha atual do admin (`currentPassword`).
- **Rotas de Portabilidade JSON (qualquer usuário autenticado, restrito aos próprios dados)**:
  - `GET /api/v1/backup/export` → `requireAuth` (passa `req.user!.id`).
  - `POST /api/v1/backup/import` → `requireAuth, sensitiveRateLimiter` (passa `req.user!.id` + validação de `currentPassword`).

#### [MODIFY] [import-export.schema.ts](../apps/api/src/modules/backup/schemas/import-export.schema.ts) & [json-portability.service.ts](../apps/api/src/modules/backup/services/json-portability.service.ts)
- Atualizar `JsonPortabilityService` para `exportForUser(userId)` e `importForUser(userId, rawPayload)`:
  - **Exportação**: selecionar exclusivamente `WHERE user_id = ?` (ou via `INNER JOIN` para `asset_prices` e `recurring_exclusions`).
  - **Cobertura completa de dados do usuário**: suportar `version: '2.0'` (mantendo leitura retrocompatível da `'1.0'`), incluindo também `creditCards`, `creditCardInvoices`, `recurringRules`, `recurringExclusions`, `fixedIncomeInvestments` e `userSettings` (hoje ausentes na v1.0).
  - **Importação isolada e livre de colisões de IDs**:
    - Executar `DELETE FROM ... WHERE user_id = ?` em ordem reversa de FKs **exclusivamente** para o `userId` autenticado.
    - Construir `idMap = new Map<string, string>()` gerando novos UUIDs para cada entidade importada e remapeando todas as chaves estrangeiras (`category_id`, `credit_card_id`, `recurrence_rule_id`, `asset_id`, `reference_id`, `installment_group_id`) e atribuindo `user_id = userId`. Isso permite importar um JSON em outra conta ou reimportar sem causar colisão de PKs com outro usuário do mesmo banco.
    - Garantir que após o import exista ao menos uma categoria fallback `income_other` e `expense_other` para o usuário.

#### [MODIFY] [restore.service.ts](../apps/api/src/modules/backup/services/restore.service.ts)
- Manter backup preventivo + verificação de integridade + `runMigrations(reopenedDb)`.
- Como a restauração física substitui o `aureon.db` inteiro, após o restore o `requireAuth` automaticamente invalidará sessões de usuários inexistentes ou com `token_version` divergente no banco restaurado.

---

### 6. Frontend React (`apps/web/src`)

#### [MODIFY] [api-client.ts](../apps/web/src/services/api-client.ts)
- Incluir `credentials: 'include'` por padrão em `apiRequest` para envio automático do cookie `aureon_session`.
- Registrar handler global de resposta `401` (`AUTH_REQUIRED` / `INVALID_SESSION`) para acionar callback de logout no `AuthContext`, limpar o `QueryClient` e redirecionar para `/login`.

#### [NEW] Feature `apps/web/src/features/auth/`
- `types/index.ts`: `AuthUser`, `AuthStatusResponse`, `LoginPayload`, `RegisterPayload`, `AdminUserSummary`.
- `services/auth-api.ts`: chamadas para `/api/v1/auth/*` e `/api/v1/users/*`.
- `context/AuthContext.tsx` & `hooks/useAuth.ts`:
  - Consulta `/api/v1/auth/status` na inicialização da aplicação.
  - Expõe `status` (`loading` | `unauthenticated` | `authenticated`), `user`, `registrationMode`, `login`, `register`, `logout`, `refreshMe`.
  - Chama `queryClient.clear()` obrigatoriamente em `login`, `register`, `logout` e ao receber `401` global, evitando vazamento de cache entre sessões.
- `components/ProtectedRoute.tsx` & `components/AdminRoute.tsx`: guardas de rota para redirects automáticos (`/login`, `/`).
- Páginas seguindo o design system em [`theme.ts`](../apps/web/src/styles/theme.ts):
  - `pages/LoginPage.tsx`: login com usuário/e-mail e senha (e link para `/register` quando `registrationMode === 'open'`).
  - `pages/RegisterPage.tsx`: auto-cadastro de nova conta quando `registrationMode === 'open'` (habilitado por padrão).
  - `pages/AccountSettingsPage.tsx`: edição de nome/e-mail e alteração de senha.
  - `pages/UserManagementPage.tsx`: (somente `admin`) listagem de contas, modal de criação de usuário, ativação/desativação, troca de papel (`admin`/`member`), reset de senha, exclusão de conta e toggle de modo de registro (`open` [padrão] vs `admin_only`).

#### [MODIFY] Roteamento, Layout e Ajustes Existentes
- [`App.tsx`](../apps/web/src/App.tsx) & [`routes/index.tsx`](../apps/web/src/routes/index.tsx):
  - Envolver `AppRoutes` com `AuthProvider`.
  - Adicionar rotas públicas `/login`, `/register` e rotas protegidas `/settings/account` e `/settings/users`.
- [`AppLayout.tsx`](../apps/web/src/layouts/AppLayout.tsx) & [`MobileNavigation/index.tsx`](../apps/web/src/layouts/MobileNavigation/index.tsx):
  - Adicionar rodapé/card de perfil na Sidebar (e acesso rápido no mobile header/ajustes) exibindo usuário logado (`name`, `@username`, badge `Admin`), link para "Minha Conta" e botão **"Sair"**.
- [`BackupSettingsPage.tsx`](../apps/web/src/features/backup/pages/BackupSettingsPage.tsx), [`JsonExportImportCard/index.tsx`](../apps/web/src/features/backup/components/JsonExportImportCard/index.tsx) & [`RestoreModal/index.tsx`](../apps/web/src/features/backup/components/RestoreModal/index.tsx):
  - Adicionar cards de atalho para **"Minha Conta & Senha"** e (quando `user.role === 'admin'`) **"Gerenciar Usuários"** e **"Configurações de Rede / Cadastro"**.
  - Renderizar `CreateBackupCard`, `BackupList` e `RestoreModal` apenas quando `user.role === 'admin'` (evitando chamadas `403` em `useBackup` para usuários comuns).
  - Solicitar `currentPassword` nos modais de **Importar JSON** e **Restaurar Banco `.db`**, e atualizar `parseAndPreviewJson` para aceitar v1.0 e v2.0.
- [`CategorySettingsPage.tsx`](../apps/web/src/features/finance/pages/CategorySettingsPage.tsx):
  - Trocar `const PROTECTED_IDS = new Set(['cat_exp_other', 'cat_inc_other'])` por `Boolean(category.is_protected)` vindo da API, funcionando para qualquer usuário recém-criado.
- [`DashboardPage.tsx`](../apps/web/src/features/dashboard/pages/DashboardPage.tsx):
  - Escopar `PRIVACY_STORAGE_KEY` por `user.id` (`aureon:dashboard:privacy-mode:${user.id}`).

---

### 7. Documentação & Testes (`docs/` e `apps/api/src/**/__tests__`)

#### [MODIFY] [prd.md](prd.md) & [techspec.md](techspec.md)
- Atualizar requisitos de utilização individual/sem login para o modelo multi-usuário com login, papéis `admin`/`member`, isolamento por `user_id` e backup/portabilidade por escopo.

#### [NEW] Helpers e Novas Suítes de Teste
- `apps/api/src/__tests__/helpers/auth-test-helper.ts`: helper reutilizável para testes criarem/autenticarem contas Admin e Member em `:memory:` via `supertest` (`createTestAdminAndLogin(app)`, `registerAndLoginUser(app, ...)`) sem depender da pasta privada ignorada pelo Git.
- `apps/api/src/modules/auth/__tests__/auth-api.test.ts`:
  - Validar que `runMigrations` aplica `016_multi_user_accounts.sql` e suporta opcionalmente `localMigrationsDir` em diretório temporário (testando criação de admin e migração de registros `user_id IS NULL` sem guardar senhas reais nos testes).
  - Validar `/login`, `/logout`, `/me`, `/change-password` (invalidando tokens antigos via `token_version`), auto-cadastro via `/register` (habilitado por padrão como `member`) e bloqueio de `/register` após admin alterar `registration_mode` para `'admin_only'`, rate limiting em `/login`/`/register`, e CRUD `/users` restrito a `admin`.
- `apps/api/src/__tests__/multi-tenant-isolation.test.ts`:
  - Criar Usuário A (`admin`) e Usuário B (`member` via `/register`) com dados equivalentes (inclusive mesmo ticker `PETR4` e mesma data de snapshot patrimonial).
  - Validar que Usuário B recebe `404` ao tentar ler/atualizar/excluir categorias, receitas, despesas, cartões, faturas, ativos, transações de investimento, renda fixa e dividendos do Usuário A.
  - Validar que `GET /api/v1/backup/export` e `POST /api/v1/backup/import` do Usuário B preservam 100% intactos os dados do Usuário A.
  - Validar que Usuário `member` recebe `403` em `/backup` físico e `/users`.

#### [MODIFY] Atualização das Suítes Existentes
- Atualizar setup dos testes integrados para autenticar antes das chamadas:
  - [`app.test.ts`](../apps/api/src/__tests__/app.test.ts) (manter testes públicos `/health`, `/api/v1`, verificar `401` em rota privada sem sessão)
  - [`security.test.ts`](../apps/api/src/middlewares/__tests__/security.test.ts) (adaptar testes de PIN para autenticação por sessão/senha + manter testes de `originValidator` e rate limiting)
  - [`finance-api.test.ts`](../apps/api/src/modules/finance/__tests__/finance-api.test.ts)
  - [`credit-cards-api.test.ts`](../apps/api/src/modules/credit-cards/__tests__/credit-cards-api.test.ts)
  - [`investments-api.test.ts`](../apps/api/src/modules/investments/__tests__/investments-api.test.ts)
  - [`dividends-api.test.ts`](../apps/api/src/modules/dividends/__tests__/dividends-api.test.ts)
  - [`dashboard-api.test.ts`](../apps/api/src/modules/dashboard/__tests__/dashboard-api.test.ts)
  - [`backup-api.test.ts`](../apps/api/src/modules/backup/__tests__/backup-api.test.ts)
  - [`finance-repository.test.ts`](../apps/api/src/modules/finance/__tests__/finance-repository.test.ts)

---

## Plano de Execução em Tasks (10 Tasks)

| # | Task | Escopo Principal | Gate de Validação / Testes |
| :--- | :--- | :--- | :--- |
| **1** | **Banco, `.gitignore`, `env` e `migrator`** | `.gitignore`, `.dockerignore`, `env.ts`, `migrator.ts` (`local-migrations`), `016_multi_user_accounts.sql` (DDL público) e `local-migrations/001_seed_admin.sql` (ignorado) | `npx vitest run src/database/__tests__/database.test.ts` + `npm run typecheck` |
| **2** | **Auth, Users, Middlewares e Settings** | `modules/auth/*`, `auth.middleware.ts`, `origin-validator.ts`, `rate-limiter.ts`, `local-auth.ts`, `settings` (`system_settings`/`user_settings`), `app.ts` | `npx vitest run src/__tests__/app.test.ts src/middlewares/__tests__/security.test.ts src/modules/auth/__tests__/auth-api.test.ts` |
| **3** | **Isolamento Multi-Tenant: `finance`** | 5 repositories de `finance`, `recurrence-materializer.ts`, `finance.service.ts` (`fallback_key`, analytics), `finance.controller.ts` | `npx vitest run src/modules/finance/__tests__/` |
| **4** | **Isolamento Multi-Tenant: `credit-cards`** | `credit-card.repository.ts`, `invoice.repository.ts`, `credit-card.service.ts` (`syncVrIncome`, `deleteCard`, `getAnalytics`), controller | `npx vitest run src/modules/credit-cards/__tests__/` |
| **5** | **Isolamento: `investments`, `dividends`, `dashboard`** | Repositories/services/controllers de `investments` (`user_settings` CDI, `UNIQUE(user_id, ticker)`), `dividends` e `dashboard` (`snapshots` por usuário) | `npx vitest run src/modules/investments/__tests__/ src/modules/dividends/__tests__/ src/modules/dashboard/__tests__/` |
| **6** | **Backup Físico (Admin) e JSON por Conta** | `backup.routes.ts`, `import-export.schema.ts` (v2.0), `json-portability.service.ts` (escopo `userId` + remapeamento de UUIDs) + `multi-tenant-isolation.test.ts` | `npx vitest run src/modules/backup/__tests__/ src/__tests__/multi-tenant-isolation.test.ts` |
| **7** | **Frontend: Auth, Sessão, Rotas e Layout** | `api-client.ts` (`credentials: 'include'`, handler `401`), `features/auth/*` (`LoginPage`, `RegisterPage`, `AccountSettingsPage`, `UserManagementPage`), `AppLayout` | `npm run typecheck` + `npm run build -w @aureon/web` |
| **8** | **Frontend: Ajustes, Backup, Categorias e Privacidade** | `BackupSettingsPage.tsx`, `JsonExportImportCard`, `RestoreModal` (senha + v2.0), `CategorySettingsPage.tsx` (`is_protected`), `DashboardPage.tsx` (key por `user.id`) | `npm run typecheck` + `npm run lint` + `npm run build -w @aureon/web` |
| **9** | **Documentação e Suíte Global de Qualidade** | Atualizar `docs/prd.md` e `docs/techspec.md`; validar `git status` sem credenciais rastreadas | `npm test` + `npm run typecheck` + `npm run lint` + `npm run build` + `npm run format:check` |
| **10** | **Validação E2E em Runtime / Docker e Walkthrough** | Testar migração em cópia do `aureon.db`, login do admin inicial, `/register`, isolamento, `docker compose up -d --build` e LAN HTTP | Checklist manual completo + criação do `walkthrough.md` |

### Detalhamento das Gates por Task

- **Tasks 1 a 6 (Backend)**: Nenhuma task seguinte deve iniciar antes da suíte Vitest da task atual passar 100% e `npm run typecheck` fechar sem erros. Ao concluir a Task 6, toda a API estará protegida por sessão e coberta por testes de isolamento multi-tenant (`401` sem sessão, `403` de `member` em rotas admin, `404` em tentativas de acesso cruzado entre usuários).
- **Tasks 7 e 8 (Frontend)**: Cada task valida compilação TypeScript estrita (`tsc --noEmit`) e bundle Vite (`vite build`), garantindo limpeza total do `QueryClient` em trocas de conta e zero vazamento de estado local.
- **Tasks 9 e 10 (Integração Final)**: Executam todas as checagens do monorepo e a validação ponta a ponta no container Docker e navegador antes da entrega final.

---

## Plano de Verificação

### Testes Automatizados
Executar na raiz do monorepo após a conclusão das fases de código:
```powershell
npm test
npm run typecheck
npm run lint
npm run build
npm run format:check
```

### Verificação Manual
1. **Migração automática via pasta ignorada no Git (`local-migrations`)**:
   - Iniciar aplicação sobre o banco `aureon.db` atual (com migrations até `015` aplicadas) e com a migration privada presente apenas na pasta ignorada (`local-migrations/`) → confirmar execução sem erros de `016` + `local:001_...` e verificar no `git status` que nenhum arquivo com senha/hash/key é rastreado pelo Git.
   - Fazer login em `/login` com a conta administradora inicial configurada na migration local → verificar que receitas, despesas, cartões, investimentos, dividendos e saldo anteriores aparecem integralmente na conta.
2. **Criação de 2ª conta (`/register` e via Admin) e isolamento completo**:
   - Na tela `/login`, clicar em criar conta (`/register`) e cadastrar um 2º usuário (`member`), ou criar em `/settings/users`.
   - Confirmar dashboard zerado, categorias padrão próprias (permitindo renomear/excluir sem afetar o admin) e cadastro do mesmo ticker (ex.: `PETR4`) sem conflito.
   - Tentar acessar endpoints `/api/v1/backup` (físico) e `/api/v1/users` como `member` → confirmar bloqueio `403`.
3. **Portabilidade JSON & Cache Frontend**:
   - Exportar JSON do usuário admin, importar na conta do 2º usuário → verificar sucesso sem colisão de IDs e que os dados originais do admin permanecem intactos.
   - Alternar entre contas no navegador e verificar que nenhum dado em cache do TanStack Query ou preferência de modo privacidade vaza entre sessões.
4. **Acesso via Rede Local (HTTP LAN) e Docker**:
   - Subir com `docker compose up -d --build` e acessar pelo IP local (`http://<IP-LOCAL>:3002`), validando login, persistência do cookie após F5 e logout.
