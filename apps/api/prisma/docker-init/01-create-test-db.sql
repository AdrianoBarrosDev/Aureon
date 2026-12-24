-- Cria o banco auxiliar para testes automatizados ao inicializar o container local
SELECT 'CREATE DATABASE aureon_test'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'aureon_test')\gexec
