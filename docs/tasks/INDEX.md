# ÍNDICE DO BACKLOG — AUREON MVP

> **Versão do Backlog:** 2.0  
> **Status Geral:** Consolidado por Módulo (1 Task por Módulo)  
> **Total de Tasks:** 7 tasks  

Este índice centraliza as tarefas técnicas consolidadas para o desenvolvimento do MVP do **AUREON**, organizadas em 1 task por módulo com rastreabilidade direta ao PRD e à TechSpec.

---

| Módulo | ID | Nome da Task | Prioridade | Complexidade | Status Inicial | Dependências | Caminho do Arquivo |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1. Fundação e Core | **TASK-001** | Configurar Fundação, Core, Persistência, Frontend Base e Docker | Critical | XL | Backlog | None | [TASK-001.md](file:///C:/Adriano/Projetos/Aureon/docs/tasks/foundation/TASK-001.md) |
| 2. Finanças Pessoais | **TASK-002** | Implementar Módulo de Finanças Pessoais (DB, Engine, API e Web) | Critical | XL | In Progress | TASK-001 | [TASK-002.md](file:///C:/Adriano/Projetos/Aureon/docs/tasks/finance/TASK-002.md) |
| 3. Gestão de Investimentos | **TASK-003** | Implementar Módulo de Gestão de Investimentos (DB, Engine, API, Cotações e Web) | Critical | XL | Backlog | TASK-001 | [TASK-003.md](file:///C:/Adriano/Projetos/Aureon/docs/tasks/investments/TASK-003.md) |
| 4. Dividendos e Proventos | **TASK-004** | Implementar Módulo de Dividendos e Proventos (DB, Engine, API e Web) | Critical | L | Backlog | TASK-001, TASK-003 | [TASK-004.md](file:///C:/Adriano/Projetos/Aureon/docs/tasks/dividends/TASK-004.md) |
| 5. Dashboard e Análises | **TASK-005** | Implementar Módulo de Dashboard e Análises (Snapshots, Engine, API e Web) | Critical | L | Backlog | TASK-001, TASK-002, TASK-003, TASK-004 | [TASK-005.md](file:///C:/Adriano/Projetos/Aureon/docs/tasks/dashboard/TASK-005.md) |
| 6. Backup e Portabilidade | **TASK-006** | Implementar Módulo de Backup, Portabilidade JSON e Restauração Segura (API e Web) | Critical | L | Backlog | TASK-001, TASK-002, TASK-003, TASK-004 | [TASK-006.md](file:///C:/Adriano/Projetos/Aureon/docs/tasks/backup/TASK-006.md) |
| 7. Infraestrutura e Segurança | **TASK-007** | Implementar Segurança de Rede Local, Servir Frontend em Produção e Responsividade Mobile | High | L | Backlog | TASK-001 a TASK-006 | [TASK-007.md](file:///C:/Adriano/Projetos/Aureon/docs/tasks/infrastructure/TASK-007.md) |
