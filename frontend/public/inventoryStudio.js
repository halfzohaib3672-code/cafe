// ============================================================================
// GARAGEM HAM BURGER — RAW MATERIALS INVENTORY & RECIPE STUDIO MODULE
// Modular UI renderer for Inventory, Recipe Builder, Costing, GRN & Reports.
// ============================================================================
(function () {
  function fmtNum(v, decimals = 3) {
    const n = Number(v || 0);
    if (!Number.isFinite(n)) return '0';
    return String(Number(n.toFixed(decimals)));
  }

  function alertBadgeHtml(m) {
    if (m.is_archived) return '<span class="badge badge-warning">Archived</span>';
    if (m.is_expired) return '<span class="badge badge-danger">⛔ Expired</span>';
    if (m.is_out_of_stock) return '<span class="badge badge-danger">❌ Out of Stock</span>';
    if (m.is_low_stock) return '<span class="badge badge-warning">⚠️ Low Stock</span>';
    if (m.is_expiring_soon) return `<span class="badge badge-warning">⏳ Exp ${m.days_to_expiry}d</span>`;
    return '<span class="badge badge-success">✔ Available</span>';
  }

  function movBadgeHtml(type) {
    if (type === 'order_deduction') return '<span class="badge badge-warning">🍔 Order Deduction</span>';
    if (type === 'purchase' || type === 'purchase_received') return '<span class="badge badge-success">🚛 Purchase</span>';
    if (type === 'return') return '<span class="badge badge-info">↩️ Order Return</span>';
    if (['wastage', 'damaged', 'expired', 'staff_consumption'].includes(type)) {
      return `<span class="badge badge-danger">🗑️ ${type.replace(/_/g, ' ').toUpperCase()}</span>`;
    }
    return `<span class="badge badge-info">⚖️ ${String(type || 'adjustment').replace(/_/g, ' ').toUpperCase()}</span>`;
  }

  function getFilteredMaterials(ctx) {
    const { state } = ctx;
    const q = String(state.invSearch || '').trim().toLowerCase();
    const cat = state.invCategory || 'all';
    const f = state.invFilter || 'all';
    const sortBy = state.invSort || 'id';
    const dir = state.invSortDir === 'desc' ? -1 : 1;

    let list = [...(state.inventory || [])];
    if (f === 'available') list = list.filter((m) => !m.is_archived && !m.is_low_stock && !m.is_out_of_stock);
    else if (f === 'low_stock') list = list.filter((m) => m.is_low_stock);
    else if (f === 'out_of_stock') list = list.filter((m) => m.is_out_of_stock);
    else if (f === 'expiring_soon') list = list.filter((m) => m.is_expiring_soon || m.is_expired);
    else if (f === 'archived') list = list.filter((m) => m.is_archived);
    else list = list.filter((m) => !m.is_archived);

    if (cat !== 'all') list = list.filter((m) => String(m.category || '') === cat);
    if (q) {
      list = list.filter(
        (m) =>
          String(m.name || '').toLowerCase().includes(q) ||
          String(m.name_ur || '').toLowerCase().includes(q) ||
          String(m.material_code || '').toLowerCase().includes(q) ||
          String(m.barcode || '').toLowerCase().includes(q) ||
          String(m.supplier_name || '').toLowerCase().includes(q)
      );
    }

    list.sort((a, b) => {
      if (sortBy === 'name') return dir * String(a.name || '').localeCompare(String(b.name || ''));
      if (sortBy === 'stock') return dir * (Number(a.current_stock || 0) - Number(b.current_stock || 0));
      if (sortBy === 'value') return dir * (Number(a.stock_value || 0) - Number(b.stock_value || 0));
      if (sortBy === 'cost') return dir * (Number(a.cost_per_unit || 0) - Number(b.cost_per_unit || 0));
      return dir * (Number(a.id || 0) - Number(b.id || 0));
    });
    return list;
  }

  function renderMaterialsRows(ctx, rows) {
    const { escHtml, formatPKR } = ctx;
    if (rows.length === 0) {
      return `<tr><td colspan="7" style="text-align: center; padding: 24px; color: var(--text-muted);">No raw materials match the current filter.</td></tr>`;
    }
    return rows.map((m) => {
      const dual = m.stock_display?.dual || `${fmtNum(m.current_stock)} ${m.unit}`;
      return `
        <tr>
          <td>
            <div style="display: flex; align-items: center; gap: 8px;">
              ${m.image_url ? `<img src="${escHtml(m.image_url)}" style="width: 34px; height: 34px; border-radius: 6px; object-fit: cover; border: 1px solid #cbd5e1;">` : ''}
              <div>
                <div style="font-weight: 800; color: #0f172a;">${escHtml(m.name)}</div>
                <div style="font-size: 11px; color: var(--text-muted);">
                  <span>${escHtml(m.material_code || '')}</span>
                  ${m.name_ur && m.name_ur !== m.name ? ` • <span dir="rtl">${escHtml(m.name_ur)}</span>` : ''}
                  ${m.storage_location ? ` • 📍 ${escHtml(m.storage_location)}` : ''}
                </div>
              </div>
            </div>
          </td>
          <td>
            <span class="badge badge-info">${escHtml(m.category || 'Other Items')}</span>
            ${m.supplier_name ? `<div style="font-size: 11px; color: var(--text-muted); margin-top: 2px;">🚛 ${escHtml(m.supplier_name)}</div>` : ''}
          </td>
          <td>
            <strong style="font-size: 13px; color: ${m.is_out_of_stock ? '#dc2626' : m.is_low_stock ? '#b45309' : '#0f172a'};">${escHtml(dual)}</strong>
            <div style="font-size: 10.5px; color: var(--text-muted);">1 ${escHtml(m.purchase_unit || m.unit)} = ${fmtNum(m.conversion_factor || 1)} ${escHtml(m.recipe_unit || m.unit)}</div>
          </td>
          <td>
            <div>Min: <strong>${fmtNum(m.min_stock_level)}</strong> ${escHtml(m.unit)}</div>
            <div style="font-size: 10.5px; color: var(--text-muted);">Reorder: ${fmtNum(m.reorder_quantity || 0)} ${escHtml(m.unit)}</div>
          </td>
          <td>
            <div><strong>${formatPKR(m.cost_per_unit || 0)}</strong> / ${escHtml(m.unit)}</div>
            <div style="font-size: 10.5px; color: var(--text-muted);">${formatPKR(m.cost_per_base_unit || 0)} / ${escHtml(m.recipe_unit || m.unit)} • Val: ${formatPKR(m.stock_value || 0)}</div>
          </td>
          <td>
            ${alertBadgeHtml(m)}
            ${m.expiry_date ? `<div style="font-size: 10.5px; color: var(--text-muted); margin-top: 2px;">Exp: ${escHtml(m.expiry_date)}</div>` : ''}
            ${m.negative_stock_warning ? `<div style="font-size: 10.5px; color: #dc2626; font-weight: 700;">⚠ Shortfall logged</div>` : ''}
          </td>
          <td>
            <div class="inv-actions-wrap">
              <button type="button" class="inv-mini-btn" onclick="openMaterialDetailModal(${m.id})">👁️ View</button>
              <button type="button" class="inv-mini-btn primary" onclick="openMaterialFormModal(${m.id})">✏️ Edit</button>
              <button type="button" class="inv-mini-btn success" onclick="openAdjustModalForMaterial(${m.id}, 'purchase_received')">⚖️ Restock</button>
              ${
                m.is_archived
                  ? `<button type="button" class="inv-mini-btn success" onclick="toggleArchiveMaterial(${m.id}, false)">🔄 Restore</button>`
                  : `<button type="button" class="inv-mini-btn warn" onclick="toggleArchiveMaterial(${m.id}, true)">🗄️ Archive</button>`
              }
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  function renderView(ctx) {
    const { state, escHtml, formatPKR, t } = ctx;
    const dash = state.invDashboard || {};
    const kpis = dash.kpis || {};
    const alerts = dash.alerts || {};
    const activeTab = state.invTab || 'materials';

    const tabs = [
      ['materials', `📦 ${t('inv_tab_materials')} (${state.inventory.length})`],
      ['recipes', `🍳 ${t('inv_tab_recipes')} (${(state.recipeCatalog || []).length})`],
      ['adjust', `⚖️ ${t('inv_tab_adjust')}`],
      ['purchases', `🚛 ${t('inv_tab_purchases')} (${(state.purchases || []).length})`],
      ['history', `📜 ${t('inv_tab_history')}`],
      ['wastage', `🗑️ ${t('inv_tab_wastage')}`],
      ['reports', `📈 ${t('inv_tab_reports')}`],
    ];

    let tabBody = '';
    if (activeTab === 'materials') {
      const allFiltered = getFilteredMaterials(ctx);
      const pageSize = 25;
      const totalPages = Math.max(1, Math.ceil(allFiltered.length / pageSize));
      const curPage = Math.min(totalPages, Math.max(1, Number(state.invPage || 1)));
      const pageRows = allFiltered.slice((curPage - 1) * pageSize, curPage * pageSize);
      const cats = state.invMeta?.categories || [];

      tabBody = `
        <div class="card-box">
          <div style="display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-bottom: 12px;">
            <input type="text" class="form-control" style="flex: 2; min-width: 210px;" placeholder="🔍 Search material, MAT-ID, barcode, supplier..."
              value="${escHtml(state.invSearch || '')}" oninput="InventoryStudio.onMaterialSearch(this.value)">
            <select class="form-control" style="flex: 1; min-width: 170px;" onchange="state.invCategory = this.value; state.invPage = 1; renderApp();">
              <option value="all">All Categories (${cats.length})</option>
              ${cats.map((c) => `<option value="${escHtml(c)}" ${state.invCategory === c ? 'selected' : ''}>${escHtml(c)}</option>`).join('')}
            </select>
            <select class="form-control" style="min-width: 145px; max-width: 175px;" onchange="state.invSort = this.value; renderApp();">
              <option value="id" ${state.invSort === 'id' ? 'selected' : ''}>Sort: Material ID</option>
              <option value="name" ${state.invSort === 'name' ? 'selected' : ''}>Sort: Name (A-Z)</option>
              <option value="stock" ${state.invSort === 'stock' ? 'selected' : ''}>Sort: Stock Level</option>
              <option value="value" ${state.invSort === 'value' ? 'selected' : ''}>Sort: Stock Value</option>
              <option value="cost" ${state.invSort === 'cost' ? 'selected' : ''}>Sort: Unit Cost</option>
            </select>
            <button type="button" class="btn-secondary" style="padding: 7px 10px;" onclick="state.invSortDir = state.invSortDir === 'desc' ? 'asc' : 'desc'; renderApp();">
              ${state.invSortDir === 'desc' ? '↓ Desc' : '↑ Asc'}
            </button>
          </div>

          <div class="printer-option-pills" style="margin-bottom: 12px;">
            ${[
              ['all', 'All Active'],
              ['available', '✔ Available'],
              ['low_stock', `⚠️ Low Stock (${kpis.low_stock_count ?? 0})`],
              ['out_of_stock', `❌ Out of Stock (${kpis.out_of_stock_count ?? 0})`],
              ['expiring_soon', `⏳ Expiring Soon (${(alerts.expiring_soon || []).length})`],
              ['archived', `🗄️ Archived (${kpis.archived_materials ?? 0})`],
            ].map(([k, lbl]) => `
              <button type="button" class="printer-pill-btn ${(state.invFilter || 'all') === k ? 'active' : ''}" onclick="state.invFilter = '${k}'; state.invPage = 1; renderApp();">${lbl}</button>
            `).join('')}
          </div>

          <div class="inv-table-wrap" style="max-height: 540px; overflow-y: auto;">
            <table class="inv-sticky-table">
              <thead>
                <tr>
                  <th>Material &amp; Code</th>
                  <th>Category / Supplier</th>
                  <th>Stock (Base &amp; Purchase Unit)</th>
                  <th>Min / Reorder</th>
                  <th>Purchase &amp; Base Cost</th>
                  <th>Status / Expiry</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody id="inv-materials-tbody">${renderMaterialsRows(ctx, pageRows)}</tbody>
            </table>
          </div>

          <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 10px; font-size: 12px; color: var(--text-muted);">
            <span>Showing ${pageRows.length} of ${allFiltered.length} materials (Page ${curPage} of ${totalPages})</span>
            <div style="display: flex; gap: 6px;">
              <button type="button" class="inv-mini-btn" ${curPage <= 1 ? 'disabled' : ''} onclick="state.invPage = ${curPage - 1}; renderApp();">← Prev</button>
              <button type="button" class="inv-mini-btn" ${curPage >= totalPages ? 'disabled' : ''} onclick="state.invPage = ${curPage + 1}; renderApp();">Next →</button>
            </div>
          </div>
        </div>
      `;
    } else if (activeTab === 'recipes') {
      const rq = String(state.invRecipeSearch || '').trim().toLowerCase();
      const rf = state.invRecipeFilter || 'all';
      let catalog = [...(state.recipeCatalog || [])];
      if (rf === 'configured') catalog = catalog.filter((r) => r.is_configured);
      else if (rf === 'unconfigured') catalog = catalog.filter((r) => !r.is_configured);
      else if (rf === 'deals') catalog = catalog.filter((r) => r.is_deal);
      if (rq) {
        catalog = catalog.filter(
          (r) =>
            String(r.product_name || '').toLowerCase().includes(qOrEmpty(rq)) ||
            String(r.category_name || '').toLowerCase().includes(rq) ||
            String(r.size_name || '').toLowerCase().includes(rq)
        );
      }

      tabBody = `
        <div class="card-box">
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 10px;">
            <div>
              <h3 class="card-title" style="margin: 0;">🍳 Product &amp; Size Recipe Costing Matrix</h3>
              <div style="font-size: 11.5px; color: #b45309; margin-top: 3px;">
                ⚠️ Recipe Gross Profit &amp; Margin % are <strong>estimates</strong> based on ingredient + packaging costs (excludes rent, staff &amp; utilities).
              </div>
            </div>
            <button type="button" class="btn-primary" onclick="openRecipeEditor(null)">➕ Configure New Recipe</button>
          </div>

          <div style="display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-bottom: 12px;">
            <input type="text" class="form-control" style="flex: 1; min-width: 220px;" placeholder="🔍 Search pizza, burger, shake, size or category..."
              value="${escHtml(state.invRecipeSearch || '')}" oninput="state.invRecipeSearch = this.value; renderApp();">
            <div class="printer-option-pills">
              ${[
                ['all', `All SKUs (${(state.recipeCatalog || []).length})`],
                ['configured', `✔ Configured (${(state.recipeCatalog || []).filter((r) => r.is_configured).length})`],
                ['unconfigured', `⚠️ Missing Recipe (${(state.recipeCatalog || []).filter((r) => !r.is_configured).length})`],
                ['deals', '🔥 Deals & Combos'],
              ].map(([k, lbl]) => `
                <button type="button" class="printer-pill-btn ${rf === k ? 'active' : ''}" onclick="state.invRecipeFilter = '${k}'; renderApp();">${lbl}</button>
              `).join('')}
            </div>
          </div>

          <div class="inv-table-wrap" style="max-height: 540px; overflow-y: auto;">
            <table class="inv-sticky-table">
              <thead>
                <tr>
                  <th>Product &amp; Category</th>
                  <th>Size / Variant</th>
                  <th>Ingredients Cost</th>
                  <th>Packaging Cost</th>
                  <th>Total Recipe Cost</th>
                  <th>Selling Price</th>
                  <th>Est. Gross Profit / Food Cost %</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${catalog.slice(0, 120).map((r) => `
                  <tr>
                    <td>
                      <strong>${escHtml(r.product_name)}</strong>
                      ${r.is_deal ? '<span class="badge badge-warning" style="margin-left: 4px;">DEAL</span>' : ''}
                      ${r.version ? `<span class="badge badge-info" style="margin-left: 4px;">v${r.version}</span>` : ''}
                      <div style="font-size: 11px; color: var(--text-muted);">${escHtml(r.category_name || '')} • ${(r.breakdown || []).length} rows</div>
                    </td>
                    <td><strong>${escHtml(r.size_name || 'Regular')}</strong></td>
                    <td>${formatPKR(r.ingredient_cost || 0)}</td>
                    <td>${formatPKR(r.packaging_cost || 0)}</td>
                    <td>
                      <strong>${formatPKR(r.total_recipe_cost || 0)}</strong>
                      ${(r.missing_costs || []).length > 0 ? `<div style="font-size: 10.5px; color: #dc2626;">⚠ ${r.missing_costs.length} item cost Rs.0</div>` : ''}
                    </td>
                    <td><strong>${r.selling_price > 0 ? formatPKR(r.selling_price) : '<span class="badge badge-danger">Unset</span>'}</strong></td>
                    <td>
                      ${
                        !r.is_configured
                          ? '<span class="badge badge-warning">Unconfigured</span>'
                          : r.selling_price > 0
                            ? `<div style="font-weight: 800; color: ${r.estimated_gross_profit >= 0 ? '#166534' : '#dc2626'};">Est. ${formatPKR(r.estimated_gross_profit)} (${r.estimated_gross_margin_pct}%)</div>
                               <div style="font-size: 10.5px; color: var(--text-muted);">Food Cost: ${r.food_cost_pct}%</div>`
                            : '<span style="font-size: 11px; color: var(--text-muted);">Set selling price</span>'
                      }
                    </td>
                    <td>
                      <div class="inv-actions-wrap">
                        <button type="button" class="inv-mini-btn primary" onclick="openRecipeEditor(${r.product_id}, '${escHtml(r.size_name || '')}')">🍳 Build / Edit</button>
                        ${r.is_configured && !r.is_deal ? `<button type="button" class="inv-mini-btn" onclick="openDuplicateRecipeModal(${r.product_id}, '${escHtml(r.size_name || '')}')">📋 Duplicate</button>` : ''}
                      </div>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
    } else if (activeTab === 'adjust') {
      const adjTypes = state.invMeta?.adjustment_types || [];
      const recentAdj = (state.stockMovements || []).filter((m) => m.movement_type !== 'order_deduction').slice(0, 40);
      tabBody = `
        <div class="dash-two-col">
          <div class="card-box">
            <h3 class="card-title" style="margin-bottom: 12px;">⚖️ Post Stock Adjustment / Correction</h3>
            <form onsubmit="submitStockAdjust(event)" style="display: flex; flex-direction: column; gap: 10px;">
              <div>
                <label class="form-label">Select Material</label>
                <select name="ingredient_id" class="form-control" onchange="InventoryStudio.onAdjustMaterialChange(this.form)">
                  ${(state.inventory || []).filter((i) => !i.is_archived).map((i) => `<option value="${i.id}" data-units="${escHtml((i.compatible_units || [i.unit]).join(','))}">${escHtml(i.material_code || '')} ${escHtml(i.name)} (${fmtNum(i.current_stock)} ${escHtml(i.unit)})</option>`).join('')}
                </select>
              </div>
              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
                <div>
                  <label class="form-label">Adjustment Type</label>
                  <select name="movement_type" class="form-control" onchange="InventoryStudio.onAdjustTypeChange(this.form)">
                    ${adjTypes.filter((a) => !['order_deduction', 'return', 'opening_stock', 'purchase', 'adjustment'].includes(a.key)).map((a) => `<option value="${escHtml(a.key)}">${escHtml(a.label)}</option>`).join('')}
                  </select>
                </div>
                <div>
                  <label class="form-label">Unit</label>
                  <select name="input_unit" class="form-control">
                    ${((state.inventory[0]?.compatible_units) || ['kg', 'g', 'liter', 'ml', 'piece', 'dozen', 'packet', 'bottle', 'box']).map((u) => `<option value="${escHtml(u)}">${escHtml(u)}</option>`).join('')}
                  </select>
                </div>
              </div>
              <div id="adj-qty-wrap">
                <label class="form-label" id="adj-qty-label">Quantity</label>
                <input type="number" step="0.001" min="0.001" name="quantity" class="form-control" required placeholder="e.g. 5 or 250">
              </div>
              <div>
                <label class="form-label">Reason / Reference</label>
                <input type="text" name="reason" class="form-control" required placeholder="e.g. Morning delivery / Physical count audit / Torn bag">
              </div>
              <button type="submit" class="btn-primary">💾 Submit Immutable Movement</button>
            </form>
          </div>
          <div class="card-box">
            <h3 class="card-title" style="margin-bottom: 10px;">Recent Adjustments &amp; Receipts</h3>
            <div class="inv-table-wrap" style="max-height: 430px; overflow-y: auto;">
              <table class="inv-sticky-table">
                <thead><tr><th>Code &amp; Time</th><th>Material</th><th>Type</th><th>Change</th><th>Stock (Prev ➔ New)</th></tr></thead>
                <tbody>
                  ${recentAdj.map((m) => `
                    <tr>
                      <td style="font-size: 11px;"><strong>${escHtml(m.movement_code || `#${m.id}`)}</strong><br>${new Date(m.created_at).toLocaleString()}</td>
                      <td><strong>${escHtml(m.ingredient_name)}</strong><br><small style="color: var(--text-muted);">${escHtml(m.reason || '')}</small></td>
                      <td>${movBadgeHtml(m.movement_type)}</td>
                      <td><strong style="color: ${m.quantity >= 0 ? '#166534' : '#dc2626'};">${m.quantity >= 0 ? '+' : ''}${fmtNum(m.quantity)} ${escHtml(m.unit || '')}</strong></td>
                      <td>${fmtNum(m.previous_stock)} ➔ <strong>${fmtNum(m.new_stock)}</strong> ${escHtml(m.unit || '')}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `;
    } else if (activeTab === 'purchases') {
      const reorders = alerts.reorder_suggestions || [];
      tabBody = `
        <div style="display: flex; flex-direction: column; gap: 14px;">
          <div class="card-box">
            <div class="card-header-flex" style="margin-bottom: 10px;">
              <h3 class="card-title">🔔 Smart Reorder Suggestions (${reorders.length})</h3>
              <button type="button" class="btn-primary" onclick="state.activeModal = 'new_purchase_modal'; state.purchasePrefill = null; renderApp();">➕ Create Purchase Invoice</button>
            </div>
            ${
              reorders.length === 0
                ? `<div style="font-size: 12.5px; color: #166534; padding: 10px; background: #f0fdf4; border-radius: 8px;">✔ All active raw materials are above their minimum stock levels.</div>`
                : `<div class="inv-table-wrap"><table class="inv-sticky-table">
                    <thead><tr><th>Material</th><th>Current Stock</th><th>Minimum Level</th><th>Suggested Reorder</th><th>Preferred Supplier</th><th>Action</th></tr></thead>
                    <tbody>
                      ${reorders.map((m) => `
                        <tr>
                          <td><strong>${escHtml(m.name)}</strong> (${escHtml(m.material_code || '')})</td>
                          <td><strong style="color: #dc2626;">${escHtml(m.stock_display?.dual || m.current_stock)}</strong></td>
                          <td>${fmtNum(m.min_stock_level)} ${escHtml(m.unit)}</td>
                          <td><strong>${fmtNum(m.reorder_suggested_qty)} ${escHtml(m.unit)}</strong></td>
                          <td>${escHtml(m.supplier_name || 'Select on PO')}</td>
                          <td><button type="button" class="inv-mini-btn primary" onclick="InventoryStudio.openReorderPurchase(${m.id})">🛒 Order / Restock</button></td>
                        </tr>
                      `).join('')}
                    </tbody>
                  </table></div>`
            }
          </div>

          <div class="card-box">
            <h3 class="card-title" style="margin-bottom: 10px;">🚛 Purchase Invoices &amp; Goods Receipts</h3>
            <div class="inv-table-wrap" style="max-height: 430px; overflow-y: auto;">
              <table class="inv-sticky-table">
                <thead><tr><th>Invoice &amp; Date</th><th>Supplier</th><th>Items</th><th>Total (Net)</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                  ${(state.purchases || []).map((p) => `
                    <tr>
                      <td><strong>${escHtml(p.invoice_number)}</strong><br><small style="color: var(--text-muted);">${escHtml(p.purchase_date || String(p.created_at || '').slice(0, 10))}</small></td>
                      <td><strong>${escHtml(p.supplier_name)}</strong></td>
                      <td style="font-size: 11.5px;">${(p.items || []).map((it) => `${fmtNum(it.received_quantity ?? it.quantity)}/${fmtNum(it.quantity)} ${escHtml(it.unit || '')} ${escHtml(it.ingredient_name || '')}`).join('<br>') || escHtml(p.notes || '-')}</td>
                      <td><strong>${formatPKR(p.total_amount)}</strong><br><small style="color: var(--text-muted);">Paid: ${formatPKR(p.paid_amount)}</small></td>
                      <td>
                        <span class="badge ${p.receipt_status === 'received' ? 'badge-success' : p.receipt_status === 'partial' ? 'badge-warning' : 'badge-danger'}">${escHtml((p.receipt_status || 'received').toUpperCase())}</span>
                      </td>
                      <td>
                        <div class="inv-actions-wrap">
                          ${p.receipt_status !== 'received' ? `<button type="button" class="inv-mini-btn success" onclick="openGrnReceiveModal(${p.id})">📦 Receive Goods</button>` : ''}
                          ${(p.items || []).some((it) => it.ingredient_id) ? `<button type="button" class="inv-mini-btn warn" onclick="openPurchaseReturnModal(${p.id})">↩️ Return</button>` : ''}
                        </div>
                      </td>
                    </tr>
                  `).join('') || '<tr><td colspan="6" style="text-align: center; padding: 18px; color: var(--text-muted);">No purchase invoices recorded yet.</td></tr>'}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `;
    } else if (activeTab === 'history') {
      const mFilter = state.invHistType || 'all';
      const mq = String(state.invHistSearch || '').trim().toLowerCase();
      const movs = (state.stockMovements || []).filter((m) => {
        if (mFilter !== 'all' && m.movement_type !== mFilter) return false;
        if (mq && !`${m.ingredient_name} ${m.reason} ${m.movement_code}`.toLowerCase().includes(mq)) return false;
        return true;
      });
      tabBody = `
        <div class="card-box">
          <div style="display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-bottom: 12px;">
            <input type="text" class="form-control" style="flex: 1; min-width: 210px;" placeholder="🔍 Search material, invoice #, MOV-ID or reason..."
              value="${escHtml(state.invHistSearch || '')}" oninput="state.invHistSearch = this.value; renderApp();">
            <select class="form-control" style="max-width: 210px;" onchange="state.invHistType = this.value; renderApp();">
              <option value="all">All Movement Types</option>
              <option value="order_deduction" ${mFilter === 'order_deduction' ? 'selected' : ''}>POS Order Consumption</option>
              <option value="purchase" ${mFilter === 'purchase' ? 'selected' : ''}>Purchase / GRN Received</option>
              <option value="return" ${mFilter === 'return' ? 'selected' : ''}>Order Cancel Return</option>
              <option value="wastage" ${mFilter === 'wastage' ? 'selected' : ''}>Wastage</option>
              <option value="damaged" ${mFilter === 'damaged' ? 'selected' : ''}>Damaged</option>
              <option value="expired" ${mFilter === 'expired' ? 'selected' : ''}>Expired</option>
              <option value="supplier_return" ${mFilter === 'supplier_return' ? 'selected' : ''}>Supplier Return</option>
              <option value="physical_correction" ${mFilter === 'physical_correction' ? 'selected' : ''}>Physical Correction</option>
            </select>
            <a class="btn-secondary" href="/api/inventory/reports?type=adjustment_history&format=csv" target="_blank" style="text-decoration: none;">📥 Export CSV</a>
          </div>
          <div class="inv-table-wrap" style="max-height: 520px; overflow-y: auto;">
            <table class="inv-sticky-table">
              <thead><tr><th>Movement ID &amp; Date/Time</th><th>Material</th><th>Type</th><th>Qty Change</th><th>Prev ➔ New</th><th>Cost</th><th>Reason / Staff</th></tr></thead>
              <tbody>
                ${movs.slice(0, 150).map((m) => `
                  <tr>
                    <td style="font-size: 11px;"><strong>${escHtml(m.movement_code || `#${m.id}`)}</strong><br>${new Date(m.created_at).toLocaleString()}</td>
                    <td><strong>${escHtml(m.ingredient_name)}</strong><br><small style="color: var(--text-muted);">${escHtml(m.material_code || '')}</small></td>
                    <td>${movBadgeHtml(m.movement_type)}</td>
                    <td><strong style="color: ${m.quantity >= 0 ? '#166534' : '#dc2626'};">${m.quantity >= 0 ? '+' : ''}${fmtNum(m.quantity)} ${escHtml(m.unit || '')}</strong></td>
                    <td>${fmtNum(m.previous_stock)} ➔ <strong>${fmtNum(m.new_stock)}</strong></td>
                    <td>${formatPKR(m.total_cost || 0)}</td>
                    <td style="font-size: 11.5px;">${escHtml(m.reason || '')}<br><small style="color: var(--text-muted);">By: ${escHtml(m.created_by_name || 'Staff')}</small></td>
                  </tr>
                `).join('') || '<tr><td colspan="7" style="text-align: center; padding: 20px; color: var(--text-muted);">No movements logged yet.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      `;
    } else if (activeTab === 'wastage') {
      const wasteMovs = (state.stockMovements || []).filter((m) => ['wastage', 'damaged', 'expired', 'staff_consumption'].includes(m.movement_type));
      tabBody = `
        <div class="dash-two-col">
          <div class="card-box">
            <h3 class="card-title" style="margin-bottom: 10px;">🗑️ Record Waste, Damage or Expired Material</h3>
            <form onsubmit="submitStockAdjust(event)" style="display: flex; flex-direction: column; gap: 10px;">
              <div>
                <label class="form-label">Raw Material</label>
                <select name="ingredient_id" class="form-control">
                  ${(state.inventory || []).filter((i) => !i.is_archived).map((i) => `<option value="${i.id}">${escHtml(i.name)} (${fmtNum(i.current_stock)} ${escHtml(i.unit)})</option>`).join('')}
                </select>
              </div>
              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
                <div>
                  <label class="form-label">Waste Category</label>
                  <select name="movement_type" class="form-control">
                    <option value="wastage">Wastage / Spoiled</option>
                    <option value="damaged">Damaged Material</option>
                    <option value="expired">Expired Material</option>
                    <option value="staff_consumption">Staff Meal / Consumption</option>
                  </select>
                </div>
                <div>
                  <label class="form-label">Unit</label>
                  <select name="input_unit" class="form-control">
                    <option value="kg">kg</option><option value="g">g</option><option value="liter">liter</option><option value="ml">ml</option><option value="piece">piece</option><option value="dozen">dozen</option><option value="packet">packet</option><option value="bottle">bottle</option><option value="box">box</option>
                  </select>
                </div>
              </div>
              <div><label class="form-label">Quantity Lost</label><input type="number" step="0.001" min="0.001" name="quantity" class="form-control" required></div>
              <div><label class="form-label">Reason / Incident Detail</label><input type="text" name="reason" class="form-control" required placeholder="e.g. Dough expired, burnt pizza, spilled oil"></div>
              <button type="submit" class="btn-primary" style="background: #dc2626; border-color: #dc2626;">🗑️ Log Wastage Entry</button>
            </form>
          </div>
          <div class="card-box">
            <h3 class="card-title" style="margin-bottom: 10px;">Wastage Cost History (Today: ${formatPKR(kpis.today_wastage_cost || 0)})</h3>
            <div class="inv-table-wrap" style="max-height: 430px; overflow-y: auto;">
              <table class="inv-sticky-table">
                <thead><tr><th>Date</th><th>Material</th><th>Type</th><th>Qty</th><th>Loss (PKR)</th><th>Reason</th></tr></thead>
                <tbody>
                  ${wasteMovs.map((m) => `
                    <tr>
                      <td style="font-size: 11px;">${new Date(m.created_at).toLocaleString()}</td>
                      <td><strong>${escHtml(m.ingredient_name)}</strong></td>
                      <td>${movBadgeHtml(m.movement_type)}</td>
                      <td><strong>${fmtNum(Math.abs(m.quantity))} ${escHtml(m.unit || '')}</strong></td>
                      <td style="color: #dc2626; font-weight: 800;">${formatPKR(m.total_cost || 0)}</td>
                      <td style="font-size: 11.5px;">${escHtml(m.reason || '')}</td>
                    </tr>
                  `).join('') || '<tr><td colspan="6" style="text-align: center; padding: 20px; color: var(--text-muted);">No wastage entries logged.</td></tr>'}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `;
    } else if (activeTab === 'reports') {
      const rType = state.invReportType || 'daily_consumption';
      const rFrom = state.invReportFrom || ctx.getLocalTodayStr();
      const rTo = state.invReportTo || ctx.getLocalTodayStr();
      const rData = state.invReportData || { rows: [] };
      const rRows = rData.rows || [];
      const cols = rRows.length > 0 ? Object.keys(rRows[0]).filter((k) => typeof rRows[0][k] !== 'object') : [];

      tabBody = `
        <div class="card-box">
          <div style="display: flex; gap: 10px; flex-wrap: wrap; align-items: end; margin-bottom: 14px;">
            <div style="flex: 2; min-width: 220px;">
              <label class="form-label">Select Inventory Report</label>
              <select class="form-control" onchange="InventoryStudio.loadReport(this.value)">
                ${[
                  ['daily_consumption', 'Daily Stock Consumption'],
                  ['weekly_consumption', 'Weekly Stock Consumption'],
                  ['monthly_consumption', 'Monthly Stock Consumption'],
                  ['ingredient_usage_by_product', 'Ingredient Usage by Product'],
                  ['product_recipe_cost', 'Product Recipe Cost & Profit Estimate'],
                  ['low_stock', 'Low Stock & Expiring Alert Report'],
                  ['purchases', 'Purchases & Goods Receipt Report'],
                  ['wastage', 'Wastage & Damage Cost Report'],
                  ['material_cost_changes', 'Material Cost Change History'],
                  ['adjustment_history', 'Full Stock Adjustment Ledger'],
                  ['stock_reconciliation', 'Stock Reconciliation Report'],
                ].map(([k, lbl]) => `<option value="${k}" ${rType === k ? 'selected' : ''}>${lbl}</option>`).join('')}
              </select>
            </div>
            <div><label class="form-label">From Date</label><input type="date" class="form-control" value="${escHtml(rFrom)}" onchange="state.invReportFrom = this.value; InventoryStudio.loadReport();"></div>
            <div><label class="form-label">To Date</label><input type="date" class="form-control" value="${escHtml(rTo)}" onchange="state.invReportTo = this.value; InventoryStudio.loadReport();"></div>
            <button type="button" class="btn-primary" onclick="InventoryStudio.loadReport()">🔄 Refresh</button>
            <a class="btn-secondary" href="/api/inventory/reports?type=${encodeURIComponent(rType)}&from=${encodeURIComponent(rFrom)}&to=${encodeURIComponent(rTo)}&format=csv" target="_blank" style="text-decoration: none;">📥 CSV Export</a>
            <button type="button" class="btn-secondary" onclick="window.print()">🖨️ Print</button>
          </div>
          <div class="inv-table-wrap" style="max-height: 500px; overflow-y: auto;">
            ${
              cols.length === 0
                ? '<div style="padding: 24px; text-align: center; color: var(--text-muted);">No report rows found for selected period.</div>'
                : `<table class="inv-sticky-table">
                    <thead><tr>${cols.map((c) => `<th>${escHtml(c.replace(/_/g, ' ').toUpperCase())}</th>`).join('')}</tr></thead>
                    <tbody>${rRows.map((rw) => `<tr>${cols.map((c) => `<td>${escHtml(rw[c] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody>
                  </table>`
            }
          </div>
        </div>
      `;
    }

    return `
      <div class="page-container">
        <div class="card-header-flex" style="margin-bottom: 14px; flex-wrap: wrap; gap: 10px;">
          <div>
            <h2>📦 ${escHtml(t('inv_title'))}</h2>
            <p style="font-size: 12.5px; color: var(--text-muted);">${escHtml(t('inv_subtitle'))}</p>
          </div>
          <div style="display: flex; gap: 8px; flex-wrap: wrap;">
            <button type="button" class="btn-secondary" onclick="openRecipeEditor(null)">🍳 Quick Recipe Builder</button>
            <button type="button" class="btn-secondary" onclick="openAdjustModalForMaterial(null, 'manual_increase')">⚖️ ${escHtml(t('inv_adjust_stock'))}</button>
            <button type="button" class="btn-primary" onclick="openMaterialFormModal(null)">➕ ${escHtml(t('inv_add_material'))}</button>
          </div>
        </div>

        <div class="inv-kpi-grid">
          <div class="inv-kpi-card info"><div class="inv-kpi-lbl">${escHtml(t('inv_kpi_materials'))}</div><div class="inv-kpi-val">${kpis.total_raw_materials ?? state.inventory.length}</div></div>
          <div class="inv-kpi-card ok"><div class="inv-kpi-lbl">${escHtml(t('inv_kpi_value'))}</div><div class="inv-kpi-val">${formatPKR(kpis.available_stock_value || 0)}</div></div>
          <div class="inv-kpi-card warn" style="cursor: pointer;" onclick="state.invTab='materials'; state.invFilter='low_stock'; renderApp();"><div class="inv-kpi-lbl">${escHtml(t('inv_kpi_low'))}</div><div class="inv-kpi-val">${kpis.low_stock_count ?? 0}</div></div>
          <div class="inv-kpi-card danger" style="cursor: pointer;" onclick="state.invTab='materials'; state.invFilter='out_of_stock'; renderApp();"><div class="inv-kpi-lbl">${escHtml(t('inv_kpi_out'))}</div><div class="inv-kpi-val">${kpis.out_of_stock_count ?? 0}</div></div>
          <div class="inv-kpi-card ok" style="cursor: pointer;" onclick="state.invTab='recipes'; state.invRecipeFilter='configured'; renderApp();"><div class="inv-kpi-lbl">${escHtml(t('inv_kpi_recipes_ok'))}</div><div class="inv-kpi-val">${kpis.total_configured_recipes ?? 0}</div></div>
          <div class="inv-kpi-card warn" style="cursor: pointer;" onclick="state.invTab='recipes'; state.invRecipeFilter='unconfigured'; renderApp();"><div class="inv-kpi-lbl">${escHtml(t('inv_kpi_recipes_missing'))}</div><div class="inv-kpi-val">${kpis.unconfigured_recipes_count ?? 0}</div></div>
          <div class="inv-kpi-card info"><div class="inv-kpi-lbl">${escHtml(t('inv_kpi_today_cons'))}</div><div class="inv-kpi-val">${formatPKR(kpis.today_consumption_cost || 0)}</div></div>
          <div class="inv-kpi-card danger" style="cursor: pointer;" onclick="state.invTab='wastage'; renderApp();"><div class="inv-kpi-lbl">${escHtml(t('inv_kpi_today_waste'))}</div><div class="inv-kpi-val">${formatPKR(kpis.today_wastage_cost || 0)}</div></div>
        </div>

        ${
          (alerts.out_of_stock?.length || alerts.low_stock?.length || alerts.expiring_soon?.length || alerts.negative_stock_risk?.length || alerts.abnormal_consumption?.length)
            ? `<div class="inv-alert-strip">
                ${alerts.out_of_stock?.length ? `<div class="inv-alert-chip danger"><span>❌ <strong>${alerts.out_of_stock.length} Out of Stock:</strong> ${escHtml(alerts.out_of_stock.slice(0, 3).map((x) => x.name).join(', '))}</span><button type="button" class="inv-mini-btn danger" onclick="state.invTab='purchases'; renderApp();">Restock</button></div>` : ''}
                ${alerts.low_stock?.length ? `<div class="inv-alert-chip warn"><span>⚠️ <strong>${alerts.low_stock.length} Low Stock Alerts:</strong> ${escHtml(alerts.low_stock.slice(0, 3).map((x) => x.name).join(', '))}</span><button type="button" class="inv-mini-btn warn" onclick="state.invTab='materials'; state.invFilter='low_stock'; renderApp();">View</button></div>` : ''}
                ${alerts.expiring_soon?.length ? `<div class="inv-alert-chip warn"><span>⏳ <strong>${alerts.expiring_soon.length} Expiring / Expired</strong></span><button type="button" class="inv-mini-btn warn" onclick="state.invTab='materials'; state.invFilter='expiring_soon'; renderApp();">Inspect</button></div>` : ''}
                ${alerts.negative_stock_risk?.length ? `<div class="inv-alert-chip danger"><span>🚨 <strong>${alerts.negative_stock_risk.length} Shortfall Warnings</strong> (Orders consumed below 0)</span></div>` : ''}
                ${alerts.abnormal_consumption?.length ? `<div class="inv-alert-chip info"><span>📈 <strong>Abnormal Usage:</strong> ${escHtml(alerts.abnormal_consumption.map((a) => a.name).join(', '))}</span></div>` : ''}
              </div>`
            : ''
        }

        <div class="inv-tabs-bar">
          ${tabs.map(([k, lbl]) => `<button type="button" class="inv-tab-btn ${activeTab === k ? 'active' : ''}" onclick="InventoryStudio.switchTab('${k}')">${lbl}</button>`).join('')}
        </div>

        ${tabBody}
      </div>
    `;
  }

  function qOrEmpty(s) { return s || ''; }

  function renderModals(ctx) {
    const { state, escHtml, formatPKR } = ctx;

    // 1. ADD / EDIT RAW MATERIAL MODAL
    if (state.activeModal === 'material_form_modal') {
      const m = state.editingMaterial || null;
      const cats = state.invMeta?.categories || ['Pizza Ingredients', 'Burger Ingredients', 'Shawarma Ingredients', 'Flour & Bread', 'Cheese & Dairy', 'Chicken & Meat', 'Sauces & Spices', 'Vegetables', 'Beverages', 'Bottles & Cans', 'Packaging Materials', 'Cleaning Supplies', 'Other Items'];
      const units = ['kg', 'g', 'liter', 'ml', 'piece', 'dozen', 'packet', 'bottle', 'box', 'custom'];
      return `
        <div class="modal-overlay">
          <div class="modal-dialog" style="max-width: min(96vw, 760px);">
            <div class="modal-header">
              <h3 class="modal-title">${m ? `✏️ Edit Raw Material (${escHtml(m.material_code || '')})` : '➕ Add New Raw Material'}</h3>
              <button class="modal-close-btn" onclick="closeModal()">×</button>
            </div>
            <form onsubmit="submitMaterialForm(event)">
              <div class="modal-body" style="max-height: 75vh; overflow-y: auto; display: flex; flex-direction: column; gap: 12px;">
                <input type="hidden" name="material_id" value="${m ? m.id : ''}">
                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 10px;">
                  <div><label class="form-label">Material ID</label><input class="form-control" value="${m ? escHtml(m.material_code || '') : 'Auto Generated (MAT-XXXX)'}" disabled></div>
                  <div><label class="form-label">Material Name *</label><input class="form-control" name="name" required value="${escHtml(m?.name || '')}" placeholder="e.g. Mozzarella Cheese"></div>
                  <div><label class="form-label">Urdu Name (اردو نام)</label><input class="form-control" dir="rtl" name="name_ur" value="${escHtml(m?.name_ur || '')}" placeholder="موزریلا چیز"></div>
                  <div>
                    <label class="form-label">Category *</label>
                    <select class="form-control" name="category">${cats.map((c) => `<option value="${escHtml(c)}" ${(m?.category || 'Pizza Ingredients') === c ? 'selected' : ''}>${escHtml(c)}</option>`).join('')}</select>
                  </div>
                  <div><label class="form-label">Subcategory</label><input class="form-control" name="subcategory" value="${escHtml(m?.subcategory || '')}" placeholder="e.g. Shredded Dairy"></div>
                  <div>
                    <label class="form-label">Default Supplier</label>
                    <select class="form-control" name="supplier_id">
                      <option value="">-- Select Supplier --</option>
                      ${(state.suppliers || []).map((s) => `<option value="${s.id}" ${Number(m?.supplier_id) === Number(s.id) ? 'selected' : ''}>${escHtml(s.name)}</option>`).join('')}
                    </select>
                  </div>
                </div>

                <div style="background: #f0f9ff; border: 1px solid #bae6fd; border-radius: 8px; padding: 10px;">
                  <strong style="font-size: 12.5px; color: #0369a1; display: block; margin-bottom: 8px;">📐 Units, Conversion &amp; Costing (1 Purchase Unit = Factor × Recipe Unit)</strong>
                  <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px;">
                    <div>
                      <label class="form-label">Purchase / Stock Unit *</label>
                      <select class="form-control" name="purchase_unit" onchange="InventoryStudio.syncFormUnitDefaults(this.form)">
                        ${units.map((u) => `<option value="${u}" ${(m?.purchase_unit || m?.unit || 'kg') === u ? 'selected' : ''}>${u}</option>`).join('')}
                      </select>
                    </div>
                    <div>
                      <label class="form-label">Recipe Unit *</label>
                      <select class="form-control" name="recipe_unit" onchange="InventoryStudio.updateFormBaseCostPreview(this.form)">
                        ${units.map((u) => `<option value="${u}" ${(m?.recipe_unit || 'g') === u ? 'selected' : ''}>${u}</option>`).join('')}
                      </select>
                    </div>
                    <div>
                      <label class="form-label">Conversion Factor *</label>
                      <input type="number" step="0.0001" min="0.0001" class="form-control" name="conversion_factor" required value="${m?.conversion_factor ?? 1000}" oninput="InventoryStudio.updateFormBaseCostPreview(this.form)">
                    </div>
                    <div>
                      <label class="form-label">Purchase Price (PKR) *</label>
                      <input type="number" step="0.01" min="0" class="form-control" name="cost_per_unit" required value="${m?.cost_per_unit ?? 0}" oninput="InventoryStudio.updateFormBaseCostPreview(this.form)">
                    </div>
                  </div>
                  <div id="mat-base-cost-preview" style="margin-top: 6px; font-size: 11.5px; font-weight: 700; color: #0c4a6e;">
                    Cost per Base Recipe Unit auto-calculated on save cleanly.
                  </div>
                </div>

                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px;">
                  ${!m ? `<div><label class="form-label">Opening Stock</label><input type="number" step="0.001" min="0" class="form-control" name="current_stock" value="0"></div>` : ''}
                  <div><label class="form-label">Min Stock Alert</label><input type="number" step="0.001" min="0" class="form-control" name="min_stock_level" value="${m?.min_stock_level ?? 5}"></div>
                  <div><label class="form-label">Reorder Qty</label><input type="number" step="0.001" min="0" class="form-control" name="reorder_quantity" value="${m?.reorder_quantity ?? 10}"></div>
                  <div><label class="form-label">Storage Location</label><input class="form-control" name="storage_location" value="${escHtml(m?.storage_location || '')}" placeholder="e.g. Chiller #1 / Dry Shelf"></div>
                  <div><label class="form-label">Expiry Date</label><input type="date" class="form-control" name="expiry_date" value="${escHtml(m?.expiry_date || '')}"></div>
                  <div><label class="form-label">Optional Barcode</label><input class="form-control" name="barcode" value="${escHtml(m?.barcode || '')}"></div>
                  <div>
                    <label class="form-label">Status</label>
                    <select class="form-control" name="status">
                      <option value="active" ${m?.status !== 'archived' ? 'selected' : ''}>Active</option>
                      <option value="archived" ${m?.status === 'archived' ? 'selected' : ''}>Archived / Inactive</option>
                    </select>
                  </div>
                </div>
                <div><label class="form-label">Notes</label><input class="form-control" name="notes" value="${escHtml(m?.notes || '')}"></div>
                <div>
                  <label class="form-label">Optional Material Image</label>
                  <input type="file" accept="image/*" class="form-control" name="image_file">
                </div>
              </div>
              <div class="modal-footer">
                <button type="button" class="btn-secondary" onclick="closeModal()">Cancel</button>
                <button type="submit" class="btn-primary">💾 ${m ? 'Save Material Changes' : 'Create Raw Material'}</button>
              </div>
            </form>
          </div>
        </div>
      `;
    }

    // 2. MATERIAL DETAIL + STOCK & COST HISTORY MODAL
    if (state.activeModal === 'material_detail_modal') {
      const d = state.viewingMaterialDetail || {};
      const m = d.material || {};
      const movs = d.movements || [];
      const costs = d.cost_history || [];
      const recs = d.used_in_recipes || [];
      return `
        <div class="modal-overlay">
          <div class="modal-dialog" style="max-width: min(96vw, 800px);">
            <div class="modal-header">
              <h3 class="modal-title">👁️ ${escHtml(m.material_code || '')} ${escHtml(m.name || '')}</h3>
              <button class="modal-close-btn" onclick="closeModal()">×</button>
            </div>
            <div class="modal-body" style="max-height: 75vh; overflow-y: auto; display: flex; flex-direction: column; gap: 12px;">
              <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px;">
                <div class="inv-kpi-card info"><div class="inv-kpi-lbl">Available Stock</div><div class="inv-kpi-val" style="font-size: 15px;">${escHtml(m.stock_display?.dual || m.current_stock)}</div></div>
                <div class="inv-kpi-card ok"><div class="inv-kpi-lbl">Purchase / Base Cost</div><div class="inv-kpi-val" style="font-size: 15px;">${formatPKR(m.cost_per_unit || 0)} / ${escHtml(m.unit || '')}</div></div>
                <div class="inv-kpi-card"><div class="inv-kpi-lbl">Category &amp; Location</div><div style="font-weight: 700; font-size: 12.5px;">${escHtml(m.category || '')}<br>${escHtml(m.storage_location || 'Main Pantry')}</div></div>
                <div class="inv-kpi-card"><div class="inv-kpi-lbl">Used In Recipes</div><div class="inv-kpi-val">${recs.length} Products</div></div>
              </div>
              ${recs.length > 0 ? `<div style="font-size: 12px; background: #f8fafc; padding: 8px 10px; border-radius: 8px; border: 1px solid var(--border-color);"><strong>Recipes:</strong> ${recs.map((r) => `${escHtml(r.product_name)} [${escHtml(r.size_name)}]: ${r.quantity} ${escHtml(r.unit)}`).join(' • ')}</div>` : ''}
              ${costs.length > 0 ? `<div style="font-size: 12px; background: #fffbeb; padding: 8px 10px; border-radius: 8px; border: 1px solid #fde68a;"><strong>Recent Cost Changes:</strong> ${costs.slice(0, 5).map((c) => `${new Date(c.created_at).toLocaleDateString()}: ${formatPKR(c.old_cost)} ➔ ${formatPKR(c.new_cost)} (${escHtml(c.reason)})`).join(' | ')}</div>` : ''}
              <div class="inv-table-wrap" style="max-height: 290px; overflow-y: auto;">
                <table class="inv-sticky-table">
                  <thead><tr><th>ID &amp; Time</th><th>Type</th><th>Qty</th><th>Prev ➔ New</th><th>Reason</th></tr></thead>
                  <tbody>${movs.slice(0, 60).map((mv) => `<tr><td style="font-size: 11px;"><strong>${escHtml(mv.movement_code || '')}</strong><br>${new Date(mv.created_at).toLocaleString()}</td><td>${movBadgeHtml(mv.movement_type)}</td><td><strong>${mv.quantity >= 0 ? '+' : ''}${fmtNum(mv.quantity)} ${escHtml(mv.unit || '')}</strong></td><td>${fmtNum(mv.previous_stock)} ➔ <strong>${fmtNum(mv.new_stock)}</strong></td><td style="font-size: 11.5px;">${escHtml(mv.reason || '')}</td></tr>`).join('') || '<tr><td colspan="5" style="text-align: center; padding: 14px;">No movements recorded yet.</td></tr>'}</tbody>
                </table>
              </div>
            </div>
            <div class="modal-footer">
              ${!m.has_history ? `<button type="button" class="btn-secondary" style="color: #dc2626; margin-right: auto;" onclick="deleteUnusedMaterial(${m.id})">🗑️ Delete Unused Material</button>` : '<span style="font-size: 11px; color: var(--text-muted); margin-right: auto;">Protected against permanent delete (has history — use Archive).</span>'}
              <button type="button" class="btn-secondary" onclick="closeModal()">Close</button>
            </div>
          </div>
        </div>
      `;
    }

    // 3. DUPLICATE RECIPE MODAL
    if (state.activeModal === 'duplicate_recipe_modal') {
      const src = state.duplicatingRecipeSource || {};
      const foods = (state.products || []).filter((p) => !p.is_deal && !p.track_stock && p.is_active !== false);
      return `
        <div class="modal-overlay">
          <div class="modal-dialog" style="max-width: 480px;">
            <div class="modal-header"><h3 class="modal-title">📋 Duplicate Recipe</h3><button class="modal-close-btn" onclick="closeModal()">×</button></div>
            <form onsubmit="submitDuplicateRecipe(event)">
              <div class="modal-body" style="display: flex; flex-direction: column; gap: 10px;">
                <input type="hidden" name="from_product_id" value="${src.productId}">
                <input type="hidden" name="from_size" value="${escHtml(src.sizeName || '')}">
                <div><label class="form-label">Target Product</label>
                  <select class="form-control" name="to_product_id" onchange="InventoryStudio.updateDuplicateTargetSizes(this.form)">
                    ${foods.map((p) => `<option value="${p.id}" ${Number(p.id) === Number(src.productId) ? 'selected' : ''}>${escHtml(p.name)} (${escHtml(p.category_name || '')})</option>`).join('')}
                  </select>
                </div>
                <div><label class="form-label">Target Size / Variant</label>
                  <input class="form-control" name="to_size" value="${escHtml(src.sizeName || '')}" placeholder="e.g. Small / Medium / Large / Regular">
                </div>
              </div>
              <div class="modal-footer"><button type="button" class="btn-secondary" onclick="closeModal()">Cancel</button><button type="submit" class="btn-primary">📋 Copy Recipe</button></div>
            </form>
          </div>
        </div>
      `;
    }

    // 4. GRN RECEIVE MODAL (Partial / Pending Delivery)
    if (state.activeModal === 'grn_receive_modal') {
      const p = (state.purchases || []).find((x) => Number(x.id) === Number(state.activeGrnPurchaseId));
      if (!p) return '';
      return `
        <div class="modal-overlay">
          <div class="modal-dialog" style="max-width: 560px;">
            <div class="modal-header"><h3 class="modal-title">📦 Receive Goods — ${escHtml(p.invoice_number)}</h3><button class="modal-close-btn" onclick="closeModal()">×</button></div>
            <form onsubmit="submitGrnReceive(event)">
              <div class="modal-body" style="display: flex; flex-direction: column; gap: 10px;">
                <input type="hidden" name="purchase_id" value="${p.id}">
                <p style="font-size: 12px; color: var(--text-muted);">Supplier: <strong>${escHtml(p.supplier_name)}</strong>. Enter physically received quantities (supports partial delivery):</p>
                ${(p.items || []).map((it, idx) => {
                  const rem = Math.max(0, Number(it.quantity || 0) - Number(it.received_quantity || 0));
                  return `
                    <div style="display: flex; align-items: center; gap: 8px; padding: 6px; border: 1px solid var(--border-color); border-radius: 6px;">
                      <div style="flex: 1;"><strong>${escHtml(it.ingredient_name || `Item #${it.ingredient_id}`)}</strong><div style="font-size: 11px;">Ordered: ${it.quantity} ${escHtml(it.unit || '')} | Remaining: ${rem}</div></div>
                      <input type="hidden" name="ing_${idx}" value="${it.ingredient_id}">
                      <input type="hidden" name="unit_${idx}" value="${escHtml(it.unit || '')}">
                      <input type="hidden" name="cost_${idx}" value="${it.unit_cost || 0}">
                      <input type="number" step="0.001" min="0" max="${rem}" class="form-control" style="max-width: 110px;" name="qty_${idx}" value="${rem}">
                    </div>
                  `;
                }).join('')}
              </div>
              <div class="modal-footer"><button type="button" class="btn-secondary" onclick="closeModal()">Cancel</button><button type="submit" class="btn-primary">✅ Confirm Goods Receipt</button></div>
            </form>
          </div>
        </div>
      `;
    }

    // 5. PURCHASE SUPPLIER RETURN MODAL
    if (state.activeModal === 'purchase_return_modal') {
      const p = (state.purchases || []).find((x) => Number(x.id) === Number(state.activeGrnPurchaseId));
      if (!p) return '';
      const retItems = (p.items || []).filter((it) => it.ingredient_id);
      return `
        <div class="modal-overlay">
          <div class="modal-dialog" style="max-width: 480px;">
            <div class="modal-header"><h3 class="modal-title">↩️ Return to Supplier — ${escHtml(p.invoice_number)}</h3><button class="modal-close-btn" onclick="closeModal()">×</button></div>
            <form onsubmit="submitPurchaseReturn(event)">
              <div class="modal-body" style="display: flex; flex-direction: column; gap: 10px;">
                <input type="hidden" name="purchase_id" value="${p.id}">
                <div><label class="form-label">Item to Return</label>
                  <select class="form-control" name="ingredient_id">${retItems.map((it) => `<option value="${it.ingredient_id}">${escHtml(it.ingredient_name)} (${escHtml(it.unit || '')})</option>`).join('')}</select>
                </div>
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
                  <div><label class="form-label">Return Quantity</label><input type="number" step="0.001" min="0.001" class="form-control" name="quantity" required></div>
                  <div><label class="form-label">Credit Amount (PKR)</label><input type="number" step="0.01" min="0" class="form-control" name="credit_amount" placeholder="Auto from cost"></div>
                </div>
                <div><label class="form-label">Reason</label><input class="form-control" name="reason" required placeholder="e.g. Damaged / Expired on arrival"></div>
              </div>
              <div class="modal-footer"><button type="button" class="btn-secondary" onclick="closeModal()">Cancel</button><button type="submit" class="btn-primary">↩️ Confirm Return</button></div>
            </form>
          </div>
        </div>
      `;
    }

    return null;
  }

  window.InventoryStudio = {
    renderView,
    renderModals,
    onMaterialSearch(val) {
      const st = window.state;
      st.invSearch = val;
      st.invPage = 1;
      const tbody = document.getElementById('inv-materials-tbody');
      if (tbody && window._invCtx) {
        const rows = getFilteredMaterials(window._invCtx).slice(0, 25);
        tbody.innerHTML = renderMaterialsRows(window._invCtx, rows);
      }
    },
    switchTab(tab) {
      window.state.invTab = tab;
      if (tab === 'reports' && !window.state.invReportData) {
        this.loadReport(window.state.invReportType || 'daily_consumption');
      } else {
        window.renderApp();
      }
    },
    async loadReport(overrideType) {
      const st = window.state;
      if (overrideType) st.invReportType = overrideType;
      const rType = st.invReportType || 'daily_consumption';
      const rFrom = st.invReportFrom || '';
      const rTo = st.invReportTo || '';
      const res = await window._invCtx.api(`/api/inventory/reports?type=${encodeURIComponent(rType)}&from=${encodeURIComponent(rFrom)}&to=${encodeURIComponent(rTo)}`);
      if (res.success) st.invReportData = res.report;
      window.renderApp();
    },
    syncFormUnitDefaults(form) {
      const pu = form.purchase_unit.value;
      if (pu === 'kg') { form.recipe_unit.value = 'g'; form.conversion_factor.value = 1000; }
      else if (pu === 'liter') { form.recipe_unit.value = 'ml'; form.conversion_factor.value = 1000; }
      else if (pu === 'dozen') { form.recipe_unit.value = 'piece'; form.conversion_factor.value = 12; }
      else if (['g', 'ml', 'piece', 'bottle'].includes(pu)) { form.recipe_unit.value = pu; form.conversion_factor.value = 1; }
      this.updateFormBaseCostPreview(form);
    },
    updateFormBaseCostPreview(form) {
      const el = document.getElementById('mat-base-cost-preview');
      if (!el) return;
      const pu = form.purchase_unit.value;
      const ru = form.recipe_unit.value;
      const factor = Number(form.conversion_factor.value) || 1;
      const price = Number(form.cost_per_unit.value) || 0;
      const baseCost = factor > 0 ? (price / factor) : price;
      el.textContent = `1 ${pu} = ${factor} ${ru} • Cost per ${ru}: Rs. ${baseCost.toFixed(4)}`;
    },
    onAdjustMaterialChange(form) {
      const sel = form.ingredient_id;
      const opt = sel.options[sel.selectedIndex];
      const units = (opt?.getAttribute('data-units') || 'kg').split(',').filter(Boolean);
      form.input_unit.innerHTML = units.map((u) => `<option value="${u}">${u}</option>`).join('');
    },
    onAdjustTypeChange(form) {
      const lbl = document.getElementById('adj-qty-label');
      if (!lbl) return;
      lbl.textContent = form.movement_type.value === 'physical_correction'
        ? 'Actual Physical Counted Stock (Target Count)'
        : 'Quantity';
    },
    openReorderPurchase(materialId) {
      const m = (window.state.inventory || []).find((x) => Number(x.id) === Number(materialId));
      window.state.purchasePrefill = m ? {
        supplier_id: m.supplier_id || '',
        ingredient_id: m.id,
        quantity: m.reorder_suggested_qty || 10,
        unit_cost: m.cost_per_unit || 0,
      } : null;
      window.state.activeModal = 'new_purchase_modal';
      window.renderApp();
    },
    updateDuplicateTargetSizes(form) {
      const pid = Number(form.to_product_id.value);
      const p = (window.state.products || []).find((x) => Number(x.id) === pid);
      if (p && Array.isArray(p.sizes) && p.sizes[0]) {
        form.to_size.value = p.sizes[0].size_name;
      } else if (p) {
        form.to_size.value = p.size || '';
      }
    },
  };
})();
