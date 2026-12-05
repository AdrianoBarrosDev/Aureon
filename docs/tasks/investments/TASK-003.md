# TASK-003: Implementar Módulo de Gestão de Investimentos (DB, Engine, API, Cotações e Web)

- **ID:** TASK-003
- **Title:** Implementar Módulo de Gestão de Investimentos (DB, Engine, API, Cotações e Web)
- **Type:** Feature
- **Priority:** Critical
- **Estimated Complexity:** XL

---

### Description
Implementar integralmente o módulo de **Gestão de Investimentos**: migration das tabelas (`assets`, `asset_prices`, `investment_transactions`, `investment_positions`), cálculo determinístico de Preço Médio Ponderado, Posição e Lucro/Prejuízo Realizado e Não Realizado no Financial Engine com `decimal.js`, repositories com prepared statements e validações Zod, serviços e endpoints REST de ativos, operações, carteira consolidada e cotações manuais, além da interface web completa de custódia, formulários de cadastro/operação e visão detalhada de desempenho individual por ativo.

---

### Technical Context
- **Módulo:** Investments / Financial Engine
- **Camada:** Persistence / Domain / Backend API / Frontend
- **Entidade/Tabela:** `assets`, `asset_prices`, `investment_transactions`, `investment_positions`
- **Endpoint/Serviço:**
  - `GET, POST, GET/:id, PUT/:id, DELETE/:id /api/v1/investments/assets`
  - `GET, POST, DELETE /api/v1/investments/transactions`
  - `GET /api/v1/investments/portfolio`
  - `POST, GET /api/v1/investments/assets/:id/prices`
- **Arquivos Envolvidos:**
  - `apps/api/src/database/migrations/003_investment_tables.sql`
  - `apps/api/src/core/financial-engine/{average-price,pnl,types}.ts`
  - `apps/api/src/modules/investments/schemas/investment.schema.ts`, `apps/api/src/modules/investments/types/index.ts`
  - `apps/api/src/modules/investments/repositories/{asset,asset-price,investment-transaction,investment-position}.repository.ts`
  - `apps/api/src/modules/investments/services/{investment,quote}.service.ts`
  - `apps/api/src/modules/investments/controllers/{investment,quote}.controller.ts`, `apps/api/src/modules/investments/routes/investment.routes.ts`
  - `apps/web/src/features/investments/pages/{InvestmentsPage,TransactionHistoryPage}.tsx`
  - `apps/web/src/features/investments/components/{PortfolioSummaryCards,PortfolioTable,AssetBadge,AssetModal,TransactionModal,UpdatePriceModal,AssetDetailDrawer,TransactionHistoryTable,PriceHistoryChart}/index.tsx`
  - `apps/web/src/features/investments/schemas/investment-form.schema.ts`, `apps/web/src/features/investments/hooks/{usePortfolio,useInvestmentMutations}.ts`, `apps/web/src/features/investments/services/investments-api.ts`

---

### Implementation Details
1. **Migration (`003_investment_tables.sql`):**
   - Criar `assets` (`ticker` único, `asset_type` `stock`/`fii`/`etf`/`bdr`/`fixed_income`/`other`), `asset_prices` (`UNIQUE(asset_id, reference_date)`, `source` `manual`/`external_api`), `investment_transactions` (`buy`/`sell`, `ON DELETE RESTRICT`) e `investment_positions`, com índices de performance.
2. **Financial Engine (`average-price.ts`, `pnl.ts`):**
   - `calculatePositionAndAveragePrice(transactions)`: ordenação cronológica; compra incorpora taxas no custo médio; venda valida saldo suficiente (erro `DomainError('INSUFFICIENT_POSITION')` se exceder custódia) e mantém preço médio inalterado (zerando se quantidade = 0).
   - `calculateRealizedPnl`, `calculateUnrealizedPnl` e `aggregatePortfolioMetrics` usando estritamente `Decimal` (`decimal.js`), distinguindo aportes de rentabilidade (RN-009, RN-010).
3. **Repositories & Zod (`modules/investments`):**
   - Schemas Zod normalizando ticker em caixa alta e validando quantidades, preços > 0, taxas >= 0 e datas ISO.
   - Repositories com prepared statements e `upsertPosition` / `upsertPrice` atômicos.
4. **Services & API REST (`/api/v1/investments`):**
   - `InvestmentService.recordTransaction`: dentro de `runTransaction`, grava operação, recalcula posição/preço médio/PnL via Financial Engine, persiste `investment_positions` e registra reflexo opcional em `cash_transactions`.
   - `InvestmentService.getPortfolio`: consolida posições com quantidade > 0 e cotação mais recente.
   - `QuoteService`: atualização manual (`source: 'manual'`, upsert na mesma data) e série histórica de cotações.
5. **Frontend Web (`features/investments`):**
   - `InvestmentsPage` com `PortfolioSummaryCards` e `PortfolioTable` (ordenação, badges, valores em BRL e layout mobile em cards expansíveis).
   - `AssetModal`, `TransactionModal` (cálculo reativo do total via `watch` e bloqueio de venda acima da custódia) e `UpdatePriceModal`.
   - `TransactionHistoryPage` e `AssetDetailDrawer` com `PriceHistoryChart` (Recharts) e exclusão de operação com recálculo automático.

---

### Acceptance Criteria
- [ ] Migration `003_investment_tables.sql` cria as tabelas, constraints (`ticker` único, `ON DELETE RESTRICT`) e índices corretamente.
- [ ] Financial Engine calcula preço médio com taxas, preserva preço médio em vendas parciais, bloqueia venda a descoberto e calcula PnL realizado/não realizado com `decimal.js`.
- [ ] Registro de operação atualiza atomicamente `investment_transactions` e `investment_positions`, e `GET /api/v1/investments/portfolio` retorna a carteira consolidada.
- [ ] Atualização manual e histórico de cotações refletem imediatamente no valor de mercado e rentabilidade da carteira.
- [ ] Interface web exibe posições, permite cadastrar ativos, registrar compras/vendas, atualizar cotações e consultar histórico e desempenho individual de cada ativo com responsividade.

---

### Dependencies
- `TASK-001`

---

### Traceability
- **PRD:** RF-011, RF-026 a RF-038, RF-050 a RF-053, RF-055, RN-002, RN-003, RN-006 a RN-010, RN-014, RN-015, RN-018, RN-021, RNF-001, RNF-003, RNF-007.
- **TechSpec:** Seções 2.1, 2.2, 2.3, 3.3, 3.4, 6.2, 7.2–7.5, 8.2, 10.2, 10.4, 11.1–11.4.
