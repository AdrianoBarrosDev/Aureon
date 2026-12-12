# Plano de Implementação: Edição de Despesas nos Cartões (e Análise de Impacto)

## Objetivo
Permitir editar despesas diretamente na tabela de extrato/fatura da página de **Cartões de Crédito** (incluindo cartões **VR**), mantendo o cartão vinculado fixo e atualizando **data, valor, descrição, categoria e observações**, com recálculo automático da fatura de competência (`invoice_month`), do saldo disponível do VR e dos gráficos.

---

## Análise de Impacto

> [!IMPORTANT]
> **O que acontece hoje se apenas chamássemos o `PUT /api/v1/finance/expenses/:id`:**
> O backend (`FinanceService.updateExpense`) atualiza os campos básicos e recria o lançamento no fluxo de caixa quando não pertence a cartão, **mas não recalcula `invoice_month` nem `due_date`**. Além disso, o `ExpenseModal` força `payment_status: 'pending'` sempre que há `credit_card_id`, o que quebraria despesas de **VR** (que são `'paid'`) ou despesas de faturas já pagas.

| Área Impactada | Impacto da Edição | Comportamento Planejado |
|---|---|---|
| **Fatura / Mês de Competência** | Alterar `expense_date` pode mudar a qual fatura a despesa pertence (conforme `closing_day` no crédito ou mês calendário no VR). | Backend recalcula `invoice_month` e `due_date` automaticamente quando `expense_date` mudar. |
| **Cartão Vinculado** | O usuário não pretende trocar o cartão da despesa após o lançamento. | O campo **Cartão** fica bloqueado (`disabled`) ao editar uma despesa de cartão. |
| **Saldo Disponível VR** | Alterar `amount_cents` ou `expense_date` (mudando o mês) altera o saldo acumulado do VR no mês atual e nos meses seguintes. | Como o saldo VR é calculado dinamicamente sobre `expenses`, a atualização reflete imediatamente no card e na projeção futura. |
| **Status de Pagamento (`payment_status`)** | Despesas de VR usam `'paid'`; despesas de fatura de crédito aberta usam `'pending'` (e `'paid'` se a fatura já foi paga). | `ExpenseModal` preserva `initialData.payment_status` na edição em cartão. |
| **Fluxo de Caixa (`cash_transactions`)** | Despesas de cartão **não** geram `cash_transactions` individuais (RN-005). | Sem impacto no fluxo de caixa (continua não gerando `cash_transactions` para despesas de cartão). |
| **Despesas Parceladas (`installment_group_id`)** | Cada parcela é um registro independente ligado por `installment_group_id`. | A edição altera **apenas a parcela selecionada** (útil para ajustar centavos/descrição de uma parcela), sem alterar as demais. |
| **Despesas Recorrentes (`recurrence_rule_id`)** | Ocorrências já materializadas são registros individuais ligados a uma regra em `recurring_rules`. | Na primeira entrega, a edição altera **apenas a ocorrência selecionada** (sem alterar a regra futura). *Se desejar edição em cascata ("esta e futuras"), podemos incluir depois.* |
| **Analytics e Dashboard** | Gráficos por categoria e gasto mensal consomem `expenses` e `credit_cards`. | `useFinanceMutations` já invalida `['credit-cards']`, `['finance']` e `['dashboard']` no `onSuccess` de `updateExpense`. |

---

## Mudanças Propostas

### Backend (`apps/api`)

#### [MODIFY] [finance.service.ts](file:///C:/Adriano/Projetos/Aureon/apps/api/src/modules/finance/services/finance.service.ts)
Atualizar `updateExpense(id, dto)` para recalcular `invoice_month` e `due_date` quando a despesa pertencer a um cartão (`existing.credit_card_id`) e houver mudança de `expense_date`:
- Buscar o cartão em `creditCardRepo.findById(existing.credit_card_id)`.
- Se `card.brand === 'vr'`: `invoice_month = effectiveDate.slice(0, 7)`, `due_date = null`.
- Se cartão de crédito comum: recalcular `invoice_month = dto.invoice_month ?? resolveInvoiceMonthForExpense(effectiveDate, card.closing_day ?? 25)` e `due_date = computeInvoiceDates(invoice_month, card.closing_day ?? 25, card.due_day ?? 5).due_date`.

---

### Frontend (`apps/web`)

#### [MODIFY] [ExpenseModal/index.tsx](file:///C:/Adriano/Projetos/Aureon/apps/web/src/features/finance/components/ExpenseModal/index.tsx)
- Desabilitar o `<Select id="expense-card">` quando `Boolean(initialData?.credit_card_id)` (mantendo o cartão fixo na edição).
- No `handleFormSubmit`, ao editar (`initialData`) uma despesa vinculada a cartão (`cardId`), preservar `initialData.payment_status` em vez de forçar `'pending'` (evitando transformar despesa VR `'paid'` em `'pending'`).

#### [MODIFY] [CreditCardsPage.tsx](file:///C:/Adriano/Projetos/Aureon/apps/web/src/features/credit-cards/pages/CreditCardsPage.tsx)
1. Extrair `updateExpense` de `useFinanceMutations()`.
2. Adicionar estado `editingExpense: Expense | null` (inicializado como `null`).
3. Na coluna **Ações** da tabela de despesas da fatura/extrato, adicionar botão de editar (`<Pencil size={14} />`, `aria-label="Editar despesa"`) ao lado do botão de excluir.
4. No `<ExpenseModal />`:
   - Passar `initialData={editingExpense}`.
   - Atualizar `isSubmitting={createExpense.isPending || updateExpense.isPending}`.
   - No `onSubmit`: se `editingExpense` estiver definido, chamar `updateExpense.mutateAsync({ id: editingExpense.id, payload })`; caso contrário, `createExpense.mutateAsync(payload)`.
   - Limpar `editingExpense` ao fechar o modal.

---

## Plano de Verificação

### Testes Automatizados
Adicionar casos de teste em `apps/api/src/modules/credit-cards/__tests__/credit-cards-api.test.ts`:
1. Editar valor (`amount_cents`) de uma despesa no cartão VR e confirmar que o saldo disponível do VR é recalculado imediatamente.
2. Editar `expense_date` de uma despesa de cartão de crédito cruzando o `closing_day` e confirmar que `invoice_month` e `due_date` são movidos para a fatura correta.
3. Editar `expense_date` de uma despesa VR para outro mês e confirmar que `invoice_month` muda para o novo mês e `payment_status` permanece `'paid'`.

Comandos para validar após implementar:
```powershell
npm test --workspace=apps/api
npm run build
```

### Verificação Manual
1. Na página **Cartões de Crédito**, clicar no ícone de lápis em uma despesa de cartão comum e de VR.
2. Alterar valor e data, salvar e verificar que a tabela, o total da fatura/mês e o saldo disponível do card atualizam imediatamente.
