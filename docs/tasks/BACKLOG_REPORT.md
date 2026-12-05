# RELATÓRIO CONSOLIDADO DO BACKLOG TÉCNICO — AUREON MVP

> **Documento:** Planejamento Consolidado do Backlog Técnico  
> **Produto:** AUREON — Plataforma Local de Controle Financeiro Pessoal e Gestão de Investimentos  
> **Versão:** 2.0  
> **Escopo:** MVP Completo (1 Task por Módulo)  

---

## 1. Sumário do Escopo

O escopo abrange o **MVP** do **AUREON**, conforme especificado no [PRD](file:///C:/Adriano/Projetos/Aureon/prd%20-%20Aureon.txt) e na [TechSpec](file:///C:/Adriano/Projetos/Aureon/techspec%20-%20Aureon.txt): um **monólito modular local-first** single-user operando via **Docker Compose**, com **SQLite** via `node:sqlite` em SQL puro e **Financial Engine** isolado em `decimal.js`.

### Regras de Negócio Críticas
- **RN-001 / RN-002:** Single-user estrito com armazenamento local em SQLite.
- **RN-003 / RN-019:** Patrimônio Total = saldo disponível + valor de mercado dos investimentos, sem dupla contagem em aportes ou dividendos recebidos.
- **RN-006 / RN-008:** Preço Médio Ponderado incorpora taxas na compra, permanece inalterado em vendas parciais e baseia o cálculo de lucro realizado.
- **RN-009 / RN-010:** Separação explícita entre aportes financeiros e ganho de capital.
- **RN-011 / RN-012:** Dividendos anunciados só creditam no saldo quando efetivamente pagos.
- **RN-018:** Operações compostas executadas em transações SQLite (`BEGIN IMMEDIATE` / `COMMIT` / `ROLLBACK`).

---

## 2. Tasks Consolidadas (1 por Módulo)

O backlog foi consolidado em **7 tasks técnicas**, uma para cada módulo em [docs/tasks/](file:///C:/Adriano/Projetos/Aureon/docs/tasks/):

| Módulo | ID | Task | Arquivo |
| :--- | :--- | :--- | :--- |
| Fundação e Core | **TASK-001** | Configurar Fundação, Core, Persistência, Frontend Base e Docker | [foundation/TASK-001.md](file:///C:/Adriano/Projetos/Aureon/docs/tasks/foundation/TASK-001.md) |
| Finanças Pessoais | **TASK-002** | Implementar Módulo de Finanças Pessoais (DB, Engine, API e Web) | [finance/TASK-002.md](file:///C:/Adriano/Projetos/Aureon/docs/tasks/finance/TASK-002.md) |
| Gestão de Investimentos | **TASK-003** | Implementar Módulo de Gestão de Investimentos (DB, Engine, API, Cotações e Web) | [investments/TASK-003.md](file:///C:/Adriano/Projetos/Aureon/docs/tasks/investments/TASK-003.md) |
| Dividendos e Proventos | **TASK-004** | Implementar Módulo de Dividendos e Proventos (DB, Engine, API e Web) | [dividends/TASK-004.md](file:///C:/Adriano/Projetos/Aureon/docs/tasks/dividends/TASK-004.md) |
| Dashboard e Análises | **TASK-005** | Implementar Módulo de Dashboard e Análises (Snapshots, Engine, API e Web) | [dashboard/TASK-005.md](file:///C:/Adriano/Projetos/Aureon/docs/tasks/dashboard/TASK-005.md) |
| Backup e Portabilidade | **TASK-006** | Implementar Módulo de Backup, Portabilidade JSON e Restauração Segura (API e Web) | [backup/TASK-006.md](file:///C:/Adriano/Projetos/Aureon/docs/tasks/backup/TASK-006.md) |
| Infraestrutura e Segurança | **TASK-007** | Implementar Segurança de Rede Local, Servir Frontend em Produção e Responsividade Mobile | [infrastructure/TASK-007.md](file:///C:/Adriano/Projetos/Aureon/docs/tasks/infrastructure/TASK-007.md) |

O índice completo encontra-se em [docs/tasks/INDEX.md](file:///C:/Adriano/Projetos/Aureon/docs/tasks/INDEX.md).

---

## 3. Mapa de Dependências

```mermaid
graph TD
  T001[TASK-001: Fundação & Core] --> T002[TASK-002: Finanças Pessoais]
  T001 --> T003[TASK-003: Investimentos]
  T001 --> T004[TASK-004: Dividendos]
  T003 --> T004
  T002 --> T005[TASK-005: Dashboard]
  T003 --> T005
  T004 --> T005
  T002 --> T006[TASK-006: Backup & Portabilidade]
  T003 --> T006
  T004 --> T006
  T005 --> T007[TASK-007: Infraestrutura, Segurança & Mobile]
  T006 --> T007
```
