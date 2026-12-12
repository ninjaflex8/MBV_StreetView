USE MBV_Shop;

-- Promove a conta existente do proprietário; o cadastro público segue criando clientes.
-- Substitua SEU_EMAIL_AQUI pelo e-mail da conta existente que deve receber a permissão.
SET @email_admin = 'SEU_EMAIL_AQUI';

UPDATE usuarios
SET perfil = 'admin'
WHERE email = @email_admin;

SELECT ROW_COUNT() AS contas_promovidas;
