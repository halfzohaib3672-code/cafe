// ============================================================================
// MODULAR THERMAL RECEIPT BUILDER, LAYOUT RENDERER & ESC/POS ENCODER
// Brand Standard: GARAGEM (Large Bold) / BURGER PIZZA (Directly Below)
// ============================================================================

const URDU_LABELS = {
  brand_sub: 'گیراجیم برگر پیزا',
  customer_receipt: 'کسٹمر رسید',
  duplicate_copy: 'نقل رسید (ڈپلیکیٹ)',
  order_no: 'آرڈر نمبر',
  date: 'تاریخ',
  time: 'وقت',
  customer: 'کسٹمر',
  subtotal: 'ٹوٹل',
  discount: 'ڈسکاؤنٹ',
  tax: 'ٹیکس',
  delivery: 'ڈلیوری',
  grand_total: 'کل بل',
  payment: 'ادائیگی',
  paid: 'وصول رقم',
  change: 'واپسی بقایا',
  balance: 'بقایا ادھار',
  thanks: 'تشریف آوری کا شکریہ! دوبارہ تشریف لائیں',
};

export function sanitizePrintedBrandText(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return 'GARAGEM BURGER PIZZA';
  const cleaned = raw
    .replace(/pizza\s*cafe\s*(?:&|and)?\s*restaurant/gi, 'GARAGEM BURGER PIZZA')
    .replace(/pizza\s*cafe/gi, 'GARAGEM BURGER PIZZA')
    .trim();
  return cleaned || 'GARAGEM BURGER PIZZA';
}

export function sanitizeReceiptCustomFields(raw) {
  if (!Array.isArray(raw)) return [];
  const validPos = new Set(['header', 'meta', 'footer']);
  return raw
    .slice(0, 12)
    .map((item, idx) => {
      const pos = validPos.has(item?.position) ? item.position : 'meta';
      const label = sanitizePrintedBrandTextOptional(item?.label || '');
      const value = sanitizePrintedBrandTextOptional(item?.value || '');
      if (!label && !value) return null;
      return {
        id: String(item?.id || `cf_${idx + 1}`),
        position: pos,
        label,
        value,
      };
    })
    .filter(Boolean);
}

function sanitizePrintedBrandTextOptional(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  return raw
    .replace(/pizza\s*cafe\s*(?:&|and)?\s*restaurant/gi, 'GARAGEM BURGER PIZZA')
    .replace(/pizza\s*cafe/gi, 'GARAGEM BURGER PIZZA')
    .trim();
}

export function resolveReceiptHeaderLines(settings = {}) {
  // Default printed receipt header displays GARAGEM (large, bold) with BURGER PIZZA directly below,
  // while honoring explicit owner customizations saved in settings (never leaking "Pizza Cafe").
  const rawTop = settings.receipt_title_top !== undefined
    ? String(settings.receipt_title_top).trim()
    : (settings.receipt_header_title !== undefined ? String(settings.receipt_header_title).trim() : '');
  const titleTop = !rawTop || /pizza\s*cafe/i.test(rawTop)
    ? 'GARAGEM'
    : sanitizePrintedBrandTextOptional(rawTop) || 'GARAGEM';

  let titleBottom = 'BURGER PIZZA';
  if (settings.receipt_title_bottom !== undefined) {
    const rawBottom = String(settings.receipt_title_bottom).trim();
    titleBottom = /pizza\s*cafe/i.test(rawBottom)
      ? 'BURGER PIZZA'
      : sanitizePrintedBrandTextOptional(rawBottom);
  }
  const fullBrand = [titleTop, titleBottom].filter(Boolean).join(' ');
  return {
    titleTop,
    titleBottom,
    fullBrand: fullBrand || 'GARAGEM BURGER PIZZA',
  };
}

export function formatPKRAmount(numVal, withPrefix = false) {
  const n = Number(numVal || 0);
  const rounded = Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.00$/, '');
  return withPrefix ? `Rs. ${rounded}` : rounded;
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatReceiptDateParts(isoOrDate) {
  const dt = isoOrDate ? new Date(isoOrDate) : new Date();
  const safe = Number.isNaN(dt.getTime()) ? new Date() : dt;
  const dd = String(safe.getDate()).padStart(2, '0');
  const mm = String(safe.getMonth() + 1).padStart(2, '0');
  const yyyy = safe.getFullYear();
  const dateStr = `${dd}-${mm}-${yyyy}`;
  const timeStr = safe.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
  return { dateStr, timeStr, iso: safe.toISOString() };
}

function resolveProductUrduName(item, productsCatalog = []) {
  if (item.name_ur) return String(item.name_ur).trim();
  if (!Array.isArray(productsCatalog) || !item.product_id) return '';
  const match = productsCatalog.find((p) => Number(p.id) === Number(item.product_id));
  return match?.name_ur ? String(match.name_ur).trim() : '';
}

/**
 * Resolves explicit 4-sided receipt margins (mm), falling back cleanly to
 * legacy `printer_margin_mm` and `printer_bottom_padding_mm` when unset.
 */
