(() => {
  "use strict";

  // Catálogo estático (js/static-catalog.js): mesma vitrine do HTML.
  // A API, quando responde, mescla os produtos reais (com variações e
  // estoque) por cima destes em loadCatalog().
  const products = {};
  (Array.isArray(window.MBV_STATIC_PRODUCTS) ? window.MBV_STATIC_PRODUCTS : []).forEach(entry => {
    products[entry.id] = {
      id: entry.id,
      name: entry.nome,
      price: entry.preco,
      image: entry.imagem,
      description: entry.descricao || "",
      categoria: entry.categoria,
      controlsSize: entry.controlaTamanho !== false
    };
  });

  const money = value => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const imageUrlForBrowser = imageUrl =>
    imageUrl?.startsWith("/uploads/") || imageUrl?.startsWith("/imagens/")
      ? new URL(imageUrl, window.MBV_API_URL).href
      : imageUrl;
  const safeReadCart = () => {
    try {
      const saved = JSON.parse(localStorage.getItem("mbvCart") || "[]");
      if (!Array.isArray(saved)) return [];
      return saved.filter(item =>
        typeof item.id === "string" &&
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.id) &&
        Number.isInteger(item.quantity) &&
        item.quantity > 0
      )
        .map(item => ({
          id: item.id,
          quantity: Math.min(item.quantity, 99),
          ...(Number.isSafeInteger(item.variationId) && item.variationId > 0
              ? { variationId: item.variationId, size: item.size, color: item.color }
              : {})
        }));
    } catch (_) {
      return [];
    }
  };

  let cart = safeReadCart();
  let activeFilter = "all";

  const drawer = document.getElementById("cartDrawer");
  const overlay = document.getElementById("cartOverlay");
  const cartItems = document.getElementById("cartItems");
  const cartCount = document.getElementById("cartCount");
  const cartTitleCount = document.getElementById("cartTitleCount");
  const cartSubtotal = document.getElementById("cartSubtotal");
  const copyOrder = document.getElementById("copyOrder");
  const checkoutOrder = document.getElementById("checkoutOrder");
  const cartFeedback = document.getElementById("cartFeedback");
  const productGrid = document.querySelector(".product-grid");
  const productCount = document.getElementById("productCount");
  const filterGroup = document.querySelector(".filter-group");
  const emptyProducts = document.getElementById("emptyProducts");
  const catalogFeedback = document.getElementById("catalogFeedback");
  const mobileMenuToggle = document.getElementById("mobileMenuToggle");
  const navLinks = document.getElementById("mainNavLinks");
  let returnFocusTarget = null;

  if (mobileMenuToggle && navLinks) {
    function setMobileMenuOpen(open, restoreFocus = false) {
      navLinks.classList.toggle("is-open", open);
      mobileMenuToggle.setAttribute("aria-expanded", String(open));
      mobileMenuToggle.setAttribute(
        "aria-label",
        open ? "Fechar menu de navegação" : "Abrir menu de navegação"
      );
      if (restoreFocus) mobileMenuToggle.focus();
    }

    mobileMenuToggle.addEventListener("click", () => {
      const isOpen = mobileMenuToggle.getAttribute("aria-expanded") === "true";
      setMobileMenuOpen(!isOpen);
    });

    navLinks.addEventListener("click", event => {
      if (event.target.closest("a")) setMobileMenuOpen(false);
    });

    document.addEventListener("click", event => {
      if (!navLinks.contains(event.target) && !mobileMenuToggle.contains(event.target)) {
        setMobileMenuOpen(false);
      }
    });

    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && mobileMenuToggle.getAttribute("aria-expanded") === "true") {
        setMobileMenuOpen(false, true);
      }
    });

    window.addEventListener("resize", () => {
      if (window.innerWidth > 760) setMobileMenuOpen(false);
    });
  }

  function persistCart() {
    try {
      localStorage.setItem("mbvCart", JSON.stringify(cart));
    } catch (_) {
      // A sacola continua utilizável durante esta sessão se o armazenamento estiver bloqueado.
    }
  }

  function cartQuantity() {
    return cart.reduce((sum, item) => sum + item.quantity, 0);
  }

  function subtotal() {
    return cart.reduce((sum, item) => sum + products[item.id].price * item.quantity, 0);
  }

  function renderCart() {
    const count = cartQuantity();
    cartCount.textContent = count;
    cartTitleCount.textContent = `(${count})`;
    cartSubtotal.textContent = cart.every(item => products[item.id])
        ? money(subtotal())
        : "Indisponível";
    copyOrder.disabled = cart.length === 0;
    checkoutOrder.disabled = cart.length === 0;

    if (!cart.length) {
      cartItems.innerHTML = '<p class="cart-empty">Sua sacola está vazia.<br><span>O próximo achado pode estar logo ali.</span></p>';
      return;
    }

    cartItems.replaceChildren();
    cart.forEach(item => {
      const product = products[item.id];
      if (!product) {
        const row = document.createElement("article");
        row.className = "cart-item";
        const details = document.createElement("div");
        const name = document.createElement("h3");
        name.textContent = "Produto fora do catálogo atual";
        const notice = document.createElement("p");
        notice.textContent = "Atualize a loja para validar este item ou remova-o da sacola.";
        details.append(name, notice);
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "remove-item";
        remove.textContent = "×";
        remove.setAttribute("aria-label", `Remover produto ${item.id} da sacola`);
        remove.addEventListener("click", () => {
          cart = cart.filter(entry => entry !== item);
          persistCart();
          renderCart();
        });
        row.append(details, remove);
        cartItems.append(row);
        return;
      }
      const row = document.createElement("article");
      row.className = "cart-item";

      const image = document.createElement("img");
      image.src = imageUrlForBrowser(product.image) || "imagens/Logo_MBV.png";
      image.alt = product.name;

      const details = document.createElement("div");
      const name = document.createElement("h3");
      name.textContent = product.name;
      const price = document.createElement("p");
      price.className = "cart-item-price";
      price.textContent = money(product.price);
      const variation = product.variations?.find(entry =>
          entry.id === item.variationId
      );
      if (variation) {
        const variantLabel = document.createElement("p");
        variantLabel.className = "cart-item-variant";
        variantLabel.textContent = product.controlsSize
            ? `${item.size || variation.tamanho} / ${item.color || variation.cor}`
            : item.color || variation.cor;
        details.append(name, price, variantLabel);
      } else {
        const variantLabel = document.createElement("p");
        variantLabel.className = "cart-item-variant";
        variantLabel.textContent = item.variationId
            ? `Variação indisponível${item.size || item.color ? ` (${[item.size, item.color].filter(Boolean).join(" / ")})` : ""}. Remova e selecione outra opção na loja.`
            : "Selecione novamente o tamanho e a cor na loja.";
        details.append(name, price, variantLabel);
      }
      const quantity = document.createElement("div");
      quantity.className = "quantity-control";

      const minus = document.createElement("button");
      minus.type = "button";
      minus.textContent = "−";
      minus.setAttribute("aria-label", `Diminuir quantidade de ${product.name}`);
      minus.addEventListener("click", () => changeQuantity(item.id, item.variationId, -1));

      const amount = document.createElement("span");
      amount.textContent = item.quantity;

      const plus = document.createElement("button");
      plus.type = "button";
      plus.textContent = "+";
      plus.setAttribute("aria-label", `Aumentar quantidade de ${product.name}`);
      plus.disabled = item.quantity >= 99 || !variation || item.quantity >= variation.estoque;
      plus.addEventListener("click", () => changeQuantity(item.id, item.variationId, 1));

      quantity.append(minus, amount, plus);
      details.append(quantity);

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "remove-item";
      remove.textContent = "×";
      remove.setAttribute("aria-label", `Remover ${product.name} da sacola`);
      remove.addEventListener("click", () => {
        cart = cart.filter(entry => entry.id !== item.id || entry.variationId !== item.variationId);
        persistCart();
        renderCart();
      });

      row.append(image, details, remove);
      cartItems.append(row);
    });
  }

  function changeQuantity(id, variationId, amount) {
    const item = cart.find(entry =>
        entry.id === id && entry.variationId === variationId
    );
    if (!item) return;
    item.quantity += amount;
    const product = products[id];
    const variation = product?.variations?.find(entry => entry.id === item.variationId);
    if (variation && item.quantity > variation.estoque) {
      item.quantity = variation.estoque;
      showFeedback(`Estoque disponível: ${variation.estoque} unidade(s).`);
    }
    if (item.quantity <= 0) {
      cart = cart.filter(entry => entry.id !== id || entry.variationId !== variationId);
    }
    persistCart();
    renderCart();
  }

  function showFeedback(message) {
    cartFeedback.textContent = message;
  }

  function openDrawer() {
    if (!drawer.classList.contains("is-open")) {
      returnFocusTarget = document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
    }
    drawer.classList.add("is-open");
    drawer.setAttribute("aria-hidden", "false");
    drawer.inert = false;
    document.getElementById("openCart").setAttribute("aria-expanded", "true");
    overlay.hidden = false;
    document.body.style.overflow = "hidden";
    document.getElementById("closeCart").focus();
  }

  function closeDrawer() {
    if (!drawer.classList.contains("is-open")) return;
    drawer.classList.remove("is-open");
    drawer.setAttribute("aria-hidden", "true");
    drawer.inert = true;
    document.getElementById("openCart").setAttribute("aria-expanded", "false");
    overlay.hidden = true;
    document.body.style.overflow = "";
    const focusTarget = returnFocusTarget;
    returnFocusTarget = null;
    if (focusTarget && document.contains(focusTarget)) {
      focusTarget.focus();
    } else {
      document.getElementById("openCart").focus();
    }
  }

  function closeMobileMenu() {
    navLinks.classList.remove("is-open");
    mobileMenuToggle.setAttribute("aria-expanded", "false");
    mobileMenuToggle.setAttribute("aria-label", "Abrir menu de navegação");
  }

  mobileMenuToggle.addEventListener("click", () => {
    const isOpen = mobileMenuToggle.getAttribute("aria-expanded") === "true";
    if (isOpen) {
      closeMobileMenu();
      return;
    }

    navLinks.classList.add("is-open");
    mobileMenuToggle.setAttribute("aria-expanded", "true");
    mobileMenuToggle.setAttribute("aria-label", "Fechar menu de navegação");
  });
  navLinks.querySelectorAll("a").forEach(link => {
    link.addEventListener("click", closeMobileMenu);
  });

  document.getElementById("openCart").addEventListener("click", openDrawer);
  document.getElementById("closeCart").addEventListener("click", closeDrawer);
  document.getElementById("continueShopping").addEventListener("click", closeDrawer);
  overlay.addEventListener("click", closeDrawer);
  document.addEventListener("keydown", event => {
    if (
        event.key === "Escape" &&
        mobileMenuToggle.getAttribute("aria-expanded") === "true"
    ) {
      closeMobileMenu();
      mobileMenuToggle.focus();
      return;
    }

    if (!drawer.classList.contains("is-open")) return;

    if (event.key === "Escape") {
      event.preventDefault();
      closeDrawer();
      return;
    }

    if (event.key !== "Tab") return;
    const focusableElements = Array.from(drawer.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )).filter(element => !element.hidden && element.getClientRects().length > 0);
    if (!focusableElements.length) return;

    const first = focusableElements[0];
    const last = focusableElements[focusableElements.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  function applyFilters() {
    const cards = Array.from(productGrid.querySelectorAll(".product-card"));
    const sort = document.getElementById("productSort").value;
    cards.sort((a, b) => {
      if (sort === "price-asc") return Number(a.dataset.price) - Number(b.dataset.price);
      if (sort === "price-desc") return Number(b.dataset.price) - Number(a.dataset.price);
      if (sort === "name") return a.dataset.name.localeCompare(b.dataset.name, "pt-BR");
      return Number(a.dataset.originalIndex) - Number(b.dataset.originalIndex);
    });
    cards.forEach((card, index) => {
      if (!card.dataset.originalIndex) card.dataset.originalIndex = String(index);
      const visible = activeFilter === "all" || card.dataset.category === activeFilter;
      card.hidden = !visible;
      productGrid.append(card);
    });
    const visibleCount = cards.filter(card => !card.hidden).length;
    productCount.textContent = `${String(visibleCount).padStart(2, "0")} ${visibleCount === 1 ? "PEÇA" : "PEÇAS"}`;
    emptyProducts.hidden = visibleCount !== 0;
  }

  function updateFilterButtons() {
    filterGroup.querySelectorAll(".filter-button").forEach(button => {
      const active = button.dataset.filter === activeFilter;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
  }

  filterGroup.addEventListener("click", event => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest("button.filter-button[data-filter]");
    if (!button || !filterGroup.contains(button)) return;
    activeFilter = button.dataset.filter || "all";
    updateFilterButtons();
    applyFilters();
  });
  document.getElementById("productSort").addEventListener("change", applyFilters);

  copyOrder.addEventListener("click", async () => {
    if (!cart.length) return;
    // Itens sem variação válida (ex.: catálogo estático, API fora do ar)
    // não bloqueiam a cópia: o resumo sai com os dados estáticos e o aviso
    // de estoque. Criar o pedido continua exigindo variação válida.
    const itemsWithoutVariation = cart.filter(item =>
      !products[item.id]?.variations?.some(entry => entry.id === item.variationId)
    );
    const lines = cart.map(item => {
      const product = products[item.id];
      if (!product) return `${item.quantity}x Produto fora do catálogo atual (${item.id})`;
      const variation = product.variations?.find(entry => entry.id === item.variationId);
      const variantText = variation
          ? product.controlsSize
              ? ` (${item.size || variation.tamanho}, ${item.color || variation.cor})`
              : ` (${item.color || variation.cor})`
          : " (variação a confirmar com a loja)";
      return `${item.quantity}x ${product.name}${variantText} — ${money(product.price * item.quantity)}`;
    });
    const stockWarning = itemsWithoutVariation.length
        ? "\nEstoque indisponível — confirme com a loja.\n"
        : "";
    const orderText = `PEDIDO — MBV STREETVIEW\n${lines.join("\n")}\n\nSubtotal: ${money(subtotal())}\n${stockWarning}\nFrete e pagamento a combinar com a loja.`;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(orderText);
      } else {
        const field = document.createElement("textarea");
        field.value = orderText;
        field.style.position = "fixed";
        field.style.opacity = "0";
        document.body.append(field);
        field.select();
        const copied = document.execCommand("copy");
        field.remove();
        if (!copied) throw new Error("Não foi possível copiar automaticamente.");
      }
      showFeedback(itemsWithoutVariation.length
          ? "Resumo copiado. Estoque indisponível — confirme com a loja antes de fechar o pedido."
          : "Resumo copiado. Você pode enviá-lo ao atendimento da MBV.");
    } catch (_) {
      showFeedback("Não foi possível copiar. Tente novamente em uma página segura.");
    }
  });

  function createProductCard(product) {
    const card = document.createElement("article");
    card.className = "product-card";
    card.setAttribute("role", "listitem");
    card.dataset.category = product.categoria.slug;
    card.dataset.price = String(product.price);
    card.dataset.name = product.name;
    card.dataset.originalIndex = String(product.originalIndex);

    const imageWrap = document.createElement("div");
    imageWrap.className = "product-image-wrap";
    const image = document.createElement("img");
    image.src = imageUrlForBrowser(product.image) || "imagens/Logo_MBV.png";
    image.alt = product.name;
    image.loading = "lazy";
    image.addEventListener("error", () => {
      image.src = "imagens/Logo_MBV.png";
    }, { once: true });
    imageWrap.append(image);
    const details = document.createElement("div");
    details.className = "product-details";
    const titleWrap = document.createElement("div");
    const category = document.createElement("p");
    category.className = "product-category";
    category.textContent = product.categoria.nome.toLocaleUpperCase("pt-BR");
    const name = document.createElement("h3");
    name.textContent = product.name;
    titleWrap.append(category, name);
    const price = document.createElement("p");
    price.className = "product-price";
    price.textContent = money(product.price);
    details.append(titleWrap, price);

    const description = document.createElement("p");
    description.className = "product-description";
    description.textContent = product.description || "";
    const productLink = document.createElement("a");
    productLink.className = "add-button";
    productLink.href = `pages/produto.html?slug=${encodeURIComponent(product.id)}`;
    productLink.append(document.createTextNode("Ver produto "));
    const arrow = document.createElement("span");
    arrow.setAttribute("aria-hidden", "true");
    arrow.textContent = "↗";
    productLink.append(arrow);
    card.append(imageWrap, details, description, productLink);
    return card;
  }

  async function loadCatalog() {
    try {
      await (window.MBV_API_READY || Promise.resolve());
      if (!window.MBV_API_CONFIGURADA) {
        catalogFeedback.textContent = "API não configurada: a loja exibe o catálogo estático. Para ativar compras, login e pedidos, configure a URL da API em frontend/config.json (veja o README).";
        catalogFeedback.hidden = false;
        return;
      }
      const response = await fetch(`${window.MBV_API_URL}/produtos`, {
        headers: window.MBV_API_HEADERS || {}
      });
      if (!response.ok) throw new Error(`Catálogo indisponível (HTTP ${response.status}).`);
      const result = await response.json();
      if (!Array.isArray(result.produtos)) throw new Error("Formato de catálogo inválido.");
      const categoriesResponse = await fetch(`${window.MBV_API_URL}/produtos/categorias`, {
        headers: window.MBV_API_HEADERS || {}
      });
      if (!categoriesResponse.ok) throw new Error(`Categorias indisponíveis (HTTP ${categoriesResponse.status}).`);
      const categoriesResult = await categoriesResponse.json();
      if (Array.isArray(categoriesResult.categorias)) {
        const allFilter = filterGroup.querySelector('[data-filter="all"]');
        filterGroup.replaceChildren(allFilter);
        categoriesResult.categorias.forEach(category => {
          const button = document.createElement("button");
          button.className = "filter-button";
          button.type = "button";
          button.dataset.filter = category.slug;
          button.setAttribute("aria-pressed", "false");
          button.textContent = category.nome;
          filterGroup.append(button);
        });
        if (activeFilter !== "all" && !categoriesResult.categorias.some(category => category.slug === activeFilter)) {
          activeFilter = "all";
        }
        updateFilterButtons();
      }
      result.produtos.forEach((entry, index) => {
        products[entry.slug] = {
          id: entry.slug,
          name: entry.nome,
          price: Number(entry.preco),
          image: entry.imagemUrl,
          description: entry.descricao || "",
          categoria: entry.categoria,
          controlsSize: entry.controlaTamanho !== false,
          variations: entry.variacoes,
          originalIndex: index
        };
      });
      productGrid.replaceChildren(...result.produtos.map((entry, index) =>
        createProductCard(products[entry.slug])
      ));
      cart = cart.filter(item => products[item.id]);
      persistCart();
      renderCart();
      applyFilters();
      catalogFeedback.textContent = "";
      catalogFeedback.hidden = true;
    } catch (error) {
      const detail = window.MBV_API_CONNECTION_ERROR_MESSAGE
          ? window.MBV_API_CONNECTION_ERROR_MESSAGE(error)
          : error.message;
      catalogFeedback.textContent = `Não foi possível carregar o catálogo da API; os produtos já disponíveis continuam na página. ${detail}`;
      catalogFeedback.hidden = false;
    }
  }

  function orderCartSignature() {
    return cart.map(item => {
      const product = products[item.id];
      const variation = product?.variations?.find(entry => entry.id === item.variationId);
      return `${item.id}:${item.variationId || variation?.id || ""}:${item.quantity}`;
    }).sort().join("|");
  }

  checkoutOrder.addEventListener("click", async () => {
    if (!cart.length || checkoutOrder.disabled) return;
    await (window.MBV_API_READY || Promise.resolve());
    if (!window.MBV_API_CONFIGURADA) {
      showFeedback("API não configurada: não é possível criar pedidos. Configure a URL da API em frontend/config.json (veja o README).");
      return;
    }
    const authToken = localStorage.getItem("authToken");
    if (!authToken) {
      showFeedback("Entre na sua conta para criar um pedido.");
      window.location.href = "pages/areadelogin.html";
      return;
    }
    const itens = cart.map(item => {
      const product = products[item.id];
      const variation = product?.variations?.find(entry => entry.id === item.variationId);
      return variation ? { variacaoId: variation.id, quantidade: item.quantity } : null;
    });
    if (itens.some(item => item === null)) {
      showFeedback("Atualize o catálogo para selecionar uma variação válida antes de criar o pedido.");
      return;
    }

    checkoutOrder.disabled = true;
    try {
      const signature = orderCartSignature();
      let attempt;
      try {
        attempt = JSON.parse(localStorage.getItem("mbvOrderAttempt") || "null");
      } catch {
        attempt = null;
      }
      if (!attempt || attempt.signature !== signature || typeof attempt.key !== "string") {
        attempt = { signature, key: crypto.randomUUID() };
        localStorage.setItem("mbvOrderAttempt", JSON.stringify(attempt));
      }
      const response = await fetch(`${window.MBV_API_URL}/pedidos`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
          ...(window.MBV_API_HEADERS || {})
        },
        body: JSON.stringify({ itens, chaveIdempotencia: attempt.key })
      });
      let result;
      try {
        result = await response.json();
      } catch {
        throw new Error("A API retornou uma resposta inválida.");
      }
      if (response.status === 401) {
        localStorage.removeItem("authToken");
        localStorage.removeItem("userName");
        localStorage.removeItem("userEmail");
        window.location.href = "pages/areadelogin.html";
        return;
      }
      if (!response.ok) throw new Error(result.message || "Não foi possível criar o pedido.");
      localStorage.removeItem("mbvOrderAttempt");
      cart = [];
      persistCart();
      renderCart();
      cartFeedback.replaceChildren();
      cartFeedback.append(document.createTextNode(
        `Pedido #${result.pedido.id} criado como pendente. Nenhum pagamento foi processado; o estoque será baixado após a confirmação administrativa. `
      ));
      const ordersLink = document.createElement("a");
      ordersLink.href = "pages/pedidos.html";
      ordersLink.textContent = "Ver meus pedidos";
      cartFeedback.append(ordersLink);
    } catch (error) {
      showFeedback(window.MBV_API_CONNECTION_ERROR_MESSAGE
          ? window.MBV_API_CONNECTION_ERROR_MESSAGE(error)
          : (error.message || "Não foi possível conectar à API. A sacola foi preservada; tente novamente."));
    } finally {
      checkoutOrder.disabled = cart.length === 0;
    }
  });

  renderCart();
  applyFilters();
  if (new URLSearchParams(window.location.search).get("abrirSacola") === "1") {
    openDrawer();
  }
  loadCatalog();
})();