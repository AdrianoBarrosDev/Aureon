# Plano de Implementação: Melhorias Gerais, Recorrência Performática e Nova Tela de Investimentos

## Descrição do Objetivo
Consolidar um conjunto de melhorias de UX, consistência financeira e novas funcionalidades no **Aureon**, abrangendo:
1. **Layout global**: aumentar a largura útil das telas e padronizar o padding em todas as páginas.
2. **Dashboard**: impedir que receitas futuras (`received_date > hoje`) entrem no Saldo em Conta e Patrimônio Total; remover o filtro redundante `"ANO"` (mantendo `"1A"`); corrigir a Evolução Patrimonial para refletir a data real das transações em vez do dia de criação/visita.
3. **Finanças**: adicionar atalhos rápidos `"Receitas"` e `"Despesas"` no cabeçalho de `"Movimentações"`; implementar **recorrência performática** (sem gerar linhas infinitas no banco) com opção de excluir todas as recorrências; e permitir **editar a data** das operações na tela de Histórico de Investimentos.
4. **Cartões de Crédito**: atualizar automaticamente a página, faturas e KPIs ao lançar/excluir uma despesa no cartão (sem alterar a lógica atual de recorrência/parcelas no cartão).
5. **Ações (atual tela de Investimentos)**: renomear na navbar para `"Ações"` com novo ícone; permitir deletar ativos; tornar automático o débito/crédito no `"Caixa"` ao registrar operações.
6. **Nova tela "Investimentos"**: manter o nome e ícone atuais na navbar para uma visão consolidada contendo KPIs gerais, botão `"Novo Investimento"` (Renda Fixa com cálculo diário em **dias úteis**), tabela de `"Renda Fixa"` e, logo abaixo, `"Posições em Custódia"`.

---

## Revisão Necessária do Usuário

> [!IMPORTANT]
> **1. Arquitetura da Recorrência Performática (Sem linhas infinitas no banco)**
> Em vez de pré-gerar dezenas/centenas de linhas futuras no SQLite ao criar uma receita ou despesa recorrente, usaremos **Regras de Recorrência + Materialização Preguiçosa por Mês (Lazy Materialization)**:
> - Ao criar uma receita/despesa com recorrência (`monthly` ou `yearly`), salvamos **1 regra** em `recurring_rules` e materializamos **apenas a 1ª ocorrência** do mês inicial.
> - Toda vez que o usuário abre/consulta um mês (seja no Financeiro ou Dashboard), o backend executa `ensureRecurrencesForMonth(year, month)` e cria **somente naquele mês** as ocorrências devidas (protegido por `UNIQUE(recurrence_rule_id, occurrence_month)`).
> - Se o usuário excluir **apenas 1 ocorrência**, gravamos `(rule_id, occurrence_month)` em `recurring_exclusions` para que aquele mês não seja recriado ao recarregar a página.
> - Se o usuário clicar em **"Excluir todas as recorrências"**, removemos a regra e todas as ocorrências vinculadas (e seus `cash_transactions`).
> - **Cartões de crédito não serão alterados**, preservando integralmente o comportamento atual de parcelas/recorrência no cartão.

> [!WARNING]
> **2. Exclusão de Ativos com Operações Registradas**
> Hoje o banco bloqueia (`ON DELETE RESTRICT`) a exclusão de um ativo que já possua operações (`investment_transactions`) ou proventos (`dividends`). No plano abaixo, propomos permitir a exclusão completa em cascata (após confirmação explícita no modal) removendo o ativo, suas operações, proventos e lançamentos de caixa vinculados.

---

## Perguntas em Aberto

> [!NOTE]
> 1. **Taxa CDI padrão para Renda Fixa:** Como o Aureon funciona offline/local-first, deseja ter um campo editável para a **taxa CDI anual de referência** (ex.: `14,15% a.a.`) na própria tela de Investimentos/Ajustes para o cálculo dos rendimentos em dias úteis?
> 2. **Rotas de Navegação:** Podemos deixar a nova tela geral `"Investimentos"` na rota `/investments` e mover a tela `"Ações"` para `/stocks` (com `/stocks/transactions` para o histórico)?

---

## Mudanças Propostas

### 1. Layout Global (Largura e Padding Uniformes)

