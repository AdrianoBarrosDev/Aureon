AUREON — TECHNICAL SPECIFICATION (TECHSPEC)

Versão: 2.0 Status: Ativo Produto: AUREON Tipo: Aplicação financeira pessoal local Arquitetura: Monólito modular Execução: Docker Compose Banco de dados: SQLite Público: Multi-usuário (multi-tenant lógico local) Idioma inicial: Português (Brasil) Moeda padrão: BRL (Real brasileiro)

1. VISÃO GERAL
1.1. Objetivo técnico

Definir a arquitetura, tecnologias, organização de código, persistência, regras técnicas e padrões de implementação da plataforma AUREON.

O AUREON será uma aplicação web local para controle financeiro pessoal e acompanhamento de investimentos.

A aplicação permitirá registrar rendimentos, despesas, investimentos, operações de compra e venda, dividendos e acompanhar a evolução patrimonial.

O sistema será executado em um computador, podendo ser acessado por outros dispositivos conectados à mesma rede local, incluindo smartphones.

1.2. Premissas arquiteturais
Aplicação multi-usuário (multi-tenant lógico) em um único banco SQLite local, com isolamento estrito de dados por user_id.
Autenticação por identificador (usuário ou e-mail) e senha (hash scrypt nativo via node:crypto), com sessão via JWT HS256 em Cookie HttpOnly (aureon_session) e suporte opcional a Bearer token.
Controle de acesso baseado em papéis (admin e member), com auto-cadastro configurável (registration_mode: 'open' | 'admin_only').
Execução local através de Docker Compose.
Frontend web responsivo.
Backend Node.js com Express.
Banco de dados SQLite.
SQL puro, sem ORM.
Persistência dos dados em arquivos locais.
Sem dependência obrigatória de serviços externos.
Backup e restauração disponíveis localmente.
Integrações externas opcionais.
Sem integração com B3 ou corretoras.
Sem módulo de Imposto de Renda.
1.3. Princípios arquiteturais
Simplicidade antes de complexidade.
Separação entre responsabilidades.
Regras financeiras centralizadas.
Integridade dos dados financeiros.
Persistência local.
Independência de serviços externos.
Facilidade de manutenção.
Testabilidade.
Responsividade.
Segurança no acesso à rede local.
2. STACK TECNOLÓGICA
2.1. Frontend
React
TypeScript
Vite
Styled Components
React Router
TanStack Query
React Hook Form
Zod
Recharts
Lucide React
date-fns
decimal.js
Responsabilidades

O frontend será responsável por:

Apresentação das informações.
Navegação entre módulos.
Formulários de cadastro e edição.
Visualização de gráficos.
Exibição de indicadores financeiros.
Comunicação com a API.
Validação inicial dos formulários.
Gerenciamento de estados de interface.
Experiência responsiva para dispositivos móveis.
Diretrizes
Utilizar TypeScript Strict Mode.
Componentizar elementos reutilizáveis.
Organizar funcionalidades por domínio.
Centralizar componentes visuais compartilhados.
Centralizar configurações de tema.
Utilizar Styled Components para estilização.
Evitar regras de negócio financeiras no frontend.
Não realizar consultas diretamente ao banco.
Utilizar TanStack Query para gerenciamento dos dados provenientes da API.
2.2. Backend
Node.js
TypeScript
Express
Zod
Pino
Helmet
date-fns
decimal.js
Responsabilidades
Expor a API REST.
Validar requisições.
Executar regras de negócio.
Realizar cálculos financeiros.
Gerenciar transações.
Consultar e persistir dados.
Gerenciar backups.
Gerenciar integrações externas.
Registrar logs.
Tratar erros.
Diretrizes
Utilizar TypeScript Strict Mode.
Separar controllers, services e repositories.
Centralizar regras financeiras em serviços de domínio.
Utilizar validação de entrada com Zod.
Padronizar respostas HTTP.
Implementar tratamento global de erros.
Utilizar prepared statements.
Utilizar transações nas operações financeiras.
Não permitir acesso direto ao banco pelo frontend.
2.3. Banco de dados

Tecnologia: SQLite.

Driver: node:sqlite.

Acesso: SQL puro.

ORM: Não utilizar.

Justificativa

O SQLite é adequado para uma aplicação local multi-usuário com isolamento lógico por user_id, oferecendo:

Banco baseado em arquivo.
Baixa necessidade de infraestrutura.
Transações.
Integridade referencial.
Consultas relacionais.
Facilidade de backup.
Facilidade de transporte dos dados.

O driver nativo node:sqlite será utilizado para evitar dependências externas de acesso ao banco.

A versão do Node.js deverá ser fixada e validada quanto à compatibilidade e estabilidade da API node:sqlite.

Configurações
Habilitar foreign_keys.
Utilizar WAL quando apropriado.
Configurar busy_timeout.
Utilizar prepared statements.
Utilizar transações.
Criar índices para consultas frequentes.
Utilizar migrações SQL versionadas.
Definir política de checkpoint do WAL.
Verificar integridade do banco periodicamente.
Precisão financeira

Não utilizar diretamente operações convencionais de ponto flutuante para cálculos monetários.

Utilizar decimal.js no motor financeiro.

Valores financeiros deverão ser persistidos utilizando uma representação consistente, preferencialmente inteiros em unidades monetárias mínimas ou strings decimais, conforme a natureza do dado.

