# Plano de Implementação: Novo Design System & Módulo de Cartões de Crédito

## Descrição do Objetivo
Transformar o visual do **Aureon** de um tema escuro genérico para um layout claro, limpo e moderno inspirado na referência enviada (paleta off-white/sage claro, cards brancos com bordas suaves, sidebar verde-menta com item ativo verde-limão e destaques em verde-floresta escuro), além de implementar o **módulo completo de Cartões de Crédito** com:
- Componente visual de cartão de crédito (estilo cartão escuro da referência) no **Dashboard** e em uma **nova tela dedicada (`/cards`)**.
- Controle de despesas vinculadas ao cartão e agrupadas por fatura mensal (data de fechamento e vencimento).
- Botão rápido para **marcar fatura como paga** (ou reabrir).
- **Alertas visuais** (no cartão, no Dashboard e no sino de notificações do topo) quando uma fatura estiver próxima do vencimento ou vencida e ainda não tiver sido marcada como paga.

---

## Revisão Necessária do Usuário

> [!IMPORTANT]
> **1. UX/UI de Fluxo de Caixa vs. Gasto Comprometido no Cartão:**
> Para manter o saldo de caixa fiel à realidade **e** deixar claro que o dinheiro da fatura já foi gasto:
> - **Na compra no cartão:** a despesa é salva com `credit_card_id` e `payment_status = 'pending'`, **não** debitando do caixa na hora.
> - **Nos KPIs do Dashboard e Finanças (design simples e intuitivo):**
>   - **Saldo em Conta** mostra o dinheiro real disponível hoje + uma linha discreta logo abaixo: **`Livre após faturas: R$ X.XXX`** (Saldo em conta menos faturas em aberto).
>   - **Despesas do Mês** mostra o total gasto no mês com um micro-resumo visual: **`R$ X em conta • R$ Y no cartão`**.
> - **Nas Listas de Transações:**
>   - Compra à vista/débito: badge verde/neutro **`Pago • Conta`**.
>   - Compra no cartão (fatura aberta): badge com ícone de cartão **`💳 Nome do Cartão • Fatura Dez`** (indica que já foi gasto, mas sairá da conta apenas no vencimento).
> - **Ao marcar a fatura como paga:** o sistema marca a fatura e suas despesas como `paid` e gera **uma única saída (`outflow`)** no caixa com o valor total da fatura.

> [!NOTE]
> **2. Tema Claro vs. Alternância Claro/Escuro:**
> O plano propõe migrar o `theme.ts` padrão para o tema claro da referência (fundo `#F6F9F7`, cards `#FFFFFF`, sidebar `#EFF5F0`, verde-floresta `#133C2E`, verde-limão `#B9F36B`). Se desejar manter um botão para alternar entre tema Claro e Escuro no futuro, podemos estruturar os tokens já preparados para isso.

---

## Decisões Fechadas
- **Antecedência do alerta:** **5 dias** antes do vencimento (alerta amarelo `due_soon`), e alerta vermelho (`overdue`) a partir do vencimento sem pagamento.
- **Parcelamento no cartão:** Suportado desde esta versão. Ao lançar uma compra parcelada em `N`x no cartão, o sistema gera `N` registros vinculados ao mesmo `installment_group_id` nos respectivos meses de fatura (com `Parcela 1/N`, `2/N`, etc., ajustando eventual resto de centavos na 1ª parcela para soma exata).

---

## Arquitetura Proposta

```mermaid
flowchart LR
    subgraph Frontend ["apps/web (React + Styled Components)"]
        Theme["Theme & GlobalStyle\n(Light Sage + Forest Green + Lime)"]
        Layout["AppLayout + TopHeader\n(Sidebar + Sino de Alertas)"]
        Dash["DashboardPage\n(Grid Bento 3 colunas)"]
        CardsPage["CreditCardsPage (/cards)\n(Carrossel + Fatura + Despesas)"]
        CardWidget["CreditCardVisual\n(Card escuro + Alerta + Pagar)"]
    end

    subgraph Backend ["apps/api (Express + SQLite)"]
        Mig["007_credit_cards_tables.sql"]
        Mod["modules/credit-cards\n(Routes, Controller, Service, Repo)"]
        Exp["modules/finance\n(Expense vinculada ao cartão)"]
    end

    CardWidget --> Dash
    CardWidget --> CardsPage
    Dash --> Mod
    CardsPage --> Mod
    Mod --> Mig
    Exp --> Mig
```

---

## Mudanças Propostas

### 1. Design System, Tema e Layout Global (`apps/web`)
Atualizar a identidade visual de forma centralizada para que todas as telas existentes (`Dashboard`, `Finanças`, `Investimentos`, `Proventos`, `Ajustes`) e a nova tela (`Cartões`) adotem o novo layout.