#### [MODIFY] AppLayout.tsx (`apps/web/src/layouts/AppLayout.tsx`)
- Aumentar `max-width` de `TopBar` e `Content` de `1380px` para `1680px` (ou `100%` em monitores ultrawide com limite confortável).
- Padronizar `padding` de `Content` para `theme.spacing.md` (`16px`) em desktop/tablet/mobile (mantendo `padding-bottom: calc(84px + env(safe-area-inset-bottom))` apenas no mobile por conta da `MobileNavigation`).
- Ajustar `TopBar` para usar o mesmo padding horizontal (`padding: theme.spacing.md theme.spacing.md 0`).
- Verificar que todas as páginas (`DashboardPage`, `FinancePage`, `CreditCardsPage`, `InvestmentsPage`, `TransactionHistoryPage`, `DividendsPage`, `BackupSettingsPage`) continuam usando apenas `PageWrapper` sem margens/paddings extras divergentes.

---

### 2. Dashboard (Receitas Futuras, Filtro 1A/ANO e Evolução por Data Real)

#### [MODIFY] cash-flow.ts (`apps/api/src/core/financial-engine/cash-flow.ts`) & finance.service.ts (`apps/api/src/modules/finance/services/finance.service.ts`)
- Em `FinanceService.getSummary(year, month, referenceDate = today)`:
  - Filtrar `allIncomes` com `received_date <= today` antes de calcular `calculateAvailableCash` (garantindo que receitas futuras não entrem em **Saldo em Conta**, **Patrimônio Total** nem **Caixa Disponível** na alocação).
  - Filtrar `paidExpenses` com `expense_date <= today` e `cash_transactions` (`deposits`/`withdrawals`) com `transaction_date <= today`.
  - No cálculo de `monthly_operational` (`Receitas Recebidas`), filtrar receitas efetivadas até `today` (`received_date <= today`) para que receitas futuras do próprio mês não apareçam como já recebidas.

#### [MODIFY] PeriodFilterButtons (`apps/web/src/features/dashboard/components/PeriodFilterButtons/index.tsx`)
- Remover `{ value: 'current_year', label: 'ANO' }` de `PERIOD_OPTIONS`, mantendo `30D`, `3M`, `6M`, `1A` (`12m`) e `TUDO` (`all`).

#### [MODIFY] dashboard.service.ts (`apps/api/src/modules/dashboard/services/dashboard.service.ts`)
- Corrigir `DashboardService.getEvolution(period, referenceDate)` para **não depender apenas dos dias em que o usuário abriu o sistema** (`patrimonial_snapshots` criados com `referenceDate = today`):
  - Reconstruir a série diária no intervalo `[startDate .. referenceDate]` (até `today`) usando as **datas reais** dos eventos:
    - `income.received_date`
    - `expenses.expense_date` (quando `payment_status === 'paid'`)
    - `cash_transactions.transaction_date`
    - `investment_transactions.transaction_date` e `asset_prices.reference_date`
    - Rendimentos acumulados de Renda Fixa por dia útil.
  - Garantir que lançamentos retroativos atualizem imediatamente os pontos históricos daquela data e que lançamentos futuros (`> today`) não entrem na curva atual.

---

### 3. Finanças: Filtros Rápidos e Recorrência Performática

#### [MODIFY] FinancePage.tsx (`apps/web/src/features/finance/pages/FinancePage.tsx`) & useFinance.ts (`apps/web/src/features/finance/hooks/useFinance.ts`)
- Adicionar estado `typeFilter: 'all' | 'income' | 'expense'`.
- Passar na prop `actions` do `<Card title="Movimentações" subtitle="Receitas e despesas filtradas por período">` dois botões alinhados à direita: **Receitas** e **Despesas** (estilo toggle/pill seguindo o design do sistema; clicar alterna o filtro e clicar novamente no ativo volta para `'all'`).

#### [NEW] 008_recurring_rules.sql (`apps/api/src/database/migrations/008_recurring_rules.sql`)
```sql
CREATE TABLE IF NOT EXISTS recurring_rules (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK(kind IN ('income', 'expense')),
  description TEXT NOT NULL,
  amount_cents INTEGER NOT NULL CHECK(amount_cents > 0),
  category_id TEXT NOT NULL,
  notes TEXT,
  frequency TEXT NOT NULL CHECK(frequency IN ('monthly', 'yearly')),
  day_of_month INTEGER NOT NULL CHECK(day_of_month BETWEEN 1 AND 31),
  start_date TEXT NOT NULL,
  end_date TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS recurring_exclusions (
  rule_id TEXT NOT NULL,
  occurrence_month TEXT NOT NULL,
  PRIMARY KEY (rule_id, occurrence_month),
  FOREIGN KEY (rule_id) REFERENCES recurring_rules(id) ON DELETE CASCADE
);

ALTER TABLE income ADD COLUMN recurrence_rule_id TEXT REFERENCES recurring_rules(id) ON DELETE SET NULL;
ALTER TABLE income ADD COLUMN occurrence_month TEXT;

ALTER TABLE expenses ADD COLUMN recurrence_rule_id TEXT REFERENCES recurring_rules(id) ON DELETE SET NULL;
ALTER TABLE expenses ADD COLUMN occurrence_month TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_income_recurrence_month
  ON income(recurrence_rule_id, occurrence_month) WHERE recurrence_rule_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_expenses_recurrence_month
  ON expenses(recurrence_rule_id, occurrence_month) WHERE recurrence_rule_id IS NOT NULL;
```