A estratégia deverá preservar a precisão necessária para preços de ativos, quantidades fracionárias, taxas e valores monetários.

3. ARQUITETURA DA APLICAÇÃO
3.1. Padrão arquitetural

Utilizar arquitetura de monólito modular.

A aplicação será composta por:

Frontend React.
Backend Express.
Motor financeiro.
Camada de persistência SQLite.
Integrações externas opcionais.

Não utilizar microsserviços.

Não utilizar filas de processamento ou mensageria inicialmente.

3.2. Fluxo de comunicação
O usuário interage com o frontend.
O frontend realiza uma requisição HTTP para a API.
O Express recebe a requisição.
O middleware realiza validações e verificações necessárias.
O controller encaminha a operação para o service.
O service executa as regras de negócio.
O repository realiza as operações SQL.
O resultado retorna ao controller.
A API responde ao frontend.
O frontend atualiza os dados apresentados.
3.3. Organização interna do backend

Cada módulo deverá possuir responsabilidades separadas.

Estrutura conceitual:

controllers: tratamento de requisições HTTP.
services: regras de negócio e orquestração.
repositories: consultas SQL e persistência.
validators: schemas de validação.
types: tipos específicos do módulo.
routes: definição dos endpoints.

Não será obrigatório criar todos esses diretórios quando um módulo for muito simples, desde que a separação de responsabilidades seja preservada.

3.4. Motor financeiro

O motor financeiro deverá ser independente do Express e da camada de persistência.

Responsabilidades:

Cálculo de preço médio.
Cálculo de posições.
Cálculo de lucro realizado.
Cálculo de lucro não realizado.
Cálculo de rentabilidade.
Consolidação patrimonial.
Cálculo de dividendos.
Cálculo de evolução da carteira.

As regras financeiras deverão ser implementadas em funções e serviços testáveis isoladamente.

O motor não deverá depender de requisições HTTP ou executar consultas SQL diretamente.

4. ESTRUTURA DE DIRETÓRIOS

Utilizar monorepo com npm Workspaces.

Estrutura proposta:

aureon/
├── apps/
│   ├── web/
│   │   ├── src/
│   │   │   ├── components/
│   │   │   ├── features/
│   │   │   │   ├── auth/
│   │   │   │   ├── backup/
│   │   │   │   ├── credit-cards/
│   │   │   │   ├── dashboard/
│   │   │   │   ├── dividends/
│   │   │   │   ├── family/
│   │   │   │   ├── finance/
│   │   │   │   └── investments/
│   │   │   ├── hooks/
│   │   │   ├── layouts/
│   │   │   ├── services/
│   │   │   ├── routes/
│   │   │   ├── styles/
│   │   │   └── utils/
│   │   ├── public/
│   │   ├── index.html
│   │   ├── vite.config.ts
│   │   ├── tsconfig.json
│   │   └── package.json
│   └── api/
│       ├── src/
│       │   ├── modules/
│       │   │   ├── auth/
│       │   │   ├── finance/
│       │   │   ├── credit-cards/
│       │   │   ├── investments/
│       │   │   ├── dividends/
│       │   │   ├── dashboard/
│       │   │   ├── family/
│       │   │   ├── backup/
│       │   │   └── settings/
│       │   ├── database/
│       │   │   ├── migrations/
│       │   │   ├── local-migrations/ (ignorado pelo Git)
│       │   │   ├── connection.ts
│       │   │   └── migrator.ts
│       │   ├── core/
│       │   │   ├── financial-engine/
│       │   │   └── errors/
│       │   ├── middlewares/
│       │   ├── config/
│       │   ├── types/
│       │   ├── app.ts
│       │   └── server.ts
│       ├── tsconfig.json
│       └── package.json
├── packages/
│   └── shared/
├── data/
├── backups/
├── logs/
├── docs/
├── Dockerfile
├── docker-compose.yml
├── package.json
├── .env.example
└── .gitignore

A estrutura definitiva poderá evoluir conforme as necessidades, mantendo a separação entre frontend, backend e código compartilhado.

5. EXECUÇÃO E INFRAESTRUTURA
5.1. Docker

A aplicação deverá ser executada por meio de Docker Compose.

O Docker será responsável por padronizar o ambiente de execução.

Inicialmente, será utilizado um container principal para a aplicação.

Não haverá container exclusivo para SQLite.

O arquivo do banco ficará armazenado em um diretório persistente montado no container.

5.2. Dockerfile

Utilizar build em múltiplos estágios.

Estágios conceituais:

Instalação de dependências.
Build do frontend.
Build do backend.
Preparação da imagem de produção.
Inicialização da aplicação.

A imagem final deverá conter somente os arquivos e dependências necessários para execução.

5.3. Docker Compose

O docker-compose.yml deverá:

Definir o serviço da aplicação.
Configurar a porta HTTP.
Montar os diretórios persistentes.
Configurar variáveis de ambiente.
Definir política de reinicialização.
Configurar healthcheck.
Permitir inicialização simples.
Preservar dados após recriação do container.
5.4. Persistência

Diretórios persistentes:

/app/data /app/backups /app/logs

O diretório de dados deverá conter o arquivo SQLite.

Os diretórios de backup e logs deverão permanecer fora do ciclo de vida do container.

A remoção do container não poderá apagar os dados do usuário.

5.5. Execução

Comandos esperados:

Iniciar:

docker compose up -d

Consultar logs:

docker compose logs -f

Parar:

docker compose down

Reconstruir:

docker compose up -d --build

O procedimento de atualização não deverá remover os volumes persistentes.

5.6. Acesso pela rede local

O servidor deverá permitir acesso pela rede local quando habilitado.

O acesso deverá ocorrer pelo endereço IP local do computador hospedeiro.

Exemplo:

http://192.168.1.100:3000

O endereço será ilustrativo.

A porta deverá ser configurável.

Segurança de rede
Não expor o serviço diretamente à internet.
Não utilizar exposição pública por padrão.
Permitir habilitar ou desabilitar acesso pela rede local.
Utilizar validação de origem.
Configurar proteção contra CSRF quando aplicável.
Utilizar proteção contra requisições indevidas.
Validar cabeçalhos Host e Origin.
Restringir métodos HTTP.
Configurar limites de requisição.
Recomendar firewall para restringir dispositivos autorizados.
Proteção de acesso e sessão

A aplicação utiliza autenticação multi-usuário real com senha (hash `scrypt` via `node:crypto` + comparação `timingSafeEqual`) e emissão de JWT HS256 em Cookie `HttpOnly` (`aureon_session`, `SameSite=Lax`, `Path=/`), além de suporte opcional a `Authorization: Bearer <token>`.

Para compatibilidade com acesso HTTP na rede local (`http://192.168.x.x:3002`) e HTTPS atrás de proxy reverso, a flag `COOKIE_SECURE` suporta `'auto'` (padrão: define `Secure` quando `req.secure` ou `X-Forwarded-Proto: https`), `'true'` ou `'false'`.

O middleware `originValidator` consulta `system_settings` (`allowed_origins`) e, quando a origem é permitida, envia `Access-Control-Allow-Credentials: true` e `Access-Control-Allow-Headers: Content-Type, Authorization`.

Operações sensíveis e destrutivas (importação JSON, restauração física de backup e exclusão de conta) exigem confirmação explícita da senha atual da conta autenticada (`requirePasswordConfirmation` validando `body.currentPassword`), além de limitação de taxa (`authRateLimiter` e `sensitiveRateLimiter`).

5.7. Frontend em produção

O Express deverá servir os arquivos estáticos do frontend compilado pelo Vite.

A API e a interface serão disponibilizadas pela mesma origem.

Isso simplificará:

Comunicação frontend/backend.
Configuração de CORS.
Acesso pela rede local.
Distribuição.
Inicialização da aplicação.

O Vite será utilizado como servidor de desenvolvimento durante o desenvolvimento local.

6. BANCO DE DADOS
6.1. Organização

O banco deverá ser organizado por entidades relacionadas.

Todas as tabelas deverão utilizar identificadores estáveis.

Deverão existir constraints para garantir integridade.

As operações financeiras deverão utilizar transações.

6.2. Entidades principais
users

Contas de usuários locais e controle de sessão/papel.

Campos principais:

id
name
username (COLLATE NOCASE UNIQUE)
email (COLLATE NOCASE UNIQUE, nullable)
password_hash (scrypt)
role ('admin' | 'member')
is_active
token_version (invalidação de sessões antigas)
last_login_at
created_at
updated_at

system_settings

Configurações globais da instância (como `allowed_origins`, `registration_mode` e `auth_jwt_secret` gerado automaticamente quando `AUTH_JWT_SECRET` não é definido no ambiente).

Campos:

key (PK)
value
updated_at

user_settings

Preferências individuais por usuário (`app_currency`, `cdi_annual_rate`).

Campos:

user_id (FK -> users.id ON DELETE CASCADE)
key
value
updated_at
PRIMARY KEY (user_id, key)

assets

Cadastro de ativos financeiros por usuário, com unicidade `UNIQUE(user_id, ticker)`.

Campos conceituais:

id
user_id
ticker
name
asset_type
description
created_at
updated_at
asset_prices

Histórico de cotações.

Campos:

id
asset_id
price
reference_date
source
created_at
investment_transactions

Operações de compra e venda.

Campos:

id
asset_id
transaction_type
quantity
unit_price
fees
transaction_date
notes
created_at
updated_at
investment_positions

Posições consolidadas por usuário e ativo, com unicidade `UNIQUE(user_id, asset_id)`.

Campos:

id
user_id
asset_id
quantity
average_price_cents
total_cost_cents
realized_pnl_cents
updated_at

A posição deverá ser derivada das operações registradas e não poderá substituir o histórico original.

income

Rendimentos pessoais.

Campos:

id
category_id
description
amount
received_date
recurrence
notes
created_at
updated_at
expenses

Despesas pessoais.

Campos:

id
category_id
description
amount
expense_date
due_date
payment_status
recurrence
notes
created_at
updated_at
credit_cards e credit_card_invoices

Cartões de crédito e vale-refeição (VR) e respectivas faturas mensais, escopados por `user_id`.

recurring_rules e recurring_exclusions

Regras de recorrência financeira e exceções mensais, escopadas por `user_id`.

fixed_income_investments

Aplicações de renda fixa (CDB, LCI/LCA, Tesouro, outros), escopadas por `user_id`.

financial_categories

Categorias financeiras por usuário (`user_id`, `is_default`, `fallback_key` em `'income_other' | 'expense_other'`).

Campos:

id
user_id
name
category_type
color
is_default
fallback_key
created_at
dividends

Dividendos e proventos.

Campos:

id
asset_id
event_type
amount_per_unit
quantity_reference
total_amount
announcement_date
ex_date
record_date
payment_date
payment_status
created_at
updated_at
cash_transactions

