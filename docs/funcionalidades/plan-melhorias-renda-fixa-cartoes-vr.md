# Plano de Melhorias — Aureon (Renda Fixa, Gráficos de Cartões e Cartão VR)

## Objetivo
Implementar três grandes melhorias no sistema Aureon:
1. **Resgate de Renda Fixa com Ajuste de Rendimento**: Permitir resgatar um investimento de renda fixa diretamente pelo modal, possibilitando editar o valor do rendimento real (para compensar variações da Selic/CDI) e enviando o valor líquido/total resgatado diretamente para o caixa (Finanças).
2. **Gráficos Analíticos na Tela de Cartões**: Adicionar dois novos cards/modais lado a lado abaixo ou junto à área da fatura, ocupando a mesma largura total do modal da fatura (2/3 para o gráfico de gastos mensais com filtros de `1M`, `6M`, `1A` e `Tudo`, e 1/3 para o gráfico de pizza por categoria de despesa).
3. **Suporte a Cartão VR (Vale Refeição)**: Permitir o cadastro de cartões com a bandeira `VR`, adaptando o formulário de cadastro (substituindo "Limite Total" por "Valor de Recarga", ocultando dias de fechamento/vencimento e exibindo "Dia de Recarga") e adaptando o lançamento de despesas na tela de Finanças (renomeando "Cartão de Crédito (opcional)" para "Cartão (opcional)" e ocultando parcelamento/status quando um cartão VR for selecionado, tratando-o sempre como à vista).

---

## 1. Tela de Investimentos — Resgate de Renda Fixa para o Caixa

### 1.1. Backend (`apps/api`)
- **Migration (opcional/recomendada)**:
  - Adicionar status `redeemed` (ou `active` | `redeemed`), `redeemed_at` e `redeemed_amount_cents` na tabela de `fixed_income_investments` (ou registrar como transação de resgate), para manter o histórico em vez de apenas deletar o registro.
- **Endpoint de Resgate**:
  - `POST /api/investments/fixed-income/:id/redeem`
  - **Payload**:
    - `yield_cents` (ou `total_amount_cents`): valor do rendimento editado pelo usuário (ou valor total final a resgatar).
    - `redeem_date`: data do resgate (padrão: data atual).
  - **Regra de Negócio (`FixedIncomeService`)**:
    1. Buscar o investimento de renda fixa pelo `id` e validar que está ativo.
    2. Calcular/validar o valor total de resgate (`principal_cents + yield_cents`).
    3. Marcar o investimento de renda fixa como resgatado (ou atualizar seu saldo para 0).
    4. Criar automaticamente uma **entrada no caixa** (`cash_transactions` / `incomes` via módulo de Finanças/CashTransactionRepository) com:
       - Tipo: entrada (`inflow` / receita de resgate).
       - Valor: `total_amount_cents`.
       - Descrição: `Resgate Renda Fixa - <Nome do Ativo>`.
       - Data: `redeem_date`.
    5. Executar tudo dentro de uma transação SQLite (`db.transaction`) para garantir atomicidade.

### 1.2. Frontend (`apps/web`)
- **`FixedIncomeModal.tsx` / `GeneralInvestmentsPage.tsx`**:
  - Adicionar botão **"Resgatar"** no modal/detalhes do investimento de Renda Fixa.
  - Ao clicar em "Resgatar", abrir um **Modal de Resgate** (`RedeemFixedIncomeModal.tsx`):
    - Exibir o **Valor Aplicado** (principal) e o **Rendimento Estimado** atual.
    - Campo editável **"Rendimento Real (R$)"** pré-preenchido com o rendimento estimado, permitindo que o usuário ajuste manualmente para bater exatamente com o valor da corretora/banco (devido a variações da Selic).
    - Exibir o **Total a Receber no Caixa** em tempo real (`Valor Aplicado + Rendimento Real`).
    - Campo de **Data do Resgate** (padrão hoje).
    - Botão **"Confirmar Resgate"** chamando `POST /api/investments/fixed-income/:id/redeem`.
  - Após sucesso, invalidar as queries de `fixed-income`, `investments` e `finance` (para atualizar o saldo do caixa imediatamente).

---

## 2. Tela de Cartões — Gráficos de Gastos Mensais e Categorias

### 2.1. Backend (`apps/api`)
- **Novo Endpoint de Analytics do Cartão**:
  - `GET /api/credit-cards/:id/analytics?range=1m|6m|1y|all`
  - **Retorno**:
    - `monthly_spending`: array de `{ month: 'YYYY-MM', total_cents: number }` agrupado por mês de competência/fatura, filtrado pelo `range` (`1m`, `6m`, `1y`, `all`).
    - `category_spending`: array de `{ category_id: string, category_name: string, total_cents: number, percentage: number }` agrupando as despesas do cartão selecionado por categoria dentro do mesmo período selecionado.

