// Testes de POST /admin/pedidos/:id/cancelar (A4) com banco mockado,
// seguindo o padrão dos testes de productVariants.test.js.

const assert = require("node:assert/strict");
const { test } = require("node:test");

let cenario = "pendente"; // 'inexistente' | 'cancelado' | 'pendente' | 'confirmado'
let estoqueAtual = 5;
const atualizacoesEstoque = [];
const movimentacoes = [];
const statusAtualizados = [];
const conexao = {
    async beginTransaction() {},
    async commit() {},
    async rollback() {},
    release() {},
    async query(sql, parametros) {
        if (/SELECT id, status FROM pedidos WHERE id = \? FOR UPDATE/i.test(sql)) {
            if (cenario === "inexistente") return [[], []];
            return [[{ id: parametros[0], status: cenario }], []];
        }
        if (/SELECT variacao_id AS variacaoId, quantidade FROM itens_pedido/i.test(sql)) {
            return [[{ variacaoId: 11, quantidade: 3 }], []];
        }
        if (/SELECT estoque FROM variacoes_produtos WHERE id = \? FOR UPDATE/i.test(sql)) {
            return [[{ estoque: estoqueAtual }], []];
        }
        if (/UPDATE variacoes_produtos SET estoque/i.test(sql)) {
            atualizacoesEstoque.push(parametros);
            return [{ affectedRows: 1 }, []];
        }
        if (/INSERT INTO movimentacoes_estoque/i.test(sql)) {
            movimentacoes.push(parametros);
            return [{ insertId: 1 }, []];
        }
        if (/UPDATE pedidos SET status = 'cancelado'/i.test(sql)) {
            statusAtualizados.push(parametros);
            return [{ affectedRows: 1 }, []];
        }
        throw new Error(`Consulta de teste inesperada: ${sql}`);
    }
};
const fakeDb = {
    promise() {
        return {
            getConnection: async () => conexao,
            async query() {
                throw new Error("query direta inesperada");
            }
        };
    }
};
const dbPath = require.resolve("../database/connection");
require.cache[dbPath] = {
    id: dbPath,
    filename: dbPath,
    loaded: true,
    exports: fakeDb
};
const commerceController = require("../controllers/commerceController");

function resposta() {
    return {
        codigo: 200,
        status(codigo) {
            this.codigo = codigo;
            return this;
        },
        json(body) {
            this.body = body;
            return this;
        }
    };
}

function requisicaoCancelar() {
    return { params: { id: "5" }, usuario: { id: 7 } };
}

test("cancelar pedido inexistente retorna 404", async () => {
    cenario = "inexistente";
    const res = resposta();

    await commerceController.cancelarPedido(requisicaoCancelar(), res);

    assert.equal(res.codigo, 404);
});

test("cancelar pedido já cancelado retorna 409", async () => {
    cenario = "cancelado";
    const res = resposta();

    await commerceController.cancelarPedido(requisicaoCancelar(), res);

    assert.equal(res.codigo, 409);
    assert.equal(statusAtualizados.length, 0);
});

test("cancelar pedido pendente só muda o status, sem tocar no estoque", async () => {
    cenario = "pendente";
    const res = resposta();

    await commerceController.cancelarPedido(requisicaoCancelar(), res);

    assert.equal(res.codigo, 200);
    assert.equal(res.body.status, "cancelado");
    assert.equal(atualizacoesEstoque.length, 0);
    assert.equal(movimentacoes.length, 0);
    assert.deepEqual(statusAtualizados.at(-1), [5]);
});

test("cancelar pedido confirmado estorna o estoque com movimentação de entrada", async () => {
    cenario = "confirmado";
    estoqueAtual = 5;
    const res = resposta();

    await commerceController.cancelarPedido(requisicaoCancelar(), res);

    assert.equal(res.codigo, 200);
    assert.equal(res.body.status, "cancelado");
    // Estoque 5 + 3 unidades do item = 8.
    assert.deepEqual(atualizacoesEstoque.at(-1), [8, 11]);
    // (variacao_id, usuario_id, pedido_id, quantidade, anterior, posterior)
    assert.deepEqual(movimentacoes.at(-1), [11, 7, 5, 3, 5, 8]);
    assert.deepEqual(statusAtualizados.at(-1), [5]);
});
