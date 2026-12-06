# Aureon

Sistema de Gestão Financeira Pessoal e Investimentos.

## Estrutura do Projeto

Monorepo com npm workspaces:

- `apps/api` — Backend Node.js + Express + SQLite (`node:sqlite`)
- `apps/web` — Frontend React + Vite + TypeScript
- `packages/shared` — Tipos e utilitários compartilhados

---

## Como Subir com Docker

### Pré-requisitos
- [Docker](https://www.docker.com/) e Docker Compose

### Subindo a aplicação

```bash
docker compose up -d --build
```

A aplicação ficará disponível em:
- `http://localhost:3000` (e também mapeada na porta `5173`)
- Healthcheck: `http://localhost:3000/health`

### Persistência de dados
Os diretórios locais são montados no container:
- `./data` → `/app/data` (banco SQLite `aureon.db`)
- `./backups` → `/app/backups` (backups gerados)
- `./logs` → `/app/logs` (logs da aplicação)

### Comandos úteis (Docker)

```bash
# Ver logs
docker compose logs -f aureon

# Parar o container
docker compose down
```

---

## Como Subir sem Docker

### Pré-requisitos
- **Node.js 24+** (necessário para o módulo nativo `node:sqlite`)
- **npm**

### 1. Instalar dependências

```bash
npm install
```

### 2. Modo Desenvolvimento

Inicia API e Frontend em modo watch:

```bash
npm run dev
```

### 3. Modo Produção (Build local)

Compila todos os workspaces e inicia o servidor (que também serve os arquivos estáticos do frontend):

```bash
npm run build
node apps/api/dist/server.js
```

Por padrão, o servidor sobe na porta `3000` (configurável via variável de ambiente `PORT`, além de `DATA_DIR` e `LOG_LEVEL`).

---

## Scripts Disponíveis

```bash
npm run build        # Compila todos os workspaces
npm test             # Executa os testes automatizados
npm run lint         # Executa ESLint
npm run typecheck    # Verifica tipos TypeScript
npm run format:check # Verifica formatação com Prettier
```