### 2.2. Frontend (`apps/web`)
- **Layout na `CreditCardsPage.tsx`**:
  - Criar uma linha/grid abaixo (ou alinhada) ao modal/card da **Fatura** com a **mesma largura total** do modal da fatura.
  - Dividir o grid em 3 colunas (`grid-cols-1 lg:grid-cols-3 gap-4`):
    - **2/3 da largura (`lg:col-span-2`) — Card/Modal "Gastos por Mês"**:
      - Botões de filtro no cabeçalho: `1 mês`, `6 meses`, `1 ano`, `Tudo`.
      - Gráfico de barras ou linha/área (usando a biblioteca de gráficos já adotada no projeto, ex: Recharts) mostrando o total gasto por mês no cartão selecionado.
      - Tooltip formatado em `R$`.
    - **1/3 da largura (`lg:col-span-1`) — Card/Modal "Gastos por Categoria"**:
      - Gráfico de pizza / rosca (PieChart / Donut) mostrando a distribuição dos gastos do cartão selecionado por categoria de despesa.
      - Legenda clara com nome da categoria, valor e percentual.

---

## 3. Nova Funcionalidade — Cartão VR (Vale Refeição)

### 3.1. Backend (`apps/api`)
- **Migration (`012_add_vr_card_support.sql` ou similar)**:
  - Atualizar a tabela `credit_cards`:
    - Permitir `'vr'` na coluna `brand` (ou adicionar `card_type TEXT CHECK(card_type IN ('credit', 'vr')) NOT NULL DEFAULT 'credit'`).
    - Tornar `closing_day` e `due_day` opcionais (`NULL` permitido para VR) e adicionar `recharge_day INTEGER CHECK(recharge_day BETWEEN 1 AND 31)`.
    - Nota: No SQLite, como `ALTER TABLE` tem limitações para alterar `CHECK` constraints, recriar a tabela `credit_cards` com segurança na migration preservando os dados existentes.
- **Schemas e Services (`credit-card.schema.ts`, `credit-card.service.ts`)**:
  - Atualizar validação Zod para aceitar `brand: 'vr'`.
  - Quando `brand === 'vr'`:
    - `limit_cents` representa o **Valor de Recarga** mensal.
    - `recharge_day` é obrigatório (1 a 31); `closing_day` e `due_day` são ignorados/nulos.
    - **Receita Mensal Recorrente ("Recarga VR")**: ao cadastrar, editar ou excluir um cartão VR, sincronizar automaticamente uma receita recorrente mensal no módulo de Finanças (`incomes`):
      - Descrição: `Recarga VR` (ou `Recarga VR - <Nome do Cartão>`).
      - Valor: `limit_cents`.
      - Recorrência: mensal, no `recharge_day`.
      - Dessa forma, o valor de recarga passa a contar como receita mensal na tela de Finanças e nas demais telas do sistema.
  - **Despesas no Cartão VR (`finance.service.ts`)**:
    - Ao criar uma despesa vinculada a um cartão `vr`:
      - Forçar pagamento **à vista** (`installment_total = 1`, sem parcelamento).
      - Não gerar fatura de crédito tradicional (ou vincular ao ciclo mensal de recarga apenas para controle de saldo do VR).
      - Descontar do saldo disponível do VR no mês vigente.

### 3.2. Frontend (`apps/web`)
- **Cadastro de Cartão (`CreditCardsPage.tsx` / Modal de Novo Cartão)**:
  - Adicionar a opção **"VR (Vale Refeição)"** no seletor de **Bandeira** (`brand`).
  - Comportamento dinâmico ao selecionar `VR`:
    - O label do campo **"Limite Total"** muda para **"Valor de Recarga"**.
    - Os campos **"Dia de Fechamento"** e **"Dia de Vencimento"** somem.
    - Aparece o campo **"Dia de Recarga"** (1 a 31).
- **Tela de Finanças — Lançamento de Despesa (`FinancePage.tsx` / Modal de Nova Despesa)**:
  - Renomear o campo **"Cartão de Crédito (opcional)"** para **"Cartão (opcional)"**.
  - Ao selecionar um cartão:
    - Se for **Cartão de Crédito** (`visa`, `mastercard`, `elo`, `amex`, `other`): manter exatamente o comportamento atual (parcelamento `1x..12x`, status de pagamento, etc.).
    - Se for **Cartão VR** (`vr`): ocultar as opções de parcelamento (`1x`, etc.), status de pagamento e campos específicos de fatura de crédito; o lançamento será sempre **à vista**.

---

## Ordem de Execução Sugerida
1. **Backend — Renda Fixa**: Endpoint de resgate + integração com caixa + testes.
2. **Frontend — Renda Fixa**: Botão Resgatar + Modal com edição de rendimento.
3. **Backend — Cartão VR**: Migration + atualização de schemas/services de cartões e finanças + testes.
4. **Frontend — Cartão VR**: Formulário dinâmico de cartão + adaptação do formulário de despesa em Finanças.
5. **Backend — Analytics de Cartões**: Endpoint de gastos mensais e por categoria.
6. **Frontend — Analytics de Cartões**: Grid 2/3 + 1/3 com gráfico mensal (filtros 1M, 6M, 1A, Tudo) e gráfico de pizza por categoria.