export function resolveReceiptMargins(settings = {}) {
  const s = settings || {};
  const finiteOr = (val, def) => {
    if (val === undefined || val === null || val === '') return def;
    const n = Number(val);
    return Number.isFinite(n) ? n : def;
  };
  const clampMm = (val, max, def) => Math.max(0, Math.min(max, finiteOr(val, def)));
  const sideFallback = clampMm(s.printer_margin_mm, 20, 0.5);
  const bottomFallback = clampMm(s.printer_bottom_padding_mm, 25, 1);
  return {
    top: clampMm(s.printer_margin_top_mm, 25, 0.5),
    right: clampMm(s.printer_margin_right_mm, 20, sideFallback),
    bottom: clampMm(s.printer_margin_bottom_mm, 25, bottomFallback),
    left: clampMm(s.printer_margin_left_mm, 20, sideFallback),
  };
}

/**
 * Receipt Data Builder: converts a saved DB order into a validated, printable DTO.
 * Never mutates the order record and never inserts blank lines for zero/empty fields.
 */
export function buildReceiptData(order, settings = {}, options = {}) {
  const s = settings || {};
  const header = resolveReceiptHeaderLines(s);
  const langMode = ['en', 'ur_en'].includes(options.languageMode || s.receipt_language_mode)
    ? (options.languageMode || s.receipt_language_mode)
    : 'en';

  const paperWidth = ['58mm', '72mm', '80mm', 'custom'].includes(s.printer_paper_width) ? s.printer_paper_width : '58mm';
  const defaultPrintableMm = paperWidth === '80mm' ? 72 : paperWidth === '72mm' ? 64 : paperWidth === 'custom' ? Math.max(36, Math.min(80, Number(s.printer_custom_width_mm) || 48)) : 48;
  const printableWidthMm = Math.min(80, Math.max(36, Number(s.printable_width_mm) || defaultPrintableMm));
  const numericPaperWidthMm = paperWidth === '80mm' ? 80 : paperWidth === '72mm' ? 72 : paperWidth === 'custom' ? Math.max(48, Number(s.printer_custom_width_mm) || 58) : 58;
  const margins = resolveReceiptMargins(s);

  const { dateStr, timeStr, iso } = formatReceiptDateParts(order.created_at);
  const productsCatalog = Array.isArray(options.products) ? options.products : [];
  const cashierName = options.cashierName || order.cashier_name || '';

  const rawItems = Array.isArray(order.items) ? order.items : [];
  const normalizedItems = rawItems.map((it) => {
    const baseName = String(it.product_name || it.name || 'Item').trim();
    const sizeStr = it.size && !['Deal', 'Single', 'Regular'].includes(it.size) ? ` (${it.size})` : '';
    const qty = Math.max(1, Number(it.quantity || it.qty || 1));
    const lineTotalNum = it.subtotal !== undefined
      ? Number(it.subtotal)
      : Number(it.unit_price || 0) * qty;
    const unitPriceNum = it.unit_price !== undefined
      ? Number(it.unit_price)
      : (qty > 0 ? lineTotalNum / qty : 0);
    const dealComps = Array.isArray(it.deal_components) ? it.deal_components.filter(Boolean) : [];
    const nameUr = resolveProductUrduName(it, productsCatalog);
    return {
      product_id: it.product_id || null,
      name: `${baseName}${sizeStr}`,
      name_ur: nameUr,
      qty,
      unit_price_num: Number(unitPriceNum.toFixed(2)),
      total_num: Number(lineTotalNum.toFixed(2)),
      unit_price: formatPKRAmount(unitPriceNum, false),
      total: formatPKRAmount(lineTotalNum, false),
      deal_components: dealComps,
      special_instructions: it.special_instructions ? String(it.special_instructions).trim() : '',
    };
  });

  const subtotalNum = Number(order.subtotal !== undefined ? order.subtotal : normalizedItems.reduce((sum, x) => sum + x.total_num, 0));
  const discountNum = Math.max(0, Number(order.discount || 0));
  const taxNum = Math.max(0, Number(order.tax || 0));
  const deliveryNum = Math.max(0, Number(order.delivery_charges || 0));
  const grandTotalNum = Number(order.grand_total !== undefined ? order.grand_total : Math.max(0, subtotalNum - discountNum + taxNum + deliveryNum));
  const paidNum = Number(order.amount_paid !== undefined ? order.amount_paid : grandTotalNum);
  const changeNum = Math.max(0, Number(order.change_amount !== undefined ? order.change_amount : Math.max(0, paidNum - grandTotalNum)));
  const remainingNum = Math.max(0, Number(order.remaining_balance !== undefined ? order.remaining_balance : Math.max(0, grandTotalNum - paidNum)));

  const orderTypeLabel = order.order_type
    ? String(order.order_type).replace(/_/g, '-').toUpperCase()
    : 'COUNTER';

  const invoiceClean = String(order.invoice_number || order.id || '');
  const shortOrderNo = invoiceClean.replace(/^INV-\d{4}-/, '') || String(order.id || '0');

  const isReprint = Boolean(options.isReprint);
  const isTest = Boolean(options.isTest);

  return {
    order_id: Number(order.id || 0),
    order_number: shortOrderNo,
    invoice_number: invoiceClean || `#${shortOrderNo}`,
    order_status: order.order_status || 'preparing',
    payment_status: order.payment_status || 'paid',
    refund_reason: order.refund_reason || null,
    is_reprint: isReprint,
    is_test: isTest,
    print_job_id: options.printJobId || null,
    duplicate_banner: isReprint ? 'DUPLICATE COPY' : (isTest ? 'PRINTER TEST RECEIPT' : ''),
    language_mode: langMode,
    paper_width: paperWidth,
    paper_width_mm: numericPaperWidthMm,
    printable_width_mm: printableWidthMm,
    margins,
    cafe_name: header.fullBrand,
    header_title_top: header.titleTop,
    header_title_bottom: header.titleBottom,
    header_subtitle: s.receipt_subtitle !== undefined ? sanitizePrintedBrandTextOptional(s.receipt_subtitle) : 'CUSTOMER RECEIPT',
    show_logo: Boolean(s.printer_show_logo),
    logo_url: s.menu_logo_url || '/uploads/branding/garagem_logo.jpg',
    logo_size: Math.min(100, Math.max(24, Number(s.printer_logo_size) || 48)),
    show_datetime: s.printer_show_datetime !== false,
    show_order_type: s.printer_show_order_type !== false,
    show_payment: s.printer_show_payment !== false,
    custom_fields: sanitizeReceiptCustomFields(s.receipt_custom_fields),
    address: s.printer_show_address !== false && s.address ? String(s.address).trim() : '',
    phone: s.printer_show_address !== false && s.phone ? String(s.phone).trim() : '',
    header_note: s.printer_header_note ? sanitizePrintedBrandText(s.printer_header_note) : '',
    thank_you_message: s.printer_footer_text !== undefined ? (sanitizePrintedBrandTextOptional(s.printer_footer_text) || 'THANK YOU! VISIT AGAIN') : 'THANK YOU! VISIT AGAIN',
    date_str: dateStr,
    time_str: timeStr,
    date_time: iso,
    cashier_name: s.printer_show_cashier !== false && cashierName ? String(cashierName).trim() : '',
    order_type: s.printer_show_order_type !== false ? orderTypeLabel : '',
    table_number: s.printer_show_order_type !== false && order.table_number ? String(order.table_number).trim() : '',
    customer_name: s.printer_show_customer !== false && order.customer_name && order.customer_name !== 'Walk-in Customer'
      ? String(order.customer_name).trim()
      : (s.printer_show_customer !== false && order.customer_name === 'Walk-in Customer' && s.printer_show_walkin !== false ? 'Walk-in Customer' : ''),
    customer_phone: s.printer_show_customer_phone !== false && order.customer_phone ? String(order.customer_phone).trim() : '',
    delivery_address: order.delivery_address ? String(order.delivery_address).trim() : '',
    items: normalizedItems,
    subtotal_num: subtotalNum,
    discount_num: discountNum,
    tax_num: taxNum,
    delivery_num: deliveryNum,
    grand_total_num: grandTotalNum,
    amount_paid_num: paidNum,
    change_num: changeNum,
    remaining_num: remainingNum,
    subtotal: formatPKRAmount(subtotalNum, false),
    discount: formatPKRAmount(discountNum, false),
    tax: formatPKRAmount(taxNum, false),
    delivery_charges: formatPKRAmount(deliveryNum, false),
    grand_total: formatPKRAmount(grandTotalNum, true),
    amount_paid: formatPKRAmount(paidNum, false),
    change_amount: formatPKRAmount(changeNum, false),
    remaining_balance: formatPKRAmount(remainingNum, false),
    payment_method: String(order.payment_method || 'CASH').toUpperCase(),
    payment_method_label: String(order.payment_method || '').toLowerCase() === 'credit' ? 'KHATA (CREDIT)' : String(order.payment_method || 'CASH').toUpperCase(),
    customer_khata_balance_num: options.customerKhataBalance !== undefined && options.customerKhataBalance !== null ? Number(options.customerKhataBalance) : null,
    customer_khata_balance: options.customerKhataBalance !== undefined && options.customerKhataBalance !== null ? formatPKRAmount(Number(options.customerKhataBalance), true) : '',
  };
}

