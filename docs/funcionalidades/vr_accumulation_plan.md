# Plano de Implementação: Acúmulo Automático de Saldo VR entre Meses

## Objetivo
Permitir que cartões com bandeira **VR (Vale Refeição)** funcionem como uma carteira de benefício cumulativa entre meses — somando automaticamente o saldo não utilizado de meses anteriores às novas recargas mensais — além de suportar um **saldo inicial/acumulado anterior** para que o usuário possa registrar o saldo real já existente na conta (ex.: R$ 1.543,06).

---

## Decisões de Arquitetura (Revisão do Usuário)

> [!IMPORTANT]
> **Como o saldo acumulado do VR será calculado:**
> Em vez de criar uma tabela separada de "fechamento mensal", o saldo disponível do VR será calculado de forma dinâmica e determinística a partir do histórico real de entradas (`income`) e saídas (`expenses`) vinculadas ao cartão:
>
> $$\text{Saldo Disponível VR} = \text{initial\_balance\_cents} + \sum \text{Recargas VR recebidas} - \sum \text{Gastos no VR}$$
>
> **Vantagens:**
> - Se você editar ou excluir uma despesa de um mês passado, o saldo atual é recalculado automaticamente sem precisar reprocessar fechamentos.
> - Para o mês atual, apenas recargas com `received_date <= referenceDate` entram no saldo disponível (ou seja, se a recarga é dia 30 e hoje é dia 11, o crédito do dia 30 só entra no saldo quando chegar o dia 30).
> - Para meses futuros na navegação de detalhes, o cálculo projeta as recargas agendadas até aquele mês.

> [!NOTE]
> **Sobre o saldo inicial (`initial_balance_cents`) no Fluxo de Caixa geral:**
> O campo `initial_balance_cents` no cartão VR controla exclusivamente o saldo da carteira VR na tela de Cartões. Caso o usuário também queira refletir um saldo anterior no saldo geral de caixa (Finanças/Dashboard), isso continua podendo ser feito via uma receita avulsa em Finanças, sem duplicar no cartão VR.

---

> [!NOTE]
> **Regras confirmadas pelo usuário:**
> 1. **Recarga na data configurada:** No mês corrente, uma recarga só entra no saldo disponível quando `received_date <= referenceDate` (ou seja, no dia cadastrado em `recharge_day`, como dia 30/12).
> 2. **Saldo negativo como alerta:** Para cartões VR, `available_limit_cents` **não** será travado em `0` — caso os gastos ultrapassem o saldo disponível, o valor negativo será exibido com destaque visual de alerta (aviso ao usuário).
> 3. **Saldo Inicial no cadastro/edição:** O `CreditCardModal` terá o campo **Saldo Inicial / Acumulado (R$)** ao selecionar a bandeira VR.

---

## Mudanças Propostas

### Banco de Dados (Migrations)

#### [NEW] [015_add_vr_initial_balance.sql](file:///C:/Adriano/Projetos/Aureon/apps/api/src/database/migrations/015_add_vr_initial_balance.sql)
Adicionar a coluna `initial_balance_cents` na tabela `credit_cards` para armazenar o saldo pré-existente/acumulado anterior do VR.

```sql
-- Migration: 015_add_vr_initial_balance.sql
-- Description: Adiciona saldo inicial/acumulado anterior para cartões VR

ALTER TABLE credit_cards
ADD COLUMN initial_balance_cents INTEGER NOT NULL DEFAULT 0 CHECK(initial_balance_cents >= 0);
```

---

### Backend (`apps/api`)

#### [MODIFY] [types/index.ts](file:///C:/Adriano/Projetos/Aureon/apps/api/src/modules/credit-cards/types/index.ts)
Incluir `initial_balance_cents: number` na interface `CreditCard`.

