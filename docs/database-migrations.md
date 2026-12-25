# Guia de Migrations em Produção (PostgreSQL / Neon + Prisma ORM)

Este documento define o procedimento obrigatório para **agentes de IA e desenvolvedores** criarem e aplicarem migrations no banco de dados do **Aureon** sem risco de perda de dados em produção.

---

## 1. Arquitetura e Arquivos-Chave

- **ORM / CLI**: Prisma `6.19.3` (versão fixada em `apps/api/package.json` para compatibilidade entre `prisma`, `@prisma/client`, `@prisma/adapter-neon` e `@prisma/adapter-pg`).
- **Schema**: `apps/api/prisma/schema.prisma`
- **Histórico de Migrations**: `apps/api/prisma/migrations/`
- **Conexão Runtime**: `apps/api/src/database/prisma.ts`
  - **Produção (Neon)**: seleciona `@prisma/adapter-neon` automaticamente quando o host contém `neon.tech` (ou `DATABASE_ADAPTER=neon`).
  - **Desenvolvimento / Testes (Local)**: seleciona `@prisma/adapter-pg` para PostgreSQL local (`localhost` / `127.0.0.1`).
- **Variáveis de Ambiente** (em `apps/api/.env`, **ignorado pelo Git**):
  - `DATABASE_URL`: conexão **pooled** (`-pooler` no Neon) usada pela aplicação em runtime.
  - `DIRECT_URL`: conexão **direta / unpooled** usada pelo Prisma Migrate CLI para DDL e advisory locks.

---

## 2. Regras Obrigatórias para Agentes (NÃO VIOLAR)

1. **NUNCA execute comandos destrutivos ou de desenvolvimento contra o banco de produção (Neon)**:
   - Proibido em produção: `prisma migrate dev`, `prisma migrate reset`, `prisma db push --force-reset`, `TRUNCATE`, `DROP TABLE` sem plano explícito de migração de dados.
   - Em produção, o **único** comando permitido para aplicar migrations é **`npm run db:migrate:deploy`** (que executa `prisma migrate deploy`).
2. **NUNCA altere um arquivo `migration.sql` já aplicado em produção**:
   - O Prisma valida checksums na tabela `_prisma_migrations`. Toda alteração de schema deve gerar uma **nova** pasta de migration.
3. **NUNCA commite credenciais ou `.env`**:
   - Antes de finalizar qualquer tarefa, garanta que `apps/api/.env`, arquivos `.db` e exports `.json` não estejam no commit.
4. **Peça confirmação explícita do usuário** antes de rodar qualquer comando que altere o banco de produção (Neon).
5. **Convenção de tipos de data no Aureon**:
   - Timestamps de auditoria (`created_at`, `updated_at`, `last_login_at`): `DateTime` (`TIMESTAMP(3)`).
   - Datas civis nativas (ex.: `credit_card_invoices.paid_at`): `DateTime? @db.Date` (`DATE`), convertendo via `parseNullableDateOnly` / `toNullableDateOnlyString` em `apps/api/src/database/prisma.ts`.
   - Datas/competências já modeladas como `String` (`YYYY-MM-DD`, `YYYY-MM`): manter o padrão existente para preservar contratos da API e portabilidade JSON.

---

## 3. Fluxo 1 — Criando uma Nova Migration (Sempre no Banco Local)

Nunca gere uma nova migration apontando para o Neon. Use o PostgreSQL local do Docker Compose:

### Passo 1: Subir o PostgreSQL local
```powershell
docker compose up -d postgres
```
*(Porta padrão: `5433`, configurável via `POSTGRES_PORT`, banco `aureon`.)*

### Passo 2: Apontar `apps/api/.env` para o banco local
```env
DATABASE_URL="postgresql://aureon:aureon@localhost:5433/aureon?schema=public"
DIRECT_URL="postgresql://aureon:aureon@localhost:5433/aureon?schema=public"
DATABASE_ADAPTER=auto
```

### Passo 3: Editar o `apps/api/prisma/schema.prisma`
Faça as alterações de models, colunas, relações e índices no schema.

### Passo 4: Gerar a migration localmente
- **Caso padrão**:
  ```powershell
  npm run db:migrate:dev -- --name descricao_curta_da_mudanca
  ```
- **Quando precisar de SQL customizado** (`CHECK` constraints, índices parciais `WHERE ...`, índices funcionais como `LOWER(...)` ou backfill de dados):
  ```powershell
  npx --prefix apps/api prisma migrate dev --create-only --name descricao_curta_da_mudanca
  ```
  Edite o arquivo `apps/api/prisma/migrations/<timestamp>_<nome>/migration.sql` gerado e depois aplique localmente:
  ```powershell
  npm run db:migrate:dev
  ```