export function buildTestReceiptData(settings = {}, user = null, options = {}) {
  const sampleOrder = {
    id: 0,
    invoice_number: 'TEST-1001',
    order_type: 'dine_in',
    table_number: 'T-01',
    customer_name: 'Walk-in Customer',
    payment_method: 'cash',
    subtotal: 2140,
    discount: 140,
    tax: 0,
    delivery_charges: 0,
    grand_total: 2000,
    amount_paid: 2500,
    change_amount: 500,
    remaining_balance: 0,
    created_at: new Date().toISOString(),
    items: [
      { product_id: 1, product_name: 'Chicken Tikka Pizza', name_ur: 'چکن تکہ پیزا', size: 'Large', quantity: 1, unit_price: 1200, subtotal: 1200 },
      { product_id: 5, product_name: 'Crispy Zinger Burger', name_ur: 'کرسپی زنگر برگر', size: 'Regular', quantity: 2, unit_price: 350, subtotal: 700 },
      { product_id: 9, product_name: 'Cold Drink 1.5L', name_ur: 'کولڈ ڈرنک', size: 'Regular', quantity: 2, unit_price: 120, subtotal: 240 },
    ],
  };
  return buildReceiptData(sampleOrder, settings, {
    ...options,
    isTest: true,
    cashierName: user?.full_name || 'Admin',
  });
}

/**
 * Receipt Layout Renderer (HTML for Preview + Electron Thermal Driver Print):
 * Pure #000000 black text on #ffffff background, zero decorative shadows/greys,
 * tight dynamic height, wrapped item names, and clean bilingual RTL Urdu mode.
 */