#### [MODIFY] `apps/web/index.html`
- Importar a fonte `Plus Jakarta Sans` (ou `Inter` com pesos 400, 500, 600, 700) via Google Fonts para alcançar a tipografia geométrica limpa da referência.

#### [MODIFY] `apps/web/src/styles/theme.ts`
- Substituir a paleta escura pelos novos tokens:
  - `background`: `'#F6F9F7'` (fundo off-white esverdeado suave)
  - `surface`: `'#FFFFFF'` (cards principais)
  - `surfaceElevated`: `'#F0F5F2'` (containers internos, hovers)
  - `sidebarBg`: `'#EDF4EF'` (fundo da sidebar)
  - `border`: `'#E2EBE5'`
  - `textPrimary`: `'#112A22'` (verde-escuro quase preto, mais suave que `#000`)
  - `textSecondary`: `'#5A6E65'`
  - `textMuted`: `'#8A9C94'`
  - `primary`: `'#133C2E'` (verde-floresta escuro)
  - `primaryHover`: `'#1B513F'`
  - `accent`: `'#B9F36B'` (verde-limão para item ativo da sidebar, barras e destaques)
  - `accentSoft`: `'#E8F7D4'`
  - `income`: `'#16A34A'` / `incomeSoft`: `'rgba(22, 163, 74, 0.12)'`
  - `expense`: `'#DC2626'` / `expenseSoft`: `'rgba(220, 38, 38, 0.12)'`
  - `warning`: `'#D97706'` / `warningSoft`: `'rgba(217, 119, 6, 0.14)'`
  - `radii`: `sm: '8px'`, `md: '12px'`, `lg: '16px'`, `pill: '9999px'`
  - `shadows`: `card: '0 2px 10px rgba(17, 42, 34, 0.03)'`

#### [MODIFY] `apps/web/src/layouts/AppLayout.tsx` & `apps/web/src/layouts/MobileNavigation/index.tsx`
- **Sidebar**: Fundo `sidebarBg` (`#EDF4EF`), sem borda pesada; link ativo em formato pill arredondado com fundo `accent` (`#B9F36B`) e texto `primary` (`#133C2E`) em negrito.
- Adicionar item **"Cartões"** (`/cards`, ícone `CreditCard`) na navegação desktop e mobile.
- **Top Bar Desktop** (dentro de `MainArea` acima do `Outlet`):
  - Campo de busca rápido (opcional/visual ou filtro), botão de **Notificações / Alertas de Fatura** (sino com contador vermelho quando houver fatura vencendo ou vencida) com popover listando os alertas e link direto para pagar, além do toggle de privacidade (olho).

#### [MODIFY] Componentes Comuns e Cores Hardcoded
- `apps/web/src/components/common/Card/index.tsx`: Bordas suaves (`1px solid theme.colors.border`), `border-radius: 16px`, sombra sutil.
- `apps/web/src/components/common/Button/index.tsx`: Ajustar `primary` para texto branco sobre `#133C2E` (e variante `accent` opcional com texto escuro sobre `#B9F36B`).
- Remover/adaptar cores hexadecimais escuras hardcoded em `PatrimonyEvolutionChart`, `CashFlowChart`, `PassiveIncomeChart`, `AssetBadge` e `TransactionHistoryTable` para que o contraste fique perfeito no fundo claro.

---

### 2. Banco de Dados e Backend: Módulo de Cartões de Crédito (`apps/api`)

#### [NEW] `apps/api/src/database/migrations/007_credit_cards_tables.sql`
Criar as tabelas e colunas necessárias:
```sql
CREATE TABLE IF NOT EXISTS credit_cards (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  brand TEXT CHECK(brand IN ('visa', 'mastercard', 'elo', 'amex', 'other')) NOT NULL DEFAULT 'mastercard',
  last_four TEXT NOT NULL,
  limit_cents INTEGER NOT NULL CHECK(limit_cents > 0),
  closing_day INTEGER NOT NULL CHECK(closing_day BETWEEN 1 AND 31),
  due_day INTEGER NOT NULL CHECK(due_day BETWEEN 1 AND 31),
  color TEXT DEFAULT '#133C2E',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS credit_card_invoices (
  id TEXT PRIMARY KEY,
  credit_card_id TEXT NOT NULL,
  competence_month TEXT NOT NULL, -- formato YYYY-MM
  closing_date TEXT NOT NULL,     -- formato YYYY-MM-DD
  due_date TEXT NOT NULL,         -- formato YYYY-MM-DD
  status TEXT CHECK(status IN ('open', 'paid')) NOT NULL DEFAULT 'open',
  paid_at TEXT,
  paid_amount_cents INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(credit_card_id, competence_month),
  FOREIGN KEY (credit_card_id) REFERENCES credit_cards(id) ON DELETE CASCADE
);

ALTER TABLE expenses ADD COLUMN credit_card_id TEXT REFERENCES credit_cards(id) ON DELETE SET NULL;
ALTER TABLE expenses ADD COLUMN invoice_month TEXT; -- YYYY-MM
ALTER TABLE expenses ADD COLUMN installment_group_id TEXT;
ALTER TABLE expenses ADD COLUMN installment_number INTEGER;
ALTER TABLE expenses ADD COLUMN installment_total INTEGER;
```

