# TASK-006: Implementar Módulo de Backup, Portabilidade JSON e Restauração Segura (API e Web)

- **ID:** TASK-006
- **Title:** Implementar Módulo de Backup, Portabilidade JSON e Restauração Segura (API e Web)
- **Type:** Feature
- **Priority:** Critical
- **Estimated Complexity:** L

---

### Description
Implementar integralmente o módulo de **Backup e Portabilidade**: backup físico consistente do SQLite com checkpoint forçado do WAL e manifesto SHA-256, exportação e importação completa em JSON validada por schema Zod dentro de transação única, fluxo atômico de restauração segura com backup preventivo automático e validação via `PRAGMA integrity_check`, e interface web guiada para gerenciamento de backups, exportação/importação e restauração.

---

### Technical Context
- **Módulo:** Backup / Portability / Restore
- **Camada:** Backend Application / Persistence / Frontend
- **Entidade/Tabela:** Todas as tabelas do sistema e arquivos em `/app/backups/`
- **Endpoint/Serviço:**
  - `POST /api/v1/backup`, `GET /api/v1/backup` (e download do arquivo `.db`)
  - `GET /api/v1/backup/export`, `POST /api/v1/backup/import`
  - `POST /api/v1/backup/restore`
- **Arquivos Envolvidos:**
  - `apps/api/src/modules/backup/services/{backup,json-portability,restore}.service.ts`
  - `apps/api/src/modules/backup/schemas/import-export.schema.ts`, `apps/api/src/modules/backup/types/index.ts`
  - `apps/api/src/modules/backup/controllers/backup.controller.ts`, `apps/api/src/modules/backup/routes/backup.routes.ts`
  - `apps/api/src/database/connection.ts`
  - `apps/web/src/features/backup/pages/BackupSettingsPage.tsx`
  - `apps/web/src/features/backup/components/{BackupList,CreateBackupCard,JsonExportImportCard,RestoreModal}/index.tsx`
  - `apps/web/src/features/backup/hooks/useBackup.ts`, `apps/web/src/features/backup/services/backup-api.ts`

---

### Implementation Details
1. **Backup Físico SQLite (`BackupService`):**
   - Executar `PRAGMA wal_checkpoint(TRUNCATE);` antes de copiar o banco para `/app/backups/backup-YYYY-MM-DD-HHmmss.db`.
   - Gerar manifesto `backup-YYYY-MM-DD-HHmmss.meta.json` com versão, data/hora, tamanho em bytes, hash SHA-256 e status de integridade.
   - Implementar listagem ordenada de backups e download direto via HTTP.
2. **Exportação e Importação JSON (`JsonPortabilityService` & `import-export.schema.ts`):**
   - Schema Zod com metadados (`version: '1.0'`, `exportDate`, `appVersion: '3.0'`) e todas as entidades (`categories`, `incomes`, `expenses`, `cashTransactions`, `assets`, `assetPrices`, `investmentTransactions`, `dividends`, `settings`).
   - Exportação com header `Content-Disposition: attachment; filename="aureon-export-YYYY-MM-DD.json"`.
   - Importação validada integralmente por Zod antes de qualquer escrita, executada em transação única (`runTransaction`) respeitando a ordem de integridade referencial.
3. **Restauração Segura (`RestoreService`):**
   - Validar existência e tamanho do arquivo prevenindo path traversal (`path.basename`) e exigir `confirm: true`.
   - Pré-validar arquivo de destino em modo somente leitura com `PRAGMA integrity_check`.
   - Criar backup preventivo automático (`pre-restore-safety-backup-TIMESTAMP.db`), fechar conexões, substituir `aureon.db` removendo `-wal`/`-shm`, reabrir conexão e revalidar `PRAGMA integrity_check` (restaurando o backup preventivo e registrando log Pino em caso de falha).
4. **Frontend Web (`features/backup`):**
   - `BackupSettingsPage` com `CreateBackupCard` (data do último backup), `BackupList` (baixar/restaurar), `JsonExportImportCard` (exportar e upload drag-and-drop com preview/validação) e `RestoreModal` exigindo digitação de `"CONFIRMAR"` e invalidando queries após sucesso.

---

### Acceptance Criteria
- [ ] Backup físico executa checkpoint WAL, gera `.db` válido com manifesto SHA-256 e aparece listado em `GET /api/v1/backup`.
- [ ] Exportação JSON inclui todos os dados/metadados e importação rejeita payloads inválidos antes de alterar o banco, mantendo atomicidade total.
- [ ] Restauração cria backup preventivo, rejeita arquivos corrompidos, realiza rollback físico em caso de erro e reabre o banco sem reiniciar o container.
- [ ] Interface web permite criar/baixar backups, exportar/importar JSON e executar restauração guiada com confirmação explícita digitada.

---

### Dependencies
- `TASK-001`
- `TASK-002`
- `TASK-003`
- `TASK-004`

---

### Traceability
- **PRD:** RF-063 a RF-066, RF-068, RF-070, RF-071, RN-002, RN-020, RNF-001, RNF-015, Seções 3.9.1, 3.9.2, 5.3.
- **TechSpec:** Seções 8.2, 9.2, 9.3, 9.4, 9.5, 11.1.