#### [MODIFY] finance.service.ts, repositories & routes (`apps/api/src/modules/finance/`)
- Criar `RecurringRuleRepository` e método `FinanceService.ensureRecurrencesForMonth(year, month)`:
  - Chamado automaticamente ao listar receitas/despesas de um período (`listIncomes`, `listExpenses`, `getSummary`).
  - Busca regras ativas (`is_active = 1`) cuja `start_date <= endOfTargetMonth` e (para `yearly`) cujo mês de `start_date` coincide com `month`.
  - Verifica meses já existentes ou em `recurring_exclusions` e insere via `INSERT OR IGNORE` apenas as ocorrências faltantes do mês consultado, ajustando o dia com `clampDayInMonth`.
  - Se a data materializada for `<= today`, cria o respectivo `cash_transaction` (para despesas pagas / receitas recebidas).
- Atualizar `DELETE /api/v1/finance/incomes/:id` e `DELETE /api/v1/finance/expenses/:id` para aceitar query `?scope=single|all`:
  - `single` (padrão): exclui apenas o item e, se tiver `recurrence_rule_id`, registra `(rule_id, occurrence_month)` em `recurring_exclusions`.
  - `all`: exclui a regra em `recurring_rules`, todas as ocorrências com aquele `recurrence_rule_id` e seus respectivos `cash_transactions`.
- **Não alterar** o fluxo de `credit_card_id` / `installment_group_id` em `createExpense`.

#### [MODIFY] DeleteConfirmModal (`apps/web/src/features/finance/components/DeleteConfirmModal/index.tsx`)
- Quando o item possuir recorrência (`recurrence !== 'none' || Boolean(recurrence_rule_id)`), exibir os botões:
  - **Cancelar**
  - **Excluir apenas esta** (`scope: 'single'`)
  - **Excluir todas as recorrências** (`scope: 'all'`, variante `danger`)

---

### 4. Cartões de Crédito (Atualização Automática)

#### [MODIFY] useFinanceMutations.ts (`apps/web/src/features/finance/hooks/useFinanceMutations.ts`)
- No helper `invalidateFinance`, além de `financeQueryKeys.all` (`['finance']`), invalidar também:
  - `['credit-cards']` (`CREDIT_CARDS_KEYS.all`)
  - `['dashboard']`
- Isso garante que criar, editar ou excluir uma despesa na `CreditCardsPage` atualize imediatamente a fatura, os limites/totais do cartão e os alertas.

---

### 5. Ações (Atual Tela de Investimentos) & Histórico

#### [MODIFY] AppLayout.tsx, MobileNavigation & routes (`apps/web/src/`)
- Renomear o item atual de investimentos para **`Ações`** com novo ícone (ex: `CandlestickChart` ou `Briefcase` de `lucide-react`) na rota `/stocks` (e histórico em `/stocks/transactions`).

#### [MODIFY] PortfolioTable / AssetDetailDrawer & investment.service.ts
- **Deletar ativo:**
  - Adicionar botão de exclusão (ícone `Trash2`) no `AssetDetailDrawer` (e/ou na linha de ações da `PortfolioTable`) com modal de confirmação.
  - No backend (`InvestmentService.deleteAsset`), suportar exclusão em cascata dentro de `runTransaction` quando o usuário confirmar (removendo `cash_transactions` vinculadas às operações/proventos, `dividends`, `investment_transactions` e o `asset`).
- **Saída automática do Caixa:**
  - Alterar o valor padrão de `record_cash_transaction` para `true` no schema `investment.schema.ts` e no `TransactionModal/index.tsx`.
  - Garantir que `useInvestmentMutations.ts` também invalide `['dashboard']` além de `['investments']` e `['finance']`.

#### [MODIFY] TransactionHistoryTable, investment.routes.ts & investment.service.ts
- **Editar data no Histórico:**
  - **Backend:** Adicionar `PATCH /api/v1/investments/transactions/:id` recebendo `{ transaction_date }`. O `InvestmentService` atualiza a data, recalcula posições cronologicamente via `calculatePositionAndAveragePrice` (validando que não gera saldo negativo) e atualiza a data na `cash_transactions` vinculada (`reference_type = 'investment'`).
  - **Frontend:** Em `TransactionHistoryTable`, adicionar botão com ícone `Pencil` ao lado do botão `Trash2`, abrindo modal compacto de edição de data seguindo o design system do Aureon.