#### [NEW] `apps/api/src/modules/credit-cards/`
Seguir o mesmo padrão arquitetural dos outros módulos (`routes`, `controllers`, `services`, `repositories`, `schemas`, `types`):
- **Cálculo de fatura e alertas (`CreditCardService`)**:
  - **Dia de fechamento (`closing_day`) no cadastro:** campo obrigatório (1 a 31) junto com o **Dia de vencimento (`due_day`)**.
  - **Alocação automática do mês da fatura (`invoice_month`):** ao lançar uma despesa no cartão na data `expense_date`, se `dia(expense_date) >= closing_day`, a 1ª parcela entra automaticamente na fatura do **mês seguinte**; caso contrário, entra na fatura do **mês atual** (e as demais parcelas seguem mês a mês).
  - **Cálculo da data de vencimento (`due_date`) da fatura:** se `due_day <= closing_day` (ex.: fecha dia 25 e vence dia 05), o vencimento ocorre no mês seguinte ao do fechamento; se `due_day > closing_day` (ex.: fecha dia 05 e vence dia 12), ocorre no mesmo mês.
  - Cálculo de status dinâmico de alerta por fatura:
    - `paid`: já foi marcada como paga (`status === 'paid'`).
    - `overdue`: não paga e `hoje > due_date`.
    - `due_soon`: não paga e `0 <= (due_date - hoje) <= 5 dias` (inclui "vence hoje").
    - `open`: não paga e falta mais de 5 dias (ou ainda não fechou).
- **Endpoints REST (`/api/credit-cards`)**:
  - `GET /api/credit-cards`: Lista cartões com resumo da fatura atual (valor total, limite usado, data de fechamento/vencimento, `alert_status`, `days_until_due`).
  - `GET /api/credit-cards/alerts`: Lista faturas não pagas com `alert_status` em `['overdue', 'due_soon']`.
  - `POST /api/credit-cards`, `PUT /api/credit-cards/:id`, `DELETE /api/credit-cards/:id`.
  - `GET /api/credit-cards/:id/invoices/:month`: Retorna os detalhes da fatura + lista de despesas vinculadas.
  - `POST /api/credit-cards/:id/invoices/:month/pay`: Marca fatura como paga, atualiza despesas vinculadas para `paid` e opcionalmente registra saída em `cash_transactions`.
  - `POST /api/credit-cards/:id/invoices/:month/reopen`: Reabre a fatura caso tenha sido marcada por engano.

#### [MODIFY] `apps/api/src/modules/finance/schemas/finance.schema.ts` & `apps/api/src/modules/finance/repositories/expense.repository.ts`
- Aceitar `credit_card_id` e `invoice_month` opcionais ao criar/editar despesas.

---

### 3. Frontend: Widget de Cartão, Dashboard e Tela Dedicada (`apps/web`)

#### [NEW] `apps/web/src/features/credit-cards/`
- **`CreditCardVisual`** (`components/CreditCardVisual/index.tsx`):
  - Design fiel ao cartão escuro da referência (`linear-gradient(135deg, #133C2E 0%, #1D5441 100%)`), logo/bandeira no topo esquerdo, ícone contactless (NFC) no topo direito, nome do cartão + final `•••• 1234`, valor da fatura atual em destaque, datas `FECH. DD/MM` e `VENC. DD/MM`, barra de limite utilizado e **pill de alerta** (vermelho se vencida, âmbar se vencendo em até 5 dias, verde-limão se paga).
  - Ação direta no card: botão **"Marcar como paga"** quando houver fatura em aberto/vencendo.
- **`CreditCardModal`** (`components/CreditCardModal/index.tsx`):
  - Formulário para cadastrar/editar cartão (Nome, Bandeira, 4 últimos dígitos, Limite, Dia de fechamento, Dia de vencimento, Cor).
