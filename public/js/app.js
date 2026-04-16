/**
 * CartFlow — Frontend Application
 *
 * Handles all DOM interactions, API calls, WebSocket real-time updates,
 * and UI state management for the shopping cart.
 */

(function () {
  "use strict";

  // ─── API Helper ───
  const api = {
    async get(url) {
      const res = await fetch(url, { credentials: "include" });
      return res.json();
    },
    async post(url, body) {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body),
      });
      return { data: await res.json(), ok: res.ok };
    },
    async put(url, body) {
      const res = await fetch(url, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body),
      });
      return { data: await res.json(), ok: res.ok };
    },
    async del(url, body) {
      const res = await fetch(url, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body),
      });
      return { data: await res.json(), ok: res.ok };
    },
  };

  // ─── DOM References ───
  const $ = (sel) => document.querySelector(sel);
  const productsGrid = $("#products-grid");
  const cartBadge = $("#cart-badge");
  const cartToggleBtn = $("#cart-toggle-btn");
  const cartCloseBtn = $("#cart-close-btn");
  const cartOverlay = $("#cart-overlay");
  const cartDrawer = $("#cart-drawer");
  const cartBody = $("#cart-body");
  const cartTotal = $("#cart-total");
  const checkoutBtn = $("#checkout-btn");
  const clearCartBtn = $("#clear-cart-btn");
  const checkoutModalOverlay = $("#checkout-modal-overlay");
  const checkoutModalBody = $("#checkout-modal-body");
  const checkoutModalClose = $("#checkout-modal-close");
  const toastContainer = $("#toast-container");

  // ─── State ───
  let products = [];
  let cartItems = [];

  // ─── Toast Notifications ───
  function showToast(message, type = "success") {
    const icons = { success: "✓", error: "✕", info: "ℹ" };
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.innerHTML = `<span>${icons[type] || "•"}</span> ${message}`;
    toastContainer.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
  }

  // ─── Cart Drawer Toggle ───
  function openCart() {
    cartOverlay.classList.add("open");
    cartDrawer.classList.add("open");
    document.body.style.overflow = "hidden";
  }

  function closeCart() {
    cartOverlay.classList.remove("open");
    cartDrawer.classList.remove("open");
    document.body.style.overflow = "";
  }

  cartToggleBtn.addEventListener("click", () => {
    if (cartDrawer.classList.contains("open")) closeCart();
    else { loadCart(); openCart(); }
  });
  cartCloseBtn.addEventListener("click", closeCart);
  cartOverlay.addEventListener("click", closeCart);

  // ─── Badge Update ───
  function updateBadge(count) {
    cartBadge.textContent = count;
    cartBadge.classList.remove("pulse");
    void cartBadge.offsetWidth; // Force reflow to retrigger animation
    cartBadge.classList.add("pulse");
  }

  // ─── Render Products ───
  function renderProducts() {
    if (products.length === 0) {
      productsGrid.innerHTML = `<p style="color:var(--text-muted);grid-column:1/-1;text-align:center;">No products available. Run <code>npm run seed</code> to load sample data.</p>`;
      return;
    }

    productsGrid.innerHTML = products.map((p) => {
      let badgeClass = "";
      let badgeText = `${p.stock} in stock`;
      if (p.stock === 0) { badgeClass = "out"; badgeText = "Out of stock"; }
      else if (p.stock <= 5) { badgeClass = "low"; badgeText = `Only ${p.stock} left`; }

      return `
        <div class="product-card" id="product-${p.id}">
          <div class="product-card__image-wrapper">
            <img class="product-card__image" src="${p.image}" alt="${p.name}" loading="lazy" onerror="this.src='data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 400 200%22><rect fill=%22%23111827%22 width=%22400%22 height=%22200%22/><text x=%2250%25%22 y=%2250%25%22 fill=%22%2364748b%22 text-anchor=%22middle%22 dy=%22.3em%22 font-size=%2218%22>No Image</text></svg>'" />
            <span class="product-card__stock-badge ${badgeClass}">${badgeText}</span>
          </div>
          <div class="product-card__body">
            <h3 class="product-card__name">${p.name}</h3>
            <p class="product-card__desc">${p.description}</p>
            <div class="product-card__footer">
              <span class="product-card__price">$${p.price.toFixed(2)}</span>
              <button class="btn btn--add" id="add-btn-${p.id}" data-id="${p.id}" ${p.stock === 0 ? "disabled" : ""}>
                ${p.stock === 0 ? "Sold Out" : "Add to Cart"}
              </button>
            </div>
          </div>
        </div>`;
    }).join("");

    // Attach click handlers
    productsGrid.querySelectorAll(".btn--add").forEach((btn) => {
      btn.addEventListener("click", () => addToCart(btn.dataset.id));
    });
  }

  // ─── Show Loading Skeletons ───
  function showSkeletons() {
    productsGrid.innerHTML = Array(8).fill('<div class="skeleton skeleton-card"></div>').join("");
  }

  // ─── Load Products ───
  async function loadProducts() {
    showSkeletons();
    try {
      const data = await api.get("/api/products");
      products = data.products || [];
      renderProducts();
    } catch (err) {
      productsGrid.innerHTML = `<p style="color:var(--danger);grid-column:1/-1;text-align:center;">Failed to load products. Is the server running?</p>`;
    }
  }

  // ─── Add to Cart ───
  async function addToCart(productId) {
    const btn = $(`#add-btn-${productId}`);
    const originalText = btn.textContent;
    btn.disabled = true;
    btn.textContent = "Adding...";

    try {
      const { data, ok } = await api.post("/api/cart/add", { product_id: productId, quantity: 1 });
      if (ok) {
        showToast("Added to cart!");
        loadCart();
        loadProducts(); // Refresh stock
      } else {
        showToast(data.error || "Failed to add", "error");
      }
    } catch (err) {
      showToast("Network error", "error");
    }

    btn.disabled = false;
    btn.textContent = originalText;
  }

  // ─── Load Cart ───
  async function loadCart() {
    try {
      const data = await api.get("/api/cart/view");
      cartItems = data.items || [];
      updateBadge(data.item_count || 0);
      renderCart(data);
    } catch (err) {
      console.error("Failed to load cart:", err);
    }
  }

  // ─── Render Cart ───
  function renderCart(data) {
    const items = data.items || [];

    if (items.length === 0) {
      cartBody.innerHTML = `
        <div class="cart-empty">
          <div class="cart-empty__icon">🛒</div>
          <p class="cart-empty__text">Your cart is empty</p>
        </div>`;
      cartTotal.textContent = "$0.00";
      checkoutBtn.disabled = true;
      return;
    }

    checkoutBtn.disabled = false;
    cartTotal.textContent = `$${(data.total || 0).toFixed(2)}`;

    cartBody.innerHTML = items.map((item) => `
      <div class="cart-item" id="cart-item-${item.product_id}">
        <img class="cart-item__image" src="${item.image}" alt="${item.name}" onerror="this.style.display='none'" />
        <div class="cart-item__details">
          <div class="cart-item__name">${item.name}</div>
          <div class="cart-item__price">$${item.price.toFixed(2)} each</div>
          <div class="cart-item__controls">
            <button class="qty-btn" data-action="decrement" data-id="${item.product_id}">−</button>
            <span class="cart-item__qty">${item.quantity}</span>
            <button class="qty-btn" data-action="increment" data-id="${item.product_id}">+</button>
          </div>
          <div class="cart-item__line-total">$${item.line_total.toFixed(2)}</div>
        </div>
        <button class="cart-item__remove" data-id="${item.product_id}" title="Remove item">&times;</button>
      </div>
    `).join("");

    // Attach handlers
    cartBody.querySelectorAll(".qty-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.id;
        const action = btn.dataset.action;
        const item = items.find((i) => i.product_id === id);
        if (!item) return;
        const newQty = action === "increment" ? item.quantity + 1 : item.quantity - 1;
        if (newQty <= 0) removeFromCart(id);
        else updateCartItem(id, newQty);
      });
    });

    cartBody.querySelectorAll(".cart-item__remove").forEach((btn) => {
      btn.addEventListener("click", () => removeFromCart(btn.dataset.id));
    });
  }

  // ─── Update Cart Item Quantity ───
  async function updateCartItem(productId, quantity) {
    try {
      const { data, ok } = await api.put("/api/cart/update", { product_id: productId, quantity });
      if (ok) {
        loadCart();
        loadProducts();
      } else {
        showToast(data.error || "Update failed", "error");
      }
    } catch (err) {
      showToast("Network error", "error");
    }
  }

  // ─── Remove from Cart ───
  async function removeFromCart(productId) {
    try {
      const { data, ok } = await api.del("/api/cart/remove", { product_id: productId });
      if (ok) {
        showToast("Item removed", "info");
        loadCart();
        loadProducts();
      } else {
        showToast(data.error || "Remove failed", "error");
      }
    } catch (err) {
      showToast("Network error", "error");
    }
  }

  // ─── Clear Cart ───
  clearCartBtn.addEventListener("click", async () => {
    try {
      const { data, ok } = await api.del("/api/cart/clear");
      if (ok) {
        showToast(`Cart cleared (${data.items_cleared} items)`, "info");
        loadCart();
        loadProducts();
      } else {
        showToast(data.error || "Clear failed", "error");
      }
    } catch (err) {
      showToast("Network error", "error");
    }
  });

  // ─── Checkout ───
  checkoutBtn.addEventListener("click", async () => {
    checkoutBtn.disabled = true;
    checkoutBtn.textContent = "Processing...";

    try {
      const { data, ok } = await api.post("/api/checkout");
      if (ok) {
        const order = data.order;
        checkoutModalBody.innerHTML = `
          <p class="modal__order-id">Order ID: <strong>${order.order_id}</strong></p>
          <ul class="modal__order-items">
            ${order.items.map((i) => `<li><span>${i.name} × ${i.quantity}</span><span>$${i.line_total.toFixed(2)}</span></li>`).join("")}
          </ul>
          <div class="modal__order-total">
            <span>Total Paid</span>
            <span>$${order.total.toFixed(2)}</span>
          </div>`;
        checkoutModalOverlay.classList.add("open");
        closeCart();
        loadCart();
        loadProducts();
      } else {
        showToast(data.error || "Checkout failed", "error");
        checkoutBtn.disabled = false;
      }
    } catch (err) {
      showToast("Network error", "error");
      checkoutBtn.disabled = false;
    }

    checkoutBtn.textContent = "Checkout";
  });

  checkoutModalClose.addEventListener("click", () => {
    checkoutModalOverlay.classList.remove("open");
  });

  // ─── WebSocket for Real-Time Updates ───
  function connectWebSocket() {
    const protocol = location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${protocol}//${location.host}/ws`);

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        // Refresh cart and products on any cart event
        loadCart();
        loadProducts();
      } catch (e) {
        // Ignore parse errors
      }
    };

    ws.onclose = () => {
      // Reconnect after 3 seconds
      setTimeout(connectWebSocket, 3000);
    };

    ws.onerror = () => {
      ws.close();
    };
  }

  // ─── Initialize ───
  loadProducts();
  loadCart();
  connectWebSocket();
})();