export function renderPrintableReceiptHtml(r, settings = {}, options = {}) {
  const elementId = options.elementId || 'printable-receipt';
  const s = settings || {};
  const printableMm = Math.min(80, Math.max(36, Number(r.printable_width_mm || s.printable_width_mm || 48)));
  const scalePct = Math.min(115, Math.max(85, Number(s.printer_scale_pct) || 100));
  const density = ['light', 'standard', 'dark', 'extra_dark'].includes(s.printer_density) ? s.printer_density : 'dark';
  const boldWeight = density === 'light' ? 600 : density === 'standard' ? 700 : 900;
  const bodyWeight = density === 'light' ? 500 : density === 'standard' ? 600 : 800;
  const baseFontPx = Math.max(8.5, Math.min(16, Number(s.printer_font_size) || 10.5));
  const headingTopPx = Math.max(18, Math.min(28, Number(s.printer_heading_size) || 21));
  const headingSubPx = Math.max(11, Math.min(17, Math.round(headingTopPx * 0.58)));
  const m = (s && (
    s.printer_margin_top_mm !== undefined || s.printer_margin_right_mm !== undefined ||
    s.printer_margin_bottom_mm !== undefined || s.printer_margin_left_mm !== undefined ||
    s.printer_bottom_padding_mm !== undefined || s.printer_margin_mm !== undefined
  )) ? resolveReceiptMargins(s) : (r.margins || resolveReceiptMargins(s));
  const isBilingual = r.language_mode === 'ur_en';
  const showDealItems = s.printer_show_deal_items !== false;

  const styleVars = [
    `--pr-width:${printableMm}mm`,
    `--pr-pad-top:${m.top}mm`,
    `--pr-pad-right:${m.right}mm`,
    `--pr-pad-bottom:${m.bottom}mm`,
    `--pr-pad-left:${m.left}mm`,
    `--pr-bottom-pad:${m.bottom}mm`,
    `--pr-font-size:${baseFontPx}px`,
    `--pr-font-weight:${bodyWeight}`,
    `--pr-bold-weight:${boldWeight}`,
    `--pr-scale:${(scalePct / 100).toFixed(2)}`,
    `--pr-head-top:${headingTopPx}px`,
    `--pr-head-sub:${headingSubPx}px`,
  ].join('; ');

  const itemRowsHtml = (r.items || []).map((it) => {
    const dealHtml = showDealItems && it.deal_components && it.deal_components.length > 0
      ? `<div class="tr-deal-sub">• ${escapeHtml(it.deal_components.join(', '))}</div>`
      : '';
    const urduItemHtml = isBilingual && it.name_ur
      ? `<div class="tr-urdu-line" dir="rtl" lang="ur">${escapeHtml(it.name_ur)}</div>`
      : '';
    const instrHtml = it.special_instructions
      ? `<div class="tr-deal-sub">(${escapeHtml(it.special_instructions)})</div>`
      : '';
    return `
      <div class="tr-item-block">
        <div class="tr-item-row">
          <span class="tr-col-name">${escapeHtml(it.name)}</span>
          <span class="tr-col-qty" dir="ltr">${it.qty}</span>
          <span class="tr-col-total" dir="ltr">${escapeHtml(it.total)}</span>
        </div>
        ${urduItemHtml}
        ${dealHtml}
        ${instrHtml}
      </div>
    `;
  }).join('');

  const showDateTime = r.show_datetime !== false && s.printer_show_datetime !== false;
  const showPayment = r.show_payment !== false && s.printer_show_payment !== false;
  const customFields = Array.isArray(r.custom_fields) ? r.custom_fields : sanitizeReceiptCustomFields(s.receipt_custom_fields);
  const customHeaderRows = customFields.filter((f) => f.position === 'header');
  const customMetaRows = customFields.filter((f) => f.position === 'meta');
  const customFooterRows = customFields.filter((f) => f.position === 'footer');

  const metaLines = [
    ['Order #:', r.order_number, true],
    showDateTime ? ['Date:', r.date_str, false] : null,
    showDateTime ? ['Time:', r.time_str, false] : null,
    r.order_type ? ['Type:', r.table_number ? `${r.order_type} (${r.table_number})` : r.order_type, false] : null,
    r.customer_name ? ['Customer:', r.customer_name, false] : null,
    r.customer_phone ? ['Phone:', r.customer_phone, false] : null,
    r.cashier_name ? ['Cashier:', r.cashier_name, false] : null,
    r.delivery_address ? ['Address:', r.delivery_address, false] : null,
    ...customMetaRows.map((f) => [f.label ? (f.label.endsWith(':') ? f.label : `${f.label}:`) : '', f.value, false]),
  ].filter(Boolean);

  const metaHtml = metaLines.map(([lbl, val, isStrong]) => `
    <div class="tr-kv-row">
      <span class="tr-kv-lbl">${escapeHtml(lbl)}</span>
      <span class="tr-kv-val" dir="ltr">${isStrong ? `<strong>${escapeHtml(val)}</strong>` : escapeHtml(val)}</span>
    </div>
  `).join('');

  const urduSummaryHtml = isBilingual ? `
    <div class="tr-rule"></div>
    <div class="tr-urdu-box" dir="rtl" lang="ur">
      <div class="tr-urdu-row"><span>${URDU_LABELS.order_no}:</span><span dir="ltr">#${escapeHtml(r.order_number)}</span></div>
      <div class="tr-urdu-row"><span>${URDU_LABELS.grand_total}:</span><strong dir="ltr">${escapeHtml(r.grand_total)}</strong></div>
      <div class="tr-urdu-row"><span>${URDU_LABELS.paid}:</span><span dir="ltr">${escapeHtml(r.amount_paid)}</span></div>
      ${r.change_num > 0 ? `<div class="tr-urdu-row"><span>${URDU_LABELS.change}:</span><span dir="ltr">${escapeHtml(r.change_amount)}</span></div>` : ''}
      ${r.remaining_num > 0 ? `<div class="tr-urdu-row"><span>${URDU_LABELS.balance}:</span><strong dir="ltr">Rs. ${escapeHtml(r.remaining_balance)}</strong></div>` : ''}
      <div class="tr-urdu-thanks">${URDU_LABELS.thanks}</div>
    </div>
  ` : '';

  const formatCustomLineText = (f) => (f.label && f.value ? `${f.label}: ${f.value}` : (f.label || f.value));

  return `
    <div id="${escapeHtml(elementId)}" class="tr-receipt tr-density-${escapeHtml(density)}" style="${styleVars}">
      ${r.duplicate_banner ? `<div class="tr-dup-banner">*** ${escapeHtml(r.duplicate_banner)} ***</div>` : ''}
      ${r.order_status === 'cancelled' ? `<div class="tr-dup-banner">*** ORDER CANCELLED ***</div>` : ''}

      <div class="tr-header">
        <div class="tr-brand-top">${escapeHtml(r.header_title_top)}</div>
        ${r.header_title_bottom ? `<div class="tr-brand-sub">${escapeHtml(r.header_title_bottom)}</div>` : ''}
        ${isBilingual ? `<div class="tr-urdu-brand" dir="rtl" lang="ur">${URDU_LABELS.brand_sub}</div>` : ''}
        ${r.header_subtitle ? `<div class="tr-doc-type">${escapeHtml(r.header_subtitle)}</div>` : ''}
        ${r.address ? `<div class="tr-contact">${escapeHtml(r.address)}</div>` : ''}
        ${r.phone ? `<div class="tr-contact">Tel: ${escapeHtml(r.phone)}</div>` : ''}
        ${r.header_note ? `<div class="tr-contact">${escapeHtml(r.header_note)}</div>` : ''}
        ${customHeaderRows.map((f) => `<div class="tr-contact">${escapeHtml(formatCustomLineText(f))}</div>`).join('')}
      </div>

      <div class="tr-rule"></div>
      <div class="tr-meta">${metaHtml}</div>
      <div class="tr-rule"></div>

      <div class="tr-item-head">
        <span class="tr-col-name">ITEM</span>
        <span class="tr-col-qty">QTY</span>
        <span class="tr-col-total">TOTAL</span>
      </div>
      <div class="tr-rule-thin"></div>
      <div class="tr-items">${itemRowsHtml}</div>
      <div class="tr-rule"></div>

      <div class="tr-totals">
        <div class="tr-kv-row"><span>Subtotal</span><span dir="ltr">${escapeHtml(r.subtotal)}</span></div>
        ${r.discount_num > 0 ? `<div class="tr-kv-row"><span>Discount</span><span dir="ltr">-${escapeHtml(r.discount)}</span></div>` : ''}
        ${r.tax_num > 0 ? `<div class="tr-kv-row"><span>Tax</span><span dir="ltr">${escapeHtml(r.tax)}</span></div>` : ''}
        ${r.delivery_num > 0 ? `<div class="tr-kv-row"><span>Delivery</span><span dir="ltr">${escapeHtml(r.delivery_charges)}</span></div>` : ''}
      </div>

      <div class="tr-rule"></div>
      <div class="tr-grand-row">
        <span>GRAND TOTAL</span>
        <span dir="ltr">${escapeHtml(r.grand_total)}</span>
      </div>
      ${showPayment ? `
        <div class="tr-rule"></div>
        <div class="tr-payments">
          <div class="tr-kv-row"><span>Payment:</span><span><strong>${escapeHtml(r.payment_method_label || r.payment_method)}</strong></span></div>
          <div class="tr-kv-row"><span>Paid:</span><span dir="ltr">${escapeHtml(r.amount_paid)}</span></div>
          ${r.change_num > 0 ? `<div class="tr-kv-row"><span>Change:</span><span dir="ltr">${escapeHtml(r.change_amount)}</span></div>` : ''}
          ${r.remaining_num > 0 ? `<div class="tr-kv-row"><span>Balance Due:</span><strong dir="ltr">Rs. ${escapeHtml(r.remaining_balance)}</strong></div>` : ''}
          ${r.customer_khata_balance ? `<div class="tr-kv-row"><span>Total Khata Baqi:</span><strong dir="ltr">${escapeHtml(r.customer_khata_balance)}</strong></div>` : ''}
        </div>` : ''}

      ${urduSummaryHtml}
      <div class="tr-rule"></div>
      <div class="tr-footer">
        ${customFooterRows.map((f) => `<div style="font-size: 9.5px; margin-bottom: 2px;">${escapeHtml(formatCustomLineText(f))}</div>`).join('')}
        <div>${escapeHtml(r.thank_you_message)}</div>
        ${r.print_job_id ? `<div class="tr-job-ref">Ref: ${escapeHtml(r.print_job_id)}</div>` : ''}
      </div>
    </div>
  `;
}