Movimentações financeiras.

Campos:

id
transaction_type
amount
transaction_date
description
reference_type
reference_id
created_at
patrimonial_snapshots

Histórico patrimonial por usuário, com unicidade `UNIQUE(user_id, reference_date)`.

Campos:

id
user_id
reference_date
cash_balance_cents
investment_value_cents
total_patrimony_cents
total_invested_cents
unrealized_pnl_cents
created_at
updated_at

families, family_members e family_invites

Modelagem de Contas Família sem qualquer alteração estrutural na tabela `users`.

- `families`: `id`, `name`, `created_by_user_id`, `created_at`, `updated_at`.
- `family_members`: `id`, `family_id` (FK -> `families.id` ON DELETE CASCADE), `user_id` (UNIQUE, FK -> `users.id` ON DELETE CASCADE), `role` (`'responsible' | 'member'`), `added_by_user_id`, `joined_at`, `updated_at`. Índice `(family_id, role)`.
- `family_invites`: `id`, `family_id` (FK -> `families.id` ON DELETE CASCADE), `invited_user_id` (FK -> `users.id` ON DELETE CASCADE), `invited_by_user_id`, `role` (`'responsible' | 'member'`), `status` (`'pending' | 'accepted' | 'declined' | 'cancelled'`), `expires_at`, `responded_at`, `created_at`, `updated_at`. Índice único parcial `idx_family_invites_pending_unique` em `(family_id, invited_user_id) WHERE status = 'pending'`.

O papel familiar (`family_members.role`) não entra no JWT; é verificado diretamente no PostgreSQL pelo middleware `requireFamilyResponsible`, populando `req.familyContext`.
6.3. Regras de modelagem
Utilizar foreign keys.
Criar índices para filtros frequentes.
Utilizar constraints.
Evitar duplicidade de registros.
Preservar histórico de operações.
Evitar exclusões que provoquem perda de integridade.
Utilizar transações para operações compostas.
Utilizar datas em formato ISO 8601.
Definir convenção de armazenamento de horários e datas.
Utilizar migrations SQL versionadas.

A estrutura apresentada é conceitual. O schema definitivo deverá ser elaborado durante a implementação, considerando as regras financeiras e os relacionamentos necessários.

6.4. Migrações

As alterações estruturais deverão ser realizadas por migrations SQL versionadas em `apps/api/src/database/migrations/` (ex.: `001_initial_schema.sql` ... `016_multi_user_accounts.sql`).

As migrations versionadas no Git contêm apenas DDL e metadados estruturais não sensíveis (nenhuma senha, hash ou segredo é commitado).

Adicionalmente, o `migrator.ts` suporta um diretório local privado opcional (`LOCAL_MIGRATIONS_DIR` ou `apps/api/src/database/local-migrations/`, ambos ignorados pelo `.gitignore`), registrando eventuais scripts locais em `_migrations` com prefixo `local:` (executados após as migrations públicas e ignorados silenciosamente quando ausentes).

O sistema deverá registrar quais migrations foram executadas em `_migrations`.

Não realizar alterações estruturais diretamente no banco sem migration.

7. MOTOR FINANCEIRO
7.1. Objetivo

Centralizar as regras de cálculo financeiro.

O motor deverá ser independente da camada HTTP e do banco de dados.

7.2. Preço médio

O sistema deverá calcular o preço médio dos ativos considerando:

Quantidade adquirida.
Preço unitário.
Custos de aquisição.
Operações de venda.
Eventos corporativos suportados.

A metodologia deverá ser documentada e testada.

7.3. Lucro realizado

O lucro realizado deverá considerar:

Valor da venda.
Custo de aquisição correspondente.
Custos e taxas.
Quantidade negociada.
7.4. Lucro não realizado

O lucro não realizado deverá considerar:

Quantidade atual.
Preço médio.
Cotação atual.
Custos considerados pela metodologia adotada.
7.5. Rentabilidade

O sistema deverá distinguir:

Rentabilidade.
Aportes.
Resgates.
Valorização.
Rendimentos.
Dividendos.

Aportes não poderão ser contabilizados como rentabilidade positiva.

A rentabilidade da carteira deverá utilizar metodologia adequada para fluxos financeiros, evitando distorções causadas por aportes e retiradas.

A metodologia de rentabilidade temporal ou ponderada por dinheiro deverá ser formalizada antes da implementação dos relatórios.

7.6. Patrimônio

O patrimônio deverá considerar:

Saldo financeiro disponível.
Valor atual dos investimentos.
Outros ativos patrimoniais suportados.

Transferências entre dinheiro disponível e investimentos não deverão duplicar patrimônio.

Dividendos recebidos deverão ser contabilizados uma única vez.

7.7. Dividendos

O sistema deverá diferenciar:

Anunciados.
Previstos.
Recebidos.
Cancelados.

Os valores previstos deverão considerar a quantidade elegível do ativo na data de referência aplicável.

O sistema deverá respeitar a data-com e a data de pagamento.

7.8. Testabilidade

Todas as regras financeiras deverão possuir testes unitários.

Os testes deverão contemplar:

Compras.
Vendas.
Preço médio.
Lucro realizado.
Lucro não realizado.
Dividendos.
Aportes.
Resgates.
Rentabilidade.
Patrimônio.
Precisão decimal.
8. API REST
8.1. Padrão

Utilizar API REST versionada.

