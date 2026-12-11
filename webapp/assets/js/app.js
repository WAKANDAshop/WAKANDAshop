(() => {
  const telegramApp = window.Telegram?.WebApp;
  if (telegramApp) {
    telegramApp.ready();
    telegramApp.expand();
  }

  const CART_KEY = "wakanda_catalog_cart_v1";
  const state = {
    products: [],
    cart: readCart(),
    category: "Все",
    query: "",
    view: "catalog",
    currentProduct: null,
    selection: {},
    loaded: false,
    loadError: false,
    toastTimer: null,
  };

  const el = {
    catalogView: document.querySelector("#catalogView"),
    cartView: document.querySelector("#cartView"),
    productGrid: document.querySelector("#productGrid"),
    categoryFilters: document.querySelector("#categoryFilters"),
    searchInput: document.querySelector("#searchInput"),
    catalogTab: document.querySelector("#catalogTab"),
    cartTab: document.querySelector("#cartTab"),
    cartCount: document.querySelector("#cartCount"),
    cartItems: document.querySelector("#cartItems"),
    cartSummary: document.querySelector("#cartSummary"),
    productDialog: document.querySelector("#productDialog"),
    dialogTitle: document.querySelector("#dialogTitle"),
    dialogDescription: document.querySelector("#dialogDescription"),
    variantList: document.querySelector("#variantList"),
    closeDialog: document.querySelector("#closeDialog"),
    addToCartButton: document.querySelector("#addToCartButton"),
    goToCartButton: document.querySelector("#goToCartButton"),
    toast: document.querySelector("#toast"),
  };

  const numberFormat = new Intl.NumberFormat("ru-RU");
  const money = (amount) => `${numberFormat.format(amount)} сом`;

  function readCart() {
    try {
      const parsed = JSON.parse(localStorage.getItem(CART_KEY) || "{}");
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
      return Object.fromEntries(
        Object.entries(parsed)
          .map(([id, quantity]) => [String(id), Math.max(0, Math.floor(Number(quantity) || 0))])
          .filter(([, quantity]) => quantity > 0),
      );
    } catch {
      return {};
    }
  }

  function saveCart() {
    localStorage.setItem(CART_KEY, JSON.stringify(state.cart));
    renderCartCount();
  }

  function make(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function media(imageUrl, className, altText) {
    const fallbackClass = className === "cart-line-image" ? "cart-line-placeholder" : `${className}-placeholder`;
    if (!imageUrl) return make("div", fallbackClass, "◇");
    let image;
    try {
      const resolved = new URL(imageUrl, `${window.location.origin}/`);
      if (!["https:", "http:"].includes(resolved.protocol)) {
        return make("div", fallbackClass, "◇");
      }
      if (window.location.protocol === "https:" && resolved.protocol !== "https:") {
        return make("div", fallbackClass, "◇");
      }
      image = make("img", className);
      image.src = resolved.href;
      image.alt = altText;
      image.loading = "lazy";
      image.onerror = () => image.replaceWith(make("div", fallbackClass, "◇"));
      return image;
    } catch {
      return make("div", fallbackClass, "◇");
    }
  }

  function productHasStock(product) {
    return product.variants.some((variant) => variant.stock > 0);
  }

  function productPrice(product) {
    const prices = product.variants.map((variant) => variant.price_kgs);
    if (!prices.length) return "";
    const lowest = Math.min(...prices);
    return `от ${money(lowest)}`;
  }

  function renderCategories() {
    el.categoryFilters.replaceChildren();
    const categories = ["Все", ...new Set(state.products.map((product) => product.category.trim()).filter(Boolean))];
    for (const category of categories) {
      const button = make("button", `filter-chip${state.category === category ? " is-active" : ""}`, category);
      button.type = "button";
      button.addEventListener("click", () => {
        state.category = category;
        renderCategories();
        renderProducts();
      });
      el.categoryFilters.append(button);
    }
  }

  function renderProducts() {
    el.productGrid.replaceChildren();

    if (!state.loaded && !state.loadError) {
      const loading = make("div", "state-card");
      loading.append(make("span", "spinner"), make("p", "", "Загружаем каталог…"));
      el.productGrid.append(loading);
      return;
    }

    if (state.loadError) {
      const error = make("div", "state-card");
      error.append(make("span", "state-icon", "⚠"), make("h2", "", "Каталог пока недоступен"));
      error.append(make("p", "", "Не удалось получить товары с сервера. Попробуйте обновить страницу."));
      const retry = make("button", "retry-button", "Повторить загрузку");
      retry.type = "button";
      retry.addEventListener("click", loadCatalog);
      error.append(retry);
      el.productGrid.append(error);
      return;
    }

    if (!state.products.length) {
      const empty = make("div", "state-card");
      empty.append(make("span", "state-icon", "◇"), make("h2", "", "Каталог пока пуст"));
      empty.append(make("p", "", "Товары появятся здесь после добавления в базу магазина."));
      el.productGrid.append(empty);
      return;
    }

    const query = state.query.trim().toLocaleLowerCase("ru");
    const filtered = state.products.filter((product) => {
      const categoryMatches = state.category === "Все" || product.category === state.category;
      const searchable = [product.name, product.category, product.description, ...product.variants.map((variant) => variant.name)]
        .join(" ")
        .toLocaleLowerCase("ru");
      return categoryMatches && (!query || searchable.includes(query));
    });

    if (!filtered.length) {
      const empty = make("div", "state-card");
      empty.append(make("span", "state-icon", "⌕"), make("h2", "", "Ничего не найдено"));
      empty.append(make("p", "", "Измените запрос или выберите другую категорию."));
      el.productGrid.append(empty);
      return;
    }

    for (const product of filtered) {
      const article = make("article", "product-card");
      const open = make("button", "product-open");
      open.type = "button";
      open.dataset.productId = String(product.id);

      const imageWrap = make("div", "product-image-wrap");
      imageWrap.append(media(product.image_url, "product-image", product.name));
      const badge = make("span", `stock-badge${productHasStock(product) ? "" : " is-empty"}`, productHasStock(product) ? "В наличии" : "Нет в наличии");
      imageWrap.append(badge);

      const body = make("div", "product-body");
      body.append(make("h2", "product-name", product.name));
      if (product.category) body.append(make("p", "product-category", product.category));
      const meta = make("div", "product-meta");
      meta.append(make("p", "product-price", productPrice(product)));
      meta.append(make("span", "variant-count", product.variants.length ? `${product.variants.length} вариантов` : "варианты не добавлены"));
      body.append(meta);

      open.append(imageWrap, body);
      article.append(open);
      el.productGrid.append(article);
    }
  }

  function findProduct(productId) {
    return state.products.find((product) => product.id === Number(productId));
  }

  function openProduct(product) {
    state.currentProduct = product;
    state.selection = {};
    el.dialogTitle.textContent = product.name;
    el.dialogDescription.textContent = product.description;
    renderVariants();
    el.productDialog.hidden = false;
    document.body.style.overflow = "hidden";
    el.closeDialog.focus();
  }

  function closeProduct() {
    el.productDialog.hidden = true;
    document.body.style.overflow = "";
    state.currentProduct = null;
    state.selection = {};
  }

  function selectedQuantity() {
    return Object.values(state.selection).reduce((sum, quantity) => sum + quantity, 0);
  }

  function renderVariants() {
    const product = state.currentProduct;
    if (!product) return;
    el.variantList.replaceChildren();
    if (!product.variants.length) {
      el.variantList.append(make("p", "sheet-empty", "У этого товара пока нет доступных вариантов."));
    }

    for (const variant of product.variants) {
      const row = make("div", "variant-row");
      const info = make("div", "variant-info");
      info.append(make("span", "variant-name", variant.name));
      const stock = variant.stock > 0 ? `${variant.stock} шт. · ${money(variant.price_kgs)}` : "Нет в наличии";
      info.append(make("span", `variant-stock${variant.stock > 0 ? "" : " is-empty"}`, stock));

      const controls = make("div", "variant-controls");
      const quantity = state.selection[variant.id] || 0;
      const minus = make("button", "", "−");
      minus.type = "button";
      minus.setAttribute("aria-label", `Уменьшить количество: ${variant.name}`);
      minus.disabled = quantity <= 0;
      minus.addEventListener("click", () => {
        state.selection[variant.id] = Math.max(0, quantity - 1);
        renderVariants();
      });
      const value = make("span", "variant-quantity", quantity ? String(quantity) : "—");
      const plus = make("button", "", "+");
      plus.type = "button";
      plus.setAttribute("aria-label", `Добавить количество: ${variant.name}`);
      plus.disabled = variant.stock <= quantity;
      plus.addEventListener("click", () => {
        state.selection[variant.id] = Math.min(variant.stock, quantity + 1);
        renderVariants();
      });
      controls.append(minus, value, plus);
      row.append(info, controls);
      el.variantList.append(row);
    }

    const canAdd = selectedQuantity() > 0;
    el.addToCartButton.disabled = !canAdd;
    el.goToCartButton.disabled = !canAdd;
  }

  function addSelection(openCartAfter) {
    const product = state.currentProduct;
    if (!product || !selectedQuantity()) return;
    let added = 0;
    for (const variant of product.variants) {
      const quantity = state.selection[variant.id] || 0;
      if (quantity < 1 || variant.stock < 1) continue;
      const key = String(variant.id);
      const current = state.cart[key] || 0;
      const next = Math.min(variant.stock, current + quantity);
      added += next - current;
      if (next > 0) state.cart[key] = next;
    }
    saveCart();
    renderCart();
    closeProduct();
    if (openCartAfter) {
      setView("cart");
    } else if (added > 0) {
      showToast("Добавлено в корзину");
    } else {
      showToast("В корзине уже максимальное количество по остатку");
    }
  }

  function getCartLines() {
    const lines = [];
    const valid = {};
    for (const product of state.products) {
      for (const variant of product.variants) {
        const key = String(variant.id);
        const quantity = state.cart[key] || 0;
        if (!quantity || variant.stock < 1) continue;
        const capped = Math.min(quantity, variant.stock);
        valid[key] = capped;
        lines.push({ product, variant, quantity: capped, total: capped * variant.price_kgs });
      }
    }
    if (JSON.stringify(valid) !== JSON.stringify(state.cart)) {
      state.cart = valid;
      saveCart();
    }
    return lines;
  }

  function updateCart(variantId, delta) {
    const key = String(variantId);
    const variant = state.products.flatMap((product) => product.variants).find((item) => item.id === Number(variantId));
    if (!variant) return;
    const quantity = Math.min(variant.stock, Math.max(0, (state.cart[key] || 0) + delta));
    if (quantity) state.cart[key] = quantity;
    else delete state.cart[key];
    saveCart();
    renderCart();
  }

  function renderCartCount() {
    const count = Object.values(state.cart).reduce((sum, quantity) => sum + quantity, 0);
    el.cartCount.textContent = count > 99 ? "99+" : String(count);
    el.cartCount.hidden = count === 0;
  }

  function renderCart() {
    el.cartItems.replaceChildren();
    if (!state.loaded) {
      const stateCard = make("div", "state-card");
      if (state.loadError) {
        stateCard.append(make("span", "state-icon", "⚠"), make("h2", "", "Корзина недоступна"));
        stateCard.append(make("p", "", "Сначала нужно загрузить каталог с сервера."));
      } else {
        stateCard.append(make("span", "spinner"), make("p", "", "Загружаем корзину…"));
      }
      el.cartItems.append(stateCard);
      el.cartSummary.hidden = true;
      return;
    }
    const lines = getCartLines();
    if (!lines.length) {
      const empty = make("div", "state-card");
      empty.append(make("span", "state-icon", "🛒"), make("h2", "", "Корзина пока пуста"));
      empty.append(make("p", "", "Откройте карточку товара в каталоге и выберите вариант."));
      el.cartItems.append(empty);
      el.cartSummary.hidden = true;
      return;
    }

    let total = 0;
    for (const line of lines) {
      total += line.total;
      const row = make("article", "cart-line");
      row.append(media(line.product.image_url, "cart-line-image", line.product.name));
      const info = make("div", "cart-line-info");
      info.append(make("h2", "", line.product.name));
      info.append(make("p", "", line.variant.name));
      const control = make("div", "quantity-control");
      const minus = make("button", "", "−");
      minus.type = "button";
      minus.setAttribute("aria-label", "Уменьшить количество");
      minus.dataset.cartAction = "minus";
      minus.dataset.variantId = String(line.variant.id);
      const quantity = make("span", "quantity-value", String(line.quantity));
      const plus = make("button", "", "+");
      plus.type = "button";
      plus.disabled = line.quantity >= line.variant.stock;
      plus.setAttribute("aria-label", "Увеличить количество");
      plus.dataset.cartAction = "plus";
      plus.dataset.variantId = String(line.variant.id);
      control.append(minus, quantity, plus);
      info.append(control);

      const totalColumn = make("div", "cart-line-total");
      totalColumn.append(make("span", "", money(line.total)));
      const remove = make("button", "remove-line", "Удалить");
      remove.type = "button";
      remove.dataset.cartAction = "remove";
      remove.dataset.variantId = String(line.variant.id);
      totalColumn.append(remove);
      row.append(info, totalColumn);
      el.cartItems.append(row);
    }

    el.cartSummary.replaceChildren(make("span", "", "Итого"), make("strong", "", money(total)));
    el.cartSummary.hidden = false;
  }

  function setView(view) {
    state.view = view;
    el.catalogView.hidden = view !== "catalog";
    el.cartView.hidden = view !== "cart";
    el.catalogTab.classList.toggle("is-active", view === "catalog");
    el.cartTab.classList.toggle("is-active", view === "cart");
    if (view === "catalog") {
      el.catalogTab.setAttribute("aria-current", "page");
      el.cartTab.removeAttribute("aria-current");
    } else {
      el.cartTab.setAttribute("aria-current", "page");
      el.catalogTab.removeAttribute("aria-current");
      renderCart();
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function showToast(message) {
    el.toast.textContent = message;
    el.toast.hidden = false;
    window.clearTimeout(state.toastTimer);
    state.toastTimer = window.setTimeout(() => { el.toast.hidden = true; }, 2200);
  }

  async function loadCatalog() {
    state.loaded = false;
    state.loadError = false;
    renderProducts();
    try {
      const response = await fetch("/api/products", { cache: "no-store" });
      if (!response.ok) throw new Error("catalog request failed");
      const payload = await response.json();
      if (!Array.isArray(payload.products)) throw new Error("invalid catalog response");
      state.products = payload.products.map((product) => ({
        ...product,
        id: Number(product.id),
        name: String(product.name || ""),
        category: String(product.category || ""),
        description: String(product.description || ""),
        image_url: String(product.image_url || ""),
        variants: Array.isArray(product.variants) ? product.variants.map((variant) => ({
          ...variant,
          id: Number(variant.id),
          name: String(variant.name || ""),
          price_kgs: Math.max(0, Number(variant.price_kgs) || 0),
          stock: Math.max(0, Number(variant.stock) || 0),
        })) : [],
      }));
      state.loaded = true;
      state.loadError = false;
      renderCategories();
      renderProducts();
      renderCart();
      renderCartCount();
    } catch {
      state.loaded = false;
      state.loadError = true;
      renderProducts();
      renderCartCount();
    }
  }

  el.productGrid.addEventListener("click", (event) => {
    const retry = event.target.closest(".retry-button");
    if (retry) {
      loadCatalog();
      return;
    }
    const card = event.target.closest("[data-product-id]");
    if (card) {
      const product = findProduct(card.dataset.productId);
      if (product) openProduct(product);
    }
  });

  el.searchInput.addEventListener("input", () => {
    state.query = el.searchInput.value;
    renderProducts();
  });
  el.catalogTab.addEventListener("click", () => setView("catalog"));
  el.cartTab.addEventListener("click", () => setView("cart"));
  el.closeDialog.addEventListener("click", closeProduct);
  el.productDialog.addEventListener("click", (event) => {
    if (event.target === el.productDialog) closeProduct();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !el.productDialog.hidden) closeProduct();
  });
  el.addToCartButton.addEventListener("click", () => addSelection(false));
  el.goToCartButton.addEventListener("click", () => addSelection(true));
  el.cartItems.addEventListener("click", (event) => {
    const button = event.target.closest("[data-cart-action]");
    if (!button) return;
    const id = button.dataset.variantId;
    if (button.dataset.cartAction === "remove") updateCart(id, -(state.cart[String(id)] || 0));
    if (button.dataset.cartAction === "minus") updateCart(id, -1);
    if (button.dataset.cartAction === "plus") updateCart(id, 1);
  });

  renderCartCount();
  loadCatalog();
})();
