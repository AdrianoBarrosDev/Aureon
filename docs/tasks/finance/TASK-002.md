# TASK-002: Implementar Módulo de Finanças Pessoais (DB, Engine, API e Web)

- **ID:** TASK-002
- **Title:** Implementar Módulo de Finanças Pessoais (DB, Engine, API e Web)
- **Type:** Feature
- **Priority:** Critical
- **Estimated Complexity:** XL

---

### Description
Implementar integralmente o módulo de **Finanças Pessoais** do AUREON: criação das tabelas SQL (`financial_categories`, `income`, `expenses`, `cash_transactions`), repositories com prepared statements e validações Zod, regras determinísticas de saldo disponível e fluxo de caixa no Financial Engine (`decimal.js`), serviços e endpoints REST sob `/api/v1/finance` com transações atômicas, e interface web completa com listagem/filtros de movimentações, modais de cadastro/edição e painel de resumo mensal com gráfico comparativo.

---

### Technical Context
- **Módulo:** Finance / Financial Engine
- **Camada:** Persistence / Domain / Backend API / Frontend
- **Entidade/Tabela:** `financial_categories`, `income`, `expenses`, `cash_transactions`
- **Endpoint/Serviço:**
  - `GET, POST, PUT, DELETE /api/v1/finance/incomes`
  - `GET, POST, PUT, DELETE /api/v1/finance/expenses`
  - `GET, POST, DELETE /api/v1/finance/categories`
  - `GET /api/v1/finance/transactions`
  - `GET /api/v1/finance/summary`
- **Arquivos Envolvidos:**
  - `apps/api/src/database/migrations/002_finance_tables.sql`
  - `apps/api/src/core/financial-engine/cash-flow.ts`, `apps/api/src/core/financial-engine/types.ts`
  - `apps/api/src/modules/finance/schemas/finance.schema.ts`, `apps/api/src/modules/finance/types/index.ts`
  - `apps/api/src/modules/finance/repositories/{category,income,expense,cash-transaction}.repository.ts`
  - `apps/api/src/modules/finance/services/finance.service.ts`
  - `apps/api/src/modules/finance/controllers/finance.controller.ts`, `apps/api/src/modules/finance/routes/finance.routes.ts`
  - `apps/web/src/features/finance/pages/FinancePage.tsx`
  - `apps/web/src/features/finance/components/{TransactionList,TransactionFilters,TransactionItem,IncomeModal,ExpenseModal,DeleteConfirmModal,FinanceSummaryCards,CashFlowChart}/index.tsx`
  - `apps/web/src/features/finance/schemas/form-schema.ts`, `apps/web/src/features/finance/hooks/{useFinance,useFinanceMutations}.ts`, `apps/web/src/features/finance/services/finance-api.ts`

---

### Implementation Details
1. **Migration (`002_finance_tables.sql`):** *(Concluído)*
   - Criar tabelas `financial_categories` (`income`/`expense`), `income`, `expenses` (`pending`/`paid`, recorrência `none`/`monthly`/`yearly`) e `cash_transactions` (`inflow`, `outflow`, `investment_deposit`, `investment_withdrawal`) com valores em `amount_cents INTEGER CHECK(amount_cents > 0)`, `ON DELETE RESTRICT` nas categorias e índices por data e categoria.
   - Incluir seeds de categorias padrão (Salário, Freelance, Rendimentos, Moradia, Alimentação, Transporte, Saúde, Lazer, etc.).
2. **Repositories & Zod (`modules/finance`):** *(Concluído)*
   - Schemas Zod para categorias, rendimentos, despesas e filtros (`startDate`, `endDate`, `categoryId`).
   - Repositories com prepared statements (`db.prepare(...)`), `findByPeriod`, `sumByPeriod` e extrato de caixa ordenado por data descendente.
3. **Financial Engine (`core/financial-engine/cash-flow.ts`):**
   - Funções puras com `Decimal` (`decimal.js`): `calculateAvailableCash(incomes, expensesPaid, deposits, withdrawals)` e `calculateMonthlySummary(incomes, expenses, period)`.
   - Respeitar RN-004 (recebimento), RN-005 (despesas pendentes não reduzem saldo atual) e RN-019 (aportes em investimentos não duplicam despesa).
4. **Services & API REST (`/api/v1/finance`):**
   - `FinanceService` orquestrando criação/edição/exclusão de rendimentos e despesas com lançamentos correspondentes em `cash_transactions` dentro de `runTransaction`.
   - `FinanceController` e rotas Express com validação Zod e respostas `{ success: true, data }`.
5. **Frontend Web (`features/finance`):**
   - `FinancePage` com `FinanceSummaryCards` (Total Recebido, Total Pago, Saldo do Mês, Despesas Pendentes) e `CashFlowChart` (Recharts `BarChart` dos últimos 6 meses com tooltip BRL).
   - `TransactionFilters` (mês/ano, categoria, busca com debounce) e `TransactionList` agrupada por data com `LoadingState` e `EmptyState`.
   - `IncomeModal`, `ExpenseModal` (máscara BRL, recorrência, switch Pago/Pendente e vencimento condicional) e `DeleteConfirmModal` com React Hook Form + Zod e `useFinanceMutations` invalidando cache do TanStack Query.

---

### Acceptance Criteria
- [x] Migration `002_finance_tables.sql` executa com constraints, índices e `ON DELETE RESTRICT`.
- [x] Schemas Zod e repositories com prepared statements validam payloads e filtram corretamente por período.
- [x] Cálculos no Financial Engine usam estritamente `decimal.js`, segregando despesas pendentes e tratando aportes sem duplicação.
- [x] Endpoints REST respondem com status HTTP adequados e mantêm atomicidade entre `income`/`expenses` e `cash_transactions` (com estorno na exclusão).
- [x] Interface web exibe resumo mensal, gráfico de receitas vs despesas, listagem responsiva com filtros/busca e modais de criação, edição e exclusão com confirmação.

---

### Dependencies
- `TASK-001`

---

### Traceability
- **PRD:** RF-009, RF-017 a RF-025, RN-003, RN-004, RN-005, RN-018, RN-019, RNF-001, RNF-003, RNF-007, RNF-009.
- **TechSpec:** Seções 2.1, 2.2, 2.3, 3.3, 3.4, 6.2, 6.3, 6.4, 7.1, 7.6, 8.1, 8.2, 8.4, 11.2, 11.3, 11.4.