- **`CreditCardsPage`** (`pages/CreditCardsPage.tsx` — rota `/cards`):
  - Seção superior: Lista/carrossel dos cartões cadastrados usando `CreditCardVisual` + card tracejado "+ Novo Cartão".
  - Seção de alerta destacada no topo quando o cartão selecionado tiver fatura vencendo ou vencida e não paga.
  - Seção da fatura selecionada: Seletor de mês (`< Dezembro 2026 >`), resumo (Status, Fechamento, Vencimento, Total da Fatura, Limite Disponível), botão **"Marcar fatura como paga"** / **"Reabrir fatura"** e botão **"+ Lançar despesa no cartão"**.
  - Tabela de despesas da fatura com categoria, data, descrição, valor e ações (editar/excluir).

#### [MODIFY] `apps/web/src/features/dashboard/pages/DashboardPage.tsx`
Reestruturar o grid do Dashboard para ficar próximo ao layout da referência (mantendo responsividade para tablet e mobile):
- **Banner de Alerta** no topo (quando houver faturas de cartão vencidas ou vencendo em até 5 dias e não pagas, com botão rápido para marcar como paga ou ir para `/cards`).
- **Grid Principal (3 colunas em telas largas, adaptando para 2/1 em telas menores)**:
  - **Coluna Esquerda**:
    1. `CreditCardVisual` (com setas/bolinhas caso exista mais de 1 cartão, mostrando despesas da fatura atual, vencimento e status).
    2. Barra de **Ações Rápidas** (botões circulares/quadrados em verde-menta suave: *Nova Despesa*, *Nova Receita*, *Cartões*, *Investir*).
    3. Resumo Operacional Mensal / Limite do Cartão.
  - **Coluna Central**:
    1. Linha de 3 **KPI Cards** (Patrimônio Total, Receitas do Mês, Despesas do Mês) com badges de variação.
    2. Gráfico principal (**Evolução Patrimonial / Fluxo de Caixa** com barras em verde-floresta `#133C2E` e verde-limão `#B9F36B`).
    3. **Próximos Eventos / Transações Recentes** em tabela limpa.
  - **Coluna Direita**:
    1. Gráfico de Rosca (**Alocação de Ativos / Estatísticas**) com lista de categorias e percentuais.
    2. **Top Ativos / Atividade Recente**.

#### [MODIFY] `apps/web/src/features/finance/components/ExpenseModal/index.tsx`, `TransactionItem` e `FinanceSummaryCards`
- **`ExpenseModal`**: Adicionar campo opcional **"Cartão de Crédito"** (select com os cartões cadastrados ou "Nenhum / À vista") e campo **"Parcelas"** (`1x` até `24x`, visível quando um cartão for selecionado). Exibir o mês da 1ª fatura previsto automaticamente e informar que não será debitado do caixa até o pagamento da fatura.
- **`TransactionItem`**: Exibir badge diferenciando **`Pago • Conta`** de **`💳 Cartão • Fatura MM/AA`** (ou **`Fatura Paga ✓`**) e indicação **`(2/6)`** quando parcelada.
- **`DashboardKpiCards` & `FinanceSummaryCards`**: Exibir o breakdown **`Em conta + No cartão`** nas despesas e **`Livre após faturas`** no saldo em conta.

---

## Plano de Verificação

### Testes Automatizados
- Backend (`apps/api`):
  - Criar testes unitários e de integração em `apps/api/src/modules/credit-cards/__tests__/credit-cards-api.test.ts` cobrindo:
    - Criação/edição/exclusão de cartões.
    - Associação de despesa ao mês correto da fatura conforme `closing_day`.
    - Cálculo de alertas (`overdue`, `due_soon`, `open`, `paid`).
    - Pagamento de fatura (atualização de status + geração de `cash_transaction`).
  - Executar toda a suíte: `npm test` e `npm run typecheck` na raiz.
- Frontend (`apps/web`):
  - Executar `npm run build` (que roda `tsc --noEmit && vite build`) e `npm run lint`.

### Verificação Manual
1. Subir a aplicação (`npm run dev`), navegar por todas as telas (`/`, `/finances`, `/cards`, `/investments`, `/dividends`, `/settings`) conferindo o novo tema claro, contraste de textos, gráficos e responsividade mobile.
2. Cadastrar um cartão com vencimento próximo (ex.: daqui a 3 dias), lançar despesas nele e verificar:
   - O card escuro do cartão no Dashboard e em `/cards` exibindo o valor da fatura, data de vencimento e o **alerta visual**.
   - O sino de notificações no topo indicando a fatura pendente.
   - Clicar em **"Marcar como paga"** e confirmar que o alerta desaparece, o status muda para "Paga" e o fluxo de caixa reflete o pagamento.