export function getStandalonePrintCssText(paperWidthMm = 58, printableWidthMm = 48) {
  const safePaper = Math.min(82, Math.max(48, Number(paperWidthMm) || 58));
  const safePrintable = Math.min(safePaper, Math.max(36, Number(printableWidthMm) || 48));
  return `
    @page {
      size: ${safePaper}mm auto;
      margin: 0mm;
    }
    * { box-sizing: border-box; color: #000000 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    html, body {
      margin: 0 !important;
      padding: 0 !important;
      background: #ffffff !important;
      width: 100% !important;
      font-family: 'Courier New', Consolas, monospace;
    }
    #printable-receipt-standalone, .tr-receipt {
      width: 100% !important;
      max-width: ${safePrintable}mm !important;
      margin: 0 !important;
      padding: var(--pr-pad-top, 0.5mm) var(--pr-pad-right, 0.5mm) var(--pr-pad-bottom, var(--pr-bottom-pad, 1mm)) var(--pr-pad-left, 0.5mm) !important;
      background: #ffffff !important;
      color: #000000 !important;
      font-family: 'Courier New', Consolas, monospace;
      font-size: var(--pr-font-size, 10.5px);
      font-weight: var(--pr-font-weight, 800);
      line-height: 1.22;
      zoom: var(--pr-scale, 1);
    }
    .tr-dup-banner { text-align: center; font-weight: 900; border-top: 1px dashed #000; border-bottom: 1px dashed #000; padding: 2px 0; margin-bottom: 3px; font-size: 10px; }
    .tr-header { text-align: center; margin-bottom: 3px; }
    .tr-brand-top { font-size: var(--pr-head-top, 21px); font-weight: 900; line-height: 1.02; letter-spacing: 1px; font-family: 'Segoe UI', Arial, sans-serif; }
    .tr-brand-sub { font-size: var(--pr-head-sub, 12.5px); font-weight: 900; line-height: 1.15; letter-spacing: 0.8px; margin-top: 1px; font-family: 'Segoe UI', Arial, sans-serif; }
    .tr-urdu-brand { font-family: 'Tahoma', 'Arial', sans-serif; font-size: 12px; font-weight: 700; margin-top: 1px; }
    .tr-doc-type { font-size: 10px; font-weight: 900; margin-top: 2px; letter-spacing: 0.5px; }
    .tr-contact { font-size: 9px; line-height: 1.2; margin-top: 1px; }
    .tr-rule { border-bottom: 1px dashed #000000; margin: 4px 0; }
    .tr-rule-thin { border-bottom: 1px solid #000000; margin: 2px 0 3px 0; }
    .tr-kv-row { display: flex; justify-content: space-between; align-items: baseline; gap: 4px; }
    .tr-kv-lbl { white-space: nowrap; flex-shrink: 0; }
    .tr-kv-val { text-align: right; overflow-wrap: anywhere; }
    .tr-item-head, .tr-item-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 3px; }
    .tr-item-head { font-weight: 900; }
    .tr-item-block { margin-bottom: 2.5px; }
    .tr-col-name { flex: 1; min-width: 0; overflow-wrap: break-word; word-break: break-word; }
    .tr-col-qty { width: 22px; text-align: center; flex-shrink: 0; }
    .tr-col-total { min-width: 44px; text-align: right; white-space: nowrap; flex-shrink: 0; font-weight: 900; }
    .tr-deal-sub { font-size: 8.5px; padding-left: 5px; line-height: 1.15; }
    .tr-urdu-line { font-family: 'Tahoma', 'Arial', sans-serif; font-size: 9.5px; text-align: right; line-height: 1.25; }
    .tr-grand-row { display: flex; justify-content: space-between; align-items: baseline; gap: 4px; font-size: 11.5px; font-weight: 900; padding: 1px 0; white-space: nowrap; }
    .tr-grand-row span { white-space: nowrap; }
    .tr-urdu-box { font-family: 'Tahoma', 'Arial', sans-serif; font-size: 10px; line-height: 1.35; }
    .tr-urdu-row { display: flex; justify-content: space-between; gap: 6px; }
    .tr-urdu-thanks { text-align: center; font-weight: 700; margin-top: 3px; }
    .tr-footer { text-align: center; font-weight: 900; margin-top: 3px; line-height: 1.25; }
    .tr-job-ref { font-size: 8px; margin-top: 2px; font-weight: 700; }
  `;
}