Prefixo:

/api/v1

Formato de comunicação:

JSON.

8.2. Endpoints principais
Autenticação (/api/v1/auth)

GET /api/v1/auth/status (público — retorna authenticated, user, registrationMode)

POST /api/v1/auth/login (público, com authRateLimiter)

POST /api/v1/auth/register (público, com authRateLimiter; habilitado quando registration_mode === 'open')

POST /api/v1/auth/logout

GET /api/v1/auth/me (requer requireAuth)

PATCH /api/v1/auth/me (requer requireAuth)

POST /api/v1/auth/change-password (requer requireAuth — incrementa token_version)

Usuários — Administração (/api/v1/users — requer requireAuth + requireAdmin)

GET /api/v1/users

POST /api/v1/users

PATCH /api/v1/users/:id

DELETE /api/v1/users/:id (exige currentPassword do admin)

Dashboard (requer requireAuth)

GET /api/v1/dashboard

GET /api/v1/dashboard/summary

GET /api/v1/dashboard/evolution

Finanças

GET /api/v1/finance/incomes

POST /api/v1/finance/incomes

PUT /api/v1/finance/incomes/:id

DELETE /api/v1/finance/incomes/:id

GET /api/v1/finance/expenses

POST /api/v1/finance/expenses

PUT /api/v1/finance/expenses/:id

DELETE /api/v1/finance/expenses/:id

GET /api/v1/finance/transactions

Investimentos

GET /api/v1/investments/assets

POST /api/v1/investments/assets

GET /api/v1/investments/assets/:id

PUT /api/v1/investments/assets/:id

DELETE /api/v1/investments/assets/:id

GET /api/v1/investments/transactions

POST /api/v1/investments/transactions

PUT /api/v1/investments/transactions/:id

DELETE /api/v1/investments/transactions/:id

GET /api/v1/investments/portfolio

GET /api/v1/investments/portfolio/evolution

Dividendos

GET /api/v1/dividends

POST /api/v1/dividends

PUT /api/v1/dividends/:id

DELETE /api/v1/dividends/:id

GET /api/v1/dividends/upcoming

GET /api/v1/dividends/history

Relatórios

GET /api/v1/reports/patrimony

GET /api/v1/reports/investments

GET /api/v1/reports/finance

GET /api/v1/reports/dividends

Backup (requer requireAuth; endpoints físicos restritos a requireAdmin)

POST /api/v1/backup (admin)

GET /api/v1/backup (admin)

GET /api/v1/backup/:filename/download (admin)

POST /api/v1/backup/restore (admin + sensitiveRateLimiter + requirePasswordConfirmation)

GET /api/v1/backup/export (portabilidade JSON do usuário autenticado)

POST /api/v1/backup/import (portabilidade JSON do usuário autenticado + sensitiveRateLimiter + requirePasswordConfirmation)

Configurações (requer requireAuth)

GET /api/v1/settings (preferências do usuário autenticado)

PUT /api/v1/settings (preferências do usuário autenticado)

GET /api/v1/settings/system (admin — allowedOrigins, registrationMode)

PUT /api/v1/settings/system (admin — allowedOrigins, registrationMode)

Contas Família (/api/v1/family — requer requireAuth; rotas de gestão e visão consolidada exigem requireFamilyResponsible)

GET /api/v1/family (estado familiar do usuário autenticado, membros e convites recebidos; sem dados financeiros)

POST /api/v1/family (cria família e torna criador responsible)

PATCH /api/v1/family (responsible — renomeia família)

DELETE /api/v1/family (responsible + currentPassword — dissolve família preservando contas e dados pessoais)

POST /api/v1/family/leave (sai da família; bloqueia último responsável com outros membros e dissolve se único)

GET /api/v1/family/invites/received (convites pendentes recebidos)

POST /api/v1/family/invites (responsible — convida conta existente com validade de 7 dias)

DELETE /api/v1/family/invites/:id (responsible — cancela convite pendente)

POST /api/v1/family/invites/:id/accept (convidado — aceita convite e cancela demais convites pendentes)

POST /api/v1/family/invites/:id/decline (convidado — recusa convite)

POST /api/v1/family/members/create-account (responsible — cria conta member com seed padrão já vinculada, respeitando registration_mode)

PATCH /api/v1/family/members/:userId (responsible — promove/rebaixa papel familiar)

DELETE /api/v1/family/members/:userId (responsible — remove integrante da família)

GET /api/v1/family/dashboard/summary (responsible — patrimônio consolidado + members_breakdown; ?memberId=)

GET /api/v1/family/dashboard/evolution (responsible — evolução temporal consolidada com carry-forward; ?period=&memberId=)

GET /api/v1/family/dashboard/events (responsible — próximos eventos com titular; ?days=&memberId=)

GET /api/v1/family/finance/summary (responsible — caixa, resumo mensal, faturas abertas e spending_by_member; ?year=&month=&memberId=)

GET /api/v1/family/finance/expenses (responsible — despesas enriquecidas inline com member, categoria e cartão; ?startDate=&endDate=&memberId=&paymentStatus=&categoryName=)

GET /api/v1/family/finance/incomes (responsible — receitas enriquecidas inline com member e categoria; ?startDate=&endDate=&memberId=)

GET /api/v1/family/finance/analytics (responsible — analytics por mês e por categoria agrupada por LOWER(TRIM(name)) + member_spending; ?mode=&year=&month=&memberId=)