#### [MODIFY] [credit-card.schema.ts](file:///C:/Adriano/Projetos/Aureon/apps/api/src/modules/credit-cards/schemas/credit-card.schema.ts)
Adicionar validação opcional para `initial_balance_cents` (inteiro `>= 0`, default `0`) em `baseCreditCardSchema`.

#### [MODIFY] [credit-card.repository.ts](file:///C:/Adriano/Projetos/Aureon/apps/api/src/modules/credit-cards/repositories/credit-card.repository.ts)
Atualizar `CreateCreditCardDTO`, `UpdateCreditCardDTO`, `findAll`, `findById`, `create` e `update` para ler e persistir `initial_balance_cents`.

#### [MODIFY] [invoice.repository.ts](file:///C:/Adriano/Projetos/Aureon/apps/api/src/modules/credit-cards/repositories/invoice.repository.ts)
Adicionar métodos de agregação para VR:
```ts
sumVrIncomesUpToDate(creditCardId: string, upToDate: string): number {
  const stmt = this.db.prepare(`
    SELECT COALESCE(SUM(amount_cents), 0) AS total_cents
    FROM income
    WHERE credit_card_id = ? AND received_date <= ?
  `);
  const result = stmt.get(creditCardId, upToDate) as { total_cents: number } | undefined;
  return result?.total_cents ?? 0;
}

sumVrIncomesUpToMonth(creditCardId: string, upToMonth: string): number {
  const stmt = this.db.prepare(`
    SELECT COALESCE(SUM(amount_cents), 0) AS total_cents
    FROM income
    WHERE credit_card_id = ? AND substr(received_date, 1, 7) <= ?
  `);
  const result = stmt.get(creditCardId, upToMonth) as { total_cents: number } | undefined;
  return result?.total_cents ?? 0;
}

sumVrExpensesUpToMonth(creditCardId: string, upToMonth: string): number {
  const stmt = this.db.prepare(`
    SELECT COALESCE(SUM(amount_cents), 0) AS total_cents
    FROM expenses
    WHERE credit_card_id = ? AND invoice_month <= ?
  `);
  const result = stmt.get(creditCardId, upToMonth) as { total_cents: number } | undefined;
  return result?.total_cents ?? 0;
}
```

#### [MODIFY] [credit-card.service.ts](file:///C:/Adriano/Projetos/Aureon/apps/api/src/modules/credit-cards/services/credit-card.service.ts)
Criar helper privado `computeVrAvailability(card: CreditCard, targetMonth: string, referenceDate: string)`:
- `currentMonth = referenceDate.slice(0, 7)`
- Se `targetMonth <= currentMonth`:
  - Se `targetMonth === currentMonth`, `credited = card.initial_balance_cents + sumVrIncomesUpToDate(card.id, referenceDate)`
  - Se `targetMonth < currentMonth`, `credited = card.initial_balance_cents + sumVrIncomesUpToMonth(card.id, targetMonth)`
- Se `targetMonth > currentMonth` (projeção futura):
  - `credited = card.initial_balance_cents + sumVrIncomesUpToMonth(card.id, targetMonth)`
- `spentUpToMonth = sumVrExpensesUpToMonth(card.id, targetMonth)`
- `availableLimitCents = credited - spentUpToMonth` *(permite valor negativo como aviso de excesso de gastos no VR)*
- `usedLimitCents = sumExpensesForInvoice(card.id, targetMonth)` (gastos do mês selecionado)

Aplicar esse mesmo helper tanto em `listCards` quanto em `getInvoiceDetails` (corrigindo também a divergência atual onde `getInvoiceDetails` chamava `sumPendingByCard` para VR). Além disso, em `getInvoiceDetails`, quando `card.brand === 'vr'` e `competenceMonth > currentMonth`, chamar `this.recurrenceMaterializer.ensureForRange(...)` desde o mês atual até `competenceMonth` para garantir que todas as recargas e despesas recorrentes de meses intermediários estejam materializadas mesmo se o usuário pular meses na navegação.

