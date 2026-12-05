# TASK-007: Implementar Segurança de Rede Local, Servir Frontend em Produção e Responsividade Mobile

- **ID:** TASK-007
- **Title:** Implementar Segurança de Rede Local, Servir Frontend em Produção e Responsividade Mobile
- **Type:** Feature / Improvement
- **Priority:** High
- **Estimated Complexity:** L

---

### Description
Finalizar a infraestrutura e experiência de produção do **AUREON**: implementar segurança de rede local (`Host`/`Origin` validator, rate limiting e proteção por PIN local sem multiusuário), configurar o servidor Express em produção para servir os arquivos estáticos compilados do frontend React (`apps/web/dist`) com fallback SPA no Docker Compose, e otimizar a responsividade mobile da aplicação com barra de navegação inferior e componentes adaptados para telas compactas.

---

### Technical Context
- **Módulo:** Infrastructure / Security / Web Responsiveness
- **Camada:** Backend Security / Deployment / Frontend UI-UX
- **Entidade/Tabela:** `settings`
- **Endpoint/Serviço:** Middlewares de Segurança, `/api/v1/auth/verify-pin`, Express Static & SPA Fallback
- **Arquivos Envolvidos:**
  - `apps/api/src/middlewares/{origin-validator,rate-limiter,local-auth}.ts`
  - `apps/api/src/modules/settings/{services/settings.service.ts,repositories/settings.repository.ts}`
  - `apps/api/src/server.ts`, `apps/api/src/app.ts`
  - `Dockerfile`, `docker-compose.yml`
  - `apps/web/src/layouts/{MobileNavigation/index.tsx,AppLayout.tsx}`
  - `apps/web/src/styles/theme.ts`
  - `apps/web/src/features/investments/components/PortfolioTable/styles.ts`, `apps/web/src/features/finance/components/TransactionList/styles.ts`

---

### Implementation Details
1. **Segurança de Rede Local e PIN (`middlewares/` & `modules/settings/`):**
   - Criar tabela `settings` (chave/valor: `local_pin_hash`, `require_pin_on_startup`, `allowed_origins`, `app_currency`).
   - Implementar `originValidator` validando `Origin` e `Host` para rede local (`localhost`, `127.0.0.1`, ranges RFC 1918: `192.168.x.x`, `10.x.x.x`, `172.16.x.x`), bloqueando origens externas.
   - Implementar rate limiting em memória para API geral e endpoints sensíveis.
   - Implementar PIN local (hash SHA-256 com salt) e middleware `requireLocalPin` protegendo ações críticas (`/api/v1/backup/restore`, reset de dados) e `/api/v1/auth/verify-pin`, mantendo estritamente o modelo single-user sem cadastro (RN-001).
2. **Express Static & Docker Production (`app.ts`, `Dockerfile`):**
   - Em `NODE_ENV === 'production'`, servir `/app/apps/web/dist` via `express.static` com cache `max-age=31536000, immutable` para assets com hash e `no-cache` para `index.html`.
   - Adicionar fallback SPA (`app.get('*', ...)`) retornando `index.html` para rotas não pertencentes a `/api/v1/*`.
   - Validar build completo (`shared`, `web`, `api`) e execução via `docker compose up -d`.
3. **Responsividade Mobile (`apps/web`):**
   - Implementar `MobileNavigation` (Bottom Navigation Bar fixa para `< 768px` com 5 atalhos: Dashboard, Finanças, Investimentos, Proventos, Ajustes) e exibir sidebar lateral apenas em desktop (`>= 1024px`).
   - Configurar `inputMode="decimal"` nos campos monetários e áreas de toque mínimas de 44px.
   - Adaptar tabelas densas (como carteira de investimentos e movimentações) para cartões verticais em telas compactas sem `overflow-x` indesejado.

---

### Acceptance Criteria
- [ ] Requisições com `Host` ou `Origin` externos à rede local são bloqueadas com HTTP 403, e tentativas sucessivas de PIN sofrem rate limiting.
- [ ] Endpoints críticos exigem PIN local quando configurado, sem introduzir multiusuário ou login tradicional.
- [ ] Em produção (`docker compose up -d`), `http://localhost:3000` carrega o frontend React, rotas internas funcionam no refresh e `/api/v1/*` responde na mesma origem.
- [ ] Em dispositivos móveis (`360px`–`768px`), a navegação inferior funciona, campos monetários abrem teclado numérico e não há rolagem horizontal indesejada.

---

### Dependencies
- `TASK-001`
- `TASK-002`
- `TASK-003`
- `TASK-004`
- `TASK-005`
- `TASK-006`

---

### Traceability
- **PRD:** RF-001 a RF-003, RN-001, RNF-006 a RNF-010, RNF-021, RNF-024, RNF-025, Seções 3.10, 8.4.
- **TechSpec:** Seções 2.1, 5.5, 5.6, 5.7, 11.3, 13.1, 13.2.