GET /api/v1/family/credit-cards (responsible — cartões de crédito e VR da família com titular e alertas; ?memberId=)

GET /api/v1/family/credit-cards/:cardId/invoices/:month (responsible — detalhe read-only da fatura/extrato VR de cartão da família)

GET /api/v1/family/credit-cards/:cardId/analytics (responsible — analytics read-only de cartão da família)

GET /api/v1/family/investments/portfolio (responsible — carteira de renda variável consolidada por ticker e detalhada por membro; ?memberId=)

GET /api/v1/family/investments/fixed-income (responsible — renda fixa da família respeitando CDI individual; ?memberId=)

GET /api/v1/family/dividends (responsible — proventos futuros, histórico e métricas consolidadas; ?year=&memberId=)

8.3. Validação

Todas as entradas deverão ser validadas com Zod.

A validação deverá ocorrer no backend, independentemente das validações existentes no frontend.

8.4. Padronização de respostas

As respostas deverão seguir um padrão consistente.

Sucesso:

{ "success": true, "data": {} }

Erro:

{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "Descrição do erro" } }

8.5. Documentação

Utilizar OpenAPI para documentar a API.

A documentação deverá apresentar:

Endpoints.
Métodos HTTP.
Parâmetros.
Schemas.
Respostas.
Erros possíveis.
9. BACKUP E RESTAURAÇÃO
9.1. Objetivo

Garantir a segurança e portabilidade das informações financeiras.

9.2. Backup SQLite (Administradores)

O sistema deverá permitir criar, listar, baixar e restaurar backups físicos completos do banco, restrito a usuários com papel `admin` (já que o arquivo `aureon.db` contém os dados de todas as contas).

A estratégia deverá utilizar mecanismo consistente de backup do SQLite.

Não copiar diretamente apenas o arquivo principal enquanto o banco estiver em uso, pois o WAL pode conter alterações ainda não consolidadas.

9.3. Portabilidade JSON por Usuário

O sistema deverá permitir que qualquer usuário autenticado exporte e importe exclusivamente os seus próprios dados em JSON (`version: '2.0'`, mantendo leitura retrocompatível da `'1.0'`).

O arquivo deverá conter:

Versão do formato (`2.0` ou `1.0`).
Data de exportação e versão da aplicação.
Categorias, cartões de crédito/VR, faturas, regras e exclusões de recorrência, receitas, despesas, movimentações de caixa, ativos, cotações, operações de investimento, posições, dividendos, renda fixa, snapshots patrimoniais e preferências do usuário (`userSettings`).

Na importação JSON (`importForUser`):
- Exigir confirmação da senha atual (`currentPassword`).
- Remover apenas os registros do `user_id` autenticado em ordem reversa de chaves estrangeiras.
- Gerar novos UUIDs e remapear todas as referências internas (`idMap`) antes da inserção para impedir colisões de chave primária com dados de outras contas no mesmo banco.
9.4. Restauração

Antes de restaurar:

Validar o arquivo.
Verificar versão do formato.
Verificar estrutura.
Verificar integridade.
Criar backup preventivo do banco atual.
Executar restauração.
Validar integridade após a restauração.

A restauração deverá ser uma operação atômica sempre que possível.

9.5. Segurança
Exigir papel admin e confirmação de senha atual (`currentPassword`) para restauração física do banco SQLite.
Exigir confirmação de senha atual (`currentPassword`) para importação JSON de conta.
Não sobrescrever o banco atual sem confirmação explícita e backup preventivo.
Validar arquivos importados com Zod (`jsonExportSchema`).
Evitar path traversal.
Limitar tamanho de arquivos.
Não executar conteúdo arbitrário importado.
Registrar operações de backup e restauração.
10. INTEGRAÇÕES EXTERNAS
10.1. Diretrizes

O funcionamento essencial do sistema não deverá depender de serviços externos.

As integrações serão opcionais.

10.2. Cotações

A arquitetura deverá permitir integração com provedores externos de cotações.

Responsabilidades:

Consultar cotação.
Registrar fonte.
Registrar data e horário de referência.
Armazenar histórico.
Permitir atualização manual.
Tratar indisponibilidade.
Evitar consultas desnecessárias.
10.3. Dividendos

A primeira versão deverá permitir cadastro manual.

A arquitetura deverá permitir integração futura com provedores externos.

Nenhuma integração será obrigatória para o funcionamento do sistema.

10.4. Tratamento de indisponibilidade

Quando uma API externa estiver indisponível:

A aplicação deverá continuar funcionando.
Os dados previamente armazenados deverão continuar acessíveis.
O sistema deverá informar que a cotação pode estar desatualizada.
O usuário deverá conseguir atualizar manualmente os valores.
11. INTERFACE E EXPERIÊNCIA DO USUÁRIO
11.1. Navegação

A navegação deverá contemplar:

Rotas públicas: Login (/login) e Cadastro (/register).
Dashboard (/).
Finanças (/finances).
Cartões de Crédito e VR (/cards).
Investimentos (/investments, /stocks e histórico de operações).
Dividendos (/dividends).
Família (/family — visível no menu lateral apenas para usuários vinculados a uma família).
Configurações e Backup (/settings), Conta Família (/settings/family), Categorias (/settings/categories), Minha Conta (/settings/account) e Gerenciar Usuários (/settings/users, restrito a admin).
11.2. Dashboard

O dashboard deverá apresentar:

Patrimônio total.
Saldo disponível.
Total investido.
Resultado da carteira.
Evolução patrimonial.
Rendimentos mensais.
Despesas mensais.
Dividendos recebidos.
Dividendos previstos.
Distribuição patrimonial.
Desempenho dos ativos.
11.3. Responsividade

A interface deverá funcionar em:

Desktop.
Notebook.
Tablet.
Smartphone.

Deverá adaptar:

Navegação.
Cards.
Gráficos.
Tabelas.
Formulários.
Filtros.
Indicadores.
11.4. Design system

Utilizar Styled Components.

Centralizar:

Cores.
Tipografia.
Espaçamentos.
Bordas.
Sombras.
Breakpoints.
Temas.

Criar componentes reutilizáveis.

Exemplos:

Button.
Input.
Select.
Card.
Modal.
Table.
Badge.
Tooltip.
DatePicker.
ChartContainer.
EmptyState.
LoadingState.
12. TESTES E QUALIDADE
12.1. Ferramentas
Vitest.
Supertest.
ESLint.
Prettier.
TypeScript Strict Mode.
12.2. Testes unitários

Priorizar:

Motor financeiro.
Cálculo de preço médio.
Cálculo de rentabilidade.
Cálculo de patrimônio.
Cálculo de dividendos.
Validações.
Serviços de negócio.
12.3. Testes de integração

Testar:

Endpoints.
Repositories.
Operações SQLite.
Transações.
Migrações.
Backup.
Restauração.
12.4. Testes de interface

Testar os principais fluxos:

Cadastro de rendimentos.
Cadastro de despesas.
Cadastro de ativos.
Registro de compras.
Registro de vendas.
Cadastro de dividendos.
Visualização do dashboard.
Exportação.
Restauração.
12.5. Qualidade
Não ignorar erros de TypeScript.
Não utilizar any sem justificativa.
Evitar duplicação de regras de negócio.
Manter funções pequenas e testáveis.
Manter padrões de nomenclatura.
Executar lint e testes antes de concluir tarefas.
Não considerar uma funcionalidade concluída sem seus testes correspondentes.
13. SEGURANÇA
13.1. Segurança da aplicação
Utilizar Helmet.
Validar entradas com Zod.
Utilizar prepared statements e isolamento estrito `WHERE user_id = ?` em todas as queries de domínio (retornando `404` em acessos cruzados entre contas para evitar IDOR).
Autenticar requisições protegidas com `requireAuth` (JWT HS256 em Cookie `HttpOnly` ou `Bearer` token) e validar `is_active` e `token_version` no banco.
Restringir rotas administrativas com `requireAdmin`.
Exigir confirmação de senha (`requirePasswordConfirmation`) em operações destrutivas.
Tratar erros sem expor informações internas.
Restringir métodos HTTP.
Configurar limites de requisições (`generalRateLimiter`, `authRateLimiter`, `sensitiveRateLimiter`).
Validar origem das requisições (`originValidator`).
Não expor o banco diretamente nem versionar credenciais/chaves no Git.
13.2. Segurança de rede
Não expor publicamente por padrão.
Permitir acesso pela rede local mediante configuração (`system_settings.allowed_origins` + `COOKIE_SECURE=auto`).
Restringir o acesso por firewall quando possível.
Validar Host e Origin.
Configurar `Access-Control-Allow-Credentials: true` apenas para origens permitidas e `SameSite=Lax` no cookie de sessão.
13.3. Dados
Armazenar dados localmente.
Não enviar informações financeiras desnecessárias a serviços externos.
Manter backups.
Validar arquivos importados.
Proteger operações de restauração.
Registrar erros relevantes.
14. LOGS E MONITORAMENTO

Utilizar Pino.

Registrar:

Inicialização.
Encerramento.
Erros.
Falhas de persistência.
Migrações.
Backups.
Restaurações.
Falhas de integração externa.

Não registrar informações financeiras sensíveis desnecessariamente.

Os logs deverão possuir níveis apropriados:

debug
info
warn
error
15. REQUISITOS NÃO FUNCIONAIS
Performance
Consultas eficientes.
Índices adequados.
Carregamento rápido do dashboard.
Paginação quando necessária.
Cache de consultas quando apropriado.
Confiabilidade
Transações financeiras.
Integridade referencial.
Backup consistente.
Recuperação de falhas.
Migrações versionadas.
Usabilidade
Interface intuitiva.
Navegação consistente.
Formulários simples.
Feedback visual.
Responsividade.
Compatibilidade
Navegadores modernos.
Diferentes resoluções.
Dispositivos móveis conectados à rede local.
Manutenção
Código modular.
Tipagem forte.
Testes automatizados.
Documentação.
Separação de responsabilidades.
16. ESTRATÉGIA DE IMPLEMENTAÇÃO

A implementação deverá seguir uma sequência que respeite as dependências entre os módulos.