---

### 6. Nova Tela "Investimentos" (Renda Fixa + Custódia)

#### [NEW] 009_fixed_income_tables.sql (`apps/api/src/database/migrations/009_fixed_income_tables.sql`)
- Tabela `fixed_income_investments`:
  - `id`, `name`, `institution`, `product_type` (`cdb`, `lci_lca`, `tesouro`, `other`), `indexer` (`cdi`, `selic`, `ipca`, `prefixado`), `rate_value` (ex: `100` para 100% CDI ou `12.5` para 12,5% a.a.), `principal_cents`, `application_date`, `maturity_date`, `notes`, `status` (`active`, `redeemed`), `created_at`, `updated_at`.

#### [NEW] business-days.ts (`apps/api/src/core/financial-engine/business-days.ts`) & fixed-income.ts
- Implementar verificador de **dia útil brasileiro** (`isBusinessDay(date)`):
  - Exclui sábados e domingos.
  - Exclui feriados nacionais fixos (01/01, 21/04, 01/05, 07/09, 12/10, 02/11, 15/11, 20/11, 25/12) e móveis (Carnaval, Sexta-Feira Santa, Corpus Christi calculados a partir da Páscoa).
- Implementar cálculo de rendimento diário composto sobre os dias úteis decorridos entre `application_date` e `min(today, maturity_date)` usando base 252 dias úteis:
  - $\text{fator\_diario} = (1 + \text{taxa\_anual\_referencia})^{1/252} - 1$
  - Para indexados ao CDI/Selic: $\text{fator\_aplicado} = \text{fator\_diario} \times (\text{rate\_value} / 100)$.
- Ao criar investimento de renda fixa, gerar automaticamente `cash_transactions` (`investment_deposit`) para deduzir do **Caixa**.

#### [NEW] GeneralInvestmentsPage (`apps/web/src/features/investments/pages/GeneralInvestmentsPage.tsx`) & FixedIncomeModal
- Rota `/investments`, mantendo o nome `"Investimentos"` e o ícone `TrendingUp` na navbar.
- Estrutura visual idêntica à tela de `"Ações"`:
  1. `PageHeader` com título `"Investimentos"` e botão **"Novo Investimento"** (mesmo estilo de `"Nova Operação"`), abrindo o `FixedIncomeModal` (cadastro de CDB, CDI, LCI/LCA, Tesouro, Prefixado).
  2. **KPI Cards** consolidando Total Investido, Total em Renda Fixa, Total em Ações e Rendimento Total.
  3. **Seção 1 — "Renda Fixa"**: Card/Tabela listando os ativos de renda fixa com valor aplicado, taxa, dias úteis, rendimento acumulado e valor atual.
  4. **Seção 2 (abaixo) — "Posições em Custódia"**: Reutilizando o `PortfolioTable` da tela de Ações.

---

## Plano de Verificação

### Testes Automatizados
- Executar `npm test --workspaces --if-present` (Vitest no `apps/api`) cobrindo:
  - Testes unitários de `business-days.ts` (fins de semana, feriados móveis/fixos e cálculo de 252 dias úteis).
  - Testes unitários/integração de `recurring_rules` (`ensureRecurrencesForMonth`, exclusão `single` com `recurring_exclusions` e exclusão `all`).
  - Testes de `cash-flow.ts` e `patrimony.ts` garantindo exclusão de receitas futuras (`> today`) e evolução por data real.
- Executar `npm run typecheck` e `npm run build` na raiz do monorepo.

### Verificação Manual
1. **Layout:** Conferir que todas as telas ocupam a largura ampliada com padding uniforme.
2. **Dashboard:** Lançar receita futura e verificar que não altera Saldo em Conta nem Patrimônio Total; confirmar remoção de `"ANO"`; lançar receita retroativa e verificar o ponto no gráfico na data real.
3. **Finanças:** Testar atalhos `"Receitas"` e `"Despesas"` em `"Movimentações"`; criar receita/despesa mensal, avançar para o próximo mês, confirmar materialização e testar `"Excluir todas as recorrências"`.
4. **Cartões:** Lançar despesa no cartão e validar atualização imediata sem F5.
5. **Ações & Investimentos:** Testar exclusão de ativo, edição de data no histórico (botão lápis), débito automático do Caixa e cadastro de CDB/CDI na nova tela `"Investimentos"` com exibição de Renda Fixa acima de Posições em Custódia.
