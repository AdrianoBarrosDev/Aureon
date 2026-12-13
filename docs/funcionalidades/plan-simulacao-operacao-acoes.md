# Plano de Implementação: Simulação em Tempo Real no Modal de Nova Operação (Ações)

## Goal Description

Ao clicar em **"+ Nova Operação"** na tela de **Ações** (`InvestmentsPage`), o modal atual (`TransactionModal`) exibe apenas o formulário de registro com uma prévia simples do total da operação.

O objetivo desta alteração é evoluir o `TransactionModal` para um layout de duas colunas (formulário à esquerda e painel de simulação em tempo real à direita), baseado na **Versão 1 · Lateral** do mock (`mock.html`) e adaptado integralmente ao design system do Aureon (`theme.ts`, `modal-styles.ts`, `styled-components`, `lucide-react` e `decimal.js`). Dessa forma, o usuário poderá simular o impacto de compras e vendas (novo preço médio, total investido, quantidade final, variação do PM, fluxo de caixa e resultado realizado) em tempo real antes de confirmar ou cancelar a operação.

---

## User Review Required

> [!IMPORTANT]
> **Comportamento do botão "Confirmar Operação":**
> No `mock.html`, o botão exibia apenas um aviso de simulação concluída sem persistir dados. No sistema real, **Confirmar Operação** continuará enviando e registrando a operação na API (`onSubmit`), enquanto **Cancelar** / **X** / clique fora permitem usar o modal apenas para simular sem alterar a carteira.

> [!NOTE]
> **Escopo do Layout:**
> Seguindo sua solicitação (*"abrir um modal com as informações na direita"*), implementaremos apenas o layout lateral (2 colunas no desktop e empilhado verticalmente no mobile), sem o seletor de layout presente no mock.

---

## Proposed Changes

### 1. Lógica Pura de Simulação (`apps/web/src/features/investments/utils/`)

#### [NEW] [simulate-transaction.ts](../../apps/web/src/features/investments/utils/simulate-transaction.ts)

Criar função pura `simulateInvestmentTransaction` utilizando `decimal.js`, espelhando exatamente as regras do motor financeiro do backend ([average-price.ts](../../apps/api/src/core/financial-engine/average-price.ts)):

- **Entradas:**
  - `position`: posição atual do ativo selecionado (`PortfolioItem | undefined` → `oldQty`, `oldAvgPriceCents`, `oldTotalCostCents`)
  - `transactionType`: `'buy' | 'sell'`
  - `quantity`: número (`>= 0`)
  - `unitPriceCents`: número inteiro em centavos (`>= 0`)
  - `feesCents`: número inteiro em centavos (`>= 0`)
- **Cálculos:**
  - `grossCents = qty * unitPriceCents` (valor da operação sem taxas)
  - **Compra (`buy`):**
    - `finalQty = oldQty + qty`
    - `purchaseCostCents = grossCents + feesCents`
    - `investedCents = oldTotalCostCents + purchaseCostCents`
    - `newAvgPriceCents = finalQty > 0 ? investedCents / finalQty : 0`
    - `cashFlowCents = purchaseCostCents` (Saída de caixa)
    - `realizedPnlCents = 0`
    - `pmVariationCents = newAvgPriceCents - oldAvgPriceCents`
  - **Venda (`sell`):**
    - Validação de custódia: se `qty > oldQty`, retorna `isInvalidQuantity: true` (exibindo `"Quantidade inválida"` e o alerta no painel de simulação).
    - `finalQty = oldQty - qty`
    - `saleProceedsCents = grossCents - feesCents`
    - `costBasisSoldCents = qty * oldAvgPriceCents`
    - `realizedPnlCents = saleProceedsCents - costBasisSoldCents`
    - `newAvgPriceCents = finalQty > 0 ? oldAvgPriceCents : 0`
    - `investedCents = finalQty > 0 ? finalQty * oldAvgPriceCents : 0`
    - `cashFlowCents = Math.max(0, saleProceedsCents)` (Entrada de caixa líquida)
    - `pmVariationCents = newAvgPriceCents - oldAvgPriceCents`

---

### 2. Painel de Simulação em Tempo Real (`apps/web/src/features/investments/components/TransactionModal/`)

#### [NEW] [TransactionSimulationPanel.tsx](../../apps/web/src/features/investments/components/TransactionModal/TransactionSimulationPanel.tsx)

Componente visual dedicado ao painel direito do modal, utilizando tokens do `theme.ts`:

- **Cabeçalho:** Título `"Simulação da carteira"` (sem badge `"EM TEMPO REAL"`).
- **Grid de 4 Métricas Principais (2x2):**
  1. **Novo Preço Médio** (card neutro padrão `surface` + `border`, valor em `textPrimary` ou `expense` quando inválido) + subtítulo contextual (`Aguardando preço unitário`, `PM aumentou`, `PM diminuiu`, `PM sem alteração` ou `PM das ações restantes`).
  2. **Total investido** (card neutro padrão `surface` + `border`, valor em `textPrimary`) + `"Posição atual"` / `"Após operação"`.
  3. **Quantidade final** + `"Ações na carteira"`.
  4. **Valor da operação** + `"Sem taxas"`.