Fase 1 — Fundação
Configuração do monorepo.
Configuração do npm.
Configuração do TypeScript.
Configuração do Vite.
Configuração do React.
Configuração do Express.
Configuração do Docker.
Configuração do SQLite.
Implementação das migrations.
Implementação do tratamento de erros.
Configuração de testes.
Fase 2 — Estrutura financeira
Modelagem do banco.
Categorias.
Rendimentos.
Despesas.
Movimentações.
Regras de saldo.
Testes financeiros.
Fase 3 — Investimentos
Cadastro de ativos.
Compras.
Vendas.
Preço médio.
Posições.
Lucro realizado.
Lucro não realizado.
Histórico.
Fase 4 — Dividendos
Cadastro de proventos.
Previsões.
Recebimentos.
Histórico.
Calendário.
Fase 5 — Dashboard e análises
Consolidação patrimonial.
Indicadores.
Evolução.
Gráficos.
Comparações mensais.
Distribuição patrimonial.
Fase 6 — Backup e relatórios
Backup SQLite.
Exportação JSON.
Importação JSON.
Restauração.
Relatórios.
Exportação CSV.
Fase 7 — Finalização
Responsividade.
Segurança de rede.
Docker Compose de produção.
Testes de integração.
Documentação.
Validação geral.

A sequência poderá ser ajustada conforme as dependências identificadas durante a decomposição em Tasks.

17. DECISÕES ARQUITETURAIS

As seguintes decisões deverão ser respeitadas durante a implementação:

Utilizar React com TypeScript no frontend.
Utilizar Vite como ferramenta de build.
Utilizar Styled Components.
Utilizar Node.js com Express no backend.
Utilizar SQLite como banco de dados.
Utilizar node:sqlite para acesso ao banco, após validação da versão fixada do Node.js.
Utilizar SQL puro.
Não utilizar ORM.
Utilizar decimal.js para cálculos financeiros.
Utilizar Zod para validação.
Utilizar TanStack Query no frontend.
Utilizar React Hook Form nos formulários.
Utilizar Recharts nos gráficos.
Utilizar pnpm Workspaces.
Utilizar Docker Compose.
Utilizar um container principal para aplicação.
Persistir o SQLite fora do container.
Permitir acesso pela rede local mediante configuração.
Utilizar API REST.
Manter o motor financeiro independente do Express e do SQLite.
Não utilizar microsserviços.
Não utilizar infraestrutura em nuvem obrigatória.
Não implementar integração com corretoras ou B3.
Não implementar módulo de Imposto de Renda.
18. PONTOS QUE PRECISAM SER FORMALIZADOS ANTES DA IMPLEMENTAÇÃO

Os seguintes pontos deverão ser detalhados em decisões técnicas específicas ou documentos complementares:

Schema SQL definitivo.
Estratégia definitiva de representação monetária.
Política de arredondamento.
Metodologia de cálculo de rentabilidade.
Regras para desdobramentos, grupamentos e bonificações.
Regras para operações de venda e cálculo de custo.
Tratamento de datas-com e datas de pagamento.
Modelo de movimentações financeiras.
Política de snapshots patrimoniais.
Estratégia de atualização de cotações.
Estratégia de proteção de acesso pela rede local.
Mecanismo de backup e restauração.
Versão exata do Node.js.
Política de migrações e compatibilidade de backups.

Essas definições deverão ser documentadas antes de implementar os módulos que dependem delas.

19. CRITÉRIOS DE CONCLUSÃO TÉCNICA

A infraestrutura será considerada pronta quando:

O monorepo estiver configurado.
Frontend e backend estiverem configurados.
TypeScript estiver configurado em modo strict.
O Express estiver operacional.
O SQLite estiver acessível.
As migrations estiverem funcionando.
O Docker Compose iniciar corretamente.
Os dados persistirem após reinicialização dos containers.
O frontend for servido pelo backend em produção.
A API REST estiver documentada.
Os testes automatizados estiverem funcionando.
A aplicação puder ser acessada pelo computador.
A aplicação puder ser acessada pelo celular na rede local.
O mecanismo de proteção de acesso estiver implementado.
O backup e a restauração estiverem funcionando.
Os cálculos financeiros possuírem cobertura de testes adequada.
20. RELAÇÃO COM O PRD E GERAÇÃO DE TASKS

Esta TechSpec complementa o PRD do AUREON.

O PRD define o que o produto deve fazer.

A TechSpec define como o produto deverá ser construído.

As Tasks deverão ser derivadas dos dois documentos.

Cada Task deverá:

Referenciar um ou mais requisitos funcionais do PRD.
Referenciar as decisões técnicas pertinentes da TechSpec.
Possuir objetivo claro.
Definir escopo.
Definir critérios de aceitação.
Identificar dependências.
Identificar arquivos ou módulos envolvidos, quando possível.
Definir testes necessários.
Evitar duplicidade de implementação.
Respeitar as decisões arquiteturais estabelecidas.

O agente responsável pela criação das Tasks deverá ler integralmente o PRD e a TechSpec antes de iniciar a decomposição.

Não deverá introduzir tecnologias, bibliotecas ou padrões arquiteturais que contrariem as decisões estabelecidas sem justificar formalmente a necessidade.

RESULTADO ESPERADO

Construir uma aplicação financeira pessoal local, modular, responsiva e confiável.

O AUREON deverá permitir que múltiplos usuários em uma mesma instalação local controlem suas finanças de forma isolada, acompanhem investimentos, visualizem lucros e prejuízos, monitorem dividendos e compreendam a evolução do seu patrimônio.

A aplicação deverá ser executada por Docker Compose, utilizando Node.js, Express, React, TypeScript e SQLite.

Os dados deverão permanecer armazenados localmente, com mecanismos de backup físico (para administradores) e portabilidade JSON por conta.

A arquitetura deverá priorizar simplicidade, integridade financeira, isolamento entre contas, facilidade de manutenção e possibilidade de evolução futura.

FIM DA TECHSPEC — AUREON v2.0