export function renderStandalonePrintHtml(receiptDto, settings = {}) {
  const bodyHtml = renderPrintableReceiptHtml(receiptDto, settings, { elementId: 'printable-receipt-standalone' });
  const css = getStandalonePrintCssText(receiptDto.paper_width_mm, receiptDto.printable_width_mm);
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>${css}</style></head><body>${bodyHtml}</body></html>`;
}

// ----------------------------------------------------------------------------
// PURE ESC/POS BYTE COMMAND GENERATOR (58mm = 32 cols @ 48mm printable head)
// Only uses verified basic ESC/POS commands; cut is gated on verified support.
// ----------------------------------------------------------------------------
function wrapWords(text, maxWidth) {
  const words = String(text || '').replace(/[^\x20-\x7E]/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [''];
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (w.length > maxWidth) {
      if (cur) { lines.push(cur); cur = ''; }
      for (let i = 0; i < w.length; i += maxWidth) {
        lines.push(w.slice(i, i + maxWidth));
      }
    } else if (!cur) {
      cur = w;
    } else if (cur.length + 1 + w.length <= maxWidth) {
      cur += ' ' + w;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function padPair(left, right, cols) {
  const l = String(left || '').replace(/[^\x20-\x7E]/g, ' ');
  const r = String(right || '').replace(/[^\x20-\x7E]/g, ' ');
  const gap = Math.max(1, cols - l.length - r.length);
  return `${l}${' '.repeat(gap)}${r}`.slice(0, Math.max(cols, l.length + 1 + r.length));
}

export function buildEscPosReceiptBuffer(r, settings = {}) {
  const s = settings || {};
  const m = resolveReceiptMargins(s);
  const baseCols = r.printable_width_mm >= 68 ? 42 : r.printable_width_mm >= 56 ? 36 : 32;
  const leftCols = Math.min(4, Math.floor(m.left / 2.5));
  const rightCols = Math.min(4, Math.floor(m.right / 2.5));
  const cols = Math.max(22, baseCols - leftCols - rightCols);
  const leftMarginSpaces = leftCols > 0 ? ' '.repeat(leftCols) : '';
  const qtyCol = 3;
  const totalCol = 8;
  const nameCol = Math.max(11, cols - qtyCol - totalCol - 2);

  const chunks = [];
  const pushBytes = (...arr) => chunks.push(Buffer.from(arr));
  const pushText = (str) => chunks.push(Buffer.from(str, 'ascii'));
  const pushLeftLine = (str) => pushText(`${leftMarginSpaces}${str}\n`);
  const lineSep = `${leftMarginSpaces}${'-'.repeat(cols)}\n`;

  // Initialize printer (ESC @)
  pushBytes(0x1B, 0x40);

  // Top margin line feed when user configures top margin >= 3mm
  const topFeedLines = Math.max(0, Math.min(6, Math.floor(m.top / 3)));
  if (topFeedLines > 0) {
    pushBytes(0x1B, 0x64, topFeedLines);
  }

  // Print density command ONLY when user explicitly opted into verified hardware ESC/POS density
  if (s.escpos_density_verified === true) {
    const heatDots = s.printer_density === 'extra_dark' ? 0x0F : s.printer_density === 'dark' ? 0x0B : 0x07;
    pushBytes(0x1B, 0x37, heatDots, 0x78, 0x02);
  }

  if (r.duplicate_banner) {
    pushBytes(0x1B, 0x61, 0x01, 0x1B, 0x45, 0x01);
    pushText(`*** ${r.duplicate_banner} ***\n`);
    pushBytes(0x1B, 0x45, 0x00);
  }

  // Header: GARAGEM large bold, BURGER PIZZA directly below
  pushBytes(0x1B, 0x61, 0x01, 0x1B, 0x45, 0x01, 0x1D, 0x21, 0x11);
  pushText(`${r.header_title_top}\n`);
  if (r.header_title_bottom) {
    pushBytes(0x1D, 0x21, 0x01);
    pushText(`${r.header_title_bottom}\n`);
  }
  pushBytes(0x1D, 0x21, 0x00);
  if (r.header_subtitle) {
    pushText(`${String(r.header_subtitle).replace(/[^\x20-\x7E]/g, ' ')}\n`);
  }
  pushBytes(0x1B, 0x45, 0x00);

  if (r.address) {
    for (const ln of wrapWords(r.address, cols)) pushText(`${ln}\n`);
  }
  if (r.phone) {
    for (const ln of wrapWords(`Tel: ${r.phone}`, cols)) pushText(`${ln}\n`);
  }
  if (r.header_note) {
    for (const ln of wrapWords(r.header_note, cols)) pushText(`${ln}\n`);
  }
  const escCustom = Array.isArray(r.custom_fields) ? r.custom_fields : sanitizeReceiptCustomFields(s.receipt_custom_fields);
  for (const cf of escCustom.filter((x) => x.position === 'header')) {
    const line = cf.label && cf.value ? `${cf.label}: ${cf.value}` : (cf.label || cf.value);
    for (const ln of wrapWords(line, cols)) pushText(`${ln}\n`);
  }

  pushBytes(0x1B, 0x61, 0x00); // Left align
  pushText(lineSep);
  pushLeftLine(padPair('Order #:', r.order_number, cols));
  if (r.show_datetime !== false) {
    pushLeftLine(padPair('Date:', r.date_str, cols));
    pushLeftLine(padPair('Time:', r.time_str, cols));
  }
  if (r.customer_name) pushLeftLine(padPair('Customer:', r.customer_name, cols));
  if (r.table_number) pushLeftLine(padPair('Table:', r.table_number, cols));
  for (const cf of escCustom.filter((x) => x.position === 'meta')) {
    if (cf.label && cf.value) pushLeftLine(padPair(cf.label.endsWith(':') ? cf.label : `${cf.label}:`, cf.value, cols));
    else pushLeftLine(`${String(cf.label || cf.value).replace(/[^\x20-\x7E]/g, ' ').slice(0, cols)}`);
  }

  pushText(lineSep);
  pushBytes(0x1B, 0x45, 0x01);
  pushLeftLine(`${'ITEM'.padEnd(nameCol)} ${'QTY'.padStart(qtyCol)} ${'TOTAL'.padStart(totalCol)}`);
  pushBytes(0x1B, 0x45, 0x00);
  pushText(lineSep);

  for (const it of r.items || []) {
    const wrapped = wrapWords(it.name, nameCol);
    const first = wrapped[0].padEnd(nameCol);
    const qtyStr = String(it.qty).padStart(qtyCol);
    const totStr = String(it.total).padStart(totalCol);
    pushLeftLine(`${first} ${qtyStr} ${totStr}`);
    for (let i = 1; i < wrapped.length; i++) {
      pushLeftLine(wrapped[i]);
    }
  }

  pushText(lineSep);
  pushLeftLine(padPair('Subtotal', r.subtotal, cols));
  if (r.discount_num > 0) pushLeftLine(padPair('Discount', `-${r.discount}`, cols));
  if (r.tax_num > 0) pushLeftLine(padPair('Tax', r.tax, cols));
  if (r.delivery_num > 0) pushLeftLine(padPair('Delivery', r.delivery_charges, cols));

  pushText(lineSep);
  pushBytes(0x1B, 0x45, 0x01, 0x1D, 0x21, 0x01);
  pushLeftLine(padPair('GRAND TOTAL', r.grand_total, cols));
  pushBytes(0x1D, 0x21, 0x00, 0x1B, 0x45, 0x00);
  pushText(lineSep);

  if (r.show_payment !== false) {
    pushLeftLine(padPair('Payment:', r.payment_method_label || r.payment_method, cols));
    pushLeftLine(padPair('Paid:', r.amount_paid, cols));
    if (r.change_num > 0) pushLeftLine(padPair('Change:', r.change_amount, cols));
    if (r.remaining_num > 0) pushLeftLine(padPair('Balance:', `Rs. ${r.remaining_balance}`, cols));
    if (r.customer_khata_balance) pushLeftLine(padPair('Khata Baqi:', r.customer_khata_balance, cols));
  }

  pushText(lineSep);
  pushBytes(0x1B, 0x61, 0x01, 0x1B, 0x45, 0x01);
  for (const cf of escCustom.filter((x) => x.position === 'footer')) {
    const line = cf.label && cf.value ? `${cf.label}: ${cf.value}` : (cf.label || cf.value);
    for (const ln of wrapWords(line, cols)) pushText(`${ln}\n`);
  }
  pushText(`${String(r.thank_you_message || 'THANK YOU! VISIT AGAIN').replace(/[^\x20-\x7E]/g, ' ')}\n`);
  pushBytes(0x1B, 0x45, 0x00);

  // Minimal required line feeds before manual tear / cut
  const feedLines = Math.max(1, Math.min(8, Math.round(m.bottom / 2) + 1));
  pushBytes(0x1B, 0x64, feedLines);

  // Only emit cutter command when auto_cut AND hardware verification are explicitly enabled
  if (s.auto_cut === true && s.escpos_cut_verified === true) {
    pushBytes(0x1D, 0x56, 0x42, 0x00);
  }

  return Buffer.concat(chunks);
}

/**
 * Converts 1-bit/grayscale/RGBA raster pixels (width x height) to ESC/POS GS v 0
 * binary command buffer so Urdu Nastaliq & complex layouts print accurately.
 */
export function encodeMonochromeBitmapToEscPosRaster(rgbaOrMonoBytes, widthPx, heightPx, settings = {}) {
  const s = settings || {};
  const widthBytes = Math.ceil(widthPx / 8);
  const bitmap = Buffer.alloc(widthBytes * heightPx, 0);
  const isRgba = rgbaOrMonoBytes.length === widthPx * heightPx * 4;
  const threshold = s.printer_density === 'extra_dark' ? 185 : s.printer_density === 'dark' ? 165 : s.printer_density === 'light' ? 110 : 140;

  for (let y = 0; y < heightPx; y++) {
    for (let xByte = 0; xByte < widthBytes; xByte++) {
      let byteVal = 0;
      for (let bit = 0; bit < 8; bit++) {
        const x = xByte * 8 + bit;
        if (x >= widthPx) continue;
        const idx = y * widthPx + x;
        let isBlack = false;
        if (isRgba) {
          const base = idx * 4;
          const r = rgbaOrMonoBytes[base];
          const g = rgbaOrMonoBytes[base + 1];
          const b = rgbaOrMonoBytes[base + 2];
          const a = rgbaOrMonoBytes[base + 3];
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          isBlack = a > 128 && lum < threshold;
        } else {
          isBlack = rgbaOrMonoBytes[idx] < threshold;
        }
        if (isBlack) {
          byteVal |= (0x80 >> bit);
        }
      }
      bitmap[y * widthBytes + xByte] = byteVal;
    }
  }

  const header = Buffer.from([
    0x1B, 0x40, // ESC @
    0x1D, 0x76, 0x30, 0x00, // GS v 0 m=0
    widthBytes & 0xFF,
    (widthBytes >> 8) & 0xFF,
    heightPx & 0xFF,
    (heightPx >> 8) & 0xFF,
  ]);
  const bottomM = resolveReceiptMargins(s).bottom;
  const feedLines = Math.max(1, Math.min(8, Math.round(bottomM / 2) + 1));
  const trailer = s.auto_cut === true && s.escpos_cut_verified === true
    ? Buffer.from([0x1B, 0x64, feedLines, 0x1D, 0x56, 0x42, 0x00])
    : Buffer.from([0x1B, 0x64, feedLines]);

  return Buffer.concat([header, bitmap, trailer]);
}