### Passo 5: Revisar o SQL gerado (Checklist de Segurança)
Antes de commitar a migration, verifique no `migration.sql`:
- [ ] Adicionar coluna `NOT NULL` em tabela com dados existentes? Inclua `DEFAULT` ou faça em 3 passos (criar nullable → preencher dados → `SET NOT NULL`).
- [ ] Renomear coluna/tabela? Evite `DROP` + `ADD` (que apaga dados); use `ALTER TABLE ... RENAME COLUMN ...`.
- [ ] Há `ON DELETE CASCADE` / `RESTRICT` coerente com o isolamento por `user_id`?
- [ ] O `JsonPortabilityService` (`apps/api/src/modules/backup/services/json-portability.service.ts`) e o `import-export.schema.ts` precisam incluir a nova coluna/tabela?

### Passo 6: Validar build, tipos e lint
```powershell
npm run db:generate
npm run build
npm run typecheck
npm run typecheck -w @aureon/web
npm run lint
```

---

## 4. Fluxo 2 — Aplicando Migrations em Produção (Neon)

Somente execute este fluxo após a migration estar **testada localmente** e com **aprovação explícita do usuário**.

### Passo 1: Backup preventivo
- Confirme com o usuário se há backup recente (no **Neon**, o histórico/branching permite restaurar point-in-time; opcionalmente, exporte o JSON em **Ajustes → Portabilidade JSON**).

### Passo 2: Configurar `DATABASE_URL` e `DIRECT_URL` de produção
Garanta que `apps/api/.env` (ou as variáveis de ambiente da sessão atual do terminal) apontem para o Neon:
- `DATABASE_URL`: URL **pooled** (`...-pooler...neon.tech/neondb?sslmode=require`)
- `DIRECT_URL`: URL **unpooled / direct** (`...neon.tech/neondb?sslmode=require`)

> **Atenção**: O Prisma Migrate usa `DIRECT_URL` automaticamente. Se `DIRECT_URL` estiver ausente ou incorreta, o comando falhará antes de aplicar qualquer alteração.

### Passo 3: Verificar o estado atual das migrations no Neon (somente leitura)
```powershell
npx --prefix apps/api prisma migrate status
```
Confirme na saída quais migrations aparecem como **pending** (devem ser apenas as novas migrations esperadas).

### Passo 4: Aplicar as migrations pendentes
```powershell
npm run db:migrate:deploy
```
O `prisma migrate deploy`:
- Conecta via `DIRECT_URL`;
- Consulta `_prisma_migrations`;
- Aplica **somente** as migrations pendentes em ordem cronológica;
- É idempotente e nunca reseta o banco.

### Passo 5: Verificação pós-aplicação
1. Confirme que não restam pendências:
   ```powershell
   npx --prefix apps/api prisma migrate status
   ```
   Saída esperada: `Database schema is up to date!`
2. Após o deploy da API na Vercel (`git push`), valide o endpoint `GET https://aureon-finance-web.vercel.app/health` (deve responder HTTP `200` com `"database": "ok"`).

### Passo 6: Voltar `apps/api/.env` para o banco local (boa prática)
Para evitar que comandos futuros de desenvolvimento acidentalmente atinjam o Neon, volte `apps/api/.env` para o PostgreSQL local (`localhost:5433`) assim que terminar a manutenção em produção.

---

## 5. Recuperação em Caso de Falha na Migration

Se uma migration falhar no meio da execução em produção, o Prisma marcará o registro em `_prisma_migrations` como falho e bloqueará novas execuções de `migrate deploy` até ser resolvido:

1. **Inspecione o erro** e verifique no banco o que chegou a ser aplicado.
2. **Corrija o estado no banco** (ou reverta o SQL parcialmente aplicado).
3. **Informe o Prisma sobre a resolução**:
   - Se reverteu manualmente e quer reexecutar a migration corrigida:
     ```powershell
     npx --prefix apps/api prisma migrate resolve --rolled-back "<nome_da_pasta_da_migration>"
     ```
   - Se concluiu manualmente a alteração no banco e quer marcar como aplicada:
     ```powershell
     npx --prefix apps/api prisma migrate resolve --applied "<nome_da_pasta_da_migration>"
     ```
4. Rode novamente `npm run db:migrate:deploy` e valide com `prisma migrate status`.
