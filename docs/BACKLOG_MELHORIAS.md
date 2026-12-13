# Backlog de Melhorias e Diferenciais — Aureon

> **Objetivo:** Consolidar a evolução do **Aureon** após a entrega do MVP e dos módulos de cartões de crédito, recorrência, renda fixa e VR, priorizando redução de atrito no uso diário, previsibilidade financeira, análises avançadas de investimentos e diferenciais competitivos frente ao mercado.

---

## 1. Visão Geral e Priorização

| Prioridade | Foco | Objetivo Principal |
| :--- | :--- | :--- |
| **P0 (Alta)** | Redução de atrito e aderência à vida real | Eliminar digitação repetitiva e refletir múltiplas contas/cotações |
| **P1 (Média)** | Planejamento e inteligência patrimonial | Sair do controle retroativo e oferecer projeções, metas e IR |
| **P2 (Desejável)** | Experiência, segurança e produtividade | Agilidade no uso diário (mobile/desktop) e proteção local |

---

## 2. Backlog de Melhorias

### P0 — Reduzir Atrito e Aproximar da Vida Real

#### 1. Importação Inteligente de Extratos e Faturas (OFX / CSV)
- **Problema:** O lançamento manual de cada compra é o principal motivo de abandono em aplicativos de controle financeiro.
- **Escopo sugerido:**
  - Parser local para arquivos **OFX** e **CSV** (com presets para bancos/corretoras comuns no Brasil, como Nubank, Itaú, Inter, XP, BTG, etc.).
  - Tela de pré-visualização antes de confirmar a importação.
  - **Detecção de duplicatas** (baseada em data, valor e hash/normalização da descrição).
  - **Regras de auto-categorização** configuráveis pelo usuário (ex.: se descrição contém `"UBER"` → categoria *Transporte*).

#### 2. Múltiplas Contas / Carteiras e Transferências
- **Problema:** Um saldo consolidado único dificulta conciliar o dinheiro em conta corrente, corretora, reserva de emergência e dinheiro físico.
- **Escopo sugerido:**
  - Cadastro de contas (`Conta Corrente`, `Corretora`, `Reserva`, `Carteira`).
  - Lançamento de **Transferência entre Contas**, movimentando saldos sem contabilizar como receita nem despesa.
  - Filtro por conta no módulo Financeiro e visão de saldo por conta no Dashboard.

#### 3. Sincronização Opcional de Cotações e Taxas (Online com Fallback Offline)
- **Problema:** Atualizar manualmente cotações de ativos e a taxa CDI de referência gera trabalho recorrente.
- **Escopo sugerido:**
  - Manter o funcionamento 100% offline/local-first como padrão.
  - Adicionar ação manual (e/ou agendamento opcional) para buscar cotações de Ações/FIIs/ETFs e taxas oficiais (CDI, Selic, IPCA) via APIs públicas, salvando histórico em cache no SQLite.

---

### P1 — Planejamento, Previsibilidade e Investimentos Avançados

#### 4. Orçamento Mensal por Categoria (Budgeting)
- **Problema:** Saber quanto gastou ajuda, mas falta controle preventivo para saber se o gasto do mês está dentro do planejado.
- **Escopo sugerido:**
  - Definir limites mensais por categoria de despesa.
  - Exibir barras de progresso (*Planejado vs. Realizado*) e alertas visuais ao atingir 80% e 100% do limite.

#### 5. Projeção de Fluxo de Caixa Futuro (3 a 12 meses)
- **Problema:** Falta visibilidade antecipada de como as contas e faturas futuras impactarão o saldo.
- **Escopo sugerido:**
  - Cruzar `recurring_rules`, parcelas abertas/recorrentes de cartões de crédito e dividendos anunciados.
  - Exibir linha de saldo projetado para os próximos meses (*"Vou fechar o mês no azul?"*).

#### 6. Metas Financeiras ("Caixinhas")
- **Problema:** O usuário não consegue separar visualmente quanto do patrimônio já tem destino definido.
- **Escopo sugerido:**
  - Criação de metas (ex.: *Reserva de Emergência*, *Viagem*, *Troca de Carro*) com valor alvo e prazo opcional.
  - Cálculo sugerido de reserva de emergência com base em *N* meses do custo de vida médio.
  - Possibilidade de vincular títulos de Renda Fixa ou saldo específico a cada meta.

