(() => {
  "use strict";

  const token = localStorage.getItem("authToken");
  const content = document.getElementById("adminContent");
  const accessMessage = document.getElementById("accessMessage");
  const message = document.getElementById("adminMessage");
  const productForm = document.getElementById("productForm");
  const productImageInput = document.getElementById("productImage");
  const productImageUrl = document.getElementById("productImageUrl");
  const productHasSizes = document.getElementById("productHasSizes");
  const productImagePreview = document.getElementById("productImagePreview");
  const productImagePreviewImage = document.getElementById("productImagePreviewImage");
  const productImagePreviewName = document.getElementById("productImagePreviewName");
  const confirmDialogElement = document.getElementById("adminConfirmDialog");
  const confirmDialogTitle = document.getElementById("adminConfirmTitle");
  const confirmDialogMessage = document.getElementById("adminConfirmMessage");
  const confirmDialogAccept = document.getElementById("adminConfirmAccept");
  const money = value => Number(value).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  let categorias = [];
  let produtos = [];
  let produtoVariacoesId = null;
  let temporaryImageUrl = null;
  let stockMovements = [];
  let stockMovementsPage = 1;
  let stockMovementsTotal = 0;
  const stockMovementsPageSize = 10;

  function showMessage(text, error = false) {
    message.textContent = text;
    message.classList.toggle("is-error", error);
  }

  function confirmAction({ title, message: details, confirmLabel = "Confirmar", danger = false }) {
    confirmDialogTitle.textContent = title;
    confirmDialogMessage.textContent = details;
    confirmDialogAccept.textContent = confirmLabel;
    confirmDialogAccept.classList.toggle("admin-danger-button", danger);
    confirmDialogElement.showModal();
    return new Promise(resolve => {
      confirmDialogElement.addEventListener("close", () => {
        resolve(confirmDialogElement.returnValue === "confirm");
      }, { once: true });
    });
  }

  confirmDialogElement.addEventListener("click", event => {
    if (event.target === confirmDialogElement) confirmDialogElement.close("cancel");
  });

  function setDefaultSizeOptionForCategory() {
    const category = document.getElementById("productCategory");
    const selectedCategory = category.selectedOptions[0];
    productHasSizes.checked = selectedCategory?.dataset.slug !== "acessorios";
  }

  function resolveImageUrl(imageUrl) {
    if (!imageUrl) return "";
    if (imageUrl.startsWith("/uploads/") || imageUrl.startsWith("/imagens/")) {
      return new URL(imageUrl, window.MBV_API_URL).href;
    }
    if (/^https?:\/\//i.test(imageUrl)) return imageUrl;
    return new URL(`../${imageUrl.replace(/^\/+/, "")}`, document.baseURI).href;
  }

  function showProductImagePreview(imageUrl, label) {
    imageUrl = typeof imageUrl === "string" ? imageUrl : "";
    const isTemporaryImage = imageUrl.startsWith("blob:");
    if (temporaryImageUrl && temporaryImageUrl !== imageUrl) {
      URL.revokeObjectURL(temporaryImageUrl);
      temporaryImageUrl = null;
    }
    if (!imageUrl) {
      productImagePreview.hidden = true;
      productImagePreviewImage.removeAttribute("src");
      productImagePreviewName.textContent = "";
      return;
    }
    if (isTemporaryImage) temporaryImageUrl = imageUrl;
    productImagePreviewImage.src = imageUrl.startsWith("blob:")
        ? imageUrl
        : resolveImageUrl(imageUrl);
    productImagePreviewName.textContent = label;
    productImagePreview.hidden = false;
  }

  productImageInput.addEventListener("change", () => {
    const file = productImageInput.files[0];
    if (!file) {
      showProductImagePreview(productImageUrl.value, productImageUrl.value ? "Imagem atual" : "");
      return;
    }
    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!allowedTypes.includes(file.type) || file.size > 5 * 1024 * 1024) {
      productImageInput.value = "";
      showProductImagePreview(productImageUrl.value, productImageUrl.value ? "Imagem atual" : "");
      showMessage("Selecione uma imagem JPG, PNG ou WebP de até 5 MB.", true);
      return;
    }
    showProductImagePreview(URL.createObjectURL(file), file.name);
  });

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  async function api(path, options = {}) {
    let response;
    try {
      response = await fetch(`${window.MBV_API_URL}${path}`, {
        ...options,
        cache: "no-store",
        headers: {
          ...(options.body && !(options.body instanceof FormData)
              ? { "Content-Type": "application/json" }
              : {}),
          Authorization: `Bearer ${token}`,
          ...(window.MBV_API_HEADERS || {}),
          ...(options.headers || {})
        }
      });
    } catch {
      throw new Error("Não foi possível conectar à API. Verifique o servidor e tente novamente.");
    }

    let body;
    try {
      body = await response.json();
    } catch {
      throw new Error("A API retornou uma resposta inválida.");
    }
    if (response.status === 401) {
      localStorage.removeItem("authToken");
      localStorage.removeItem("userName");
      localStorage.removeItem("userEmail");
      window.location.replace("areadelogin.html");
      throw new Error("Sua sessão expirou. Entre novamente.");
    }
    if (!response.ok) throw new Error(body.message || "Não foi possível concluir a operação.");
    return body;
  }

  function makeTable(headers, rows) {
    const wrapper = element("div", null, "admin-table-wrap");
    const table = element("table", null, "admin-table");
    const thead = document.createElement("thead");
    const heading = document.createElement("tr");
    headers.forEach(label => heading.append(element("th", label)));
    thead.append(heading);
    const tbody = document.createElement("tbody");
    rows.forEach(row => tbody.append(row));
    table.append(thead, tbody);
    wrapper.append(table);
    return wrapper;
  }

  function emptyRow(columnCount, text) {
    const row = document.createElement("tr");
    const cell = element("td", text);
    cell.colSpan = columnCount;
    row.append(cell);
    return row;
  }

  async function loadCategories() {
    const result = await api("/admin/categorias");
    categorias = result.categorias;
    const select = document.getElementById("productCategory");
    select.replaceChildren();
    categorias.filter(category => category.ativo).forEach(category => {
      const option = element("option", category.nome);
      option.value = category.id;
      option.dataset.slug = category.slug;
      select.append(option);
    });
    if (!document.getElementById("productId").value) setDefaultSizeOptionForCategory();
    renderCategories();
  }

  async function loadProducts() {
    const result = await api("/admin/produtos?todos=true");
    produtos = result.produtos;
    renderProducts();
  }

  async function loadDashboard() {
    const result = await api("/admin/dashboard");
    const metrics = document.getElementById("dashboardMetrics");
    metrics.replaceChildren();
    const labels = [
      ["produtos", "Produtos cadastrados"],
      ["produtosAtivos", "Produtos ativos"],
      ["produtosSemEstoque", "Produtos sem estoque"],
      ["produtosEstoqueBaixo", "Produtos com estoque baixo (1–5 un.)"],
      ["unidadesDisponiveis", "Unidades em estoque"],
      ["pedidosPendentes", "Pedidos pendentes"],
      ["pedidosConfirmados", "Pedidos confirmados"]
    ];
    labels.forEach(([key, title]) => {
      const card = element("article", null, "metric-card");
      card.append(element("span", title), element("strong", result.resumo[key]));
      metrics.append(card);
    });
    const movements = makeTable(
        ["Data", "Produto / variação", "Tipo", "Quantidade", "Responsável"],
        result.movimentacoes.length
            ? result.movimentacoes.map(movementRow)
            : [emptyRow(5, "Nenhuma movimentação registrada.")]
    );
    movements.id = "dashboardMovements";
    document.getElementById("dashboardMovements").replaceWith(movements);
  }

  function movementRow(movement) {
    const row = document.createElement("tr");
    const variationLabel = ["único", "unico", "tamanho único", "tamanho unico"]
        .includes(movement.tamanho.trim().toLocaleLowerCase("pt-BR"))
        ? `${movement.produto} — ${movement.cor}`
        : `${movement.produto} — ${movement.tamanho} / ${movement.cor}`;
    [
      new Date(movement.criadoEm).toLocaleString("pt-BR"),
      variationLabel,
      movement.tipo,
      `${movement.quantidade} (${movement.estoqueAnterior} → ${movement.estoquePosterior})`,
      movement.responsavel || "Sistema"
    ].forEach(value => row.append(element("td", value)));
    return row;
  }

  function renderProducts() {
    const rows = produtos.map(product => {
      const row = document.createElement("tr");
      [
        String(product.id),
        product.nome,
        product.categoria.nome,
        money(product.preco),
        product.ativo ? "Ativo" : "Inativo",
        String(product.variacoes.reduce((sum, variation) => sum + variation.estoque, 0))
      ].forEach(value => row.append(element("td", value)));
      const actions = element("td", null, "admin-row-actions");
      const variations = element("button", "Variações / estoque", "admin-small-button");
      variations.type = "button";
      variations.addEventListener("click", () => openVariantManager(product));
      const edit = element("button", "Editar", "admin-small-button");
      edit.type = "button";
      edit.addEventListener("click", () => editProduct(product));
      const deactivate = element("button", product.ativo ? "Desativar" : "Ativar", "admin-small-button");
      deactivate.type = "button";
      deactivate.setAttribute(
          "aria-label",
          `${product.ativo ? "Desativar" : "Ativar"} ${product.nome} (ID ${product.id})`
      );
      deactivate.addEventListener("click", async () => {
        try {
          await api(`/admin/produtos/${product.id}`, {
            method: "PUT",
            body: JSON.stringify({ ativo: !product.ativo })
          });
          await Promise.all([loadProducts(), loadDashboard()]);
          showMessage("Status do produto atualizado.");
        } catch (error) {
          showMessage(error.message, true);
        }
      });
      actions.append(variations, edit, deactivate);
      if (!product.ativo) {
        const remove = element("button", "Excluir definitivamente", "admin-small-button admin-danger-button");
        remove.type = "button";
        remove.setAttribute("aria-label", `Excluir definitivamente ${product.nome} (ID ${product.id})`);
        remove.addEventListener("click", async () => {
          const confirmation = await confirmAction({
            title: `Excluir produto #${product.id}?`,
            message: `Confirme a exclusão permanente de "${product.nome}" (ID ${product.id}). Esta ação não pode ser desfeita.`,
            confirmLabel: "Excluir produto",
            danger: true
          });
          if (!confirmation) return;
          const confirmRelatedRecords = await confirmAction({
            title: "Apagar também os registros vinculados?",
            message: `A exclusão removerá permanentemente o histórico de estoque e todos os pedidos que contenham "${product.nome}" (ID ${product.id}), inclusive outros itens que estejam nesses pedidos. Não será possível recuperar esses dados.`,
            confirmLabel: "Apagar tudo e excluir",
            danger: true
          });
          if (!confirmRelatedRecords) return;
          try {
            await api(`/admin/produtos/${product.id}`, { method: "DELETE" });
           produtos = produtos.filter(item => item.id !== product.id);
           renderProducts();
           showMessage(`"${product.nome}" (ID ${product.id}) foi excluído definitivamente.`);
           try {
             await Promise.all([loadProducts(), loadDashboard()]);
           } catch (error) {
             showMessage(`Produto excluído da tela, mas não foi possível atualizar os dados: ${error.message}`, true);
           }
          } catch (error) {
           showMessage(`"${product.nome}" (ID ${product.id}): ${error.message}`, true);
          }
        });
        actions.append(remove);
      }
      row.append(actions);
      return row;
    });
    document.getElementById("productsTable").replaceChildren(
        makeTable(["ID", "Produto", "Categoria", "Preço", "Status", "Estoque", "Ações"],
            rows.length ? rows : [emptyRow(7, "Nenhum produto cadastrado.")])
    );
  }

  function editProduct(product) {
    document.getElementById("productId").value = product.id;
    document.getElementById("productName").value = product.nome;
    document.getElementById("productDescription").value = product.descricao || "";
    document.getElementById("productPrice").value = product.preco.toFixed(2);
    document.getElementById("productCategory").value = product.categoria.id;
    productImageInput.value = "";
    productImageUrl.value = product.imagemUrl || "";
    showProductImagePreview(product.imagemUrl, product.imagemUrl ? "Imagem atual" : "");
    document.getElementById("productActive").checked = product.ativo;
    productHasSizes.checked = product.controlaTamanho;
    document.getElementById("productSubmit").textContent = "Salvar dados do produto";
    document.getElementById("productCancelEdit").hidden = false;
    renderProductStockEditor(product);
    document.getElementById("productName").focus();
    showMessage(`Editando ${product.nome}. Você também pode ajustar o estoque de cada variação abaixo.`);
  }

  function renderProductStockEditor(product) {
    const section = document.getElementById("productStockEditor");
    const container = document.getElementById("productStockRows");
    section.hidden = false;
    if (!product.variacoes.length) {
      container.replaceChildren(element("p", "Este produto ainda não tem variações de tamanho/cor para ajustar."));
      return;
    }

    const rows = product.variacoes.map(variation => {
      const row = element("div", null, "product-stock-row");
      const variationSize = variation.tamanho || "Único";
      const sizeLabel = ["único", "unico", "tamanho único", "tamanho unico"]
          .includes(variationSize.trim().toLocaleLowerCase("pt-BR"))
          ? "Tamanho único"
          : variationSize;
      const identity = element("div", null, "product-stock-identity");
      identity.append(element("strong", `${sizeLabel} / ${variation.cor}`));
      const current = element("div", null, "product-stock-current");
      current.append(element("span", "Em estoque"), element("strong", String(variation.estoque)));
      const quantityField = element("label", "Nova quantidade", "product-stock-quantity");
      const quantity = document.createElement("input");
      quantity.type = "number";
      quantity.min = "0";
      quantity.max = "1000000";
      quantity.step = "1";
      quantity.value = String(variation.estoque);
      quantity.setAttribute("aria-label", `Nova quantidade para ${product.nome}, ${sizeLabel}, ${variation.cor}`);
      quantityField.append(quantity);

      const save = element("button", "Salvar", "admin-small-button product-stock-save");
      save.type = "button";
      quantity.addEventListener("input", () => {
        save.textContent = "Salvar";
      });
      save.addEventListener("click", async () => {
        const stock = quantity.valueAsNumber;
        if (!Number.isSafeInteger(stock) || stock < 0 || stock > 1000000) {
          showMessage("Informe uma quantidade inteira entre 0 e 1.000.000.", true);
          quantity.focus();
          return;
        }
        if (stock === variation.estoque) {
          showMessage("A quantidade informada é igual ao estoque atual.");
          return;
        }
        try {
          save.disabled = true;
          save.textContent = "Salvando…";
          await api(`/admin/variacoes/${variation.id}/estoque`, {
            method: "PATCH",
            body: JSON.stringify({
              tipo: "ajuste",
              estoque: stock,
              observacao: "Ajuste feito na edição do produto"
            })
          });
          variation.estoque = stock;
          current.querySelector("strong").textContent = String(stock);
          quantity.value = String(stock);
          save.textContent = "Salvo";
          await Promise.all([loadProducts(), loadDashboard()]);
          showMessage(`Estoque de ${sizeLabel} / ${variation.cor} atualizado.`);
        } catch (error) {
          save.textContent = "Salvar";
          showMessage(error.message, true);
        } finally {
          save.disabled = false;
        }
      });
      row.append(identity, current, quantityField, save);
      return row;
    });

    container.replaceChildren(...rows);
  }

  function clearProductForm() {
    productForm.reset();
    document.getElementById("productId").value = "";
    document.getElementById("productActive").checked = true;
    setDefaultSizeOptionForCategory();
    productImageUrl.value = "";
    showProductImagePreview("", "");
    document.getElementById("productSubmit").textContent = "Cadastrar produto";
    document.getElementById("productCancelEdit").hidden = true;
    document.getElementById("productStockEditor").hidden = true;
    document.getElementById("productStockRows").replaceChildren();
  }

  function openVariantManager(product) {
    produtoVariacoesId = product.id;
    document.getElementById("variantProductName").textContent = product.nome;
    document.getElementById("variantManager").hidden = false;
    const sizeField = document.getElementById("variantSizeField");
    const sizeInput = document.getElementById("variantSize");
    sizeField.hidden = !product.controlaTamanho;
    sizeInput.required = product.controlaTamanho;
    sizeInput.disabled = !product.controlaTamanho;
    sizeInput.value = product.controlaTamanho ? "" : "Único";
    document.getElementById("variantSize").placeholder = product.controlaTamanho
        ? "Ex.: P, M, G ou número"
        : "Sem tamanho";
    renderVariants(product);
    document.getElementById("variantManagerTitle").focus?.();
  }

  function renderVariants(product) {
    const rows = product.variacoes.map(variation => {
      const row = document.createElement("tr");
      row.append(element("td", String(variation.id)));
      const sizeCell = document.createElement("td");
      const size = document.createElement("input");
      size.value = variation.tamanho;
      size.maxLength = 30;
      size.setAttribute("aria-label", `Tamanho da variação ${variation.id}`);
      if (product.controlaTamanho) {
        sizeCell.append(size);
      } else {
        sizeCell.textContent = "Sem tamanho";
      }
      row.append(sizeCell);
      const colorCell = document.createElement("td");
      const color = document.createElement("input");
      color.value = variation.cor;
      color.maxLength = 40;
      color.setAttribute("aria-label", `Cor da variação ${variation.id}`);
      colorCell.append(color);
      row.append(colorCell, element("td", String(variation.estoque)));
      const actions = element("td", null, "admin-row-actions");
      const saveVariation = element("button", "Salvar variação", "admin-small-button");
      saveVariation.type = "button";
      saveVariation.addEventListener("click", async () => {
        try {
          await api(`/admin/variacoes/${variation.id}`, {
            method: "PUT",
            body: JSON.stringify({
              tamanho: product.controlaTamanho ? size.value : "Único",
              cor: color.value
            })
          });
          await loadProducts();
          const updated = produtos.find(item => item.id === produtoVariacoesId);
          if (updated) renderVariants(updated);
          showMessage("Variação atualizada.");
        } catch (error) {
          showMessage(error.message, true);
        }
      });
      const adjustmentType = document.createElement("select");
      adjustmentType.setAttribute(
          "aria-label",
          `Tipo de ajuste para ${product.controlaTamanho ? `${variation.tamanho}, ` : ""}${variation.cor}`
      );
      [["entrada", "Entrada"], ["saida", "Saída"], ["ajuste", "Definir total"]].forEach(([value, label]) => {
        const option = element("option", label);
        option.value = value;
        adjustmentType.append(option);
      });
      const quantity = document.createElement("input");
      quantity.type = "number";
      quantity.min = "0";
      quantity.step = "1";
      quantity.value = "1";
      quantity.setAttribute(
          "aria-label",
          `Quantidade para ${product.controlaTamanho ? `${variation.tamanho}, ` : ""}${variation.cor}`
      );
      const adjust = element("button", "Salvar estoque", "admin-small-button");
      adjust.type = "button";
      adjust.addEventListener("click", async () => {
        const tipo = adjustmentType.value;
        const amount = Number(quantity.value);
        if (!Number.isSafeInteger(amount) || amount < (tipo === "ajuste" ? 0 : 1)) {
          showMessage("Informe uma quantidade inteira válida.", true);
          return;
        }
        try {
          await api(`/admin/variacoes/${variation.id}/estoque`, {
            method: "PATCH",
            body: JSON.stringify(tipo === "ajuste" ? { tipo, estoque: amount } : { tipo, quantidade: amount })
          });
          await Promise.all([loadProducts(), loadDashboard()]);
          const updated = produtos.find(item => item.id === produtoVariacoesId);
          if (updated) renderVariants(updated);
          showMessage("Estoque atualizado e movimentação registrada.");
        } catch (error) {
          showMessage(error.message, true);
        }
      });
      const remove = element("button", "Remover", "admin-small-button");
      remove.type = "button";
      remove.addEventListener("click", async () => {
        if (!await confirmAction({
          title: "Remover variação?",
          message: "Esta variação só pode ser removida se estiver sem estoque e sem histórico de pedidos.",
          confirmLabel: "Remover variação",
          danger: true
        })) return;
        try {
          await api(`/admin/variacoes/${variation.id}`, { method: "DELETE" });
          await loadProducts();
          const updated = produtos.find(item => item.id === produtoVariacoesId);
          if (updated) renderVariants(updated);
          showMessage("Variação removida.");
        } catch (error) {
          showMessage(error.message, true);
        }
      });
      actions.append(saveVariation, adjustmentType, quantity, adjust, remove);
      row.append(actions);
      return row;
    });
    document.getElementById("variantsTable").replaceChildren(
        makeTable(["ID", "Tamanho", "Cor", "Estoque", "Ajustar"],
            rows.length ? rows : [emptyRow(5, "Nenhuma variação cadastrada.")])
    );
  }

  function renderCategories() {
    const rows = categorias.map(category => {
      const row = document.createElement("tr");
      row.append(element("td", String(category.id)));
      const nameCell = document.createElement("td");
      const name = document.createElement("input");
      name.value = category.nome;
      name.maxLength = 80;
      name.className = "category-name-input";
      name.setAttribute("aria-label", `Nome da categoria ${category.nome}`);
      nameCell.append(name);
      row.append(nameCell, element("td", String(category.quantidadeProdutos)));
      const status = document.createElement("td");
      const active = document.createElement("input");
      active.type = "checkbox";
      active.checked = category.ativo;
      active.setAttribute("aria-label", `Categoria ${category.nome} ativa`);
      status.append(active);
      row.append(status);
      const actions = element("td", null, "admin-row-actions");
      const save = element("button", "Salvar", "admin-small-button");
      save.type = "button";
      save.addEventListener("click", async () => {
        try {
          await api(`/admin/categorias/${category.id}`, {
            method: "PUT",
            body: JSON.stringify({ nome: name.value, ativo: active.checked })
          });
          await Promise.all([loadCategories(), loadProducts()]);
          showMessage("Categoria atualizada.");
        } catch (error) {
          showMessage(error.message, true);
        }
      });
      const remove = element("button", "Excluir", "admin-small-button");
      remove.type = "button";
      remove.addEventListener("click", async () => {
        if (!await confirmAction({
          title: "Excluir categoria?",
          message: `Deseja excluir a categoria "${category.nome}"? Se houver produtos vinculados, a exclusão não será permitida.`,
          confirmLabel: "Excluir categoria",
          danger: true
        })) return;
        try {
          await api(`/admin/categorias/${category.id}`, { method: "DELETE" });
          await loadCategories();
          showMessage("Categoria excluída.");
        } catch (error) {
          showMessage(error.message, true);
        }
      });
      actions.append(save, remove);
      row.append(actions);
      return row;
    });
    document.getElementById("categoriesTable").replaceChildren(
        makeTable(["ID", "Nome", "Produtos vinculados", "Ativa", "Ações"],
            rows.length ? rows : [emptyRow(5, "Nenhuma categoria cadastrada.")])
    );
  }

  async function loadOrders() {
    const result = await api("/admin/pedidos");
    const list = document.getElementById("ordersList");
    list.replaceChildren();
    if (!result.pedidos.length) {
      list.append(element("p", "Nenhum pedido cadastrado."));
      return;
    }
    result.pedidos.forEach(order => {
      const card = element("article", null, "order-card");
      const title = element("h3", `Pedido #${order.id} — ${order.status}`);
      const detail = element("p", `${order.cliente} · ${new Date(order.criadoEm).toLocaleString("pt-BR")} · ${money(order.total)}`);
      const lines = element("ul");
      order.itens.forEach(item => lines.append(element("li", `${item.quantidade} × ${item.produto} (${item.tamanho}, ${item.cor}) — ${money(item.precoUnitario)}`)));
      card.append(title, detail, lines);
      if (order.status === "pendente") {
        const confirm = element("button", "Confirmar pedido e baixar estoque", "admin-small-button");
        confirm.type = "button";
        confirm.addEventListener("click", async () => {
          if (!await confirmAction({
            title: `Confirmar pedido #${order.id}?`,
            message: "O pedido será marcado como confirmado e os itens serão descontados do estoque. Esta confirmação não representa a confirmação do pagamento.",
            confirmLabel: "Confirmar pedido"
          })) return;
          try {
            await api(`/admin/pedidos/${order.id}/confirmar`, { method: "POST" });
            await Promise.all([loadOrders(), loadDashboard()]);
            showMessage("Pedido confirmado e estoque atualizado.");
          } catch (error) {
            showMessage(error.message, true);
          }
        });
        card.append(confirm);
      }
      list.append(card);
    });
  }

  async function loadMovements(page = 1) {
    const result = await api(`/admin/movimentacoes?pagina=${page}&limite=${stockMovementsPageSize}`);
    stockMovements = result.movimentacoes;
    stockMovementsPage = result.pagina;
    stockMovementsTotal = result.total;
    renderMovements();
  }

  function renderMovements() {
    const container = document.getElementById("stockMovements");
    const pageCount = Math.ceil(stockMovementsTotal / stockMovementsPageSize);
    const start = (stockMovementsPage - 1) * stockMovementsPageSize;
    const pagination = element("div", null, "stock-history-pagination");
    const previous = element("button", "Anterior", "admin-small-button");
    previous.type = "button";
    previous.disabled = stockMovementsPage <= 1;
    previous.addEventListener("click", async () => {
      try {
        await loadMovements(stockMovementsPage - 1);
      } catch (error) {
        showMessage(error.message, true);
      }
    });
    const summary = element(
        "span",
        stockMovementsTotal
            ? `${start + 1}–${start + stockMovements.length} de ${stockMovementsTotal} movimentações`
            : "Nenhuma movimentação registrada.",
        "stock-history-count"
    );
    summary.setAttribute("aria-live", "polite");
    const next = element("button", "Próxima", "admin-small-button");
    next.type = "button";
    next.disabled = stockMovementsPage >= pageCount;
    next.addEventListener("click", async () => {
      try {
        await loadMovements(stockMovementsPage + 1);
      } catch (error) {
        showMessage(error.message, true);
      }
    });
    pagination.append(previous, summary, next);
    container.replaceChildren(
        pagination,
        makeTable(
            ["Data", "Produto / variação", "Tipo", "Quantidade", "Responsável"],
            stockMovements.length
                ? stockMovements.map(movementRow)
                : [emptyRow(5, "Nenhuma movimentação registrada.")]
        )
    );
  }

  document.getElementById("adminLogout").addEventListener("click", () => {
    localStorage.removeItem("authToken");
    localStorage.removeItem("userName");
    localStorage.removeItem("userEmail");
    window.location.replace("areadelogin.html");
  });

  document.querySelectorAll(".admin-tab").forEach(button => {
    button.addEventListener("click", async () => {
      document.querySelectorAll(".admin-tab").forEach(tab => {
        const active = tab === button;
        tab.classList.toggle("is-active", active);
        tab.setAttribute("aria-pressed", String(active));
      });
      document.querySelectorAll(".admin-section").forEach(section => {
        section.hidden = section.id !== `section-${button.dataset.section}`;
      });
      try {
        if (button.dataset.section === "dashboard") await loadDashboard();
        if (button.dataset.section === "products") await Promise.all([loadCategories(), loadProducts()]);
        if (button.dataset.section === "categories") await loadCategories();
        if (button.dataset.section === "orders") await loadOrders();
        if (button.dataset.section === "stock") await loadMovements();
      } catch (error) {
        showMessage(error.message, true);
      }
    });
  });

  productForm.addEventListener("submit", async event => {
    event.preventDefault();
    const id = document.getElementById("productId").value;
    const data = new FormData();
    data.append("nome", document.getElementById("productName").value);
    data.append("descricao", document.getElementById("productDescription").value);
    data.append("preco", document.getElementById("productPrice").value);
    data.append("categoriaId", document.getElementById("productCategory").value);
    data.append("controlaTamanho", String(productHasSizes.checked));
    data.append("imagemUrl", productImageUrl.value);
    data.append("ativo", String(document.getElementById("productActive").checked));
    if (productImageInput.files[0]) data.append("imagem", productImageInput.files[0]);
    try {
      await api(id ? `/admin/produtos/${id}` : "/admin/produtos", {
        method: id ? "PUT" : "POST",
        body: data
      });
      clearProductForm();
      await Promise.all([loadProducts(), loadDashboard()]);
      showMessage(id ? "Produto atualizado." : "Produto cadastrado.");
    } catch (error) {
      showMessage(error.message, true);
    }
  });

  document.getElementById("productCategory").addEventListener("change", () => {
    if (!document.getElementById("productId").value) setDefaultSizeOptionForCategory();
  });

  document.getElementById("productCancelEdit").addEventListener("click", clearProductForm);
  document.getElementById("variantForm").addEventListener("submit", async event => {
    event.preventDefault();
    if (!produtoVariacoesId) return;
    try {
      await api(`/admin/produtos/${produtoVariacoesId}/variacoes`, {
        method: "POST",
        body: JSON.stringify({
          tamanho: document.getElementById("variantSize").disabled
              ? "Único"
              : document.getElementById("variantSize").value,
          cor: document.getElementById("variantColor").value,
          estoque: Number(document.getElementById("variantStock").value)
        })
      });
      event.target.reset();
      document.getElementById("variantStock").value = "0";
      await loadProducts();
      const product = produtos.find(item => item.id === produtoVariacoesId);
      if (product) renderVariants(product);
      showMessage("Variação adicionada.");
    } catch (error) {
      showMessage(error.message, true);
    }
  });

  document.getElementById("categoryForm").addEventListener("submit", async event => {
    event.preventDefault();
    try {
      await api("/admin/categorias", {
        method: "POST",
        body: JSON.stringify({ nome: document.getElementById("categoryName").value })
      });
      event.target.reset();
      await loadCategories();
      showMessage("Categoria criada.");
    } catch (error) {
      showMessage(error.message, true);
    }
  });

  async function start() {
    if (!token) {
      window.location.replace("areadelogin.html");
      return;
    }
    try {
      const session = await api("/auth/me");
      if (session.usuario?.perfil !== "admin") {
        accessMessage.querySelector("h1").textContent = "Acesso não autorizado";
        accessMessage.querySelector("p").textContent = "Sua conta não possui permissão administrativa.";
        return;
      }
      document.getElementById("adminGreeting").textContent = `Olá, ${session.usuario.nome}`;
      accessMessage.hidden = true;
      content.hidden = false;
      await Promise.all([loadCategories(), loadProducts(), loadDashboard()]);
    } catch (error) {
      if (!error.message.startsWith("Sua sessão expirou")) showMessage(error.message, true);
      accessMessage.querySelector("h1").textContent = "Não foi possível validar o acesso";
      accessMessage.querySelector("p").textContent = error.message;
    }
  }

  start();
})();