- **Lista de Detalhes:**
  - `PM atual`
  - `Variação do PM` (cor verde `theme.colors.income` quando reduz PM na compra; vermelha `theme.colors.expense` quando aumenta PM na compra)
  - `Quantidade atual`
  - `Nova quantidade`
  - `Taxas da operação`
  - `Saída de caixa` / `Entrada de caixa` (dinâmico conforme compra/venda, com indicação visual caso o checkbox de fluxo de caixa esteja desmarcado)
  - `Resultado realizado` (verde `theme.colors.income` se `>= 0`, vermelho `theme.colors.expense` se `< 0`)
- **Nota Explicativa:** Texto contextual explicando a regra aplicada para compra, venda ou erro de quantidade excedente.

---

### 3. Atualização do Modal de Operação (`TransactionModal`)

#### [MODIFY] [index.tsx](../../apps/web/src/features/investments/components/TransactionModal/index.tsx)

- Substituir o `ModalCard` padrão (`max-width: 480px`) por um `SimulationModalCard` local (`max-width: 920px`, `max-height: 92vh`, `display: flex; flex-direction: column; overflow: hidden`) mantendo `ModalBackdrop`, `ModalHeader`, `ModalTitle`, `CloseButton`, `Form` e `ModalFooter` do sistema.
- Estruturar o corpo do formulário em grid de 2 colunas:
  - Desktop (`>= 768px`): `grid-template-columns: 1.05fr 0.95fr; gap: 20px; align-items: start; overflow-y: auto;`
  - Mobile (`theme.media.mobile`): `grid-template-columns: 1fr;` (formulário em cima, simulação abaixo).
- Manter os campos existentes conectados ao `react-hook-form` + `zodResolver(transactionFormSchema)`:
  - Ativo (`asset_id`)
  - Tipo de Operação (`transaction_type`: Compra / Venda)
  - Quantidade (`quantity`)
  - Preço Unitário (`unit_price`)
  - Taxas / Corretagem (`fees`)
  - Data da Operação (`transaction_date`)
  - Observações (`notes`)
  - Box de valor total da operação + checkbox `record_cash_transaction`
- Passar os valores observados (`watch`) + `selectedPosition` para `simulateInvestmentTransaction` via `useMemo` e renderizar `<TransactionSimulationPanel />` na coluna da direita.
- Manter suporte ao fechamento por `Escape`, clique no backdrop e botão `Cancelar`.

> [!NOTE]
> `InvestmentsPage.tsx` já passa `positions={portfolio?.positions ?? []}` para o `TransactionModal`, portanto não precisa de alterações estruturais.

---

### 4. Preservação dos Dados de Preço sem Preço Unitário Informado

Enquanto o usuário ainda não informar um **Preço Unitário** maior que zero (e, para impactos financeiros, **Quantidade** maior que zero):

- `simulateInvestmentTransaction` expõe `hasUnitPrice: boolean` e mantém inalterados todos os valores ligados ao preço: `newAvgPriceCents = oldAvgPriceCents`, `investedCents = oldTotalCostCents`, `pmVariationCents = 0`, `pmDirection = 'unchanged'`, `grossCents = 0`, `operationTotalCents = 0`, `cashFlowCents = 0` e `realizedPnlCents = 0`.
- Campos independentes do preço (`finalQty`, `oldQty`, `feesCents` e validação `isInvalidQuantity` na venda) continuam atualizando normalmente conforme a quantidade e as taxas digitadas.
- `TransactionSimulationPanel` exibe `"Aguardando preço unitário"` como hint do Novo PM e orienta o usuário a informar o preço unitário para simular o impacto financeiro.

---

## Verification Plan

### Automated Verification
- Executar typecheck e build do frontend e do workspace:
  ```bash
  npm run typecheck
  npm run build --workspace=@aureon/web
  npm run lint
  ```

### Manual Verification
1. Acessar a tela **Ações** (`/stocks`) e clicar em **"+ Nova Operação"** (e também testar clicando em nova operação diretamente a partir de uma linha da tabela de posições).
2. Verificar se o modal abre com o formulário à esquerda e o painel **"Simulação da carteira · EM TEMPO REAL"** à direita, seguindo as cores, tipografia e bordas do Aureon.
3. **Cenário de Compra:** Selecionar um ativo com posição existente, preencher quantidade, preço unitário e taxas e confirmar que Novo PM, Total Investido, Quantidade Final, Variação do PM e Saída de Caixa atualizam instantaneamente a cada digitação.
4. **Cenário de Compra de Ativo Novo (sem custódia):** Verificar que `PM atual` inicia em `R$ 0,00`, `Quantidade atual` em `0` e o Novo PM reflete `(quantidade * preço + taxas) / quantidade`.
5. **Cenário de Venda Válida:** Alternar para `Venda`, informar quantidade `<= saldo` e confirmar que o PM é preservado (ou zerado na venda total), `Entrada de caixa` exibe o líquido (`bruto - taxas`) e `Resultado realizado` calcula `(preço - PM atual) * quantidade - taxas`.
6. **Cenário de Venda Inválida:** Informar quantidade maior que o saldo em custódia e confirmar que o painel exibe `"Quantidade inválida"` e o botão `"Confirmar Operação"` permanece desabilitado.
7. **Responsividade:** Redimensionar para largura mobile (`< 768px`) e verificar que o painel de simulação empilha abaixo do formulário sem quebra de layout ou overflow horizontal.
