-- 000-create-database-usuarios.sql
-- Cria o banco MBV_Shop e a tabela `usuarios`, pré-requisitos das migrações
-- 001, 002 e 003. Executar antes de todas as demais, via `npm run migrate`.
-- Idempotente: pode ser executado novamente sem erro.
--
-- Colunas inferidas do código (não inventadas):
--   - authController.js lê/escreve id, nome, email, senha, perfil
--     (INSERT INTO usuarios (nome, email, senha, perfil) ... 'cliente'
--      SELECT id, nome, email, senha, perfil FROM usuarios WHERE email = ?).
--   - authMiddlewares.js lê id, nome, email, perfil por id.
--   - Limites do código: nome 3-30 caracteres, e-mail até 100 caracteres,
--     senha com hash bcrypt (VARCHAR(255) comporta o hash com folga).
--   - A migração 002 exige usuarios.id BIGINT UNSIGNED e aborta se for INT.
--   - criado_em/atualizado_em seguem o padrão das demais tabelas (002);
--     não são lidos pelo código, servem apenas para auditoria.
-- Nenhum usuário é criado aqui: o cadastro público cria clientes e a
-- promoção a admin é feita por promote-user-to-admin.sql.

CREATE DATABASE IF NOT EXISTS MBV_Shop
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE MBV_Shop;

CREATE TABLE IF NOT EXISTS usuarios (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    nome VARCHAR(30) NOT NULL,
    email VARCHAR(100) NOT NULL,
    senha VARCHAR(255) NOT NULL,
    perfil ENUM('cliente', 'admin') NOT NULL DEFAULT 'cliente',
    criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    atualizado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_usuarios_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
