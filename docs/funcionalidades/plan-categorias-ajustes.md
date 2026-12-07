# Plano de Implementação: Gerenciamento de Categorias em Ajustes (Finanças + Cartões)

## Goal Description
Permitir que o usuário crie, edite e exclua categorias de **despesas** e **receitas** em uma tela dedicada acessível a partir de **Ajustes** (`/settings` → `/settings/categories`), refletindo automaticamente em **Finanças** (`/finances`), **Cartões** (`/cards`), modais, filtros e gráficos analíticos.

### Regras de Negócio Definidas
1. **Categorias Padrão Protegidas**:
   - **`Outras Despesas`** (`cat_exp_other`) e **`Outras Receitas`** (`cat_inc_other`) **não podem ser excluídas**, apenas renomeadas (ou ter a cor alterada).
2. **Exclusão com Reatribuição Automática**:
   - Ao tentar excluir uma categoria que possua lançamentos vinculados (`expenses`, `income` ou `recurring_rules`), o sistema exibe um **aviso de confirmação** ao usuário informando quantos lançamentos estão vinculados e que eles serão movidos para **`Outras Despesas`** (ou **`Outras Receitas`**).
   - Ao confirmar, uma **transação SQLite** atualiza todos os lançamentos e regras recorrentes vinculadas para a categoria fallback correspondente e exclui a categoria.
3. **Navegação**:
   - Na tela de **Ajustes** (`/settings`), adicionar um botão **"Editar Categorias"**.
   - Ao clicar, navega para `/settings/categories` dentro do `AppLayout` (com a mesma aparência das telas da navbar), exibindo um botão **Voltar** no topo superior esquerdo e a interface dedicada de configuração de categorias.

---

## Proposed Changes

### Backend (`apps/api`)

#### [MODIFY] `apps/api/src/modules/finance/routes/finance.routes.ts`
- Adicionar rota `router.put('/categories/:id', controller.updateCategory);`.

#### [MODIFY] `apps/api/src/modules/finance/controllers/finance.controller.ts`
- Importar `updateCategorySchema` e adicionar `updateCategory`.
- Em `deleteCategory`, aceitar query opcional `?reassign=true` (boolean) para confirmar reatribuição de lançamentos vinculados antes da exclusão.

#### [MODIFY] `apps/api/src/modules/finance/services/finance.service.ts`
- Adicionar `updateCategory(id: string, dto: UpdateCategoryDTO): FinancialCategory`:
  - Verifica se a categoria existe (`CATEGORY_NOT_FOUND`).
  - Impede alteração de `category_type` caso a categoria já possua lançamentos ou seja uma categoria padrão protegida (`cat_exp_other` / `cat_inc_other`).
- Atualizar `deleteCategory(id: string, options?: { reassign?: boolean })`:
  - Impede exclusão de `cat_exp_other` e `cat_inc_other` com `AppError.badRequest(..., 'DEFAULT_CATEGORY_PROTECTED')`.
  - Conta lançamentos vinculados em `expenses`, `income` e `recurring_rules`.
  - Se houver vínculos e `!options?.reassign`, lança `AppError.conflict(..., 'CATEGORY_IN_USE', { linkedCount, fallbackCategoryId, fallbackCategoryName })` (mantendo compatibilidade com os testes existentes e fornecendo os dados exatos para o modal de aviso no frontend).
  - Se `options?.reassign === true` (ou se não houver vínculos), executa em `runTransaction`:
    - Atualiza `expenses.category_id` (ou `income.category_id`) e `recurring_rules.category_id` para `cat_exp_other` / `cat_inc_other`.
    - Exclui a categoria e retorna `{ deleted: true, reassignedCount, fallbackCategoryId }`.

#### [MODIFY] `apps/api/src/modules/finance/__tests__/finance-api.test.ts`
- Adicionar testes para:
  - `PUT /api/v1/finance/categories/:id` (renomear/alterar cor, inclusive de `cat_exp_other` / `cat_inc_other`).
  - Bloqueio de exclusão de `cat_exp_other` e `cat_inc_other` (`DEFAULT_CATEGORY_PROTECTED`).
  - `DELETE /api/v1/finance/categories/:id?reassign=true` movendo despesas (incluindo despesas de cartão) e receitas para `Outras Despesas` / `Outras Receitas` antes de excluir.

---

### Frontend — Camada Financeira (`apps/web/src/features/finance`)

#### [MODIFY] `apps/web/src/features/finance/types/index.ts`
- Adicionar `CreateCategoryPayload`, `UpdateCategoryPayload` e `DeleteCategoryResult`.

#### [MODIFY] `apps/web/src/features/finance/services/finance-api.ts`
- Adicionar `createCategory`, `updateCategory` e `deleteCategory(id, reassign = false)`.

#### [MODIFY] `apps/web/src/features/finance/hooks/useFinanceMutations.ts`
- Adicionar mutations `createCategory`, `updateCategory` e `deleteCategory`, invalidando `financeQueryKeys.all`, `['credit-cards']` e `['dashboard']` no `onSuccess`.

---

### Frontend — Tela Dedicada de Categorias e Ajustes

#### [NEW] `apps/web/src/features/finance/pages/CategorySettingsPage.tsx`
- Tela dedicada dentro do `AppLayout`:
  - Botão **Voltar** (`ArrowLeft` + `"Voltar"`) no topo superior esquerdo navegando para `/settings`.
  - Seções separadas para **Categorias de Despesas** (impactam Finanças e Cartões) e **Categorias de Receitas** (impactam Finanças).
  - Formulário para adicionar categoria (nome + seletor de cor hexadecimal com paleta rápida + `<input type="color">`).
  - Lista com edição inline de nome/cor.
  - Botão de excluir oculto/desabilitado para `cat_exp_other` e `cat_inc_other` (com badge *"Padrão"*).
  - Ao tentar excluir uma categoria em uso (`CATEGORY_IN_USE`), exibe modal de confirmação com o aviso da quantidade de lançamentos vinculados e informando que serão movidos para `"Outras Despesas"` / `"Outras Receitas"`, confirmando via `?reassign=true`.

#### [MODIFY] `apps/web/src/features/backup/pages/BackupSettingsPage.tsx`
- Adicionar seção/card de **Categorias Financeiras** com o botão **"Editar Categorias"** navegando para `/settings/categories` (e ajustar o título da página para **Ajustes**).

#### [MODIFY] `apps/web/src/routes/index.tsx`
- Registrar `<Route path="/settings/categories" element={<CategorySettingsPage />} />` dentro de `<AppLayout />`.

---

## Verification Plan

### Automated Tests
- `npm run typecheck`
- `npm run lint`
- `npm test`
- `npm run build`

### Manual Verification
1. Em **Ajustes** (`/settings`), clicar em **Editar Categorias** e validar a navegação para `/settings/categories` com o botão **Voltar** no topo superior esquerdo.
2. Criar uma categoria de despesa e uma de receita, e verificar que aparecem imediatamente em **Finanças** e **Cartões** (modais, filtros e gráficos).
3. Tentar excluir `Outras Despesas` e `Outras Receitas` (confirmar que só permitem renomear/editar cor).
4. Vincular uma despesa (em Finanças ou Cartão) a uma categoria personalizada, tentar excluí-la, validar o aviso de confirmação e confirmar que a despesa foi movida para `Outras Despesas`.
