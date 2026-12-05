# TASK-005: Implementar Módulo de Dashboard e Análises (Snapshots, Engine, API e Web)

- **ID:** TASK-005
- **Title:** Implementar Módulo de Dashboard e Análises (Snapshots, Engine, API e Web)
- **Type:** Feature
- **Priority:** Critical
- **Estimated Complexity:** L

---

### Description
Implementar integralmente o módulo de **Dashboard e Análises**: migration da tabela `patrimonial_snapshots` e consolidação patrimonial no Financial Engine (`Patrimônio Total = Saldo Disponível em Caixa + Valor Atual dos Investimentos`), `DashboardService` e endpoints REST sob `/api/v1/dashboard` agregando Finanças, Investimentos e Dividendos, e interface web consolidada com KPIs (incluindo modo privacidade), gráficos Recharts de evolução patrimonial e alocação, resumo operacional do mês, próximos eventos e ativos em destaque.

---

### Technical Context
- **Módulo:** Dashboard / Core / Financial Engine
- **Camada:** Persistence / Domain / Backend API / Frontend
- **Entidade/Tabela:** `patrimonial_snapshots` (e agregação dos módulos Finance, Investments, Dividends)
- **Endpoint/Serviço:**
  - `GET /api/v1/dashboard/summary`
  - `GET /api/v1/dashboard/evolution`
  - `GET /api/v1/dashboard/events`
- **Arquivos Envolvidos:**
  - `apps/api/src/database/migrations/005_patrimony_tables.sql`
  - `apps/api/src/core/financial-engine/patrimony.ts`
  - `apps/api/src/modules/dashboard/repositories/snapshot.repository.ts`
  - `apps/api/src/modules/dashboard/services/dashboard.service.ts`
  - `apps/api/src/modules/dashboard/controllers/dashboard.controller.ts`, `apps/api/src/modules/dashboard/routes/dashboard.routes.ts`
  - `apps/web/src/features/dashboard/pages/DashboardPage.tsx`
  - `apps/web/src/features/dashboard/components/{DashboardKpiCards,KpiCard,PatrimonyEvolutionChart,AssetAllocationChart,PeriodFilterButtons,MonthlyOperationalSummary,UpcomingEventsWidget,TopAssetsWidget}/index.tsx`
  - `apps/web/src/features/dashboard/hooks/{useDashboardSummary,useDashboardEvolution}.ts`, `apps/web/src/features/dashboard/services/dashboard-api.ts`

---

### Implementation Details
1. **Migration (`005_patrimony_tables.sql`) & `SnapshotRepository`:**
   - Criar tabela `patrimonial_snapshots` (`reference_date` única, `cash_balance_cents`, `investment_value_cents`, `total_patrimony_cents`, `total_invested_cents`, `unrealized_pnl_cents`) e índice `idx_snapshots_date`.
   - Implementar `SnapshotRepository` para consulta histórica diária/mensal e gravação de snapshot do dia.
2. **Financial Engine (`core/financial-engine/patrimony.ts`):**
   - `consolidateTotalPatrimony(cashBalance, portfolioValue)` usando `decimal.js`.
   - Segregação explícita entre aporte líquido e ganho de capital (`crescimentoTotal = aporteLiquidoNoPeriodo + rentabilidadeNoPeriodo`), garantindo que transferências entre caixa e investimentos não dupliquem patrimônio (RN-003, RN-009, RN-010, RN-019).
3. **Service & API REST (`/api/v1/dashboard`):**
   - `DashboardService.getSummary`: agrega saldo de caixa, métricas da carteira, resumo operacional do mês, proventos do mês/previstos e patrimônio total.
   - `DashboardService.getEvolution(period)`: suporta `30d`, `3m`, `6m`, `12m`, `current_year`.
   - `DashboardService.getUpcomingEvents`: próximos dividendos e despesas pendentes em 30 dias.
4. **Frontend Web (`features/dashboard`):**
   - `DashboardKpiCards` + `KpiCard` com os 5 pilares (Patrimônio Total, Saldo Disponível, Total Investido, Lucro/Prejuízo da Carteira, Dividendos do Mês), ícones Lucide React e toggle de privacidade (ocultar/revelar valores persistido em `localStorage`).
   - `PatrimonyEvolutionChart` (`AreaChart` Recharts com filtros `30D`, `3M`, `6M`, `1A`, `TUDO` e linha secundária de aportes acumulados) e `AssetAllocationChart` (`PieChart` donut entre Caixa, Ações e FIIs).
   - `MonthlyOperationalSummary`, `UpcomingEventsWidget` (com contagem regressiva) e `TopAssetsWidget` integrados na `DashboardPage` responsiva.

---

### Acceptance Criteria
- [ ] Migration `005_patrimony_tables.sql` cria `patrimonial_snapshots` e o Financial Engine consolida patrimônio sem duplicidade em aportes ou transferências.
- [ ] Endpoints `/summary`, `/evolution` e `/events` retornam indicadores consistentes com os módulos de origem, inclusive em estado inicial sem dados.
- [ ] Cards KPI exibem os 5 indicadores formatados em BRL com modo privacidade funcional e persistente na sessão.
- [ ] Gráficos de evolução patrimonial e alocação respondem aos filtros de período e redimensionam sem overflow horizontal.
- [ ] Resumo mensal, próximos eventos e ativos em destaque sincronizam com os demais módulos em layout responsivo.

---

### Dependencies
- `TASK-001`
- `TASK-002`
- `TASK-003`
- `TASK-004`

---

### Traceability
- **PRD:** RF-007 a RF-016, RN-003, RN-009, RN-010, RN-019, RNF-001, RNF-002, RNF-004, RNF-007, RNF-008, Seções 3.2.5, 3.2.6.
- **TechSpec:** Seções 2.1, 6.2, 7.5, 7.6, 8.2, 11.2.
