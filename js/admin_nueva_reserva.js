(() => {
    const page = document.querySelector("[data-new-reservation-page]");
    if (!page) return;

    const rows = Array.from(page.querySelectorAll(".product-row"));
    const searchInput = page.querySelector("[data-product-search]");
    const categoryBtns = Array.from(page.querySelectorAll(".category-tabs .tab-btn"));
    const hiddenItemsJson = page.querySelector("#form-items-json");
    const cartItemsContainer = page.querySelector("[data-cart-items]");
    const cartCountBadge = page.querySelector("[data-cart-count]");
    const clearCartBtn = page.querySelector("[data-clear-cart]");
    const countBadge = page.querySelector("[data-product-count]");
    const summaryTotal = page.querySelector("#summary-total");
    const summaryDeposit = page.querySelector("#summary-deposit");
    const timeSelect = page.querySelector("[data-time-select]");
    const dateInput = page.querySelector("[data-date-input]");
    const phoneInput = page.querySelector("[data-phone-input]");
    const labelFecha = page.querySelector("#label-input-fecha");
    const ayudaFecha = page.querySelector("#fecha-ayuda-admin");

    let activeCategory = "";
    let searchQuery = "";
    const cart = [];

    function escapeHtml(value) {
        return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[ch]);
    }

    function fmt(val) {
        return new Intl.NumberFormat("es-US", { style: "currency", currency: "USD" }).format(Number(val) || 0);
    }

    // ── Horario del negocio ──────────────────────────────────────────
    // Lunes: 2:00 PM – 6:00 PM | Martes–Sábado: 10:00 AM – 6:00 PM | Domingo: cerrado
    function getAvailableHours(dayOfWeek) {
        if (dayOfWeek === 0) return [];
        if (dayOfWeek === 1) {
            return ["2:00 PM", "2:30 PM", "3:00 PM", "3:30 PM",
                    "4:00 PM", "4:30 PM", "5:00 PM", "5:30 PM", "6:00 PM"];
        }
        return [
            "10:00 AM", "10:30 AM", "11:00 AM", "11:30 AM",
            "12:00 PM", "12:30 PM",  "1:00 PM",  "1:30 PM",
             "2:00 PM",  "2:30 PM",  "3:00 PM",  "3:30 PM",
             "4:00 PM",  "4:30 PM",  "5:00 PM",  "5:30 PM",  "6:00 PM"
        ];
    }

    function populateTimeSelect(dateStr) {
        if (!timeSelect) return;
        const previousVal = timeSelect.value;
        timeSelect.innerHTML = "";

        if (!dateStr) {
            timeSelect.innerHTML = '<option value="" disabled selected>Selecciona primero una fecha</option>';
            return;
        }

        const [y, m, d] = dateStr.split("-").map(Number);
        const dow = new Date(y, m - 1, d).getDay();
        const hours = getAvailableHours(dow);

        if (hours.length === 0) {
            timeSelect.innerHTML = '<option value="" disabled selected>Domingo – local cerrado</option>';
            return;
        }

        const defaultHour = hours.includes(previousVal)
            ? previousVal
            : (hours.includes("3:00 PM") ? "3:00 PM" : hours[0]);

        hours.forEach((h) => {
            const opt = document.createElement("option");
            opt.value = h;
            opt.textContent = h;
            if (h === defaultHour) opt.selected = true;
            timeSelect.appendChild(opt);
        });
    }

    if (dateInput) {
        populateTimeSelect(dateInput.value);
        dateInput.addEventListener("change", () => populateTimeSelect(dateInput.value));
    }

    // ── Teléfono: solo dígitos + guión automático al 4to dígito ────────
    if (phoneInput) {
        phoneInput.addEventListener("input", (e) => {
            let raw = e.target.value.replace(/\D/g, "");
            if (raw.length > 8) raw = raw.slice(0, 8);
            e.target.value = raw.length > 4 ? `${raw.slice(0, 4)}-${raw.slice(4)}` : raw;
        });

        phoneInput.addEventListener("keydown", (e) => {
            const allowed = ["Backspace", "Delete", "ArrowLeft", "ArrowRight", "Tab", "Home", "End"];
            if (allowed.includes(e.key)) return;
            if (!/^\d$/.test(e.key)) e.preventDefault();
        });
    }

    function getItemMaxQty(item) {
        if (item.seVendePorciones && item.tipoVenta === "porciones") {
            return Math.max(1, Math.min(30, Number(item.numPorciones) || 1));
        }
        return 30;
    }

    function getItemUnitPrice(item) {
        if (item.seVendePorciones && item.tipoVenta === "porciones") {
            return Number(item.precioPorcion || item.precio) || 0;
        }
        return Number(item.precio) || 0;
    }

    function isSinAnticipacion(item) {
        const esPorciones = item.seVendePorciones && item.tipoVenta === "porciones";
        return esPorciones || item.esBebida || item.categoria === "Porciones de Pasteles";
    }

    function syncHiddenInput() {
        if (!hiddenItemsJson) return;
        const payload = cart.map((item) => ({
            id: Number(item.id),
            cantidad: Number(item.cantidad),
            tipo_venta: item.tipoVenta
        }));
        hiddenItemsJson.value = JSON.stringify(payload);
    }

    function updateCatalogBadges() {
        const countByProduct = {};
        cart.forEach((item) => {
            countByProduct[item.id] = (countByProduct[item.id] || 0) + item.cantidad;
        });

        rows.forEach((row) => {
            const id = row.dataset.id;
            const qty = countByProduct[id] || 0;
            const inCart = qty > 0;
            row.classList.toggle("is-selected", inCart);
            const btn = row.querySelector(".row-select-btn");
            if (btn) {
                btn.classList.toggle("in-cart", inCart);
                btn.textContent = inCart ? `+ Agregar (${qty})` : "+ Agregar";
            }
        });
    }

    function recalculateOrderState() {
        let total = 0;
        let totalUnidades = 0;
        cart.forEach((item) => {
            total += getItemUnitPrice(item) * item.cantidad;
            totalUnidades += item.cantidad;
        });
        const deposit = total / 2;

        if (summaryTotal) summaryTotal.textContent = fmt(total);
        if (summaryDeposit) summaryDeposit.textContent = fmt(deposit);
        if (cartCountBadge) {
            cartCountBadge.textContent = cart.length === 0
                ? "0"
                : `${cart.length} (${totalUnidades} u.)`;
        }
        if (clearCartBtn) {
            clearCartBtn.hidden = cart.length === 0;
        }

        // Regla de anticipación: si algún producto NO es porción ni bebida, mínimo 5 días
        if (dateInput) {
            const fechaHoy = dateInput.dataset.fechaHoy || "";
            const fecha5dias = dateInput.dataset.fecha5dias || "";
            if (cart.length === 0) {
                dateInput.min = fechaHoy;
                if (labelFecha) labelFecha.textContent = "Fecha de retiro";
                if (ayudaFecha) ayudaFecha.textContent = "Agrega productos para calcular la anticipación requerida.";
            } else {
                const requiere5Dias = cart.some((item) => !isSinAnticipacion(item));
                if (requiere5Dias) {
                    dateInput.min = fecha5dias;
                    if (labelFecha) labelFecha.textContent = "Fecha de retiro (mínimo 5 días)";
                    if (ayudaFecha) {
                        ayudaFecha.textContent = "El pedido incluye productos que requieren al menos 5 días de anticipación.";
                    }
                    if (!dateInput.value || dateInput.value < fecha5dias) {
                        dateInput.value = fecha5dias;
                        populateTimeSelect(dateInput.value);
                    }
                } else {
                    dateInput.min = fechaHoy;
                    if (labelFecha) labelFecha.textContent = "Fecha de retiro (Disponible hoy)";
                    if (ayudaFecha) {
                        ayudaFecha.textContent = "Todos los productos seleccionados pueden retirarse desde hoy (porciones o bebidas).";
                    }
                    if (!dateInput.value || dateInput.value < fechaHoy) {
                        dateInput.value = fechaHoy;
                        populateTimeSelect(dateInput.value);
                    }
                }
            }
        }

        syncHiddenInput();
        updateCatalogBadges();
    }

    function renderCart() {
        if (!cartItemsContainer) return;

        if (cart.length === 0) {
            cartItemsContainer.innerHTML = `
                <div class="cart-empty">
                    <span>🛒</span>
                    <p>Agrega uno o varios productos desde el catálogo de la derecha usando <strong>«+ Agregar»</strong>.</p>
                </div>
            `;
            recalculateOrderState();
            return;
        }

        cartItemsContainer.innerHTML = cart.map((item, idx) => {
            const unitPrice = getItemUnitPrice(item);
            const subtotal = unitPrice * item.cantidad;
            const maxQty = getItemMaxQty(item);
            const thumb = item.imagen
                ? `<img src="${escapeHtml(item.imagen)}" alt="${escapeHtml(item.nombre)}">`
                : `<span aria-hidden="true">🍰</span>`;
            const modeToggle = item.seVendePorciones
                ? `<div class="cart-mode-toggle">
                    <button type="button" class="cart-mode-btn ${item.tipoVenta === "porciones" ? "is-active" : ""}" data-cart-mode="${idx}" data-mode="porciones">🍰 Porción (${fmt(item.precioPorcion)})</button>
                    <button type="button" class="cart-mode-btn ${item.tipoVenta === "completo" ? "is-active" : ""}" data-cart-mode="${idx}" data-mode="completo">🎂 Completo (${fmt(item.precio)})</button>
                   </div>`
                : "";

            return `
                <div class="cart-item-card" data-cart-index="${idx}">
                    <div class="cart-item-thumb">${thumb}</div>
                    <div class="cart-item-info">
                        <strong title="${escapeHtml(item.nombre)}">${escapeHtml(item.nombre)}</strong>
                        <div class="cart-item-meta">${fmt(unitPrice)} c/u${item.seVendePorciones && item.tipoVenta === "porciones" ? ` · Máx. ${maxQty} porc.` : ""}</div>
                        ${modeToggle}
                    </div>
                    <div class="cart-item-actions">
                        <div class="cart-qty-control">
                            <button type="button" class="cart-qty-btn" data-qty-step="-1" data-idx="${idx}" aria-label="Disminuir cantidad">−</button>
                            <input type="number" class="cart-qty-input" min="1" max="${maxQty}" value="${item.cantidad}" data-qty-direct="${idx}" aria-label="Cantidad de ${escapeHtml(item.nombre)}">
                            <button type="button" class="cart-qty-btn" data-qty-step="1" data-idx="${idx}" aria-label="Aumentar cantidad">+</button>
                        </div>
                        <div class="cart-item-bottom">
                            <span class="cart-item-subtotal">${fmt(subtotal)}</span>
                            <button type="button" class="cart-remove-btn" data-remove-idx="${idx}" title="Quitar producto" aria-label="Quitar ${escapeHtml(item.nombre)}">×</button>
                        </div>
                    </div>
                </div>
            `;
        }).join("");

        recalculateOrderState();
    }

    function addProductFromRow(row) {
        if (!row) return;
        const id = row.dataset.id;
        const nombre = row.dataset.nombre;
        const precio = Number(row.dataset.precio) || 0;
        const imagen = row.dataset.imagen || "";
        const categoria = (row.dataset.categoria || "").trim();
        const seVendePorciones = row.dataset.seVendePorPorciones === "1";
        const numPorciones = Number(row.dataset.numeroPorciones) || 0;
        const precioPorcion = Number(row.dataset.precioPorcion) || 0;
        const esBebida = categoria.toLowerCase() === "bebidas";
        const defaultTipoVenta = (seVendePorciones && numPorciones > 0 && (categoria === "Porciones de Pasteles" || precioPorcion > 0))
            ? "porciones"
            : "completo";

        const existente = cart.find((it) => it.id === id && it.tipoVenta === defaultTipoVenta);
        if (existente) {
            const maxQty = getItemMaxQty(existente);
            if (existente.cantidad < maxQty) {
                existente.cantidad += 1;
            } else {
                alert(`"${nombre}" alcanzó el máximo disponible (${maxQty}).`);
                return;
            }
        } else {
            cart.push({
                id,
                nombre,
                categoria,
                precio,
                imagen,
                seVendePorciones,
                numPorciones,
                precioPorcion,
                esBebida,
                tipoVenta: defaultTipoVenta,
                cantidad: 1
            });
        }

        renderCart();
        const cartBox = page.querySelector("[data-cart-panel]");
        if (cartBox && cartBox.animate) {
            cartBox.animate([
                { borderColor: "#f23271" },
                { borderColor: "#f4d6e0" }
            ], { duration: 320, easing: "ease-out" });
        }
    }

    rows.forEach((row) => {
        row.addEventListener("click", () => addProductFromRow(row));
    });

    if (cartItemsContainer) {
        cartItemsContainer.addEventListener("click", (e) => {
            const stepBtn = e.target.closest("[data-qty-step]");
            if (stepBtn) {
                const idx = Number(stepBtn.dataset.idx);
                const item = cart[idx];
                if (!item) return;
                const delta = Number(stepBtn.dataset.qtyStep);
                const maxQty = getItemMaxQty(item);
                const next = item.cantidad + delta;
                if (next < 1) {
                    cart.splice(idx, 1);
                } else if (next > maxQty) {
                    item.cantidad = maxQty;
                } else {
                    item.cantidad = next;
                }
                renderCart();
                return;
            }

            const removeBtn = e.target.closest("[data-remove-idx]");
            if (removeBtn) {
                const idx = Number(removeBtn.dataset.removeIdx);
                if (idx >= 0 && idx < cart.length) {
                    cart.splice(idx, 1);
                    renderCart();
                }
                return;
            }

            const modeBtn = e.target.closest("[data-cart-mode]");
            if (modeBtn) {
                const idx = Number(modeBtn.dataset.cartMode);
                const newMode = modeBtn.dataset.mode;
                const item = cart[idx];
                if (!item || item.tipoVenta === newMode) return;

                // Si ya existe otra línea con el mismo producto y esa modalidad, fusionarlas
                const duplicateIdx = cart.findIndex((other, i) => i !== idx && other.id === item.id && other.tipoVenta === newMode);
                if (duplicateIdx !== -1) {
                    const target = cart[duplicateIdx];
                    target.cantidad = Math.min(getItemMaxQty(target), target.cantidad + item.cantidad);
                    cart.splice(idx, 1);
                } else {
                    item.tipoVenta = newMode;
                    const maxQty = getItemMaxQty(item);
                    if (item.cantidad > maxQty) item.cantidad = maxQty;
                }
                renderCart();
            }
        });

        cartItemsContainer.addEventListener("change", (e) => {
            const directInput = e.target.closest("[data-qty-direct]");
            if (!directInput) return;
            const idx = Number(directInput.dataset.qtyDirect);
            const item = cart[idx];
            if (!item) return;
            const maxQty = getItemMaxQty(item);
            let val = Number(directInput.value) || 1;
            if (val < 1) val = 1;
            if (val > maxQty) val = maxQty;
            item.cantidad = val;
            renderCart();
        });
    }

    if (clearCartBtn) {
        clearCartBtn.addEventListener("click", () => {
            cart.length = 0;
            renderCart();
        });
    }

    // Filtro de búsqueda y categorías
    function applyFilters() {
        let visible = 0;
        rows.forEach((row) => {
            const nombre = (row.dataset.nombre || "").toLowerCase();
            const cat = (row.dataset.categoria || "").toLowerCase();
            const matchesCat = !activeCategory || cat === activeCategory.toLowerCase();
            const matchesSearch = !searchQuery || nombre.includes(searchQuery) || cat.includes(searchQuery);
            const show = matchesCat && matchesSearch;
            row.hidden = !show;
            if (show) visible++;
        });
        if (countBadge) countBadge.textContent = String(visible);
    }

    if (searchInput) {
        searchInput.addEventListener("input", (e) => {
            searchQuery = e.target.value.trim().toLowerCase();
            applyFilters();
        });
    }

    categoryBtns.forEach((btn) => {
        btn.addEventListener("click", () => {
            categoryBtns.forEach((b) => b.classList.remove("active"));
            btn.classList.add("active");
            activeCategory = btn.dataset.category || "";
            applyFilters();
        });
    });

    // Validación en el submit
    const form = page.querySelector("[data-reservation-form]");
    if (form) {
        form.addEventListener("submit", (e) => {
            if (cart.length === 0) {
                e.preventDefault();
                alert("Agrega al menos un producto del catálogo antes de confirmar la reserva.");
                return;
            }

            // Validar límite acumulado de porciones por producto en todo el pedido
            const porcionesPorProd = {};
            for (const item of cart) {
                if (item.seVendePorciones && item.tipoVenta === "porciones") {
                    porcionesPorProd[item.id] = (porcionesPorProd[item.id] || 0) + item.cantidad;
                    if (porcionesPorProd[item.id] > item.numPorciones) {
                        e.preventDefault();
                        alert(`"${item.nombre}" solo tiene ${item.numPorciones} porción(es) disponibles.`);
                        return;
                    }
                }
            }

            syncHiddenInput();

            if (dateInput && dateInput.value && dateInput.min) {
                const chosen = new Date(dateInput.value + "T00:00:00");
                const minDate = new Date(dateInput.min + "T00:00:00");
                if (chosen < minDate) {
                    e.preventDefault();
                    alert(`La fecha de retiro no puede ser anterior al ${dateInput.min}.`);
                    dateInput.focus();
                    return;
                }
            }

            if (timeSelect && !timeSelect.value) {
                e.preventDefault();
                alert("El local está cerrado el día seleccionado. Por favor elige otra fecha.");
                dateInput && dateInput.focus();
                return;
            }

            const emailInput = form.querySelector("[data-email-input]");
            const emailVal = emailInput ? emailInput.value.trim() : "";
            if (emailVal) {
                const emailRegex = /^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$/;
                if (!emailRegex.test(emailVal)) {
                    e.preventDefault();
                    alert("El correo electrónico no es válido. Usa un formato como nombre@gmail.com");
                    emailInput.focus();
                    return;
                }
            }

            if (phoneInput) {
                const phoneVal = phoneInput.value.trim();
                if (!/^\d{4}-\d{4}$/.test(phoneVal)) {
                    e.preventDefault();
                    alert("El teléfono debe tener el formato 0000-0000 (8 dígitos).");
                    phoneInput.focus();
                    return;
                }
            }
        });
    }

    renderCart();
})();
