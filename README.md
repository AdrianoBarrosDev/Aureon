# Aureon

Sistema de Gestão Financeira Pessoal e Investimentos.

## Estrutura do Projeto

Monorepo com npm workspaces:

- `apps/api` — Backend Node.js + Express + Prisma (PostgreSQL / Neon)
- `apps/web` — Frontend React + Vite + TypeScript
- `packages/shared` — Tipos e utilitários compartilhados

---

## Como Subir com Docker

### Pré-requisitos
- [Docker](https://www.docker.com/) e Docker Compose

### Subindo a aplicação completa (`postgres` + `api` + `web`)

```bash
docker compose up -d --build
```

Ao subir, a API executa automaticamente `prisma migrate deploy` no PostgreSQL local e a stack fica disponível em:
- **Frontend (Web):** `http://localhost:8081` (também acessível pelo celular na mesma rede em `http://<IP-DO-PC>:8081`)
- **Backend (API):** `http://localhost:3000` (e via proxy reverso em `http://localhost:8081/api/v1`)
- **Healthcheck:** `http://localhost:8081/health` (ou `http://localhost:3000/health`)
- **PostgreSQL:** `localhost:5433`

As portas podem ser personalizadas via `.env` na raiz (`WEB_PORT`, `API_PORT`, `POSTGRES_PORT`).

### Persistência de dados
Os dados do PostgreSQL são mantidos no volume Docker nomeado `pgdata`.

### Comandos úteis (Docker)

```bash
# Ver status dos containers
docker compose ps

# Ver logs de todos os serviços (ou de um específico: api, web, postgres)
docker compose logs -f

# Parar os containers (mantendo o banco no volume pgdata)
docker compose down
```

---

## Como Subir sem Docker (Desenvolvimento)

### Pré-requisitos
- **Node.js 22/24+**
- **npm**
- PostgreSQL local (ex.: `docker compose up -d postgres` na porta `5433`) ou banco Neon configurado em `.env`

### 1. Instalar dependências e aplicar migrations

```bash
npm install
npm run db:migrate:deploy
```

### 2. Modo Desenvolvimento

Inicia API (`http://localhost:3000`) e Frontend (`http://localhost:5173`) em modo watch:

```bash
npm run dev
```

---

## Scripts Disponíveis

```bash
npm run build        # Compila todos os workspaces
npm test             # Executa os testes automatizados
npm run lint         # Executa ESLint
npm run typecheck    # Verifica tipos TypeScript
npm run format:check # Verifica formatação com Prettier
```