#### 7. Investimentos: Rentabilidade Real e Benchmarks (CDI / IBOV / IPCA)
- **Problema:** Novos aportes distorcem a percepção de ganho quando não há cálculo ponderado pelo tempo.
- **Escopo sugerido:**
  - Cálculo de rentabilidade usando **TWR (Time-Weighted Return)** e/ou **MWR**.
  - Comparação gráfica da carteira (e por classe de ativo) contra **CDI**, **IBOV** e **IPCA**.

#### 8. Rebalanceamento de Carteira (Alocação Alvo)
- **Problema:** Na hora de investir no mês, o usuário precisa calcular manualmente onde aportar para manter a estratégia.
- **Escopo sugerido:**
  - Definir percentual alvo por classe (ex.: 40% Renda Fixa, 35% Ações, 25% FIIs) ou por ativo.
  - Dado um valor disponível para aporte, sugerir automaticamente quanto investir em cada ativo/classe para aproximar a carteira da alocação alvo.

#### 9. Eventos Corporativos e Relatório Auxiliar de Imposto de Renda (Brasil)
- **Problema:** Eventos societários alteram quantidade e preço médio, e o fechamento anual de IRPF costuma exigir planilhas paralelas.
- **Escopo sugerido:**
  - Suporte a **desdobramento (split)**, **grupamento (inplit)** e **bonificação** preservando a integridade do Preço Médio.
  - Relatório anual auxiliar de IRPF: posição em 31/12 (quantidade, preço médio e custo total), vendas mensais isentas (< R$ 20 mil em ações) vs. tributáveis, prejuízo acumulado a compensar e resumo anual de dividendos/JCP.

---

### P2 — Experiência, Segurança e Engenharia

#### 10. Busca Global (`Ctrl/Cmd + K`) e Lançamento Rápido (PWA Mobile)
- Barra de busca rápida para localizar qualquer transação, fatura ou ativo em segundos.
- Suporte a **PWA (Progressive Web App)** com atalho no celular para registrar despesas em poucos segundos.

#### 11. Anexos Locais e Proteção por PIN
- Vincular comprovantes/notas fiscais (PDF ou imagem) salvos localmente em `data/attachments`.
- Bloqueio opcional por PIN e criptografia opcional de backups JSON para quem acessa o Aureon na rede local ou via homelab/NAS.

---

## 3. Diferenciais Positivos frente ao Mercado

A maioria das ferramentas atuais se divide entre apps de despesas com investimentos rasos (ex.: Organizze, Mobills) e plataformas de investimentos que ignoram fluxo de caixa e cartão de crédito (ex.: Kinvo, Investidor10) — quase sempre com assinatura mensal e dados em nuvem proprietária.

O Aureon pode se posicionar com **4 diferenciais claros**:

1. **Soberania Total dos Dados e Zero Assinatura (Local-First Real)**
   - Banco SQLite local, exportação/backup portável em JSON, zero anúncios, zero venda de dados e zero paywall para recursos essenciais (proposta semelhante ao *Actual Budget* e *Obsidian*).

2. **Conexão Real entre Finanças e Investimentos (Liberdade Financeira)**
   - Como os dois mundos compartilham o mesmo banco de dados, o Aureon pode entregar métricas que poucos apps oferecem prontas:
     - **Taxa de Poupança Real (%)** mês a mês.
     - **Índice de Cobertura Passiva:** quanto da despesa mensal média já é coberta por dividendos + rendimento líquido de renda fixa.
     - **Fluxo de Aporte Inteligente:** conectar o saldo livre do mês (pós-fatura de cartão) diretamente à sugestão de rebalanceamento da carteira.

3. **Tratamento Nativo de Benefícios (VR/VA) Integrado ao Orçamento**
   - Separar gastos cobertos por Vale-Refeição/Alimentação do saldo em conta corrente sem distorcer o patrimônio líquido nem o fluxo de caixa real.

4. **Insights Determinísticos + IA Opcional (BYOK / Local)**
   - Alertas gerados localmente por regras matemáticas (ex.: *"Gastos com assinaturas subiram 25% vs. média dos últimos 3 meses"*).
   - Opcionalmente, permitir que o usuário conecte um modelo local (ex.: Ollama) ou sua própria chave de API (*Bring Your Own Key*) para análises em linguagem natural sem enviar dados financeiros para servidores de terceiros.
