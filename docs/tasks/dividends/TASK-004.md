# TASK-004: Implementar Módulo de Dividendos e Proventos (DB, Engine, API e Web)

- **ID:** TASK-004
- **Title:** Implementar Módulo de Dividendos e Proventos (DB, Engine, API e Web)
- **Type:** Feature
- **Priority:** Critical
- **Estimated Complexity:** L

---

### Description
Implementar integralmente o módulo de **Dividendos e Proventos**: migration da tabela `dividends`, regras puras de cálculo de proventos, elegibilidade na data-com e renda passiva no Financial Engine (`decimal.js`), repository e schemas Zod, serviços e endpoints REST sob `/api/v1/dividends` com crédito atômico em caixa no pagamento, e interface web com cards de renda passiva, calendário de próximos pagamentos, gráfico mensal e modal de cadastro manual.

---

### Technical Context
- **Módulo:** Dividends / Financial Engine
- **Camada:** Persistence / Domain / Backend API / Frontend
- **Entidade/Tabela:** `dividends`, `cash_transactions`
- **Endpoint/Serviço:**
  - `GET, POST, PUT, DELETE /api/v1/dividends`
  - `GET /api/v1/dividends/upcoming`
  - `GET /api/v1/dividends/history`
  - `PATCH /api/v1/dividends/:id/status`
- **Arquivos Envolvidos:**
  - `apps/api/src/database/migrations/004_dividend_tables.sql`
  - `apps/api/src/core/financial-engine/dividends.ts`, `apps/api/src/core/financial-engine/types.ts`
  - `apps/api/src/modules/dividends/schemas/dividend.schema.ts`, `apps/api/src/modules/dividends/types/index.ts`
  - `apps/api/src/modules/dividends/repositories/dividend.repository.ts`
  - `apps/api/src/modules/dividends/services/dividend.service.ts`
  - `apps/api/src/modules/dividends/controllers/dividend.controller.ts`, `apps/api/src/modules/dividends/routes/dividend.routes.ts`
  - `apps/web/src/features/dividends/pages/DividendsPage.tsx`
  - `apps/web/src/features/dividends/components/{DividendsSummaryCards,UpcomingDividendsList,DividendsHistoryTable,PassiveIncomeChart,DividendModal}/index.tsx`
  - `apps/web/src/features/dividends/schemas/dividend-form.schema.ts`, `apps/web/src/features/dividends/hooks/{useDividends,useDividendMutations}.ts`, `apps/web/src/features/dividends/services/dividends-api.ts`

---

### Implementation Details
1. **Migration (`004_dividend_tables.sql`):**
   - Criar tabela `dividends` (`event_type`: `dividend`, `jcp`, `fii_yield`, `amortization`, `other`; `amount_per_unit_cents > 0`; `quantity_reference > 0`; `total_amount_cents > 0`; datas `announcement_date`, `com_date`, `ex_date`, `payment_date`; `payment_status`: `announced`, `pending`, `paid`, `cancelled`; `FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE RESTRICT`) e índices por ativo, data de pagamento, data-com e status.
2. **Financial Engine (`core/financial-engine/dividends.ts`):**
   - `calculateDividendTotal(amountPerUnit, quantityReference)` com `Decimal` e arredondamento em centavos.
   - `calculateEligiblePositionOnDate(transactions, targetComDate)` (`transaction_date <= targetComDate`).
   - `aggregatePassiveIncome(dividends, year)`: total recebido no ano/mês, média mensal e previsto para 30/60 dias, segregando `payment_status !== 'paid'` (RN-011, RN-012) e evitando dupla contagem no patrimônio (RN-019).
3. **Repository & Zod (`modules/dividends`):**
   - Schemas `createDividendSchema`, `updateDividendStatusSchema` e `dividendFilterQuerySchema`.
   - `DividendRepository` com CRUD, `findUpcoming(currentDate)`, `findHistory(year)` e `findByAsset(assetId)` com join de ticker/nome do ativo.
4. **Services & API REST (`/api/v1/dividends`):**
   - `DividendService.createDividend`: calcula quantidade elegível na data-com se omitida, calcula total via Financial Engine e, se `paid`, registra em `cash_transactions` (`reference_type: 'dividend'`).
   - `DividendService.markAsPaid`: atualiza status para `paid` e credita em `cash_transactions` via `runTransaction`.
   - Endpoints `/upcoming` e `/history` com métricas de renda passiva.
5. **Frontend Web (`features/dividends`):**
   - `DividendsPage` com `DividendsSummaryCards` (Recebido no Ano, Média Mensal, Próximos Recebimentos), `UpcomingDividendsList` (com ação rápida "Confirmar Recebimento"), `PassiveIncomeChart` (Recharts `BarChart` mensal) e `DividendsHistoryTable`.
   - `DividendModal` (React Hook Form + Zod) pré-preenchendo custódia atual ao selecionar ativo e recalculando total dinamicamente.

---

### Acceptance Criteria
- [ ] Migration `004_dividend_tables.sql` cria a tabela `dividends` com constraints e índices adequados.
- [ ] Proventos anunciados/previstos não afetam o saldo disponível antes do efetivo pagamento, e a quantidade respeita a custódia na data-com.
- [ ] Marcar provento como pago registra a entrada em `cash_transactions` atomicamente sem duplicidade.
- [ ] Endpoints `/upcoming` e `/history` retornam proventos previstos e recebidos com métricas de renda passiva.
- [ ] Interface web diferencia visualmente valores previstos e recebidos, permite confirmar recebimento, exibe gráfico mensal e oferece modal de cadastro com cálculo automático.

---

### Dependencies
- `TASK-001`
- `TASK-003`

---

### Traceability
- **PRD:** RF-039 a RF-047, RN-011, RN-012, RN-013, RN-018, RN-019, RNF-001, RNF-003, RNF-007.
- **TechSpec:** Seções 2.1, 2.2, 3.4, 6.2, 6.4, 7.7, 8.2, 11.2, 11.4.