```mermaid
flowchart LR
  A[initial_balance_cents] --> D((Saldo VR))
  B[Recargas VR <= data/mês] --> D
  C[Gastos VR <= mês] -->|subtrai| D
  D --> E[available_limit_cents]
```

---

### Frontend (`apps/web`)

#### [MODIFY] [types/index.ts](file:///C:/Adriano/Projetos/Aureon/apps/web/src/features/credit-cards/types/index.ts)
Adicionar `initial_balance_cents: number` em `CreditCard` e `initial_balance_cents?: number` em `CreateCreditCardPayload`.

#### [MODIFY] [CreditCardModal/index.tsx](file:///C:/Adriano/Projetos/Aureon/apps/web/src/features/credit-cards/components/CreditCardModal/index.tsx)
Quando `brand === 'vr'`:
- Exibir campo opcional **"Saldo Inicial / Acumulado (R$)"** (`initial_balance_display`), preenchido com `0,00` por padrão ou com `initialData.initial_balance_cents` na edição.
- Enviar `initial_balance_cents: isVrCard ? parseBrlToCents(values.initial_balance_display || '0') : 0`.

#### [MODIFY] [CreditCardVisual/index.tsx](file:///C:/Adriano/Projetos/Aureon/apps/web/src/features/credit-cards/components/CreditCardVisual/index.tsx)
Quando `card.brand === 'vr'`:
- Exibir **Saldo disponível** (`card.available_limit_cents`) em destaque no lugar de "Fatura atual", e mostrar `Gastos no mês` (`inv.total_cents`) + `Recarga dia ${card.recharge_day ?? 1}` no rodapé (sem `FECH.` / `VENC.` nem botão de pagar fatura).
- Se `card.available_limit_cents < 0`, exibir pill de alerta (`Saldo negativo`) e destacar o valor em tom de aviso.

#### [MODIFY] [CreditCardsPage.tsx](file:///C:/Adriano/Projetos/Aureon/apps/web/src/features/credit-cards/pages/CreditCardsPage.tsx)
Quando `selectedCard.brand === 'vr'`:
- Ajustar título/subtítulo da seção de detalhes para `Extrato — ${selectedCard.name}` e exibir `Saldo disponível` (mês atual/passado) ou `Saldo projetado` (quando `selectedMonth > mês atual`): `${formatCents(invoiceDetails.available_limit_cents)} (Recarga mensal: ${formatCents(selectedCard.limit_cents)})`.
- Se `invoiceDetails.available_limit_cents < 0`, exibir banner de aviso informando que os gastos ultrapassaram o saldo disponível do VR.
- Ocultar o botão "Marcar fatura como paga" para cartões VR.

---

## Plano de Verificação

### Testes Automatizados
Adicionar casos de teste em `apps/api/src/modules/credit-cards/__tests__/credit-cards-api.test.ts`:
1. Criação de cartão VR com `initial_balance_cents` (ex.: R$ 589,11) + recarga mensal (R$ 953,95) resultando em saldo acumulado correto.
2. Acúmulo entre meses: criar VR com recarga de R$ 1.000,00, lançar gasto de R$ 300,00 no mês 1, e verificar que no mês 2 o saldo disponível passa para R$ 1.700,00 (`700 + 1000`).
3. Recarga com `recharge_day` futuro no mês corrente não é contabilizada antes da data, passando a contar a partir de `referenceDate >= received_date`.

Comandos para rodar após a implementação:
```powershell
npm test --workspace=apps/api
npm run build
```

### Verificação Manual
1. Abrir a tela de Cartões de Crédito no navegador.
2. Editar seu cartão VR, manter **Valor de Recarga** em `953,95`, **Dia de Recarga** em `30`, e preencher **Saldo Inicial / Acumulado** com `1.543,06`.
3. Confirmar que o card do VR exibe **Saldo disponível: R$ 1.543,06** e que, ao lançar uma despesa de teste, o valor é descontado do saldo disponível mantendo o histórico mensal.
