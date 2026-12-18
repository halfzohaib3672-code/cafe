// ============================================================================
// GARAGEM HAM BURGER & PIZZA CAFE MANAGEMENT SYSTEM — DESKTOP APPLICATION
// Multi-terminal POS, Menu Management, Recipes, Accounting & 58mm Printing
// ============================================================================

(function () {
  'use strict';

  function getLocalTodayStr() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function getEffectiveDeliveryFee() {
    if (state.orderType !== 'delivery') return 0;
    const raw = state.deliveryCharges !== null && state.deliveryCharges !== undefined
      ? state.deliveryCharges
      : (state.settings?.delivery_charges ?? 150);
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : 0;
  }

  const state = {
    token: localStorage.getItem('pizza_token') || null,
    deliveryCharges: null,
    user: JSON.parse(localStorage.getItem('pizza_user') || 'null'),
    lang: localStorage.getItem('pizza_lang') || 'en',
    sidebarCollapsed: localStorage.getItem('pizza_sidebar_collapsed') === 'true',
    sidebarScrollTop: 0,
    deferredInstallPrompt: null,
    route: 'pos',
    settings: {
      menu_brand_name: 'GARAGEM HAM BURGER',
      menu_brand_tagline: 'Premium Flame-Grilled Burgers, Turkish Wraps, Pizzas & Fuel-Up Deals',
      tax_rate: 0,
      printer_paper_width: '58mm',
      printer_custom_width_mm: 58,
      printable_width_mm: 48,
      printer_page_mode: 'sheet',
      printer_margin_mm: 0.5,
      printer_margin_top_mm: 0.5,
      printer_margin_right_mm: 0.5,
      printer_margin_bottom_mm: 1,
      printer_margin_left_mm: 0.5,
      printer_scale_pct: 100,
      printer_color_mode: 'dark_black',
      printer_density: 'dark',
      print_method: 'windows_driver',
      receipt_language_mode: 'en',
      printer_font_weight: 'bold',
      printer_font_size: 10.5,
      printer_heading_size: 21,
      printer_line_height: 1.25,
      printer_font_family: 'mono',
      printer_copies: 1,
      printer_logo_size: 48,
      printer_show_logo: false,
      printer_show_address: true,
      printer_show_datetime: true,
      printer_show_order_type: true,
      printer_show_cashier: true,
      printer_show_customer: true,
      printer_show_walkin: true,
      printer_show_customer_phone: true,
      printer_show_deal_items: true,
      printer_show_payment: true,
      receipt_title_top: 'GARAGEM',
      receipt_title_bottom: 'BURGER PIZZA',
      receipt_subtitle: 'CUSTOMER RECEIPT',
      receipt_custom_fields: [],
      printer_header_note: '',
      printer_footer_text: 'THANK YOU! VISIT AGAIN',
      printer_name: 'Default Thermal Receipt Printer',
      printer_auto_fit_height: true,
      printer_bottom_padding_mm: 2,
      printer_compact_mode: true,
      auto_cut: false,
      auto_print_after_order: false,
      escpos_cut_verified: false,
      escpos_density_verified: false,
      auto_print_receipt: true,
      auto_print_kitchen: false,
      whatsapp_number: '',
      whatsapp_auto_send: true,
      whatsapp_include_prices: false,
    },

    // Catalog & Menu State
    products: [],
    categories: [],
    menuSummary: null,
    priceHistory: [],
    adminMenuTab: 'table', // table, board, categories, history
    adminSearch: '',
    adminCategoryFilter: 'all',
    adminQuickFilter: 'garagem', // garagem, all, unset, review, deals, nophoto, archived

    // POS State
    tables: [],
    customers: [],
    cart: [],
    heldOrders: [],
    recentOrders: [],
    orderType: 'dine_in',
    selectedTable: '1',
    guestCount: 1,
    customerName: 'Walk-in Customer',
    customerPhone: '',
    selectedKhataCustomerId: null,
    khataPickerContext: null,
    khataPickerSearch: '',
    khataPickerShowNewForm: false,
    khataPickerLoading: false,
    deliveryAddress: '',
    discount: 0,
    paymentMethod: 'cash',
    amountPaid: '',
    searchQuery: '',
    activeCategory: 'all',
    includeLegacyInPOS: false,

    // Operations State
    kdsTickets: [],
    inventory: [],
    invDashboard: null,
    invMeta: null,
    recipeCatalog: [],
    invTab: 'materials',
    invSearch: '',
    invCategory: 'all',
    invFilter: 'all',
    invSort: 'id',
    invSortDir: 'asc',
    invPage: 1,
    invRecipeSearch: '',
    invRecipeFilter: 'all',
    invHistSearch: '',
    invHistType: 'all',
    invReportType: 'daily_consumption',
    invReportFrom: getLocalTodayStr(),
    invReportTo: getLocalTodayStr(),
    invReportData: null,
    editingMaterial: null,
    viewingMaterialDetail: null,
    editingRecipeVersions: [],
    editingRecipeAnalytics: null,
    duplicatingRecipeSource: null,
    activeGrnPurchaseId: null,
    purchasePrefill: null,
    recipes: [],
    stockMovements: [],
    suppliers: [],
    purchases: [],
    staff: [],
    attendanceToday: [],
    salaryRecords: [],
    expenses: [],
    expenseCategories: [],
    budgets: [],
    cashSession: null,
    dashboardData: null,
    dailyTodaySummary: null,
    dailyActivity: null,
    dailyActivityMode: 'day', // day, month, all
    dailyActivityDate: getLocalTodayStr(),
    dailyActivityMonth: getLocalTodayStr().slice(0, 7),
    dailyActivityFilter: 'all',
    periodRecords: null,
    reportsMode: 'month', // day, month, range, all
    reportsDate: getLocalTodayStr(),
    reportsMonth: getLocalTodayStr().slice(0, 7),
    reportsFrom: `${getLocalTodayStr().slice(0, 7)}-01`,
    reportsTo: getLocalTodayStr(),
    reportsTab: 'summary', // summary, orders, saman, stock, salaries, expenses
    reportsSearch: '',
    profitLoss: null,
    backupsList: [],
    auditLogs: [],
    menuGallery: [],
    networkInfo: null,
    authUsers: [],
    loginError: '',
    serverOffline: false,
    showLoginPassword: false,
    linkCopied: '',
    whatsappSavedMsg: '',
    whatsappPreviewOrderId: null,
    printerDraft: null,
    printerSavedMsg: '',
    activeReceiptUseDraft: false,
    khataSearch: '',
    khataActionType: 'add_credit',
    khataLedgerCustomer: null,
    khataLedgerTransactions: [],
    khataLedgerLoading: false,
    supplierActionType: 'add_credit',
    supplierLedgerSupplier: null,
    supplierLedgerTransactions: [],
    supplierLedgerLoading: false,
    staffActionType: 'add_amount',
    staffLedgerEmployee: null,
    staffLedgerTransactions: [],
    staffLedgerLoading: false,
    sessionRestoredReady: false,
    restoredSessionBanner: null,
    dayOverview: null,
    invoicesScope: 'today',
    cancellingOrder: null,
    cancelOrderReason: 'Customer Cancelled',
    cancelRestoreStock: true,
    cancelErrorMsg: '',
    liveSyncVersion: null,
    liveSyncConnected: false,
    liveSyncPulseAt: null,
    lastSubmittedOrder: null,
    orderSubmitting: false,
    printSubmitting: false,
    lastPrintStatus: null,
    detectedPrinters: null,
    usbPrinterHistory: [],
    recentPrintJobs: [],
    printerDetectLoading: false,
    removeMenuSearch: '',
    removeMenuCategory: 'all',

    // Modals & Menu Gallery Lightbox
    activeModal: null,
    galleryLightboxSlot: null,
    galleryZoom: 100,
    printPosterSlots: [],
    currentReceipt: null,
    pendingSizeProduct: null,
    pendingSpecialNotes: '',
    editingProduct: null,
    editingDealComponents: [],
    editingRecipeProductId: null,
    editingRecipeSizeName: '',
    editingRecipeItems: [],
    activeCustomerForPay: null,
    activeSupplierForPay: null,
    activeEmployeeForPay: null,
    activeClosingSession: null,
  };

  function t(key) {
    const dict = window.TRANSLATIONS[state.lang] || window.TRANSLATIONS.en;
    return dict[key] || window.TRANSLATIONS.en[key] || key;
  }

  function escHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatPKR(val) {
    if (val === null || val === undefined || val === '') return t('price_unset');
    const num = Number(val);
    if (Number.isNaN(num)) return t('price_unset');
    return 'Rs. ' + num.toLocaleString('en-US', { minimumFractionDigits: num % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 });
  }

  async function api(path, options = {}) {
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    if (state.token) {
      headers['Authorization'] = `Bearer ${state.token}`;
    }
    try {
      const res = await fetch(path, { ...options, headers });
      state.serverOffline = false;
      if (res.status === 401 && path !== '/api/auth/login' && path !== '/api/auth/password') {
        state.token = null;
        state.user = null;
        localStorage.removeItem('pizza_token');
        localStorage.removeItem('pizza_user');
        state.activeModal = null;
        renderApp();
        return { success: false, error: 'Session expired. Please sign in again.' };
      }
      return await res.json();
    } catch (err) {
      console.error(`API Error on ${path}:`, err);
      state.serverOffline = true;
      return {
        success: false,
        networkError: true,
        error: 'Server band hai (Port 5000 offline). Desktop par "Garagem Pizza Cafe POS" shortcut se server start karein.',
      };
    }
  }

  const FRONTEND_APP_BUILD = '20261211c';
  const RESUME_STORAGE_KEY = 'pizza_resume_state_v1';
  let remoteDraftSyncTimer = null;
  let startupReconnectTimer = null;
  let liveSyncEventSource = null;
  let liveSyncRefreshTimer = null;
  let liveSyncPollTimer = null;
  let pendingSyncRerender = false;

  function buildWorkspaceSnapshot() {
    return {
      userId: state.user?.id || null,
      route: state.route || 'pos',
      cart: Array.isArray(state.cart) ? state.cart : [],
      orderType: state.orderType || 'dine_in',
      selectedTable: String(state.selectedTable || '1'),
      guestCount: Math.max(1, parseInt(state.guestCount, 10) || 1),
      customerName: String(state.customerName || 'Walk-in Customer'),
      customerPhone: String(state.customerPhone || ''),
      deliveryAddress: String(state.deliveryAddress || ''),
      discount: Number(state.discount) || 0,
      paymentMethod: state.paymentMethod || 'cash',
      amountPaid: state.amountPaid !== undefined && state.amountPaid !== null ? String(state.amountPaid) : '',
      activeCategory: state.activeCategory !== undefined ? state.activeCategory : 'all',
      searchQuery: state.searchQuery || '',
      includeLegacyInPOS: Boolean(state.includeLegacyInPOS),
      khataSearch: state.khataSearch || '',
      adminMenuTab: state.adminMenuTab || 'table',
      dailyActivityMode: state.dailyActivityMode || 'day',
      dailyActivityDate: state.dailyActivityDate || getLocalTodayStr(),
      dailyActivityMonth: state.dailyActivityMonth || getLocalTodayStr().slice(0, 7),
      reportsMode: state.reportsMode || 'month',
      reportsTab: state.reportsTab || 'summary',
      updated_at: new Date().toISOString(),
    };
  }

  function saveLocalWorkspaceSnapshot() {
    if (!state.token || !state.user || !state.sessionRestoredReady) return null;
    try {
      const snap = buildWorkspaceSnapshot();
      localStorage.setItem(RESUME_STORAGE_KEY, JSON.stringify(snap));
      return snap;
    } catch (e) {
      return null;
    }
  }

  function syncRemoteWorkspaceSnapshot(keepalive = false) {
    if (!state.token || !state.user || !state.sessionRestoredReady) return;
    const snap = saveLocalWorkspaceSnapshot();
    if (!snap) return;
    try {
      fetch('/api/auth/session-state', {
        method: 'PUT',
        keepalive: Boolean(keepalive),
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${state.token}`,
        },
        body: JSON.stringify(snap),
      }).catch(() => {});
    } catch (e) {}
  }

  function scheduleWorkspaceSnapshot() {
    if (!state.token || !state.user || !state.sessionRestoredReady) return;
    saveLocalWorkspaceSnapshot();
    if (remoteDraftSyncTimer) clearTimeout(remoteDraftSyncTimer);
    remoteDraftSyncTimer = setTimeout(() => {
      syncRemoteWorkspaceSnapshot(false);
    }, 650);
  }

  function clearWorkspaceSnapshot() {
    if (remoteDraftSyncTimer) clearTimeout(remoteDraftSyncTimer);
    try {
      localStorage.removeItem(RESUME_STORAGE_KEY);
    } catch (e) {}
    if (state.token) {
      try {
        fetch('/api/auth/session-state', {
          method: 'DELETE',
          keepalive: true,
          headers: { Authorization: `Bearer ${state.token}` },
        }).catch(() => {});
      } catch (e) {}
    }
  }

  function restoreWorkspaceSnapshot(remoteDraft = null) {
    let localSnap = null;
    try {
      const raw = localStorage.getItem(RESUME_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && (!parsed.userId || !state.user?.id || Number(parsed.userId) === Number(state.user.id))) {
          localSnap = parsed;
        }
      }
    } catch (e) {}

    let chosen = localSnap;
    if (remoteDraft && typeof remoteDraft === 'object') {
      const localTs = localSnap?.updated_at ? Date.parse(localSnap.updated_at) || 0 : 0;
      const remoteTs = remoteDraft.updated_at ? Date.parse(remoteDraft.updated_at) || 0 : 0;
      if (!localSnap || remoteTs > localTs) {
        chosen = remoteDraft;
      }
    }

    if (!chosen) return;

    const validRoutes = [
      'pos', 'daily_activity', 'whatsapp', 'menu_gallery', 'products',
      'dashboard', 'inventory', 'purchases', 'customers', 'staff', 'expenses',
      'cash', 'reports', 'settings',
    ];
    if (validRoutes.includes(chosen.route)) state.route = chosen.route;
    if (Array.isArray(chosen.cart)) state.cart = chosen.cart;
    if (['dine_in', 'takeaway', 'delivery'].includes(chosen.orderType)) state.orderType = chosen.orderType;
    if (chosen.selectedTable) state.selectedTable = String(chosen.selectedTable);
    if (chosen.guestCount) state.guestCount = Math.max(1, parseInt(chosen.guestCount, 10) || 1);
    if (chosen.customerName !== undefined) state.customerName = String(chosen.customerName || 'Walk-in Customer');
    if (chosen.customerPhone !== undefined) state.customerPhone = String(chosen.customerPhone || '');
    if (chosen.deliveryAddress !== undefined) state.deliveryAddress = String(chosen.deliveryAddress || '');
    if (chosen.discount !== undefined) state.discount = Number(chosen.discount) || 0;
    if (chosen.paymentMethod) state.paymentMethod = String(chosen.paymentMethod);
    if (chosen.amountPaid !== undefined) state.amountPaid = String(chosen.amountPaid || '');
    if (chosen.activeCategory !== undefined) state.activeCategory = chosen.activeCategory === 'all' ? 'all' : Number(chosen.activeCategory) || 'all';
    if (chosen.searchQuery !== undefined) state.searchQuery = String(chosen.searchQuery || '');
    if (chosen.includeLegacyInPOS !== undefined) state.includeLegacyInPOS = Boolean(chosen.includeLegacyInPOS);
    if (chosen.khataSearch !== undefined) state.khataSearch = String(chosen.khataSearch || '');
    if (chosen.adminMenuTab) state.adminMenuTab = String(chosen.adminMenuTab);
    if (chosen.dailyActivityMode) state.dailyActivityMode = String(chosen.dailyActivityMode);
    if (chosen.dailyActivityDate) state.dailyActivityDate = String(chosen.dailyActivityDate);
    if (chosen.dailyActivityMonth) state.dailyActivityMonth = String(chosen.dailyActivityMonth);
    if (chosen.reportsMode) state.reportsMode = String(chosen.reportsMode);
    if (chosen.reportsTab) state.reportsTab = String(chosen.reportsTab);

    const hasMeaningfulWork =
      (Array.isArray(state.cart) && state.cart.length > 0) ||
      state.route !== 'pos' ||
      (state.customerName && state.customerName !== 'Walk-in Customer') ||
      Boolean(state.deliveryAddress);

    if (hasMeaningfulWork && !state.restoredSessionBanner) {
      state.restoredSessionBanner = {
        updated_at: chosen.updated_at || new Date().toISOString(),
        cartCount: Array.isArray(state.cart) ? state.cart.length : 0,
        route: state.route,
      };
    }
  }

  window.dismissRestoredBanner = function () {
    state.restoredSessionBanner = null;
    renderApp();
  };

  async function ensureSession() {
    if (state.token) {
      const me = await api('/api/auth/me');
      if (me.success && me.user) {
        state.user = me.user;
        localStorage.setItem('pizza_user', JSON.stringify(me.user));
        return 'ok';
      }
      if (me.networkError) {
        return 'offline';
      }
    }
    state.token = null;
    state.user = null;
    localStorage.removeItem('pizza_token');
    localStorage.removeItem('pizza_user');
    return 'unauthed';
  }

  window.submitLogin = async function (e) {
    e.preventDefault();
    const form = e.target;
    state.loginError = '';
    const res = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: form.username.value.trim(), password: form.password.value }),
    });
    if (res.success && res.token && res.user) {
      localStorage.removeItem('pizza_logged_out');
      state.token = res.token;
      state.user = res.user;
      state.sessionRestoredReady = false;
      localStorage.setItem('pizza_token', res.token);
      localStorage.setItem('pizza_user', JSON.stringify(res.user));
      state.activeModal = null;
      state.loginError = '';
      await loadInitialData();
    } else {
      state.loginError = res.error || 'Invalid username or password';
      renderApp();
    }
  };

  window.logoutUser = function () {
    if (state.token) {
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${state.token}` },
      }).catch(() => {});
    }
    clearWorkspaceSnapshot();
    localStorage.setItem('pizza_logged_out', '1');
    localStorage.removeItem('pizza_token');
    localStorage.removeItem('pizza_user');
    state.token = null;
    state.user = null;
    state.cart = [];
    state.route = 'pos';
    state.sessionRestoredReady = false;
    state.restoredSessionBanner = null;
    state.activeModal = null;
    state.loginError = '';
    renderApp();
  };

  async function refreshCatalogData() {
    const [prodRes, catRes, sumRes, setRes, galRes] = await Promise.all([
      api('/api/products?include_inactive=true'),
      api('/api/categories?include_inactive=true'),
      api('/api/products/menu-summary'),
      api('/api/settings'),
      api('/api/menu-gallery'),
    ]);
    if (prodRes.success) state.products = prodRes.products;
    if (catRes.success) state.categories = catRes.categories;
    if (sumRes.success) state.menuSummary = sumRes.summary;
    if (setRes.success && setRes.settings) state.settings = setRes.settings;
    if (galRes.success && Array.isArray(galRes.posters)) state.menuGallery = galRes.posters;
  }

  async function refreshTodaySummary() {
    const todayStr = getLocalTodayStr();
    const res = await api(`/api/reports/daily-activity?mode=day&date=${encodeURIComponent(todayStr)}`);
    if (res.success && res.activity) state.dailyTodaySummary = res.activity;
  }

  async function refreshDailyActivity(targetDate = null) {
    if (targetDate) state.dailyActivityDate = targetDate;
    const mode = state.dailyActivityMode || 'day';
    const dStr = state.dailyActivityDate || getLocalTodayStr();
    const mStr = state.dailyActivityMonth || getLocalTodayStr().slice(0, 7);
    const qs = mode === 'month' ? `mode=month&month=${encodeURIComponent(mStr)}` : mode === 'all' ? 'mode=all' : `mode=day&date=${encodeURIComponent(dStr)}`;
    const res = await api(`/api/reports/daily-activity?${qs}`);
    if (res.success && res.activity) {
      state.dailyActivity = res.activity;
      if (mode === 'day' && dStr === getLocalTodayStr()) {
        state.dailyTodaySummary = res.activity;
      }
    }
  }

  async function refreshPeriodRecords() {
    const qs = new URLSearchParams({
      mode: state.reportsMode || 'month',
      date: state.reportsDate || getLocalTodayStr(),
      month: state.reportsMonth || getLocalTodayStr().slice(0, 7),
      from: state.reportsFrom || `${getLocalTodayStr().slice(0, 7)}-01`,
      to: state.reportsTo || getLocalTodayStr(),
    }).toString();
    const res = await api(`/api/reports/period-records?${qs}`);
    if (res.success) state.periodRecords = res;
  }

  function isUserEditingField() {
    const el = document.activeElement;
    if (!el) return false;
    const tag = el.tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (tag === 'INPUT' && !['button', 'submit', 'checkbox', 'radio', 'range'].includes(el.type)) return true;
    return false;
  }

  function renderAppSafely() {
    if (isUserEditingField()) {
      pendingSyncRerender = true;
      return;
    }
    pendingSyncRerender = false;
    renderApp();
  }

  async function refreshDayOverview() {
    const res = await api('/api/reports/day/current');
    if (res.success) state.dayOverview = res;
    return res;
  }

  async function performLiveSyncRefresh() {
    if (!state.token || !state.user) return;
    await Promise.all([
      refreshCatalogData(),
      loadRouteData(),
      refreshTodaySummary(),
      refreshDayOverview(),
      api('/api/tables').then((r) => { if (r.success) state.tables = r.tables || []; }),
      api('/api/customers').then((r) => { if (r.success) state.customers = r.customers || []; }),
    ]);
    if (
      (state.activeModal === 'customer_ledger_modal' || state.activeModal === 'pay_customer_modal') &&
      state.activeCustomerForPay
    ) {
      const led = await api(`/api/customers/${state.activeCustomerForPay}/ledger`);
      if (led.success) {
        state.khataLedgerCustomer = led.customer || state.khataLedgerCustomer;
        state.khataLedgerTransactions = led.transactions || [];
      }
    }
    if (state.route === 'printer' && state.settings) {
      state.printerDraft = { ...state.settings };
    }
    state.liveSyncPulseAt = Date.now();
    renderAppSafely();
  }

  async function handleIncomingSyncPayload(payload = {}) {
    if (!payload) return;
    if (payload.app_build && payload.app_build !== FRONTEND_APP_BUILD) {
      try {
        if ('caches' in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        }
      } catch (e) {}
      window.location.reload();
      return;
    }
    const nextVer = Number(payload.version || 0);
    if (state.liveSyncVersion === null) {
      state.liveSyncVersion = nextVer;
      return;
    }
    if (nextVer > state.liveSyncVersion) {
      state.liveSyncVersion = nextVer;
      if (liveSyncRefreshTimer) clearTimeout(liveSyncRefreshTimer);
      liveSyncRefreshTimer = setTimeout(() => {
        performLiveSyncRefresh();
      }, 280);
    }
  }

  function connectLiveSync() {
    if (typeof EventSource === 'undefined') return;
    if (liveSyncEventSource) return;

    try {
      const es = new EventSource(`/api/sync/stream?token=${encodeURIComponent(state.token || '')}`);
      liveSyncEventSource = es;
      es.onopen = () => {
        state.liveSyncConnected = true;
      };
      es.addEventListener('sync', (evt) => {
        state.liveSyncConnected = true;
        try {
          const parsed = JSON.parse(evt.data);
          handleIncomingSyncPayload(parsed);
        } catch (e) {}
      });
      es.onerror = () => {
        state.liveSyncConnected = false;
      };
    } catch (e) {}

    if (!liveSyncPollTimer) {
      liveSyncPollTimer = setInterval(async () => {
        if (!state.token || !state.user) return;
        const st = await api('/api/sync/status');
        if (st.success) {
          handleIncomingSyncPayload(st);
        }
      }, 15000);
    }
  }

  window.setInvoicesScope = async function (scope) {
    state.invoicesScope = scope === 'all' ? 'all' : 'today';
    const qs = state.invoicesScope === 'today' ? '?scope=today' : '';
    const ordRes = await api(`/api/pos/orders${qs}`);
    if (ordRes.success) state.recentOrders = ordRes.orders || [];
    renderApp();
  };

  window.startBusinessDayForm = async function (e) {
    if (e && e.preventDefault) e.preventDefault();
    const f = e?.target;
    const openingCash = f ? Number(f.opening_cash?.value) || 0 : 0;
    const notes = f ? String(f.notes?.value || '').trim() : '';
    const res = await api('/api/reports/day/start', {
      method: 'POST',
      body: JSON.stringify({ opening_cash: openingCash, notes }),
    });
    if (res.success) {
      state.dayOverview = res;
      state.activeModal = null;
      await loadRouteData();
      renderApp();
    } else {
      alert(res.error || 'Failed to start day');
    }
  };

  window.closeBusinessDayForm = async function (e) {
    if (e && e.preventDefault) e.preventDefault();
    if (!confirm('Aaj ka din khatam (close) kar ke aaj ka hisab lock karein?')) return;
    const f = e?.target;
    const closingCashRaw = f ? f.closing_cash?.value : '';
    const notes = f ? String(f.notes?.value || '').trim() : '';
    const res = await api('/api/reports/day/close', {
      method: 'POST',
      body: JSON.stringify({
        closing_cash: closingCashRaw !== '' && closingCashRaw !== undefined ? Number(closingCashRaw) : null,
        notes,
      }),
    });
    if (res.success) {
      state.dayOverview = res;
      await Promise.all([loadRouteData(), refreshTodaySummary(), refreshDailyActivity()]);
      renderApp();
    } else {
      alert(res.error || 'Failed to close day');
    }
  };

  window.reopenBusinessDayNow = async function () {
    const res = await api('/api/reports/day/reopen', { method: 'POST', body: JSON.stringify({}) });
    if (res.success) {
      state.dayOverview = res;
      await loadRouteData();
      renderApp();
    } else {
      alert(res.error || 'Failed to reopen day');
    }
  };

  window.printDayClosingSummary = function (dayObj = null) {
    const ov = state.dayOverview || {};
    const d = dayObj || ov.current_day || {};
    const m = d.metrics || ov.today_metrics || {};
    const s = state.settings || {};
    const dateLabel = d.business_date || m.date || getLocalTodayStr();
    state.activeReceiptUseDraft = false;
    state.currentReceipt = {
      order_id: 0,
      invoice_number: `DAY-${dateLabel}`,
      cafe_name: s.cafe_name || s.menu_brand_name || 'GARAGEM HAM BURGER',
      address: s.address || '',
      phone: s.phone || '',
      logo_url: s.logo_url || '/uploads/branding/garagem_logo.jpg',
      date_time: new Date().toISOString(),
      cashier_name: d.closed_by_name || state.user?.full_name || 'Staff',
      order_type: `DAY ${(d.status || 'OPEN').toUpperCase()}`,
      table_number: dateLabel,
      customer_name: 'Daily Book Closing',
      items: [
        { name: `Total Orders (${m.orders_count || 0})`, qty: m.orders_count || 0, total: formatPKR(m.total_sales || 0), deal_components: [] },
        { name: `Delivery Sales (${m.delivery_orders || 0})`, qty: m.delivery_orders || 0, total: formatPKR(m.delivery_sales || 0), deal_components: [] },
        { name: `Dine-In (${m.dine_in_orders || 0} bills / ${m.dine_in_guests || 0} guests)`, qty: m.dine_in_orders || 0, total: formatPKR(m.dine_in_sales || 0), deal_components: [] },
        { name: `Takeaway (${m.takeaway_orders || 0})`, qty: m.takeaway_orders || 0, total: formatPKR(m.takeaway_sales || 0), deal_components: [] },
        { name: 'Khata Jama (Collected)', qty: 1, total: formatPKR(m.khata_collected || 0), deal_components: [] },
        { name: 'Daily Expenses', qty: m.expenses_count || 0, total: formatPKR(m.expenses_total || 0), deal_components: [] },
        { name: 'Raw Material Purchases', qty: 1, total: formatPKR(m.purchases_total || 0), deal_components: [] },
      ],
      subtotal: formatPKR(m.total_sales || 0),
      discount: 'Rs. 0.00',
      tax: 'Rs. 0.00',
      delivery_charges: 'Rs. 0.00',
      grand_total: formatPKR(m.estimated_net_profit || 0),
      amount_paid: formatPKR(d.closing_cash !== null && d.closing_cash !== undefined ? d.closing_cash : (m.cash_sales || 0)),
      change_amount: formatPKR(d.opening_cash || 0),
      payment_method: 'DAY SUMMARY',
      header_note: `Business Date: ${dateLabel}`,
      thank_you_message: s.printer_footer_text || 'End of Day Summary',
    };
    state.activeModal = 'receipt';
    renderApp();
    setTimeout(() => printCurrentReceipt(), 180);
  };

  async function loadInitialData() {
    document.documentElement.setAttribute('dir', state.lang === 'ur' ? 'rtl' : 'ltr');
    const [setRes, netRes] = await Promise.all([api('/api/settings'), api('/api/network-info')]);
    if (setRes.success && setRes.settings) state.settings = setRes.settings;
    if (netRes.success) state.networkInfo = netRes;

    const sessionStatus = await ensureSession();
    if (sessionStatus === 'offline') {
      restoreWorkspaceSnapshot(null);
      renderApp();
      if (!startupReconnectTimer) {
        startupReconnectTimer = setInterval(async () => {
          const check = await api('/api/health');
          if (check.success && check.status === 'ONLINE') {
            clearInterval(startupReconnectTimer);
            startupReconnectTimer = null;
            await loadInitialData();
          }
        }, 2000);
      }
      return;
    }
    if (startupReconnectTimer) {
      clearInterval(startupReconnectTimer);
      startupReconnectTimer = null;
    }
    if (sessionStatus !== 'ok') {
      state.activeModal = null;
      renderApp();
      return;
    }

    if (!state.sessionRestoredReady) {
      const draftRes = await api('/api/auth/session-state');
      restoreWorkspaceSnapshot(draftRes.success ? draftRes.draft : null);
      state.sessionRestoredReady = true;
    }

    await refreshCatalogData();
    const [tblRes, custRes, heldRes] = await Promise.all([
      api('/api/tables'),
      api('/api/customers'),
      api('/api/pos/held'),
      refreshDayOverview(),
    ]);
    if (tblRes.success) state.tables = tblRes.tables;
    if (custRes.success) state.customers = custRes.customers;
    if (heldRes.success) state.heldOrders = heldRes.held_orders || [];

    connectLiveSync();
    await Promise.all([loadRouteData(), refreshTodaySummary(), refreshDailyActivity(state.dailyActivityDate || getLocalTodayStr())]);
    renderApp();
  }

  async function loadRouteData() {
    if (state.route === 'pos') {
      const qs = state.invoicesScope === 'all' ? '' : '?scope=today';
      const [ordRes, heldRes] = await Promise.all([api(`/api/pos/orders${qs}`), api('/api/pos/held'), refreshDayOverview()]);
      if (ordRes.success) state.recentOrders = ordRes.orders || [];
      if (heldRes.success) state.heldOrders = heldRes.held_orders || [];
    } else if (state.route === 'daily_activity') {
      const [, tblRes] = await Promise.all([refreshDailyActivity(), api('/api/tables'), refreshDayOverview()]);
      if (tblRes.success) state.tables = tblRes.tables || [];
    } else if (state.route === 'whatsapp') {
      const [ordRes, setRes] = await Promise.all([api('/api/pos/orders'), api('/api/settings')]);
      if (ordRes.success) state.recentOrders = ordRes.orders || [];
      if (setRes.success && setRes.settings) state.settings = setRes.settings;
    } else if (state.route === 'printer') {
      const setRes = await api('/api/settings');
      if (setRes.success && setRes.settings) {
        state.settings = setRes.settings;
        state.printerDraft = { ...setRes.settings };
      } else if (!state.printerDraft) {
        state.printerDraft = { ...state.settings };
      }
    } else if (state.route === 'menu_gallery') {
      const galRes = await api('/api/menu-gallery');
      if (galRes.success) state.menuGallery = galRes.posters || [];
    } else if (state.route === 'dashboard') {
      const [dashRes] = await Promise.all([api('/api/reports/dashboard'), refreshDayOverview()]);
      if (dashRes.success) state.dashboardData = dashRes.data;
    } else if (state.route === 'products') {
      await refreshCatalogData();
      const histRes = await api('/api/price-history');
      if (histRes.success) state.priceHistory = histRes.history || [];
      const ingRes = await api('/api/inventory/ingredients');
      if (ingRes.success) state.inventory = ingRes.ingredients || [];
    } else if (state.route === 'kitchen') {
      const kdsRes = await api('/api/kitchen/tickets?scope=today');
      if (kdsRes.success) state.kdsTickets = kdsRes.tickets || [];
    } else if (state.route === 'inventory') {
      const [dashRes, metaRes, invRes, recRes, catRecRes, movRes, supRes, purRes, repRes] = await Promise.all([
        api('/api/inventory/dashboard'),
        api('/api/inventory/meta'),
        api('/api/inventory/ingredients'),
        api('/api/inventory/recipes'),
        api('/api/inventory/recipes/catalog'),
        api('/api/inventory/movements?limit=300'),
        api('/api/suppliers'),
        api('/api/purchases'),
        api(`/api/inventory/reports?type=${encodeURIComponent(state.invReportType || 'daily_consumption')}&from=${encodeURIComponent(state.invReportFrom || getLocalTodayStr())}&to=${encodeURIComponent(state.invReportTo || getLocalTodayStr())}`),
      ]);
      if (dashRes.success) state.invDashboard = dashRes;
      if (metaRes.success) state.invMeta = metaRes;
      if (invRes.success) state.inventory = invRes.ingredients || [];
      if (recRes.success) state.recipes = recRes.recipes || [];
      if (catRecRes.success) state.recipeCatalog = catRecRes.catalog || [];
      if (movRes.success) state.stockMovements = movRes.movements || [];
      if (supRes.success) state.suppliers = supRes.suppliers || [];
      if (purRes.success) state.purchases = purRes.purchases || [];
      if (repRes.success) state.invReportData = repRes.report;
    } else if (state.route === 'purchases') {
      const [supRes, purRes, invRes, metaRes] = await Promise.all([
        api('/api/suppliers'),
        api('/api/purchases'),
        api('/api/inventory/ingredients'),
        api('/api/inventory/meta'),
      ]);
      if (supRes.success) state.suppliers = supRes.suppliers || [];
      if (purRes.success) state.purchases = purRes.purchases || [];
      if (invRes.success) state.inventory = invRes.ingredients || [];
      if (metaRes.success) state.invMeta = metaRes;
    } else if (state.route === 'customers') {
      const custRes = await api('/api/customers');
      if (custRes.success) state.customers = custRes.customers || [];
    } else if (state.route === 'staff') {
      const [empRes, attRes, payRes] = await Promise.all([
        api('/api/employees'),
        api('/api/attendance/today'),
        state.token ? api('/api/payroll/records') : Promise.resolve({ success: false }),
      ]);
      if (empRes.success) state.staff = empRes.employees || [];
      if (attRes.success) state.attendanceToday = attRes.attendance || [];
      if (payRes.success) state.salaryRecords = payRes.salary_records || [];
    } else if (state.route === 'expenses') {
      const [expRes, catRes, budRes] = await Promise.all([
        api('/api/expenses'),
        api('/api/expenses/categories'),
        api('/api/expenses/budgets'),
      ]);
      if (expRes.success) state.expenses = expRes.expenses || [];
      if (catRes.success) state.expenseCategories = catRes.categories || [];
      if (budRes.success) state.budgets = budRes.budgets || [];
    } else if (state.route === 'cash') {
      const [cashRes, dashRes] = await Promise.all([api('/api/cash/active'), api('/api/reports/dashboard')]);
      if (cashRes.success) state.cashSession = cashRes.session;
      if (dashRes.success) state.dashboardData = dashRes.data;
    } else if (state.route === 'tables') {
      const tblRes = await api('/api/tables');
      if (tblRes.success) state.tables = tblRes.tables || [];
    } else if (state.route === 'reports') {
      const [dashRes, plRes] = await Promise.all([
        api('/api/reports/dashboard'),
        api('/api/reports/profit-loss'),
        refreshPeriodRecords(),
      ]);
      if (dashRes.success) state.dashboardData = dashRes.data;
      if (plRes.success) state.profitLoss = plRes.statement;
    } else if (state.route === 'settings') {
      const [setRes, bakRes, logRes, netRes, usersRes] = await Promise.all([
        api('/api/settings'),
        state.token ? api('/api/backups') : Promise.resolve({ success: false }),
        state.token ? api('/api/audit-logs') : Promise.resolve({ success: false }),
        api('/api/network-info'),
        state.token && state.user?.role === 'admin' ? api('/api/auth/users') : Promise.resolve({ success: false }),
      ]);
      if (setRes.success) {
        state.settings = setRes.settings;
        state.printerDraft = JSON.parse(JSON.stringify(setRes.settings));
      }
      if (bakRes.success) state.backupsList = bakRes.backups || [];
      if (logRes.success) state.auditLogs = logRes.logs || [];
      if (netRes.success) state.networkInfo = netRes;
      if (usersRes.success) state.authUsers = usersRes.users || [];
      if (state.token && typeof window.refreshDetectedPrinters === 'function') {
        window.refreshDetectedPrinters(true);
      }
    }
  }

  window.loadRouteData = loadRouteData;
  window.loadInitialData = loadInitialData;
  window.refreshDailyActivity = refreshDailyActivity;
  window.refreshTodaySummary = refreshTodaySummary;
  window.refreshPeriodRecords = refreshPeriodRecords;
  window.renderApp = renderApp;
  window.state = state;

  window.openLocalLinkModal = async function () {
    const netRes = await api('/api/network-info');
    if (netRes.success) state.networkInfo = netRes;
    state.linkCopied = '';
    state.activeModal = 'local_link_modal';
    renderApp();
  };

  window.copyLocalLink = async function (url) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const ta = document.createElement('textarea');
        ta.value = url;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      state.linkCopied = url;
      renderApp();
    } catch (e) {
      prompt('Copy this link:', url);
    }
  };

  window.submitChangePassword = async function (e) {
    e.preventDefault();
    const f = e.target;
    const res = await api('/api/auth/password', {
      method: 'PUT',
      body: JSON.stringify({
        current_password: f.current_password.value,
        new_password: f.new_password.value,
      }),
    });
    if (res.success) {
      f.reset();
      alert('Password updated successfully!');
    } else {
      alert(res.error || 'Failed to update password');
    }
  };

  window.submitCreateStaffUser = async function (e) {
    e.preventDefault();
    const f = e.target;
    const res = await api('/api/auth/users', {
      method: 'POST',
      body: JSON.stringify({
        full_name: f.full_name.value.trim(),
        username: f.username.value.trim(),
        password: f.password.value,
        role: f.role.value,
      }),
    });
    if (res.success) {
      f.reset();
      await loadRouteData();
      renderApp();
    } else {
      alert(res.error || 'Failed to create login user');
    }
  };

  window.toggleLanguage = function () {
    state.lang = state.lang === 'en' ? 'ur' : 'en';
    localStorage.setItem('pizza_lang', state.lang);
    document.documentElement.setAttribute('dir', state.lang === 'ur' ? 'rtl' : 'ltr');
    renderApp();
  };

  window.toggleSidebar = function () {
    state.sidebarCollapsed = !state.sidebarCollapsed;
    localStorage.setItem('pizza_sidebar_collapsed', state.sidebarCollapsed ? 'true' : 'false');
    renderApp();
  };

  window.changeDailyActivityDate = async function (dateStr) {
    state.dailyActivityMode = 'day';
    state.dailyActivityDate = dateStr || getLocalTodayStr();
    await refreshDailyActivity();
    renderApp();
  };

  window.changeDailyActivityMode = async function (mode, val = null) {
    state.dailyActivityMode = mode;
    if (mode === 'day' && val) state.dailyActivityDate = val;
    if (mode === 'month' && val) state.dailyActivityMonth = val;
    await refreshDailyActivity();
    renderApp();
  };

  window.changeReportsPeriod = async function (updates = {}) {
    Object.assign(state, updates);
    await refreshPeriodRecords();
    renderApp();
  };

  window.navigateTo = async function (route) {
    const curNav = document.querySelector('.nav-menu');
    if (curNav) state.sidebarScrollTop = curNav.scrollTop;
    state.route = route === 'printer' ? 'pos' : route;
    await loadRouteData();
    renderApp();
  };

  window.openPrinterSettingsPanel = async function () {
    state.activeModal = null;
    await navigateTo('settings');
    setTimeout(() => {
      const panel = document.getElementById('pospro-printer-settings');
      if (panel && typeof panel.scrollIntoView === 'function') {
        panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 90);
  };

  // ==========================================================================
  // IMAGE RESIZER & OPTIMIZED UPLOADER (CANVAS COMPRESSION MAX 480PX)
  // ==========================================================================
  function compressImageFile(file, maxDim = 480) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Failed to read image file'));
      reader.onload = (ev) => {
        const img = new Image();
        img.onerror = () => reject(new Error('Invalid image file'));
        img.onload = () => {
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width >= height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
          resolve({ data_base64: dataUrl, width, height, original_name: file.name });
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  window.triggerProductImageUpload = function (productId) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/png,image/jpeg,image/webp,image/gif';
    input.onchange = async () => {
      const file = input.files && input.files[0];
      if (!file) return;
      try {
        const optimized = await compressImageFile(file, 480);
        const res = await api(`/api/products/${productId}/image`, {
          method: 'POST',
          body: JSON.stringify(optimized),
        });
        if (res.success) {
          await refreshCatalogData();
          renderApp();
        } else {
          alert(res.error || 'Image upload failed');
        }
      } catch (err) {
        alert(err.message);
      }
    };
    input.click();
  };

  window.removeProductImage = async function (productId) {
    if (!confirm('Remove photo for this product?')) return;
    const res = await api(`/api/products/${productId}/image`, { method: 'DELETE' });
    if (res.success) {
      await refreshCatalogData();
      renderApp();
    } else {
      alert(res.error || 'Failed to remove photo');
    }
  };

  window.triggerLogoUpload = function () {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/png,image/jpeg,image/webp,image/svg+xml';
    input.onchange = async () => {
      const file = input.files && input.files[0];
      if (!file) return;
      try {
        const optimized = await compressImageFile(file, 320);
        const res = await api('/api/settings/logo', {
          method: 'POST',
          body: JSON.stringify(optimized),
        });
        if (res.success) {
          state.settings = res.settings;
          renderApp();
        } else {
          alert(res.error || 'Logo upload failed');
        }
      } catch (err) {
        alert(err.message);
      }
    };
    input.click();
  };

  window.removeBrandLogo = async function () {
    const res = await api('/api/settings/logo', { method: 'DELETE' });
    if (res.success) {
      state.settings = res.settings;
      renderApp();
    }
  };

  // ==========================================================================
  // POS BILLING LOGIC
  // ==========================================================================
  window.handleProductClick = function (productId) {
    const product = state.products.find((p) => p.id === productId);
    if (!product || product.is_active === false) return;

    const activeSizes = (product.sizes || []).filter((s) => s.is_active !== false);

    // Block unset prices with helpful admin action notice
    const allUnset =
      activeSizes.length > 0
        ? activeSizes.every((s) => s.selling_price === null || s.selling_price === undefined || s.price_status === 'unset')
        : product.selling_price === null || product.selling_price === undefined || product.price_status === 'unset';

    if (allUnset) {
      state.editingProduct = product;
      state.activeModal = 'unset_price_alert';
      renderApp();
      return;
    }

    // Multiple sizes OR food item with size dialog trigger
    if (activeSizes.length > 1) {
      state.pendingSizeProduct = product;
      state.pendingSpecialNotes = product.description === 'Only One Sauce' ? 'Only One Sauce' : '';
      state.activeModal = 'size_modal';
      renderApp();
      return;
    }

    const singleSize = activeSizes.length === 1 ? activeSizes[0] : null;
    const sizeName = singleSize ? singleSize.size_name : product.size || 'Regular';
    const price = singleSize ? singleSize.selling_price : product.selling_price;
    addToCart(product, sizeName, price, product.description === 'Only One Sauce' ? 'Only One Sauce' : '');
  };

  window.confirmSizeSelection = function (sizeName, price) {
    if (!state.pendingSizeProduct) return;
    if (price === null || price === undefined) {
      alert('This size does not have a confirmed price yet.');
      return;
    }
    const notesInput = document.getElementById('size-special-notes-input');
    const notes = notesInput ? notesInput.value.trim() : state.pendingSpecialNotes;
    addToCart(state.pendingSizeProduct, sizeName, price, notes);
    state.pendingSizeProduct = null;
    state.pendingSpecialNotes = '';
    state.activeModal = null;
    renderApp();
  };

  function addToCart(product, sizeName, price, specialInstructions = '') {
    const cartKey = `${product.id}_${sizeName}_${specialInstructions || 'std'}`;
    const existing = state.cart.find((it) => it.key === cartKey);
    if (existing) {
      existing.quantity += 1;
      existing.subtotal = Number((existing.quantity * existing.unit_price).toFixed(2));
    } else {
      state.cart.push({
        key: cartKey,
        product_id: product.id,
        product_name: product.name,
        size: sizeName,
        unit_price: Number(price),
        quantity: 1,
        subtotal: Number(price),
        is_deal: Boolean(product.is_deal),
        deal_components: product.is_deal ? (product.deal_components || []).map((dc) => dc.component_name) : null,
        special_instructions: specialInstructions,
      });
    }
    renderApp();
  }

  window.changeQty = function (cartKey, delta) {
    const item = state.cart.find((it) => it.key === cartKey);
    if (!item) return;
    item.quantity += delta;
    if (item.quantity <= 0) {
      state.cart = state.cart.filter((it) => it.key !== cartKey);
    } else {
      item.subtotal = Number((item.quantity * item.unit_price).toFixed(2));
    }
    renderApp();
  };

  window.clearCart = function () {
    state.cart = [];
    state.discount = 0;
    state.amountPaid = '';
    renderApp();
  };

  window.setOrderType = function (type) {
    state.orderType = type;
    renderApp();
  };

  function renderKhataPickerListHtml(hasActionableBill) {
    const q = String(state.khataPickerSearch || '').trim().toLowerCase();
    const matchingCustomers = [...(state.customers || [])]
      .filter((c) => !q || String(c.full_name || '').toLowerCase().includes(q) || String(c.phone || '').toLowerCase().includes(q))
      .sort((a, b) => Number(b.current_balance || 0) - Number(a.current_balance || 0) || String(a.full_name || '').localeCompare(String(b.full_name || '')));
    if (state.khataPickerLoading) {
      return `<div style="padding: 20px; text-align: center; color: var(--text-muted); font-size: 13px;">Loading Khata Customers...</div>`;
    }
    if (matchingCustomers.length === 0) {
      return `<div style="padding: 22px; text-align: center; color: var(--text-muted); font-size: 13px;">Koi customer nahi mila. Upar <strong>"➕ Naya Customer"</strong> par click kar ke naam add karein.</div>`;
    }
    return matchingCustomers.map((c) => {
      const isSelected = Number(state.selectedKhataCustomerId) === Number(c.id);
      return `
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 10px 12px; border-bottom: 1px solid var(--border-color); background: ${isSelected ? '#fffbeb' : '#ffffff'};">
          <div style="min-width: 0; flex: 1; cursor: pointer;" onclick="selectKhataCustomerForFlow(${c.id}, '${hasActionableBill ? 'select_and_print' : 'select_only'}')">
            <div style="font-weight: 800; font-size: 14px; color: #0f172a;">👤 ${escHtml(c.full_name)}</div>
            <div style="font-size: 11.5px; color: var(--text-muted);">
              ${c.phone ? `📞 ${escHtml(c.phone)} • ` : ''}Baqi: <strong style="color: ${Number(c.current_balance || 0) > 0 ? '#dc2626' : '#166534'};">${formatPKR(c.current_balance || 0)}</strong>
            </div>
          </div>
          <div style="display: flex; gap: 6px; flex-shrink: 0;">
            ${
              hasActionableBill
                ? `<button type="button" class="btn-secondary" style="padding: 5px 9px; font-size: 11.5px;" onclick="selectKhataCustomerForFlow(${c.id}, 'select_only')">Select</button>
                   <button type="button" class="btn-primary" style="padding: 5px 10px; font-size: 11.5px;" onclick="selectKhataCustomerForFlow(${c.id}, 'select_and_print')">🖨️ Khata & Print</button>`
                : `<button type="button" class="btn-primary" style="padding: 5px 12px; font-size: 12px;" onclick="selectKhataCustomerForFlow(${c.id}, 'select_only')">✅ Select</button>`
            }
          </div>
        </div>
      `;
    }).join('');
  }

  window.filterKhataCustomerList = function (val, hasActionableBill) {
    state.khataPickerSearch = val;
    const listBox = document.getElementById('khata-picker-list-box');
    if (listBox) {
      listBox.innerHTML = renderKhataPickerListHtml(Boolean(hasActionableBill));
    }
  };

  window.openKhataCustomerPicker = async function (mode = 'pos', orderId = null) {
    state.khataPickerContext = {
      mode,
      orderId: orderId ? Number(orderId) : null,
    };
    state.khataPickerSearch = '';
    state.khataPickerShowNewForm = false;
    state.khataPickerLoading = true;
    state.activeModal = 'khata_customer_picker_modal';
    renderApp();
    try {
      const custRes = await api('/api/customers');
      if (custRes.success && Array.isArray(custRes.customers)) {
        state.customers = custRes.customers;
      }
    } finally {
      state.khataPickerLoading = false;
      renderApp();
    }
  };

  window.setPaymentMethod = function (method) {
    if (method === 'credit') {
      state.paymentMethod = 'credit';
      window.openKhataCustomerPicker('pos', null);
      return;
    }
    const prevKhataCust = state.selectedKhataCustomerId
      ? state.customers.find((c) => Number(c.id) === Number(state.selectedKhataCustomerId))
      : null;
    if (prevKhataCust && state.customerName === prevKhataCust.full_name) {
      state.customerName = 'Walk-in Customer';
      if (state.customerPhone === prevKhataCust.phone) state.customerPhone = '';
    }
    state.selectedKhataCustomerId = null;
    state.paymentMethod = method;
    renderApp();
  };

  window.selectKhataCustomerForFlow = async function (customerId, actionMode = 'select_and_print') {
    const cid = Number(customerId);
    const cust = (state.customers || []).find((c) => Number(c.id) === cid);
    if (!cust) return;
    const ctx = state.khataPickerContext || { mode: 'pos', orderId: null };

    if (ctx.mode === 'receipt_order' && ctx.orderId) {
      const oid = Number(ctx.orderId);
      const res = await api(`/api/pos/orders/${oid}/payment`, {
        method: 'PUT',
        body: JSON.stringify({
          payment_method: 'credit',
          customer_id: cust.id,
          customer_name: cust.full_name,
          customer_phone: cust.phone || '',
        }),
      });
      if (!res.success) {
        alert(res.error || 'Khata update karne mein masla aaya');
        return;
      }
      if (res.order && Array.isArray(state.recentOrders)) {
        state.recentOrders = state.recentOrders.map((o) => (Number(o.id) === oid ? res.order : o));
      }
      const [recRes, custRes] = await Promise.all([
        api(`/api/pos/receipt/${oid}${state.currentReceipt?.is_reprint ? '?reprint=1' : ''}`),
        api('/api/customers'),
        loadRouteData(),
        refreshTodaySummary(),
        refreshDailyActivity(),
      ]);
      if (custRes.success && Array.isArray(custRes.customers)) state.customers = custRes.customers;
      if (recRes.success) {
        state.currentReceipt = { ...recRes.receipt, is_reprint: Boolean(state.currentReceipt?.is_reprint) };
      }
      state.activeModal = 'receipt';
      renderApp();
      if (actionMode === 'select_and_print' && recRes.success) {
        setTimeout(() => printCurrentReceipt({ isReprint: Boolean(state.currentReceipt?.is_reprint) }), 200);
      }
      return;
    }

    state.paymentMethod = 'credit';
    state.selectedKhataCustomerId = cust.id;
    state.customerName = cust.full_name;
    state.customerPhone = cust.phone || '';
    state.activeModal = null;
    renderApp();

    if (actionMode === 'select_and_print' && state.cart.length > 0) {
      await window.submitOrder({ forcePrintAfterOrder: true });
    }
  };

  window.submitQuickKhataCustomer = async function (e) {
    if (e && e.preventDefault) e.preventDefault();
    const f = e.target;
    const full_name = f.full_name.value.trim();
    const phone = f.phone ? f.phone.value.trim() : '';
    const actionMode = f.dataset.submitAction || 'select_and_print';
    if (!full_name) {
      alert('Customer ka naam likhna zaroori hai');
      return;
    }
    const res = await api('/api/customers', {
      method: 'POST',
      body: JSON.stringify({
        full_name,
        phone,
        customer_type: 'credit',
        opening_balance: 0,
      }),
    });
    if (!res.success || !res.customer) {
      alert(res.error || 'Customer save nahi ho saka');
      return;
    }
    const custRes = await api('/api/customers');
    if (custRes.success && Array.isArray(custRes.customers)) {
      state.customers = custRes.customers;
    } else if (!state.customers.some((c) => Number(c.id) === Number(res.customer.id))) {
      state.customers.unshift(res.customer);
    }
    await window.selectKhataCustomerForFlow(res.customer.id, actionMode);
  };

  window.holdCurrentOrder = async function () {
    if (state.cart.length === 0) return alert('Cart is empty.');
    const res = await api('/api/pos/hold', {
      method: 'POST',
      body: JSON.stringify({
        orderType: state.orderType,
        selectedTable: state.selectedTable,
        customerName: state.customerName,
        customerPhone: state.customerPhone,
        cart: state.cart,
        discount: state.discount,
      }),
    });
    if (res.success) {
      state.cart = [];
      state.discount = 0;
      const heldRes = await api('/api/pos/held');
      if (heldRes.success) state.heldOrders = heldRes.held_orders || [];
      renderApp();
    }
  };

  window.resumeHeldOrder = async function (holdId) {
    const h = state.heldOrders.find((x) => x.id === holdId);
    if (!h) return;
    state.cart = h.cart || [];
    state.orderType = h.orderType || 'dine_in';
    state.selectedTable = h.selectedTable || '1';
    state.customerName = h.customerName || 'Walk-in Customer';
    state.customerPhone = h.customerPhone || '';
    state.discount = h.discount || 0;
    await api(`/api/pos/held/${holdId}`, { method: 'DELETE' });
    const heldRes = await api('/api/pos/held');
    if (heldRes.success) state.heldOrders = heldRes.held_orders || [];
    state.activeModal = null;
    renderApp();
  };

  function normalizeWhatsAppPhone(raw) {
    let digits = String(raw || '').replace(/\D/g, '');
    if (!digits) return '';
    if (digits.startsWith('00')) digits = digits.slice(2);
    if (digits.startsWith('0')) digits = '92' + digits.slice(1);
    else if (digits.length === 10 && digits.startsWith('3')) digits = '92' + digits;
    return digits;
  }

  function buildOrderWhatsAppText(orderObj, includePrices = false) {
    if (!orderObj) return '';
    const brand = state.settings?.menu_brand_name || 'GARAGEM HAM BURGER';
    const inv = orderObj.invoice_number || `#${orderObj.id || ''}`;
    const rawType = String(orderObj.order_type || 'dine_in').toLowerCase();
    const typeLabel = rawType === 'delivery' ? 'DELIVERY' : rawType === 'takeaway' ? 'TAKEAWAY' : 'DINE IN';

    const lines = [`*${brand} — NEW ORDER*`, `Order: *${inv}*`];
    if (rawType === 'dine_in') {
      const guests = Math.max(1, parseInt(orderObj.guest_count, 10) || 1);
      lines.push(`Type: ${typeLabel} | Table: ${orderObj.table_number || 'Counter'} (Guests: ${guests})`);
    } else if (rawType === 'delivery') {
      lines.push(`Type: ${typeLabel}`);
      if (orderObj.customer_name && orderObj.customer_name !== 'Walk-in Customer') {
        lines.push(`Customer: ${orderObj.customer_name}`);
      }
      if (orderObj.customer_phone) lines.push(`Phone: ${orderObj.customer_phone}`);
      if (orderObj.delivery_address) lines.push(`Address: ${orderObj.delivery_address}`);
    } else {
      lines.push(`Type: ${typeLabel}`);
      if (orderObj.customer_name && orderObj.customer_name !== 'Walk-in Customer') {
        lines.push(`Customer: ${orderObj.customer_name}`);
      }
    }

    lines.push('', '*Order List:*');
    const items = Array.isArray(orderObj.items) ? orderObj.items : [];
    items.forEach((it, idx) => {
      const q = it.quantity ?? it.qty ?? 1;
      const nm = it.product_name || it.name || 'Item';
      const sz = it.product_name && it.size && !['Deal', 'Single', 'Regular'].includes(it.size) ? ` [${it.size}]` : '';
      const priceSuffix = includePrices && (it.subtotal !== undefined || it.total !== undefined)
        ? ` — ${typeof it.total === 'string' ? it.total : formatPKR(it.subtotal)}`
        : '';
      lines.push(`${idx + 1}. ${q}x ${nm}${sz}${priceSuffix}`);
      if (Array.isArray(it.deal_components) && it.deal_components.length > 0) {
        lines.push(`   • ${it.deal_components.join(', ')}`);
      }
      if (it.special_instructions) {
        lines.push(`   (Note: ${it.special_instructions})`);
      }
    });

    if (includePrices && (orderObj.grand_total !== undefined && orderObj.grand_total !== null)) {
      lines.push('', `*Total: ${typeof orderObj.grand_total === 'string' ? orderObj.grand_total : formatPKR(orderObj.grand_total)}*`);
    }

    return lines.join('\n');
  }

  function buildWhatsAppOrderUrl(orderObj, overrideNumber = null) {
    const targetDigits = normalizeWhatsAppPhone(overrideNumber || state.settings?.whatsapp_number);
    if (!targetDigits) return '';
    const msg = buildOrderWhatsAppText(orderObj, Boolean(state.settings?.whatsapp_include_prices));
    return `https://wa.me/${targetDigits}?text=${encodeURIComponent(msg)}`;
  }

  window.normalizeWhatsAppPhone = normalizeWhatsAppPhone;
  window.buildOrderWhatsAppText = buildOrderWhatsAppText;

  window.saveWhatsAppSettings = async function (e) {
    e.preventDefault();
    const f = e.target;
    const rawNum = f.whatsapp_number.value.trim();
    const res = await api('/api/settings/whatsapp', {
      method: 'PUT',
      body: JSON.stringify({
        whatsapp_number: rawNum,
        whatsapp_auto_send: f.whatsapp_auto_send.checked,
        whatsapp_include_prices: f.whatsapp_include_prices.checked,
      }),
    });
    if (res.success && res.settings) {
      state.settings = res.settings;
      state.whatsappSavedMsg = rawNum
        ? `Saved! Orders will send to ${rawNum} (wa.me/${normalizeWhatsAppPhone(rawNum)})`
        : 'WhatsApp number cleared.';
      renderApp();
    } else {
      alert(res.error || 'Failed to save WhatsApp number');
    }
  };

  window.sendOrderWhatsAppById = async function (orderId = null, overrideNum = '') {
    let orderObj = null;
    if (orderId) {
      const pool = [
        ...(state.recentOrders || []),
        ...(state.dailyActivity?.delivery?.orders || []),
        ...(state.dailyActivity?.dine_in?.orders || []),
        ...(state.dailyActivity?.takeaway?.orders || []),
        ...(state.periodRecords?.records?.orders || []),
      ];
      orderObj = pool.find((o) => Number(o.id) === Number(orderId)) || null;
      if (!orderObj) {
        const res = await api(`/api/pos/orders/${orderId}`);
        if (res.success && res.order) orderObj = res.order;
      }
    } else if (state.lastSubmittedOrder) {
      orderObj = state.lastSubmittedOrder;
    } else if (state.currentReceipt) {
      orderObj = state.currentReceipt;
    }

    if (!orderObj) {
      alert('Order details not found.');
      return;
    }

    const phoneInput = overrideNum || state.settings?.whatsapp_number;
    const digits = normalizeWhatsAppPhone(phoneInput);
    if (!digits) {
      alert('Pehle sidebar mein "WhatsApp Orders" khol kar apna WhatsApp number save karein.');
      await navigateTo('whatsapp');
      return;
    }

    const url = buildWhatsAppOrderUrl(orderObj, phoneInput);
    window.open(url, '_blank');
  };

  window.submitOrder = async function (opts = {}) {
    if (state.orderSubmitting) return;
    if (state.cart.length === 0) {
      alert('Cart is empty! Pehle menu card par click kar ke "Add to Cart" karein (ya pichli raseed ke liye "Open Last Receipt" par click karein).');
      return;
    }
    if (state.paymentMethod === 'credit' && !state.selectedKhataCustomerId) {
      const typedName = String(state.customerName || '').trim();
      const matched = typedName && typedName !== 'Walk-in Customer'
        ? (state.customers || []).find((c) => String(c.full_name || '').trim().toLowerCase() === typedName.toLowerCase() || (state.customerPhone && c.phone === state.customerPhone))
        : null;
      if (matched) {
        state.selectedKhataCustomerId = matched.id;
      } else {
        await window.openKhataCustomerPicker('pos', null);
        return;
      }
    }
    state.orderSubmitting = true;
    renderApp();

    const hasWaNumber = Boolean(normalizeWhatsAppPhone(state.settings?.whatsapp_number));
    const shouldAutoWa = hasWaNumber && state.settings?.whatsapp_auto_send !== false;
    // Open window synchronously inside click handler so browser popup blocker allows WhatsApp handoff after API call
    let waWin = null;
    if (shouldAutoWa) {
      waWin = window.open('', '_blank');
    }

    const payload = {
      order_type: state.orderType,
      table_id: state.orderType === 'dine_in' ? state.selectedTable : null,
      guest_count: state.orderType === 'dine_in' ? Math.max(1, parseInt(state.guestCount, 10) || 1) : 1,
      customer_id: state.paymentMethod === 'credit' ? state.selectedKhataCustomerId : null,
      customer_name: state.customerName || 'Walk-in Customer',
      customer_phone: state.customerPhone || '',
      delivery_address: state.orderType === 'delivery' ? state.deliveryAddress : null,
      delivery_charges: state.orderType === 'delivery' ? getEffectiveDeliveryFee() : 0,
      payment_method: state.paymentMethod,
      discount: Number(state.discount) || 0,
      amount_paid: state.amountPaid !== '' ? Number(state.amountPaid) : undefined,
      idempotency_key: `ORD-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      items: state.cart.map((it) => ({
        product_id: it.product_id,
        product_name: it.product_name,
        size: it.size,
        quantity: it.quantity,
        unit_price: it.unit_price,
        subtotal: it.subtotal,
        special_instructions: it.special_instructions || '',
      })),
    };

    try {
      const res = await api('/api/pos/orders', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (res.success) {
        state.lastSubmittedOrder = res.order || null;
        state.lastPrintStatus = null;
        state.cart = [];
        state.discount = 0;
        state.deliveryCharges = null;
        state.amountPaid = '';
        state.guestCount = 1;
        state.selectedKhataCustomerId = null;
        await Promise.all([
          loadRouteData(),
          refreshTodaySummary(),
          refreshDailyActivity(),
          api('/api/tables').then((r) => { if (r.success) state.tables = r.tables; }),
          api('/api/customers').then((r) => { if (r.success && Array.isArray(r.customers)) state.customers = r.customers; }),
        ]);

        if (shouldAutoWa && res.order) {
          const waUrl = buildWhatsAppOrderUrl(res.order);
          if (waUrl) {
            if (waWin && !waWin.closed) {
              waWin.location.href = waUrl;
            } else {
              window.open(waUrl, '_blank');
            }
          }
        } else if (waWin && !waWin.closed) {
          waWin.close();
        }

        const receiptRes = await api(`/api/pos/receipt/${res.order.id}`);
        if (receiptRes.success) {
          state.currentReceipt = { ...receiptRes.receipt, is_reprint: false };
          state.activeReceiptUseDraft = false;
          // Always show the receipt modal when completing an order via "Complete Order & Print"
          state.activeModal = 'receipt';
        }
        renderApp();
        const shouldAutoPrint = Boolean(state.settings?.auto_print_after_order || opts.forcePrintAfterOrder);
        if (receiptRes.success && shouldAutoPrint) {
          setTimeout(() => printCurrentReceipt({ isReprint: false, autoTriggered: true }), 260);
        }
      } else {
        if (waWin && !waWin.closed) waWin.close();
        alert('Order failed: ' + (res.error || 'Server error'));
      }
    } finally {
      state.orderSubmitting = false;
      renderApp();
    }
  };

  window.openReceiptByOrderId = async function (orderId, isReprint = false) {
    state.lastPrintStatus = null;
    state.exactPdfMsg = '';
    const receiptRes = await api(`/api/pos/receipt/${orderId}${isReprint ? '?reprint=1' : ''}`);
    if (receiptRes.success) {
      state.currentReceipt = { ...receiptRes.receipt, is_reprint: Boolean(isReprint) };
      state.activeReceiptUseDraft = false;
      state.activeModal = 'receipt';
      renderApp();
    }
  };

  window.changeOrderPaymentMethod = async function (orderId, nextMethod) {
    const id = Number(orderId);
    if (!id || !nextMethod) return;
    if (String(nextMethod).toLowerCase() === 'credit') {
      await window.openKhataCustomerPicker('receipt_order', id);
      return;
    }
    const res = await api(`/api/pos/orders/${id}/payment`, {
      method: 'PUT',
      body: JSON.stringify({ payment_method: nextMethod }),
    });
    if (!res.success) {
      alert(res.error || 'Failed to update payment method');
      renderApp();
      return;
    }
    if (res.order && Array.isArray(state.recentOrders)) {
      state.recentOrders = state.recentOrders.map((o) => (Number(o.id) === id ? res.order : o));
    }
    if (state.currentReceipt && Number(state.currentReceipt.order_id) === id) {
      const recRes = await api(`/api/pos/receipt/${id}${state.currentReceipt.is_reprint ? '?reprint=1' : ''}`);
      if (recRes.success) {
        state.currentReceipt = { ...recRes.receipt, is_reprint: Boolean(state.currentReceipt.is_reprint) };
      }
    }
    await Promise.all([
      loadRouteData(),
      refreshTodaySummary(),
      refreshDailyActivity(),
      api('/api/customers').then((r) => { if (r.success && Array.isArray(r.customers)) state.customers = r.customers; }),
    ]);
    renderApp();
  };

  function renderOrderPaymentSelect(order) {
    const pm = String(order.payment_method || 'cash').toLowerCase();
    const disabled = order.order_status === 'cancelled' || order.payment_status === 'refunded';
    const opts = [
      ['cash', '💵 Cash'],
      ['jazzcash', '📱 JazzCash'],
      ['easypaisa', '📱 EasyPaisa'],
      ['card', '💳 Card'],
      ['online', '🌐 Online'],
      ['credit', '📝 Khata'],
    ];
    return `
      <select class="form-control" style="padding: 3px 6px; height: auto; min-width: 108px; font-size: 11.5px; font-weight: 700;"
        ${disabled ? 'disabled' : ''} onchange="changeOrderPaymentMethod(${order.id}, this.value)">
        ${opts.map(([k, lbl]) => `<option value="${k}" ${pm === k ? 'selected' : ''}>${lbl}</option>`).join('')}
      </select>
    `;
  }

  window.openCancelOrderModal = async function (orderId) {
    const id = Number(orderId);
    if (!id) return;
    let order =
      (state.recentOrders || []).find((o) => Number(o.id) === id) ||
      (state.dashboardData?.recent_orders || []).find((o) => Number(o.id) === id) ||
      (state.dailyActivity?.delivery?.orders || []).find((o) => Number(o.id) === id) ||
      (state.dailyActivity?.dine_in?.orders || []).find((o) => Number(o.id) === id) ||
      (state.dailyActivity?.takeaway?.orders || []).find((o) => Number(o.id) === id) ||
      (state.periodRecords?.lists?.orders || []).find((o) => Number(o.id) === id) ||
      null;

    if (!order) {
      const orderRes = await api(`/api/pos/orders/${id}`);
      if (orderRes.success && orderRes.order) order = orderRes.order;
    }
    if (!order) {
      alert('Order record not found');
      return;
    }
    if (order.order_status === 'cancelled') {
      alert(`Invoice #${order.invoice_number} pehle se cancelled hai.`);
      return;
    }

    state.cancellingOrder = order;
    state.cancelOrderReason = 'Customer Cancelled';
    state.cancelRestoreStock = true;
    state.cancelErrorMsg = '';
    state.activeModal = 'cancel_order_modal';
    renderApp();
  };

  window.refundOrder = window.openCancelOrderModal;
  window.cancelOrderById = window.openCancelOrderModal;

  window.confirmCancelOrder = async function (e) {
    if (e && e.preventDefault) e.preventDefault();
    const order = state.cancellingOrder;
    if (!order) return;
    const reason = String(state.cancelOrderReason || 'Cancelled by Staff').trim() || 'Cancelled by Staff';
    state.cancelErrorMsg = '';
    const res = await api(`/api/pos/orders/${order.id}/cancel`, {
      method: 'POST',
      body: JSON.stringify({
        reason,
        restore_stock: Boolean(state.cancelRestoreStock),
      }),
    });
    if (res.success) {
      state.cancellingOrder = null;
      state.currentReceipt = null;
      state.activeModal = null;
      await Promise.all([loadRouteData(), refreshDayOverview(), loadRecentOrders(state.invoicesScope || 'today')]);
      renderApp();
    } else {
      state.cancelErrorMsg = res.error || 'Failed to cancel order';
      renderApp();
    }
  };

  /**
   * Apply a body print-scope class, trigger desktop/browser printing, and only
   * restore normal UI styles after the print dialog/job actually completes.
   */
  function triggerScopedPrint(bodyClass, onAfterCleanup, printPayload) {
    if (typeof window.__activePrintCleanup === 'function') {
      try { window.__activePrintCleanup(); } catch {}
    }
    document.body.classList.add(bodyClass);
    let cleanedUp = false;
    const mql = window.matchMedia ? window.matchMedia('print') : null;
    const onMqlChange = (e) => {
      if (!e.matches) cleanup();
    };
    const onUserInteractAfterPrint = () => {
      if (mql && mql.matches) return;
      cleanup();
    };
    const cleanup = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      if (window.__activePrintCleanup === cleanup) window.__activePrintCleanup = null;
      document.body.classList.remove(bodyClass);
      if (typeof onAfterCleanup === 'function') onAfterCleanup();
      window.removeEventListener('afterprint', cleanup);
      window.removeEventListener('pointerdown', onUserInteractAfterPrint);
      window.removeEventListener('keydown', onUserInteractAfterPrint);
      if (mql && mql.removeEventListener) mql.removeEventListener('change', onMqlChange);
    };
    window.__activePrintCleanup = cleanup;
    window.addEventListener('afterprint', cleanup);
    if (mql && mql.addEventListener) mql.addEventListener('change', onMqlChange);

    if (window.desktopAPI && window.desktopAPI.printReceipt) {
      Promise.resolve(window.desktopAPI.printReceipt(printPayload)).finally(() => {
        setTimeout(cleanup, 250);
      });
    } else {
      window.print();
      window.addEventListener('pointerdown', onUserInteractAfterPrint, { once: true });
      window.addEventListener('keydown', onUserInteractAfterPrint, { once: true });
    }
  }

  function computeExactReceiptHeightMm(cfg) {
    const receiptEl = document.getElementById('printable-receipt');
    if (!receiptEl) return null;
    if (cfg.copies === 1 && receiptEl.scrollHeight > 0) {
      const baseMm = Math.ceil((receiptEl.scrollHeight * 25.4) / 96);
      return Math.max(50, Math.ceil(baseMm * 1.12) + 8);
    }
    const copyEl = receiptEl.querySelector('.receipt-copy-block') || receiptEl;
    if (copyEl && copyEl.scrollHeight > 0) {
      const contentMm = Math.ceil((copyEl.scrollHeight * 25.4) / 96);
      const paddingMm = cfg.marginMm + cfg.bottomPadMm;
      return Math.max(50, Math.ceil(contentMm * 1.12) + paddingMm + 8);
    }
    return null;
  }

  function collectReceiptCssText() {
    let cssText = '';
    for (const sheet of Array.from(document.styleSheets)) {
      try {
        for (const rule of Array.from(sheet.cssRules || [])) {
          if (rule.type === CSSRule.STYLE_RULE && /receipt|\.compact-mode/.test(rule.selectorText || '')) {
            cssText += rule.cssText + '\n';
          }
        }
      } catch (e) {}
    }
    return cssText;
  }

  async function generateExactReceiptPdfBlob(cfg) {
    const el = document.getElementById('printable-receipt');
    if (!el) throw new Error('Receipt preview element not found');
    const clone = el.cloneNode(true);
    const imgs = Array.from(clone.querySelectorAll('img'));
    for (const img of imgs) {
      const src = img.getAttribute('src');
      if (src && !src.startsWith('data:')) {
        try {
          const resp = await fetch(src);
          const blob = await resp.blob();
          const dataUrl = await new Promise((resolve, reject) => {
            const fr = new FileReader();
            fr.onload = () => resolve(fr.result);
            fr.onerror = () => reject(new Error('Image encode failed'));
            fr.readAsDataURL(blob);
          });
          img.setAttribute('src', dataUrl);
        } catch (e) {
          img.removeAttribute('src');
        }
      }
    }

    const rect = el.getBoundingClientRect();
    const wPx = Math.max(180, Math.ceil(el.offsetWidth || rect.width || 220));
    const hPx = Math.max(120, Math.ceil(el.scrollHeight || rect.height || 320));
    const widthMm = +(cfg.numericWidthMm || (wPx * 25.4) / 96).toFixed(1);
    const heightMm = +((hPx * 25.4) / 96).toFixed(1);

    const serializedHtml = new XMLSerializer().serializeToString(clone);
    const cssText = collectReceiptCssText();
    const svgStr = `<svg xmlns="http://www.w3.org/2000/svg" width="${wPx}" height="${hPx}"><foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml" style="margin:0;padding:0;background:#ffffff;"><style>*{box-sizing:border-box;} body,div{margin:0;} ${cssText} #printable-receipt{box-shadow:none !important; border:none !important; margin:0 !important;}</style>${serializedHtml}</div></foreignObject></svg>`;
    const svgUrl = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr);

    const loadedImg = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('SVG rasterization failed'));
      i.src = svgUrl;
    });

    const scale = 3;
    const canvas = document.createElement('canvas');
    canvas.width = wPx * scale;
    canvas.height = hPx * scale;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(scale, scale);
    ctx.drawImage(loadedImg, 0, 0);

    const jpegB64 = canvas.toDataURL('image/jpeg', 0.96).split(',')[1];
    const binStr = atob(jpegB64);
    const imgBytes = new Uint8Array(binStr.length);
    for (let k = 0; k < binStr.length; k += 1) imgBytes[k] = binStr.charCodeAt(k);

    const wPt = +((widthMm * 72) / 25.4).toFixed(2);
    const hPt = +((heightMm * 72) / 25.4).toFixed(2);

    const te = new TextEncoder();
    const parts = [];
    const offsets = [0];
    let byteLen = 0;
    const pushStr = (s) => { const u = te.encode(s); parts.push(u); byteLen += u.length; };
    const pushBytes = (u) => { parts.push(u); byteLen += u.length; };
    const startObj = (n) => { offsets[n] = byteLen; pushStr(`${n} 0 obj\n`); };

    pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');
    startObj(1); pushStr('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
    startObj(2); pushStr('<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
    startObj(3); pushStr(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${wPt} ${hPt}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`);
    startObj(4); pushStr(`<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${imgBytes.length} >>\nstream\n`);
    pushBytes(imgBytes);
    pushStr('\nendstream\nendobj\n');
    const contentStream = `q\n${wPt} 0 0 ${hPt} 0 0 cm\n/Im0 Do\nQ\n`;
    startObj(5); pushStr(`<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`);
    const xrefPos = byteLen;
    pushStr('xref\n0 6\n0000000000 65535 f \n');
    for (let idx = 1; idx <= 5; idx += 1) {
      pushStr(`${String(offsets[idx]).padStart(10, '0')} 00000 n \n`);
    }
    pushStr(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`);

    const totalLen = parts.reduce((sum, p) => sum + p.length, 0);
    const outArr = new Uint8Array(totalLen);
    let ptr = 0;
    for (const p of parts) { outArr.set(p, ptr); ptr += p.length; }

    return { blob: new Blob([outArr], { type: 'application/pdf' }), widthMm, heightMm };
  }

  window.downloadExactReceiptPdf = async function () {
    const cfg = getPrinterConfig(
      state.activeReceiptUseDraft && state.printerDraft ? state.printerDraft : state.settings
    );
    const inv = String(state.currentReceipt?.invoice_number || 'Receipt').replace(/[^a-zA-Z0-9_-]/g, '_');

    // Electron Desktop App native vector exact-size PDF path
    if (window.desktopAPI && typeof window.desktopAPI.saveReceiptPdf === 'function') {
      let pageStyleEl = document.getElementById('dynamic-print-page-style');
      if (!pageStyleEl) {
        pageStyleEl = document.createElement('style');
        pageStyleEl.id = 'dynamic-print-page-style';
        document.head.appendChild(pageStyleEl);
      }
      const exactHeightMm = computeExactReceiptHeightMm(cfg);
      const pageSize = cfg.paperWidth === 'A4'
        ? 'A4 portrait'
        : exactHeightMm
          ? `${cfg.widthCss} ${exactHeightMm}mm`
          : `${cfg.widthCss} auto`;
      document.body.classList.remove('print-sheet-mode');
      document.body.classList.add('printing-receipt');
      pageStyleEl.textContent = `@media print { @page { size: ${pageSize}; margin: 0mm; } }`;
      try {
        await new Promise((r) => setTimeout(r, 60));
        const res = await window.desktopAPI.saveReceiptPdf({ invoiceNumber: inv, openAfterSave: true });
        if (res?.success) {
          state.exactPdfMsg = `Saved exact PDF (${cfg.paperWidth === 'A4' ? 'A4' : cfg.widthCss + ' × ' + (exactHeightMm || 'Auto') + 'mm'}): ${res.filePath}`;
          renderApp();
          return;
        }
      } finally {
        document.body.classList.remove('printing-receipt', 'print-sheet-mode');
        pageStyleEl.textContent = '';
      }
    }

    // Browser client-side exact millimeter PDF export (zero A4 blank space!)
    try {
      const { blob, widthMm, heightMm } = await generateExactReceiptPdfBlob(cfg);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Garagem_${inv}_${widthMm}x${Math.round(heightMm)}mm.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      state.exactPdfMsg = `Exact PDF ready: ${widthMm}mm × ${heightMm}mm (Jitna order utna exact page!)`;
      renderApp();
    } catch (err) {
      alert(`Exact PDF export error: ${err?.message || err}`);
    }
  };

  async function rasterizeReceiptElementForEscPos(cfg) {
    const el = document.getElementById('printable-receipt');
    if (!el) throw new Error('Receipt preview element not found');
    const clone = el.cloneNode(true);
    const rect = el.getBoundingClientRect();
    const wPx = Math.max(180, Math.ceil(el.offsetWidth || rect.width || 182));
    const hPx = Math.max(100, Math.ceil(el.scrollHeight || rect.height || 300));
    const targetDotsWidth = cfg.numericWidthMm >= 72 ? 576 : 384;
    const targetDotsHeight = Math.max(64, Math.round((hPx / wPx) * targetDotsWidth));

    const serializedHtml = new XMLSerializer().serializeToString(clone);
    const cssText = collectReceiptCssText();
    const svgStr = `<svg xmlns="http://www.w3.org/2000/svg" width="${wPx}" height="${hPx}"><foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml" style="margin:0;padding:0;background:#ffffff;color:#000000;"><style>*{box-sizing:border-box;color:#000000 !important;} body,div{margin:0;} ${cssText} #printable-receipt{box-shadow:none !important;border:none !important;margin:0 !important;width:${wPx}px !important;max-width:${wPx}px !important;}</style>${serializedHtml}</div></foreignObject></svg>`;
    const svgUrl = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr);

    const loadedImg = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Receipt rasterization failed'));
      i.src = svgUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = targetDotsWidth;
    canvas.height = targetDotsHeight;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetDotsWidth, targetDotsHeight);
    ctx.drawImage(loadedImg, 0, 0, targetDotsWidth, targetDotsHeight);

    const rgba = ctx.getImageData(0, 0, targetDotsWidth, targetDotsHeight).data;
    let bin = '';
    for (let i = 0; i < rgba.length; i += 1) bin += String.fromCharCode(rgba[i]);
    return {
      rasterRgbaBase64: btoa(bin),
      rasterWidthPx: targetDotsWidth,
      rasterHeightPx: targetDotsHeight,
    };
  }

  function buildLocalStandaloneReceiptHtml(r, cfg) {
    const receiptHtml = renderReceiptPaperHtml(r, cfg, { elementId: 'printable-receipt-standalone' });
    const cssText = collectReceiptCssText();
    return `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>@page{size:${cfg.numericWidthMm}mm auto;margin:0mm;}*{box-sizing:border-box;color:#000000 !important;}html,body{margin:0;padding:0;background:#ffffff;width:${cfg.numericWidthMm}mm;}${cssText}#printable-receipt-standalone{border:none !important;box-shadow:none !important;margin:0 auto !important;width:${cfg.printableWidthMm}mm !important;max-width:${cfg.printableWidthMm}mm !important;}</style></head><body>${receiptHtml}</body></html>`;
  }

  window.printCurrentReceipt = async function (opts = {}) {
    if (state.printSubmitting) return;
    const r = state.currentReceipt;
    if (!r) return;

    const cfg = getPrinterConfig(
      state.activeReceiptUseDraft && state.printerDraft ? state.printerDraft : state.settings
    );
    const isReprint = opts.isReprint !== undefined ? Boolean(opts.isReprint) : Boolean(r.is_reprint);
    state.printSubmitting = true;
    state.lastPrintStatus = { status: 'SUBMITTING', message: 'Preparing receipt & checking printer...' };
    renderApp();

    let jobId = null;
    try {
      const clientReqId = `PR-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      let prepRes = null;

      if (r.order_id > 0 && state.token) {
        prepRes = await api(`/api/print/receipt/${r.order_id}`, {
          method: 'POST',
          body: JSON.stringify({
            is_reprint: isReprint,
            client_request_id: clientReqId,
            language_mode: cfg.receiptLanguageMode,
          }),
        });
        if (!prepRes.success) {
          state.lastPrintStatus = {
            status: prepRes.code || 'BLOCKED',
            message: prepRes.error || 'Duplicate or invalid print request blocked.',
          };
          renderApp();
          return;
        }
        jobId = prepRes.job?.print_job_id || null;
        if (jobId) r.print_job_id = jobId;
      } else if (r.is_test && state.token) {
        prepRes = await api('/api/print/test', {
          method: 'POST',
          body: JSON.stringify({ printer_name: cfg.printerName, print_method: cfg.printMethod }),
        });
        if (prepRes.success && prepRes.job) {
          jobId = prepRes.job.print_job_id;
          r.print_job_id = jobId;
        }
      }

      const standaloneHtml = prepRes?.standalone_html || buildLocalStandaloneReceiptHtml(r, cfg);
      const escposBase64 = prepRes?.escpos_base64 || '';

      // 1. Electron Desktop App Path (Verified printer availability check + Silent Thermal Printing)
      if (window.desktopAPI && typeof window.desktopAPI.printReceipt === 'function') {
        let ipcRes;
        if ((cfg.printMethod === 'escpos_raw' || cfg.printMethod === 'escpos_raster') && typeof window.desktopAPI.printRawEscPos === 'function') {
          if (cfg.printMethod === 'escpos_raster') {
            const raster = await rasterizeReceiptElementForEscPos(cfg);
            ipcRes = await window.desktopAPI.printRawEscPos({
              deviceName: cfg.printerName,
              ...raster,
              docName: `Garagem #${r.invoice_number}`,
              settings: state.settings,
            });
          } else {
            ipcRes = await window.desktopAPI.printRawEscPos({
              deviceName: cfg.printerName,
              escposBase64,
              docName: `Garagem #${r.invoice_number}`,
            });
          }
        } else {
          ipcRes = await window.desktopAPI.printReceipt({
            standaloneHtml,
            deviceName: cfg.printerName,
            silent: Boolean(cfg.printerName && cfg.printerName !== 'Default Thermal Receipt Printer'),
            paperWidthMm: cfg.numericWidthMm,
            bottomFeedMm: cfg.bottomPadMm,
            copies: cfg.copies,
            receipt: r,
          });
        }

        const finalStatus = ipcRes?.status || (ipcRes?.success ? 'SUBMITTED_TO_PRINTER' : 'FAILED');
        const finalMsg = ipcRes?.message || ipcRes?.error || 'Completed';
        state.lastPrintStatus = { status: finalStatus, message: finalMsg, jobId };
        if (jobId && state.token) {
          await api(`/api/print/jobs/${jobId}/status`, {
            method: 'PUT',
            body: JSON.stringify({ status: finalStatus, message: finalMsg }),
          });
        }
        renderApp();
        return;
      }

      // 2. Browser Mode: Backend RAW ESC/POS Dispatch when selected printer is a physical ESC/POS printer
      if (cfg.printMethod !== 'windows_driver' && r.order_id > 0 && state.token && cfg.printerName && !/microsoft print to pdf/i.test(cfg.printerName)) {
        const extra = cfg.printMethod === 'escpos_raster' ? await rasterizeReceiptElementForEscPos(cfg) : {};
        const rawRes = await api(`/api/print/receipt/${r.order_id}`, {
          method: 'POST',
          body: JSON.stringify({
            is_reprint: isReprint,
            client_request_id: `${clientReqId}-RAW`,
            dispatch_raw_backend: true,
            language_mode: cfg.receiptLanguageMode,
            ...extra,
          }),
        });
        state.lastPrintStatus = {
          status: rawRes.status || (rawRes.success ? 'SUBMITTED_TO_PRINTER' : 'FAILED'),
          message: rawRes.message || rawRes.error || 'Printer dispatch completed.',
          jobId: rawRes.job?.print_job_id || jobId,
        };
        renderApp();
        return;
      }

      // 3. Browser Scoped Print Dialog Fallback (honest STATUS_UNKNOWN until user completes OS dialog)
      let pageStyleEl = document.getElementById('dynamic-print-page-style');
      if (!pageStyleEl) {
        pageStyleEl = document.createElement('style');
        pageStyleEl.id = 'dynamic-print-page-style';
        document.head.appendChild(pageStyleEl);
      }
      const useSheetSafeMode = cfg.paperWidth !== 'A4' && cfg.pageMode === 'sheet';
      let pageSize = cfg.paperWidth === 'A4' ? 'A4 portrait' : 'auto';
      if (cfg.paperWidth !== 'A4' && !useSheetSafeMode) {
        pageSize = `${cfg.widthCss} auto`;
        if (cfg.autoFitHeight) {
          const exactHeightMm = computeExactReceiptHeightMm(cfg);
          if (exactHeightMm) pageSize = `${cfg.widthCss} ${exactHeightMm}mm`;
        }
      }
      document.body.classList.toggle('print-sheet-mode', useSheetSafeMode);
      pageStyleEl.textContent = `@media print { @page { size: ${pageSize}; margin: 0mm; } }`;

      triggerScopedPrint(
        'printing-receipt',
        async () => {
          document.body.classList.remove('print-sheet-mode');
          if (pageStyleEl) pageStyleEl.textContent = '';
          const msg = 'Browser print dialog closed (physical printer completion cannot be verified by browser).';
          state.lastPrintStatus = { status: 'STATUS_UNKNOWN', message: msg, jobId };
          if (jobId && state.token) {
            await api(`/api/print/jobs/${jobId}/status`, {
              method: 'PUT',
              body: JSON.stringify({ status: 'STATUS_UNKNOWN', message: msg }),
            });
          }
          renderApp();
        },
        r
      );
    } catch (err) {
      const msg = err?.message || 'Printing error';
      state.lastPrintStatus = { status: 'FAILED', message: msg, jobId };
      if (jobId && state.token) {
        await api(`/api/print/jobs/${jobId}/status`, {
          method: 'PUT',
          body: JSON.stringify({ status: 'FAILED', message: msg }),
        });
      }
      renderApp();
    } finally {
      state.printSubmitting = false;
    }
  };

  window.setReceiptPageMode = async function (mode) {
    const cleanMode = mode === 'sheet' ? 'sheet' : 'thermal_roll';
    if (!state.settings) state.settings = {};
    state.settings.printer_page_mode = cleanMode;
    if (state.printerDraft) {
      state.printerDraft.printer_page_mode = cleanMode;
    }
    state.exactPdfMsg = '';
    renderApp();
    if (state.token) {
      try {
        const res = await api('/api/settings/printer', {
          method: 'PUT',
          body: JSON.stringify({ printer_page_mode: cleanMode }),
        });
        if (res.success && res.settings) {
          state.settings = {
            ...res.settings,
            printer_page_mode: res.settings.printer_page_mode || cleanMode,
          };
          if (state.printerDraft) {
            state.printerDraft.printer_page_mode = state.settings.printer_page_mode;
          }
        }
      } catch (e) {}
    }
  };

  window.closeModal = function () {
    state.activeModal = null;
    state.pendingSizeProduct = null;
    state.currentReceipt = null;
    state.activeReceiptUseDraft = false;
    state.editingProduct = null;
    state.cancellingOrder = null;
    state.cancelErrorMsg = '';
    state.exactPdfMsg = '';
    state.lastPrintStatus = null;
    renderApp();
  };

  // ==========================================================================
  // ADMIN MENU MANAGEMENT HANDLERS
  // ==========================================================================
  window.openEditProductModal = function (productId = null, defaultCategoryId = null) {
    if (productId) {
      const p = state.products.find((x) => x.id === productId);
      if (!p) return;
      state.editingProduct = JSON.parse(JSON.stringify(p));
      state.editingDealComponents = (p.deal_components || []).map((dc) => ({ ...dc }));
    } else {
      const preselectId = defaultCategoryId
        ? Number(defaultCategoryId)
        : (state.adminCategoryFilter && state.adminCategoryFilter !== 'all' ? Number(state.adminCategoryFilter) : null);
      const matchedCat = preselectId ? state.categories.find((c) => Number(c.id) === preselectId) : null;
      const defaultCat = matchedCat || state.categories.find((c) => c.menu_source === 'garagem_ham_burger') || state.categories[0];
      state.editingProduct = {
        id: null,
        name: '',
        category_id: defaultCat ? defaultCat.id : 1,
        description: '',
        selling_price: '',
        is_deal: false,
        track_stock: false,
        linked_ingredient_id: null,
        needs_review: false,
        review_notes: '',
        sizes: [{ size_name: 'Regular', selling_price: '' }],
      };
      state.editingDealComponents = [];
    }
    state.activeModal = 'edit_product_modal';
    renderApp();
  };

  window.promptQuickCategoryInProductModal = async function () {
    const folderName = prompt('Naye Folder / Category ka naam likhein (maslan: Cold Drinks, Milkshakes, Water Bottles):');
    if (!folderName || !folderName.trim()) return;
    const res = await api('/api/categories', {
      method: 'POST',
      body: JSON.stringify({ name: folderName.trim(), icon: '📁' }),
    });
    if (res.success && res.category) {
      await refreshCatalogData();
      if (state.editingProduct) state.editingProduct.category_id = res.category.id;
      renderApp();
    } else {
      alert(res.error || 'Folder create nahi ho saka');
    }
  };

  window.addEditingSizeRow = function () {
    if (!state.editingProduct) return;
    if (!Array.isArray(state.editingProduct.sizes)) state.editingProduct.sizes = [];
    state.editingProduct.sizes.push({ size_name: '', selling_price: '' });
    renderApp();
  };

  window.removeEditingSizeRow = async function (idx, sizeId) {
    if (!state.editingProduct) return;
    if (sizeId && state.editingProduct.id) {
      await api(`/api/products/${state.editingProduct.id}/sizes/${sizeId}`, { method: 'DELETE' });
    }
    state.editingProduct.sizes.splice(idx, 1);
    renderApp();
  };

  window.addEditingDealCompRow = function () {
    state.editingDealComponents.push({ component_name: '', linked_product_id: '', size_name: 'Medium', quantity: 1 });
    renderApp();
  };

  window.removeEditingDealCompRow = function (idx) {
    state.editingDealComponents.splice(idx, 1);
    renderApp();
  };

  window.saveProductForm = async function (e) {
    e.preventDefault();
    const form = e.target;
    const isDeal = form.is_deal.checked;

    const sizesPayload = [];
    const sizeNameInputs = form.querySelectorAll('[data-size-name]');
    sizeNameInputs.forEach((inputEl) => {
      const idx = inputEl.getAttribute('data-size-name');
      const priceEl = form.querySelector(`[data-size-price="${idx}"]`);
      const idEl = form.querySelector(`[data-size-id="${idx}"]`);
      const sName = inputEl.value.trim();
      const sPriceRaw = priceEl ? priceEl.value.trim() : '';
      if (sName) {
        sizesPayload.push({
          id: idEl && idEl.value ? Number(idEl.value) : undefined,
          size_name: sName,
          selling_price: sPriceRaw === '' ? null : Number(sPriceRaw),
          needs_review: false,
        });
      }
    });

    const dealCompsPayload = [];
    if (isDeal) {
      const compInputs = form.querySelectorAll('[data-comp-name]');
      compInputs.forEach((inputEl) => {
        const idx = inputEl.getAttribute('data-comp-name');
        const prodSel = form.querySelector(`[data-comp-prod="${idx}"]`);
        const sizeSel = form.querySelector(`[data-comp-size="${idx}"]`);
        const qtyInp = form.querySelector(`[data-comp-qty="${idx}"]`);
        if (inputEl.value.trim()) {
          dealCompsPayload.push({
            component_name: inputEl.value.trim(),
            linked_product_id: prodSel && prodSel.value ? Number(prodSel.value) : null,
            size_name: sizeSel ? sizeSel.value.trim() : null,
            quantity: qtyInp ? Number(qtyInp.value) || 1 : 1,
          });
        }
      });
    }

    const payload = {
      name: form.name.value.trim(),
      category_id: Number(form.category_id.value),
      description: form.description.value.trim(),
      is_deal: isDeal,
      track_stock: form.track_stock.checked,
      linked_ingredient_id: form.linked_ingredient_id.value ? Number(form.linked_ingredient_id.value) : null,
      needs_review: form.needs_review.checked,
      review_notes: form.review_notes.value.trim() || null,
      sizes: sizesPayload,
      deal_components: isDeal ? dealCompsPayload : undefined,
      price_change_reason: 'Admin menu management edit',
    };

    if (sizesPayload.length === 1) {
      payload.selling_price = sizesPayload[0].selling_price;
      payload.size = sizesPayload[0].size_name;
    }

    const isNew = !state.editingProduct?.id;
    const res = await api(isNew ? '/api/products' : `/api/products/${state.editingProduct.id}`, {
      method: isNew ? 'POST' : 'PUT',
      body: JSON.stringify(payload),
    });

    if (res.success) {
      state.activeModal = null;
      state.editingProduct = null;
      if (isNew && payload.category_id) {
        state.adminCategoryFilter = String(payload.category_id);
        if (state.route === 'pos') state.activeCategory = Number(payload.category_id);
      }
      await refreshCatalogData();
      const histRes = await api('/api/price-history');
      if (histRes.success) state.priceHistory = histRes.history || [];
      renderApp();
    } else {
      alert(res.error || 'Failed to save product');
    }
  };

  window.toggleProductActive = async function (productId, currentActive) {
    const res = await api(`/api/products/${productId}`, {
      method: 'PUT',
      body: JSON.stringify({ is_active: !currentActive }),
    });
    if (res.success) {
      await refreshCatalogData();
      renderApp();
    }
  };

  window.openRemoveMenuItemModal = function () {
    state.removeMenuSearch = '';
    state.removeMenuCategory = state.route === 'pos'
      ? String(state.activeCategory || 'all')
      : String(state.adminCategoryFilter || 'all');
    state.activeModal = 'remove_menu_item_modal';
    renderApp();
  };

  window.deleteProductPermanently = async function (productId, closeModalAfter = false) {
    const prod = state.products.find((p) => Number(p.id) === Number(productId));
    const label = prod ? prod.name : `#${productId}`;
    if (!confirm(`Kya aap "${label}" ko Garagem Menu se hamesha ke liye delete (khatam) karna chahte hain?\n\n(Purane bills aur records safe rahein ge.)`)) {
      return;
    }
    const res = await api(`/api/products/${productId}?permanent=true`, { method: 'DELETE' });
    if (res.success) {
      state.cart = (state.cart || []).filter((c) => Number(c.product_id) !== Number(productId));
      await refreshCatalogData();
      if (closeModalAfter) {
        state.activeModal = null;
        state.editingProduct = null;
      }
      renderApp();
    } else {
      alert(res.error || 'Failed to delete menu item');
    }
  };

  window.deleteCategoryPermanently = async function (catId, activeItemCount = 0) {
    const cat = state.categories.find((c) => Number(c.id) === Number(catId));
    const label = cat ? cat.name : `#${catId}`;
    if (activeItemCount > 0) {
      alert(`Folder "${label}" mein abhi ${activeItemCount} items mojood hain.\nPehle un items ko delete ya archive karein, phir folder delete karein.`);
      return;
    }
    if (!confirm(`Kya aap "${label}" folder ko hamesha ke liye delete (khatam) karna chahte hain?`)) {
      return;
    }
    const res = await api(`/api/categories/${catId}?permanent=true`, { method: 'DELETE' });
    if (res.success) {
      if (String(state.adminCategoryFilter) === String(catId)) state.adminCategoryFilter = 'all';
      if (String(state.activeCategory) === String(catId)) state.activeCategory = 'all';
      await refreshCatalogData();
      renderApp();
    } else {
      alert(res.error || 'Failed to delete category');
    }
  };

  window.quickSetUnsetPrice = async function (productId, sizeId) {
    const val = prompt('Enter selling price in PKR (e.g. 120):');
    if (val === null || val.trim() === '') return;
    const num = Number(val);
    if (Number.isNaN(num) || num <= 0) return alert('Please enter a valid positive number.');

    let res;
    if (sizeId) {
      res = await api(`/api/products/${productId}/sizes/${sizeId}`, {
        method: 'PUT',
        body: JSON.stringify({ selling_price: num, needs_review: false, reason: 'Admin initial price setup' }),
      });
    } else {
      res = await api(`/api/products/${productId}`, {
        method: 'PUT',
        body: JSON.stringify({ selling_price: num, needs_review: false, price_change_reason: 'Admin initial price setup' }),
      });
    }
    if (res.success) {
      await refreshCatalogData();
      if (state.activeModal === 'unset_price_alert') state.activeModal = null;
      renderApp();
    } else {
      alert(res.error || 'Failed to set price');
    }
  };

  window.submitCategoryForm = async function (e) {
    e.preventDefault();
    const form = e.target;
    const catId = form.cat_id.value;
    const payload = {
      name: form.name.value.trim(),
      name_ur: form.name_ur.value.trim() || form.name.value.trim(),
      icon: form.icon.value.trim() || '🍽️',
    };
    const res = await api(catId ? `/api/categories/${catId}` : '/api/categories', {
      method: catId ? 'PUT' : 'POST',
      body: JSON.stringify(payload),
    });
    if (res.success) {
      state.activeModal = null;
      await refreshCatalogData();
      renderApp();
    } else {
      alert(res.error || 'Category operation failed');
    }
  };

  window.archiveCategory = async function (catId, isActive) {
    const res = await api(`/api/categories/${catId}`, {
      method: 'PUT',
      body: JSON.stringify({ is_active: !isActive }),
    });
    if (res.success) {
      await refreshCatalogData();
      renderApp();
    }
  };

  // ==========================================================================
  // KDS, INVENTORY RECIPES, PURCHASES, CUSTOMERS, STAFF, EXPENSES, CASH, SETTINGS
  // ==========================================================================
  window.updateTicketStatus = async function (ticketId, nextStatus) {
    const res = await api(`/api/kitchen/tickets/${ticketId}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.success) {
      await loadRouteData();
      renderApp();
    } else {
      alert(res.error || 'Failed to update kitchen status');
    }
  };

  window.openRecipeEditor = async function (productId = null, sizeName = '') {
    const targetProd = productId
      ? state.products.find((p) => p.id === Number(productId))
      : state.products.find((p) => p.menu_source === 'garagem_ham_burger' && !p.is_deal);
    if (!targetProd) return;
    const chosenSize = sizeName || (targetProd.sizes && targetProd.sizes[0]?.size_name) || '';
    state.editingRecipeProductId = targetProd.id;
    state.editingRecipeSizeName = chosenSize;

    const [res, verRes] = await Promise.all([
      api(`/api/inventory/recipes/${targetProd.id}?size=${encodeURIComponent(chosenSize)}`),
      api(`/api/inventory/recipes/${targetProd.id}/versions?size=${encodeURIComponent(chosenSize)}`),
    ]);
    state.editingRecipeItems = res.success && res.recipe?.items
      ? res.recipe.items.map((x) => {
          const ing = (state.inventory || []).find((i) => Number(i.id) === Number(x.ingredient_id));
          return { ...x, unit: x.unit || ing?.unit || 'kg' };
        })
      : [];
    state.editingRecipeAnalytics = res.analytics || null;
    state.editingRecipeNotes = res.recipe?.notes || '';
    state.editingRecipeVersions = verRes.success ? (verRes.versions || []) : [];
    state.activeModal = 'recipe_editor_modal';
    renderApp();
  };

  window.saveRecipeConfig = async function (e) {
    e.preventDefault();
    const rows = e.target.querySelectorAll('[data-rec-ing]');
    const items = [];
    rows.forEach((selEl) => {
      const idx = selEl.getAttribute('data-rec-ing');
      const qtyEl = e.target.querySelector(`[data-rec-qty="${idx}"]`);
      const unitEl = e.target.querySelector(`[data-rec-unit="${idx}"]`);
      const pkgEl = e.target.querySelector(`[data-rec-pkg="${idx}"]`);
      const ingId = Number(selEl.value);
      const qty = Number(qtyEl.value);
      if (ingId && qty > 0) {
        items.push({
          ingredient_id: ingId,
          quantity: qty,
          unit: unitEl ? unitEl.value : undefined,
          is_packaging: pkgEl ? Boolean(pkgEl.checked) : false,
        });
      }
    });

    const notesEl = e.target.querySelector('[name="recipe_notes"]');
    const res = await api(`/api/inventory/recipes/${state.editingRecipeProductId}`, {
      method: 'POST',
      body: JSON.stringify({
        size_name: state.editingRecipeSizeName || null,
        items,
        notes: notesEl ? notesEl.value.trim() : '',
      }),
    });
    if (res.success) {
      state.activeModal = null;
      await Promise.all([loadRouteData(), refreshCatalogData()]);
      renderApp();
    } else {
      alert(res.error || 'Failed to save recipe');
    }
  };

  window.openDuplicateRecipeModal = function (productId, sizeName = '') {
    state.duplicatingRecipeSource = { productId: Number(productId), sizeName: sizeName || '' };
    state.activeModal = 'duplicate_recipe_modal';
    renderApp();
  };

  window.submitDuplicateRecipe = async function (e) {
    e.preventDefault();
    const f = e.target;
    const fromPid = Number(f.from_product_id.value);
    const res = await api(`/api/inventory/recipes/${fromPid}/duplicate`, {
      method: 'POST',
      body: JSON.stringify({
        from_size: f.from_size.value || null,
        to_product_id: Number(f.to_product_id.value),
        to_size: f.to_size.value.trim() || null,
      }),
    });
    if (res.success) {
      state.activeModal = null;
      await Promise.all([loadRouteData(), refreshCatalogData()]);
      renderApp();
    } else {
      alert(res.error || 'Failed to duplicate recipe');
    }
  };

  window.openMaterialFormModal = function (materialId = null) {
    state.editingMaterial = materialId ? ((state.inventory || []).find((m) => Number(m.id) === Number(materialId)) || null) : null;
    state.activeModal = 'material_form_modal';
    renderApp();
  };

  window.submitMaterialForm = async function (e) {
    e.preventDefault();
    const f = e.target;
    const mid = f.material_id ? f.material_id.value : '';
    const payload = {
      name: f.name.value.trim(),
      name_ur: f.name_ur ? f.name_ur.value.trim() : f.name.value.trim(),
      category: f.category.value,
      subcategory: f.subcategory ? f.subcategory.value.trim() : '',
      supplier_id: f.supplier_id && f.supplier_id.value ? Number(f.supplier_id.value) : null,
      unit: f.purchase_unit.value,
      purchase_unit: f.purchase_unit.value,
      recipe_unit: f.recipe_unit.value,
      conversion_factor: Number(f.conversion_factor.value) || 1,
      purchase_price: Number(f.cost_per_unit.value) || 0,
      cost_per_unit: Number(f.cost_per_unit.value) || 0,
      min_stock_level: Number(f.min_stock_level.value) || 0,
      reorder_quantity: Number(f.reorder_quantity.value) || 0,
      storage_location: f.storage_location ? f.storage_location.value.trim() : '',
      expiry_date: f.expiry_date && f.expiry_date.value ? f.expiry_date.value : null,
      barcode: f.barcode ? f.barcode.value.trim() : '',
      notes: f.notes ? f.notes.value.trim() : '',
      status: f.status ? f.status.value : 'active',
    };
    if (!mid && f.current_stock) {
      payload.current_stock = Number(f.current_stock.value) || 0;
    }

    const res = await api(mid ? `/api/inventory/ingredients/${mid}` : '/api/inventory/ingredients', {
      method: mid ? 'PUT' : 'POST',
      body: JSON.stringify(payload),
    });
    if (!res.success) {
      alert(res.error || 'Failed to save material');
      return;
    }

    const savedId = res.ingredient?.id || Number(mid);
    const imgFile = f.image_file?.files?.[0];
    if (imgFile && savedId) {
      try {
        const compressed = await compressImageFile(imgFile, 360);
        await api(`/api/inventory/ingredients/${savedId}/image`, {
          method: 'POST',
          body: JSON.stringify({ data_base64: compressed.data_base64 }),
        });
      } catch (err) {
        console.warn('Material image notice:', err.message);
      }
    }

    state.activeModal = null;
    state.editingMaterial = null;
    await loadRouteData();
    renderApp();
  };

  window.openMaterialDetailModal = async function (materialId) {
    const res = await api(`/api/inventory/ingredients/${materialId}/history`);
    if (res.success) {
      state.viewingMaterialDetail = res;
      state.activeModal = 'material_detail_modal';
      renderApp();
    } else {
      alert(res.error || 'Could not load material history');
    }
  };

  window.toggleArchiveMaterial = async function (materialId, archive = true) {
    const endpoint = archive ? `/api/inventory/ingredients/${materialId}/archive` : `/api/inventory/ingredients/${materialId}/restore`;
    const res = await api(endpoint, { method: 'POST', body: '{}' });
    if (res.success) {
      await loadRouteData();
      renderApp();
    } else {
      alert(res.error || 'Action failed');
    }
  };

  window.deleteUnusedMaterial = async function (materialId) {
    if (!confirm('Delete this unused raw material permanently?')) return;
    const res = await api(`/api/inventory/ingredients/${materialId}`, { method: 'DELETE' });
    if (res.success) {
      state.activeModal = null;
      await loadRouteData();
      renderApp();
    } else {
      alert(res.error || 'Cannot delete material');
    }
  };

  window.openAdjustModalForMaterial = function (materialId = null, defaultType = 'manual_increase') {
    state.adjustModalPrefill = {
      ingredient_id: materialId ? Number(materialId) : (state.inventory[0]?.id || null),
      movement_type: defaultType || 'manual_increase',
    };
    state.activeModal = 'adjust_stock_modal';
    renderApp();
  };

  window.openGrnReceiveModal = function (purchaseId) {
    state.activeGrnPurchaseId = Number(purchaseId);
    state.activeModal = 'grn_receive_modal';
    renderApp();
  };

  window.submitGrnReceive = async function (e) {
    e.preventDefault();
    const f = e.target;
    const pid = Number(f.purchase_id.value);
    const items = [];
    for (let idx = 0; idx < 20; idx++) {
      const ingEl = f[`ing_${idx}`];
      const qtyEl = f[`qty_${idx}`];
      const unitEl = f[`unit_${idx}`];
      const costEl = f[`cost_${idx}`];
      if (!ingEl || !qtyEl) break;
      const q = Number(qtyEl.value);
      if (q > 0) {
        items.push({
          ingredient_id: Number(ingEl.value),
          quantity: q,
          unit: unitEl ? unitEl.value : undefined,
          unit_cost: costEl ? Number(costEl.value) : undefined,
        });
      }
    }
    const res = await api(`/api/purchases/${pid}/receive`, {
      method: 'POST',
      body: JSON.stringify({ items, idempotency_key: `grn:${pid}:${Date.now()}` }),
    });
    if (res.success) {
      state.activeModal = null;
      await loadRouteData();
      renderApp();
    } else {
      alert(res.error || 'Goods receipt failed');
    }
  };

  window.openPurchaseReturnModal = function (purchaseId) {
    state.activeGrnPurchaseId = Number(purchaseId);
    state.activeModal = 'purchase_return_modal';
    renderApp();
  };

  window.submitPurchaseReturn = async function (e) {
    e.preventDefault();
    const f = e.target;
    const pid = Number(f.purchase_id.value);
    const res = await api(`/api/purchases/${pid}/return`, {
      method: 'POST',
      body: JSON.stringify({
        ingredient_id: Number(f.ingredient_id.value),
        quantity: Number(f.quantity.value),
        credit_amount: f.credit_amount && f.credit_amount.value ? Number(f.credit_amount.value) : 0,
        reason: f.reason.value.trim(),
      }),
    });
    if (res.success) {
      state.activeModal = null;
      await loadRouteData();
      renderApp();
    } else {
      alert(res.error || 'Return failed');
    }
  };

  window.submitStockAdjust = async function (e) {
    e.preventDefault();
    const form = e.target;
    const movType = form.movement_type ? form.movement_type.value : (form.adjust_type?.value === 'WASTAGE' ? 'wastage' : form.adjust_type?.value === 'ADD' ? 'manual_increase' : 'manual_decrease');
    const rawQty = Number(form.quantity.value);
    const inputUnit = form.input_unit ? form.input_unit.value : undefined;
    const body = {
      ingredient_id: Number(form.ingredient_id.value),
      movement_type: movType,
      input_unit: inputUnit,
      quantity: rawQty,
      target_stock: movType === 'physical_correction' ? rawQty : undefined,
      reason: form.reason.value,
      idempotency_key: `adj:${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    };

    const res = await api('/api/inventory/adjust', {
      method: 'POST',
      body: JSON.stringify(body),
    });

    if (res.success) {
      if (state.activeModal === 'adjust_stock_modal') state.activeModal = null;
      await loadRouteData();
      renderApp();
    } else {
      alert(res.error || 'Failed to adjust stock');
    }
  };

  window.submitNewIngredient = async function (e) {
    e.preventDefault();
    const f = e.target;
    const res = await api('/api/inventory/ingredients', {
      method: 'POST',
      body: JSON.stringify({
        name: f.name.value.trim(),
        unit: f.unit.value,
        purchase_unit: f.unit.value,
        current_stock: Number(f.current_stock.value) || 0,
        min_stock_level: Number(f.min_stock_level.value) || 5,
        cost_per_unit: Number(f.cost_per_unit.value) || 0,
      }),
    });
    if (res.success) {
      state.activeModal = null;
      await loadRouteData();
      renderApp();
    } else {
      alert(res.error || 'Failed to add ingredient');
    }
  };

  window.submitPurchaseForm = async function (e) {
    e.preventDefault();
    const f = e.target;
    const supId = Number(f.supplier_id.value);
    const sup = state.suppliers.find((s) => s.id === supId);
    const ingId = Number(f.ingredient_id.value);
    const ing = state.inventory.find((i) => Number(i.id) === ingId);
    const qty = Number(f.quantity.value);
    const unitCost = Number(f.unit_cost.value);
    const discount = f.discount ? Math.max(0, Number(f.discount.value) || 0) : 0;
    const taxAmount = f.tax_amount ? Math.max(0, Number(f.tax_amount.value) || 0) : 0;
    const transportCost = f.transport_cost ? Math.max(0, Number(f.transport_cost.value) || 0) : 0;
    const subtotal = qty * unitCost;
    const total = Math.max(0, Number((subtotal - discount + taxAmount + transportCost).toFixed(2)));
    const paid = Number(f.paid_amount.value) || 0;
    const unit = f.input_unit ? f.input_unit.value : (ing?.purchase_unit || ing?.unit || 'kg');
    const receiptStatus = f.receipt_status ? f.receipt_status.value : 'received';

    const res = await api('/api/purchases', {
      method: 'POST',
      body: JSON.stringify({
        supplier_id: supId,
        supplier_name: sup ? sup.name : 'Supplier',
        purchase_date: f.purchase_date && f.purchase_date.value ? f.purchase_date.value : undefined,
        discount,
        tax_amount: taxAmount,
        transport_cost: transportCost,
        total_amount: total,
        paid_amount: paid,
        payment_method: f.payment_method.value,
        receipt_status: receiptStatus,
        notes: f.notes.value,
        items: [{ ingredient_id: ingId, quantity: qty, unit, unit_cost: unitCost, total_cost: Number(subtotal.toFixed(2)) }],
      }),
    });
    if (res.success) {
      state.activeModal = null;
      state.purchasePrefill = null;
      await loadRouteData();
      renderApp();
    } else {
      alert(res.error || 'Failed to save purchase');
    }
  };

  function openEntityLedgerReceipt({
    refPrefix = 'KHATA',
    entityId = 0,
    partyName = '',
    partyPhone = '',
    currentBalance = 0,
    totalAdded = 0,
    totalPaid = 0,
    totalDeducted = 0,
    lastPayAmount = null,
    lastPayAt = null,
    paymentLabel = 'KHATA LEDGER',
    rows = [],
  }) {
    const s = state.settings || {};
    state.activeReceiptUseDraft = false;
    state.currentReceipt = {
      order_id: 0,
      is_khata_receipt: true,
      invoice_number: `${refPrefix}-${entityId}`,
      cafe_name: s.cafe_name || s.menu_brand_name || 'GARAGEM HAM BURGER',
      address: s.address || '',
      phone: s.phone || '',
      logo_url: s.logo_url || '/uploads/branding/garagem_logo.jpg',
      date_time: new Date().toISOString(),
      cashier_name: state.user?.full_name || 'Staff',
      customer_name: partyName,
      customer_phone: partyPhone || '',
      current_balance: Number(currentBalance || 0),
      total_added: Number(totalAdded || 0),
      total_paid: Number(totalPaid || 0),
      total_deducted: Number(totalDeducted || 0),
      last_payment_amount: lastPayAmount,
      last_payment_at: lastPayAt,
      khata_rows: (rows || []).slice(0, 12),
      items: [],
      subtotal: formatPKR(totalAdded || currentBalance || 0),
      discount: 'Rs. 0.00',
      tax: 'Rs. 0.00',
      delivery_charges: 'Rs. 0.00',
      grand_total: formatPKR(currentBalance || 0),
      amount_paid: formatPKR(totalPaid || 0),
      change_amount: 'Rs. 0.00',
      payment_method: paymentLabel,
      thank_you_message: s.printer_footer_text || 'THANK YOU! VISIT AGAIN',
    };
    state.activeModal = 'receipt';
    renderApp();
    setTimeout(() => printCurrentReceipt(), 180);
  }

  window.openSupplierActionModal = async function (supplierId, actionType = 'add_credit') {
    const sid = Number(supplierId);
    state.activeSupplierForPay = sid;
    state.supplierActionType = actionType || 'add_credit';
    state.supplierLedgerSupplier = state.suppliers.find((s) => Number(s.id) === sid) || null;
    state.supplierLedgerTransactions = [];
    state.activeModal = 'pay_supplier_modal';
    renderApp();

    const ledRes = await api(`/api/suppliers/${sid}/ledger`);
    if (ledRes.success && state.activeModal === 'pay_supplier_modal' && Number(state.activeSupplierForPay) === sid) {
      state.supplierLedgerSupplier = ledRes.supplier || state.supplierLedgerSupplier;
      state.supplierLedgerTransactions = ledRes.transactions || [];
      renderApp();
    }
  };

  window.setSupplierModalAction = function (actionType) {
    state.supplierActionType = actionType;
    renderApp();
  };

  window.updateSupplierBalancePreview = function (valStr) {
    const el = document.getElementById('supplier-live-preview-bal');
    if (!el) return;
    const sup = state.supplierLedgerSupplier || state.suppliers.find((s) => Number(s.id) === Number(state.activeSupplierForPay));
    const curBal = Number(sup?.current_balance || 0);
    const amt = Math.max(0, Number(valStr) || 0);
    const nextBal = state.supplierActionType === 'add_credit'
      ? Number((curBal + amt).toFixed(2))
      : Math.max(0, Number((curBal - amt).toFixed(2)));
    el.textContent = `Pehle: ${formatPKR(curBal)} ➔ Ab Naya Payable: ${formatPKR(nextBal)}`;
  };

  window.openSupplierLedgerModal = async function (supplierId) {
    const sid = Number(supplierId);
    state.activeSupplierForPay = sid;
    state.supplierLedgerSupplier = state.suppliers.find((s) => Number(s.id) === sid) || null;
    state.supplierLedgerTransactions = [];
    state.supplierLedgerLoading = true;
    state.activeModal = 'supplier_ledger_modal';
    renderApp();

    const ledRes = await api(`/api/suppliers/${sid}/ledger`);
    state.supplierLedgerLoading = false;
    if (ledRes.success) {
      state.supplierLedgerSupplier = ledRes.supplier || state.supplierLedgerSupplier;
      state.supplierLedgerTransactions = ledRes.transactions || [];
    }
    renderApp();
  };

  window.submitSupplierLedgerAction = async function (e) {
    e.preventDefault();
    const f = e.target;
    const sid = Number(f.supplier_id.value);
    const action = f.action?.value || state.supplierActionType || 'pay_supplier';
    const amount = Number(f.amount.value);
    const payment_method = f.payment_method?.value || 'cash';
    const notes = f.notes?.value?.trim() || '';
    const res = await api(`/api/suppliers/${sid}/ledger`, {
      method: 'POST',
      body: JSON.stringify({ action, amount, payment_method, notes }),
    });
    if (res.success) {
      state.supplierLedgerSupplier = res.supplier || null;
      state.supplierLedgerTransactions = res.transactions || [];
      await loadRouteData();
      state.activeModal = 'supplier_ledger_modal';
      renderApp();
    } else {
      alert(res.error || 'Supplier update failed');
    }
  };

  window.submitSupplierPayment = window.submitSupplierLedgerAction;

  window.deleteSupplierLedgerTx = async function (supplierId, txId) {
    if (!confirm('Kya aap yeh Supplier entry nikal kar balance adjust karna chahte hain?')) return;
    const res = await api(`/api/suppliers/${supplierId}/ledger/${txId}`, { method: 'DELETE' });
    if (res.success) {
      state.supplierLedgerSupplier = res.supplier || state.supplierLedgerSupplier;
      state.supplierLedgerTransactions = res.transactions || [];
      await loadRouteData();
      renderApp();
    } else {
      alert(res.error || 'Failed to remove entry');
    }
  };

  window.printSupplierLedgerReceipt = function () {
    const sup = state.supplierLedgerSupplier || state.suppliers.find((s) => Number(s.id) === Number(state.activeSupplierForPay));
    if (!sup) return;
    openEntityLedgerReceipt({
      refPrefix: 'SUP',
      entityId: sup.id,
      partyName: sup.name,
      partyPhone: sup.phone || '',
      currentBalance: sup.current_balance,
      totalAdded: sup.total_added,
      totalPaid: sup.total_paid,
      totalDeducted: sup.total_deducted,
      lastPayAmount: sup.last_payment_amount,
      lastPayAt: sup.last_payment_at,
      paymentLabel: 'SUPPLIER KHATA',
      rows: state.supplierLedgerTransactions || [],
    });
  };

  window.submitNewCustomer = async function (e) {
    e.preventDefault();
    const f = e.target;
    const res = await api('/api/customers', {
      method: 'POST',
      body: JSON.stringify({
        full_name: f.full_name.value.trim(),
        phone: f.phone.value.trim(),
        address: f.address.value.trim(),
        customer_type: f.customer_type.value,
        opening_balance: Number(f.opening_balance?.value) || 0,
      }),
    });
    if (res.success) {
      state.activeModal = null;
      await loadRouteData();
      renderApp();
    } else {
      alert(res.error || 'Failed to save customer');
    }
  };

  window.openKhataActionModal = async function (customerId, actionType = 'add_credit') {
    const cid = Number(customerId);
    state.activeCustomerForPay = cid;
    state.khataActionType = actionType || 'add_credit';
    state.khataLedgerCustomer = state.customers.find((c) => Number(c.id) === cid) || null;
    state.khataLedgerTransactions = [];
    state.activeModal = 'pay_customer_modal';
    renderApp();

    const ledRes = await api(`/api/customers/${cid}/ledger`);
    if (ledRes.success && state.activeModal === 'pay_customer_modal' && Number(state.activeCustomerForPay) === cid) {
      state.khataLedgerCustomer = ledRes.customer || state.khataLedgerCustomer;
      state.khataLedgerTransactions = ledRes.transactions || [];
      renderApp();
    }
  };

  window.setKhataModalAction = function (actionType) {
    state.khataActionType = actionType;
    renderApp();
  };

  window.updateKhataBalancePreview = function (valStr) {
    const previewEl = document.getElementById('khata-live-preview-bal');
    if (!previewEl) return;
    const cust = state.khataLedgerCustomer || state.customers.find((c) => Number(c.id) === Number(state.activeCustomerForPay));
    const curBal = Number(cust?.current_balance || 0);
    const amt = Math.max(0, Number(valStr) || 0);
    const nextBal = state.khataActionType === 'add_credit'
      ? Number((curBal + amt).toFixed(2))
      : Math.max(0, Number((curBal - amt).toFixed(2)));
    previewEl.textContent = `Pehle: ${formatPKR(curBal)} ➔ Ab Naya Balance: ${formatPKR(nextBal)}`;
  };

  window.openCustomerLedgerModal = async function (customerId) {
    const cid = Number(customerId);
    state.activeCustomerForPay = cid;
    state.khataLedgerCustomer = state.customers.find((c) => Number(c.id) === cid) || null;
    state.khataLedgerTransactions = [];
    state.khataLedgerLoading = true;
    state.activeModal = 'customer_ledger_modal';
    renderApp();

    const ledRes = await api(`/api/customers/${cid}/ledger`);
    state.khataLedgerLoading = false;
    if (ledRes.success) {
      state.khataLedgerCustomer = ledRes.customer || state.khataLedgerCustomer;
      state.khataLedgerTransactions = ledRes.transactions || [];
    }
    renderApp();
  };

  window.submitCustomerKhataAction = async function (e) {
    e.preventDefault();
    const f = e.target;
    const cid = Number(f.customer_id.value);
    const action = f.action?.value || state.khataActionType || 'receive_payment';
    const amount = Number(f.amount.value);
    const notes = f.notes?.value?.trim() || '';
    const res = await api(`/api/customers/${cid}/khata`, {
      method: 'POST',
      body: JSON.stringify({ action, amount, notes }),
    });
    if (res.success) {
      state.khataLedgerCustomer = res.customer || null;
      state.khataLedgerTransactions = res.transactions || [];
      await loadRouteData();
      state.activeModal = 'customer_ledger_modal';
      renderApp();
    } else {
      alert(res.error || 'Khata update failed');
    }
  };

  window.submitCustomerPayment = window.submitCustomerKhataAction;

  window.deleteKhataTransaction = async function (customerId, txId) {
    if (!confirm('Kya aap yeh Khata entry nikal kar balance adjust karna chahte hain?')) return;
    const res = await api(`/api/customers/${customerId}/khata/${txId}`, { method: 'DELETE' });
    if (res.success) {
      state.khataLedgerCustomer = res.customer || state.khataLedgerCustomer;
      state.khataLedgerTransactions = res.transactions || [];
      await loadRouteData();
      renderApp();
    } else {
      alert(res.error || 'Failed to remove entry');
    }
  };

  window.printCustomerKhataReceipt = function () {
    const c = state.khataLedgerCustomer || state.customers.find((x) => Number(x.id) === Number(state.activeCustomerForPay));
    if (!c) return;
    openEntityLedgerReceipt({
      refPrefix: 'KHATA',
      entityId: c.id,
      partyName: c.full_name,
      partyPhone: c.phone || '',
      currentBalance: c.current_balance,
      totalAdded: c.total_added,
      totalPaid: c.total_paid,
      totalDeducted: c.total_deducted,
      lastPayAmount: c.last_payment_amount,
      lastPayAt: c.last_payment_at,
      paymentLabel: 'KHATA LEDGER',
      rows: state.khataLedgerTransactions || [],
    });
  };

  window.markEmployeeAttendance = async function (empId, status) {
    const res = await api('/api/attendance', {
      method: 'POST',
      body: JSON.stringify({ records: [{ employee_id: empId, status }] }),
    });
    if (res.success) {
      await loadRouteData();
      renderApp();
    } else {
      alert(res.error || 'Failed to update attendance');
    }
  };

  window.openStaffActionModal = async function (empId, actionType = 'add_amount') {
    const eid = Number(empId);
    state.activeEmployeeForPay = eid;
    state.staffActionType = actionType || 'add_amount';
    state.staffLedgerEmployee = state.staff.find((s) => Number(s.id) === eid) || null;
    state.staffLedgerTransactions = [];
    state.activeModal = 'pay_salary_modal';
    renderApp();

    const ledRes = await api(`/api/employees/${eid}/ledger`);
    if (ledRes.success && state.activeModal === 'pay_salary_modal' && Number(state.activeEmployeeForPay) === eid) {
      state.staffLedgerEmployee = ledRes.employee || state.staffLedgerEmployee;
      state.staffLedgerTransactions = ledRes.transactions || [];
      renderApp();
    }
  };

  window.setStaffModalAction = function (actionType) {
    state.staffActionType = actionType;
    renderApp();
  };

  window.updateStaffBalancePreview = function (valStr) {
    const el = document.getElementById('staff-live-preview-bal');
    if (!el) return;
    const emp = state.staffLedgerEmployee || state.staff.find((e) => Number(e.id) === Number(state.activeEmployeeForPay));
    const curBal = Number(emp?.remaining_balance ?? emp?.salary ?? 0);
    const amt = Math.max(0, Number(valStr) || 0);
    const nextBal = state.staffActionType === 'add_amount'
      ? Number((curBal + amt).toFixed(2))
      : Math.max(0, Number((curBal - amt).toFixed(2)));
    el.textContent = `Pehle Baqi: ${formatPKR(curBal)} ➔ Ab Naya Baqi: ${formatPKR(nextBal)}`;
  };

  window.openStaffLedgerModal = async function (empId) {
    const eid = Number(empId);
    state.activeEmployeeForPay = eid;
    state.staffLedgerEmployee = state.staff.find((e) => Number(e.id) === eid) || null;
    state.staffLedgerTransactions = [];
    state.staffLedgerLoading = true;
    state.activeModal = 'staff_ledger_modal';
    renderApp();

    const ledRes = await api(`/api/employees/${eid}/ledger`);
    state.staffLedgerLoading = false;
    if (ledRes.success) {
      state.staffLedgerEmployee = ledRes.employee || state.staffLedgerEmployee;
      state.staffLedgerTransactions = ledRes.transactions || [];
    }
    renderApp();
  };

  window.submitStaffLedgerAction = async function (e) {
    e.preventDefault();
    const f = e.target;
    const eid = Number(f.employee_id.value);
    const action = f.action?.value || f.payment_type?.value || state.staffActionType || 'pay_jama';
    const amount = Number(f.amount.value);
    const payment_method = f.payment_method?.value || 'cash';
    const notes = f.notes?.value?.trim() || '';
    const res = await api(`/api/employees/${eid}/ledger`, {
      method: 'POST',
      body: JSON.stringify({ action, amount, payment_method, notes }),
    });
    if (res.success) {
      state.staffLedgerEmployee = res.employee || null;
      state.staffLedgerTransactions = res.transactions || [];
      await loadRouteData();
      state.activeModal = 'staff_ledger_modal';
      renderApp();
    } else {
      alert(res.error || 'Staff transaction failed');
    }
  };

  window.submitSalaryPayment = window.submitStaffLedgerAction;

  window.deleteStaffLedgerTx = async function (empId, txId) {
    if (!confirm('Kya aap yeh Staff entry nikal kar balance adjust karna chahte hain?')) return;
    const res = await api(`/api/employees/${empId}/ledger/${txId}`, { method: 'DELETE' });
    if (res.success) {
      state.staffLedgerEmployee = res.employee || state.staffLedgerEmployee;
      state.staffLedgerTransactions = res.transactions || [];
      await loadRouteData();
      renderApp();
    } else {
      alert(res.error || 'Failed to remove staff entry');
    }
  };

  window.printStaffLedgerReceipt = function () {
    const emp = state.staffLedgerEmployee || state.staff.find((s) => Number(s.id) === Number(state.activeEmployeeForPay));
    if (!emp) return;
    openEntityLedgerReceipt({
      refPrefix: 'STAFF',
      entityId: emp.id,
      partyName: emp.full_name,
      partyPhone: emp.phone || '',
      currentBalance: emp.remaining_balance ?? emp.salary ?? 0,
      totalAdded: emp.total_added,
      totalPaid: emp.total_paid,
      totalDeducted: emp.total_deducted,
      lastPayAmount: emp.last_payment_amount,
      lastPayAt: emp.last_payment_at,
      paymentLabel: 'STAFF HISAB',
      rows: state.staffLedgerTransactions || [],
    });
  };

  window.submitExpense = async function (e) {
    e.preventDefault();
    const form = e.target;
    const res = await api('/api/expenses', {
      method: 'POST',
      body: JSON.stringify({
        category_id: Number(form.category_id.value),
        amount: Number(form.amount.value),
        paid_to: form.paid_to.value,
        description: form.description.value,
        payment_method: form.payment_method.value || 'cash',
      }),
    });

    if (res.success) {
      state.activeModal = null;
      await loadRouteData();
      renderApp();
    } else {
      alert(res.error || 'Failed to record expense');
    }
  };

  window.openCashShift = async function (e) {
    e.preventDefault();
    const f = e.target;
    const res = await api('/api/cash/open', {
      method: 'POST',
      body: JSON.stringify({
        opening_cash: Number(f.opening_cash.value) || 0,
        notes: f.notes.value,
      }),
    });
    if (res.success) {
      await loadRouteData();
      renderApp();
    } else {
      alert(res.error || 'Failed to open cash shift');
    }
  };

  window.submitNewSupplier = async function (e) {
    e.preventDefault();
    const f = e.target;
    const res = await api('/api/suppliers', {
      method: 'POST',
      body: JSON.stringify({
        name: f.name.value.trim(),
        phone: f.phone.value.trim(),
        contact_person: f.contact_person.value.trim(),
        address: f.address.value.trim(),
      }),
    });
    if (res.success) {
      state.activeModal = null;
      await loadRouteData();
      renderApp();
    } else {
      alert(res.error || 'Failed to add supplier');
    }
  };

  window.deleteSupplier = async function (id) {
    if (!confirm('Kya aap yeh supplier delete karna chahte hain?')) return;
    const res = await api(`/api/suppliers/${id}`, { method: 'DELETE' });
    if (res.success) {
      await loadRouteData();
      renderApp();
    } else {
      alert(res.error || 'Failed to delete supplier');
    }
  };

  window.submitNewEmployee = async function (e) {
    e.preventDefault();
    const f = e.target;
    const res = await api('/api/employees', {
      method: 'POST',
      body: JSON.stringify({
        full_name: f.full_name.value.trim(),
        phone: f.phone.value.trim(),
        job_title: f.job_title.value.trim(),
        salary: Number(f.salary.value) || 0,
        address: f.address.value.trim(),
      }),
    });
    if (res.success) {
      state.activeModal = null;
      await loadRouteData();
      renderApp();
    } else {
      alert(res.error || 'Failed to add staff member');
    }
  };

  window.deleteEmployee = async function (id) {
    if (!confirm('Kya aap yeh staff member remove karna chahte hain?')) return;
    const res = await api(`/api/employees/${id}`, { method: 'DELETE' });
    if (res.success) {
      await loadRouteData();
      renderApp();
    } else {
      alert(res.error || 'Failed to remove staff');
    }
  };

  window.deleteCustomer = async function (id) {
    if (!confirm('Kya aap yeh customer delete karna chahte hain?')) return;
    const res = await api(`/api/customers/${id}`, { method: 'DELETE' });
    if (res.success) {
      await loadRouteData();
      renderApp();
    } else {
      alert(res.error || 'Failed to delete customer');
    }
  };

  window.deleteExpense = async function (id) {
    if (!confirm('Kya aap yeh kharch entry delete karna chahte hain?')) return;
    const res = await api(`/api/expenses/${id}`, { method: 'DELETE' });
    if (res.success) {
      await loadRouteData();
      renderApp();
    } else {
      alert(res.error || 'Failed to delete expense');
    }
  };

  window.submitNewBudget = async function (e) {
    e.preventDefault();
    const f = e.target;
    const res = await api('/api/expenses/budgets', {
      method: 'POST',
      body: JSON.stringify({
        category_id: Number(f.category_id.value),
        month: f.month.value || getLocalTodayStr().slice(0, 7),
        budget_amount: Number(f.budget_amount.value),
      }),
    });
    if (res.success) {
      state.activeModal = null;
      await loadRouteData();
      renderApp();
    } else {
      alert(res.error || 'Failed to set budget');
    }
  };

  window.deleteBudget = async function (id) {
    if (!confirm('Kya aap yeh monthly budget khatam karna chahte hain?')) return;
    const res = await api(`/api/expenses/budgets/${id}`, { method: 'DELETE' });
    if (res.success) {
      await loadRouteData();
      renderApp();
    } else {
      alert(res.error || 'Failed to delete budget');
    }
  };

  window.submitResetRecords = async function (e) {
    e.preventDefault();
    const f = e.target;
    const scope = f.scope.value;
    const month = f.month ? f.month.value : '';
    const clear_parties = Boolean(f.clear_parties?.checked);
    const reset_stock = Boolean(f.reset_stock?.checked);
    const confirmMsg =
      scope === 'month'
        ? `Confirm: ${month} ke tamam orders, saman, salaries aur kharch records khatam kar diye jayein? (Backup pehle auto-save hoga)`
        : 'Confirm: Tamam purane & sample hisab/orders/kharch/salaries Rs. 0 kar diye jayein? Menu aur settings mehfooz rahenge. (Backup auto-save hoga)';
    if (!confirm(confirmMsg)) return;

    const res = await api('/api/settings/reset-records', {
      method: 'POST',
      body: JSON.stringify({ scope, month, clear_parties, reset_stock }),
    });
    if (res.success) {
      state.activeModal = null;
      state.lastSubmittedOrder = null;
      state.recentOrders = [];
      await loadInitialData();
      alert(`${res.message}\nSafety Backup: ${res.backup_filename}`);
    } else {
      alert(res.error || 'Failed to reset records');
    }
  };

  window.closeCashShift = async function (e) {
    e.preventDefault();
    const f = e.target;
    const res = await api('/api/cash/close', {
      method: 'POST',
      body: JSON.stringify({
        session_id: Number(f.session_id.value),
        closing_cash: Number(f.closing_cash.value),
        notes: f.notes.value,
      }),
    });
    if (res.success) {
      alert(`Shift closed. Discrepancy: ${formatPKR(res.session.difference)}`);
      state.activeModal = null;
      await loadRouteData();
      renderApp();
    } else {
      alert(res.error || 'Failed to close cash shift');
    }
  };

  window.cycleTableStatus = async function (tableId, currentStatus) {
    const nextMap = { available: 'occupied', occupied: 'reserved', reserved: 'available' };
    const nextStatus = nextMap[currentStatus] || 'available';
    const res = await api(`/api/tables/${tableId}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.success) {
      await loadRouteData();
      renderApp();
    }
  };

  window.saveSettingsForm = async function (e) {
    e.preventDefault();
    const f = e.target;
    const payload = {
      menu_brand_name: f.menu_brand_name.value.trim() || 'GARAGEM HAM BURGER',
      cafe_name: f.cafe_name.value.trim(),
      menu_brand_tagline: f.menu_brand_tagline.value.trim(),
      address: f.address.value.trim(),
      phone: f.phone.value.trim(),
      tax_rate: 0,
      ...(f.printer_paper_width ? { printer_paper_width: f.printer_paper_width.value } : {}),
    };
    const res = await api('/api/settings', { method: 'PUT', body: JSON.stringify(payload) });
    if (res.success) {
      state.settings = res.settings;
      if (state.printerDraft) state.printerDraft = { ...res.settings };
      alert('Restaurant settings saved successfully!');
      renderApp();
    } else {
      alert(res.error || 'Failed to save settings');
    }
  };

  window.createBackup = async function () {
    const res = await api('/api/backup', { method: 'POST' });
    if (res.success) {
      alert(`Database backup created successfully!\nFile: ${res.filename}`);
      if (state.route === 'settings') await loadRouteData();
      renderApp();
    } else {
      alert(res.error || 'Backup creation failed');
    }
  };

  window.restoreBackup = async function (filename) {
    if (!confirm(`WARNING: Restoring backup "${filename}" will replace current active database records. Continue?`)) return;
    const res = await api('/api/restore', {
      method: 'POST',
      body: JSON.stringify({ filename }),
    });
    if (res.success) {
      alert('Database restored successfully! Reloading application...');
      await loadInitialData();
    } else {
      alert(res.error || 'Restore failed');
    }
  };

  // ==========================================================================
  // RESTAURANT MENU GALLERY ACTIONS (LIGHTBOX, ZOOM, PRINT, EXPORT, REPLACE)
  // ==========================================================================
  window.openMenuLightbox = function (slot) {
    state.galleryLightboxSlot = Number(slot);
    state.galleryZoom = 100;
    state.activeModal = 'menu_lightbox';
    renderApp();
  };

  window.adjustGalleryZoom = function (delta) {
    if (delta === 0) state.galleryZoom = 100;
    else state.galleryZoom = Math.min(300, Math.max(50, state.galleryZoom + delta));
    renderApp();
  };

  window.downloadMenuPoster = function (slot) {
    window.open(`/api/menu-gallery/${slot}/download`, '_blank');
  };

  window.printMenuPosters = function (slots) {
    state.printPosterSlots = Array.isArray(slots) ? slots : [slots];
    renderApp();
    setTimeout(() => {
      triggerScopedPrint('printing-menu-posters', null, { type: 'posters' });
    }, 150);
  };

  window.replaceMenuPoster = function (slot) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/jpeg,image/png,image/webp';
    input.onchange = async () => {
      const file = input.files && input.files[0];
      if (!file) return;
      try {
        // Preserve full poster resolution (up to 2400px high quality)
        const optimized = await compressImageFile(file, 2400);
        const res = await api(`/api/menu-gallery/${slot}`, {
          method: 'PUT',
          body: JSON.stringify(optimized),
        });
        if (res.success) {
          await refreshCatalogData();
          renderApp();
        } else {
          alert(res.error || 'Failed to update Menu Image');
        }
      } catch (err) {
        alert(err.message);
      }
    };
    input.click();
  };

  // ==========================================================================
  // MAIN SHELL RENDER
  // ==========================================================================
  function isStandaloneApp() {
    try {
      if (window.desktopAPI && window.desktopAPI.isElectron) return true;
      return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    } catch (e) {
      return false;
    }
  }

  function renderInstallAppModalHtml() {
    const isInstalled = isStandaloneApp();
    const canPrompt = Boolean(state.deferredInstallPrompt);
    const lanUrl = state.networkInfo?.primary_lan_url || window.location.origin;
    return `
      <div class="modal-overlay">
        <div class="modal-dialog" style="max-width: 470px;">
          <div class="modal-header" style="background: #09090d; color: #fbbf24;">
            <h3 class="modal-title">📲 Install App (Play-Store Style)</h3>
            <button class="modal-close-btn" style="color: #fff;" onclick="state.activeModal = null; renderApp();">×</button>
          </div>
          <div class="modal-body" style="display: flex; flex-direction: column; gap: 12px;">
            <div style="display: flex; align-items: center; gap: 14px; background: #0f172a; color: #ffffff; padding: 14px; border-radius: 12px; border: 1px solid #d4af37;">
              <img src="/uploads/branding/garagem_logo_192.png" alt="Logo" style="width: 64px; height: 64px; border-radius: 14px; border: 2px solid #fbbf24; object-fit: cover;">
              <div style="flex: 1; min-width: 0;">
                <div style="font-size: 16px; font-weight: 800; color: #fbbf24;">GARAGEM HAM BURGER</div>
                <div style="font-size: 12px; color: #cbd5e1;">GARAGEM HAM BURGER • POS &amp; Khata</div>
                <div style="font-size: 11px; color: #4ade80; font-weight: 700; margin-top: 3px;">★ Official Standalone App (Logo + Fullscreen)</div>
              </div>
            </div>

            ${
              isInstalled
                ? `<div style="background: #ecfdf5; border: 1px solid #86efac; color: #166534; padding: 12px; border-radius: 10px; font-weight: 700; text-align: center;">
                     ✅ Yeh App Pehle Se Standalone App Mode Mein Chal Rahi Hai!
                   </div>`
                : canPrompt
                  ? `<button type="button" class="btn-primary" style="width: 100%; height: 46px; font-size: 15px; font-weight: 800; background: #16a34a; border-color: #16a34a;" onclick="triggerAppInstall()">
                       ⬇️ Install App Now (1-Click Install)
                     </button>`
                  : `<div style="background: #f8fafc; border: 1px solid var(--border-color); border-radius: 10px; padding: 12px; font-size: 12.5px; color: #334155; display: flex; flex-direction: column; gap: 8px;">
                       <div style="font-weight: 800; color: #0f172a;">📱 Apne Mobile ya PC Par App Ki Tarah Install Karein:</div>
                       <div><strong>1. Android Mobile (Chrome):</strong> Chrome mein upar right <strong>⋮ (3 dots)</strong> dabayein ➔ <strong>"Install app"</strong> ya <strong>"Add to Home screen"</strong> dabayein ➔ <strong>Install</strong> par tap karein (bilkul Play Store app ki tarah icon ban jayega).</div>
                       <div><strong>2. Windows PC (Chrome / Edge):</strong> Address bar ke right side par <strong>Install (⊕ / 💻+)</strong> icon dabayein ya <strong>Menu ➔ Cast, save, and share ➔ Install page as app</strong> click karein.</div>
                       <div><strong>3. iPhone / iPad (Safari):</strong> Neeche <strong>Share (⬆️)</strong> button dabayein ➔ <strong>Add to Home Screen</strong>.</div>
                     </div>`
            }

            <div style="font-size: 12px; color: var(--text-muted); text-align: center;">
              Mobile / Doosre PC Link: <strong style="color: var(--primary);">${escHtml(lanUrl)}</strong>
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn-secondary" onclick="state.activeModal = null; renderApp();">Close</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderLoginScreen() {
    const brandTitle = state.settings.menu_brand_name || 'GARAGEM HAM BURGER';
    const lanUrl = state.networkInfo?.primary_lan_url || window.location.origin;
    return `
      <div class="auth-screen">
        <div class="auth-card">
          <div class="auth-card-head">
            <div style="display: flex; justify-content: flex-end; margin-bottom: 8px;">
              <button type="button" class="btn-gold-outline" style="padding: 4px 10px; font-size: 11.5px;" onclick="toggleLanguage()">
                🌐 ${state.lang === 'en' ? 'اردو' : 'English'}
              </button>
            </div>
            ${
              state.settings.menu_logo_url
                ? `<img src="${escHtml(state.settings.menu_logo_url)}" style="width: 68px; height: 68px; border-radius: 14px; object-fit: cover; border: 2px solid #d4af37; margin-bottom: 10px;" alt="Logo">`
                : `<div style="font-size: 44px; margin-bottom: 8px;">🍔</div>`
            }
            <h2 style="font-size: 20px; font-weight: 900; letter-spacing: 1.5px; color: #fbbf24; margin-bottom: 4px;">${escHtml(state.lang === 'ur' ? t('app_title') : brandTitle)}</h2>
            <p style="font-size: 12px; color: #a1a1aa;">${t('tagline')} — Staff Sign In</p>
          </div>
          <form onsubmit="submitLogin(event)">
            <div class="auth-card-body">
              ${
                state.serverOffline
                  ? `<div class="auth-error-box">⚠️ Server band hai (Port 5000 offline). Desktop par "Garagem Pizza Cafe POS" chala kar retry karein. <button type="button" class="btn-secondary" style="padding: 2px 8px; font-size: 11px; margin-left: 6px;" onclick="loadInitialData()">🔄 Retry</button></div>`
                  : ''
              }
              ${state.loginError ? `<div class="auth-error-box">⚠️ ${escHtml(state.loginError)}</div>` : ''}
              <div>
                <label class="form-label">Username / آئی ڈی</label>
                <input class="form-control" name="username" autocomplete="username" placeholder="Enter username..." required>
              </div>
              <div>
                <label class="form-label">Password / پاس ورڈ</label>
                <div style="display: flex; gap: 6px;">
                  <input class="form-control" style="flex: 1;" type="${state.showLoginPassword ? 'text' : 'password'}" name="password" autocomplete="current-password" placeholder="Enter password..." required>
                  <button type="button" class="btn-gold-outline" onclick="state.showLoginPassword = !state.showLoginPassword; renderApp();" title="Show/Hide Password">👁️</button>
                </div>
              </div>
              <button type="submit" class="btn-gold" style="width: 100%; height: 42px; font-size: 14px;">🔓 Sign In / Login</button>
              ${
                !isStandaloneApp()
                  ? `<div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; background: rgba(22, 163, 74, 0.14); border: 1px solid rgba(74, 222, 128, 0.45); border-radius: 10px; padding: 9px 11px;">
                       <div style="display: flex; align-items: center; gap: 8px; min-width: 0;">
                         <img src="/uploads/branding/garagem_logo_192.png" alt="App" style="width: 34px; height: 34px; border-radius: 8px; border: 1px solid #fbbf24;">
                         <div style="min-width: 0;">
                           <div style="font-size: 12px; font-weight: 800; color: #ffffff;">Garagem POS App</div>
                           <div style="font-size: 10.5px; color: #86efac;">Play-Store jaisi standalone app install karein</div>
                         </div>
                       </div>
                       <button type="button" style="background: #16a34a; color: #ffffff; border: none; border-radius: 8px; padding: 7px 12px; font-size: 12px; font-weight: 800; cursor: pointer; white-space: nowrap;" onclick="triggerAppInstall()">
                         ⬇️ Install App
                       </button>
                     </div>`
                  : ''
              }
              <div style="padding-top: 8px; border-top: 1px dashed rgba(212,175,55,0.28); font-size: 11.5px; color: #9ca3af; text-align: center;">
                Local Wi-Fi URL: <strong style="color: #fbbf24;">${escHtml(lanUrl)}</strong>
              </div>
            </div>
          </form>
        </div>
        ${state.activeModal === 'install_app_modal' ? renderInstallAppModalHtml() : ''}
      </div>
    `;
  }

  function renderApp() {
    const appEl = document.getElementById('app');
    if (!appEl) return;

    const prevNavMenu = appEl.querySelector('.nav-menu');
    if (prevNavMenu) state.sidebarScrollTop = prevNavMenu.scrollTop;
    const prevRoute = appEl.dataset.renderedRoute || '';
    const sameRoute = prevRoute === state.route;
    const scrollSelectors = ['.pos-products-scroll', '.pos-categories', '.cart-items-list', '.page-container', '.pos-wrapper'];
    const savedScrolls = {};
    if (sameRoute) {
      for (const sel of scrollSelectors) {
        const el = appEl.querySelector(sel);
        if (el) savedScrolls[sel] = el.scrollTop;
      }
    }

    if (!state.token || !state.user) {
      appEl.innerHTML = renderLoginScreen();
      return;
    }

    const brandTitle = state.settings.menu_brand_name || 'GARAGEM HAM BURGER';
    const actSummary = state.dailyTodaySummary || state.dailyActivity || {};
    const sideDeliveryCount = actSummary.delivery ? actSummary.delivery.orders_count : 0;
    const sideTableGuests = actSummary.dine_in ? actSummary.dine_in.guests_count : 0;

    appEl.innerHTML = `
      <aside class="sidebar ${state.sidebarCollapsed ? 'collapsed' : ''}">
        <div class="brand-section">
          <div style="display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1;">
            ${
              state.settings.menu_logo_url
                ? `<img src="${escHtml(state.settings.menu_logo_url)}" class="garagem-brand-logo-thumb" alt="Logo">`
                : `<span class="brand-logo-icon">🍔</span>`
            }
            <div style="min-width: 0;">
              <div class="brand-name" style="font-size: 14px; color: #fbbf24; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                ${escHtml(state.lang === 'ur' ? t('app_title') : brandTitle)}
              </div>
              <div style="font-size: 10.5px; color: #94a3b8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${t('tagline')}</div>
            </div>
          </div>
          <button type="button" class="sidebar-collapse-btn" onclick="toggleSidebar()" title="${t('sidebar_hide')}">
            ${state.lang === 'ur' ? '▶' : '◀'}
          </button>
        </div>

        <nav class="nav-menu">
          <a class="nav-item ${state.route === 'pos' ? 'active' : ''}" onclick="navigateTo('pos')">
            <span class="nav-icon">🛒</span> <span>${t('nav_pos')}</span>
          </a>
          <a class="nav-item ${state.route === 'daily_activity' ? 'active' : ''}" onclick="navigateTo('daily_activity')">
            <span class="nav-icon">🛵</span>
            <span style="flex: 1; min-width: 0;">${t('nav_daily_activity')}</span>
            <span class="nav-mini-pills" title="Today Delivery | Table Customers">🛵${sideDeliveryCount} · 🪑${sideTableGuests}</span>
          </a>
          <a class="nav-item ${state.route === 'whatsapp' ? 'active' : ''}" onclick="navigateTo('whatsapp')">
            <span class="nav-icon">💬</span>
            <span style="flex: 1; min-width: 0;">${t('nav_whatsapp')}</span>
            <span class="nav-mini-pills" style="${normalizeWhatsAppPhone(state.settings?.whatsapp_number) ? 'background: rgba(22, 163, 74, 0.22); color: #4ade80; border-color: rgba(74, 222, 128, 0.4);' : ''}">
              ${normalizeWhatsAppPhone(state.settings?.whatsapp_number) ? 'ON' : 'Set #'}
            </span>
          </a>
          <a class="nav-item ${state.route === 'menu_gallery' ? 'active' : ''}" onclick="navigateTo('menu_gallery')">
            <span class="nav-icon">🖼️</span> <span>${t('nav_menu_gallery')}</span>
          </a>
          <a class="nav-item ${state.route === 'products' ? 'active' : ''}" onclick="navigateTo('products')">
            <span class="nav-icon">🍔</span> <span>${t('nav_products')}</span>
          </a>
          <a class="nav-item ${state.route === 'dashboard' ? 'active' : ''}" onclick="navigateTo('dashboard')">
            <span class="nav-icon">📊</span> <span>${t('nav_dashboard')}</span>
          </a>
          <a class="nav-item ${state.route === 'inventory' ? 'active' : ''}" onclick="navigateTo('inventory')">
            <span class="nav-icon">📦</span> <span>${t('nav_inventory')}</span>
          </a>
          <a class="nav-item ${state.route === 'purchases' ? 'active' : ''}" onclick="navigateTo('purchases')">
            <span class="nav-icon">🚛</span> <span>${t('nav_purchases')}</span>
          </a>
          <a class="nav-item ${state.route === 'customers' ? 'active' : ''}" onclick="navigateTo('customers')">
            <span class="nav-icon">👥</span> <span>${t('nav_customers')}</span>
          </a>
          <a class="nav-item ${state.route === 'staff' ? 'active' : ''}" onclick="navigateTo('staff')">
            <span class="nav-icon">👔</span> <span>${t('nav_staff')}</span>
          </a>
          <a class="nav-item ${state.route === 'expenses' ? 'active' : ''}" onclick="navigateTo('expenses')">
            <span class="nav-icon">💸</span> <span>${t('nav_expenses')}</span>
          </a>
          <a class="nav-item ${state.route === 'cash' ? 'active' : ''}" onclick="navigateTo('cash')">
            <span class="nav-icon">💰</span> <span>${t('nav_cash')}</span>
          </a>
          <a class="nav-item ${state.route === 'reports' ? 'active' : ''}" onclick="navigateTo('reports')">
            <span class="nav-icon">📈</span> <span>${t('nav_reports')}</span>
          </a>
          <a class="nav-item ${state.route === 'settings' ? 'active' : ''}" onclick="navigateTo('settings')">
            <span class="nav-icon">⚙️</span> <span>${t('nav_settings')}</span>
          </a>
        </nav>

        <div class="sidebar-footer">
          <div class="user-profile">
            <div class="user-avatar">${(state.user?.username || 'A')[0].toUpperCase()}</div>
            <div class="user-info">
              <div class="user-name">${escHtml(state.user?.full_name || 'Guest')}</div>
              <div class="user-role">${escHtml(state.user?.role?.toUpperCase() || 'LOGGED OUT')}</div>
            </div>
          </div>
          <div style="display: flex; gap: 6px;">
            <button onclick="createBackup()" title="Quick Backup" style="background: none; border: none; color: #94a3b8; cursor: pointer; font-size: 16px;">💾</button>
            <button onclick="logoutUser()" title="Logout" style="background: none; border: none; color: #f87171; cursor: pointer; font-size: 15px;">🚪</button>
          </div>
        </div>
      </aside>

      <main class="main-wrapper">
        <header class="top-header">
          <div class="header-title-box">
            <button type="button" class="sidebar-toggle-btn ${state.sidebarCollapsed ? 'collapsed-active' : ''}" onclick="toggleSidebar()" title="${state.sidebarCollapsed ? t('sidebar_show') : t('sidebar_hide')}">
              ☰${state.sidebarCollapsed ? ` <span>${t('sidebar_show')}</span>` : ''}
            </button>
            <h1 class="page-title">${t('nav_' + state.route)}</h1>
            <div class="header-status-pills">
              <span class="status-pill online"><span class="pulse-dot"></span> ${state.liveSyncConnected ? 'Live Sync ON' : t('server_online')}</span>
              <span class="status-pill" style="cursor: pointer; background: ${(state.dayOverview?.current_day?.status || 'open') === 'closed' ? '#fef2f2' : '#eff6ff'}; color: ${(state.dayOverview?.current_day?.status || 'open') === 'closed' ? '#dc2626' : '#1d4ed8'}; border: 1px solid ${(state.dayOverview?.current_day?.status || 'open') === 'closed' ? '#fecaca' : '#bfdbfe'};" onclick="state.activeModal = 'day_control_modal'; refreshDayOverview().then(() => renderApp());" title="Din Shuru / Din Khatam (Daily Book)">
                📅 ${escHtml(state.dayOverview?.today_date || getLocalTodayStr())} (${(state.dayOverview?.current_day?.status || 'open') === 'closed' ? 'CLOSED' : 'OPEN'})
              </span>
            </div>
          </div>

          <div class="header-actions">
            <div class="live-clock" id="live-clock-el">${new Date().toLocaleTimeString()}</div>
            <button class="lang-btn ${state.lang === 'ur' ? 'active' : ''}" onclick="toggleLanguage()">
              🌐 ${state.lang === 'en' ? 'اردو (Urdu)' : 'English (LTR)'}
            </button>
            ${
              !isStandaloneApp()
                ? `<button class="btn-gold" style="padding: 6px 11px; font-size: 12px; background: #16a34a; color: #fff; border-color: #16a34a;" onclick="triggerAppInstall()">📲 Install App</button>`
                : ''
            }
            <button class="btn-action-header" onclick="openLocalLinkModal()">🔗 Local Link</button>
            <button class="btn-action-header" onclick="navigateTo('menu_gallery')">🖼️ Menu Posters</button>
            <button class="btn-action-header" onclick="navigateTo('products')">🍔 Menu Admin</button>
            <button class="btn-action-header" onclick="navigateTo('pos')">⚡ Fast POS</button>
          </div>
        </header>

        <div style="flex: 1; min-height: 0; min-width: 0; overflow: hidden; display: flex; flex-direction: column;">
          ${
            state.serverOffline
              ? `<div style="background: #fef3c7; border-bottom: 1px solid #fcd34d; color: #92400e; padding: 7px 14px; font-size: 12.5px; font-weight: 700; display: flex; justify-content: space-between; align-items: center;">
                   <span>⏳ Server connect/start ho raha hai — aap ka POS data safe hai, auto-resume ho jayega...</span>
                   <button type="button" class="btn-secondary" style="padding: 2px 10px; font-size: 11px;" onclick="loadInitialData()">🔄 Retry</button>
                 </div>`
              : state.restoredSessionBanner
                ? `<div style="background: #ecfdf5; border-bottom: 1px solid #86efac; color: #166534; padding: 7px 14px; font-size: 12.5px; font-weight: 700; display: flex; justify-content: space-between; align-items: center; gap: 8px;">
                     <span>⚡ Wapas Wahin Se Shuru — Pichla session (${new Date(state.restoredSessionBanner.updated_at).toLocaleTimeString()}) recover ho gaya! (${state.restoredSessionBanner.cartCount} cart items • ${escHtml(t('nav_' + state.restoredSessionBanner.route))})</span>
                     <button type="button" onclick="dismissRestoredBanner()" style="background: none; border: none; color: #166534; cursor: pointer; font-weight: 800;">✕</button>
                   </div>`
                : ''
          }
          ${renderRouteView()}
        </div>
      </main>

      ${renderActiveModal()}

      <!-- Printable Menu Posters Target -->
      <div id="printable-menu-posters">
        ${(state.printPosterSlots || [])
          .map((slotNum) => {
            const p = state.menuGallery.find((g) => g.slot === slotNum);
            return p
              ? `<div class="print-poster-page">
                  <img src="${escHtml(p.file_path)}" alt="${escHtml(p.title)}">
                </div>`
              : '';
          })
          .join('')}
      </div>
    `;

    appEl.dataset.renderedRoute = state.route;
    const nextNavMenu = appEl.querySelector('.nav-menu');
    if (nextNavMenu) {
      nextNavMenu.scrollTop = state.sidebarScrollTop || 0;
      nextNavMenu.addEventListener(
        'scroll',
        () => {
          state.sidebarScrollTop = nextNavMenu.scrollTop;
        },
        { passive: true }
      );
    }
    if (sameRoute) {
      for (const [sel, top] of Object.entries(savedScrolls)) {
        const el = appEl.querySelector(sel);
        if (el) el.scrollTop = top;
      }
    }

    if (!window.clockTimer) {
      window.clockTimer = setInterval(() => {
        const el = document.getElementById('live-clock-el');
        if (el) el.innerText = new Date().toLocaleTimeString();
      }, 1000);
    }

    scheduleWorkspaceSnapshot();
  }

  function renderRouteView() {
    switch (state.route) {
      case 'pos': return renderPOSView();
      case 'daily_activity': return renderDailyActivityView();
      case 'whatsapp': return renderWhatsAppView();
      case 'menu_gallery': return renderMenuGalleryView();
      case 'products': return renderProductsView();
      case 'kitchen': return renderPOSView();
      case 'dashboard': return renderDashboardView();
      case 'inventory': return renderInventoryView();
      case 'purchases': return renderPurchasesView();
      case 'customers': return renderCustomersView();
      case 'staff': return renderStaffView();
      case 'expenses': return renderExpensesView();
      case 'cash': return renderCashView();
      case 'tables': return renderPOSView();
      case 'reports': return renderReportsView();
      case 'printer': return renderPOSView();
      case 'settings': return renderSettingsView();
      default: return `<div class="page-container"><h2>Select a module</h2></div>`;
    }
  }

  // ==========================================================================
  // VIEW: POS BILLING (BLACK & GOLD MENU + FAST CHECKOUT)
  // ==========================================================================
  function renderPOSView() {
    const baseProducts = state.products.filter(
      (p) => p.is_active !== false && (state.includeLegacyInPOS || p.menu_source === 'garagem_ham_burger' || [6, 7].includes(Number(p.category_id)))
    );

    const catCounts = new Map();
    for (const p of baseProducts) {
      const cid = Number(p.category_id);
      catCounts.set(cid, (catCounts.get(cid) || 0) + 1);
    }

    const visibleCategories = state.categories.filter(
      (c) => c.is_active !== false && (catCounts.get(Number(c.id)) || 0) > 0
    );

    if (state.activeCategory !== 'all' && !visibleCategories.some((c) => Number(c.id) === Number(state.activeCategory))) {
      state.activeCategory = 'all';
    }

    let filtered = baseProducts;
    if (state.activeCategory !== 'all') {
      filtered = filtered.filter((p) => Number(p.category_id) === Number(state.activeCategory));
    }
    if (state.searchQuery) {
      const q = state.searchQuery.toLowerCase();
      filtered = filtered.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.description && p.description.toLowerCase().includes(q)) ||
          (p.barcode && p.barcode.toLowerCase().includes(q))
      );
    }

    const subtotal = state.cart.reduce((s, it) => s + it.subtotal, 0);
    const discount = Math.max(0, Number(state.discount) || 0);
    const taxable = Math.max(0, subtotal - discount);
    const deliveryFee = getEffectiveDeliveryFee();
    const grandTotal = Math.round((taxable + deliveryFee) * 10) / 10;
    const paidInput = state.amountPaid !== '' ? Number(state.amountPaid) : grandTotal;
    const change = Math.max(0, Number((paidInput - grandTotal).toFixed(2)));

    return `
      <div class="pos-wrapper">
        <!-- BLACK & GOLD GARAGEM MENU & CATEGORY PANE -->
        <div class="pos-catalog-pane garagem-theme">
          <div class="garagem-brand-strip">
            <div style="display: flex; align-items: center; gap: 10px;">
              ${
                state.settings.menu_logo_url
                  ? `<img src="${escHtml(state.settings.menu_logo_url)}" class="garagem-brand-logo-thumb" alt="Brand">`
                  : `<span style="font-size: 22px;">🔥</span>`
              }
              <div>
                <div class="garagem-brand-title">${escHtml(state.settings.menu_brand_name || 'GARAGEM HAM BURGER')}</div>
                <div style="font-size: 10.5px; color: #a1a1aa;">${escHtml(state.settings.menu_brand_tagline || '')}</div>
              </div>
            </div>
            <div style="display: flex; align-items: center; gap: 8px;">
              <button class="pos-cat-pill" style="font-size: 11.5px; padding: 5px 10px;" onclick="state.activeModal = 'held_orders_modal'; renderApp();">
                ⏸ Held (${state.heldOrders.length})
              </button>
              <button class="pos-cat-pill" style="font-size: 11.5px; padding: 5px 10px;" onclick="state.activeModal = 'invoices_modal'; setInvoicesScope(state.invoicesScope || 'today');">
                🧾 Invoices / Cancel (${state.recentOrders.length})
              </button>
              <button class="pos-cat-pill" style="font-size: 11px; padding: 5px 10px; ${(state.dayOverview?.current_day?.status || 'open') === 'closed' ? 'border-color: #ef4444; color: #fca5a5;' : ''}" onclick="state.activeModal = 'day_control_modal'; refreshDayOverview().then(() => renderApp());">
                ${(state.dayOverview?.current_day?.status || 'open') === 'closed' ? '🔒 Day Closed' : '🌅 Day Start/Close'}
              </button>
              <button class="pos-cat-pill" style="font-size: 11px; padding: 5px 10px;" onclick="state.includeLegacyInPOS = !state.includeLegacyInPOS; state.activeCategory = 'all'; renderApp();">
                ${state.includeLegacyInPOS ? 'Garagem Only' : '+ Legacy Items'}
              </button>
              ${
                state.user?.role === 'admin' || state.user?.role === 'manager'
                  ? `<button class="pos-cat-pill" style="font-size: 11px; padding: 5px 10px;" onclick="openEditProductModal(null, state.activeCategory !== 'all' ? Number(state.activeCategory) : null)">➕ Add Item</button>
                     <button class="pos-cat-pill" style="font-size: 11px; padding: 5px 10px; border-color: rgba(239,68,68,0.65); color: #fca5a5;" onclick="openRemoveMenuItemModal()">🗑️ Remove / Khatam</button>`
                  : ''
              }
              <button class="pos-cat-pill" style="font-size: 11px; padding: 5px 10px;" onclick="openPrinterSettingsPanel()">
                🖨️ Printer
              </button>
            </div>
          </div>

          <div class="pos-top-bar">
            <input type="text" class="pos-search-input" placeholder="${t('pos_search_placeholder')}"
              value="${escHtml(state.searchQuery)}" oninput="state.searchQuery = this.value; renderApp();">
            <button class="pos-cat-pill ${Number(state.activeCategory) === 7 ? 'active' : ''}" onclick="state.activeCategory = 7; state.searchQuery = ''; renderApp();">💧 Water Bottles</button>
            <button class="pos-cat-pill" onclick="state.searchQuery = ''; renderApp();">Clear</button>
          </div>

          <div class="pos-categories-bar">
            <button class="pos-cat-pill ${state.activeCategory === 'all' ? 'active' : ''}"
              onclick="state.activeCategory = 'all'; renderApp();">${t('pos_all_categories')} (${baseProducts.length})</button>
            ${visibleCategories
              .map(
                (c) => `
              <button class="pos-cat-pill ${state.activeCategory == c.id ? 'active' : ''}"
                onclick="state.activeCategory = ${c.id}; renderApp();">
                ${escHtml(c.icon || '')} ${escHtml(state.lang === 'ur' && c.name_ur ? c.name_ur : c.name)}
              </button>
            `
              )
              .join('')}
          </div>

          <div class="pos-products-scroll">
            ${
              filtered.length === 0
                ? `<div class="pos-empty-state">
                    <div class="pos-empty-icon">🍽️</div>
                    <div class="pos-empty-title">No Menu Items Available Here</div>
                    <div class="pos-empty-sub">No active items match this category or search filter.</div>
                    <button type="button" class="btn-gold" onclick="state.activeCategory = 'all'; state.searchQuery = ''; renderApp();">Show All Menu Items</button>
                  </div>`
                : `<div class="pos-products-grid">
              ${filtered
                .map((p) => {
                  const activeSizes = (p.sizes || []).filter((s) => s.is_active !== false);
                  const isUnset =
                    activeSizes.length > 0
                      ? activeSizes.every((s) => s.selling_price === null || s.price_status === 'unset')
                      : p.selling_price === null || p.price_status === 'unset';

                  // Render EVERY available size and PKR price clearly without hiding any prices
                  let pricesHtml = '';
                  if (activeSizes.length > 1) {
                    pricesHtml = activeSizes
                      .map((s) =>
                        s.selling_price === null || s.price_status === 'unset'
                          ? `<span class="price-size-badge unset"><span class="sz-lbl">${escHtml(s.size_name)}:</span> <span class="sz-val">${t('price_unset')}</span></span>`
                          : `<span class="price-size-badge"><span class="sz-lbl">${escHtml(s.size_name)}:</span> <span class="sz-val">${formatPKR(s.selling_price)}</span></span>`
                      )
                      .join('');
                  } else {
                    const single = activeSizes[0] || null;
                    const priceVal = single ? single.selling_price : p.selling_price;
                    const sizeLabel = single ? single.size_name : p.size;
                    const showSizeLabel = sizeLabel && !['Deal', 'Single', 'Regular'].includes(sizeLabel);

                    if (priceVal === null || priceVal === undefined || p.price_status === 'unset') {
                      pricesHtml = `<span class="price-size-badge unset">${showSizeLabel ? `<span class="sz-lbl">${escHtml(sizeLabel)}:</span> ` : ''}<span class="sz-val">${t('price_unset')}</span></span>`;
                    } else {
                      pricesHtml = `<span class="price-size-badge single">${showSizeLabel ? `<span class="sz-lbl">${escHtml(sizeLabel)}:</span> ` : ''}<span class="sz-val">${formatPKR(priceVal)}</span></span>`;
                    }
                  }

                  const btnText = isUnset
                    ? `⚠ ${t('price_unset')}`
                    : activeSizes.length > 1
                    ? '🛒 Select Size & Add'
                    : '🛒 Add to Cart';

                  const canManageMenu = state.user?.role === 'admin' || state.user?.role === 'manager';
                  return `
                    <div class="product-card ${isUnset ? 'price-unset-card' : ''}" onclick="handleProductClick(${p.id})">
                      ${
                        canManageMenu
                          ? `<div class="card-admin-actions" onclick="event.stopPropagation();">
                               <button type="button" class="card-admin-mini-btn" title="Edit Item" onclick="event.stopPropagation(); openEditProductModal(${p.id})">✏️</button>
                               <button type="button" class="card-admin-mini-btn del" title="Delete / Khatam Item" onclick="event.stopPropagation(); deleteProductPermanently(${p.id})">🗑️</button>
                             </div>`
                          : ''
                      }
                      <div class="product-card-media">
                        <div class="product-card-img-wrap">
                          ${
                            p.image_url
                              ? `<img src="${escHtml(p.image_url)}" alt="${escHtml(p.name)}" loading="lazy">`
                              : `<div class="product-monogram-placeholder">
                                  <span>${escHtml(p.is_deal ? '🔥' : '🍽️')}</span>
                                  <span class="product-monogram-sub">${escHtml(p.category_name)}</span>
                                </div>`
                          }
                        </div>
                      </div>
                      <div class="product-card-info">
                        <span class="product-card-badge">${escHtml(p.category_name)}</span>
                        <h3 class="product-title">${escHtml(p.name)}</h3>
                        ${p.description ? `<p class="product-sub">${escHtml(p.description)}</p>` : ''}
                      </div>
                      <div class="product-card-footer">
                        <div class="product-prices-wrap">${pricesHtml}</div>
                        <button type="button" class="card-add-cart-btn ${isUnset ? 'unset' : ''}">${btnText}</button>
                      </div>
                    </div>
                  `;
                })
                .join('')}
            </div>`
            }
          </div>
        </div>

        <!-- BILLING & CART PANE -->
        <div class="pos-cart-pane">
          <div class="pos-cart-header">
            <div class="order-type-tabs">
              <div class="order-type-tab ${state.orderType === 'dine_in' ? 'active' : ''}" onclick="setOrderType('dine_in')">🍽️ ${t('pos_order_type_dine')}</div>
              <div class="order-type-tab ${state.orderType === 'takeaway' ? 'active' : ''}" onclick="setOrderType('takeaway')">🛍️ ${t('pos_order_type_takeaway')}</div>
              <div class="order-type-tab ${state.orderType === 'delivery' ? 'active' : ''}" onclick="setOrderType('delivery')">🛵 ${t('pos_order_type_delivery')}</div>
            </div>

            <div class="order-details-bar">
              ${
                state.orderType === 'dine_in'
                  ? `<select onchange="state.selectedTable = this.value;">
                      ${state.tables.map((tb) => `<option value="${tb.id}" ${state.selectedTable == tb.id ? 'selected' : ''}>${escHtml(tb.table_number)} (${tb.capacity} seats - ${tb.status})</option>`).join('')}
                    </select>`
                  : ''
              }
              <input type="text" placeholder="${t('pos_customer_name')}" value="${escHtml(state.customerName)}" oninput="state.customerName = this.value;">
              <input type="text" placeholder="${t('pos_customer_phone')}" value="${escHtml(state.customerPhone)}" oninput="state.customerPhone = this.value;">
            </div>
            ${
              state.orderType === 'dine_in'
                ? `<div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 6px; background: #fff; border: 1px solid var(--border-color); border-radius: var(--radius-sm); padding: 4px 10px;">
                    <span style="font-size: 12px; font-weight: 700; color: var(--text-muted);">👥 Table Guests / Customers:</span>
                    <input type="number" min="1" max="50" style="width: 72px; height: 28px; text-align: center; padding: 0 6px; border: 1px solid var(--border-color); border-radius: 4px; font-size: 12.5px; font-weight: 700;"
                      value="${state.guestCount || 1}" oninput="state.guestCount = Math.max(1, parseInt(this.value, 10) || 1);">
                  </div>`
                : ''
            }
            ${
              state.orderType === 'delivery'
                ? `<input type="text" style="width: 100%; margin-top: 6px; height: 34px; padding: 0 10px; border: 1px solid var(--border-color); border-radius: var(--radius-sm); font-size: 12px;"
                    placeholder="${t('pos_delivery_address')}" value="${escHtml(state.deliveryAddress)}" oninput="state.deliveryAddress = this.value;">`
                : ''
            }
          </div>

          <div class="cart-items-list">
            ${
              state.cart.length === 0
                ? `<div style="text-align: center; color: var(--text-muted); padding: 40px 10px; font-size: 13px;">
                     <div>${t('pos_cart_empty')}</div>
                     ${
                       state.lastSubmittedOrder
                         ? `<button type="button" class="btn-secondary" style="margin-top: 12px; font-size: 12px; padding: 6px 12px;" onclick="openReceiptByOrderId(${state.lastSubmittedOrder.id})">🧾 Open Last Receipt (#${escHtml(state.lastSubmittedOrder.invoice_number)})</button>`
                         : ''
                     }
                   </div>`
                : state.cart
                    .map(
                      (it) => `
                  <div class="cart-item-row" style="flex-direction: column; align-items: stretch; gap: 4px;">
                    <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
                      <div style="flex: 1;">
                        <div class="cart-item-name">${escHtml(it.product_name)}</div>
                        ${it.size ? `<div class="cart-item-size">[${escHtml(it.size)}] @ ${formatPKR(it.unit_price)}</div>` : ''}
                      </div>
                      <div class="cart-item-qty-control">
                        <button class="qty-btn" onclick="changeQty('${escHtml(it.key)}', -1)">-</button>
                        <span class="qty-number">${it.quantity}</span>
                        <button class="qty-btn" onclick="changeQty('${escHtml(it.key)}', 1)">+</button>
                      </div>
                      <div class="cart-item-price">${formatPKR(it.subtotal)}</div>
                    </div>
                    ${
                      it.deal_components && it.deal_components.length > 0
                        ? `<div style="font-size: 11px; color: #475569; background: #fff7ed; padding: 4px 8px; border-radius: 4px; border-left: 2px solid #ea580c;">
                            Includes: ${it.deal_components.map((c) => escHtml(c)).join(', ')}
                          </div>`
                        : ''
                    }
                    ${
                      it.special_instructions
                        ? `<div style="font-size: 11px; color: #b45309;">Note: ${escHtml(it.special_instructions)}</div>`
                        : ''
                    }
                  </div>
                `
                    )
                    .join('')
            }
          </div>

          <div class="pos-cart-summary">
            <div class="summary-row"><span>${t('pos_subtotal')}</span><span>${formatPKR(subtotal)}</span></div>
            <div class="summary-row" style="align-items: center;">
              <span>${t('pos_discount')}</span>
              <input type="number" min="0" style="width: 90px; height: 26px; text-align: right; padding: 0 6px; border: 1px solid var(--border-color); border-radius: 4px;"
                value="${discount}" oninput="state.discount = Math.max(0, Number(this.value) || 0); renderApp();">
            </div>
            ${
              state.orderType === 'delivery'
                ? `<div class="summary-row" style="align-items: center; gap: 6px;">
                     <span>${t('pos_delivery_fee')}</span>
                     <div style="display: flex; align-items: center; gap: 4px;">
                       ${[0, 50, 100, 150, 200].map((fee) => `<button type="button" onclick="state.deliveryCharges = ${fee}; renderApp();" style="padding: 2px 6px; font-size: 10.5px; font-weight: 700; border-radius: 4px; border: 1px solid ${deliveryFee === fee ? '#ea580c' : 'var(--border-color)'}; background: ${deliveryFee === fee ? '#fff7ed' : '#fff'}; color: ${deliveryFee === fee ? '#ea580c' : '#475569'}; cursor: pointer;">${fee === 0 ? 'Free' : fee}</button>`).join('')}
                       <input type="number" min="0" style="width: 68px; height: 26px; text-align: right; padding: 0 6px; border: 1px solid var(--border-color); border-radius: 4px; font-weight: 700;"
                         value="${deliveryFee}" oninput="state.deliveryCharges = Math.max(0, Number(this.value) || 0); renderApp();">
                     </div>
                   </div>`
                : ''
            }
            <div class="summary-row bold"><span>${t('pos_grand_total')}</span><span class="val-orange">${formatPKR(grandTotal)}</span></div>

            <div class="payment-method-selector">
              <button class="pay-btn ${state.paymentMethod === 'cash' ? 'active' : ''}" onclick="setPaymentMethod('cash')">💵 ${t('pos_pay_cash')}</button>
              <button class="pay-btn ${state.paymentMethod === 'jazzcash' ? 'active' : ''}" onclick="setPaymentMethod('jazzcash')">📱 ${t('pos_pay_jazzcash')}</button>
              <button class="pay-btn ${state.paymentMethod === 'easypaisa' ? 'active' : ''}" onclick="setPaymentMethod('easypaisa')">📱 ${t('pos_pay_easypaisa')}</button>
              <button class="pay-btn ${state.paymentMethod === 'card' ? 'active' : ''}" onclick="setPaymentMethod('card')">💳 ${t('pos_pay_card')}</button>
              <button class="pay-btn ${state.paymentMethod === 'online' ? 'active' : ''}" onclick="setPaymentMethod('online')">🌐 Online</button>
              <button class="pay-btn ${state.paymentMethod === 'credit' ? 'active' : ''}" onclick="setPaymentMethod('credit')">📝 ${t('pos_pay_credit')}</button>
            </div>
            ${
              state.paymentMethod === 'credit'
                ? (() => {
                    const kCust = state.selectedKhataCustomerId
                      ? (state.customers || []).find((c) => Number(c.id) === Number(state.selectedKhataCustomerId))
                      : null;
                    return kCust
                      ? `<div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; background: #fffbeb; border: 1.5px solid #f59e0b; border-radius: 8px; padding: 6px 10px; margin-bottom: 8px; font-size: 12px;">
                           <span>📝 Khata: <strong>${escHtml(kCust.full_name)}</strong> <span style="color: #b45309;">(Baqi: ${formatPKR(kCust.current_balance || 0)})</span></span>
                           <button type="button" class="btn-secondary" style="padding: 2px 8px; font-size: 11px;" onclick="openKhataCustomerPicker('pos', null)">🔄 Naam Badlein</button>
                         </div>`
                      : `<div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; background: #fef2f2; border: 1.5px dashed #ef4444; border-radius: 8px; padding: 6px 10px; margin-bottom: 8px; font-size: 12px;">
                           <span style="color: #b91c1c;">📝 Khata Customer select karein:</span>
                           <button type="button" class="btn-primary" style="padding: 3px 9px; font-size: 11px;" onclick="openKhataCustomerPicker('pos', null)">👤 Naam Chunein</button>
                         </div>`;
                  })()
                : ''
            }

            <div style="display: flex; gap: 8px; margin-bottom: 10px;">
              <input type="number" style="flex: 1; height: 36px; padding: 0 10px; border: 1px solid var(--border-color); border-radius: var(--radius-sm); font-size: 13px;"
                placeholder="${t('pos_amount_received')}" value="${state.amountPaid}" oninput="state.amountPaid = this.value; renderApp();">
              <div style="flex: 1; height: 36px; background: #e2e8f0; border-radius: var(--radius-sm); display: flex; align-items: center; justify-content: space-between; padding: 0 10px; font-size: 12px; font-weight: 700;">
                <span>Change:</span>
                <span style="color: var(--primary); font-size: 14px;">${formatPKR(change)}</span>
              </div>
            </div>

            <div style="display: flex; gap: 6px;">
              <button onclick="clearCart()" title="Clear Cart" style="padding: 0 12px; background: #fee2e2; color: #dc2626; border: none; border-radius: var(--radius-md); font-weight: 700; cursor: pointer;">🗑️</button>
              <button onclick="holdCurrentOrder()" title="Hold Order" style="padding: 0 12px; background: #fef3c7; color: #b45309; border: none; border-radius: var(--radius-md); font-weight: 700; cursor: pointer;">⏸</button>
              <button class="checkout-btn" ${state.orderSubmitting ? 'disabled' : ''} onclick="submitOrder()"><span>${state.orderSubmitting ? '⏳ Placing Order...' : `🖨️ ${t('pos_btn_checkout')}`}</span></button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // ==========================================================================
  // VIEW: GARAGEM ADMIN MENU MANAGEMENT & BLACK-GOLD MENU SHOWCASE
  // ==========================================================================
  function renderProductsView() {
    const sum = state.menuSummary || {};
    const brandName = state.settings.menu_brand_name || 'GARAGEM HAM BURGER';

    return `
      <div class="page-container">
        <!-- Brand Header & Import Summary Banner -->
        <div class="card-box" style="margin-bottom: 16px; background: linear-gradient(135deg, #09090d 0%, #181822 100%); color: #ffffff; border: 1.5px solid #d4af37;">
          <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 16px;">
            <div style="display: flex; align-items: center; gap: 14px;">
              ${
                state.settings.menu_logo_url
                  ? `<img src="${escHtml(state.settings.menu_logo_url)}" style="width: 56px; height: 56px; border-radius: 12px; object-fit: cover; border: 2px solid #d4af37;">`
                  : `<div style="width: 56px; height: 56px; border-radius: 12px; background: #272732; border: 2px solid #d4af37; display: flex; align-items: center; justify-content: center; font-size: 28px;">🍔</div>`
              }
              <div>
                <div style="font-size: 20px; font-weight: 900; letter-spacing: 1.5px; color: #fbbf24;">${escHtml(brandName)}</div>
                <div style="font-size: 12px; color: #a1a1aa;">${escHtml(state.settings.menu_brand_tagline || '')}</div>
              </div>
            </div>

            <div style="display: flex; gap: 10px; flex-wrap: wrap;">
              <button class="btn-secondary" onclick="triggerLogoUpload()">🖼️ Edit Logo</button>
              <button class="btn-secondary" onclick="window.open('/api/products/export', '_blank')">📥 Export CSV</button>
              <button class="btn-secondary" style="border-color: rgba(239,68,68,0.65); color: #fca5a5; background: rgba(127,29,29,0.35);" onclick="openRemoveMenuItemModal()">🗑️ Remove / Khatam Item</button>
              <button class="btn-primary" style="background: #d4af37; color: #09090d;" onclick="openEditProductModal(null, state.adminCategoryFilter !== 'all' ? Number(state.adminCategoryFilter) : null)">➕ Add Product / Deal</button>
            </div>
          </div>

          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(145px, 1fr)); gap: 10px; margin-top: 16px;">
            <div style="background: rgba(255,255,255,0.05); padding: 10px 12px; border-radius: 8px; border: 1px solid rgba(212,175,55,0.3);">
              <div style="font-size: 11px; color: #a1a1aa;">Categories</div>
              <div style="font-size: 18px; font-weight: 800; color: #fbbf24;">${sum.total_categories ?? 14}</div>
            </div>
            <div style="background: rgba(255,255,255,0.05); padding: 10px 12px; border-radius: 8px; border: 1px solid rgba(212,175,55,0.3);">
              <div style="font-size: 11px; color: #a1a1aa;">Garagem Products</div>
              <div style="font-size: 18px; font-weight: 800; color: #ffffff;">${sum.total_products ?? 71}</div>
            </div>
            <div style="background: rgba(255,255,255,0.05); padding: 10px 12px; border-radius: 8px; border: 1px solid rgba(212,175,55,0.3);">
              <div style="font-size: 11px; color: #a1a1aa;">Size / Option SKUs</div>
              <div style="font-size: 18px; font-weight: 800; color: #ffffff;">${sum.total_size_variations ?? 0}</div>
            </div>
            <div style="background: rgba(255,255,255,0.05); padding: 10px 12px; border-radius: 8px; border: 1px solid rgba(212,175,55,0.3);">
              <div style="font-size: 11px; color: #a1a1aa;">Deals & Birthday</div>
              <div style="font-size: 18px; font-weight: 800; color: #fbbf24;">${sum.total_deals ?? 16}</div>
            </div>
            <div style="background: rgba(245,158,11,0.12); padding: 10px 12px; border-radius: 8px; border: 1px solid rgba(245,158,11,0.5); cursor: pointer;" onclick="state.adminMenuTab='table'; state.adminQuickFilter='unset'; renderApp();">
              <div style="font-size: 11px; color: #fcd34d;">Unset Prices</div>
              <div style="font-size: 18px; font-weight: 800; color: #fbbf24;">${sum.products_without_confirmed_prices?.length ?? 5}</div>
            </div>
            <div style="background: rgba(239,68,68,0.12); padding: 10px 12px; border-radius: 8px; border: 1px solid rgba(239,68,68,0.4); cursor: pointer;" onclick="state.adminMenuTab='table'; state.adminQuickFilter='review'; renderApp();">
              <div style="font-size: 11px; color: #fca5a5;">Flagged for Review</div>
              <div style="font-size: 18px; font-weight: 800; color: #f87171;">${sum.entries_requiring_review?.length ?? 0}</div>
            </div>
          </div>
        </div>

        <!-- Admin Menu Sub-Tabs -->
        <div class="subtabs-bar">
          <button class="subtab-btn ${state.adminMenuTab === 'table' ? 'active' : ''}" onclick="state.adminMenuTab = 'table'; renderApp();">📋 Admin Menu Management Table</button>
          <button class="subtab-btn ${state.adminMenuTab === 'board' ? 'active' : ''}" onclick="state.adminMenuTab = 'board'; renderApp();">Menu Preview</button>
          <button class="subtab-btn ${state.adminMenuTab === 'categories' ? 'active' : ''}" onclick="state.adminMenuTab = 'categories'; renderApp();">🏷️ Manage Categories</button>
          <button class="subtab-btn ${state.adminMenuTab === 'history' ? 'active' : ''}" onclick="state.adminMenuTab = 'history'; renderApp();">📜 Price Audit History (${state.priceHistory.length})</button>
        </div>

        ${renderAdminMenuTabContent()}
      </div>
    `;
  }

  function renderAdminMenuTabContent() {
    if (state.adminMenuTab === 'board') {
      const cats = state.categories.filter((c) => {
        if (c.is_active === false) return false;
        if (c.menu_source === 'garagem_ham_burger' || [6, 7].includes(Number(c.id))) return true;
        return state.products.some((p) => Number(p.category_id) === Number(c.id) && p.is_active !== false && p.menu_source === 'garagem_ham_burger');
      });
      return `
        <div class="garagem-board">
          <div class="garagem-board-header">
            ${
              state.settings.menu_logo_url
                ? `<img src="${escHtml(state.settings.menu_logo_url)}" style="width: 72px; height: 72px; border-radius: 14px; border: 2px solid #d4af37; object-fit: cover; margin-bottom: 10px;">`
                : ''
            }
            <div class="garagem-board-title">${escHtml(state.settings.menu_brand_name || 'GARAGEM HAM BURGER')}</div>
            <div style="font-size: 13px; color: #d4af37; margin-top: 4px;">${escHtml(state.settings.menu_brand_tagline || '')}</div>
          </div>

          <div class="garagem-board-grid">
            ${cats
              .map((cat) => {
                const items = state.products.filter((p) => Number(p.category_id) === Number(cat.id) && p.is_active !== false && (p.menu_source === 'garagem_ham_burger' || [6, 7].includes(Number(cat.id))));
                if (items.length === 0) return '';
                return `
                  <div class="garagem-section-box">
                    <div class="garagem-section-heading">
                      <span>${escHtml(cat.icon || '🔥')} ${escHtml(cat.name)}</span>
                      <span style="font-size: 11px;">${items.length} Items</span>
                    </div>
                    <div>
                      ${items
                        .map((item) => {
                          const sizes = (item.sizes || []).filter((s) => s.is_active !== false);
                          const priceCol =
                            sizes.length > 1
                              ? sizes.map((s) => `${escHtml(s.size_name)}: ${s.selling_price === null ? 'UNSET' : formatPKR(s.selling_price)}`).join('<br>')
                              : item.selling_price === null
                              ? '<span style="color: #fb923c;">UNSET</span>'
                              : formatPKR(item.selling_price);
                          return `
                            <div class="garagem-menu-row" onclick="openEditProductModal(${item.id})">
                              ${
                                item.image_url
                                  ? `<img src="${escHtml(item.image_url)}" style="width: 44px; height: 44px; border-radius: 8px; object-fit: contain; background: #0a0a0e; border: 1px solid #d4af37; flex-shrink: 0;">`
                                  : ''
                              }
                              <div style="flex: 1;">
                                <div class="garagem-menu-item-name">${escHtml(item.name)}</div>
                                ${item.description ? `<div class="garagem-menu-item-desc">${escHtml(item.description)}</div>` : ''}
                              </div>
                              <div class="garagem-menu-price-col">${priceCol}</div>
                              ${
                                state.user?.role === 'admin' || state.user?.role === 'manager'
                                  ? `<button type="button" class="card-admin-mini-btn del" title="Delete / Khatam Item" onclick="event.stopPropagation(); deleteProductPermanently(${item.id})" style="margin-left: 6px; flex-shrink: 0;">🗑️</button>`
                                  : ''
                              }
                            </div>
                          `;
                        })
                        .join('')}
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>
      `;
    }

    if (state.adminMenuTab === 'categories') {
      return `
        <div class="card-box">
          <div class="card-header-flex">
            <h3 class="card-title">Product Categories (${state.categories.length})</h3>
            <button class="btn-primary" onclick="state.activeModal = 'category_modal'; renderApp();">➕ Add Category</button>
          </div>
          <table class="data-table">
            <thead>
              <tr><th>Icon</th><th>Category Name</th><th>Urdu Name</th><th>Source</th><th>Products</th><th>Status</th><th>Actions</th></tr>
            </thead>
            <tbody>
              ${state.categories
                .map((c) => {
                  const cnt = state.products.filter((p) => p.category_id === c.id && p.is_active !== false).length;
                  return `
                    <tr>
                      <td style="font-size: 20px;">${escHtml(c.icon || '🍽️')}</td>
                      <td><strong>${escHtml(c.name)}</strong></td>
                      <td>${escHtml(c.name_ur || '')}</td>
                      <td><span class="badge badge-info">${escHtml(c.menu_source || 'custom')}</span></td>
                      <td>${cnt}</td>
                      <td><span class="badge ${c.is_active !== false ? 'badge-success' : 'badge-danger'}">${c.is_active !== false ? 'ACTIVE' : 'ARCHIVED'}</span></td>
                      <td>
                        <button class="btn-secondary" style="padding: 4px 10px; font-size: 12px; color: #b45309; border-color: #fcd34d;" onclick="openEditProductModal(null, ${c.id})">➕ Add Item</button>
                        <button class="btn-secondary" style="padding: 4px 10px; font-size: 12px;" onclick="state.editingCategoryId=${c.id}; state.activeModal='category_modal'; renderApp();">Edit</button>
                        <button class="btn-secondary" style="padding: 4px 10px; font-size: 12px;" onclick="archiveCategory(${c.id}, ${c.is_active !== false})">${c.is_active !== false ? 'Archive' : 'Activate'}</button>
                        <button class="btn-secondary" style="padding: 4px 10px; font-size: 12px; color: #dc2626; border-color: #fecaca;" onclick="deleteCategoryPermanently(${c.id}, ${cnt})">🗑️ Delete</button>
                      </td>
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      `;
    }

    if (state.adminMenuTab === 'history') {
      return `
        <div class="card-box">
          <h3 class="card-title" style="margin-bottom: 14px;">📜 Price Audit History</h3>
          ${
            state.priceHistory.length === 0
              ? `<p style="color: var(--text-muted); font-size: 13px;">No manual price changes recorded yet. Initial baseline prices are preserved.</p>`
              : `<table class="data-table">
                  <thead><tr><th>Product</th><th>Size</th><th>Old Price</th><th>New Price</th><th>Changed By</th><th>Reason</th><th>Timestamp</th></tr></thead>
                  <tbody>
                    ${state.priceHistory
                      .map(
                        (h) => `
                      <tr>
                        <td><strong>${escHtml(h.product_name)}</strong></td>
                        <td>${escHtml(h.size_name || 'Standard')}</td>
                        <td>${h.old_price === null ? '<span class="badge badge-warning">UNSET</span>' : formatPKR(h.old_price)}</td>
                        <td><strong style="color: var(--primary);">${h.new_price === null ? 'UNSET' : formatPKR(h.new_price)}</strong></td>
                        <td>${escHtml(h.changed_by_name)}</td>
                        <td>${escHtml(h.reason || '')}</td>
                        <td>${new Date(h.changed_at).toLocaleString()}</td>
                      </tr>
                    `
                      )
                      .join('')}
                  </tbody>
                </table>`
          }
        </div>
      `;
    }

    // DEFAULT: ADMIN MENU MANAGEMENT TABLE VIEW
    let list = [...state.products];
    if (state.adminQuickFilter === 'garagem') {
      list = list.filter((p) => (p.menu_source === 'garagem_ham_burger' || [6, 7].includes(Number(p.category_id))) && p.is_active !== false);
    } else if (state.adminQuickFilter === 'unset') {
      list = list.filter((p) => p.price_status === 'unset' || (p.sizes || []).some((s) => s.selling_price === null));
    } else if (state.adminQuickFilter === 'review') {
      list = list.filter((p) => p.needs_review);
    } else if (state.adminQuickFilter === 'deals') {
      list = list.filter((p) => p.is_deal);
    } else if (state.adminQuickFilter === 'nophoto') {
      list = list.filter((p) => !p.image_url && p.menu_source === 'garagem_ham_burger');
    } else if (state.adminQuickFilter === 'archived') {
      list = list.filter((p) => p.is_active === false);
    }

    if (state.adminCategoryFilter !== 'all') {
      list = list.filter((p) => p.category_id === Number(state.adminCategoryFilter));
    }
    if (state.adminSearch) {
      const q = state.adminSearch.toLowerCase();
      list = list.filter((p) => p.name.toLowerCase().includes(q) || (p.description && p.description.toLowerCase().includes(q)));
    }

    return `
      <div class="card-box">
        <div style="display: flex; gap: 10px; flex-wrap: wrap; align-items: center; margin-bottom: 14px;">
          <input type="text" class="form-control" style="max-width: 280px;" placeholder="Search products or deals..."
            value="${escHtml(state.adminSearch)}" oninput="state.adminSearch = this.value; renderApp();">
          <select class="form-control" style="max-width: 220px;" onchange="state.adminCategoryFilter = this.value; renderApp();">
            <option value="all">All Categories</option>
            ${state.categories.filter((c) => c.is_active !== false).map((c) => `<option value="${c.id}" ${state.adminCategoryFilter == c.id ? 'selected' : ''}>${escHtml(c.name)}</option>`).join('')}
          </select>
          <div style="display: flex; gap: 6px; flex-wrap: wrap;">
            ${[
              ['garagem', 'Garagem Menu'],
              ['all', 'All Items (Incl. Legacy)'],
              ['deals', 'Deals Only'],
              ['unset', 'Unset Prices'],
              ['review', 'Needs Review'],
              ['nophoto', 'No Photo'],
              ['archived', 'Archived'],
            ]
              .map(
                ([k, label]) => `
              <button class="subtab-btn ${state.adminQuickFilter === k ? 'active' : ''}" style="padding: 6px 10px; font-size: 12px;"
                onclick="state.adminQuickFilter = '${k}'; renderApp();">${label}</button>
            `
              )
              .join('')}
          </div>
        </div>

        <div style="overflow-x: auto;">
          <table class="data-table">
            <thead>
              <tr>
                <th>Image</th>
                <th>Product Name & Details</th>
                <th>Category</th>
                <th>Sizes & Prices (PKR)</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${list
                .map((p) => {
                  const sizes = p.sizes || [];
                  return `
                    <tr>
                      <td style="width: 120px;">
                        <div style="display: flex; align-items: center; gap: 6px;">
                          ${
                            p.image_url
                              ? `<img src="${escHtml(p.image_url)}" class="img-thumb-44" alt="">`
                              : `<div class="img-thumb-44" style="display: flex; align-items: center; justify-content: center; font-size: 11px; color: #94a3b8;">None</div>`
                          }
                          <div style="display: flex; flex-direction: column; gap: 3px;">
                            <button class="btn-secondary" style="padding: 2px 6px; font-size: 11px;" onclick="triggerProductImageUpload(${p.id})">${p.image_url ? 'Replace' : 'Upload'}</button>
                            ${p.image_url ? `<button class="btn-secondary" style="padding: 2px 6px; font-size: 10px; color: #dc2626;" onclick="removeProductImage(${p.id})">Remove</button>` : ''}
                          </div>
                        </div>
                      </td>
                      <td>
                        <strong>${escHtml(p.name)}</strong>
                        ${p.is_deal ? `<span class="badge badge-warning" style="margin-left: 4px;">DEAL</span>` : ''}
                        ${p.track_stock ? `<span class="badge badge-info" style="margin-left: 4px;">BOTTLE STOCK</span>` : ''}
                        ${p.needs_review ? `<span class="badge badge-danger" style="margin-left: 4px;" title="${escHtml(p.review_notes || '')}">REVIEW</span>` : ''}
                        ${p.description ? `<br><small style="color: var(--text-muted);">${escHtml(p.description)}</small>` : ''}
                        ${p.review_notes ? `<br><small style="color: #b91c1c;">⚠ ${escHtml(p.review_notes)}</small>` : ''}
                      </td>
                      <td><span class="badge badge-info">${escHtml(p.category_name)}</span></td>
                      <td>
                        ${
                          sizes.length > 0
                            ? sizes
                                .map((s) =>
                                  s.selling_price === null
                                    ? `<div style="margin: 2px 0;"><span class="badge badge-danger">${escHtml(s.size_name)}: UNSET</span> <button class="btn-secondary" style="padding: 1px 6px; font-size: 11px;" onclick="quickSetUnsetPrice(${p.id}, ${s.id})">Set Price</button></div>`
                                    : `<div style="margin: 2px 0;"><span class="badge badge-warning">${escHtml(s.size_name)}: ${formatPKR(s.selling_price)}</span></div>`
                                )
                                .join('')
                            : p.selling_price === null
                            ? `<span class="badge badge-danger">UNSET</span> <button class="btn-secondary" style="padding: 1px 6px; font-size: 11px;" onclick="quickSetUnsetPrice(${p.id}, null)">Set Price</button>`
                            : `<strong>${formatPKR(p.selling_price)}</strong>`
                        }
                      </td>
                      <td>
                        <span class="badge ${p.is_active !== false ? 'badge-success' : 'badge-danger'}">${p.is_active !== false ? 'ACTIVE' : 'ARCHIVED'}</span>
                        ${p.has_recipe ? `<br><small style="color: var(--success); font-weight: 700;">✔ Recipe Linked</small>` : ''}
                      </td>
                      <td>
                        <div style="display: flex; flex-direction: column; gap: 4px;">
                          <button class="btn-secondary" style="padding: 4px 10px; font-size: 12px;" onclick="openEditProductModal(${p.id})">✏️ Edit</button>
                          <button class="btn-secondary" style="padding: 4px 10px; font-size: 12px;" onclick="toggleProductActive(${p.id}, ${p.is_active !== false})">${p.is_active !== false ? '🗄️ Archive' : '✅ Activate'}</button>
                          <button class="btn-secondary" style="padding: 4px 10px; font-size: 12px; color: #dc2626; border-color: #fecaca;" onclick="deleteProductPermanently(${p.id})">🗑️ Delete / Khatam</button>
                        </div>
                      </td>
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  // ==========================================================================
  // VIEW: KITCHEN DISPLAY (KDS)
  // ==========================================================================
  function renderKitchenView() {
    const activeTickets = state.kdsTickets.filter((tk) => tk.status !== 'completed' && tk.status !== 'cancelled');
    return `
      <div class="page-container">
        <div class="card-header-flex" style="margin-bottom: 20px;">
          <div>
            <h2>${t('kds_live_tickets')}</h2>
            <p style="font-size: 13px; color: var(--text-muted);">Live order dispatching including Deal item breakdowns</p>
          </div>
          <button class="btn-action-header" onclick="loadRouteData().then(() => renderApp())">🔄 Refresh Tickets</button>
        </div>

        <div class="kds-grid">
          ${
            activeTickets.length === 0
              ? `<div class="card-box" style="grid-column: 1 / -1; text-align: center; padding: 50px;"><h3>🎉 Kitchen is clear! No active orders pending.</h3></div>`
              : activeTickets
                  .map(
                    (tk) => `
                  <div class="kds-ticket-card ${escHtml(tk.status)}">
                    <div class="kds-header">
                      <div class="kds-ticket-id">${escHtml(tk.order_number)} [${escHtml((tk.order_type || '').toUpperCase())}]</div>
                      <div class="kds-timer">${escHtml(tk.table_number || 'Counter')}</div>
                    </div>
                    <div class="kds-items-list">
                      ${(tk.items || [])
                        .map(
                          (it) => `
                        <div class="kds-item-line" style="flex-direction: column; align-items: stretch;">
                          <div><span class="kds-item-qty">${it.quantity}x</span> <strong>${escHtml(it.name)}</strong></div>
                          ${it.notes ? `<div style="font-size: 11.5px; color: #b45309; margin-top: 2px;">${escHtml(it.notes)}</div>` : ''}
                        </div>
                      `
                        )
                        .join('')}
                    </div>
                    <div class="kds-actions-bar" style="display: flex; gap: 6px; flex-wrap: wrap;">
                      ${
                        tk.status === 'pending'
                          ? `<button class="kds-action-btn" style="flex: 1; background: #ea580c; color: #fff;" onclick="updateTicketStatus(${tk.id}, 'preparing')">🔥 ${t('kds_mark_preparing')}</button>`
                          : tk.status === 'preparing'
                          ? `<button class="kds-action-btn" style="flex: 1; background: #16a34a; color: #fff;" onclick="updateTicketStatus(${tk.id}, 'ready')">✅ ${t('kds_mark_ready')}</button>`
                          : `<button class="kds-action-btn" style="flex: 1; background: #0284c7; color: #fff;" onclick="updateTicketStatus(${tk.id}, 'served')">🍽️ ${t('kds_mark_served')}</button>`
                      }
                      ${
                        tk.order_id
                          ? `<button class="kds-action-btn" style="background: #fee2e2; color: #dc2626; padding: 8px 12px;" onclick="openCancelOrderModal(${tk.order_id})">❌ Cancel</button>`
                          : ''
                      }
                    </div>
                  </div>
                `
                  )
                  .join('')
          }
        </div>
      </div>
    `;
  }

  // ==========================================================================
  // VIEW: RESTAURANT MENU GALLERY (BOTH ORIGINAL POSTERS)
  // ==========================================================================
  function renderMenuGalleryView() {
    const posters = [...(state.menuGallery || [])].sort((a, b) => a.slot - b.slot);
    const brandName = state.settings.menu_brand_name || 'GARAGEM HAM BURGER';

    return `
      <div class="page-container">
        <div class="card-box" style="margin-bottom: 20px; background: linear-gradient(135deg, #09090d 0%, #171720 100%); border: 2px solid #d4af37; color: #ffffff;">
          <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 16px;">
            <div style="display: flex; align-items: center; gap: 14px;">
              ${
                state.settings.menu_logo_url
                  ? `<img src="${escHtml(state.settings.menu_logo_url)}" style="width: 58px; height: 58px; border-radius: 12px; object-fit: cover; border: 2px solid #d4af37;">`
                  : `<div style="font-size: 36px;">🍔</div>`
              }
              <div>
                <h2 style="font-size: 22px; font-weight: 900; letter-spacing: 1px; color: #fbbf24; margin: 0;">
                  ${escHtml(brandName)} — Restaurant Menu Gallery
                </h2>
                <div style="font-size: 12.5px; color: #a1a1aa; margin-top: 4px;">
                  ${escHtml(state.settings.address || '')} • ${escHtml(state.settings.phone || '')}
                </div>
              </div>
            </div>

            <div style="display: flex; gap: 8px; flex-wrap: wrap;">
              <button class="btn-gold-outline" onclick="printMenuPosters([1])">🖨️ Print Menu Image 1</button>
              <button class="btn-gold-outline" onclick="printMenuPosters([2])">🖨️ Print Menu Image 2</button>
              <button class="btn-gold" onclick="printMenuPosters([1, 2])">🖨️ Print Both Menu Images</button>
            </div>
          </div>
        </div>

        <div class="menu-gallery-grid">
          ${posters
            .map(
              (p) => `
            <div class="gallery-poster-card">
              <div class="gallery-poster-head">
                <div>
                  <div class="gallery-poster-title">Menu Image ${p.slot}</div>
                  <div class="gallery-poster-meta">${escHtml(p.title)} • ${p.width || '?'}×${p.height || '?'} (${Math.round((p.size_bytes || 0) / 1024)} KB)</div>
                </div>
                <span class="badge badge-warning" style="background: rgba(212,175,55,0.2); color: #fbbf24;">Original High-Res</span>
              </div>

              <div class="gallery-poster-img-box" onclick="openMenuLightbox(${p.slot})" title="Click to open Full-Screen Zoom Preview">
                <img src="${escHtml(p.file_path)}" alt="${escHtml(p.title)}">
              </div>

              <div class="gallery-poster-actions">
                <button class="btn-gold" onclick="openMenuLightbox(${p.slot})">🔍 Full Screen & Zoom</button>
                <button class="btn-gold-outline" onclick="printMenuPosters([${p.slot}])">🖨️ Print Menu Image ${p.slot}</button>
                <button class="btn-gold-outline" onclick="downloadMenuPoster(${p.slot})">💾 Save / Export</button>
                ${
                  state.user?.role === 'admin' || state.user?.role === 'manager'
                    ? `<button class="btn-gold-outline" onclick="replaceMenuPoster(${p.slot})">🔄 Replace Image</button>`
                    : ''
                }
              </div>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
    `;
  }

  // ==========================================================================
  // VIEW: DASHBOARD
  // ==========================================================================
  function renderDashboardView() {
    const d = state.dashboardData;
    if (!d) return `<div class="page-container">Loading verified financial metrics...</div>`;

    return `
      <div class="page-container">
        <!-- Quick Menu Showcase Banner with VIEW RESTAURANT MENU Button -->
        <div class="card-box" style="margin-bottom: 18px; background: linear-gradient(135deg, #09090d 0%, #171722 100%); border: 1.5px solid #d4af37; color: #ffffff; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 14px;">
          <div style="display: flex; align-items: center; gap: 12px;">
            ${
              state.settings.menu_logo_url
                ? `<img src="${escHtml(state.settings.menu_logo_url)}" style="width: 46px; height: 46px; border-radius: 10px; object-fit: cover; border: 1.5px solid #d4af37;">`
                : `<span style="font-size: 28px;">🍔</span>`
            }
            <div>
              <div style="font-size: 16px; font-weight: 900; color: #fbbf24; letter-spacing: 0.8px;">${escHtml(state.settings.menu_brand_name || 'GARAGEM HAM BURGER')}</div>
              <div style="font-size: 12px; color: #a1a1aa;">Original Official Menu Posters &amp; Live POS Counter</div>
            </div>
          </div>
          <div style="display: flex; gap: 10px; flex-wrap: wrap;">
            <button class="btn-gold" style="padding: 10px 20px; font-size: 13.5px;" onclick="navigateTo('menu_gallery')">
              🖼️ ${t('view_restaurant_menu')}
            </button>
            <button class="btn-gold-outline" style="padding: 10px 16px;" onclick="navigateTo('pos')">
              🛒 ${t('dash_open_pos')}
            </button>
          </div>
        </div>
        <div class="dash-kpi-grid">
          <div class="kpi-card">
            <div class="kpi-icon orange">💵</div>
            <div class="kpi-content">
              <div class="kpi-title">${t('dash_today_sales')}</div>
              <div class="kpi-value">${formatPKR(d.today.sales)}</div>
              <div class="kpi-subtitle">${d.today.orders_count} orders completed</div>
            </div>
          </div>
          <div class="kpi-card">
            <div class="kpi-icon green">📈</div>
            <div class="kpi-content">
              <div class="kpi-title">${t('dash_gross_profit')}</div>
              <div class="kpi-value">${formatPKR(d.today.gross_profit)}</div>
              <div class="kpi-subtitle">Verified against sales</div>
            </div>
          </div>
          <div class="kpi-card">
            <div class="kpi-icon red">💸</div>
            <div class="kpi-content">
              <div class="kpi-title">${t('dash_today_expenses')}</div>
              <div class="kpi-value">${formatPKR(d.today.expenses)}</div>
              <div class="kpi-subtitle">Operations & utilities</div>
            </div>
          </div>
          <div class="kpi-card">
            <div class="kpi-icon purple">🎯</div>
            <div class="kpi-content">
              <div class="kpi-title">${t('dash_net_profit')}</div>
              <div class="kpi-value">${formatPKR(d.today.net_profit)}</div>
              <div class="kpi-subtitle">Verified net margin</div>
            </div>
          </div>
        </div>

        <div class="dash-kpi-grid">
          ${(() => {
            const pb = d.today.payment_breakdown || {
              cash: { count: 0, amount: 0 },
              jazzcash: { count: 0, amount: 0 },
              easypaisa: { count: 0, amount: 0 },
              card: { count: 0, amount: 0 },
              online: { count: 0, amount: 0 },
              online_total: { count: 0, amount: 0 },
              credit: { count: 0, amount: 0 },
              total_collected: d.today.sales || 0,
            };
            return `
              <div class="kpi-card" style="border-left: 4px solid #16a34a;">
                <div class="kpi-icon green">💵</div>
                <div class="kpi-content">
                  <div class="kpi-title">Aaj Ka Cash Received</div>
                  <div class="kpi-value" id="dash-cash-today" style="color: #15803d;">${formatPKR(pb.cash.amount)}</div>
                  <div class="kpi-subtitle">${pb.cash.count} Cash orders aaj</div>
                </div>
              </div>
              <div class="kpi-card" style="border-left: 4px solid #dc2626;">
                <div class="kpi-icon red">📱</div>
                <div class="kpi-content">
                  <div class="kpi-title">Aaj Ka JazzCash</div>
                  <div class="kpi-value" id="dash-jazzcash-today" style="color: #b91c1c;">${formatPKR(pb.jazzcash.amount)}</div>
                  <div class="kpi-subtitle">${pb.jazzcash.count} JazzCash payments aaj</div>
                </div>
              </div>
              <div class="kpi-card" style="border-left: 4px solid #2563eb;">
                <div class="kpi-icon blue">🌐</div>
                <div class="kpi-content">
                  <div class="kpi-title">Total Online (JazzCash + EasyPaisa + Card)</div>
                  <div class="kpi-value" id="dash-online-today" style="color: #1d4ed8;">${formatPKR(pb.online_total.amount)}</div>
                  <div class="kpi-subtitle">EasyPaisa: ${formatPKR(pb.easypaisa.amount)} • Card/Online: ${formatPKR((pb.card.amount || 0) + (pb.online.amount || 0))}</div>
                </div>
              </div>
              <div class="kpi-card" style="border-left: 4px solid #d97706;">
                <div class="kpi-icon orange">💰</div>
                <div class="kpi-content">
                  <div class="kpi-title">Cash + Online Wasool (Aaj)</div>
                  <div class="kpi-value">${formatPKR(pb.total_collected)}</div>
                  <div class="kpi-subtitle">Khata Unpaid Aaj: ${formatPKR(pb.credit.amount)} (${pb.credit.count})</div>
                </div>
              </div>
            `;
          })()}
        </div>

        <div class="dash-kpi-grid">
          <div class="kpi-card">
            <div class="kpi-icon blue">📦</div>
            <div class="kpi-content">
              <div class="kpi-title">${t('dash_stock_value')}</div>
              <div class="kpi-value">${formatPKR(d.counts.stock_value)}</div>
              <div class="kpi-subtitle">${d.counts.products} total products in DB</div>
            </div>
          </div>
          <div class="kpi-card">
            <div class="kpi-icon red">⚠️</div>
            <div class="kpi-content">
              <div class="kpi-title">${t('dash_low_stock_alert')}</div>
              <div class="kpi-value">${d.counts.low_stock} items</div>
              <div class="kpi-subtitle">Ingredients below minimum</div>
            </div>
          </div>
          <div class="kpi-card">
            <div class="kpi-icon orange">🚛</div>
            <div class="kpi-content">
              <div class="kpi-title">${t('dash_supplier_pending')}</div>
              <div class="kpi-value">${formatPKR(d.counts.supplier_pending)}</div>
              <div class="kpi-subtitle">Payable to suppliers</div>
            </div>
          </div>
          <div class="kpi-card">
            <div class="kpi-icon green">👥</div>
            <div class="kpi-content">
              <div class="kpi-title">${t('dash_customer_credit')}</div>
              <div class="kpi-value">${formatPKR(d.counts.customer_credit)}</div>
              <div class="kpi-subtitle">Receivable Khata</div>
            </div>
          </div>
        </div>

        <div class="dash-two-col">
          <div class="card-box">
            <div class="card-header-flex">
              <h3 class="card-title">🧾 ${t('dash_recent_orders')}</h3>
              <button class="btn-action-header" onclick="navigateTo('pos')">Open POS</button>
            </div>
            <table class="data-table">
              <thead><tr><th>Invoice #</th><th>Type</th><th>Customer</th><th>Total</th><th>Payment</th><th>Action</th></tr></thead>
              <tbody>
                ${d.recent_orders
                  .map(
                    (o) => `
                  <tr>
                    <td><strong>${escHtml(o.invoice_number)}</strong></td>
                    <td><span class="badge badge-info">${escHtml((o.order_type || '').toUpperCase())}</span></td>
                    <td>${escHtml(o.customer_name)}</td>
                    <td><strong>${formatPKR(o.grand_total)}</strong></td>
                    <td>${renderOrderPaymentSelect(o)}</td>
                    <td style="white-space: nowrap; display: flex; gap: 4px;">
                      <button class="btn-secondary" style="padding: 3px 8px; font-size: 11px;" onclick="openReceiptByOrderId(${o.id})">🖨️ Receipt</button>
                      ${o.order_status !== 'cancelled' ? `<button class="btn-secondary" style="padding: 3px 8px; font-size: 11px; color: #dc2626; border-color: #fecaca; background: #fef2f2;" onclick="openCancelOrderModal(${o.id})">❌ Cancel</button>` : ''}
                    </td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>

          <div class="card-box">
            <h3 class="card-title">${t('dash_quick_action')}</h3>
            <div style="display: flex; flex-direction: column; gap: 10px; margin-top: 14px;">
              <button class="btn-primary" onclick="navigateTo('pos')">🛒 Open POS Billing Counter</button>
              <button class="btn-gold" style="padding: 9px 16px;" onclick="navigateTo('menu_gallery')">🖼️ ${t('view_restaurant_menu')}</button>
              <button class="btn-secondary" onclick="navigateTo('products')">🍔 Manage Garagem Menu</button>
              <button class="btn-secondary" onclick="navigateTo('inventory')">⚖️ Configure Recipes & Stock</button>
              <button class="btn-secondary" onclick="createBackup()">💾 Instant Database Backup</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // ==========================================================================
  // VIEW: INVENTORY & RECIPES STUDIO
  // ==========================================================================
  function renderInventoryView() {
    window._invCtx = {
      state,
      api,
      escHtml,
      formatPKR,
      t,
      renderApp,
      loadRouteData,
      refreshCatalogData,
      compressImageFile,
      getLocalTodayStr,
    };
    if (window.InventoryStudio && typeof window.InventoryStudio.renderView === 'function') {
      return window.InventoryStudio.renderView(window._invCtx);
    }
    return `<div class="page-container">Loading Inventory Studio...</div>`;
  }

  // ==========================================================================
  // VIEW: PURCHASES & SUPPLIERS
  // ==========================================================================
  function formatPartyLastEntryCell(item) {
    if (item && item.last_activity_at) {
      const dt = new Date(item.last_activity_at);
      const t = String(item.last_activity_type || '');
      const lbl =
        t === 'purchase_add'
          ? 'Purchase'
          : t === 'credit_add' || t === 'add_amount' || t === 'bonus'
            ? 'Add'
            : t === 'advance'
              ? 'Advance'
              : t === 'deduct_balance' || t === 'deduct_amount'
                ? 'Nikala'
                : 'Jama';
      return `<div style="font-size: 12px; font-weight: 700; color: #166534;">${escHtml(lbl)}: ${formatPKR(item.last_activity_amount || 0)}</div>
              <div style="font-size: 11px; color: var(--text-muted);">${dt.toLocaleDateString()} • ${dt.toLocaleTimeString()}</div>
              ${item.last_activity_prev_balance !== null && item.last_activity_prev_balance !== undefined ? `<div style="font-size: 10.5px; color: #475569;">Pehle: ${formatPKR(item.last_activity_prev_balance)}</div>` : ''}`;
    }
    return `<span style="font-size: 11.5px; color: var(--text-muted);">Abhi koi entry nahi</span>`;
  }

  function renderPurchasesView() {
    const totalPayable = (state.suppliers || []).reduce((sum, s) => sum + Number(s.current_balance || 0), 0);
    const totalPurchased = (state.suppliers || []).reduce((sum, s) => sum + Number(s.total_added || 0), 0);
    const totalPaidSup = (state.suppliers || []).reduce((sum, s) => sum + Number(s.total_paid || 0), 0);

    return `
      <div class="page-container">
        <div class="card-header-flex" style="margin-bottom: 16px; flex-wrap: wrap; gap: 10px;">
          <div>
            <h2>🚛 Purchases &amp; Supplier Accounts</h2>
            <p style="font-size: 13px; color: var(--text-muted);">Add (+), Jama / Pay (-), Nikalna (-), aur mukammal Date &amp; Time record (kab liya aur kitna liya)</p>
          </div>
          <div style="display: flex; gap: 8px; flex-wrap: wrap;">
            <button class="btn-secondary" onclick="state.activeModal = 'new_supplier_modal'; renderApp();">➕ Add Supplier</button>
            <button class="btn-primary" onclick="state.activeModal = 'new_purchase_modal'; renderApp();">➕ New Purchase Invoice</button>
          </div>
        </div>

        <div class="stats-grid" style="grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); margin-bottom: 16px;">
          <div class="stat-card" style="padding: 14px;">
            <div style="font-size: 12px; color: var(--text-muted);">Kul Supplier Baqi (Dena Hai)</div>
            <div style="font-size: 20px; font-weight: 800; color: var(--danger); margin-top: 4px;">${formatPKR(totalPayable)}</div>
          </div>
          <div class="stat-card" style="padding: 14px;">
            <div style="font-size: 12px; color: var(--text-muted);">Total Saman / Khata Add</div>
            <div style="font-size: 20px; font-weight: 800; color: var(--primary); margin-top: 4px;">${formatPKR(totalPurchased)}</div>
          </div>
          <div class="stat-card" style="padding: 14px;">
            <div style="font-size: 12px; color: var(--text-muted);">Total Payments Paid (Jama)</div>
            <div style="font-size: 20px; font-weight: 800; color: var(--success); margin-top: 4px;">${formatPKR(totalPaidSup)}</div>
          </div>
        </div>

        <div class="dash-two-col">
          <div class="card-box" style="overflow-x: auto;">
            <h3 class="card-title" style="margin-bottom: 14px;">Suppliers Khata Ledger</h3>
            <table class="data-table">
              <thead><tr><th>Supplier</th><th>Ab Baqi (Payable)</th><th>Pehle Liya / Diya &amp; Date/Time</th><th>Actions (Add / Jama / Nikalna / Detail)</th></tr></thead>
              <tbody>
                ${
                  state.suppliers.length === 0
                    ? `<tr><td colspan="4" style="text-align: center; color: var(--text-muted); padding: 20px;">Koi supplier add nahi. Upar "+ Add Supplier" se apna supplier add karein.</td></tr>`
                    : state.suppliers
                        .map(
                          (s) => `
                  <tr>
                    <td>
                      <strong>${escHtml(s.name)}</strong>
                      <div style="font-size: 11px; color: var(--text-muted);">${escHtml(s.phone || '-')} ${s.contact_person ? '• ' + escHtml(s.contact_person) : ''}</div>
                    </td>
                    <td>
                      <strong style="font-size: 14px; color: ${s.current_balance > 0 ? 'var(--danger)' : 'var(--success)'};">${formatPKR(s.current_balance)}</strong>
                      <div style="font-size: 10.5px; color: var(--text-muted);">${Number(s.transactions_count || 0)} entries logged</div>
                    </td>
                    <td>${formatPartyLastEntryCell(s)}</td>
                    <td>
                      <div style="display: flex; gap: 4px; flex-wrap: wrap;">
                        <button class="btn-secondary" style="padding: 4px 8px; font-size: 11px; color: #b45309; border-color: #fcd34d;" onclick="openSupplierActionModal(${s.id}, 'add_credit')">➕ Add</button>
                        <button class="btn-secondary" style="padding: 4px 8px; font-size: 11px; color: #166534; border-color: #86efac;" onclick="openSupplierActionModal(${s.id}, 'pay_supplier')">💵 Jama</button>
                        <button class="btn-secondary" style="padding: 4px 8px; font-size: 11px; color: #b91c1c; border-color: #fca5a5;" onclick="openSupplierActionModal(${s.id}, 'deduct_balance')">➖ Nikalna</button>
                        <button class="btn-primary" style="padding: 4px 8px; font-size: 11px;" onclick="openSupplierLedgerModal(${s.id})">📜 Detail</button>
                        <button class="btn-secondary" style="padding: 4px 7px; font-size: 11px; color: #dc2626;" onclick="deleteSupplier(${s.id})">🗑️</button>
                      </div>
                    </td>
                  </tr>
                `
                        )
                        .join('')
                }
              </tbody>
            </table>
          </div>
          <div class="card-box" style="overflow-x: auto;">
            <h3 class="card-title" style="margin-bottom: 14px;">Recent Purchase Invoices (Date &amp; Time)</h3>
            <table class="data-table">
              <thead><tr><th>Invoice &amp; Date/Time</th><th>Supplier &amp; Saman Liya</th><th>Total / Status</th><th>Actions</th></tr></thead>
              <tbody>
                ${
                  state.purchases.length === 0
                    ? `<tr><td colspan="4" style="text-align: center; color: var(--text-muted); padding: 20px;">Koi purchase invoice maujood nahi.</td></tr>`
                    : state.purchases
                        .map((p) => {
                          const dt = new Date(p.created_at || p.purchase_date);
                          const itemDesc = Array.isArray(p.items) && p.items.length
                            ? p.items.map((it) => `${it.received_quantity ?? it.quantity}/${it.quantity} ${it.unit || ''} ${it.ingredient_name || ('Item #' + it.ingredient_id)}`.trim()).join(', ')
                            : (p.notes || '-');
                          return `<tr>
                            <td style="font-size: 11.5px;"><strong>${escHtml(p.invoice_number)}</strong><br><span style="color: var(--text-muted);">${dt.toLocaleDateString()} ${dt.toLocaleTimeString()}</span></td>
                            <td><strong>${escHtml(p.supplier_name)}</strong><br><small style="color: var(--text-muted);">${escHtml(itemDesc)}</small></td>
                            <td style="font-size: 11.5px;">
                              <strong>${formatPKR(p.total_amount)}</strong>
                              <span class="badge ${p.receipt_status === 'received' ? 'badge-success' : p.receipt_status === 'partial' ? 'badge-warning' : 'badge-danger'}" style="margin-left: 4px;">${escHtml((p.receipt_status || 'received').toUpperCase())}</span>
                              <br><span style="color: var(--success);">Paid: ${formatPKR(p.paid_amount)}</span>${Number(p.remaining_balance) > 0 ? ` • <span style="color: var(--danger);">Baqi: ${formatPKR(p.remaining_balance)}</span>` : ''}
                            </td>
                            <td>
                              <div class="inv-actions-wrap">
                                ${p.receipt_status !== 'received' ? `<button type="button" class="inv-mini-btn success" onclick="openGrnReceiveModal(${p.id})">📦 Receive</button>` : ''}
                                ${(p.items || []).some((it) => it.ingredient_id) ? `<button type="button" class="inv-mini-btn warn" onclick="openPurchaseReturnModal(${p.id})">↩️ Return</button>` : ''}
                              </div>
                            </td>
                          </tr>`;
                        })
                        .join('')
                }
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  }

  // ==========================================================================
  // VIEW: CUSTOMERS & KHATA
  // ==========================================================================
  function renderCustomersView() {
    const q = String(state.khataSearch || '').trim().toLowerCase();
    const list = (state.customers || []).filter((c) => {
      if (!q) return true;
      return (
        String(c.full_name || '').toLowerCase().includes(q) ||
        String(c.phone || '').toLowerCase().includes(q) ||
        String(c.address || '').toLowerCase().includes(q)
      );
    });
    const totalReceivable = (state.customers || []).reduce((sum, c) => sum + Number(c.current_balance || 0), 0);
    const activeDueCount = (state.customers || []).filter((c) => Number(c.current_balance || 0) > 0).length;
    const totalCollected = (state.customers || []).reduce((sum, c) => sum + Number(c.total_paid || 0), 0);

    return `
      <div class="page-container">
        <div class="card-header-flex" style="margin-bottom: 16px; flex-wrap: wrap; gap: 10px;">
          <div>
            <h2>👥 Customer Accounts & Khata Ledger</h2>
            <p style="font-size: 13px; color: var(--text-muted);">Payment Add (+), Payment Jama / Nikalna (-), aur mukammal Date & Time Khata detail</p>
          </div>
          <div style="display: flex; gap: 8px; flex-wrap: wrap; align-items: center;">
            <input type="text" class="form-control" style="width: 230px;" placeholder="🔍 Name ya phone search..." value="${escHtml(state.khataSearch || '')}" oninput="state.khataSearch = this.value; document.querySelectorAll('.khata-cust-row').forEach(r => { const m = !this.value.trim() || r.dataset.search.includes(this.value.trim().toLowerCase()); r.style.display = m ? '' : 'none'; });">
            <button class="btn-primary" onclick="state.activeModal = 'new_customer_modal'; renderApp();">➕ Add Customer</button>
          </div>
        </div>

        <div class="stats-grid" style="grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); margin-bottom: 16px;">
          <div class="stat-card" style="padding: 14px;">
            <div style="font-size: 12px; color: var(--text-muted);">Kul Receivable Khata (Lena Hai)</div>
            <div style="font-size: 20px; font-weight: 800; color: var(--danger); margin-top: 4px;">${formatPKR(totalReceivable)}</div>
          </div>
          <div class="stat-card" style="padding: 14px;">
            <div style="font-size: 12px; color: var(--text-muted);">Active Khata Customers</div>
            <div style="font-size: 20px; font-weight: 800; color: var(--primary); margin-top: 4px;">${activeDueCount} Customers</div>
          </div>
          <div class="stat-card" style="padding: 14px;">
            <div style="font-size: 12px; color: var(--text-muted);">Total Payments Received (Jama)</div>
            <div style="font-size: 20px; font-weight: 800; color: var(--success); margin-top: 4px;">${formatPKR(totalCollected)}</div>
          </div>
        </div>

        <div class="card-box" style="overflow-x: auto;">
          <table class="data-table">
            <thead>
              <tr>
                <th>Customer Name</th>
                <th>Phone</th>
                <th>Ab Baqi (Khata Balance)</th>
                <th>Pehle Payment &amp; Date/Time</th>
                <th>Actions (Add / Jama / Nikalna / Detail)</th>
              </tr>
            </thead>
            <tbody>
              ${
                list.length === 0
                  ? `<tr><td colspan="5" style="text-align: center; color: var(--text-muted); padding: 20px;">Koi customer record nahi mila.</td></tr>`
                  : list
                      .map((c) => {
                        const hasLastPay = c.last_payment_at && Number(c.last_payment_amount || 0) > 0;
                        const lastPayStr = hasLastPay
                          ? `<div style="font-size: 12px; font-weight: 700; color: #166534;">${formatPKR(c.last_payment_amount)}</div>
                             <div style="font-size: 11px; color: var(--text-muted);">${new Date(c.last_payment_at).toLocaleDateString()} • ${new Date(c.last_payment_at).toLocaleTimeString()}</div>
                             ${c.last_payment_prev_balance !== null && c.last_payment_prev_balance !== undefined ? `<div style="font-size: 10.5px; color: #475569;">Pehle Tha: ${formatPKR(c.last_payment_prev_balance)}</div>` : ''}`
                          : c.last_activity_at
                            ? `<div style="font-size: 11.5px; color: #334155;">Last Entry: ${formatPKR(c.last_activity_amount || 0)}</div>
                               <div style="font-size: 10.5px; color: var(--text-muted);">${new Date(c.last_activity_at).toLocaleDateString()} • ${new Date(c.last_activity_at).toLocaleTimeString()}</div>`
                            : `<span style="font-size: 11.5px; color: var(--text-muted);">Abhi koi entry nahi</span>`;
                        const searchHay = `${c.full_name || ''} ${c.phone || ''} ${c.address || ''}`.toLowerCase();
                        return `
                          <tr class="khata-cust-row" data-search="${escHtml(searchHay)}">
                            <td>
                              <strong>${escHtml(c.full_name)}</strong>
                              <div style="font-size: 11px; color: var(--text-muted);">${escHtml(c.address || 'Local')} • <span class="badge badge-info" style="font-size: 10px;">${escHtml((c.customer_type || 'Regular').toUpperCase())}</span></div>
                            </td>
                            <td>${escHtml(c.phone)}</td>
                            <td>
                              <strong style="font-size: 14px; color: ${Number(c.current_balance || 0) > 0 ? 'var(--danger)' : 'var(--success)'};">${formatPKR(c.current_balance || 0)}</strong>
                              <div style="font-size: 10.5px; color: var(--text-muted);">${Number(c.transactions_count || 0)} entries logged</div>
                            </td>
                            <td>${lastPayStr}</td>
                            <td>
                              <div style="display: flex; gap: 5px; align-items: center; flex-wrap: wrap;">
                                <button class="btn-secondary" style="padding: 4px 9px; font-size: 11.5px; color: #b45309; border-color: #fcd34d;" onclick="openKhataActionModal(${c.id}, 'add_credit')" title="Khata mein bill/udhar add karein">➕ Add</button>
                                <button class="btn-secondary" style="padding: 4px 9px; font-size: 11.5px; color: #166534; border-color: #86efac;" onclick="openKhataActionModal(${c.id}, 'receive_payment')" title="Payment jama / wasool karein">💵 Jama</button>
                                <button class="btn-secondary" style="padding: 4px 9px; font-size: 11.5px; color: #b91c1c; border-color: #fca5a5;" onclick="openKhataActionModal(${c.id}, 'deduct_balance')" title="Khata se amount nikalna / minus">➖ Nikalna</button>
                                <button class="btn-primary" style="padding: 4px 9px; font-size: 11.5px;" onclick="openCustomerLedgerModal(${c.id})" title="Pehle ki details aur Date/Time history dekhein">📜 Detail</button>
                                ${!/walk-?in/i.test(c.full_name || '') ? `<button class="btn-secondary" style="padding: 4px 8px; font-size: 11px; color: #dc2626;" onclick="deleteCustomer(${c.id})">🗑️</button>` : ''}
                              </div>
                            </td>
                          </tr>
                        `;
                      })
                      .join('')
              }
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  // ==========================================================================
  // VIEW: STAFF & PAYROLL
  // ==========================================================================
  function renderStaffView() {
    const attByEmp = new Map(state.attendanceToday.map((a) => [a.employee_id, a.status]));
    const salByEmp = new Map(state.salaryRecords.map((r) => [r.employee_id, r]));
    const totalBaqi = (state.staff || []).reduce((sum, e) => {
      const sr = salByEmp.get(e.id);
      const rem = e.remaining_balance !== undefined ? Number(e.remaining_balance) : (sr ? Number(sr.remaining_balance) : Math.max(0, Number(e.salary) || 0));
      return sum + rem;
    }, 0);
    const totalAdded = (state.staff || []).reduce((sum, e) => sum + Number(e.total_added || 0), 0);
    const totalPaid = (state.staff || []).reduce((sum, e) => sum + Number(e.total_paid || 0), 0);

    return `
      <div class="page-container">
        <div class="card-header-flex" style="margin-bottom: 16px; flex-wrap: wrap; gap: 10px;">
          <div>
            <h2>👔 Employee Attendance &amp; Staff Khata Payroll</h2>
            <p style="font-size: 13px; color: var(--text-muted);">Staff ke paise Add (+), Jama / Advance (-), Nikalna (-), aur mukammal Date &amp; Time record (kab liye aur kitne liye)</p>
          </div>
          <button class="btn-primary" onclick="state.activeModal = 'new_employee_modal'; renderApp();">➕ Add Staff / Worker</button>
        </div>

        <div class="stats-grid" style="grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); margin-bottom: 16px;">
          <div class="stat-card" style="padding: 14px;">
            <div style="font-size: 12px; color: var(--text-muted);">Kul Staff Baqi Payable</div>
            <div style="font-size: 20px; font-weight: 800; color: var(--primary); margin-top: 4px;">${formatPKR(totalBaqi)}</div>
          </div>
          <div class="stat-card" style="padding: 14px;">
            <div style="font-size: 12px; color: var(--text-muted);">Total Extra Add / Bonus</div>
            <div style="font-size: 20px; font-weight: 800; color: #b45309; margin-top: 4px;">${formatPKR(totalAdded)}</div>
          </div>
          <div class="stat-card" style="padding: 14px;">
            <div style="font-size: 12px; color: var(--text-muted);">Total Paid / Advance Diya</div>
            <div style="font-size: 20px; font-weight: 800; color: var(--success); margin-top: 4px;">${formatPKR(totalPaid)}</div>
          </div>
        </div>

        <div class="card-box" style="overflow-x: auto;">
          <table class="data-table">
            <thead><tr><th>Name &amp; Role</th><th>Salary / Ab Baqi</th><th>Pehle Liya / Diya &amp; Date/Time</th><th>Attendance</th><th>Actions (Add / Jama / Nikalna / Detail)</th></tr></thead>
            <tbody>
              ${
                state.staff.length === 0
                  ? `<tr><td colspan="5" style="text-align: center; color: var(--text-muted); padding: 26px;">Abhi koi staff member add nahi hai — "+ Add Staff / Worker" par click kar ke apna staff add karein.</td></tr>`
                  : state.staff
                      .map((e) => {
                        const att = attByEmp.get(e.id) || 'unmarked';
                        const salRec = salByEmp.get(e.id);
                        const remaining = e.remaining_balance !== undefined ? Number(e.remaining_balance) : (salRec ? salRec.remaining_balance : Math.max(0, Number(e.salary) || 0));
                        return `
                    <tr>
                      <td>
                        <strong>${escHtml(e.full_name)}</strong>
                        <span class="badge badge-info" style="font-size: 10px; margin-left: 4px;">${escHtml((e.job_title || 'Staff').toUpperCase())}</span>
                        <br><small style="color: var(--text-muted);">${escHtml(e.phone || '-')}</small>
                      </td>
                      <td>
                        <div style="font-size: 11px; color: var(--text-muted);">Base: ${formatPKR(e.salary)}</div>
                        <strong style="font-size: 14px; color: ${remaining > 0 ? 'var(--success)' : '#475569'};">Baqi: ${formatPKR(remaining)}</strong>
                        <div style="font-size: 10.5px; color: var(--text-muted);">${Number(e.transactions_count || 0)} entries logged</div>
                      </td>
                      <td>${formatPartyLastEntryCell(e)}</td>
                      <td>
                        <div style="display: flex; gap: 4px;">
                          <button class="btn-secondary" style="padding: 2px 7px; font-size: 11px; ${att === 'present' ? 'background:#dcfce7;border-color:#16a34a;' : ''}" onclick="markEmployeeAttendance(${e.id}, 'present')">P</button>
                          <button class="btn-secondary" style="padding: 2px 7px; font-size: 11px; ${att === 'absent' ? 'background:#fee2e2;border-color:#dc2626;' : ''}" onclick="markEmployeeAttendance(${e.id}, 'absent')">A</button>
                          <button class="btn-secondary" style="padding: 2px 7px; font-size: 11px; ${att === 'half_day' ? 'background:#fef3c7;border-color:#d97706;' : ''}" onclick="markEmployeeAttendance(${e.id}, 'half_day')">HD</button>
                        </div>
                      </td>
                      <td>
                        <div style="display: flex; gap: 4px; flex-wrap: wrap;">
                          <button class="btn-secondary" style="padding: 4px 8px; font-size: 11px; color: #b45309; border-color: #fcd34d;" onclick="openStaffActionModal(${e.id}, 'add_amount')">➕ Add</button>
                          <button class="btn-secondary" style="padding: 4px 8px; font-size: 11px; color: #166534; border-color: #86efac;" onclick="openStaffActionModal(${e.id}, 'pay_jama')">💵 Jama</button>
                          <button class="btn-secondary" style="padding: 4px 8px; font-size: 11px; color: #b91c1c; border-color: #fca5a5;" onclick="openStaffActionModal(${e.id}, 'deduct_amount')">➖ Nikalna</button>
                          <button class="btn-primary" style="padding: 4px 8px; font-size: 11px;" onclick="openStaffLedgerModal(${e.id})">📜 Detail</button>
                          <button class="btn-secondary" style="padding: 4px 7px; font-size: 11px; color: #dc2626;" onclick="deleteEmployee(${e.id})">🗑️</button>
                        </div>
                      </td>
                    </tr>
                  `;
                      })
                      .join('')
              }
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  // ==========================================================================
  // VIEW: EXPENSES & BUDGETS
  // ==========================================================================
  function renderExpensesView() {
    return `
      <div class="page-container">
        <div class="card-header-flex" style="margin-bottom: 20px; flex-wrap: wrap; gap: 10px;">
          <div><h2>💸 Daily Expenses & Monthly Budgets</h2><p style="font-size: 13px; color: var(--text-muted);">Track overheads and monitor monthly budget utilization</p></div>
          <div style="display: flex; gap: 8px; flex-wrap: wrap;">
            <button class="btn-secondary" onclick="state.activeModal = 'new_budget_modal'; renderApp();">➕ Set Monthly Budget</button>
            <button class="btn-primary" onclick="state.activeModal = 'expense_modal'; renderApp();">➕ Add Expense</button>
          </div>
        </div>
        <div class="dash-two-col">
          <div class="card-box">
            <table class="data-table">
              <thead><tr><th>Date</th><th>Category</th><th>Amount</th><th>Paid To</th><th>Description</th><th></th></tr></thead>
              <tbody>
                ${
                  state.expenses.length === 0
                    ? `<tr><td colspan="6" style="text-align: center; color: var(--text-muted); padding: 24px;">Abhi koi shop kharch record nahi.</td></tr>`
                    : state.expenses
                        .map(
                          (ex) => `
                  <tr>
                    <td>${escHtml(ex.expense_date)}</td>
                    <td><span class="badge badge-warning">${escHtml((ex.category_name || '').toUpperCase())}</span></td>
                    <td><strong>${formatPKR(ex.amount)}</strong></td>
                    <td>${escHtml(ex.paid_to)}</td>
                    <td>${escHtml(ex.description)}</td>
                    <td><button class="btn-secondary" style="padding: 3px 7px; font-size: 11px; color: #dc2626;" onclick="deleteExpense(${ex.id})">🗑️</button></td>
                  </tr>
                `
                        )
                        .join('')
                }
              </tbody>
            </table>
          </div>
          <div class="card-box">
            <div class="card-header-flex" style="margin-bottom: 12px;">
              <h3 class="card-title">Monthly Budget Utilization</h3>
            </div>
            ${
              state.budgets.length === 0
                ? `<p style="font-size: 13px; color: var(--text-muted);">Koi monthly budget set nahi — "+ Set Monthly Budget" se zaroorat ke mutabiq budget set kar sakte hain.</p>`
                : state.budgets
                    .map(
                      (b) => `
              <div style="margin-bottom: 14px;">
                <div style="display: flex; justify-content: space-between; font-size: 13px; align-items: center;">
                  <strong>${escHtml(b.category_name)} (${escHtml(b.month || '')})</strong>
                  <span style="display: flex; align-items: center; gap: 8px;">
                    <span>${formatPKR(b.current_spending)} / ${formatPKR(b.budget_amount)} (${b.utilization_percent}%)</span>
                    <button class="btn-secondary" style="padding: 1px 6px; font-size: 10.5px; color: #dc2626;" onclick="deleteBudget(${b.id})">🗑️</button>
                  </span>
                </div>
                <div class="progress-track">
                  <div class="progress-fill" style="width: ${b.utilization_percent}%; background: ${b.is_overspent ? '#dc2626' : '#ea580c'};"></div>
                </div>
                ${b.is_overspent ? `<small style="color: #dc2626; font-weight: 700;">⚠ Overspent!</small>` : `<small style="color: var(--text-muted);">Remaining: ${formatPKR(b.remaining)}</small>`}
              </div>
            `
                    )
                    .join('')
            }
          </div>
        </div>
      </div>
    `;
  }

  // ==========================================================================
  // VIEW: CASH REGISTER
  // ==========================================================================
  function renderCashView() {
    const s = state.cashSession;
    return `
      <div class="page-container">
        <div class="card-header-flex" style="margin-bottom: 20px;">
          <div><h2>💰 Cash Drawer & Shift Closing</h2><p style="font-size: 13px; color: var(--text-muted);">Real-time cash reconciliation</p></div>
        </div>
        <div class="dash-two-col">
          <div class="card-box">
            <h3 class="card-title">Active Cash Session ${s ? `(#${s.id} - ${escHtml(s.cashier_name)})` : ''}</h3>
            ${
              s
                ? `<div style="margin-top: 14px; display: flex; flex-direction: column; gap: 10px;">
                    <div class="summary-row"><span>Opening Float:</span><strong>${formatPKR(s.opening_cash)}</strong></div>
                    <div class="summary-row"><span>Today's Total Sales:</span><strong style="color: var(--success);">${formatPKR(state.dashboardData?.today.sales || 0)}</strong></div>
                    <div class="summary-row"><span>Today's Expenses:</span><strong style="color: var(--danger);">${formatPKR(state.dashboardData?.today.expenses || 0)}</strong></div>
                    <div class="summary-row bold"><span>Expected Cash in Drawer:</span><span class="val-orange">${formatPKR(s.expected_cash)}</span></div>
                  </div>`
                : `<p style="margin-top: 12px; color: var(--text-muted);">Abhi koi active cash shift open nahi hai (Cash Balance: Rs. 0). Nayi shift open karne ke liye saath wala form submit karein.</p>`
            }
          </div>
          <div class="card-box">
            <h3 class="card-title" style="margin-bottom: 12px;">${s ? 'Close Active Shift' : '💵 Open New Cash Shift'}</h3>
            ${
              s
                ? `<form onsubmit="closeCashShift(event)">
                    <input type="hidden" name="session_id" value="${s.id}">
                    <label class="form-label">Actual Physical Cash Counted (PKR)</label>
                    <input type="number" step="0.01" name="closing_cash" required class="form-control" style="margin-bottom: 10px;">
                    <label class="form-label">Closing Notes</label>
                    <input type="text" name="notes" placeholder="Shift handoff note..." class="form-control" style="margin-bottom: 14px;">
                    <button type="submit" class="btn-primary">🔒 Close Shift & Record Drawer</button>
                  </form>`
                : `<form onsubmit="openCashShift(event)">
                    <label class="form-label">Opening Cash Float (PKR)</label>
                    <input type="number" step="0.01" min="0" name="opening_cash" value="0" required class="form-control" style="margin-bottom: 10px;">
                    <label class="form-label">Shift Notes (Optional)</label>
                    <input type="text" name="notes" placeholder="Morning shift opening..." class="form-control" style="margin-bottom: 14px;">
                    <button type="submit" class="btn-primary">💵 Start / Open Cash Shift</button>
                  </form>`
            }
          </div>
        </div>
      </div>
    `;
  }

  // ==========================================================================
  // VIEW: DINING TABLES
  // ==========================================================================
  function renderTablesView() {
    return `
      <div class="page-container">
        <div class="card-header-flex" style="margin-bottom: 20px;">
          <div><h2>🪑 Restaurant Tables Floor Plan</h2><p style="font-size: 13px; color: var(--text-muted);">Click a table to start Dine-In order or toggle status</p></div>
        </div>
        <div class="tables-grid">
          ${state.tables
            .map(
              (tb) => `
            <div class="table-card ${escHtml(tb.status)}">
              <div class="table-card-num">${escHtml(tb.table_number)}</div>
              <div style="font-size: 13px; font-weight: 700; text-transform: uppercase;">${escHtml(tb.status)}</div>
              <div style="font-size: 11px; color: var(--text-muted); margin: 4px 0 10px 0;">Capacity: ${tb.capacity} seats</div>
              <div style="display: flex; gap: 6px; justify-content: center;">
                <button class="btn-primary" style="padding: 4px 10px; font-size: 11px;" onclick="state.selectedTable = ${tb.id}; state.orderType = 'dine_in'; navigateTo('pos');">Order</button>
                <button class="btn-secondary" style="padding: 4px 8px; font-size: 11px;" onclick="cycleTableStatus(${tb.id}, '${escHtml(tb.status)}')">Toggle</button>
              </div>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
    `;
  }

  // ==========================================================================
  // PRINTER CONFIGURATION HELPERS & RECEIPT RENDERER
  // ==========================================================================
  function getPrinterConfig(source = null) {
    const s = source || state.settings || {};
    const validWidths = ['58mm', '72mm', '80mm', 'A4', 'custom'];
    const paperWidth = validWidths.includes(s.printer_paper_width) ? s.printer_paper_width : '58mm';
    const customWidthMm = Math.min(220, Math.max(48, Number(s.printer_custom_width_mm) || 58));
    let widthCss = '58mm';
    let numericWidthMm = 58;
    if (paperWidth === '72mm') {
      widthCss = '72mm';
      numericWidthMm = 72;
    } else if (paperWidth === '80mm') {
      widthCss = '80mm';
      numericWidthMm = 80;
    } else if (paperWidth === 'A4') {
      widthCss = '210mm';
      numericWidthMm = 210;
    } else if (paperWidth === 'custom') {
      widthCss = `${customWidthMm}mm`;
      numericWidthMm = customWidthMm;
    }

    const clampM = (val, max, def) => {
      if (val === undefined || val === null || val === '') return def;
      const n = Number(val);
      return Number.isFinite(n) ? Math.min(max, Math.max(0, n)) : def;
    };
    const marginMm = clampM(s.printer_margin_mm, 20, 1.5);
    const printableWidthMm = Math.min(80, Math.max(36, Number(s.printable_width_mm) || (paperWidth === '80mm' ? 72 : paperWidth === '72mm' ? 64 : 48)));
    const scalePct = Math.min(125, Math.max(70, Math.round(Number(s.printer_scale_pct) || 100)));
    const density = ['light', 'standard', 'dark', 'extra_dark'].includes(s.printer_density) ? s.printer_density : 'dark';
    const printMethod = ['windows_driver', 'escpos_raw', 'escpos_raster'].includes(s.print_method) ? s.print_method : 'windows_driver';
    const receiptLanguageMode = ['en', 'ur_en'].includes(s.receipt_language_mode) ? s.receipt_language_mode : 'en';
    const colorMode = ['dark_black', 'black_white', 'color'].includes(s.printer_color_mode) ? s.printer_color_mode : 'dark_black';
    const fontWeightKey = ['normal', 'medium', 'bold', 'extra_bold'].includes(s.printer_font_weight) ? s.printer_font_weight : 'bold';
    const weightMap = { normal: 400, medium: 600, bold: 700, extra_bold: 900 };
    const fontWeightCss = weightMap[fontWeightKey] || 800;
    const fontSize = Math.min(24, Math.max(8, Number(s.printer_font_size) || 10.5));
    const headingSize = Math.min(30, Math.max(10, Number(s.printer_heading_size) || 21));
    const lineHeight = Math.min(2.2, Math.max(1.0, Number(s.printer_line_height) || 1.25));
    const fontFamilyKey = ['mono', 'sans', 'consolas'].includes(s.printer_font_family) ? s.printer_font_family : 'mono';
    const fontMap = {
      mono: "'Courier New', Courier, monospace",
      sans: "'Segoe UI', Arial, sans-serif",
      consolas: "Consolas, 'Lucida Console', monospace",
    };
    const fontFamilyCss = fontMap[fontFamilyKey];
    const copies = Math.min(3, Math.max(1, Math.round(Number(s.printer_copies) || 1)));
    const logoSize = Math.min(100, Math.max(24, Math.round(Number(s.printer_logo_size) || 48)));
    const bottomFallbackMm = clampM(s.printer_bottom_padding_mm, 25, 2);
    const marginTopMm = clampM(s.printer_margin_top_mm, 25, 1.5);
    const marginRightMm = clampM(s.printer_margin_right_mm, 20, marginMm);
    const marginBottomMm = clampM(s.printer_margin_bottom_mm, 25, bottomFallbackMm);
    const marginLeftMm = clampM(s.printer_margin_left_mm, 20, marginMm);
    const bottomPadMm = marginBottomMm;
    const pageMode = ['sheet', 'thermal_roll'].includes(s.printer_page_mode) ? s.printer_page_mode : 'sheet';

    return {
      paperWidth,
      pageMode,
      customWidthMm,
      printableWidthMm,
      widthCss,
      numericWidthMm,
      marginMm,
      marginTopMm,
      marginRightMm,
      marginBottomMm,
      marginLeftMm,
      scalePct,
      density,
      printMethod,
      receiptLanguageMode,
      bottomPadMm,
      autoFitHeight: s.printer_auto_fit_height !== false,
      compactMode: s.printer_compact_mode !== false,
      colorMode,
      fontWeightKey,
      fontWeightCss,
      fontSize,
      headingSize,
      lineHeight,
      fontFamilyKey,
      fontFamilyCss,
      copies,
      logoSize,
      showLogo: Boolean(s.printer_show_logo),
      logoUrl: s.menu_logo_url || '/uploads/branding/garagem_logo.jpg',
      showAddress: s.printer_show_address !== false,
      showDateTime: s.printer_show_datetime !== false,
      showOrderType: s.printer_show_order_type !== false,
      showCashier: s.printer_show_cashier !== false,
      showCustomer: s.printer_show_customer !== false,
      showWalkin: s.printer_show_walkin !== false,
      showCustomerPhone: s.printer_show_customer_phone !== false,
      showDealItems: s.printer_show_deal_items !== false,
      showPayment: s.printer_show_payment !== false,
      titleTop: (() => {
        const raw = s.receipt_title_top !== undefined ? String(s.receipt_title_top).trim() : '';
        return !raw || /pizza\s*cafe/i.test(raw) ? 'GARAGEM' : sanitizeReceiptBrandText(raw);
      })(),
      titleBottom: (() => {
        if (s.receipt_title_bottom === undefined) return 'BURGER PIZZA';
        const raw = String(s.receipt_title_bottom).trim();
        return /pizza\s*cafe/i.test(raw) ? 'BURGER PIZZA' : sanitizeReceiptBrandText(raw);
      })(),
      docSubtitle: (() => {
        if (s.receipt_subtitle === undefined) return 'CUSTOMER RECEIPT';
        const raw = String(s.receipt_subtitle).trim();
        return /pizza\s*cafe/i.test(raw) ? 'CUSTOMER RECEIPT' : sanitizeReceiptBrandText(raw);
      })(),
      receiptAddress: s.address !== undefined ? String(s.address).trim() : '',
      receiptPhone: s.phone !== undefined ? String(s.phone).trim() : '',
      customFields: Array.isArray(s.receipt_custom_fields)
        ? s.receipt_custom_fields
            .filter((cf) => cf && (String(cf.label || '').trim() || String(cf.value || '').trim()))
            .map((cf, idx) => ({
              id: String(cf.id || `cf_${idx + 1}`),
              position: ['header', 'meta', 'footer'].includes(cf.position) ? cf.position : 'meta',
              label: sanitizeReceiptBrandText(cf.label || ''),
              value: sanitizeReceiptBrandText(cf.value || ''),
            }))
        : [],
      autoCut: Boolean(s.auto_cut),
      autoPrintAfterOrder: Boolean(s.auto_print_after_order || s.auto_print_kitchen),
      escposCutVerified: Boolean(s.escpos_cut_verified),
      escposDensityVerified: Boolean(s.escpos_density_verified),
      headerNote: s.printer_header_note !== undefined ? String(s.printer_header_note) : '',
      footerText: s.printer_footer_text !== undefined ? String(s.printer_footer_text) : 'THANK YOU! VISIT AGAIN',
      printerName: String(s.printer_name || 'Default Thermal Receipt Printer'),
      autoOpenReceipt: s.auto_print_receipt !== false,
      autoPrintDialog: Boolean(s.auto_print_after_order || s.auto_print_kitchen),
    };
  }

  function buildPrinterCssVars(cfg) {
    const headingTopPx = Math.max(18, Math.min(28, Number(cfg.headingSize) || 21));
    const headingSubPx = Math.max(11, Math.min(17, Math.round(headingTopPx * 0.58)));
    return [
      `--pr-width:${cfg.printableWidthMm || cfg.numericWidthMm || 48}mm`,
      `--pr-margin:${cfg.marginMm}mm`,
      `--pr-pad-top:${cfg.marginTopMm}mm`,
      `--pr-pad-right:${cfg.marginRightMm}mm`,
      `--pr-pad-bottom:${cfg.marginBottomMm}mm`,
      `--pr-pad-left:${cfg.marginLeftMm}mm`,
      `--pr-bottom-pad:${cfg.marginBottomMm}mm`,
      `--pr-scale:${(cfg.scalePct / 100).toFixed(2)}`,
      `--pr-font-size:${cfg.fontSize}px`,
      `--pr-heading-size:${cfg.headingSize}px`,
      `--pr-head-top:${headingTopPx}px`,
      `--pr-head-sub:${headingSubPx}px`,
      `--pr-font-weight:${cfg.density === 'light' ? 500 : cfg.density === 'standard' ? 700 : 800}`,
      `--pr-line-height:${cfg.lineHeight}`,
      `--pr-font-family:${cfg.fontFamilyCss}`,
      `--pr-logo-size:${cfg.logoSize}px`,
    ].join('; ');
  }

  function sanitizeReceiptBrandText(txt) {
    return String(txt || '')
      .replace(/pizza\s*cafe\s*(?:&|and)?\s*restaurant/gi, 'GARAGEM BURGER PIZZA')
      .replace(/pizza\s*cafe/gi, 'GARAGEM BURGER PIZZA')
      .trim();
  }

  function resolveReceiptUrduName(it) {
    if (it.name_ur) return String(it.name_ur).trim();
    if (!it.product_id || !Array.isArray(state.products)) return '';
    const found = state.products.find((p) => Number(p.id) === Number(it.product_id));
    return found?.name_ur ? String(found.name_ur).trim() : '';
  }

  function getSamplePreviewReceipt(cfg) {
    const s = state.settings || {};
    return {
      order_id: 0,
      order_number: 'TEST-1001',
      invoice_number: 'TEST-1001',
      header_title_top: cfg.titleTop || 'GARAGEM',
      header_title_bottom: cfg.titleBottom !== undefined ? cfg.titleBottom : 'BURGER PIZZA',
      header_subtitle: cfg.docSubtitle !== undefined ? cfg.docSubtitle : 'CUSTOMER RECEIPT',
      logo_url: cfg.logoUrl || s.menu_logo_url || '/uploads/branding/garagem_logo.jpg',
      address: cfg.receiptAddress !== undefined ? cfg.receiptAddress : (s.address || ''),
      phone: cfg.receiptPhone !== undefined ? cfg.receiptPhone : (s.phone || ''),
      date_time: new Date().toISOString(),
      cashier_name: state.user?.full_name || 'Staff',
      order_type: 'DINE-IN',
      table_number: 'T-01',
      customer_name: 'Ali',
      customer_phone: '0300-1234567',
      items: [
        { name: 'Large Pizza', name_ur: 'لارج پیزا', qty: 1, total: '1200' },
        { name: 'Chicken Burger', name_ur: 'چکن برگر', qty: 2, total: '700' },
        { name: 'Cold Drink', name_ur: 'کولڈ ڈرنک', qty: 2, total: '240' },
      ],
      subtotal: '2140',
      discount: '140',
      tax: '0',
      delivery_charges: '0',
      grand_total: 'Rs. 2000',
      amount_paid: '2500',
      change_amount: '500',
      payment_method: 'CASH',
      header_note: cfg.headerNote || '',
      custom_fields: cfg.customFields || [],
      thank_you_message: cfg.footerText || 'THANK YOU! VISIT AGAIN',
    };
  }

  function renderReceiptPaperHtml(r, cfg, options = {}) {
    const elementId = options.elementId || 'printable-receipt';
    const topBrand = sanitizeReceiptBrandText(r.header_title_top || cfg.titleTop || 'GARAGEM') || 'GARAGEM';
    const subBrandRaw = r.header_title_bottom !== undefined ? r.header_title_bottom : cfg.titleBottom;
    const subBrand = subBrandRaw !== undefined ? sanitizeReceiptBrandText(subBrandRaw) : 'BURGER PIZZA';
    const docTypeRaw = r.header_subtitle !== undefined ? r.header_subtitle : cfg.docSubtitle;
    const docTypeText = docTypeRaw !== undefined ? sanitizeReceiptBrandText(docTypeRaw) : 'CUSTOMER RECEIPT';
    const receiptAddr = r.address !== undefined && r.address !== null ? String(r.address) : (cfg.receiptAddress || '');
    const receiptTel = r.phone !== undefined && r.phone !== null ? String(r.phone) : (cfg.receiptPhone || '');
    const customFields = Array.isArray(r.custom_fields) && r.custom_fields.length > 0 ? r.custom_fields : (cfg.customFields || []);
    const customHeaderRows = customFields.filter((f) => f.position === 'header');
    const customMetaRows = customFields.filter((f) => f.position === 'meta');
    const customFooterRows = customFields.filter((f) => f.position === 'footer');
    const formatCfLine = (f) => (f.label && f.value ? `${f.label}: ${f.value}` : (f.label || f.value));
    const headerNote = sanitizeReceiptBrandText((cfg.headerNote !== undefined ? cfg.headerNote : (r.header_note || '')).trim());
    const footerText = sanitizeReceiptBrandText((cfg.footerText !== undefined ? cfg.footerText : (r.thank_you_message || 'THANK YOU! VISIT AGAIN')).trim()) || 'THANK YOU! VISIT AGAIN';
    const isBilingual = (r.language_mode || cfg.receiptLanguageMode) === 'ur_en';
    const dupBanner = r.is_reprint ? '*** DUPLICATE COPY ***' : (r.is_test ? '*** TEST RECEIPT ***' : '');
    const orderNum = escHtml(r.order_number || String(r.invoice_number || r.order_id || '').replace(/^INV-\d{4}-/, ''));
    const dtObj = new Date(r.date_time || Date.now());
    const dateStr = r.date_str || `${String(dtObj.getDate()).padStart(2, '0')}-${String(dtObj.getMonth() + 1).padStart(2, '0')}-${dtObj.getFullYear()}`;
    const timeStr = r.time_str || dtObj.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
    const hasDiscount = r.discount && !/^Rs\.\s*0(\.00)?$|^0(\.00)?$/i.test(String(r.discount).trim());
    const hasTax = r.tax && !/^Rs\.\s*0(\.00)?$|^0(\.00)?$/i.test(String(r.tax).trim());
    const hasDelivery = r.delivery_charges && !/^Rs\.\s*0(\.00)?$|^0(\.00)?$/i.test(String(r.delivery_charges).trim());
    const hasChange = r.change_amount && !/^Rs\.\s*0(\.00)?$|^0(\.00)?$/i.test(String(r.change_amount).trim());

    const khataSectionHtml = r.is_khata_receipt
      ? `
      <div class="tr-item-head"><span>Date / Action</span><span class="tr-col-total">Amount</span></div>
      <div class="tr-rule-thin"></div>
      ${(r.khata_rows || []).map((tx) => {
        const dt = new Date(tx.created_at);
        const lbl =
          tx.type === 'credit_add' || tx.type === 'purchase_add' || tx.type === 'add_amount' || tx.type === 'bonus'
            ? '+ ADD'
            : tx.type === 'payment_received' || tx.type === 'payment_paid' || tx.type === 'salary_payment' || tx.type === 'advance' || tx.type === 'pay_jama'
              ? '- JAMA'
              : '- NIKALA';
        return `<div class="tr-item-block"><div class="tr-kv-row"><span>${dt.toLocaleDateString()} (${lbl})</span><strong dir="ltr">${formatPKR(tx.amount)}</strong></div></div>`;
      }).join('')}
      <div class="tr-rule"></div>
      <div class="tr-kv-row"><span>Total Added:</span><span dir="ltr">${formatPKR(r.total_added || 0)}</span></div>
      <div class="tr-kv-row"><span>Total Jama:</span><span dir="ltr">${formatPKR(r.total_paid || 0)}</span></div>
      <div class="tr-rule"></div>
      <div class="tr-grand-row"><span>AB BAQI</span><span dir="ltr">${formatPKR(r.current_balance || 0)}</span></div>`
      : `
      <div class="tr-item-head"><span class="tr-col-name">ITEM</span><span class="tr-col-qty">QTY</span><span class="tr-col-total">TOTAL</span></div>
      <div class="tr-rule-thin"></div>
      ${(r.items || []).map((it) => {
        const nameUr = isBilingual ? resolveReceiptUrduName(it) : '';
        return `
        <div class="tr-item-block">
          <div class="tr-item-row">
            <span class="tr-col-name">${escHtml(it.name)}</span>
            <span class="tr-col-qty" dir="ltr">${it.qty}</span>
            <span class="tr-col-total" dir="ltr">${escHtml(it.total)}</span>
          </div>
          ${nameUr ? `<div class="tr-urdu-line" dir="rtl" lang="ur">${escHtml(nameUr)}</div>` : ''}
          ${cfg.showDealItems && it.deal_components && it.deal_components.length > 0 ? `<div class="tr-deal-sub">• ${it.deal_components.map((c) => escHtml(c)).join(', ')}</div>` : ''}
          ${it.special_instructions ? `<div class="tr-deal-sub">(${escHtml(it.special_instructions)})</div>` : ''}
        </div>`;
      }).join('')}
      <div class="tr-rule"></div>
      <div class="tr-kv-row"><span>Subtotal</span><span dir="ltr">${escHtml(r.subtotal)}</span></div>
      ${hasDiscount ? `<div class="tr-kv-row"><span>Discount</span><span dir="ltr">-${escHtml(r.discount)}</span></div>` : ''}
      ${hasTax ? `<div class="tr-kv-row"><span>Tax</span><span dir="ltr">${escHtml(r.tax)}</span></div>` : ''}
      ${hasDelivery ? `<div class="tr-kv-row"><span>Delivery</span><span dir="ltr">${escHtml(r.delivery_charges)}</span></div>` : ''}
      <div class="tr-rule"></div>
      <div class="tr-grand-row"><span>GRAND TOTAL</span><span dir="ltr">${escHtml(r.grand_total)}</span></div>
      ${cfg.showPayment ? `
        <div class="tr-rule"></div>
        <div class="tr-kv-row"><span>Payment:</span><strong>${escHtml(r.payment_method_label || r.payment_method)}</strong></div>
        <div class="tr-kv-row"><span>Paid:</span><span dir="ltr">${escHtml(r.amount_paid)}</span></div>
        ${hasChange ? `<div class="tr-kv-row"><span>Change:</span><span dir="ltr">${escHtml(r.change_amount)}</span></div>` : ''}
        ${
          Number(r.remaining_num || 0) > 0 || (r.remaining_balance && !/^Rs\.\s*0(\.00)?$|^0(\.00)?$/i.test(String(r.remaining_balance).trim()))
            ? `<div class="tr-kv-row"><span>Balance Due:</span><strong dir="ltr">${escHtml(String(r.remaining_balance).startsWith('Rs.') ? r.remaining_balance : `Rs. ${r.remaining_balance}`)}</strong></div>`
            : ''
        }
        ${r.customer_khata_balance ? `<div class="tr-kv-row"><span>Total Khata Baqi:</span><strong dir="ltr">${escHtml(r.customer_khata_balance)}</strong></div>` : ''}
      ` : ''}
      ${isBilingual ? `
        <div class="tr-rule"></div>
        <div class="tr-urdu-box" dir="rtl" lang="ur">
          <div class="tr-urdu-row"><span>کل بل:</span><strong dir="ltr">${escHtml(r.grand_total)}</strong></div>
          <div class="tr-urdu-row"><span>وصول رقم:</span><span dir="ltr">${escHtml(r.amount_paid)}</span></div>
          ${hasChange ? `<div class="tr-urdu-row"><span>بقایا واپسی:</span><span dir="ltr">${escHtml(r.change_amount)}</span></div>` : ''}
          <div class="tr-urdu-thanks">تشریف آوری کا شکریہ! دوبارہ تشریف لائیں</div>
        </div>` : ''}`;

    const logoSrc = r.logo_url || cfg.logoUrl;
    return `
      <div class="tr-receipt" id="${escHtml(elementId)}" style="${buildPrinterCssVars(cfg)}">
        ${dupBanner ? `<div class="tr-dup-banner">${escHtml(dupBanner)}</div>` : ''}
        ${r.order_status === 'cancelled' ? `<div class="tr-dup-banner">*** ORDER CANCELLED ***</div>` : ''}
        <div class="tr-header">
          ${cfg.showLogo && logoSrc ? `<div style="margin-bottom: 3px;"><img src="${escHtml(logoSrc)}" alt="Logo" style="width: ${cfg.logoSize}px; height: ${cfg.logoSize}px; object-fit: contain; border-radius: 6px; filter: grayscale(100%) contrast(150%);"></div>` : ''}
          <div class="tr-brand-top">${escHtml(topBrand)}</div>
          ${subBrand ? `<div class="tr-brand-sub">${escHtml(subBrand)}</div>` : ''}
          ${isBilingual ? `<div class="tr-urdu-brand" dir="rtl" lang="ur">گیراجیم برگر پیزا</div>` : ''}
          ${docTypeText ? `<div class="tr-doc-type">${escHtml(docTypeText)}</div>` : ''}
          ${cfg.showAddress && receiptAddr ? `<div class="tr-contact">${escHtml(receiptAddr)}</div>` : ''}
          ${cfg.showAddress && receiptTel ? `<div class="tr-contact">Tel: ${escHtml(receiptTel)}</div>` : ''}
          ${headerNote ? `<div class="tr-contact">${escHtml(headerNote)}</div>` : ''}
          ${customHeaderRows.map((cf) => `<div class="tr-contact">${escHtml(formatCfLine(cf))}</div>`).join('')}
        </div>
        <div class="tr-rule"></div>
        <div class="tr-kv-row"><span>${r.is_khata_receipt ? 'Khata Ref:' : 'Order #:'}</span><strong>${orderNum}</strong></div>
        ${cfg.showDateTime ? `<div class="tr-kv-row"><span>Date:</span><span dir="ltr">${escHtml(dateStr)}</span></div><div class="tr-kv-row"><span>Time:</span><span dir="ltr">${escHtml(timeStr)}</span></div>` : ''}
        ${cfg.showCashier && r.cashier_name ? `<div class="tr-kv-row"><span>Cashier:</span><span>${escHtml(r.cashier_name)}</span></div>` : ''}
        ${cfg.showOrderType && !r.is_khata_receipt && r.order_type ? `<div class="tr-kv-row"><span>Type:</span><span>${escHtml(r.table_number ? `${r.order_type} (${r.table_number})` : r.order_type)}</span></div>` : ''}
        ${cfg.showCustomer && r.customer_name && (cfg.showWalkin || r.customer_name !== 'Walk-in Customer') ? `<div class="tr-kv-row"><span>Customer:</span><span>${escHtml(r.customer_name)}</span></div>` : ''}
        ${cfg.showCustomerPhone && r.customer_phone ? `<div class="tr-kv-row"><span>Phone:</span><span dir="ltr">${escHtml(r.customer_phone)}</span></div>` : ''}
        ${customMetaRows.map((cf) => `<div class="tr-kv-row"><span>${escHtml(cf.label ? (cf.label.endsWith(':') ? cf.label : cf.label + ':') : '')}</span><span dir="ltr">${escHtml(cf.value)}</span></div>`).join('')}
        <div class="tr-rule"></div>
        ${khataSectionHtml}
        <div class="tr-rule"></div>
        <div class="tr-footer">
          ${customFooterRows.map((cf) => `<div style="font-size: 9.5px; margin-bottom: 2px;">${escHtml(formatCfLine(cf))}</div>`).join('')}
          <div>${escHtml(footerText)}</div>
          ${r.print_job_id ? `<div class="tr-job-ref">Job: ${escHtml(r.print_job_id)}</div>` : ''}
        </div>
      </div>
    `;
  }

  function ensurePrinterDraft() {
    if (!state.printerDraft) {
      state.printerDraft = { ...(state.settings || {}) };
    }
    return state.printerDraft;
  }

  function refreshPrinterLivePreview() {
    const draft = ensurePrinterDraft();
    const cfg = getPrinterConfig(draft);
    const stageEl = document.getElementById('printer-preview-stage-inner');
    if (stageEl) {
      stageEl.innerHTML = renderReceiptPaperHtml(getSamplePreviewReceipt(cfg), cfg, {
        elementId: 'printer-preview-receipt',
      });
    }
    const badgeMap = {
      'val-printer-custom-mm': `${cfg.customWidthMm} mm`,
      'val-printer-margin': `${cfg.marginMm} mm`,
      'val-printer-margin-top': `${cfg.marginTopMm} mm`,
      'val-printer-margin-right': `${cfg.marginRightMm} mm`,
      'val-printer-margin-bottom': `${cfg.marginBottomMm} mm`,
      'val-printer-margin-left': `${cfg.marginLeftMm} mm`,
      'val-printer-scale': `${cfg.scalePct}%`,
      'val-printer-bottom-pad': `${cfg.bottomPadMm} mm`,
      'val-printer-font-size': `${cfg.fontSize} px`,
      'val-printer-heading-size': `${cfg.headingSize} px`,
      'val-printer-line-height': `${cfg.lineHeight}`,
      'val-printer-logo-size': `${cfg.logoSize} px`,
      'val-printer-summary-line': `${cfg.paperWidth === 'custom' ? cfg.widthCss : cfg.paperWidth} • ${cfg.paperWidth === 'A4' ? 'A4 Page' : cfg.pageMode === 'thermal_roll' ? 'USB Thermal Roll' : '1 Page Safe'} • Margins ${cfg.marginTopMm}/${cfg.marginRightMm}/${cfg.marginBottomMm}/${cfg.marginLeftMm}mm • ${cfg.fontSize}px`,
    };
    Object.entries(badgeMap).forEach(([id, txt]) => {
      const el = document.getElementById(id);
      if (el) el.textContent = txt;
    });
    const fitBadge = document.getElementById('val-printer-fit-height');
    const previewEl = document.querySelector('#printer-preview-receipt .receipt-copy-block') || document.getElementById('printer-preview-receipt');
    if (fitBadge && previewEl) {
      const estMm = Math.max(35, Math.ceil((previewEl.scrollHeight * 25.4) / 96) + cfg.bottomPadMm + 2);
      fitBadge.textContent = cfg.paperWidth === 'A4'
        ? 'A4 Full Page'
        : cfg.autoFitHeight
          ? `Auto-Fit Sample Length: ~${estMm} mm (Jitni cheezein utni parchi)`
          : 'Roll Height: Browser Auto';
    }
  }

  window.updatePrinterDraft = function (key, val, rerender = false) {
    const draft = ensurePrinterDraft();
    draft[key] = val;
    if (key === 'printer_margin_bottom_mm') draft.printer_bottom_padding_mm = val;
    if (key === 'printer_bottom_padding_mm') draft.printer_margin_bottom_mm = val;
    if (key === 'printer_margin_mm') {
      draft.printer_margin_left_mm = val;
      draft.printer_margin_right_mm = val;
    }
    state.printerSavedMsg = '';
    const savedBanner = document.getElementById('printer-saved-banner');
    if (savedBanner) savedBanner.style.display = 'none';
    if (rerender) {
      renderApp();
    } else {
      refreshPrinterLivePreview();
    }
  };

  window.addPrinterCustomField = function () {
    const draft = ensurePrinterDraft();
    if (!Array.isArray(draft.receipt_custom_fields)) draft.receipt_custom_fields = [];
    if (draft.receipt_custom_fields.length >= 12) {
      alert('Ziyada se ziyada 12 custom fields add kar sakte hain.');
      return;
    }
    draft.receipt_custom_fields.push({
      id: `cf_${Date.now()}`,
      position: 'meta',
      label: '',
      value: '',
    });
    renderApp();
    refreshPrinterLivePreview();
  };

  window.updatePrinterCustomField = function (idx, field, val) {
    const draft = ensurePrinterDraft();
    if (!Array.isArray(draft.receipt_custom_fields) || !draft.receipt_custom_fields[idx]) return;
    draft.receipt_custom_fields[idx][field] = val;
    state.printerSavedMsg = '';
    refreshPrinterLivePreview();
  };

  window.removePrinterCustomField = function (idx) {
    const draft = ensurePrinterDraft();
    if (!Array.isArray(draft.receipt_custom_fields)) return;
    draft.receipt_custom_fields.splice(idx, 1);
    renderApp();
    refreshPrinterLivePreview();
  };

  window.applyPrinterPreset = function (preset) {
    const draft = ensurePrinterDraft();
    if (preset === 'thermal_58_dark') {
      Object.assign(draft, {
        printer_paper_width: '58mm',
        printer_custom_width_mm: 58,
        printer_page_mode: 'sheet',
        printer_margin_mm: 2,
        printer_bottom_padding_mm: 2,
        printer_scale_pct: 100,
        printer_compact_mode: true,
        printer_auto_fit_height: true,
        printer_color_mode: 'color',
        printer_font_weight: 'bold',
        printer_font_size: 10.5,
        printer_heading_size: 13.5,
        printer_line_height: 1.25,
        printer_font_family: 'mono',
        printer_logo_size: 48,
      });
    } else if (preset === 'thermal_80_bold') {
      Object.assign(draft, {
        printer_paper_width: '80mm',
        printer_custom_width_mm: 80,
        printer_margin_mm: 2,
        printer_color_mode: 'dark_black',
        printer_font_weight: 'bold',
        printer_font_size: 12.5,
        printer_heading_size: 16,
        printer_line_height: 1.3,
        printer_font_family: 'mono',
        printer_logo_size: 56,
      });
    } else if (preset === 'a4_color') {
      Object.assign(draft, {
        printer_paper_width: 'A4',
        printer_custom_width_mm: 210,
        printer_margin_mm: 10,
        printer_color_mode: 'color',
        printer_font_weight: 'medium',
        printer_font_size: 14,
        printer_heading_size: 20,
        printer_line_height: 1.4,
        printer_font_family: 'sans',
        printer_logo_size: 72,
      });
    } else if (preset === 'reset') {
      Object.assign(draft, {
        printer_paper_width: '58mm',
        printer_custom_width_mm: 58,
        printer_margin_mm: 2,
        printer_color_mode: 'dark_black',
        printer_font_weight: 'bold',
        printer_font_size: 11.5,
        printer_heading_size: 14,
        printer_line_height: 1.3,
        printer_font_family: 'mono',
        printer_copies: 1,
        printer_logo_size: 48,
        printer_show_logo: true,
        printer_show_address: true,
        printer_show_cashier: true,
        printer_show_customer: true,
        printer_show_deal_items: true,
        printer_header_note: '',
        printer_footer_text: 'Thank you for dining with us! Please visit again.',
        printer_name: 'Default Thermal Receipt Printer',
        printer_page_mode: 'sheet',
        printer_margin_mm: 2,
        printer_scale_pct: 100,
        printer_auto_fit_height: true,
        printer_bottom_padding_mm: 2,
        printer_compact_mode: true,
        auto_print_receipt: true,
        auto_print_kitchen: false,
      });
    } else if (preset === 'auto_compact') {
      Object.assign(draft, {
        printer_page_mode: 'sheet',
        printer_scale_pct: 100,
        printer_auto_fit_height: true,
        printer_compact_mode: true,
        printer_margin_mm: 2,
        printer_bottom_padding_mm: 2,
        auto_print_receipt: true,
      });
      state.printerSavedMsg = '';
      if (typeof window.savePrinterSettings === 'function') {
        window.savePrinterSettings();
        return;
      }
    }
    state.printerSavedMsg = '';
    renderApp();
  };

  window.savePrinterSettings = async function (e) {
    if (e && e.preventDefault) e.preventDefault();
    const cfg = getPrinterConfig(ensurePrinterDraft());
    const payload = {
      printer_paper_width: cfg.paperWidth,
      printer_page_mode: cfg.pageMode,
      printer_custom_width_mm: cfg.customWidthMm,
      printer_margin_mm: cfg.marginMm,
      printer_margin_top_mm: cfg.marginTopMm,
      printer_margin_right_mm: cfg.marginRightMm,
      printer_margin_bottom_mm: cfg.marginBottomMm,
      printer_margin_left_mm: cfg.marginLeftMm,
      printer_scale_pct: cfg.scalePct,
      printer_bottom_padding_mm: cfg.bottomPadMm,
      printer_auto_fit_height: cfg.autoFitHeight,
      printer_compact_mode: cfg.compactMode,
      printer_color_mode: cfg.colorMode,
      printer_font_weight: cfg.fontWeightKey,
      printer_font_size: cfg.fontSize,
      printer_heading_size: cfg.headingSize,
      printer_line_height: cfg.lineHeight,
      printer_font_family: cfg.fontFamilyKey,
      printer_copies: cfg.copies,
      printer_logo_size: cfg.logoSize,
      printer_show_logo: cfg.showLogo,
      printer_show_address: cfg.showAddress,
      printer_show_cashier: cfg.showCashier,
      printer_show_customer: cfg.showCustomer,
      printer_show_deal_items: cfg.showDealItems,
      printer_header_note: cfg.headerNote,
      printer_footer_text: cfg.footerText,
      printer_name: cfg.printerName,
      printable_width_mm: cfg.printableWidthMm,
      printer_density: cfg.density,
      print_method: cfg.printMethod,
      receipt_language_mode: cfg.receiptLanguageMode,
      auto_cut: cfg.autoCut,
      auto_print_after_order: cfg.autoPrintAfterOrder,
      escpos_cut_verified: cfg.escposCutVerified,
      escpos_density_verified: cfg.escposDensityVerified,
      auto_print_receipt: cfg.autoOpenReceipt,
      auto_print_kitchen: cfg.autoPrintDialog,
    };
    const res = await api('/api/settings/printer', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    if (res.success && res.settings) {
      state.settings = res.settings;
      state.printerDraft = { ...res.settings };
      state.printerSavedMsg = 'POSPRO printer settings saved cleanly!';
      renderApp();
    } else {
      alert(res.error || 'Failed to save printer settings');
    }
  };

  window.refreshDetectedPrinters = async function (silentMode = false) {
    state.printerDetectLoading = true;
    if (!silentMode) renderApp();
    try {
      const [apiRes, elecRes] = await Promise.all([
        state.token ? api('/api/print/printers') : Promise.resolve({ success: false }),
        window.desktopAPI && typeof window.desktopAPI.getPrinters === 'function'
          ? window.desktopAPI.getPrinters().catch(() => null)
          : Promise.resolve(null),
      ]);
      const printersMap = new Map();
      const addPrinterList = (arr) => {
        if (!Array.isArray(arr)) return;
        for (const p of arr) {
          if (!p?.name) continue;
          const k = String(p.name).toLowerCase();
          if (!printersMap.has(k)) printersMap.set(k, p);
        }
      };
      if (apiRes?.printers) addPrinterList(apiRes.printers);
      if (elecRes?.printers) addPrinterList(elecRes.printers);
      else if (Array.isArray(elecRes)) addPrinterList(elecRes);

      state.detectedPrinters = Array.from(printersMap.values());
      state.usbPrinterHistory = apiRes?.usb_history || elecRes?.usb_history || [];
      if (state.token) {
        const jobsRes = await api('/api/print/jobs?limit=15');
        if (jobsRes?.success) state.recentPrintJobs = jobsRes.jobs || [];
      }
    } finally {
      state.printerDetectLoading = false;
      renderApp();
    }
  };

  window.savePosproPrinterSettings = async function (e) {
    if (e && e.preventDefault) e.preventDefault();
    const f = e.target;
    const draft = ensurePrinterDraft();
    const readCustomFields = () => {
      const posEls = f.querySelectorAll('[data-cf-pos]');
      if (!posEls.length) {
        return Array.isArray(draft.receipt_custom_fields) ? draft.receipt_custom_fields : [];
      }
      const rows = [];
      posEls.forEach((posEl) => {
        const idx = posEl.getAttribute('data-cf-pos');
        const lblEl = f.querySelector(`[data-cf-label="${idx}"]`);
        const valEl = f.querySelector(`[data-cf-val="${idx}"]`);
        const label = lblEl ? lblEl.value.trim() : '';
        const value = valEl ? valEl.value.trim() : '';
        if (label || value) {
          rows.push({
            id: draft.receipt_custom_fields?.[Number(idx)]?.id || `cf_${idx}_${Date.now()}`,
            position: posEl.value || 'meta',
            label,
            value,
          });
        }
      });
      return rows;
    };

    const readMarginInput = (el, fallback) => {
      if (!el) return fallback;
      const n = Number(el.value);
      return Number.isFinite(n) && el.value !== '' ? n : fallback;
    };
    const topMm = readMarginInput(f.printer_margin_top_mm, 1.5);
    const rightMm = readMarginInput(f.printer_margin_right_mm, 1.5);
    const bottomMm = readMarginInput(f.printer_margin_bottom_mm || f.printer_bottom_padding_mm, 2);
    const leftMm = readMarginInput(f.printer_margin_left_mm, 1.5);

    const payload = {
      printer_name: f.printer_name ? f.printer_name.value : (state.settings.printer_name || 'Microsoft Print to PDF'),
      printer_paper_width: f.printer_paper_width ? f.printer_paper_width.value : '58mm',
      printable_width_mm: f.printable_width_mm ? Number(f.printable_width_mm.value) : 48,
      printer_density: f.printer_density ? f.printer_density.value : 'dark',
      print_method: f.print_method ? f.print_method.value : 'windows_driver',
      printer_scale_pct: f.printer_scale_pct ? Number(f.printer_scale_pct.value) : 100,
      printer_font_size: f.printer_font_size ? Number(f.printer_font_size.value) : 10.5,
      printer_heading_size: f.printer_heading_size ? Number(f.printer_heading_size.value) : 21,
      printer_logo_size: f.printer_logo_size ? Number(f.printer_logo_size.value) : 48,
      printer_copies: f.printer_copies ? Number(f.printer_copies.value) : 1,
      receipt_language_mode: f.receipt_language_mode ? f.receipt_language_mode.value : 'en',
      printer_margin_top_mm: topMm,
      printer_margin_right_mm: rightMm,
      printer_margin_bottom_mm: bottomMm,
      printer_margin_left_mm: leftMm,
      printer_bottom_padding_mm: bottomMm,
      receipt_title_top: f.receipt_title_top ? f.receipt_title_top.value.trim() : 'GARAGEM',
      receipt_title_bottom: f.receipt_title_bottom ? f.receipt_title_bottom.value.trim() : '',
      receipt_subtitle: f.receipt_subtitle ? f.receipt_subtitle.value.trim() : '',
      address: f.address ? f.address.value.trim() : (state.settings.address || ''),
      phone: f.phone ? f.phone.value.trim() : (state.settings.phone || ''),
      printer_header_note: f.printer_header_note ? f.printer_header_note.value.trim() : '',
      printer_footer_text: f.printer_footer_text ? f.printer_footer_text.value.trim() : 'THANK YOU! VISIT AGAIN',
      printer_show_logo: f.printer_show_logo ? Boolean(f.printer_show_logo.checked) : false,
      printer_show_address: f.printer_show_address ? Boolean(f.printer_show_address.checked) : true,
      printer_show_datetime: f.printer_show_datetime ? Boolean(f.printer_show_datetime.checked) : true,
      printer_show_order_type: f.printer_show_order_type ? Boolean(f.printer_show_order_type.checked) : true,
      printer_show_cashier: f.printer_show_cashier ? Boolean(f.printer_show_cashier.checked) : true,
      printer_show_customer: f.printer_show_customer ? Boolean(f.printer_show_customer.checked) : true,
      printer_show_walkin: f.printer_show_walkin ? Boolean(f.printer_show_walkin.checked) : true,
      printer_show_customer_phone: f.printer_show_customer_phone ? Boolean(f.printer_show_customer_phone.checked) : true,
      printer_show_deal_items: f.printer_show_deal_items ? Boolean(f.printer_show_deal_items.checked) : true,
      printer_show_payment: f.printer_show_payment ? Boolean(f.printer_show_payment.checked) : true,
      auto_print_after_order: f.auto_print_after_order ? Boolean(f.auto_print_after_order.checked) : false,
      auto_print_kitchen: f.auto_print_after_order ? Boolean(f.auto_print_after_order.checked) : false,
      auto_cut: f.auto_cut ? Boolean(f.auto_cut.checked) : false,
      receipt_custom_fields: readCustomFields(),
    };
    const res = await api('/api/settings/printer', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    if (res.success && res.settings) {
      state.settings = res.settings;
      state.printerDraft = JSON.parse(JSON.stringify(res.settings));
      state.printerSavedMsg = `Saved (${res.settings.receipt_title_top || 'GARAGEM'} • ${res.settings.printer_name} • ${res.settings.printer_paper_width})`;
      renderApp();
    } else {
      alert(res.error || 'Failed to save printer configuration');
    }
  };

  window.printTestReceipt = async function () {
    state.lastPrintStatus = null;
    state.exactPdfMsg = '';
    const testRes = state.token
      ? await api('/api/print/test', { method: 'POST', body: JSON.stringify({}) })
      : null;
    if (testRes?.success && testRes.receipt) {
      state.currentReceipt = { ...testRes.receipt, is_test: true, is_reprint: false };
    } else {
      const cfg = getPrinterConfig(state.settings);
      state.currentReceipt = {
        order_id: 0,
        order_number: 'TEST-1001',
        invoice_number: 'TEST-1001',
        is_test: true,
        is_reprint: false,
        address: state.settings?.address || '',
        phone: state.settings?.phone || '',
        date_time: new Date().toISOString(),
        cashier_name: state.user?.full_name || 'Staff',
        order_type: 'DINE-IN',
        table_number: 'T-01',
        customer_name: 'Walk-in Customer',
        items: [
          { name: 'Large Pizza', name_ur: 'لارج پیزا', qty: 1, total: '1200' },
          { name: 'Chicken Burger', name_ur: 'چکن برگر', qty: 2, total: '700' },
          { name: 'Cold Drink', name_ur: 'کولڈ ڈرنک', qty: 2, total: '240' },
        ],
        subtotal: '2140',
        discount: '140',
        tax: '0',
        delivery_charges: '0',
        grand_total: 'Rs. 2000',
        amount_paid: '2500',
        change_amount: '500',
        payment_method: 'CASH',
        thank_you_message: cfg.footerText || 'THANK YOU! VISIT AGAIN',
      };
    }
    state.activeReceiptUseDraft = false;
    state.activeModal = 'receipt';
    renderApp();
    setTimeout(() => printCurrentReceipt({ isReprint: false }), 160);
  };

  window.reprintLastReceiptNow = async function () {
    let latest = (state.recentOrders || [])[0] || null;
    if (!latest) {
      const ordRes = await api('/api/pos/orders?scope=today');
      if (ordRes.success && ordRes.orders?.length) latest = ordRes.orders[0];
      else {
        const allRes = await api('/api/pos/orders');
        if (allRes.success && allRes.orders?.length) latest = allRes.orders[0];
      }
    }
    if (!latest) {
      alert('Koi saved order nahi mila jis ki duplicate parchi print ki jaye.');
      return;
    }
    await window.openReceiptByOrderId(latest.id, true);
    setTimeout(() => printCurrentReceipt({ isReprint: true }), 180);
  };

  // ==========================================================================
  // VIEW: PRINTER SETTINGS STUDIO (PAGE SIZE, COLOR, DARK BLACK, FONT & LAYOUT)
  // ==========================================================================
  function renderPrinterSettingsView() {
    const draft = ensurePrinterDraft();
    const cfg = getPrinterConfig(draft);

    return `
      <div class="page-container">
        <div class="section-header-bar" style="flex-wrap: wrap; gap: 10px;">
          <div>
            <h2>🖨️ ${t('nav_printer')}</h2>
            <div style="font-size: 12.5px; color: var(--text-muted); margin-top: 2px;">
              Page size (58mm / 72mm / 80mm / A4 / Custom), Color & Dark Black thermal contrast, Word boldness, Font size & Receipt layout
            </div>
          </div>
          <div style="display: flex; gap: 8px; flex-wrap: wrap;">
            <button type="button" class="btn-secondary" onclick="applyPrinterPreset('reset')">↺ Reset Defaults</button>
            <button type="button" class="btn-secondary" onclick="printTestReceipt()">🖨️ Test Print</button>
            <button type="button" class="btn-primary" onclick="savePrinterSettings(event)">💾 Save Printer Settings</button>
          </div>
        </div>

        ${
          state.printerSavedMsg
            ? `<div id="printer-saved-banner" style="background: #ecfdf5; border: 1px solid #86efac; color: #166534; padding: 10px 14px; border-radius: 10px; margin-bottom: 14px; font-weight: 700;">✅ ${escHtml(state.printerSavedMsg)}</div>`
            : ''
        }

        <div class="card-box" style="margin-bottom: 16px;">
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
            <div>
              <strong style="font-size: 13.5px;">⚡ Quick Printer Presets</strong>
              <div style="font-size: 12px; color: var(--text-muted);">One-click setup for common thermal rolls & full A4 printers</div>
            </div>
            <div class="printer-option-pills">
              <button type="button" class="printer-pill-btn ${cfg.pageMode !== 'thermal_roll' && cfg.autoFitHeight ? 'active' : ''}" onclick="applyPrinterPreset('auto_compact')">1-Page Auto Fit (Recommended)</button>
              <button type="button" class="printer-pill-btn" onclick="applyPrinterPreset('thermal_58_dark')">58mm POS-58 (No Cut / Exact Fit)</button>
              <button type="button" class="printer-pill-btn" onclick="applyPrinterPreset('thermal_80_bold')">🧾 80mm Wide Counter</button>
              <button type="button" class="printer-pill-btn" onclick="applyPrinterPreset('a4_color')">📄 A4 Color Invoice</button>
            </div>
          </div>
        </div>

        <div class="printer-studio-grid">
          <!-- LEFT COLUMN: ALL PRINTER CONTROLS -->
          <form onsubmit="savePrinterSettings(event)" style="display: flex; flex-direction: column; gap: 16px;">
            <!-- 1. PAPER / PAGE SIZE & MARGINS -->
            <div class="card-box">
              <h3 class="card-title">📐 Page & Paper Size</h3>
              <label class="form-label">Select Page Width</label>
              <div class="printer-option-pills" style="margin-bottom: 12px;">
                ${[
                  ['58mm', '58mm Roll (POS-58)'],
                  ['72mm', '72mm Medium Roll'],
                  ['80mm', '80mm Wide Roll'],
                  ['A4', 'A4 Full Page'],
                  ['custom', 'Custom Width (mm)'],
                ]
                  .map(
                    ([val, label]) => `
                    <button type="button" class="printer-pill-btn ${cfg.paperWidth === val ? 'active' : ''}" onclick="updatePrinterDraft('printer_paper_width', '${val}', true)">
                      ${escHtml(label)}
                    </button>
                  `
                  )
                  .join('')}
              </div>

              ${
                cfg.paperWidth === 'custom'
                  ? `
                  <div style="margin-bottom: 12px; background: #f8fafc; padding: 10px 12px; border-radius: 10px; border: 1px solid var(--border-color);">
                    <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
                      <label class="form-label" style="margin: 0;">Custom Paper Width (48mm – 220mm)</label>
                      <strong id="val-printer-custom-mm" style="color: var(--primary); font-size: 12.5px;">${cfg.customWidthMm} mm</strong>
                    </div>
                    <input type="range" min="48" max="220" step="1" value="${cfg.customWidthMm}" style="width: 100%;" oninput="updatePrinterDraft('printer_custom_width_mm', Number(this.value), false)">
                  </div>
                `
                  : ''
              }

              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px; align-items: end; margin-bottom: 12px;">
                <div>
                  <div style="display: flex; justify-content: space-between;">
                    <label class="form-label">Inner Edge Margin</label>
                    <strong id="val-printer-margin" style="font-size: 12px;">${cfg.marginMm} mm</strong>
                  </div>
                  <input type="range" min="0" max="20" step="1" value="${cfg.marginMm}" style="width: 100%;" oninput="updatePrinterDraft('printer_margin_mm', Number(this.value), false)">
                </div>
                <div>
                  <label class="form-label">Print Copies per Order</label>
                  <div class="printer-option-pills">
                    ${[1, 2, 3]
                      .map(
                        (c) => `
                        <button type="button" class="printer-pill-btn ${cfg.copies === c ? 'active' : ''}" onclick="updatePrinterDraft('printer_copies', ${c}, true)">
                          ${c} ${c === 1 ? 'Copy' : 'Copies'}
                        </button>
                      `
                      )
                      .join('')}
                  </div>
                </div>
              </div>

              <div style="margin-bottom: 12px; background: #f8fafc; padding: 10px 12px; border-radius: 10px; border: 1px solid var(--border-color);">
                <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
                  <label class="form-label" style="margin: 0;">Print Scale / Size Fit (%)</label>
                  <strong id="val-printer-scale" style="color: var(--primary); font-size: 12.5px;">${cfg.scalePct}%</strong>
                </div>
                <input type="range" min="75" max="115" step="1" value="${cfg.scalePct}" style="width: 100%;" oninput="updatePrinterDraft('printer_scale_pct', Number(this.value), false)">
                <div class="printer-option-pills" style="margin-top: 6px;">
                  ${[85, 92, 100, 105, 110]
                    .map(
                      (pct) => `
                      <button type="button" class="printer-pill-btn ${cfg.scalePct === pct ? 'active' : ''}" style="padding: 3px 9px; font-size: 11px;" onclick="updatePrinterDraft('printer_scale_pct', ${pct}, true)">
                        ${pct}%
                      </button>
                    `
                    )
                    .join('')}
                </div>
              </div>

              ${
                cfg.paperWidth !== 'A4'
                  ? `
                  <div style="background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 10px; padding: 10px 12px; margin-bottom: 12px;">
                    <div style="font-size: 12.5px; font-weight: 800; color: #1e40af; margin-bottom: 6px;">
                      🖨️ Printer Output Mode (1 Page Safe Print vs USB Thermal Roll)
                    </div>
                    <div class="printer-option-pills" style="margin-bottom: 6px;">
                      <button type="button" class="printer-pill-btn ${cfg.pageMode !== 'thermal_roll' ? 'active' : ''}" onclick="updatePrinterDraft('printer_page_mode', 'sheet', true)">
                        📄 1 Page Safe Print (Default — Microsoft Print to PDF & All Printers)
                      </button>
                      <button type="button" class="printer-pill-btn ${cfg.pageMode === 'thermal_roll' ? 'active' : ''}" onclick="updatePrinterDraft('printer_page_mode', 'thermal_roll', true)">
                        🧾 USB Thermal Roll (Only Physical POS Thermal Printer)
                      </button>
                    </div>
                    <div style="font-size: 11px; color: #1e3a8a; line-height: 1.4;">
                      ${
                        cfg.pageMode === 'thermal_roll'
                          ? 'USB Thermal Roll Mode: Sirf jab asli physical 58mm/72mm/80mm POS roll printer laga ho (Microsoft Print to PDF ke liye 1 Page use karein).'
                          : '1 Page Safe Mode ON: Microsoft Print to PDF aur har printer par parchi bilkul saf 1 page par nikle gi — 3 pages mein nahi tootay gi.'
                      }
                    </div>
                  </div>
                `
                  : ''
              }

              <div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 10px; padding: 10px 12px;">
                <div style="font-size: 12.5px; font-weight: 800; color: #166534; margin-bottom: 8px;">
                  📏 Auto-Fit Parchi Length (Jitni Cheezein Utni Parchi — Extra Blank Roll Band)
                </div>
                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 8px; margin-bottom: 10px;">
                  <label style="display: flex; align-items: center; gap: 8px; font-size: 12px; cursor: pointer; background: #ffffff; padding: 7px 10px; border-radius: 8px; border: 1px solid #dcfce7;">
                    <input type="checkbox" ${cfg.autoFitHeight ? 'checked' : ''} onchange="updatePrinterDraft('printer_auto_fit_height', this.checked, true)">
                    <span><strong>Auto-Fit Exact Height</strong> (Extra feed stop)</span>
                  </label>
                  <label style="display: flex; align-items: center; gap: 8px; font-size: 12px; cursor: pointer; background: #ffffff; padding: 7px 10px; border-radius: 8px; border: 1px solid #dcfce7;">
                    <input type="checkbox" ${cfg.compactMode ? 'checked' : ''} onchange="updatePrinterDraft('printer_compact_mode', this.checked, true)">
                    <span><strong>Compact Spacing</strong> (Choti parchi)</span>
                  </label>
                </div>
                <div>
                  <div style="display: flex; justify-content: space-between; margin-bottom: 3px;">
                    <label class="form-label" style="margin: 0; font-size: 11.5px;">Bottom Cut Margin (Footer ke baad jagah)</label>
                    <strong id="val-printer-bottom-pad" style="font-size: 12px; color: #166534;">${cfg.bottomPadMm} mm</strong>
                  </div>
                  <input type="range" min="0" max="15" step="1" value="${cfg.bottomPadMm}" style="width: 100%;" oninput="updatePrinterDraft('printer_bottom_padding_mm', Number(this.value), false)">
                </div>
              </div>
            </div>

            <!-- 2. INK COLOR & DARK BLACK CONTRAST + BOLDNESS -->
            <div class="card-box">
              <h3 class="card-title">🖤 Color, Dark Black Contrast & Boldness</h3>
              <label class="form-label">Print Color & Contrast Mode</label>
              <div class="printer-option-pills" style="margin-bottom: 14px;">
                <button type="button" class="printer-pill-btn ${cfg.colorMode === 'dark_black' ? 'active' : ''}" onclick="updatePrinterDraft('printer_color_mode', 'dark_black', true)">
                  ⬛ Dark Black (Bold Thermal)
                </button>
                <button type="button" class="printer-pill-btn ${cfg.colorMode === 'black_white' ? 'active' : ''}" onclick="updatePrinterDraft('printer_color_mode', 'black_white', true)">
                  ◻️ Standard Black & White
                </button>
                <button type="button" class="printer-pill-btn ${cfg.colorMode === 'color' ? 'active' : ''}" onclick="updatePrinterDraft('printer_color_mode', 'color', true)">
                  🎨 Color Print (Logo + Accent)
                </button>
              </div>

              <label class="form-label">Word Boldness (Ink Weight)</label>
              <div class="printer-option-pills">
                ${[
                  ['normal', 'Normal (400)'],
                  ['medium', 'Medium (600)'],
                  ['bold', 'Bold (700)'],
                  ['extra_bold', 'Extra Bold Dark (900)'],
                ]
                  .map(
                    ([val, label]) => `
                    <button type="button" class="printer-pill-btn ${cfg.fontWeightKey === val ? 'active' : ''}" onclick="updatePrinterDraft('printer_font_weight', '${val}', true)">
                      ${escHtml(label)}
                    </button>
                  `
                  )
                  .join('')}
              </div>
            </div>

            <!-- 3. WORD SIZE, HEADING SIZE & FONT STYLE -->
            <div class="card-box">
              <h3 class="card-title">🔤 Word Size, Heading Size & Typography</h3>
              <div style="margin-bottom: 12px;">
                <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
                  <label class="form-label" style="margin: 0;">Word / Item Size (Text Size)</label>
                  <strong id="val-printer-font-size" style="font-size: 12.5px; color: var(--primary);">${cfg.fontSize} px</strong>
                </div>
                <input type="range" min="8" max="24" step="0.5" value="${cfg.fontSize}" style="width: 100%;" oninput="updatePrinterDraft('printer_font_size', Number(this.value), false)">
                <div class="printer-option-pills" style="margin-top: 6px;">
                  ${[10, 11.5, 13, 15, 18]
                    .map(
                      (sz) => `
                      <button type="button" class="printer-pill-btn ${cfg.fontSize === sz ? 'active' : ''}" style="padding: 4px 10px; font-size: 11px;" onclick="updatePrinterDraft('printer_font_size', ${sz}, true)">
                        ${sz}px
                      </button>
                    `
                    )
                    .join('')}
                </div>
              </div>

              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 12px;">
                <div>
                  <div style="display: flex; justify-content: space-between;">
                    <label class="form-label">Shop Heading Size</label>
                    <strong id="val-printer-heading-size" style="font-size: 12px;">${cfg.headingSize} px</strong>
                  </div>
                  <input type="range" min="10" max="30" step="1" value="${cfg.headingSize}" style="width: 100%;" oninput="updatePrinterDraft('printer_heading_size', Number(this.value), false)">
                </div>
                <div>
                  <div style="display: flex; justify-content: space-between;">
                    <label class="form-label">Line Spacing</label>
                    <strong id="val-printer-line-height" style="font-size: 12px;">${cfg.lineHeight}</strong>
                  </div>
                  <input type="range" min="1.0" max="2.2" step="0.1" value="${cfg.lineHeight}" style="width: 100%;" oninput="updatePrinterDraft('printer_line_height', Number(this.value), false)">
                </div>
              </div>

              <label class="form-label">Font Style</label>
              <div class="printer-option-pills">
                ${[
                  ['mono', 'Thermal Mono (Courier)'],
                  ['consolas', 'Crisp Consolas'],
                  ['sans', 'Modern Clean Sans'],
                ]
                  .map(
                    ([val, label]) => `
                    <button type="button" class="printer-pill-btn ${cfg.fontFamilyKey === val ? 'active' : ''}" onclick="updatePrinterDraft('printer_font_family', '${val}', true)">
                      ${escHtml(label)}
                    </button>
                  `
                  )
                  .join('')}
              </div>
            </div>

            <!-- 4. RECEIPT VISIBILITY, LOGO SIZE, NOTES & AUTO PRINT -->
            <div class="card-box">
              <h3 class="card-title">🧾 Receipt Details, Logo, Header/Footer & Auto-Print</h3>
              <div style="margin-bottom: 12px;">
                <div style="display: flex; justify-content: space-between;">
                  <label class="form-label">Logo Size</label>
                  <strong id="val-printer-logo-size" style="font-size: 12px;">${cfg.logoSize} px</strong>
                </div>
                <input type="range" min="24" max="100" step="4" value="${cfg.logoSize}" style="width: 100%;" oninput="updatePrinterDraft('printer_logo_size', Number(this.value), false)">
              </div>

              <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(175px, 1fr)); gap: 8px; margin-bottom: 12px;">
                ${[
                  ['printer_show_logo', 'Show Brand Logo'],
                  ['printer_show_address', 'Show Address & Phone'],
                  ['printer_show_cashier', 'Show Cashier Name'],
                  ['printer_show_customer', 'Show Customer Name'],
                  ['printer_show_deal_items', 'Show Deal Items'],
                ]
                  .map(
                    ([key, label]) => `
                    <label style="display: flex; align-items: center; gap: 8px; font-size: 12.5px; cursor: pointer; background: #f8fafc; padding: 8px 10px; border-radius: 8px; border: 1px solid var(--border-color);">
                      <input type="checkbox" ${draft[key] !== false ? 'checked' : ''} onchange="updatePrinterDraft('${key}', this.checked, true)">
                      <span>${escHtml(label)}</span>
                    </label>
                  `
                  )
                  .join('')}
              </div>

              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 10px;">
                <div>
                  <label class="form-label">Printer Label / Name</label>
                  <input type="text" class="form-control" value="${escHtml(cfg.printerName)}" placeholder="e.g. BlackCopper 80mm" oninput="updatePrinterDraft('printer_name', this.value, false)">
                </div>
                <div>
                  <label class="form-label">Top Header Note (Optional)</label>
                  <input type="text" class="form-control" value="${escHtml(cfg.headerNote)}" placeholder="e.g. Free Home Delivery" oninput="updatePrinterDraft('printer_header_note', this.value, false)">
                </div>
              </div>

              <div style="margin-bottom: 12px;">
                <label class="form-label">Bottom Footer / Thank You Message</label>
                <input type="text" class="form-control" value="${escHtml(cfg.footerText)}" placeholder="Thank you for dining with us!" oninput="updatePrinterDraft('printer_footer_text', this.value, false)">
              </div>

              <div style="display: flex; gap: 14px; flex-wrap: wrap; margin-bottom: 12px;">
                <label style="display: flex; align-items: center; gap: 8px; font-size: 12.5px; cursor: pointer;">
                  <input type="checkbox" ${cfg.autoOpenReceipt ? 'checked' : ''} onchange="updatePrinterDraft('auto_print_receipt', this.checked, true)">
                  <span><strong>Auto-Open Receipt</strong> after checkout</span>
                </label>
                <label style="display: flex; align-items: center; gap: 8px; font-size: 12.5px; cursor: pointer;">
                  <input type="checkbox" ${cfg.autoPrintDialog ? 'checked' : ''} onchange="updatePrinterDraft('auto_print_kitchen', this.checked, true)">
                  <span><strong>Auto-Trigger Windows Print Dialog</strong> on checkout</span>
                </label>
              </div>

              <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                <button type="submit" class="btn-primary">💾 Save Printer Settings</button>
                <button type="button" class="btn-secondary" onclick="printTestReceipt()">🖨️ Test Print Current Style</button>
              </div>
            </div>
          </form>

          <!-- RIGHT COLUMN: LIVE 1:1 RECEIPT PREVIEW -->
          <div class="card-box" style="position: sticky; top: 16px;">
            <div class="card-header-flex" style="margin-bottom: 10px;">
              <h3 class="card-title" style="margin: 0;">👁️ Live Receipt Preview</h3>
              <span id="val-printer-summary-line" style="font-size: 11px; color: var(--text-muted); font-weight: 700;">
                ${escHtml(cfg.paperWidth === 'custom' ? cfg.widthCss : cfg.paperWidth)} • ${cfg.paperWidth === 'A4' ? 'A4 Page' : cfg.pageMode === 'thermal_roll' ? 'USB Thermal Roll' : '1 Page Safe'} • ${escHtml(cfg.colorMode.replace('_', ' ').toUpperCase())} • ${cfg.fontSize}px • ${cfg.copies}x
              </span>
            </div>
            <div class="printer-preview-stage" id="printer-preview-stage-inner">
              ${renderReceiptPaperHtml(getSamplePreviewReceipt(cfg), cfg, { elementId: 'printer-preview-receipt' })}
            </div>
            <div id="val-printer-fit-height" style="margin-top: 8px; font-size: 11.5px; color: #166534; font-weight: 700; text-align: center;">
              ${cfg.paperWidth === 'A4' ? 'A4 Full Page' : cfg.autoFitHeight ? 'Auto-Fit Length ON: Jitni cheezein hon gi utni hi parchi nikle gi' : 'Roll Height: Browser Auto'}
            </div>
            <div style="margin-top: 6px; font-size: 11.5px; color: var(--text-muted); text-align: center;">
              Changes preview instantly. Click <strong>💾 Save Printer Settings</strong> to apply permanently to POS receipts.
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // ==========================================================================
  // VIEW: WHATSAPP ORDER SENDER & NUMBER SETUP (SIDEBAR OPTION)
  // ==========================================================================
  function renderWhatsAppView() {
    const savedNum = state.settings?.whatsapp_number || '';
    const normNum = normalizeWhatsAppPhone(savedNum);
    const autoSend = state.settings?.whatsapp_auto_send !== false;
    const includePrices = Boolean(state.settings?.whatsapp_include_prices);

    const sampleOrLatestOrder =
      (state.recentOrders || []).find((o) => Number(o.id) === Number(state.whatsappPreviewOrderId)) ||
      state.lastSubmittedOrder ||
      (state.recentOrders || [])[0] ||
      {
        invoice_number: 'PREVIEW-ONLY',
        order_type: 'dine_in',
        table_number: 'T-01',
        guest_count: 1,
        items: [
          { product_name: 'COROLLA ZINGER', size: 'Medium', quantity: 1, subtotal: 0 },
          { product_name: 'DEAL NO. 1', size: 'Deal', quantity: 1, subtotal: 0, deal_components: ['3 Corolla Zinger', '1 Ltr Cold Drink', 'Regular Fries'] },
        ],
        grand_total: 0,
      };

    const previewMsg = buildOrderWhatsAppText(sampleOrLatestOrder, includePrices);

    return `
      <div class="page-container">
        <div class="card-header-flex" style="margin-bottom: 18px; flex-wrap: wrap; gap: 12px;">
          <div>
            <h2>💬 ${t('nav_whatsapp')}</h2>
            <p style="font-size: 13px; color: var(--text-muted);">
              Yahan apna WhatsApp number save karein — POS se order submit hotay hi sirf order aur us ki complete items list is WhatsApp number par send kar sakein
            </p>
          </div>
          <span class="badge ${normNum ? 'badge-success' : 'badge-warning'}" style="font-size: 12.5px; padding: 6px 12px;">
            ${normNum ? `✅ Active: ${escHtml(savedNum)} (wa.me/${escHtml(normNum)})` : '⚠️ WhatsApp Number Not Set Yet'}
          </span>
        </div>

        <div class="dash-two-col" style="margin-bottom: 20px;">
          <div class="card-box">
            <h3 class="card-title" style="margin-bottom: 12px;">📱 WhatsApp Number Setup</h3>
            <form onsubmit="saveWhatsAppSettings(event)" style="display: flex; flex-direction: column; gap: 12px;">
              <div>
                <label class="form-label">WhatsApp Number (Kitchen / Rider / Owner)</label>
                <input class="form-control" name="whatsapp_number" placeholder="e.g. 03052840080 or 923052840080"
                  value="${escHtml(savedNum)}">
                <small style="color: var(--text-muted); font-size: 11.5px;">Pakistani number 03XX-XXXXXXX likh dein — system khud 92 format mein convert kar dega.</small>
              </div>

              <label style="display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 600; cursor: pointer;">
                <input type="checkbox" name="whatsapp_auto_send" ${autoSend ? 'checked' : ''}>
                Order submit hotay hi seedha WhatsApp kholein (Auto-Open on Submit)
              </label>

              <label style="display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 600; cursor: pointer;">
                <input type="checkbox" name="whatsapp_include_prices" ${includePrices ? 'checked' : ''}
                  onchange="state.settings.whatsapp_include_prices = this.checked; renderApp();">
                Message mein Prices aur Grand Total bhi shamil karein (Uncheck = Sirf Order List)
              </label>

              <div style="display: flex; gap: 10px; align-items: center;">
                <button type="submit" class="btn-wa" style="padding: 10px 18px; font-size: 13.5px;">💾 Save WhatsApp Number</button>
              </div>
              ${
                state.whatsappSavedMsg
                  ? `<div class="badge badge-success" style="align-self: flex-start; padding: 6px 10px;">✔ ${escHtml(state.whatsappSavedMsg)}</div>`
                  : ''
              }
            </form>
          </div>

          <div class="card-box">
            <div class="card-header-flex">
              <h3 class="card-title">📝 WhatsApp Order List Message Preview</h3>
              <div style="display: flex; gap: 6px;">
                <button type="button" class="btn-secondary" style="padding: 5px 10px; font-size: 12px;"
                  onclick="copyLocalLink(document.getElementById('wa-msg-preview-pre').innerText)">📋 Copy Text</button>
                <button type="button" class="btn-wa" style="padding: 5px 12px; font-size: 12px;"
                  onclick="sendOrderWhatsAppById(${sampleOrLatestOrder.id || 'null'})">💬 Test Send Now</button>
              </div>
            </div>
            <pre id="wa-msg-preview-pre" class="wa-preview-box">${escHtml(previewMsg)}</pre>
            <div style="margin-top: 10px; display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
              <input id="wa-override-num" type="text" class="form-control" style="flex: 1; min-width: 180px;"
                placeholder="Ya kisi doosray number par bhejne ke liye likhein (optional)...">
              <button type="button" class="btn-primary"
                onclick="sendOrderWhatsAppById(${sampleOrLatestOrder.id || 'null'}, document.getElementById('wa-override-num').value)">Send to Entered Number</button>
            </div>
          </div>
        </div>

        <div class="card-box">
          <div class="card-header-flex">
            <h3 class="card-title">🧾 Recent Orders — 1-Click WhatsApp List Dispatch (${(state.recentOrders || []).length})</h3>
            <button class="btn-action-header" onclick="navigateTo('whatsapp')">🔄 Refresh Orders</button>
          </div>
          <div style="overflow-x: auto;">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Invoice</th>
                  <th>Time</th>
                  <th>Type</th>
                  <th>Table / Address</th>
                  <th>Order Items List</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${
                  (state.recentOrders || []).length === 0
                    ? `<tr><td colspan="6" style="text-align: center; color: var(--text-muted); padding: 24px;">Abhi koi order record nahi hai. POS se order submit karein.</td></tr>`
                    : (state.recentOrders || [])
                        .slice(0, 25)
                        .map(
                          (o) => `
                      <tr>
                        <td><strong>${escHtml(o.invoice_number)}</strong></td>
                        <td style="font-size: 12px; white-space: nowrap;">${new Date(o.created_at).toLocaleString()}</td>
                        <td><span class="badge ${o.order_type === 'delivery' ? 'badge-warning' : o.order_type === 'dine_in' ? 'badge-info' : 'badge-success'}">${escHtml(o.order_type)}</span></td>
                        <td style="font-size: 12px;">${escHtml(o.order_type === 'delivery' ? o.delivery_address || 'Delivery' : o.table_number || 'Takeaway')}</td>
                        <td style="font-size: 12px;">${(o.items || []).map((it) => `${it.quantity}x ${escHtml(it.product_name)}${it.size && !['Deal', 'Single', 'Regular'].includes(it.size) ? ' [' + escHtml(it.size) + ']' : ''}`).join(', ')}</td>
                        <td style="white-space: nowrap; display: flex; gap: 6px;">
                          <button type="button" class="btn-secondary" style="padding: 4px 8px; font-size: 11.5px;" onclick="state.whatsappPreviewOrderId = ${o.id}; renderApp();">👁️ Preview</button>
                          <button type="button" class="btn-wa" style="padding: 4px 10px; font-size: 11.5px;" onclick="sendOrderWhatsAppById(${o.id}, document.getElementById('wa-override-num')?.value || '')">💬 Send WhatsApp</button>
                        </td>
                      </tr>
                    `
                        )
                        .join('')
                }
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  }

  // ==========================================================================
  // VIEW: DAILY DELIVERY & TABLE (DINE-IN) CUSTOMERS TRACKER
  // ==========================================================================
  function renderDailyActivityView() {
    const act = state.dailyActivity || {
      date: state.dailyActivityDate || getLocalTodayStr(),
      delivery: { orders_count: 0, total_sales: 0, delivery_charges_total: 0, orders: [] },
      dine_in: { orders_count: 0, guests_count: 0, unique_tables_count: 0, total_sales: 0, table_breakdown: [], orders: [] },
      takeaway: { orders_count: 0, total_sales: 0, orders: [] },
      tables_summary: { total: state.tables.length, occupied: 0, available: state.tables.length, reserved: 0 },
      overall: { orders_count: 0, total_sales: 0, cancelled_count: 0 },
    };

    const dlv = act.delivery || { orders_count: 0, total_sales: 0, delivery_charges_total: 0, orders: [] };
    const din = act.dine_in || { orders_count: 0, guests_count: 0, unique_tables_count: 0, total_sales: 0, table_breakdown: [], orders: [] };
    const tk = act.takeaway || { orders_count: 0, total_sales: 0, orders: [] };
    const tblSum = act.tables_summary || { total: state.tables.length, occupied: 0, available: state.tables.length };
    const overall = act.overall || { orders_count: 0, total_sales: 0, cancelled_count: 0 };

    const allOrders = [...(dlv.orders || []), ...(din.orders || []), ...(tk.orders || [])].sort(
      (a, b) => new Date(b.created_at) - new Date(a.created_at)
    );

    const activeFilter = state.dailyActivityFilter || 'all';
    const visibleOrders =
      activeFilter === 'delivery'
        ? dlv.orders || []
        : activeFilter === 'dine_in'
        ? din.orders || []
        : activeFilter === 'takeaway'
        ? tk.orders || []
        : allOrders;

    const dayOv = state.dayOverview || {};
    const curDay = dayOv.current_day || {};
    const todayM = dayOv.today_metrics || {};
    const pastDays = (dayOv.past_days || []).slice(0, 20);
    const isTodayClosed = curDay.status === 'closed';

    return `
      <div class="page-container">
        <div class="card-box" style="margin-bottom: 18px; border-left: 5px solid ${isTodayClosed ? '#dc2626' : '#16a34a'}; background: ${isTodayClosed ? '#fef2f2' : '#f0fdf4'};">
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px;">
            <div>
              <div style="font-size: 14px; font-weight: 800; color: ${isTodayClosed ? '#991b1b' : '#166534'};">
                ${isTodayClosed ? '🔒' : '🌅'} Har Din Ka Alag Book — ${escHtml(dayOv.today_date || getLocalTodayStr())} (${isTodayClosed ? 'DIN KHATAM / CLOSED' : 'DIN CHAL RAHA HAI / OPEN'})
              </div>
              <div style="font-size: 12px; color: #334155; margin-top: 3px;">
                Aaj Sales: <strong>${formatPKR(todayM.total_sales || 0)}</strong> (${todayM.orders_count || 0} orders)
                · Expenses: <strong>${formatPKR(todayM.expenses_total || 0)}</strong>
                · Khata Jama: <strong>${formatPKR(todayM.khata_collected || 0)}</strong>
                · Net Est: <strong>${formatPKR(todayM.estimated_net_profit || 0)}</strong>
              </div>
            </div>
            <div style="display: flex; gap: 8px; flex-wrap: wrap;">
              ${
                isTodayClosed
                  ? `<button class="btn-primary" onclick="reopenBusinessDayNow()">🔓 Reopen Today</button>`
                  : `<button class="btn-secondary" style="color: #dc2626; border-color: #fca5a5;" onclick="state.activeModal = 'day_control_modal'; renderApp();">🔒 Din Khatam (Close Day)</button>`
              }
              <button class="btn-secondary" onclick="state.activeModal = 'day_control_modal'; renderApp();">📅 Opening / Closing &amp; Past Days</button>
              <button class="btn-primary" onclick="printDayClosingSummary()">🖨️ Print Day Summary</button>
            </div>
          </div>
        </div>

        <div class="card-header-flex" style="margin-bottom: 18px; flex-wrap: wrap; gap: 12px;">
          <div>
            <h2>🛵 ${t('nav_daily_activity')}</h2>
            <p style="font-size: 13px; color: var(--text-muted);">
              Aaj ki delivery orders, table par khana khane wale customers (Dine-In) aur takeaway ka live hisab
            </p>
          </div>
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            <div class="subtabs-bar" style="margin-bottom: 0;">
              <button class="subtab-btn ${state.dailyActivityMode === 'day' ? 'active' : ''}" onclick="changeDailyActivityMode('day')">📅 Date</button>
              <button class="subtab-btn ${state.dailyActivityMode === 'month' ? 'active' : ''}" onclick="changeDailyActivityMode('month')">🗓️ Month</button>
              <button class="subtab-btn ${state.dailyActivityMode === 'all' ? 'active' : ''}" onclick="changeDailyActivityMode('all')">🌐 All</button>
            </div>
            ${
              state.dailyActivityMode === 'month'
                ? `<input type="month" class="form-control" style="width: auto; min-width: 150px;"
                    value="${escHtml(state.dailyActivityMonth || getLocalTodayStr().slice(0, 7))}" onchange="changeDailyActivityMode('month', this.value)">`
                : state.dailyActivityMode === 'day'
                ? `<input type="date" class="form-control" style="width: auto; min-width: 150px;"
                    value="${escHtml(state.dailyActivityDate || getLocalTodayStr())}" onchange="changeDailyActivityDate(this.value)">
                   <button class="btn-secondary" onclick="changeDailyActivityDate('${getLocalTodayStr()}')">📅 Today</button>`
                : ''
            }
            <button class="btn-action-header" onclick="refreshDailyActivity().then(renderApp)">🔄 Refresh</button>
          </div>
        </div>

        <div class="daily-kpi-grid">
          <div class="daily-kpi-card ${activeFilter === 'delivery' ? 'active-filter' : ''}" onclick="state.dailyActivityFilter = 'delivery'; renderApp();">
            <div class="kpi-icon orange">🛵</div>
            <div class="kpi-content">
              <div class="kpi-title">${t('daily_delivery_title')}</div>
              <div class="kpi-value">${dlv.orders_count} Orders</div>
              <div class="kpi-subtitle">Sales: <strong style="color: var(--primary);">${formatPKR(dlv.total_sales)}</strong> (Fee: ${formatPKR(dlv.delivery_charges_total || 0)})</div>
            </div>
          </div>

          <div class="daily-kpi-card ${activeFilter === 'dine_in' ? 'active-filter' : ''}" onclick="state.dailyActivityFilter = 'dine_in'; renderApp();">
            <div class="kpi-icon blue">🪑</div>
            <div class="kpi-content">
              <div class="kpi-title">${t('daily_dine_in_title')}</div>
              <div class="kpi-value">${din.guests_count} Customers</div>
              <div class="kpi-subtitle">${din.orders_count} Table Bills · ${din.unique_tables_count} Tables · <strong style="color: var(--info);">${formatPKR(din.total_sales)}</strong></div>
            </div>
          </div>

          <div class="daily-kpi-card ${activeFilter === 'takeaway' ? 'active-filter' : ''}" onclick="state.dailyActivityFilter = 'takeaway'; renderApp();">
            <div class="kpi-icon purple">🛍️</div>
            <div class="kpi-content">
              <div class="kpi-title">${t('daily_takeaway_title')}</div>
              <div class="kpi-value">${tk.orders_count} Orders</div>
              <div class="kpi-subtitle">Sales: <strong>${formatPKR(tk.total_sales)}</strong></div>
            </div>
          </div>

          <div class="daily-kpi-card ${activeFilter === 'all' ? 'active-filter' : ''}" onclick="state.dailyActivityFilter = 'all'; renderApp();">
            <div class="kpi-icon green">💰</div>
            <div class="kpi-content">
              <div class="kpi-title">Total Day Summary & Live Tables</div>
              <div class="kpi-value">${formatPKR(overall.total_sales)}</div>
              <div class="kpi-subtitle">${overall.orders_count} Total Orders · Occupied Tables: <strong>${tblSum.occupied}/${tblSum.total}</strong></div>
            </div>
          </div>
        </div>

        <div class="card-box" style="margin-bottom: 18px;">
          <div class="card-header-flex">
            <h3 class="card-title">🪑 Table-Wise Dine-In Customers (${escHtml(act.date)})</h3>
            <div style="display: flex; gap: 8px; align-items: center;">
              <span class="badge badge-warning">Occupied Now: ${tblSum.occupied}</span>
              <span class="badge badge-success">Available: ${tblSum.available}</span>
              <button class="btn-secondary" style="font-size: 12px; padding: 5px 10px;" onclick="navigateTo('tables')">Manage Tables</button>
            </div>
          </div>
          <div class="daily-table-chips">
            ${(din.table_breakdown || [])
              .map(
                (tb) => `
              <div class="daily-table-chip ${tb.orders_count > 0 ? 'has-orders' : ''} ${tb.live_status === 'occupied' ? 'occupied-live' : ''}">
                <div style="display: flex; justify-content: space-between; align-items: center;">
                  <strong style="font-size: 14px;">${escHtml(tb.table_number)}</strong>
                  <span class="badge ${tb.live_status === 'occupied' ? 'badge-warning' : 'badge-success'}">${escHtml(tb.live_status)}</span>
                </div>
                <div style="font-size: 12px; color: var(--text-main);">Customers: <strong>${tb.guests_count}</strong> (${tb.orders_count} bills)</div>
                <div style="font-size: 12px; font-weight: 700; color: var(--primary);">${formatPKR(tb.total_sales)}</div>
              </div>
            `
              )
              .join('')}
          </div>
        </div>

        <div class="card-box">
          <div class="card-header-flex" style="flex-wrap: wrap; gap: 10px;">
            <h3 class="card-title">📋 Order Details (${escHtml(act.date)})</h3>
            <div class="subtabs-bar" style="margin-bottom: 0;">
              <button class="subtab-btn ${activeFilter === 'all' ? 'active' : ''}" onclick="state.dailyActivityFilter = 'all'; renderApp();">All (${allOrders.length})</button>
              <button class="subtab-btn ${activeFilter === 'delivery' ? 'active' : ''}" onclick="state.dailyActivityFilter = 'delivery'; renderApp();">🛵 Delivery (${dlv.orders_count})</button>
              <button class="subtab-btn ${activeFilter === 'dine_in' ? 'active' : ''}" onclick="state.dailyActivityFilter = 'dine_in'; renderApp();">🪑 Table / Dine-In (${din.orders_count})</button>
              <button class="subtab-btn ${activeFilter === 'takeaway' ? 'active' : ''}" onclick="state.dailyActivityFilter = 'takeaway'; renderApp();">🛍️ Takeaway (${tk.orders_count})</button>
            </div>
          </div>

          <div style="overflow-x: auto;">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Invoice</th>
                  <th>Time</th>
                  <th>Type</th>
                  <th>Table / Address</th>
                  <th>Customer</th>
                  <th>Guests</th>
                  <th>Items</th>
                  <th>Total</th>
                  <th>Receipt</th>
                </tr>
              </thead>
              <tbody>
                ${
                  visibleOrders.length === 0
                    ? `<tr><td colspan="9" style="text-align: center; color: var(--text-muted); padding: 28px;">Is date/filter par koi order record nahi mila.</td></tr>`
                    : visibleOrders
                        .map((o) => {
                          const typeBadge =
                            o.order_type === 'delivery'
                              ? `<span class="badge badge-warning">🛵 Delivery</span>`
                              : o.order_type === 'dine_in'
                              ? `<span class="badge badge-info">🪑 Dine-In</span>`
                              : `<span class="badge badge-success">🛍️ Takeaway</span>`;
                          const locText =
                            o.order_type === 'delivery'
                              ? escHtml(o.delivery_address || 'Delivery Address Not Entered')
                              : o.order_type === 'dine_in'
                              ? escHtml(o.table_number || 'Counter Table')
                              : 'Counter Pickup';
                          return `
                        <tr>
                          <td><strong>${escHtml(o.invoice_number)}</strong></td>
                          <td style="font-size: 12px; white-space: nowrap;">${new Date(o.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td>
                          <td>${typeBadge}</td>
                          <td style="font-size: 12.5px;">${locText}</td>
                          <td>
                            <div style="font-weight: 600;">${escHtml(o.customer_name || 'Walk-in Customer')}</div>
                            ${o.customer_phone ? `<div style="font-size: 11px; color: var(--text-muted);">${escHtml(o.customer_phone)}</div>` : ''}
                          </td>
                          <td><strong>${o.order_type === 'dine_in' ? Math.max(1, parseInt(o.guest_count, 10) || 1) : '-'}</strong></td>
                          <td style="font-size: 12px;">${(o.items || []).map((it) => `${it.quantity}x ${escHtml(it.product_name)}`).join(', ')}</td>
                          <td><strong style="color: var(--primary);">${formatPKR(o.grand_total)}</strong></td>
                          <td style="white-space: nowrap; display: flex; gap: 4px;">
                            <button class="btn-secondary" style="padding: 4px 8px; font-size: 11.5px;" onclick="openReceiptByOrderId(${o.id})">🧾 View</button>
                            <button class="btn-wa" style="padding: 4px 8px; font-size: 11.5px;" onclick="sendOrderWhatsAppById(${o.id})">💬 WA</button>
                            ${o.order_status !== 'cancelled' ? `<button class="btn-secondary" style="padding: 4px 8px; font-size: 11.5px; color: #dc2626; border-color: #fecaca; background: #fef2f2;" onclick="openCancelOrderModal(${o.id})">❌ Cancel</button>` : `<span class="badge badge-danger">CANCELLED</span>`}
                          </td>
                        </tr>
                      `;
                        })
                        .join('')
                }
              </tbody>
            </table>
          </div>
        </div>
        <div class="card-box" style="margin-top: 18px;">
          <div class="card-header-flex">
            <h3 class="card-title">📅 Har Din Ka Alag Record (Daily Start &amp; Close Book)</h3>
            <span style="font-size: 12px; color: var(--text-muted);">Har tarikh ka alag shuru aur khatam hisab</span>
          </div>
          <div style="overflow-x: auto;">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Status</th>
                  <th>Orders</th>
                  <th>Total Sales</th>
                  <th>Expenses</th>
                  <th>Khata Jama</th>
                  <th>Net Profit</th>
                  <th>Start / Close Time</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                ${
                  pastDays.length === 0
                    ? `<tr><td colspan="9" style="text-align: center; color: var(--text-muted); padding: 18px;">Abhi koi daily record nahi.</td></tr>`
                    : pastDays
                        .map((dy) => {
                          const dm = dy.metrics || {};
                          const stBadge = dy.status === 'open'
                            ? `<span class="badge badge-success">OPEN</span>`
                            : `<span class="badge badge-danger">${escHtml((dy.status || 'closed').toUpperCase())}</span>`;
                          return `
                            <tr>
                              <td><strong>${escHtml(dy.business_date)}</strong></td>
                              <td>${stBadge}</td>
                              <td>${dm.orders_count || 0}</td>
                              <td><strong>${formatPKR(dm.total_sales || 0)}</strong></td>
                              <td>${formatPKR(dm.expenses_total || 0)}</td>
                              <td style="color: var(--success); font-weight: 700;">${formatPKR(dm.khata_collected || 0)}</td>
                              <td><strong style="color: var(--primary);">${formatPKR(dm.estimated_net_profit || 0)}</strong></td>
                              <td style="font-size: 11px;">
                                ${dy.opened_at ? `Start: ${new Date(dy.opened_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : '-'}<br>
                                ${dy.closed_at ? `End: ${new Date(dy.closed_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Open'}
                              </td>
                              <td style="white-space: nowrap; display: flex; gap: 4px;">
                                <button class="btn-secondary" style="padding: 3px 8px; font-size: 11px;" onclick="changeDailyActivityDate('${escHtml(dy.business_date)}')">👁️ View</button>
                                <button class="btn-secondary" style="padding: 3px 8px; font-size: 11px;" onclick='printDayClosingSummary(${JSON.stringify(dy).replace(/'/g, "&#39;")})'>🖨️</button>
                              </td>
                            </tr>
                          `;
                        })
                        .join('')
                }
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  }

  // ==========================================================================
  // VIEW: REPORTS & COMPLETE DATE / MONTH RECORDS EXPLORER
  // ==========================================================================
  function renderReportsView() {
    const pr = state.periodRecords || { filter: { label: state.reportsMonth }, summary: {}, records: {} };
    const s = pr.summary || {};
    const recs = pr.records || {};
    const tab = state.reportsTab || 'summary';
    const q = (state.reportsSearch || '').trim().toLowerCase();
    const todayStr = getLocalTodayStr();
    const thisMonthStr = todayStr.slice(0, 7);

    const filterText = (row, fields) => {
      if (!q) return true;
      return fields.some((f) => String(f || '').toLowerCase().includes(q));
    };

    const ordersList = (recs.orders || []).filter((o) =>
      filterText(o, [o.invoice_number, o.customer_name, o.customer_phone, o.table_number, o.delivery_address, o.order_type, (o.items || []).map((i) => i.product_name).join(' ')])
    );
    const purchasesList = (recs.purchases || []).filter((p) =>
      filterText(p, [p.invoice_number, p.supplier_name, p.items_summary, p.notes])
    );
    const supPayList = (recs.supplier_payments || []).filter((sp) =>
      filterText(sp, [sp.supplier_name, sp.payment_method, sp.notes])
    );
    const stockList = (recs.stock_movements || []).filter((m) =>
      filterText(m, [m.ingredient_name, m.movement_type, m.reason])
    );
    const salPayList = (recs.salary_payments || []).filter((sp) =>
      filterText(sp, [sp.employee_name, sp.job_title, sp.payment_type, sp.payment_method, sp.notes])
    );
    const salRecList = (recs.salary_records || []).filter((sr) =>
      filterText(sr, [sr.employee_name, sr.job_title, sr.month, sr.status])
    );
    const attList = (recs.attendance || []).filter((a) =>
      filterText(a, [a.employee_name, a.job_title, a.status, a.date])
    );
    const expList = (recs.expenses || []).filter((e) =>
      filterText(e, [e.category_name, e.paid_to, e.description, e.payment_method])
    );

    const grossMargin = s.total_revenue > 0 ? Math.round((s.gross_profit / s.total_revenue) * 100) : 0;
    const netMargin = s.total_revenue > 0 ? Math.round((s.net_profit / s.total_revenue) * 100) : 0;

    return `
      <div class="page-container">
        <div class="card-header-flex" style="margin-bottom: 16px; flex-wrap: wrap; gap: 12px;">
          <div>
            <h2>📈 ${t('nav_reports')}</h2>
            <p style="font-size: 13px; color: var(--text-muted);">
              Kisi bhi Date, Month ya Range ka complete record: Sales, Delivery, Table Customers, Saman/Purchases, Stock, Salaries & Expenses (${escHtml(pr.filter?.label || '')})
            </p>
          </div>
          <div style="display: flex; gap: 8px; flex-wrap: wrap;">
            <button class="btn-secondary" onclick="changeReportsPeriod({ reportsMode: 'day', reportsDate: '${todayStr}' })">📅 Aaj (Today)</button>
            <button class="btn-secondary" onclick="changeReportsPeriod({ reportsMode: 'month', reportsMonth: '${thisMonthStr}' })">🗓️ Is Mahine (${thisMonthStr})</button>
            <button class="btn-action-header" onclick="window.print()">🖨️ Print Report</button>
            ${
              state.user?.role === 'admin'
                ? `<button class="btn-secondary" style="color: #dc2626; border-color: #fca5a5;" onclick="state.activeModal = 'reset_records_modal'; renderApp();">🧹 Clear / Reset Records</button>`
                : ''
            }
          </div>
        </div>

        <!-- Date / Month / Range Selector Bar -->
        <div class="card-box" style="margin-bottom: 16px; padding: 14px 16px;">
          <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px;">
            <div class="subtabs-bar" style="margin-bottom: 0;">
              <button class="subtab-btn ${state.reportsMode === 'day' ? 'active' : ''}" onclick="changeReportsPeriod({ reportsMode: 'day' })">📅 Specific Date</button>
              <button class="subtab-btn ${state.reportsMode === 'month' ? 'active' : ''}" onclick="changeReportsPeriod({ reportsMode: 'month' })">🗓️ Whole Month</button>
              <button class="subtab-btn ${state.reportsMode === 'range' ? 'active' : ''}" onclick="changeReportsPeriod({ reportsMode: 'range' })">📆 Custom Range</button>
              <button class="subtab-btn ${state.reportsMode === 'all' ? 'active' : ''}" onclick="changeReportsPeriod({ reportsMode: 'all' })">🌐 All Time</button>
            </div>

            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
              ${
                state.reportsMode === 'day'
                  ? `<input type="date" class="form-control" style="width: auto; min-width: 155px;"
                      value="${escHtml(state.reportsDate || todayStr)}" onchange="changeReportsPeriod({ reportsMode: 'day', reportsDate: this.value })">`
                  : state.reportsMode === 'month'
                  ? `<input type="month" class="form-control" style="width: auto; min-width: 155px;"
                      value="${escHtml(state.reportsMonth || thisMonthStr)}" onchange="changeReportsPeriod({ reportsMode: 'month', reportsMonth: this.value })">`
                  : state.reportsMode === 'range'
                  ? `<input type="date" class="form-control" style="width: auto;" value="${escHtml(state.reportsFrom || todayStr)}" onchange="changeReportsPeriod({ reportsMode: 'range', reportsFrom: this.value })">
                     <span style="font-size: 12px; font-weight: 700;">to</span>
                     <input type="date" class="form-control" style="width: auto;" value="${escHtml(state.reportsTo || todayStr)}" onchange="changeReportsPeriod({ reportsMode: 'range', reportsTo: this.value })">`
                  : ''
              }
              <input id="reports-search-inp" type="text" class="form-control" style="width: 220px;" placeholder="Search staff, supplier, invoice, saman..."
                value="${escHtml(state.reportsSearch || '')}" oninput="const pos = this.selectionStart; state.reportsSearch = this.value; renderApp(); const el = document.getElementById('reports-search-inp'); if (el) { el.focus(); el.setSelectionRange(pos, pos); }">
            </div>
          </div>
        </div>

        <!-- 5 Period KPI Summary Cards -->
        <div class="daily-kpi-grid" style="margin-bottom: 16px;">
          <div class="daily-kpi-card ${tab === 'orders' ? 'active-filter' : ''}" onclick="state.reportsTab = 'orders'; renderApp();">
            <div class="kpi-icon green">🧾</div>
            <div class="kpi-content">
              <div class="kpi-title">Sales & Orders</div>
              <div class="kpi-value">${formatPKR(s.total_revenue || 0)}</div>
              <div class="kpi-subtitle">${s.orders_count || 0} Orders · 🛵${s.delivery_count || 0} Delivery · 🪑${s.dine_in_guests || 0} Guests</div>
            </div>
          </div>

          <div class="daily-kpi-card ${tab === 'saman' ? 'active-filter' : ''}" onclick="state.reportsTab = 'saman'; renderApp();">
            <div class="kpi-icon blue">🚛</div>
            <div class="kpi-content">
              <div class="kpi-title">Saman / Purchases</div>
              <div class="kpi-value">${formatPKR(s.purchases_total || 0)}</div>
              <div class="kpi-subtitle">${s.purchases_count || 0} Invoices · Paid: ${formatPKR(s.purchases_paid || 0)}</div>
            </div>
          </div>

          <div class="daily-kpi-card ${tab === 'salaries' ? 'active-filter' : ''}" onclick="state.reportsTab = 'salaries'; renderApp();">
            <div class="kpi-icon purple">👔</div>
            <div class="kpi-content">
              <div class="kpi-title">Salaries & Advances</div>
              <div class="kpi-value">${formatPKR(s.salary_payments_total || 0)}</div>
              <div class="kpi-subtitle">${s.salary_payments_count || 0} Payments · ${s.attendance_count || 0} Attendance</div>
            </div>
          </div>

          <div class="daily-kpi-card ${tab === 'expenses' ? 'active-filter' : ''}" onclick="state.reportsTab = 'expenses'; renderApp();">
            <div class="kpi-icon red">💸</div>
            <div class="kpi-content">
              <div class="kpi-title">Shop Expenses</div>
              <div class="kpi-value">${formatPKR(s.expenses_total || 0)}</div>
              <div class="kpi-subtitle">${s.expenses_count || 0} Expense Entries</div>
            </div>
          </div>

          <div class="daily-kpi-card ${tab === 'summary' ? 'active-filter' : ''}" onclick="state.reportsTab = 'summary'; renderApp();">
            <div class="kpi-icon orange">💰</div>
            <div class="kpi-content">
              <div class="kpi-title">Period Net Profit</div>
              <div class="kpi-value">${formatPKR(s.net_profit || 0)}</div>
              <div class="kpi-subtitle">Net Cash Flow: <strong>${formatPKR(s.net_cash_flow || 0)}</strong></div>
            </div>
          </div>
        </div>

        <!-- Category Record Tabs -->
        <div class="subtabs-bar">
          <button class="subtab-btn ${tab === 'summary' ? 'active' : ''}" onclick="state.reportsTab = 'summary'; renderApp();">💰 Profit & P/L Summary</button>
          <button class="subtab-btn ${tab === 'orders' ? 'active' : ''}" onclick="state.reportsTab = 'orders'; renderApp();">🧾 Orders & Delivery (${ordersList.length})</button>
          <button class="subtab-btn ${tab === 'saman' ? 'active' : ''}" onclick="state.reportsTab = 'saman'; renderApp();">🚛 Saman / Purchases (${purchasesList.length})</button>
          <button class="subtab-btn ${tab === 'stock' ? 'active' : ''}" onclick="state.reportsTab = 'stock'; renderApp();">📦 Stock & Saman Usage (${stockList.length})</button>
          <button class="subtab-btn ${tab === 'salaries' ? 'active' : ''}" onclick="state.reportsTab = 'salaries'; renderApp();">👔 Salaries & Staff (${salPayList.length})</button>
          <button class="subtab-btn ${tab === 'expenses' ? 'active' : ''}" onclick="state.reportsTab = 'expenses'; renderApp();">💸 Expenses (${expList.length})</button>
        </div>

        ${
          tab === 'summary'
            ? `<div class="card-box">
                <div class="card-header-flex"><h3 class="card-title">📊 Profit, Loss & Cash Summary — ${escHtml(pr.filter?.label || '')}</h3></div>
                <table class="data-table">
                  <thead><tr><th>Record Category</th><th>Details / Counts</th><th>Amount (PKR)</th></tr></thead>
                  <tbody>
                    <tr><td><strong>Total Sales Revenue</strong></td><td>${s.orders_count || 0} Orders (🛵 ${s.delivery_count || 0} Delivery = ${formatPKR(s.delivery_sales || 0)} · 🪑 ${s.dine_in_guests || 0} Table Guests = ${formatPKR(s.dine_in_sales || 0)} · 🛍️ ${s.takeaway_count || 0} Takeaway = ${formatPKR(s.takeaway_sales || 0)})</td><td><strong style="color: var(--primary); font-size: 16px;">${formatPKR(s.total_revenue || 0)}</strong></td></tr>
                    <tr><td>Estimated Cost of Goods Sold (COGS ~44%)</td><td>Ingredients & kitchen recipes consumed</td><td><strong style="color: var(--danger);">${formatPKR(s.cogs || 0)}</strong></td></tr>
                    <tr style="background: #f8fafc;"><td><strong>Gross Operating Profit</strong></td><td>${grossMargin}% Gross Margin</td><td><strong style="color: var(--success); font-size: 15px;">${formatPKR(s.gross_profit || 0)}</strong></td></tr>
                    <tr><td>Saman / Stock Purchases (Selected Period)</td><td>${s.purchases_count || 0} Invoices (Paid ${formatPKR(s.purchases_paid || 0)} · Pending Due ${formatPKR(s.purchases_due || 0)}) + ${s.supplier_payments_count || 0} Supplier Payments (${formatPKR(s.supplier_payments_total || 0)})</td><td><strong>${formatPKR(s.purchases_total || 0)}</strong></td></tr>
                    <tr><td>Less: Employee Salaries & Advances Paid</td><td>${s.salary_payments_count || 0} salary/advance transactions</td><td><strong style="color: var(--danger);">${formatPKR(s.salary_payments_total || 0)}</strong></td></tr>
                    <tr><td>Less: Daily Shop Expenses</td><td>${s.expenses_count || 0} expense vouchers</td><td><strong style="color: var(--danger);">${formatPKR(s.expenses_total || 0)}</strong></td></tr>
                    <tr style="background: #ffedd5;"><td><strong style="font-size: 16px;">Net Operating Profit (${escHtml(pr.filter?.label || '')})</strong></td><td>${netMargin}% Net Margin · Net Cash Flow (Sales - Paid Outflows): <strong>${formatPKR(s.net_cash_flow || 0)}</strong></td><td><strong style="color: var(--primary); font-size: 18px;">${formatPKR(s.net_profit || 0)}</strong></td></tr>
                  </tbody>
                </table>
              </div>`
            : tab === 'orders'
            ? `<div class="card-box">
                <div class="card-header-flex"><h3 class="card-title">🧾 Orders, Delivery & Table Customers (${ordersList.length})</h3></div>
                <div style="overflow-x: auto;">
                  <table class="data-table">
                    <thead><tr><th>Date & Time</th><th>Invoice</th><th>Type</th><th>Table / Address</th><th>Customer</th><th>Guests</th><th>Items</th><th>Total</th><th>Action</th></tr></thead>
                    <tbody>
                      ${
                        ordersList.length === 0
                          ? `<tr><td colspan="9" style="text-align: center; color: var(--text-muted); padding: 26px;">Is date/month par koi order nahi mila.</td></tr>`
                          : ordersList
                              .map((o) => `
                            <tr>
                              <td style="font-size: 12px; white-space: nowrap;">${new Date(o.created_at).toLocaleString()}</td>
                              <td><strong>${escHtml(o.invoice_number)}</strong></td>
                              <td><span class="badge ${o.order_type === 'delivery' ? 'badge-warning' : o.order_type === 'dine_in' ? 'badge-info' : 'badge-success'}">${escHtml(o.order_type)}</span></td>
                              <td style="font-size: 12px;">${escHtml(o.order_type === 'delivery' ? o.delivery_address || 'Delivery' : o.table_number || 'Takeaway')}</td>
                              <td>${escHtml(o.customer_name || 'Walk-in')}</td>
                              <td><strong>${o.order_type === 'dine_in' ? Math.max(1, parseInt(o.guest_count, 10) || 1) : '-'}</strong></td>
                              <td style="font-size: 12px;">${(o.items || []).map((it) => `${it.quantity}x ${escHtml(it.product_name)}`).join(', ')}</td>
                              <td><strong style="color: var(--primary);">${formatPKR(o.grand_total)}</strong></td>
                              <td style="white-space: nowrap; display: flex; gap: 4px;">
                                <button class="btn-secondary" style="padding: 4px 8px; font-size: 11px;" onclick="openReceiptByOrderId(${o.id})">🧾 Receipt</button>
                                <button class="btn-wa" style="padding: 4px 8px; font-size: 11px;" onclick="sendOrderWhatsAppById(${o.id})">💬 WA</button>
                                ${o.order_status !== 'cancelled' ? `<button class="btn-secondary" style="padding: 4px 8px; font-size: 11px; color: #dc2626; border-color: #fecaca; background: #fef2f2;" onclick="openCancelOrderModal(${o.id})">❌ Cancel</button>` : `<span class="badge badge-danger">CANCELLED</span>`}
                              </td>
                            </tr>`)
                              .join('')
                      }
                    </tbody>
                  </table>
                </div>
              </div>`
            : tab === 'saman'
            ? `<div class="card-box" style="margin-bottom: 16px;">
                <div class="card-header-flex"><h3 class="card-title">🚛 Saman / Raw Material Purchases (${purchasesList.length})</h3></div>
                <div style="overflow-x: auto;">
                  <table class="data-table">
                    <thead><tr><th>Date</th><th>Invoice</th><th>Supplier</th><th>Saman Items</th><th>Total</th><th>Paid</th><th>Due</th><th>Notes</th></tr></thead>
                    <tbody>
                      ${
                        purchasesList.length === 0
                          ? `<tr><td colspan="8" style="text-align: center; color: var(--text-muted); padding: 24px;">Is date/month par koi saman purchase record nahi mila.</td></tr>`
                          : purchasesList
                              .map((p) => `
                            <tr>
                              <td style="white-space: nowrap;">${escHtml(p.purchase_date || p.created_at.slice(0, 10))}</td>
                              <td><strong>${escHtml(p.invoice_number)}</strong></td>
                              <td><strong>${escHtml(p.supplier_name)}</strong></td>
                              <td style="font-size: 12px;">${escHtml(p.items_summary || '-')}</td>
                              <td><strong>${formatPKR(p.total_amount)}</strong></td>
                              <td style="color: var(--success); font-weight: 700;">${formatPKR(p.paid_amount)}</td>
                              <td style="color: var(--danger); font-weight: 700;">${formatPKR(p.remaining_balance)}</td>
                              <td style="font-size: 12px;">${escHtml(p.notes || '-')}</td>
                            </tr>`)
                              .join('')
                      }
                    </tbody>
                  </table>
                </div>
              </div>
              <div class="card-box">
                <div class="card-header-flex"><h3 class="card-title">💳 Supplier Payments (${supPayList.length})</h3></div>
                <div style="overflow-x: auto;">
                  <table class="data-table">
                    <thead><tr><th>Date</th><th>Supplier</th><th>Amount</th><th>Method</th><th>Notes</th></tr></thead>
                    <tbody>
                      ${
                        supPayList.length === 0
                          ? `<tr><td colspan="5" style="text-align: center; color: var(--text-muted); padding: 20px;">Is period mein koi supplier payment nahi.</td></tr>`
                          : supPayList
                              .map((sp) => `<tr><td>${escHtml(sp.payment_date || '')}</td><td><strong>${escHtml(sp.supplier_name)}</strong></td><td style="color: var(--success); font-weight: 700;">${formatPKR(sp.amount)}</td><td>${escHtml(sp.payment_method)}</td><td>${escHtml(sp.notes || '-')}</td></tr>`)
                              .join('')
                      }
                    </tbody>
                  </table>
                </div>
              </div>`
            : tab === 'stock'
            ? `<div class="card-box">
                <div class="card-header-flex"><h3 class="card-title">📦 Stock & Saman Usage History (${stockList.length})</h3></div>
                <div style="overflow-x: auto;">
                  <table class="data-table">
                    <thead><tr><th>Date & Time</th><th>Saman / Ingredient</th><th>Type</th><th>Change</th><th>Prev ➔ New Stock</th><th>Reason</th></tr></thead>
                    <tbody>
                      ${
                        stockList.length === 0
                          ? `<tr><td colspan="6" style="text-align: center; color: var(--text-muted); padding: 24px;">Is date/month par koi stock movement nahi mili.</td></tr>`
                          : stockList
                              .map((m) => `
                            <tr>
                              <td style="font-size: 12px; white-space: nowrap;">${new Date(m.created_at).toLocaleString()}</td>
                              <td><strong>${escHtml(m.ingredient_name)}</strong></td>
                              <td><span class="badge ${m.quantity >= 0 ? 'badge-success' : 'badge-warning'}">${escHtml(m.movement_type)}</span></td>
                              <td style="font-weight: 800; color: ${m.quantity >= 0 ? 'var(--success)' : 'var(--danger)'};">${m.quantity >= 0 ? '+' : ''}${m.quantity} ${escHtml(m.unit || '')}</td>
                              <td style="font-size: 12px;">${m.previous_stock} ➔ <strong>${m.new_stock} ${escHtml(m.unit || '')}</strong></td>
                              <td style="font-size: 12px;">${escHtml(m.reason || '')}</td>
                            </tr>`)
                              .join('')
                      }
                    </tbody>
                  </table>
                </div>
              </div>`
            : tab === 'salaries'
            ? `<div class="card-box" style="margin-bottom: 16px;">
                <div class="card-header-flex"><h3 class="card-title">👔 Salary & Advance Transactions (${salPayList.length})</h3></div>
                <div style="overflow-x: auto;">
                  <table class="data-table">
                    <thead><tr><th>Date</th><th>Staff Name</th><th>Role</th><th>Type</th><th>Amount</th><th>Method</th><th>Notes</th></tr></thead>
                    <tbody>
                      ${
                        salPayList.length === 0
                          ? `<tr><td colspan="7" style="text-align: center; color: var(--text-muted); padding: 24px;">Is date/month par koi salary payment record nahi mila.</td></tr>`
                          : salPayList
                              .map((sp) => `
                            <tr>
                              <td style="white-space: nowrap;">${escHtml(sp.payment_date || '')}</td>
                              <td><strong>${escHtml(sp.employee_name)}</strong></td>
                              <td>${escHtml(sp.job_title || '')}</td>
                              <td><span class="badge badge-info">${escHtml(sp.payment_type)}</span></td>
                              <td><strong style="color: var(--primary);">${formatPKR(sp.amount)}</strong></td>
                              <td>${escHtml(sp.payment_method)}</td>
                              <td>${escHtml(sp.notes || '-')}</td>
                            </tr>`)
                              .join('')
                      }
                    </tbody>
                  </table>
                </div>
              </div>
              <div class="card-box" style="margin-bottom: 16px;">
                <div class="card-header-flex"><h3 class="card-title">📒 Monthly Salary Sheet & Balances (${salRecList.length})</h3></div>
                <div style="overflow-x: auto;">
                  <table class="data-table">
                    <thead><tr><th>Month</th><th>Staff</th><th>Base Salary</th><th>Paid / Advance</th><th>Remaining</th><th>Status</th></tr></thead>
                    <tbody>
                      ${
                        salRecList.length === 0
                          ? `<tr><td colspan="6" style="text-align: center; color: var(--text-muted); padding: 20px;">No salary ledger records for selected month.</td></tr>`
                          : salRecList
                              .map((sr) => `<tr><td>${escHtml(sr.month)}</td><td><strong>${escHtml(sr.employee_name)}</strong> (${escHtml(sr.job_title)})</td><td>${formatPKR(sr.base_salary)}</td><td style="color: var(--success); font-weight: 700;">${formatPKR(sr.paid_amount)}</td><td style="color: var(--danger); font-weight: 700;">${formatPKR(sr.remaining_balance)}</td><td><span class="badge ${sr.status === 'paid' ? 'badge-success' : 'badge-warning'}">${escHtml(sr.status)}</span></td></tr>`)
                              .join('')
                      }
                    </tbody>
                  </table>
                </div>
              </div>
              <div class="card-box">
                <div class="card-header-flex"><h3 class="card-title">🕒 Attendance Log (${attList.length})</h3></div>
                <div style="overflow-x: auto;">
                  <table class="data-table">
                    <thead><tr><th>Date</th><th>Staff</th><th>Status</th><th>Check-In</th><th>Check-Out</th></tr></thead>
                    <tbody>
                      ${
                        attList.length === 0
                          ? `<tr><td colspan="5" style="text-align: center; color: var(--text-muted); padding: 20px;">Is period par koi hazri record nahi.</td></tr>`
                          : attList
                              .map((a) => `<tr><td>${escHtml(a.date)}</td><td><strong>${escHtml(a.employee_name)}</strong></td><td><span class="badge badge-success">${escHtml(a.status)}</span></td><td>${escHtml(a.check_in_time || '-')}</td><td>${escHtml(a.check_out_time || '-')}</td></tr>`)
                              .join('')
                      }
                    </tbody>
                  </table>
                </div>
              </div>`
            : `<div class="card-box">
                <div class="card-header-flex"><h3 class="card-title">💸 Shop Expenses (${expList.length})</h3></div>
                <div style="overflow-x: auto;">
                  <table class="data-table">
                    <thead><tr><th>Date</th><th>Category</th><th>Paid To</th><th>Amount</th><th>Method</th><th>Description</th></tr></thead>
                    <tbody>
                      ${
                        expList.length === 0
                          ? `<tr><td colspan="6" style="text-align: center; color: var(--text-muted); padding: 24px;">Is date/month par koi kharch record nahi mila.</td></tr>`
                          : expList
                              .map((e) => `
                            <tr>
                              <td style="white-space: nowrap;">${escHtml(e.expense_date || '')}</td>
                              <td><span class="badge badge-warning">${escHtml(e.category_name)}</span></td>
                              <td><strong>${escHtml(e.paid_to || '-')}</strong></td>
                              <td><strong style="color: var(--danger);">${formatPKR(e.amount)}</strong></td>
                              <td>${escHtml(e.payment_method || 'cash')}</td>
                              <td style="font-size: 12px;">${escHtml(e.description || '-')}</td>
                            </tr>`)
                              .join('')
                      }
                    </tbody>
                  </table>
                </div>
              </div>`
        }
      </div>
    `;
  }

  // ==========================================================================
  // VIEW: SETTINGS, BRANDING, BACKUP & AUDIT LOGS
  // ==========================================================================
  function renderSettingsView() {
    const s = state.settings;
    return `
      <div class="page-container">
        <div class="card-header-flex" style="margin-bottom: 20px;">
          <div><h2>⚙️ Restaurant Branding, Network, Thermal Printer & Backup</h2></div>
        </div>
        <div class="dash-two-col">
          <div class="card-box">
            <h3 class="card-title" style="margin-bottom: 12px;">🍔 Restaurant Logo & Menu Branding</h3>
            <div style="display: flex; align-items: center; gap: 14px; margin-bottom: 16px; padding: 12px; background: #09090d; border-radius: 10px; border: 1.5px solid #d4af37;">
              ${
                s.menu_logo_url
                  ? `<img src="${escHtml(s.menu_logo_url)}" style="width: 64px; height: 64px; border-radius: 10px; object-fit: cover; border: 1px solid #d4af37;">`
                  : `<div style="width: 64px; height: 64px; border-radius: 10px; background: #181820; color: #fbbf24; display: flex; align-items: center; justify-content: center; font-size: 28px; border: 1px solid #d4af37;">🍔</div>`
              }
              <div style="flex: 1; color: #ffffff;">
                <div style="font-weight: 800; color: #fbbf24;">${escHtml(s.menu_brand_name || 'GARAGEM HAM BURGER')}</div>
                <div style="font-size: 11px; color: #a1a1aa;">Editable restaurant logo & black-gold menu identity</div>
              </div>
              <button class="btn-primary" style="background: #d4af37; color: #09090d;" onclick="triggerLogoUpload()">Upload Logo</button>
              ${s.menu_logo_url ? `<button class="btn-secondary" onclick="removeBrandLogo()">Remove</button>` : ''}
            </div>

            <form onsubmit="saveSettingsForm(event)" style="display: flex; flex-direction: column; gap: 10px;">
              <div><label class="form-label">Menu Branding Name</label><input class="form-control" name="menu_brand_name" value="${escHtml(s.menu_brand_name || 'GARAGEM HAM BURGER')}" required></div>
              <div><label class="form-label">Legal / Software Header Name</label><input class="form-control" name="cafe_name" value="${escHtml(s.cafe_name || 'GARAGEM HAM BURGER')}" required></div>
              <div><label class="form-label">Menu Tagline</label><input class="form-control" name="menu_brand_tagline" value="${escHtml(s.menu_brand_tagline || '')}"></div>
              <div><label class="form-label">Address</label><input class="form-control" name="address" value="${escHtml(s.address || '')}"></div>
              <div><label class="form-label">Phone</label><input class="form-control" name="phone" value="${escHtml(s.phone || '')}"></div>
              <button type="submit" class="btn-primary" style="margin-top: 6px;">💾 Save Restaurant Settings</button>
            </form>
          </div>

          <div class="card-box">
            <div class="card-header-flex" style="flex-wrap: wrap; gap: 8px;">
              <h3 class="card-title">💾 Verified Backups & Restore</h3>
              <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                ${
                  state.user?.role === 'admin'
                    ? `<button class="btn-secondary" style="color: #dc2626; border-color: #fca5a5;" onclick="state.activeModal = 'reset_records_modal'; renderApp();">🧹 Clear Records / Start Fresh</button>`
                    : ''
                }
                <button class="btn-primary" onclick="createBackup()">➕ Backup Now</button>
              </div>
            </div>
            <div style="max-height: 220px; overflow-y: auto; margin-bottom: 16px;">
              <table class="data-table">
                <thead><tr><th>Backup Archive</th><th>Date</th><th>Action</th></tr></thead>
                <tbody>
                  ${
                    state.backupsList.length === 0
                      ? `<tr><td colspan="3" style="color: var(--text-muted);">No backup files yet. Click Backup Now.</td></tr>`
                      : state.backupsList
                          .map((b) => `<tr><td style="font-size: 11.5px;">${escHtml(b.filename)}</td><td style="font-size: 11px;">${new Date(b.created_at).toLocaleString()}</td><td><button class="btn-secondary" style="padding: 3px 8px; font-size: 11px;" onclick="restoreBackup('${escHtml(b.filename)}')">Restore</button></td></tr>`)
                          .join('')
                  }
                </tbody>
              </table>
            </div>

            <h4 style="font-size: 13px; margin-bottom: 6px;">Recent Audit Log</h4>
            <div style="max-height: 180px; overflow-y: auto; font-size: 11.5px;">
              ${state.auditLogs.slice(0, 15).map((l) => `<div style="padding: 4px 0; border-bottom: 1px solid #f1f5f9;"><strong>[${escHtml(l.action)}]</strong> ${escHtml(l.details)}</div>`).join('')}
            </div>
          </div>
        </div>

        <div id="pospro-printer-settings" class="card-box" style="margin-top: 20px;">
          <div class="card-header-flex" style="flex-wrap: wrap; gap: 10px; margin-bottom: 12px;">
            <div>
              <h3 class="card-title" style="margin-bottom: 2px;">🖨️ POSPRO Thermal Printer Settings (58mm Dynamic Roll)</h3>
              <div style="font-size: 12px; color: var(--text-muted);">
                Windows driver & ESC/POS integration • Header: <strong>GARAGEM / BURGER PIZZA</strong>
              </div>
            </div>
            <div style="display: flex; gap: 8px; flex-wrap: wrap;">
              <button type="button" class="btn-secondary" ${state.printerDetectLoading ? 'disabled' : ''} onclick="refreshDetectedPrinters()">
                ${state.printerDetectLoading ? '⏳ Detecting...' : '🔄 Detect Printers'}
              </button>
              <button type="button" class="btn-secondary" onclick="printTestReceipt()">🧪 Test Print</button>
              <button type="button" class="btn-secondary" onclick="reprintLastReceiptNow()">🔁 Reprint Last Receipt</button>
            </div>
          </div>

          ${
            state.printerSavedMsg
              ? `<div id="printer-saved-banner" style="background: #ecfdf5; border: 1px solid #86efac; color: #166534; padding: 8px 12px; border-radius: 8px; margin-bottom: 10px; font-size: 12.5px; font-weight: 700;">✅ ${escHtml(state.printerSavedMsg)}</div>`
              : ''
          }
          ${
            state.lastPrintStatus
              ? `<div style="background: ${['FAILED', 'OFFLINE', 'OUT_OF_PAPER', 'NO_PRINTER_SELECTED', 'BLOCKED'].includes(state.lastPrintStatus.status) ? '#fef2f2' : '#eff6ff'}; border: 1px solid ${['FAILED', 'OFFLINE', 'OUT_OF_PAPER', 'NO_PRINTER_SELECTED', 'BLOCKED'].includes(state.lastPrintStatus.status) ? '#fecaca' : '#bfdbfe'}; color: ${['FAILED', 'OFFLINE', 'OUT_OF_PAPER', 'NO_PRINTER_SELECTED', 'BLOCKED'].includes(state.lastPrintStatus.status) ? '#b91c1c' : '#1e40af'}; padding: 8px 12px; border-radius: 8px; margin-bottom: 10px; font-size: 12px; font-weight: 700;">
                   Print Status [${escHtml(state.lastPrintStatus.status)}]: ${escHtml(state.lastPrintStatus.message)}
                 </div>`
              : ''
          }

          ${(() => {
            const draft = state.printerDraft || s;
            const pCfg = getPrinterConfig(draft);
            const customRows = Array.isArray(draft.receipt_custom_fields) ? draft.receipt_custom_fields : [];
            const printers = Array.isArray(state.detectedPrinters) ? state.detectedPrinters : [];
            const selectedMatch = printers.find((p) => p.name.toLowerCase() === String(pCfg.printerName || '').toLowerCase());
            const usbHist = Array.isArray(state.usbPrinterHistory) ? state.usbPrinterHistory : [];
            const hasUnknownUsb = usbHist.some((u) => /unknownprinter|vid_0416/i.test(`${u.instanceId || ''} ${u.friendlyName || ''}`));
            const statusText = selectedMatch
              ? `${selectedMatch.statusLabel} (Port: ${selectedMatch.portName || 'N/A'})`
              : printers.length === 0
                ? 'Click "Detect Printers" to scan installed Windows printers'
                : `"${pCfg.printerName}" currently not detected / disconnected in Windows`;
            const statusColor = selectedMatch?.available ? (selectedMatch.isVirtualPdf ? '#b45309' : '#15803d') : '#dc2626';

            return `
              <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 18px; align-items: start;">
                <form onsubmit="savePosproPrinterSettings(event)" style="display: flex; flex-direction: column; gap: 14px; grid-column: span 1;">
                  <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(185px, 1fr)); gap: 10px;">
                    <div>
                      <label class="form-label">Connected Windows Printer</label>
                      <select class="form-control" name="printer_name" onchange="updatePrinterDraft('printer_name', this.value)">
                        ${
                          printers.length === 0
                            ? `<option value="${escHtml(pCfg.printerName)}">${escHtml(pCfg.printerName)}</option>`
                            : `
                              ${!selectedMatch && pCfg.printerName ? `<option value="${escHtml(pCfg.printerName)}" selected>${escHtml(pCfg.printerName)} (Disconnected)</option>` : ''}
                              ${printers.map((p) => `<option value="${escHtml(p.name)}" ${p.name.toLowerCase() === String(pCfg.printerName || '').toLowerCase() ? 'selected' : ''}>${escHtml(p.name)} — ${escHtml(p.statusLabel)}</option>`).join('')}
                            `
                        }
                      </select>
                    </div>
                    <div>
                      <label class="form-label">Connection Status</label>
                      <div class="form-control" style="background: #f8fafc; color: ${statusColor}; font-weight: 700; display: flex; align-items: center; min-height: 38px; font-size: 12px;">
                        ${escHtml(statusText)}
                      </div>
                    </div>
                    <div>
                      <label class="form-label">Print Method</label>
                      <select class="form-control" name="print_method" onchange="updatePrinterDraft('print_method', this.value)">
                        <option value="windows_driver" ${pCfg.printMethod === 'windows_driver' ? 'selected' : ''}>Windows Driver (Text + Urdu)</option>
                        <option value="escpos_raw" ${pCfg.printMethod === 'escpos_raw' ? 'selected' : ''}>ESC/POS Raw Text (USB Only)</option>
                        <option value="escpos_raster" ${pCfg.printMethod === 'escpos_raster' ? 'selected' : ''}>ESC/POS Bitmap Raster</option>
                      </select>
                    </div>
                  </div>

                  ${
                    hasUnknownUsb && (!selectedMatch || selectedMatch.isVirtualPdf)
                      ? `<div style="background: #fffbeb; border: 1px solid #fde68a; color: #92400e; padding: 8px 12px; border-radius: 8px; font-size: 12px;">
                           ⚠️ <strong>USB Thermal Hardware Notice:</strong> Windows history shows USB printer <code>USB\\VID_0416</code> (<code>UnknownPrinter / USB001</code>) currently unplugged or missing a POSPRO/POS-58 driver. Connect USB &amp; install driver, then click <strong>🔄 Detect Printers</strong>.
                         </div>`
                      : ''
                  }

                  <!-- 1. Editable Headings, Shop Names & Paper Texts -->
                  <div style="background: #f8fafc; border: 1px solid var(--border-color); border-radius: 10px; padding: 12px;">
                    <div style="font-size: 13px; font-weight: 800; margin-bottom: 8px; color: #0f172a;">✏️ Kagaz Par Naam aur Likhai Edit Karein (Shop Name, Address &amp; Text)</div>
                    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(165px, 1fr)); gap: 8px;">
                      <div>
                        <label class="form-label">Top Shop Name (Large Bold)</label>
                        <input type="text" class="form-control" name="receipt_title_top" value="${escHtml(pCfg.titleTop)}" oninput="updatePrinterDraft('receipt_title_top', this.value)">
                      </div>
                      <div>
                        <label class="form-label">Second Line Name</label>
                        <input type="text" class="form-control" name="receipt_title_bottom" value="${escHtml(pCfg.titleBottom)}" placeholder="(Optional)" oninput="updatePrinterDraft('receipt_title_bottom', this.value)">
                      </div>
                      <div>
                        <label class="form-label">Receipt Title / Heading</label>
                        <input type="text" class="form-control" name="receipt_subtitle" value="${escHtml(pCfg.docSubtitle)}" placeholder="CUSTOMER RECEIPT" oninput="updatePrinterDraft('receipt_subtitle', this.value)">
                      </div>
                      <div>
                        <label class="form-label">Phone / WhatsApp on Paper</label>
                        <input type="text" class="form-control" name="phone" value="${escHtml(pCfg.receiptPhone)}" oninput="updatePrinterDraft('phone', this.value)">
                      </div>
                    </div>
                    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 8px; margin-top: 8px;">
                      <div>
                        <label class="form-label">Shop Address (On Receipt)</label>
                        <input type="text" class="form-control" name="address" value="${escHtml(pCfg.receiptAddress)}" oninput="updatePrinterDraft('address', this.value)">
                      </div>
                      <div>
                        <label class="form-label">Top Extra Header Line (e.g. Wi-Fi / Branch)</label>
                        <input type="text" class="form-control" name="printer_header_note" value="${escHtml(pCfg.headerNote)}" placeholder="Optional extra line above items" oninput="updatePrinterDraft('printer_header_note', this.value)">
                      </div>
                    </div>
                    <div style="margin-top: 8px;">
                      <label class="form-label">Footer / Thank-You Message</label>
                      <input type="text" class="form-control" name="printer_footer_text" value="${escHtml(pCfg.footerText)}" oninput="updatePrinterDraft('printer_footer_text', this.value)">
                    </div>
                  </div>

                  <!-- 2. Custom Naam / Extra Rows Builder -->
                  <div style="background: #fffbeb; border: 1px solid #fde68a; border-radius: 10px; padding: 12px;">
                    <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 8px;">
                      <div style="font-size: 13px; font-weight: 800; color: #92400e;">➕ Custom Naam / Extra Details Add &amp; Edit Karein</div>
                      <button type="button" class="btn-secondary" style="padding: 4px 10px; font-size: 11.5px; border-color: #d97706; color: #92400e;" onclick="addPrinterCustomField()">➕ Add Custom Naam / Line</button>
                    </div>
                    ${
                      customRows.length === 0
                        ? `<div style="font-size: 11.5px; color: #78350f;">Agar aap kagaz par koi extra naam/detail (maslan <strong>WiFi Password</strong>, <strong>Manager Name</strong>, <strong>Complaint #</strong>, ya koi khaas note) add karna chahte hain to "+ Add Custom Naam / Line" dabaein.</div>`
                        : customRows.map((cf, idx) => `
                            <div style="display: grid; grid-template-columns: 110px 1fr 1.2fr auto; gap: 6px; margin-bottom: 6px; align-items: center;">
                              <select class="form-control" data-cf-pos="${idx}" onchange="updatePrinterCustomField(${idx}, 'position', this.value)" style="font-size: 11.5px; padding: 5px 6px;">
                                <option value="header" ${cf.position === 'header' ? 'selected' : ''}>Top Header</option>
                                <option value="meta" ${(!cf.position || cf.position === 'meta') ? 'selected' : ''}>Order Info</option>
                                <option value="footer" ${cf.position === 'footer' ? 'selected' : ''}>Footer</option>
                              </select>
                              <input type="text" class="form-control" data-cf-label="${idx}" value="${escHtml(cf.label || '')}" placeholder="Naam (e.g. WiFi)" oninput="updatePrinterCustomField(${idx}, 'label', this.value)" style="font-size: 12px;">
                              <input type="text" class="form-control" data-cf-val="${idx}" value="${escHtml(cf.value || '')}" placeholder="Detail (e.g. garagem123)" oninput="updatePrinterCustomField(${idx}, 'value', this.value)" style="font-size: 12px;">
                              <button type="button" class="btn-secondary" style="color: #dc2626; padding: 5px 9px;" onclick="removePrinterCustomField(${idx})" title="Remove">×</button>
                            </div>
                          `).join('')
                    }
                  </div>

                  <!-- 3. Section Visibility Checkboxes -->
                  <div style="background: #f8fafc; border: 1px solid var(--border-color); border-radius: 10px; padding: 12px;">
                    <div style="font-size: 13px; font-weight: 800; margin-bottom: 8px; color: #0f172a;">☑️ Kagaz Par Kya Print Ho (Show / Hide)</div>
                    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(165px, 1fr)); gap: 8px; font-size: 12px;">
                      <label style="display: flex; align-items: center; gap: 6px; cursor: pointer;"><input type="checkbox" name="printer_show_logo" ${pCfg.showLogo ? 'checked' : ''} onchange="updatePrinterDraft('printer_show_logo', this.checked)"> Show Shop Logo</label>
                      <label style="display: flex; align-items: center; gap: 6px; cursor: pointer;"><input type="checkbox" name="printer_show_address" ${pCfg.showAddress ? 'checked' : ''} onchange="updatePrinterDraft('printer_show_address', this.checked)"> Show Address &amp; Phone</label>
                      <label style="display: flex; align-items: center; gap: 6px; cursor: pointer;"><input type="checkbox" name="printer_show_datetime" ${pCfg.showDateTime ? 'checked' : ''} onchange="updatePrinterDraft('printer_show_datetime', this.checked)"> Show Date &amp; Time</label>
                      <label style="display: flex; align-items: center; gap: 6px; cursor: pointer;"><input type="checkbox" name="printer_show_order_type" ${pCfg.showOrderType ? 'checked' : ''} onchange="updatePrinterDraft('printer_show_order_type', this.checked)"> Show Order Type / Table</label>
                      <label style="display: flex; align-items: center; gap: 6px; cursor: pointer;"><input type="checkbox" name="printer_show_cashier" ${pCfg.showCashier ? 'checked' : ''} onchange="updatePrinterDraft('printer_show_cashier', this.checked)"> Show Cashier Name</label>
                      <label style="display: flex; align-items: center; gap: 6px; cursor: pointer;"><input type="checkbox" name="printer_show_customer" ${pCfg.showCustomer ? 'checked' : ''} onchange="updatePrinterDraft('printer_show_customer', this.checked)"> Show Customer Name</label>
                      <label style="display: flex; align-items: center; gap: 6px; cursor: pointer;"><input type="checkbox" name="printer_show_walkin" ${pCfg.showWalkin ? 'checked' : ''} onchange="updatePrinterDraft('printer_show_walkin', this.checked)"> Show "Walk-in Customer"</label>
                      <label style="display: flex; align-items: center; gap: 6px; cursor: pointer;"><input type="checkbox" name="printer_show_customer_phone" ${pCfg.showCustomerPhone ? 'checked' : ''} onchange="updatePrinterDraft('printer_show_customer_phone', this.checked)"> Show Customer Phone</label>
                      <label style="display: flex; align-items: center; gap: 6px; cursor: pointer;"><input type="checkbox" name="printer_show_deal_items" ${pCfg.showDealItems ? 'checked' : ''} onchange="updatePrinterDraft('printer_show_deal_items', this.checked)"> Show Deal Included Items</label>
                      <label style="display: flex; align-items: center; gap: 6px; cursor: pointer;"><input type="checkbox" name="printer_show_payment" ${pCfg.showPayment ? 'checked' : ''} onchange="updatePrinterDraft('printer_show_payment', this.checked)"> Show Payment / Paid / Change</label>
                    </div>
                  </div>

                  <!-- 4. Roll Width, Text Sizes & Hardware Options -->
                  <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(135px, 1fr)); gap: 9px;">
                    <div>
                      <label class="form-label">Paper Width</label>
                      <select class="form-control" name="printer_paper_width" onchange="updatePrinterDraft('printer_paper_width', this.value)">
                        <option value="58mm" ${pCfg.paperWidth === '58mm' ? 'selected' : ''}>58mm Roll (POSPRO)</option>
                        <option value="72mm" ${pCfg.paperWidth === '72mm' ? 'selected' : ''}>72mm Roll</option>
                        <option value="80mm" ${pCfg.paperWidth === '80mm' ? 'selected' : ''}>80mm Roll</option>
                        <option value="custom" ${pCfg.paperWidth === 'custom' ? 'selected' : ''}>Custom (${pCfg.customWidthMm}mm)</option>
                      </select>
                    </div>
                    <div>
                      <label class="form-label">Printable Width (mm)</label>
                      <input type="number" step="0.5" class="form-control" name="printable_width_mm" min="36" max="80" value="${pCfg.printableWidthMm}" oninput="updatePrinterDraft('printable_width_mm', Number(this.value))">
                    </div>
                    <div>
                      <label class="form-label">Print Density</label>
                      <select class="form-control" name="printer_density" onchange="updatePrinterDraft('printer_density', this.value)">
                        <option value="light" ${pCfg.density === 'light' ? 'selected' : ''}>Light</option>
                        <option value="standard" ${pCfg.density === 'standard' ? 'selected' : ''}>Standard</option>
                        <option value="dark" ${pCfg.density === 'dark' ? 'selected' : ''}>Dark Bold</option>
                        <option value="extra_dark" ${pCfg.density === 'extra_dark' ? 'selected' : ''}>Extra Dark</option>
                      </select>
                    </div>
                    <div>
                      <label class="form-label">Heading Size (px)</label>
                      <input type="number" step="0.5" class="form-control" name="printer_heading_size" min="12" max="30" value="${pCfg.headingSize}" oninput="updatePrinterDraft('printer_heading_size', Number(this.value))">
                    </div>
                    <div>
                      <label class="form-label">Text Font Size (px)</label>
                      <input type="number" step="0.5" class="form-control" name="printer_font_size" min="8" max="20" value="${pCfg.fontSize}" oninput="updatePrinterDraft('printer_font_size', Number(this.value))">
                    </div>
                    <div>
                      <label class="form-label">Logo Size (px)</label>
                      <input type="number" class="form-control" name="printer_logo_size" min="24" max="100" value="${pCfg.logoSize}" oninput="updatePrinterDraft('printer_logo_size', Number(this.value))">
                    </div>
                    <div>
                      <label class="form-label">Font Scale (%)</label>
                      <input type="number" class="form-control" name="printer_scale_pct" min="75" max="120" value="${pCfg.scalePct}" oninput="updatePrinterDraft('printer_scale_pct', Number(this.value))">
                    </div>
                    <div>
                      <label class="form-label">Copies</label>
                      <select class="form-control" name="printer_copies" onchange="updatePrinterDraft('printer_copies', Number(this.value))">
                        <option value="1" ${pCfg.copies === 1 ? 'selected' : ''}>1 Copy</option>
                        <option value="2" ${pCfg.copies === 2 ? 'selected' : ''}>2 Copies</option>
                        <option value="3" ${pCfg.copies === 3 ? 'selected' : ''}>3 Copies</option>
                      </select>
                    </div>
                    <div>
                      <label class="form-label">Urdu / English</label>
                      <select class="form-control" name="receipt_language_mode" onchange="updatePrinterDraft('receipt_language_mode', this.value)">
                        <option value="en" ${pCfg.receiptLanguageMode === 'en' ? 'selected' : ''}>English Only</option>
                        <option value="ur_en" ${pCfg.receiptLanguageMode === 'ur_en' ? 'selected' : ''}>English + Urdu (RTL)</option>
                      </select>
                    </div>
                  </div>

                  <div style="background: #f0f9ff; border: 1px solid #bae6fd; border-radius: 10px; padding: 12px;">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; flex-wrap: wrap; gap: 6px;">
                      <strong style="font-size: 12.5px; color: #0369a1;">📐 Kagaz Margins (Oopar / Neechay / Left / Right — Print Side Katna Band Karein)</strong>
                      <span style="font-size: 11px; color: #0c4a6e;">Millimeter (mm)</span>
                    </div>
                    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: 10px;">
                      <div>
                        <label class="form-label" style="font-size: 11.5px;">⬆️ Top / Oopar (mm)</label>
                        <input type="number" step="0.5" min="0" max="25" class="form-control" name="printer_margin_top_mm" value="${pCfg.marginTopMm}" oninput="updatePrinterDraft('printer_margin_top_mm', this.value === '' ? 0 : Number(this.value))">
                      </div>
                      <div>
                        <label class="form-label" style="font-size: 11.5px;">⬇️ Bottom / Neechay (mm)</label>
                        <input type="number" step="0.5" min="0" max="25" class="form-control" name="printer_margin_bottom_mm" value="${pCfg.marginBottomMm}" oninput="updatePrinterDraft('printer_margin_bottom_mm', this.value === '' ? 0 : Number(this.value))">
                      </div>
                      <div>
                        <label class="form-label" style="font-size: 11.5px;">⬅️ Left Margin (mm)</label>
                        <input type="number" step="0.5" min="0" max="20" class="form-control" name="printer_margin_left_mm" value="${pCfg.marginLeftMm}" oninput="updatePrinterDraft('printer_margin_left_mm', this.value === '' ? 0 : Number(this.value))">
                      </div>
                      <div>
                        <label class="form-label" style="font-size: 11.5px;">➡️ Right Margin (mm)</label>
                        <input type="number" step="0.5" min="0" max="20" class="form-control" name="printer_margin_right_mm" value="${pCfg.marginRightMm}" oninput="updatePrinterDraft('printer_margin_right_mm', this.value === '' ? 0 : Number(this.value))">
                      </div>
                    </div>
                    <div style="margin-top: 7px; font-size: 11px; color: #075985; line-height: 1.4;">
                      💡 Agar print ki <strong>right ya left side kagaz par kat rahi ho</strong> (poori show na ho), to us side ka Margin barhayein (maslan <strong>4</strong> ya <strong>5 mm</strong>) ya upar <strong>Printable Width</strong> 44–46 mm karein.
                    </div>
                  </div>

                  <div style="display: flex; gap: 16px; flex-wrap: wrap; align-items: center;">
                    <label style="display: flex; align-items: center; gap: 6px; font-size: 12.5px; cursor: pointer;">
                      <input type="checkbox" name="auto_print_after_order" ${pCfg.autoPrintAfterOrder ? 'checked' : ''} onchange="updatePrinterDraft('auto_print_after_order', this.checked)">
                      <span><strong>Auto Print After Order</strong></span>
                    </label>
                    <label style="display: flex; align-items: center; gap: 6px; font-size: 12.5px; cursor: pointer;">
                      <input type="checkbox" name="auto_cut" ${pCfg.autoCut ? 'checked' : ''} onchange="updatePrinterDraft('auto_cut', this.checked)">
                      <span><strong>Auto Cut</strong> (only if hardware cutter verified)</span>
                    </label>
                    <button type="submit" class="btn-primary" style="margin-left: auto;">💾 Save Receipt &amp; Printer Settings</button>
                  </div>
                </form>

                <!-- RIGHT COLUMN: LIVE PAPER PREVIEW -->
                <div style="background: #f1f5f9; border: 1px solid var(--border-color); border-radius: 10px; padding: 12px; position: sticky; top: 12px;">
                  <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                    <strong style="font-size: 13px;">👁️ Live Kagaz Preview (Asli Print)</strong>
                    <span id="val-printer-summary-line" style="font-size: 10.5px; color: var(--text-muted); font-weight: 700;">${escHtml(pCfg.paperWidth)} • ${pCfg.fontSize}px</span>
                  </div>
                  <div class="printer-preview-stage" id="printer-preview-stage-inner" style="background: #e2e8f0; border-radius: 8px; padding: 12px; display: flex; justify-content: center; overflow-x: auto;">
                    ${renderReceiptPaperHtml(getSamplePreviewReceipt(pCfg), pCfg, { elementId: 'printer-preview-receipt' })}
                  </div>
                  <div style="margin-top: 8px; font-size: 11px; color: var(--text-muted); text-align: center;">
                    Jo naam, text ya custom line aap upar change karein ge wo turant yahan preview hogi — <strong>Save</strong> par click karne par sab prints par lag jayegi.
                  </div>
                </div>
              </div>
            `;
          })()}

          ${
            Array.isArray(state.recentPrintJobs) && state.recentPrintJobs.length > 0
              ? `<div style="margin-top: 12px; border-top: 1px dashed var(--border-color); padding-top: 8px; max-height: 140px; overflow-y: auto; font-size: 11px;">
                   <strong>Recent Print Jobs:</strong>
                   ${state.recentPrintJobs.slice(0, 8).map((j) => `
                     <div style="display: flex; justify-content: space-between; gap: 8px; padding: 2px 0;">
                       <span>${escHtml(j.print_job_id)} • #${escHtml(j.invoice_number)}${j.is_reprint ? ' (DUPLICATE)' : ''} -> ${escHtml(j.printer_name || 'Default')}</span>
                       <strong>${escHtml(j.status)}</strong>
                     </div>
                   `).join('')}
                 </div>`
              : ''
          }
        </div>

        <div class="dash-two-col" style="margin-top: 20px;">
          <div class="card-box">
            <div class="card-header-flex">
              <h3 class="card-title">🔗 Local Network Share Link (Wi-Fi / LAN)</h3>
              <button class="btn-primary" onclick="openLocalLinkModal()">Open Link Box</button>
            </div>
            <p style="font-size: 12.5px; color: var(--text-muted); margin-bottom: 10px;">
              Isi Wi-Fi / router se connected doosray mobile, tablet ya cashier computer par yeh local link kholein:
            </p>
            <div class="local-link-box">
              <span class="local-link-url">${escHtml(state.networkInfo?.primary_lan_url || window.location.origin)}</span>
              <button class="btn-gold" onclick="copyLocalLink('${escHtml(state.networkInfo?.primary_lan_url || window.location.origin)}')">📋 Copy Link</button>
            </div>
            ${state.linkCopied ? `<div style="font-size: 12px; color: var(--success); font-weight: 700; margin-top: 8px;">✔ Copied: ${escHtml(state.linkCopied)}</div>` : ''}
          </div>

          <div class="card-box">
            <h3 class="card-title" style="margin-bottom: 12px;">🔐 Login Password & Staff Accounts</h3>
            <form onsubmit="submitChangePassword(event)" style="display: flex; flex-direction: column; gap: 8px; margin-bottom: 14px; padding-bottom: 12px; border-bottom: 1px dashed var(--border-color);">
              <div style="font-size: 12px; font-weight: 700;">Change Password (${escHtml(state.user?.username || '')})</div>
              <div style="display: flex; gap: 8px;">
                <input type="password" class="form-control" name="current_password" placeholder="Current password" required>
                <input type="password" class="form-control" name="new_password" placeholder="New password (min 4)" minlength="4" required>
                <button type="submit" class="btn-primary" style="white-space: nowrap;">Update</button>
              </div>
            </form>
            ${
              state.user?.role === 'admin'
                ? `<form onsubmit="submitCreateStaffUser(event)" style="display: flex; flex-direction: column; gap: 8px;">
                    <div style="font-size: 12px; font-weight: 700;">Add New Login Account</div>
                    <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                      <input class="form-control" style="flex: 1; min-width: 110px;" name="full_name" placeholder="Full Name" required>
                      <input class="form-control" style="flex: 1; min-width: 100px;" name="username" placeholder="Username" required>
                      <input type="password" class="form-control" style="flex: 1; min-width: 100px;" name="password" placeholder="Password" minlength="4" required>
                      <select class="form-control" style="width: 110px;" name="role">
                        <option value="cashier">Cashier</option>
                        <option value="manager">Manager</option>
                        <option value="kitchen">Kitchen</option>
                        <option value="admin">Admin</option>
                      </select>
                      <button type="submit" class="btn-secondary">+ Add User</button>
                    </div>
                  </form>
                  ${
                    state.authUsers.length > 0
                      ? `<div style="margin-top: 10px; font-size: 12px; color: var(--text-muted);">Active Users: ${state.authUsers.map((u) => `<span class="badge badge-info" style="margin: 2px;">${escHtml(u.username)} (${escHtml(u.role)})</span>`).join('')}</div>`
                      : ''
                  }`
                : ''
            }
          </div>
        </div>
      </div>
    `;
  }

  // ==========================================================================
  // MODALS
  // ==========================================================================
  function renderActiveModal() {
    if (!state.activeModal) return '';

    // FULL-SCREEN RESTAURANT MENU GALLERY ZOOM LIGHTBOX
    if (state.activeModal === 'menu_lightbox') {
      const poster = (state.menuGallery || []).find((g) => g.slot === Number(state.galleryLightboxSlot));
      if (!poster) return '';
      const otherSlot = poster.slot === 1 ? 2 : 1;
      const imgWidthPct = state.galleryZoom || 100;

      return `
        <div class="lightbox-overlay">
          <div class="lightbox-toolbar">
            <div>
              <strong style="color: #fbbf24; font-size: 15px;">Menu Image ${poster.slot}</strong>
              <span style="color: #a1a1aa; font-size: 12px; margin-left: 8px;">${escHtml(poster.title)} (${imgWidthPct}%)</span>
            </div>
            <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
              <button class="btn-gold-outline" onclick="adjustGalleryZoom(-25)">🔍 Zoom Out (-)</button>
              <button class="btn-gold-outline" onclick="adjustGalleryZoom(0)">100% Reset</button>
              <button class="btn-gold-outline" onclick="adjustGalleryZoom(25)">🔍 Zoom In (+)</button>
              <button class="btn-gold-outline" onclick="openMenuLightbox(${otherSlot})">View Menu Image ${otherSlot}</button>
              <button class="btn-gold" onclick="printMenuPosters([${poster.slot}])">🖨️ Print Image ${poster.slot}</button>
              <button class="btn-gold-outline" onclick="downloadMenuPoster(${poster.slot})">💾 Export JPG</button>
              <button class="btn-gold-outline" style="background: #7f1d1d; border-color: #ef4444; color: #fff;" onclick="closeModal()">✕ Close</button>
            </div>
          </div>
          <div class="lightbox-viewport">
            <img src="${escHtml(poster.file_path)}" alt="${escHtml(poster.title)}" style="width: ${imgWidthPct}%; max-width: ${imgWidthPct === 100 ? '96vw' : 'none'}; height: auto;">
          </div>
        </div>
      `;
    }

    // LOCAL NETWORK LINK MODAL
    if (state.activeModal === 'local_link_modal') {
      const info = state.networkInfo || { local_url: window.location.origin, primary_lan_url: window.location.origin, lan_urls: [] };
      return `
        <div class="modal-overlay">
          <div class="modal-dialog" style="max-width: 480px;">
            <div class="modal-header" style="background: #09090d; color: #fbbf24;">
              <h3 class="modal-title">🔗 Local Network Share Link</h3>
              <button class="modal-close-btn" style="color: #fff;" onclick="closeModal()">×</button>
            </div>
            <div class="modal-body" style="display: flex; flex-direction: column; gap: 12px;">
              <p style="font-size: 13px; color: var(--text-muted);">
                Same Wi-Fi par lage kisi bhi mobile, tablet ya laptop par neeche diya gaya link send karein.
              </p>
              <div style="background: #ecfdf5; border: 1px solid #86efac; color: #166534; padding: 8px 10px; border-radius: 8px; font-size: 12px; font-weight: 700;">
                🔄 Real-Time Multi-Device Sync Active: Yahan se menu, rate, setting, printer ya khata change karne par tamam connected devices par foran activate ho jayega!
              </div>
              <div>
                <label class="form-label">Wi-Fi / LAN Link (Send to Other Devices)</label>
                <div class="local-link-box">
                  <span class="local-link-url">${escHtml(info.primary_lan_url)}</span>
                  <button type="button" class="btn-gold" onclick="copyLocalLink('${escHtml(info.primary_lan_url)}')">📋 Copy</button>
                </div>
              </div>
              <div>
                <label class="form-label">This Computer Link</label>
                <div class="local-link-box" style="background: #181820;">
                  <span class="local-link-url" style="color: #e2e8f0; font-size: 13px;">${escHtml(info.local_url)}</span>
                  <button type="button" class="btn-gold-outline" onclick="copyLocalLink('${escHtml(info.local_url)}')">📋 Copy</button>
                </div>
              </div>
              ${state.linkCopied ? `<div class="badge badge-success" style="align-self: flex-start;">✔ Link Copied: ${escHtml(state.linkCopied)}</div>` : ''}
            </div>
            <div class="modal-footer">
              <button type="button" class="btn-secondary" onclick="closeModal()">Close</button>
              <button type="button" class="btn-primary" onclick="copyLocalLink('${escHtml(info.primary_lan_url)}')">📋 Copy Wi-Fi Link</button>
            </div>
          </div>
        </div>
      `;
    }

    // LOGIN MODAL
    if (state.activeModal === 'login_modal') {
      return `
        <div class="modal-overlay">
          <div class="modal-dialog" style="max-width: 400px;">
            <div class="modal-header" style="background: #09090d; color: #fbbf24;">
              <h3 class="modal-title">🍔 GARAGEM HAM BURGER — Sign In</h3>
            </div>
            <form onsubmit="submitLogin(event)">
              <div class="modal-body" style="display: flex; flex-direction: column; gap: 12px;">
                ${state.loginError ? `<div class="auth-error-box">⚠️ ${escHtml(state.loginError)}</div>` : ''}
                <div><label class="form-label">Username</label><input class="form-control" name="username" required></div>
                <div><label class="form-label">Password</label><input class="form-control" type="password" name="password" required></div>
              </div>
              <div class="modal-footer"><button type="submit" class="btn-primary" style="width: 100%;">🔓 Sign In</button></div>
            </form>
          </div>
        </div>
      `;
    }

    // BLACK & GOLD SIZE SELECTION MODAL
    if (state.activeModal === 'size_modal' && state.pendingSizeProduct) {
      const p = state.pendingSizeProduct;
      const activeSizes = (p.sizes || []).filter((s) => s.is_active !== false);
      return `
        <div class="modal-overlay size-modal-dark">
          <div class="modal-dialog">
            <div class="modal-header">
              <div>
                <h3 class="modal-title" style="color: #fbbf24;">${escHtml(p.name)}</h3>
                <small style="color: #a1a1aa;">${t('select_size')}</small>
              </div>
              <button class="modal-close-btn" style="color: #ffffff;" onclick="closeModal()">×</button>
            </div>
            <div class="modal-body" style="display: flex; flex-direction: column; gap: 10px;">
              ${activeSizes
                .map((s) =>
                  s.selling_price === null
                    ? `<button class="size-option-btn" disabled style="opacity: 0.5;"><span>${escHtml(s.size_name)}</span><span style="color: #f87171;">Unset</span></button>`
                    : `<button class="size-option-btn" onclick="confirmSizeSelection('${escHtml(s.size_name)}', ${s.selling_price})">
                        <span>🍔 ${escHtml(s.size_name)}</span>
                        <span style="color: #fbbf24; font-size: 16px;">${formatPKR(s.selling_price)}</span>
                      </button>`
                )
                .join('')}
              <div style="margin-top: 8px;">
                <label style="font-size: 12px; color: #a1a1aa; display: block; margin-bottom: 4px;">Special Kitchen Instructions (Optional)</label>
                <input id="size-special-notes-input" type="text" class="form-control" style="background: #181820; color: #fff; border-color: rgba(212,175,55,0.4);"
                  placeholder="e.g. Spicy, Extra garlic, No onions..." value="${escHtml(state.pendingSpecialNotes)}">
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn-secondary" onclick="closeModal()">${t('btn_cancel')}</button>
            </div>
          </div>
        </div>
      `;
    }

    // UNSET PRICE ALERT MODAL (FUEL UP DRINKS)
    if (state.activeModal === 'unset_price_alert' && state.editingProduct) {
      const p = state.editingProduct;
      return `
        <div class="modal-overlay">
          <div class="modal-dialog" style="max-width: 440px;">
            <div class="modal-header">
              <h3 class="modal-title">⚠ Price Not Set: ${escHtml(p.name)}</h3>
              <button class="modal-close-btn" onclick="closeModal()">×</button>
            </div>
            <div class="modal-body" style="font-size: 13.5px; line-height: 1.5;">
              <p><strong>${escHtml(p.name)}</strong> currently has an <strong>unset price</strong> (no price shown on reference menu artwork).</p>
              <p style="margin-top: 8px; color: var(--text-muted);">Items without a confirmed price cannot be billed at Rs. 0.00.</p>
            </div>
            <div class="modal-footer">
              <button class="btn-secondary" onclick="closeModal()">Close</button>
              ${
                state.user?.role === 'admin' || state.user?.role === 'manager'
                  ? `<button class="btn-primary" onclick="quickSetUnsetPrice(${p.id}, ${p.sizes?.[0]?.id || 'null'})">Set Price Now</button>`
                  : ''
              }
            </div>
          </div>
        </div>
      `;
    }

    // EDIT / CREATE PRODUCT & DEAL MODAL
    if (state.activeModal === 'edit_product_modal' && state.editingProduct) {
      const p = state.editingProduct;
      const isNew = !p.id;
      const sizes = p.sizes && p.sizes.length > 0 ? p.sizes : [{ size_name: 'Regular', selling_price: p.selling_price ?? '' }];
      const linkableProds = state.products.filter((x) => !x.is_deal && x.is_active !== false);

      return `
        <div class="modal-overlay">
          <div class="modal-dialog" style="max-width: 680px;">
            <div class="modal-header">
              <h3 class="modal-title">${isNew ? '➕ Add New Menu Item / Deal' : '✏️ Edit Menu Item: ' + escHtml(p.name)}</h3>
              <button class="modal-close-btn" onclick="closeModal()">×</button>
            </div>
            <form onsubmit="saveProductForm(event)">
              <div class="modal-body" style="display: flex; flex-direction: column; gap: 12px;">
                <div style="display: flex; gap: 10px;">
                  <div style="flex: 2;"><label class="form-label">Product / Deal Name</label><input class="form-control" name="name" value="${escHtml(p.name)}" required></div>
                  <div style="flex: 1.2;">
                    <div style="display: flex; justify-content: space-between; align-items: center;">
                      <label class="form-label">📁 Folder / Category (Isi folder mein save hoga)</label>
                      <button type="button" class="btn-secondary" style="padding: 1px 7px; font-size: 11px;" onclick="promptQuickCategoryInProductModal()">+ New Folder</button>
                    </div>
                    <select class="form-control" name="category_id">
                      ${state.categories.map((c) => `<option value="${c.id}" ${p.category_id == c.id ? 'selected' : ''}>${escHtml((c.icon || '📁') + ' ' + c.name)}</option>`).join('')}
                    </select>
                  </div>
                </div>

                <div><label class="form-label">Description / Subtitle</label><input class="form-control" name="description" value="${escHtml(p.description || '')}"></div>

                <div style="display: flex; gap: 16px; flex-wrap: wrap; background: #f8fafc; padding: 10px; border-radius: 8px;">
                  <label style="font-size: 12.5px; font-weight: 700; display: flex; align-items: center; gap: 6px;">
                    <input type="checkbox" name="is_deal" ${p.is_deal ? 'checked' : ''} onchange="state.editingProduct.is_deal = this.checked; renderApp();"> This is a Combo / Deal
                  </label>
                  <label style="font-size: 12.5px; font-weight: 700; display: flex; align-items: center; gap: 6px;">
                    <input type="checkbox" name="track_stock" ${p.track_stock ? 'checked' : ''}> Direct Bottle Stock Tracking
                  </label>
                  <label style="font-size: 12.5px; font-weight: 700; display: flex; align-items: center; gap: 6px;">
                    <input type="checkbox" name="needs_review" ${p.needs_review ? 'checked' : ''}> Flagged for Admin Review
                  </label>
                </div>

                <div>
                  <label class="form-label">Linked Inventory Bottle (Optional direct stock deduction)</label>
                  <select class="form-control" name="linked_ingredient_id">
                    <option value="">-- None / Uses Recipe Instead --</option>
                    ${state.inventory.map((i) => `<option value="${i.id}" ${p.linked_ingredient_id == i.id ? 'selected' : ''}>${escHtml(i.name)} (${i.current_stock} ${escHtml(i.unit)})</option>`).join('')}
                  </select>
                </div>

                <!-- Sizes & Prices Editor -->
                <div style="border: 1px solid var(--border-color); padding: 12px; border-radius: 8px;">
                  <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                    <strong style="font-size: 13px;">Sizes & Prices (Leave price blank if unset)</strong>
                    <button type="button" class="btn-secondary" style="padding: 3px 10px; font-size: 12px;" onclick="addEditingSizeRow()">+ Add Size</button>
                  </div>
                  ${sizes
                    .map(
                      (s, idx) => `
                    <div style="display: flex; gap: 8px; margin-bottom: 6px; align-items: center;">
                      <input type="hidden" data-size-id="${idx}" value="${s.id || ''}">
                      <input class="form-control" data-size-name="${idx}" value="${escHtml(s.size_name)}" placeholder="e.g. Small / Medium / Large / 5 Pieces" required>
                      <input class="form-control" type="number" step="0.01" data-size-price="${idx}" value="${s.selling_price === null || s.selling_price === undefined ? '' : s.selling_price}" placeholder="Price (PKR)">
                      ${sizes.length > 1 ? `<button type="button" class="btn-secondary" style="color: #dc2626;" onclick="removeEditingSizeRow(${idx}, ${s.id || 'null'})">×</button>` : ''}
                    </div>
                  `
                    )
                    .join('')}
                </div>

                ${
                  p.is_deal
                    ? `<div style="border: 1px solid #d97706; background: #fffbeb; padding: 12px; border-radius: 8px;">
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                          <strong style="font-size: 13px;">Deal Included Items (Used for Invoice & Recipe Deduction)</strong>
                          <button type="button" class="btn-secondary" style="padding: 3px 10px; font-size: 12px;" onclick="addEditingDealCompRow()">+ Add Component</button>
                        </div>
                        ${state.editingDealComponents
                          .map(
                            (dc, idx) => `
                          <div style="display: flex; gap: 6px; margin-bottom: 6px; align-items: center;">
                            <input class="form-control" data-comp-name="${idx}" value="${escHtml(dc.component_name)}" placeholder="Label (e.g. 3 Corolla Zinger)">
                            <select class="form-control" data-comp-prod="${idx}" style="max-width: 170px;">
                              <option value="">-- Link Item --</option>
                              ${linkableProds.map((lp) => `<option value="${lp.id}" ${dc.linked_product_id == lp.id ? 'selected' : ''}>${escHtml(lp.name)}</option>`).join('')}
                            </select>
                            <input class="form-control" data-comp-size="${idx}" value="${escHtml(dc.size_name || '')}" placeholder="Size" style="max-width: 85px;">
                            <input class="form-control" type="number" data-comp-qty="${idx}" value="${dc.quantity || 1}" style="max-width: 60px;">
                            <button type="button" class="btn-secondary" style="color: #dc2626;" onclick="removeEditingDealCompRow(${idx})">×</button>
                          </div>
                        `
                          )
                          .join('')}
                      </div>`
                    : ''
                }

                <div><label class="form-label">Review / Spelling Notes (Admin Reference)</label><input class="form-control" name="review_notes" value="${escHtml(p.review_notes || '')}"></div>
              </div>
              <div class="modal-footer">
                ${
                  !isNew
                    ? `<button type="button" class="btn-secondary" style="margin-right: auto; color: #dc2626; border-color: #fecaca;" onclick="deleteProductPermanently(${p.id}, true)">🗑️ Delete / Khatam</button>`
                    : ''
                }
                <button type="button" class="btn-secondary" onclick="closeModal()">Cancel</button>
                <button type="submit" class="btn-primary">Save Product & Record Audit</button>
              </div>
            </form>
          </div>
        </div>
      `;
    }

    // CATEGORY MODAL
    if (state.activeModal === 'category_modal') {
      const cat = state.editingCategoryId ? state.categories.find((c) => c.id === state.editingCategoryId) : null;
      return `
        <div class="modal-overlay">
          <div class="modal-dialog" style="max-width: 420px;">
            <div class="modal-header">
              <h3 class="modal-title">${cat ? 'Edit Category' : 'Add Category'}</h3>
              <button class="modal-close-btn" onclick="state.editingCategoryId=null; closeModal()">×</button>
            </div>
            <form onsubmit="submitCategoryForm(event)">
              <div class="modal-body" style="display: flex; flex-direction: column; gap: 10px;">
                <input type="hidden" name="cat_id" value="${cat ? cat.id : ''}">
                <div><label class="form-label">Category Name</label><input class="form-control" name="name" value="${escHtml(cat?.name || '')}" required></div>
                <div><label class="form-label">Urdu Name (Optional)</label><input class="form-control" name="name_ur" value="${escHtml(cat?.name_ur || '')}"></div>
                <div><label class="form-label">Icon Emoji</label><input class="form-control" name="icon" value="${escHtml(cat?.icon || '🍽️')}"></div>
              </div>
              <div class="modal-footer">
                <button type="button" class="btn-secondary" onclick="state.editingCategoryId=null; closeModal()">Cancel</button>
                <button type="submit" class="btn-primary">Save Category</button>
              </div>
            </form>
          </div>
        </div>
      `;
    }

    // REMOVE / KHATAM MENU ITEM MODAL (Direct search & delete/hide for Garagem Menu)
    if (state.activeModal === 'remove_menu_item_modal') {
      const catFilter = String(state.removeMenuCategory || 'all');
      const q = String(state.removeMenuSearch || '').trim().toLowerCase();
      const matchingItems = state.products.filter((p) => {
        if (p.is_active === false) return false;
        if (catFilter !== 'all' && Number(p.category_id) !== Number(catFilter)) return false;
        if (q && !String(p.name || '').toLowerCase().includes(q) && !String(p.category_name || '').toLowerCase().includes(q)) return false;
        return true;
      });

      return `
        <div class="modal-overlay">
          <div class="modal-dialog" style="max-width: 660px;">
            <div class="modal-header">
              <h3 class="modal-title">🗑️ Remove / Khatam Menu Item (Garagem Menu)</h3>
              <button class="modal-close-btn" onclick="closeModal()">×</button>
            </div>
            <div class="modal-body" style="display: flex; flex-direction: column; gap: 12px;">
              <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                <input type="text" class="form-control" style="flex: 2; min-width: 190px;" placeholder="Cheez ka naam search karein..."
                  value="${escHtml(state.removeMenuSearch || '')}" oninput="state.removeMenuSearch = this.value; renderApp();">
                <select class="form-control" style="flex: 1; min-width: 160px;" onchange="state.removeMenuCategory = this.value; renderApp();">
                  <option value="all" ${catFilter === 'all' ? 'selected' : ''}>All Folders</option>
                  ${state.categories.filter((c) => c.is_active !== false).map((c) => `<option value="${c.id}" ${catFilter === String(c.id) ? 'selected' : ''}>${escHtml((c.icon || '📁') + ' ' + c.name)}</option>`).join('')}
                </select>
              </div>
              <div style="max-height: 380px; overflow-y: auto; border: 1px solid var(--border-color); border-radius: 8px;">
                ${
                  matchingItems.length === 0
                    ? `<div style="padding: 24px; text-align: center; color: var(--text-muted); font-size: 13px;">Is folder mein koi item nahi mili.</div>`
                    : matchingItems.map((p) => {
                        const priceText = p.selling_price === null ? 'UNSET' : formatPKR(p.selling_price);
                        return `
                          <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 9px 12px; border-bottom: 1px solid var(--border-color);">
                            <div style="min-width: 0; flex: 1;">
                              <div style="font-weight: 700; font-size: 13.5px;">${escHtml(p.name)}</div>
                              <div style="font-size: 11.5px; color: var(--text-muted);">${escHtml(p.category_name)} • ${escHtml(priceText)}</div>
                            </div>
                            <div style="display: flex; gap: 6px; flex-shrink: 0;">
                              <button type="button" class="btn-secondary" style="padding: 4px 10px; font-size: 12px;" onclick="toggleProductActive(${p.id}, true)">🗄️ Hide</button>
                              <button type="button" class="btn-secondary" style="padding: 4px 10px; font-size: 12px; color: #dc2626; border-color: #fecaca; font-weight: 700;" onclick="deleteProductPermanently(${p.id})">🗑️ Delete / Khatam</button>
                            </div>
                          </div>
                        `;
                      }).join('')
                }
              </div>
              <div style="font-size: 11.5px; color: var(--text-muted);">
                💡 <strong>Hide</strong> se cheez sirf menu se chhup jaye gi (baad mein wapas chala sakte hain). <strong>Delete / Khatam</strong> se hamesha ke liye menu se nikal jaye gi.
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn-secondary" onclick="closeModal()">Close</button>
            </div>
          </div>
        </div>
      `;
    }

    // RECIPE EDITOR MODAL (UPGRADED WITH UNITS, PACKAGING, LIVE COSTING & VERSIONS)
    if (state.activeModal === 'recipe_editor_modal') {
      const p = state.products.find((x) => x.id === state.editingRecipeProductId);
      const foods = state.products.filter((x) => !x.is_deal && !x.track_stock && x.is_active !== false);
      const sizes = p?.sizes || [];
      const activeSizePrice = sizes.length > 0
        ? Number((sizes.find((s) => String(s.size_name).toLowerCase() === String(state.editingRecipeSizeName || '').toLowerCase()) || sizes[0])?.selling_price || 0)
        : Number(p?.selling_price || 0);
      const activeIngs = state.inventory.filter((i) => !i.is_archived);
      const versions = state.editingRecipeVersions || [];

      const estTotals = state.editingRecipeItems.reduce(
        (acc, ri) => {
          const ing = state.inventory.find((x) => Number(x.id) === Number(ri.ingredient_id));
          if (!ing) return acc;
          const u = String(ri.unit || ing.unit || '').toLowerCase();
          const baseU = String(ing.unit || '').toLowerCase();
          const qty = Number(ri.quantity) || 0;
          let stockQty = qty;
          if (u !== baseU) {
            if (u === 'g' && baseU === 'kg') stockQty = qty / 1000;
            else if (u === 'kg' && baseU === 'g') stockQty = qty * 1000;
            else if (u === 'ml' && baseU === 'liter') stockQty = qty / 1000;
            else if (u === 'liter' && baseU === 'ml') stockQty = qty * 1000;
            else if (u === 'piece' && baseU === 'dozen') stockQty = qty / 12;
            else if (u === 'dozen' && baseU === 'piece') stockQty = qty * 12;
            else if (ing.conversion_factor > 0) stockQty = qty / Number(ing.conversion_factor);
          }
          const lineCost = stockQty * Number(ing.cost_per_unit || 0);
          if (ri.is_packaging || ing.category === 'Packaging Materials') acc.pkg += lineCost;
          else acc.ing += lineCost;
          return acc;
        },
        { ing: 0, pkg: 0 }
      );
      const totalRecipeCost = estTotals.ing + estTotals.pkg;
      const estProfit = activeSizePrice > 0 ? activeSizePrice - totalRecipeCost : 0;
      const foodCostPct = activeSizePrice > 0 ? ((totalRecipeCost / activeSizePrice) * 100).toFixed(1) : '0.0';
      const marginPct = activeSizePrice > 0 ? ((estProfit / activeSizePrice) * 100).toFixed(1) : '0.0';

      return `
        <div class="modal-overlay">
          <div class="modal-dialog" style="max-width: min(96vw, 760px);">
            <div class="modal-header">
              <h3 class="modal-title">🍳 Recipe Builder &amp; Cost Calculator: ${escHtml(p?.name || '')}</h3>
              <button class="modal-close-btn" onclick="closeModal()">×</button>
            </div>
            <form onsubmit="saveRecipeConfig(event)">
              <div class="modal-body" style="max-height: 75vh; overflow-y: auto; display: flex; flex-direction: column; gap: 12px;">
                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px;">
                  <div>
                    <label class="form-label">Select Product</label>
                    <select class="form-control" onchange="openRecipeEditor(Number(this.value))">
                      ${foods.map((fd) => `<option value="${fd.id}" ${fd.id === p?.id ? 'selected' : ''}>${escHtml(fd.name)} (${escHtml(fd.category_name || '')})</option>`).join('')}
                    </select>
                  </div>
                  ${
                    sizes.length > 0
                      ? `<div>
                          <label class="form-label">Select Size / Variant</label>
                          <select class="form-control" onchange="openRecipeEditor(${p.id}, this.value)">
                            ${sizes.map((s) => `<option value="${escHtml(s.size_name)}" ${state.editingRecipeSizeName === s.size_name ? 'selected' : ''}>${escHtml(s.size_name)} — ${s.selling_price > 0 ? formatPKR(s.selling_price) : 'Unset'}</option>`).join('')}
                          </select>
                        </div>`
                      : `<div><label class="form-label">Size / Variant</label><input class="form-control" value="${escHtml(p?.size || 'Standard')}" disabled></div>`
                  }
                </div>

                <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
                  <strong style="font-size: 13px;">Ingredients &amp; Packaging Deducted per 1 Unit Sold</strong>
                  <div style="display: flex; gap: 6px;">
                    <button type="button" class="btn-secondary" style="padding: 4px 10px; font-size: 12px;" onclick="openDuplicateRecipeModal(${p?.id}, '${escHtml(state.editingRecipeSizeName || '')}')">📋 Duplicate</button>
                    <button type="button" class="btn-primary" style="padding: 4px 10px; font-size: 12px;" onclick="const first = state.inventory[0]; state.editingRecipeItems.push({ingredient_id: first?.id || 1, quantity: first?.recipe_unit === 'g' ? 100 : 1, unit: first?.recipe_unit || first?.unit || 'g', is_packaging: first?.category === 'Packaging Materials'}); renderApp();">+ Add Ingredient</button>
                  </div>
                </div>

                ${
                  state.editingRecipeItems.length === 0
                    ? `<p style="font-size: 12.5px; color: var(--text-muted); padding: 14px; background: #f8fafc; border-radius: 8px;">No ingredients configured yet. Click "+ Add Ingredient" to link pantry stock &amp; calculate cost.</p>`
                    : `<div style="display: flex; flex-direction: column; gap: 6px;">
                        ${state.editingRecipeItems.map((ri, idx) => {
                          const ingObj = state.inventory.find((x) => Number(x.id) === Number(ri.ingredient_id));
                          const compatUnits = ingObj?.compatible_units || ['kg', 'g', 'liter', 'ml', 'piece', 'dozen', 'packet', 'bottle', 'box'];
                          return `
                            <div style="display: grid; grid-template-columns: 2fr 0.9fr 0.85fr auto auto; gap: 6px; align-items: center; background: #f8fafc; padding: 6px; border-radius: 6px; border: 1px solid #e2e8f0;">
                              <select class="form-control" data-rec-ing="${idx}" onchange="const sel = state.inventory.find(i => i.id == this.value); state.editingRecipeItems[${idx}].ingredient_id = Number(this.value); if (sel) { state.editingRecipeItems[${idx}].unit = sel.recipe_unit || sel.unit; state.editingRecipeItems[${idx}].is_packaging = sel.category === 'Packaging Materials'; } renderApp();">
                                ${activeIngs.map((i) => `<option value="${i.id}" ${ri.ingredient_id == i.id ? 'selected' : ''}>${escHtml(i.name)} (${escHtml(i.unit)})</option>`).join('')}
                              </select>
                              <input class="form-control" type="number" step="0.001" min="0.001" data-rec-qty="${idx}" value="${ri.quantity}" required oninput="state.editingRecipeItems[${idx}].quantity = Number(this.value); renderApp();">
                              <select class="form-control" data-rec-unit="${idx}" onchange="state.editingRecipeItems[${idx}].unit = this.value; renderApp();">
                                ${compatUnits.map((u) => `<option value="${escHtml(u)}" ${(ri.unit || ingObj?.unit) === u ? 'selected' : ''}>${escHtml(u)}</option>`).join('')}
                              </select>
                              <label style="font-size: 11px; display: flex; align-items: center; gap: 3px; white-space: nowrap; cursor: pointer;" title="Mark as Packaging Cost">
                                <input type="checkbox" data-rec-pkg="${idx}" ${ri.is_packaging ? 'checked' : ''} onchange="state.editingRecipeItems[${idx}].is_packaging = this.checked; renderApp();"> Pkg
                              </label>
                              <button type="button" class="btn-secondary" style="color: #dc2626; padding: 4px 8px;" onclick="state.editingRecipeItems.splice(${idx}, 1); renderApp();">×</button>
                            </div>
                          `;
                        }).join('')}
                      </div>`
                }

                <div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; padding: 10px 12px; display: grid; grid-template-columns: repeat(auto-fit, minmax(125px, 1fr)); gap: 8px; font-size: 12px;">
                  <div><span>Ingredient Cost</span><br><strong>${formatPKR(estTotals.ing)}</strong></div>
                  <div><span>Packaging Cost</span><br><strong>${formatPKR(estTotals.pkg)}</strong></div>
                  <div><span>Total Recipe Cost</span><br><strong style="color: #b45309; font-size: 13.5px;">${formatPKR(totalRecipeCost)}</strong></div>
                  <div><span>Selling Price</span><br><strong>${activeSizePrice > 0 ? formatPKR(activeSizePrice) : 'Unset'}</strong></div>
                  <div><span>Est. Gross Profit</span><br><strong style="color: ${estProfit >= 0 ? '#166534' : '#dc2626'};">${formatPKR(estProfit)} (${marginPct}%)</strong></div>
                  <div><span>Food Cost %</span><br><strong>${foodCostPct}%</strong></div>
                </div>

                <div><label class="form-label">Recipe Instructions / Prep Notes</label><input class="form-control" name="recipe_notes" value="${escHtml(state.editingRecipeNotes || '')}" placeholder="e.g. Bake at 280C for 7 mins"></div>

                ${
                  versions.length > 0
                    ? `<div style="font-size: 11.5px; background: #f8fafc; padding: 8px 10px; border-radius: 6px; border: 1px solid var(--border-color);">
                         <strong>Recipe Version History (${versions.length}):</strong>
                         <div style="margin-top: 4px; max-height: 85px; overflow-y: auto;">
                           ${versions.slice(0, 6).map((v) => `<div>v${v.version} • ${new Date(v.created_at).toLocaleString()} • ${v.items?.length || 0} items • Est Cost: ${formatPKR(v.total_cost_snapshot || 0)} (${escHtml(v.saved_by_name || 'System')})</div>`).join('')}
                         </div>
                       </div>`
                    : ''
                }
              </div>
              <div class="modal-footer">
                <button type="button" class="btn-secondary" onclick="closeModal()">Cancel</button>
                <button type="submit" class="btn-primary">💾 Save Recipe &amp; Create Version</button>
              </div>
            </form>
          </div>
        </div>
      `;
    }

    // HELD ORDERS MODAL
    if (state.activeModal === 'held_orders_modal') {
      return `
        <div class="modal-overlay">
          <div class="modal-dialog">
            <div class="modal-header"><h3 class="modal-title">⏸ Held Orders (${state.heldOrders.length})</h3><button class="modal-close-btn" onclick="closeModal()">×</button></div>
            <div class="modal-body">
              ${
                state.heldOrders.length === 0
                  ? `<p style="color: var(--text-muted);">No orders currently held.</p>`
                  : state.heldOrders
                      .map(
                        (h) => `
                    <div style="display: flex; justify-content: space-between; align-items: center; padding: 10px; border: 1px solid var(--border-color); border-radius: 8px; margin-bottom: 8px;">
                      <div><strong>${escHtml(h.hold_ref)}</strong> — ${escHtml(h.customerName)}<br><small>${(h.cart || []).length} items</small></div>
                      <button class="btn-primary" onclick="resumeHeldOrder(${h.id})">Resume</button>
                    </div>
                  `
                      )
                      .join('')
              }
            </div>
            <div class="modal-footer"><button class="btn-secondary" onclick="closeModal()">Close</button></div>
          </div>
        </div>
      `;
    }

    // RECENT INVOICES / REPRINT / REFUND MODAL
    if (state.activeModal === 'invoices_modal') {
      const scope = state.invoicesScope || 'today';
      return `
        <div class="modal-overlay">
          <div class="modal-dialog" style="max-width: 720px;">
            <div class="modal-header">
              <h3 class="modal-title">🧾 ${scope === 'today' ? 'Aaj Ke Invoices' : 'Tamam Past Invoices'} (${state.recentOrders.length})</h3>
              <button class="modal-close-btn" onclick="closeModal()">×</button>
            </div>
            <div class="modal-body" style="max-height: 70vh; overflow-y: auto;">
              <div class="printer-option-pills" style="margin-bottom: 12px;">
                <button type="button" class="printer-pill-btn ${scope === 'today' ? 'active' : ''}" onclick="setInvoicesScope('today')">📅 Aaj Ke Orders (${getLocalTodayStr()})</button>
                <button type="button" class="printer-pill-btn ${scope === 'all' ? 'active' : ''}" onclick="setInvoicesScope('all')">📚 All Past Days</button>
              </div>
              <table class="data-table">
                <thead><tr><th>Invoice</th><th>Date / Time</th><th>Customer</th><th>Total</th><th>Payment</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                  ${
                    state.recentOrders.length === 0
                      ? `<tr><td colspan="7" style="text-align: center; color: var(--text-muted); padding: 20px;">${scope === 'today' ? 'Aaj abhi tak koi order nahi laga (Fresh Day Start).' : 'Koi order record nahi.'}</td></tr>`
                      : state.recentOrders
                          .slice(0, 30)
                          .map(
                            (o) => `
                          <tr>
                            <td><strong>${escHtml(o.invoice_number)}</strong></td>
                            <td style="font-size: 11px; white-space: nowrap;">${new Date(o.created_at).toLocaleDateString()}<br>${new Date(o.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td>
                            <td>${escHtml(o.customer_name)}</td>
                            <td>${formatPKR(o.grand_total)}</td>
                            <td>${renderOrderPaymentSelect(o)}</td>
                            <td><span class="badge ${o.order_status === 'cancelled' ? 'badge-danger' : 'badge-success'}">${escHtml((o.order_status || '').toUpperCase())}</span></td>
                            <td style="display: flex; gap: 6px;">
                              <button class="btn-secondary" style="padding: 3px 8px; font-size: 11px;" onclick="openReceiptByOrderId(${o.id}, true)">🖨️ Reprint</button>
                              <button class="btn-wa" style="padding: 3px 8px; font-size: 11px;" onclick="sendOrderWhatsAppById(${o.id})">💬 WA</button>
                              ${o.order_status !== 'cancelled' ? `<button class="btn-secondary" style="padding: 3px 8px; font-size: 11px; color: #dc2626; border-color: #fecaca; background: #fef2f2;" onclick="openCancelOrderModal(${o.id})">❌ Cancel</button>` : ''}
                            </td>
                          </tr>
                        `
                          )
                          .join('')
                  }
                </tbody>
              </table>
            </div>
            <div class="modal-footer"><button class="btn-secondary" onclick="closeModal()">Close</button></div>
          </div>
        </div>
      `;
    }

    // CANCEL / REFUND ORDER MODAL (Electron-safe, reverses KDS, table, stock & Khata)
    if (state.activeModal === 'cancel_order_modal' && state.cancellingOrder) {
      const ord = state.cancellingOrder;
      const quickReasons = ['Customer Cancelled', 'Wrong Item / Mistake', 'Late Delivery', 'Out of Stock'];
      return `
        <div class="modal-overlay">
          <div class="modal-dialog" style="max-width: 460px;">
            <div class="modal-header">
              <h3 class="modal-title" style="color: #dc2626;">❌ Cancel Order — ${escHtml(ord.invoice_number)}</h3>
              <button class="modal-close-btn" onclick="closeModal()">×</button>
            </div>
            <form onsubmit="confirmCancelOrder(event)">
              <div class="modal-body" style="display: flex; flex-direction: column; gap: 12px;">
                <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; padding: 10px 12px; font-size: 12.5px;">
                  <div><strong>Invoice:</strong> ${escHtml(ord.invoice_number)} • <strong>${escHtml((ord.order_type || '').toUpperCase())}</strong>${ord.table_number ? ` (${escHtml(ord.table_number)})` : ''}</div>
                  <div><strong>Customer:</strong> ${escHtml(ord.customer_name || 'Walk-in Customer')} • <strong>Total:</strong> <strong style="color: #dc2626;">${formatPKR(ord.grand_total)}</strong></div>
                  <div style="font-size: 11.5px; color: #64748b; margin-top: 4px;">Cancel karne se KDS ticket cancel hogi, table free hogi, aur cash/khata record adjust ho jayega.</div>
                </div>
                <div>
                  <label class="form-label">Quick Reason (Select ya neeche likhein):</label>
                  <div style="display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px;">
                    ${quickReasons
                      .map(
                        (qr) => `<button type="button" class="printer-pill-btn ${state.cancelOrderReason === qr ? 'active' : ''}" onclick="state.cancelOrderReason = '${escHtml(qr)}'; renderApp();">${escHtml(qr)}</button>`
                      )
                      .join('')}
                  </div>
                  <input type="text" class="form-control" required placeholder="Order cancel karne ki wajah..."
                    value="${escHtml(state.cancelOrderReason)}" oninput="state.cancelOrderReason = this.value;">
                </div>
                <label style="display: flex; align-items: center; gap: 8px; font-size: 12.5px; font-weight: 600; cursor: pointer;">
                  <input type="checkbox" ${state.cancelRestoreStock ? 'checked' : ''} onchange="state.cancelRestoreStock = this.checked;">
                  <span>Stock wapas add karein (Cold drinks / Recipe ingredients restore)</span>
                </label>
                ${state.cancelErrorMsg ? `<div style="color: #dc2626; font-size: 12px; font-weight: 700;">⚠️ ${escHtml(state.cancelErrorMsg)}</div>` : ''}
              </div>
              <div class="modal-footer">
                <button type="button" class="btn-secondary" onclick="closeModal()">Wapas (Keep Order)</button>
                <button type="submit" class="btn-primary" style="background: #dc2626; border-color: #dc2626;">❌ Confirm Cancel Order</button>
              </div>
            </form>
          </div>
        </div>
      `;
    }

    // DAILY BUSINESS DAY START / CLOSE (DIN SHURU & KHATAM) MODAL
    if (state.activeModal === 'day_control_modal') {
      const ov = state.dayOverview || {};
      const cur = ov.current_day || {};
      const m = cur.metrics || ov.today_metrics || {};
      const isClosed = cur.status === 'closed';
      const pastList = (ov.past_days || []).slice(0, 15);
      return `
        <div class="modal-overlay">
          <div class="modal-dialog" style="max-width: min(95vw, 760px);">
            <div class="modal-header">
              <h3 class="modal-title">📅 Daily Book — ${escHtml(ov.today_date || getLocalTodayStr())} (${isClosed ? 'CLOSED' : 'OPEN'})</h3>
              <button class="modal-close-btn" onclick="closeModal()">×</button>
            </div>
            <div class="modal-body" style="max-height: 75vh; overflow-y: auto; display: flex; flex-direction: column; gap: 14px;">
              <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(145px, 1fr)); gap: 8px;">
                <div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 10px; padding: 10px;">
                  <div style="font-size: 11px; color: #166534;">Aaj Total Sales</div>
                  <div style="font-size: 17px; font-weight: 800; color: #15803d;">${formatPKR(m.total_sales || 0)}</div>
                  <div style="font-size: 10.5px; color: #475569;">${m.orders_count || 0} orders</div>
                </div>
                <div style="background: #fffbeb; border: 1px solid #fde68a; border-radius: 10px; padding: 10px;">
                  <div style="font-size: 11px; color: #92400e;">Cash Sales + Khata Jama</div>
                  <div style="font-size: 17px; font-weight: 800; color: #b45309;">${formatPKR((m.cash_sales || 0) + (m.khata_collected || 0))}</div>
                  <div style="font-size: 10.5px; color: #475569;">Khata Jama: ${formatPKR(m.khata_collected || 0)}</div>
                </div>
                <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 10px; padding: 10px;">
                  <div style="font-size: 11px; color: #991b1b;">Aaj Kharch (Expenses)</div>
                  <div style="font-size: 17px; font-weight: 800; color: #dc2626;">${formatPKR(m.expenses_total || 0)}</div>
                  <div style="font-size: 10.5px; color: #475569;">Purchases: ${formatPKR(m.purchases_total || 0)}</div>
                </div>
                <div style="background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 10px; padding: 10px;">
                  <div style="font-size: 11px; color: #1e40af;">Net Estimated Profit</div>
                  <div style="font-size: 17px; font-weight: 800; color: #1d4ed8;">${formatPKR(m.estimated_net_profit || 0)}</div>
                </div>
              </div>

              ${
                isClosed
                  ? `<div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 10px; padding: 12px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
                       <div style="font-size: 12.5px; color: #991b1b;">
                         <strong>🔒 Aaj ka din (${escHtml(cur.business_date)}) band ho chuka hai</strong>
                         ${cur.closed_at ? `<br>Closed: ${new Date(cur.closed_at).toLocaleString()} | Closing Cash: ${formatPKR(cur.closing_cash || 0)}` : ''}
                       </div>
                       <div style="display: flex; gap: 8px;">
                         <button type="button" class="btn-secondary" onclick="printDayClosingSummary()">🖨️ Print Summary</button>
                         <button type="button" class="btn-primary" onclick="reopenBusinessDayNow()">🔓 Reopen Today</button>
                       </div>
                     </div>`
                  : `<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px;">
                       <form onsubmit="startBusinessDayForm(event)" class="card-box" style="margin: 0; padding: 12px;">
                         <h4 style="margin-bottom: 8px; color: #166534;">🌅 Din Shuru Karein (Start / Opening)</h4>
                         <label class="form-label">Subah Opening Cash (Galla Float PKR)</label>
                         <input type="number" step="0.01" min="0" name="opening_cash" class="form-control" value="${Number(cur.opening_cash || 0)}" style="margin-bottom: 8px;">
                         <input type="text" name="notes" class="form-control" placeholder="Morning shift note..." value="${escHtml(cur.notes || '')}" style="margin-bottom: 10px;">
                         <button type="submit" class="btn-primary" style="width: 100%;">🌅 Save / Start Day</button>
                       </form>

                       <form onsubmit="closeBusinessDayForm(event)" class="card-box" style="margin: 0; padding: 12px; border-color: #fecaca;">
                         <h4 style="margin-bottom: 8px; color: #dc2626;">🔒 Din Khatam Karein (Close Today)</h4>
                         <label class="form-label">Shaam Closing Cash (Total Cash Counted)</label>
                         <input type="number" step="0.01" min="0" name="closing_cash" class="form-control" value="${Number(m.cash_sales || 0) + Number(cur.opening_cash || 0)}" style="margin-bottom: 8px;">
                         <input type="text" name="notes" class="form-control" placeholder="End of day closing note..." style="margin-bottom: 10px;">
                         <button type="submit" class="btn-secondary" style="width: 100%; background: #dc2626; color: #fff; border-color: #dc2626;">🔒 Close Today &amp; Lock Summary</button>
                       </form>
                     </div>`
              }

              <div>
                <h4 style="margin-bottom: 6px;">📚 Pichle Dino Ka Alag Record (Day History)</h4>
                <table class="data-table">
                  <thead><tr><th>Date</th><th>Status</th><th>Orders</th><th>Sales</th><th>Expenses</th><th>Profit</th><th>Print</th></tr></thead>
                  <tbody>
                    ${
                      pastList.length === 0
                        ? `<tr><td colspan="7" style="text-align: center; color: var(--text-muted);">No day logs yet.</td></tr>`
                        : pastList
                            .map((dy) => {
                              const dm = dy.metrics || {};
                              return `
                                <tr>
                                  <td><strong>${escHtml(dy.business_date)}</strong></td>
                                  <td><span class="badge ${dy.status === 'open' ? 'badge-success' : 'badge-danger'}">${escHtml((dy.status || 'closed').toUpperCase())}</span></td>
                                  <td>${dm.orders_count || 0}</td>
                                  <td>${formatPKR(dm.total_sales || 0)}</td>
                                  <td>${formatPKR(dm.expenses_total || 0)}</td>
                                  <td><strong>${formatPKR(dm.estimated_net_profit || 0)}</strong></td>
                                  <td><button type="button" class="btn-secondary" style="padding: 2px 8px; font-size: 11px;" onclick='printDayClosingSummary(${JSON.stringify(dy).replace(/'/g, "&#39;")})'>🖨️</button></td>
                                </tr>
                              `;
                            })
                            .join('')
                    }
                  </tbody>
                </table>
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn-secondary" onclick="printDayClosingSummary()">🖨️ Print Today Parchi</button>
              <button type="button" class="btn-secondary" onclick="closeModal()">Close</button>
            </div>
          </div>
        </div>
      `;
    }

    // THERMAL RECEIPT PRINT MODAL
    if (state.activeModal === 'receipt' && state.currentReceipt) {
      const r = state.currentReceipt;
      const cfg = getPrinterConfig(
        state.activeReceiptUseDraft && state.printerDraft ? state.printerDraft : state.settings
      );
      const modalWidthStyle = cfg.numericWidthMm >= 120
        ? 'max-width: min(95vw, 840px);'
        : cfg.numericWidthMm >= 75
          ? 'max-width: 480px;'
          : 'max-width: 410px;';
      const widthLabel = r.is_reprint
        ? 'Reprint Receipt (Duplicate Copy)'
        : r.is_test
          ? 'Printer Test Receipt'
          : 'Customer Receipt Preview';
      const stBanner = state.lastPrintStatus;
      const stIsErr = stBanner && ['FAILED', 'OFFLINE', 'OUT_OF_PAPER', 'NO_PRINTER_SELECTED', 'BLOCKED', 'CANCELLED'].includes(stBanner.status);
      return `
        <div class="modal-overlay">
          <div class="modal-dialog" style="${modalWidthStyle}">
            <div class="modal-header">
              <h3 class="modal-title">${escHtml(widthLabel)}</h3>
              <button class="modal-close-btn" onclick="closeModal()">×</button>
            </div>
            <div class="modal-body" style="background: #f1f5f9; padding: 14px; overflow-x: auto;">
              ${
                stBanner
                  ? `<div class="no-print" style="background: ${stIsErr ? '#fef2f2' : '#eff6ff'}; border: 1px solid ${stIsErr ? '#fecaca' : '#bfdbfe'}; color: ${stIsErr ? '#b91c1c' : '#1e40af'}; font-size: 11px; font-weight: 700; padding: 6px 10px; border-radius: 8px; text-align: center; margin-bottom: 8px;">[${escHtml(stBanner.status)}] ${escHtml(stBanner.message)}</div>`
                  : ''
              }
              ${
                state.exactPdfMsg
                  ? `<div class="no-print" style="background: #ecfdf5; border: 1px solid #86efac; color: #166534; font-size: 11px; font-weight: 700; padding: 6px 10px; border-radius: 8px; text-align: center; margin-bottom: 8px;">✅ ${escHtml(state.exactPdfMsg)}</div>`
                  : ''
              }
              ${
                r.order_id > 0 && r.order_status !== 'cancelled'
                  ? `<div class="no-print" style="background: #ffffff; border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 10px; margin-bottom: 10px;">
                       <div style="font-size: 11px; font-weight: 800; color: #0f172a; margin-bottom: 6px;">💳 Payment Method Set / Change Karein (Order Ke Baad):</div>
                       <div style="display: flex; gap: 5px; flex-wrap: wrap;">
                         ${[
                           ['cash', '💵 Cash'],
                           ['jazzcash', '📱 JazzCash'],
                           ['easypaisa', '📱 EasyPaisa'],
                           ['card', '💳 Card'],
                           ['online', '🌐 Online'],
                           ['credit', '📝 Khata'],
                         ]
                           .map(([k, lbl]) => {
                             const cur = String(r.payment_method || 'cash').toLowerCase();
                             const isAct = cur === k;
                             return `<button type="button" class="printer-pill-btn ${isAct ? 'active' : ''}" style="padding: 4px 8px; font-size: 11px;" onclick="changeOrderPaymentMethod(${r.order_id}, '${k}')">${lbl}</button>`;
                           })
                           .join('')}
                       </div>
                       ${
                         String(r.payment_method || '').toLowerCase() === 'credit'
                           ? `<div style="margin-top: 7px; padding-top: 6px; border-top: 1px dashed #cbd5e1; display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 11.5px;">
                                <span>📝 Khata: <strong>${escHtml(r.customer_name || 'Customer')}</strong>${r.customer_khata_balance ? ` • Baqi: <strong>${escHtml(r.customer_khata_balance)}</strong>` : ''}</span>
                                <button type="button" class="btn-secondary" style="padding: 2px 8px; font-size: 11px;" onclick="openKhataCustomerPicker('receipt_order', ${r.order_id})">🔄 Change Customer</button>
                              </div>`
                           : ''
                       }
                     </div>`
                  : ''
              }
              ${renderReceiptPaperHtml(r, cfg, { elementId: 'printable-receipt' })}
            </div>
            <div class="modal-footer" style="flex-wrap: wrap; gap: 8px;">
              <button class="btn-secondary" onclick="closeModal()">${t('receipt_close')}</button>
              <button type="button" class="btn-secondary" onclick="openPrinterSettingsPanel()">⚙️ Printer</button>
              ${r.order_id > 0 && r.order_status !== 'cancelled' ? `<button class="btn-secondary" style="color: #dc2626; border-color: #fecaca; background: #fef2f2;" onclick="openCancelOrderModal(${r.order_id})">❌ Cancel Order</button>` : ''}
              ${!r.is_khata_receipt ? `<button class="btn-wa" onclick="sendOrderWhatsAppById(${r.order_id || 'null'})">💬 WhatsApp${state.settings?.whatsapp_number ? ' (' + escHtml(state.settings.whatsapp_number) + ')' : ''}</button>` : ''}
              <button class="btn-secondary" style="background: #0f172a; color: #ffffff; border-color: #0f172a;" onclick="downloadExactReceiptPdf()">📄 Exact PDF</button>
              <button class="btn-primary" ${state.printSubmitting ? 'disabled' : ''} onclick="printCurrentReceipt({ isReprint: ${r.is_reprint ? 'true' : 'false'} })">${state.printSubmitting ? '⏳ Printing...' : (r.is_reprint ? '🔁 Print Duplicate' : `🖨️ ${t('receipt_print')}`)}</button>
            </div>
          </div>
        </div>
      `;
    }

    // EXPENSE MODAL
    if (state.activeModal === 'expense_modal') {
      return `
        <div class="modal-overlay">
          <div class="modal-dialog">
            <div class="modal-header"><h3 class="modal-title">💸 Record Expense</h3><button class="modal-close-btn" onclick="closeModal()">×</button></div>
            <form onsubmit="submitExpense(event)">
              <div class="modal-body" style="display: flex; flex-direction: column; gap: 10px;">
                <div>
                  <label class="form-label">Category</label>
                  <select name="category_id" class="form-control">
                    ${(state.expenseCategories.length ? state.expenseCategories : [{ id: 1, name: 'Shop Rent' }, { id: 2, name: 'Electricity Bill' }, { id: 4, name: 'Staff Food & Tea' }, { id: 9, name: 'Miscellaneous' }])
                      .map((c) => `<option value="${c.id}">${escHtml(c.name)}</option>`)
                      .join('')}
                  </select>
                </div>
                <div><label class="form-label">Amount (PKR)</label><input type="number" name="amount" class="form-control" required></div>
                <div><label class="form-label">Paid To</label><input type="text" name="paid_to" class="form-control" required></div>
                <div>
                  <label class="form-label">Payment Method</label>
                  <select name="payment_method" class="form-control"><option value="cash">Cash</option><option value="bank_transfer">Bank Transfer</option></select>
                </div>
                <div><label class="form-label">Description</label><input type="text" name="description" class="form-control"></div>
              </div>
              <div class="modal-footer"><button type="button" class="btn-secondary" onclick="closeModal()">Cancel</button><button type="submit" class="btn-primary">Save Expense</button></div>
            </form>
          </div>
        </div>
      `;
    }

    // STOCK ADJUSTMENT & NEW INGREDIENT MODALS
    if (state.activeModal === 'adjust_stock_modal') {
      const pre = state.adjustModalPrefill || {};
      const selIng = state.inventory.find((i) => Number(i.id) === Number(pre.ingredient_id)) || state.inventory[0];
      const compatUnits = selIng?.compatible_units || ['kg', 'g', 'liter', 'ml', 'piece', 'dozen', 'packet', 'bottle', 'box'];
      const adjTypes = state.invMeta?.adjustment_types || [
        { key: 'purchase_received', label: 'Purchase Received (+)' },
        { key: 'manual_increase', label: 'Manual Stock Increase (+)' },
        { key: 'manual_decrease', label: 'Manual Stock Decrease (-)' },
        { key: 'wastage', label: 'Wastage (-)' },
        { key: 'damaged', label: 'Damaged Material (-)' },
        { key: 'expired', label: 'Expired Material (-)' },
        { key: 'staff_consumption', label: 'Staff Consumption (-)' },
        { key: 'physical_correction', label: 'Physical Stock Correction' },
        { key: 'supplier_return', label: 'Supplier Return (-)' },
        { key: 'transfer', label: 'Location Transfer (-)' },
      ];
      return `
        <div class="modal-overlay">
          <div class="modal-dialog">
            <div class="modal-header"><h3 class="modal-title">⚖️ Adjust / Restock Raw Material</h3><button class="modal-close-btn" onclick="closeModal()">×</button></div>
            <form onsubmit="submitStockAdjust(event)">
              <div class="modal-body" style="display: flex; flex-direction: column; gap: 10px;">
                <div>
                  <label class="form-label">Select Material</label>
                  <select name="ingredient_id" class="form-control" onchange="InventoryStudio.onAdjustMaterialChange(this.form)">
                    ${state.inventory.filter((i) => !i.is_archived).map((i) => `<option value="${i.id}" data-units="${escHtml((i.compatible_units || [i.unit]).join(','))}" ${Number(i.id) === Number(selIng?.id) ? 'selected' : ''}>${escHtml(i.material_code || '')} ${escHtml(i.name)} (${i.current_stock} ${escHtml(i.unit)})</option>`).join('')}
                  </select>
                </div>
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
                  <div>
                    <label class="form-label">Adjustment Type</label>
                    <select name="movement_type" class="form-control" onchange="InventoryStudio.onAdjustTypeChange(this.form)">
                      ${adjTypes.filter((a) => !['order_deduction', 'return', 'opening_stock', 'purchase', 'adjustment'].includes(a.key)).map((a) => `<option value="${escHtml(a.key)}" ${pre.movement_type === a.key ? 'selected' : ''}>${escHtml(a.label)}</option>`).join('')}
                    </select>
                  </div>
                  <div>
                    <label class="form-label">Input Unit</label>
                    <select name="input_unit" class="form-control">
                      ${compatUnits.map((u) => `<option value="${escHtml(u)}">${escHtml(u)}</option>`).join('')}
                    </select>
                  </div>
                </div>
                <div><label class="form-label" id="adj-qty-label">Quantity</label><input type="number" step="0.001" min="0.001" name="quantity" class="form-control" required></div>
                <div><label class="form-label">Reason / Reference</label><input type="text" name="reason" class="form-control" required placeholder="e.g. Restock / Physical Audit / Spoilage"></div>
              </div>
              <div class="modal-footer"><button type="button" class="btn-secondary" onclick="closeModal()">Cancel</button><button type="submit" class="btn-primary">Update Stock</button></div>
            </form>
          </div>
        </div>
      `;
    }

    if (state.activeModal === 'new_ingredient_modal') {
      state.activeModal = 'material_form_modal';
      state.editingMaterial = null;
    }

    // PURCHASES & SUPPLIERS MODALS
    if (state.activeModal === 'new_supplier_modal') {
      return `
        <div class="modal-overlay">
          <div class="modal-dialog">
            <div class="modal-header"><h3 class="modal-title">➕ Add New Supplier</h3><button class="modal-close-btn" onclick="closeModal()">×</button></div>
            <form onsubmit="submitNewSupplier(event)">
              <div class="modal-body" style="display: flex; flex-direction: column; gap: 10px;">
                <div><label class="form-label">Supplier / Company Name</label><input class="form-control" name="name" required></div>
                <div><label class="form-label">Phone Number</label><input class="form-control" name="phone"></div>
                <div><label class="form-label">Contact Person</label><input class="form-control" name="contact_person"></div>
                <div><label class="form-label">Address / Market</label><input class="form-control" name="address"></div>
              </div>
              <div class="modal-footer"><button type="button" class="btn-secondary" onclick="closeModal()">Cancel</button><button type="submit" class="btn-primary">Save Supplier</button></div>
            </form>
          </div>
        </div>
      `;
    }

    if (state.activeModal === 'new_employee_modal') {
      return `
        <div class="modal-overlay">
          <div class="modal-dialog">
            <div class="modal-header"><h3 class="modal-title">➕ Add Staff / Worker</h3><button class="modal-close-btn" onclick="closeModal()">×</button></div>
            <form onsubmit="submitNewEmployee(event)">
              <div class="modal-body" style="display: flex; flex-direction: column; gap: 10px;">
                <div><label class="form-label">Full Name</label><input class="form-control" name="full_name" required></div>
                <div><label class="form-label">Job Role / Title</label><input class="form-control" name="job_title" placeholder="e.g. Pizza Chef, Cashier, Rider" required></div>
                <div style="display: flex; gap: 10px;">
                  <div style="flex: 1;"><label class="form-label">Monthly Salary (PKR)</label><input type="number" min="0" step="1" class="form-control" name="salary" value="0" required></div>
                  <div style="flex: 1;"><label class="form-label">Phone</label><input class="form-control" name="phone"></div>
                </div>
                <div><label class="form-label">Address (Optional)</label><input class="form-control" name="address"></div>
              </div>
              <div class="modal-footer"><button type="button" class="btn-secondary" onclick="closeModal()">Cancel</button><button type="submit" class="btn-primary">Save Staff Member</button></div>
            </form>
          </div>
        </div>
      `;
    }

    if (state.activeModal === 'new_budget_modal') {
      return `
        <div class="modal-overlay">
          <div class="modal-dialog">
            <div class="modal-header"><h3 class="modal-title">➕ Set Monthly Budget</h3><button class="modal-close-btn" onclick="closeModal()">×</button></div>
            <form onsubmit="submitNewBudget(event)">
              <div class="modal-body" style="display: flex; flex-direction: column; gap: 10px;">
                <div>
                  <label class="form-label">Expense Category</label>
                  <select name="category_id" class="form-control">
                    ${(state.expenseCategories.length ? state.expenseCategories : [{ id: 1, name: 'Shop Rent' }, { id: 2, name: 'Electricity Bill' }, { id: 4, name: 'Staff Food & Tea' }])
                      .map((c) => `<option value="${c.id}">${escHtml(c.name)}</option>`)
                      .join('')}
                  </select>
                </div>
                <div><label class="form-label">Month</label><input type="month" name="month" value="${escHtml(getLocalTodayStr().slice(0, 7))}" class="form-control" required></div>
                <div><label class="form-label">Monthly Budget Limit (PKR)</label><input type="number" min="1" step="1" name="budget_amount" class="form-control" required></div>
              </div>
              <div class="modal-footer"><button type="button" class="btn-secondary" onclick="closeModal()">Cancel</button><button type="submit" class="btn-primary">Save Budget</button></div>
            </form>
          </div>
        </div>
      `;
    }

    if (state.activeModal === 'reset_records_modal') {
      const defMonth = state.reportsMonth || getLocalTodayStr().slice(0, 7);
      return `
        <div class="modal-overlay">
          <div class="modal-dialog" style="max-width: 500px;">
            <div class="modal-header"><h3 class="modal-title">🧹 Clear Records / Start Fresh</h3><button class="modal-close-btn" onclick="closeModal()">×</button></div>
            <form onsubmit="submitResetRecords(event)">
              <div class="modal-body" style="display: flex; flex-direction: column; gap: 12px;">
                <p style="font-size: 13px; color: var(--text-muted);">
                  Menu items, prices, images, recipes, tables aur branding mehfooz rahenge. Clear karne se pehle auto backup save ho jayega.
                </p>
                <div>
                  <label class="form-label">Clear Mode</label>
                  <select name="scope" class="form-control">
                    <option value="all">Full Fresh Start (Tamam purane hisab, orders, purchases, salaries, expenses 0 kar dein)</option>
                    <option value="month">Sirf Selected Month (${escHtml(defMonth)}) Clear Karein</option>
                  </select>
                </div>
                <div>
                  <label class="form-label">Month (if clearing specific month)</label>
                  <input type="month" name="month" class="form-control" value="${escHtml(defMonth)}">
                </div>
                <label style="font-size: 12.5px; display: flex; align-items: center; gap: 8px;">
                  <input type="checkbox" name="reset_stock" checked> Raw stock quantities & Stock Value ko bhi Rs. 0 karein
                </label>
                <label style="font-size: 12.5px; display: flex; align-items: center; gap: 8px;">
                  <input type="checkbox" name="clear_parties"> Purane Suppliers aur Staff list bhi remove karein (naye sire se add karne ke liye)
                </label>
              </div>
              <div class="modal-footer">
                <button type="button" class="btn-secondary" onclick="closeModal()">Cancel</button>
                <button type="submit" class="btn-primary" style="background: #dc2626; border-color: #dc2626;">🧹 Clear Selected Records</button>
              </div>
            </form>
          </div>
        </div>
      `;
    }

    if (state.activeModal === 'new_purchase_modal') {
      const pre = state.purchasePrefill || {};
      return `
        <div class="modal-overlay">
          <div class="modal-dialog" style="max-width: 580px;">
            <div class="modal-header"><h3 class="modal-title">🚛 New Raw Material Purchase &amp; GRN</h3><button class="modal-close-btn" onclick="closeModal()">×</button></div>
            ${
              state.suppliers.length === 0
                ? `<div class="modal-body">
                     <p style="color: var(--text-muted); margin-bottom: 12px;">Abhi koi supplier add nahi hai. Purchase invoice banane se pehle apna supplier add karein.</p>
                     <button type="button" class="btn-primary" onclick="state.activeModal = 'new_supplier_modal'; renderApp();">➕ Add Supplier First</button>
                   </div>
                   <div class="modal-footer"><button type="button" class="btn-secondary" onclick="closeModal()">Close</button></div>`
                : `<form onsubmit="submitPurchaseForm(event)">
                    <div class="modal-body" style="max-height: 74vh; overflow-y: auto; display: flex; flex-direction: column; gap: 10px;">
                      <div style="display: grid; grid-template-columns: 1.5fr 1fr; gap: 10px;">
                        <div><label class="form-label">Supplier</label><select class="form-control" name="supplier_id">${state.suppliers.map((s) => `<option value="${s.id}" ${Number(pre.supplier_id) === Number(s.id) ? 'selected' : ''}>${escHtml(s.name)}</option>`).join('')}</select></div>
                        <div><label class="form-label">Purchase Date</label><input type="date" class="form-control" name="purchase_date" value="${getLocalTodayStr()}"></div>
                      </div>
                      <div style="display: grid; grid-template-columns: 1.8fr 1fr; gap: 10px;">
                        <div><label class="form-label">Raw Material / Bottle</label><select class="form-control" name="ingredient_id">${state.inventory.filter((i) => !i.is_archived).map((i) => `<option value="${i.id}" ${Number(pre.ingredient_id) === Number(i.id) ? 'selected' : ''}>${escHtml(i.name)} (${escHtml(i.unit)})</option>`).join('')}</select></div>
                        <div><label class="form-label">Delivery / GRN Status</label>
                          <select class="form-control" name="receipt_status">
                            <option value="received">Receive Into Stock Now</option>
                            <option value="pending">Pending Delivery (PO)</option>
                          </select>
                        </div>
                      </div>
                      <div style="display: grid; grid-template-columns: 1fr 0.8fr 1fr; gap: 10px;">
                        <div><label class="form-label">Quantity</label><input type="number" step="0.001" min="0.001" class="form-control" name="quantity" value="${pre.quantity || ''}" required></div>
                        <div><label class="form-label">Unit</label><select class="form-control" name="input_unit"><option value="">Material Unit</option><option value="kg">kg</option><option value="g">g</option><option value="liter">liter</option><option value="ml">ml</option><option value="piece">piece</option><option value="dozen">dozen</option><option value="packet">packet</option><option value="bottle">bottle</option><option value="box">box</option></select></div>
                        <div><label class="form-label">Unit Price (PKR)</label><input type="number" step="0.01" min="0" class="form-control" name="unit_cost" value="${pre.unit_cost || ''}" required></div>
                      </div>
                      <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px;">
                        <div><label class="form-label">Discount (Rs.)</label><input type="number" step="0.01" min="0" class="form-control" name="discount" value="0"></div>
                        <div><label class="form-label">Tax (Rs.)</label><input type="number" step="0.01" min="0" class="form-control" name="tax_amount" value="0"></div>
                        <div><label class="form-label">Transport (Rs.)</label><input type="number" step="0.01" min="0" class="form-control" name="transport_cost" value="0"></div>
                      </div>
                      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
                        <div><label class="form-label">Paid Amount (PKR)</label><input type="number" step="0.01" min="0" class="form-control" name="paid_amount" value="0"></div>
                        <div><label class="form-label">Method</label><select class="form-control" name="payment_method"><option value="cash">Cash</option><option value="bank_transfer">Bank Transfer</option><option value="credit">Supplier Credit</option></select></div>
                      </div>
                      <div><label class="form-label">Notes / Reference</label><input class="form-control" name="notes" placeholder="e.g. Weekly dairy supply"></div>
                    </div>
                    <div class="modal-footer"><button type="button" class="btn-secondary" onclick="closeModal()">Cancel</button><button type="submit" class="btn-primary">Save Purchase Invoice</button></div>
                  </form>`
            }
          </div>
        </div>
      `;
    }

    if (state.activeModal === 'pay_supplier_modal') {
      const sup = state.supplierLedgerSupplier || state.suppliers.find((s) => Number(s.id) === Number(state.activeSupplierForPay));
      const mode = state.supplierActionType || 'add_credit';
      const lastTx = (state.supplierLedgerTransactions || [])[0] || (sup?.last_activity_at ? { amount: sup.last_activity_amount, type: sup.last_activity_type, created_at: sup.last_activity_at, previous_balance: sup.last_activity_prev_balance } : null);
      const isAdd = mode === 'add_credit';
      const isPay = mode === 'pay_supplier';
      const titleIcon = isAdd ? '➕ Supplier Khata Add' : isPay ? '💵 Supplier Payment (Jama)' : '➖ Supplier Se Nikalna';
      const btnText = isAdd ? '➕ Add Bill / Udhar (+)' : isPay ? '💵 Confirm Payment (-)' : '➖ Nikalna / Minus (-)';

      return `
        <div class="modal-overlay">
          <div class="modal-dialog" style="max-width: 480px;">
            <div class="modal-header">
              <h3 class="modal-title">${titleIcon}: ${escHtml(sup?.name || '')}</h3>
              <button class="modal-close-btn" onclick="closeModal()">×</button>
            </div>
            <form onsubmit="submitSupplierLedgerAction(event)">
              <div class="modal-body" style="display: flex; flex-direction: column; gap: 12px;">
                <input type="hidden" name="supplier_id" value="${sup?.id}">
                <input type="hidden" name="action" value="${escHtml(mode)}">
                <div class="printer-option-pills">
                  <button type="button" class="printer-pill-btn ${isAdd ? 'active' : ''}" onclick="setSupplierModalAction('add_credit')">➕ Add (+)</button>
                  <button type="button" class="printer-pill-btn ${isPay ? 'active' : ''}" onclick="setSupplierModalAction('pay_supplier')">💵 Jama / Pay (-)</button>
                  <button type="button" class="printer-pill-btn ${mode === 'deduct_balance' ? 'active' : ''}" onclick="setSupplierModalAction('deduct_balance')">➖ Nikalna (-)</button>
                </div>
                <div style="background: #f8fafc; border: 1px solid var(--border-color); border-radius: 10px; padding: 10px 12px;">
                  <div style="display: flex; justify-content: space-between; font-size: 13px;">
                    <span>Abhi Supplier Payable (Baqi):</span>
                    <strong style="color: ${Number(sup?.current_balance || 0) > 0 ? 'var(--danger)' : 'var(--success)'};">${formatPKR(sup?.current_balance || 0)}</strong>
                  </div>
                  ${
                    lastTx && lastTx.created_at
                      ? `<div style="font-size: 12px; color: #166534; background: #ecfdf5; padding: 6px 8px; border-radius: 6px; margin-top: 6px;">
                           <strong>Pechli Entry:</strong> ${formatPKR(lastTx.amount || 0)} (${escHtml(lastTx.type || '')}) • ${new Date(lastTx.created_at).toLocaleDateString()} ${new Date(lastTx.created_at).toLocaleTimeString()}
                         </div>`
                      : `<div style="font-size: 11.5px; color: var(--text-muted); margin-top: 4px;">Pehle koi entry record nahi hai.</div>`
                  }
                </div>
                <div style="display: grid; grid-template-columns: 1.3fr 1fr; gap: 10px;">
                  <div>
                    <label class="form-label">${isAdd ? 'Kitna Add Karna Hai (PKR)' : isPay ? 'Kitna Pay Karna Hai (PKR)' : 'Kitna Nikalna Hai (PKR)'}</label>
                    <input type="number" step="0.01" min="0.01" class="form-control" name="amount" required autofocus oninput="updateSupplierBalancePreview(this.value)" placeholder="Amount...">
                  </div>
                  <div>
                    <label class="form-label">Method</label>
                    <select class="form-control" name="payment_method"><option value="cash">Cash</option><option value="bank_transfer">Bank Transfer</option></select>
                  </div>
                </div>
                <div id="supplier-live-preview-bal" style="font-size: 12px; font-weight: 700; color: var(--primary);">
                  Pehle: ${formatPKR(sup?.current_balance || 0)} ➔ Ab Naya Payable: ${formatPKR(sup?.current_balance || 0)}
                </div>
                <div><label class="form-label">Detail / Saman Kya Liya (Optional)</label><input class="form-control" name="notes" placeholder="e.g. 10 Crate Cold Drink / 50 Water Bottles / Cash Paid..."></div>
              </div>
              <div class="modal-footer" style="flex-wrap: wrap; gap: 8px;">
                <button type="button" class="btn-secondary" onclick="openSupplierLedgerModal(${sup?.id})">📜 Poori Detail</button>
                <button type="button" class="btn-secondary" onclick="closeModal()">Cancel</button>
                <button type="submit" class="btn-primary">${btnText}</button>
              </div>
            </form>
          </div>
        </div>
      `;
    }

    const renderPartyLedgerDetailModalHtml = ({
      title,
      balanceLabel,
      balanceValue,
      addedLabel,
      addedValue,
      paidLabel,
      paidValue,
      deductedLabel,
      deductedValue,
      actionsHtml,
      loading,
      txs,
      emptyMsg,
      noteColHeader,
      plusTypes,
      badgeForTx,
      deleteFnName,
      entityId,
    }) => `
      <div class="modal-overlay">
        <div class="modal-dialog" style="max-width: min(95vw, 840px);">
          <div class="modal-header">
            <h3 class="modal-title">${title}</h3>
            <button class="modal-close-btn" onclick="closeModal()">×</button>
          </div>
          <div class="modal-body" style="max-height: 74vh; overflow-y: auto; display: flex; flex-direction: column; gap: 12px;">
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px;">
              <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 10px; padding: 10px;"><div style="font-size: 11px; color: #991b1b;">${escHtml(balanceLabel)}</div><div style="font-size: 18px; font-weight: 800; color: #dc2626;">${formatPKR(balanceValue || 0)}</div></div>
              <div style="background: #fffbeb; border: 1px solid #fde68a; border-radius: 10px; padding: 10px;"><div style="font-size: 11px; color: #92400e;">${escHtml(addedLabel)}</div><div style="font-size: 18px; font-weight: 800; color: #b45309;">${formatPKR(addedValue || 0)}</div></div>
              <div style="background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 10px; padding: 10px;"><div style="font-size: 11px; color: #065f46;">${escHtml(paidLabel)}</div><div style="font-size: 18px; font-weight: 800; color: #059669;">${formatPKR(paidValue || 0)}</div></div>
              <div style="background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 10px; padding: 10px;"><div style="font-size: 11px; color: #334155;">${escHtml(deductedLabel)}</div><div style="font-size: 18px; font-weight: 800; color: #475569;">${formatPKR(deductedValue || 0)}</div></div>
            </div>
            <div style="display: flex; gap: 8px; flex-wrap: wrap;">${actionsHtml}</div>
            ${
              loading
                ? `<div style="padding: 20px; text-align: center; color: var(--text-muted);">Loading record...</div>`
                : `<div style="overflow-x: auto;"><table class="data-table"><thead><tr><th>Date &amp; Time</th><th>Type</th><th>Pehle Balance</th><th>Amount (+ / -)</th><th>Naya Balance</th><th>${escHtml(noteColHeader)}</th><th>Action</th></tr></thead><tbody>${
                    txs.length === 0
                      ? `<tr><td colspan="7" style="text-align: center; color: var(--text-muted); padding: 20px;">${escHtml(emptyMsg)}</td></tr>`
                      : txs.map((tx) => {
                          const dt = new Date(tx.created_at);
                          const isPlus = plusTypes.includes(tx.type);
                          return `<tr>
                            <td style="font-size: 11.5px; white-space: nowrap;"><strong>${dt.toLocaleDateString()}</strong><br><span style="color: var(--text-muted);">${dt.toLocaleTimeString()}</span></td>
                            <td>${badgeForTx(tx)}</td>
                            <td style="font-size: 12px;">${tx.previous_balance === null || tx.previous_balance === undefined ? '-' : formatPKR(tx.previous_balance)}</td>
                            <td style="font-weight: 800; color: ${isPlus ? '#b45309' : '#059669'};">${isPlus ? '+' : '-'}${formatPKR(tx.amount)}</td>
                            <td style="font-weight: 700;">${tx.new_balance === null || tx.new_balance === undefined ? '-' : formatPKR(tx.new_balance)}</td>
                            <td style="font-size: 11.5px;">${escHtml(tx.notes || '-')}<br><span style="color: var(--text-muted); font-size: 10.5px;">By: ${escHtml(tx.created_by_name || 'Staff')}</span></td>
                            <td>${tx.legacy_readonly ? '<span style="font-size: 10.5px; color: var(--text-muted);">Saved</span>' : `<button type="button" class="btn-secondary" style="padding: 3px 8px; font-size: 11px; color: #dc2626;" onclick="${deleteFnName}(${entityId}, ${tx.id})">↩️ Nikalein</button>`}</td>
                          </tr>`;
                        }).join('')
                  }</tbody></table></div>`
            }
          </div>
          <div class="modal-footer"><button type="button" class="btn-secondary" onclick="closeModal()">Close</button></div>
        </div>
      </div>
    `;

    if (state.activeModal === 'supplier_ledger_modal') {
      const sup = state.supplierLedgerSupplier || state.suppliers.find((s) => Number(s.id) === Number(state.activeSupplierForPay));
      return renderPartyLedgerDetailModalHtml({
        title: `📜 Supplier Purchases &amp; Khata Detail — ${escHtml(sup?.name || '')}`,
        balanceLabel: 'Ab Baqi (Payable)',
        balanceValue: sup?.current_balance || 0,
        addedLabel: 'Kul Saman / Add',
        addedValue: sup?.total_added || 0,
        paidLabel: 'Kul Paid (Jama)',
        paidValue: sup?.total_paid || 0,
        deductedLabel: 'Kul Nikala',
        deductedValue: sup?.total_deducted || 0,
        actionsHtml: `
          <button type="button" class="btn-secondary" style="color: #b45309; border-color: #fcd34d;" onclick="openSupplierActionModal(${sup?.id}, 'add_credit')">➕ Add Bill / Saman</button>
          <button type="button" class="btn-secondary" style="color: #166534; border-color: #86efac;" onclick="openSupplierActionModal(${sup?.id}, 'pay_supplier')">💵 Jama / Pay</button>
          <button type="button" class="btn-secondary" style="color: #b91c1c; border-color: #fca5a5;" onclick="openSupplierActionModal(${sup?.id}, 'deduct_balance')">➖ Nikalna</button>
          <button type="button" class="btn-primary" onclick="printSupplierLedgerReceipt()">🖨️ Print Parchi</button>
        `,
        loading: state.supplierLedgerLoading,
        txs: state.supplierLedgerTransactions || [],
        emptyMsg: 'Is supplier ka abhi koi hisab darj nahi hai.',
        noteColHeader: 'Saman / Note',
        plusTypes: ['credit_add', 'purchase_add'],
        badgeForTx: (tx) => tx.type === 'purchase_add' ? '<span class="badge badge-warning">📦 Purchase</span>' : tx.type === 'credit_add' ? '<span class="badge badge-warning">➕ Add</span>' : tx.type === 'payment_paid' ? '<span class="badge badge-success">💵 Jama/Paid</span>' : '<span class="badge badge-danger">➖ Nikala</span>',
        deleteFnName: 'deleteSupplierLedgerTx',
        entityId: sup?.id,
      });
    }

    // CUSTOMERS & KHATA MODALS
    if (state.activeModal === 'khata_customer_picker_modal') {
      const ctx = state.khataPickerContext || { mode: 'pos', orderId: null };
      const billAmt = ctx.mode === 'receipt_order' && state.currentReceipt
        ? state.currentReceipt.grand_total
        : formatPKR(Math.round((Math.max(0, state.cart.reduce((s, it) => s + it.subtotal, 0) - Math.max(0, Number(state.discount) || 0)) + getEffectiveDeliveryFee()) * 10) / 10);
      const hasActionableBill = ctx.mode === 'receipt_order' || state.cart.length > 0;

      return `
        <div class="modal-overlay">
          <div class="modal-dialog" style="max-width: 560px;">
            <div class="modal-header">
              <h3 class="modal-title">📝 آپ کس کے کھاتے میں پیسے ڈالنا چاہتے ہیں؟</h3>
              <button class="modal-close-btn" onclick="${ctx.mode === 'receipt_order' ? "state.activeModal='receipt'; renderApp();" : 'closeModal()'}">×</button>
            </div>
            <div class="modal-body" style="display: flex; flex-direction: column; gap: 12px;">
              <div style="background: #fffbeb; border: 1.5px solid #fcd34d; border-radius: 8px; padding: 8px 12px; display: flex; justify-content: space-between; align-items: center; gap: 8px;">
                <div style="font-size: 12.5px; color: #92400e;">
                  <strong>Khata Customer Select Karein</strong>
                  <div style="font-size: 11px;">Naam par click karein — is customer ke khate mein darj ho kar print aayega.</div>
                </div>
                <strong style="font-size: 15px; color: #b45309; white-space: nowrap;">${escHtml(billAmt)}</strong>
              </div>

              <div style="display: flex; gap: 8px;">
                <input type="text" class="form-control" style="flex: 1;" autofocus placeholder="Customer ka naam ya phone search karein..."
                  value="${escHtml(state.khataPickerSearch || '')}" oninput="filterKhataCustomerList(this.value, ${hasActionableBill ? 'true' : 'false'})">
                <button type="button" class="btn-secondary" style="white-space: nowrap;" onclick="state.khataPickerShowNewForm = !state.khataPickerShowNewForm; renderApp();">
                  ${state.khataPickerShowNewForm ? '✖ Band Karein' : '➕ Naya Customer'}
                </button>
              </div>

              ${
                state.khataPickerShowNewForm
                  ? `<form onsubmit="submitQuickKhataCustomer(event)" data-submit-action="${hasActionableBill ? 'select_and_print' : 'select_only'}" style="background: #f0fdf4; border: 1px solid #86efac; border-radius: 8px; padding: 10px; display: flex; flex-direction: column; gap: 8px;">
                       <div style="font-size: 12px; font-weight: 800; color: #166534;">➕ Naya Khata Customer Banayein</div>
                       <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
                         <input class="form-control" name="full_name" required placeholder="Customer Name * (e.g. Ali Raza)">
                         <input class="form-control" name="phone" placeholder="Phone (Optional e.g. 0300...)">
                       </div>
                       <div style="display: flex; justify-content: flex-end; gap: 6px;">
                         <button type="submit" class="btn-primary">${hasActionableBill ? '✅ Save & Khata Print' : '✅ Save & Select'}</button>
                       </div>
                     </form>`
                  : ''
              }

              <div id="khata-picker-list-box" style="max-height: 330px; overflow-y: auto; border: 1px solid var(--border-color); border-radius: 8px;">
                ${renderKhataPickerListHtml(hasActionableBill)}
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn-secondary" onclick="${ctx.mode === 'receipt_order' ? "state.activeModal='receipt'; renderApp();" : 'closeModal()'}">${ctx.mode === 'receipt_order' ? '← Wapas Receipt Par' : 'Close'}</button>
            </div>
          </div>
        </div>
      `;
    }

    if (state.activeModal === 'new_customer_modal') {
      return `
        <div class="modal-overlay">
          <div class="modal-dialog">
            <div class="modal-header"><h3 class="modal-title">➕ Add Customer</h3><button class="modal-close-btn" onclick="closeModal()">×</button></div>
            <form onsubmit="submitNewCustomer(event)">
              <div class="modal-body" style="display: flex; flex-direction: column; gap: 10px;">
                <div><label class="form-label">Full Name</label><input class="form-control" name="full_name" required></div>
                <div><label class="form-label">Phone Number</label><input class="form-control" name="phone" required></div>
                <div><label class="form-label">Address</label><input class="form-control" name="address"></div>
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
                  <div><label class="form-label">Type</label><select class="form-control" name="customer_type"><option value="regular">Regular</option><option value="vip">VIP</option><option value="credit">Credit / Khata</option></select></div>
                  <div><label class="form-label">Opening Balance (PKR)</label><input type="number" step="0.01" min="0" class="form-control" name="opening_balance" value="0"></div>
                </div>
              </div>
              <div class="modal-footer"><button type="button" class="btn-secondary" onclick="closeModal()">Cancel</button><button type="submit" class="btn-primary">Save Customer</button></div>
            </form>
          </div>
        </div>
      `;
    }

    if (state.activeModal === 'pay_customer_modal') {
      const cust = state.khataLedgerCustomer || state.customers.find((c) => Number(c.id) === Number(state.activeCustomerForPay));
      const mode = state.khataActionType || 'add_credit';
      const lastPayTx = (state.khataLedgerTransactions || []).find((t) => t.type === 'payment_received')
        || (cust?.last_payment_at ? { amount: cust.last_payment_amount, created_at: cust.last_payment_at, previous_balance: cust.last_payment_prev_balance } : null);
      const isAdd = mode === 'add_credit';
      const isPay = mode === 'receive_payment';
      const titleIcon = isAdd ? '➕ Khata Mein Add Karein' : isPay ? '💵 Payment Jama / Wasool' : '➖ Khata Se Nikalna / Minus';
      const btnText = isAdd ? '➕ Add Amount (+)' : isPay ? '💵 Save Payment Jama (-)' : '➖ Nikalna / Minus (-)';

      return `
        <div class="modal-overlay">
          <div class="modal-dialog" style="max-width: 470px;">
            <div class="modal-header">
              <h3 class="modal-title">${titleIcon}: ${escHtml(cust?.full_name || '')}</h3>
              <button class="modal-close-btn" onclick="closeModal()">×</button>
            </div>
            <form onsubmit="submitCustomerKhataAction(event)">
              <div class="modal-body" style="display: flex; flex-direction: column; gap: 12px;">
                <input type="hidden" name="customer_id" value="${cust?.id}">
                <input type="hidden" name="action" value="${escHtml(mode)}">

                <div class="printer-option-pills">
                  <button type="button" class="printer-pill-btn ${isAdd ? 'active' : ''}" onclick="setKhataModalAction('add_credit')">➕ Add (+)</button>
                  <button type="button" class="printer-pill-btn ${isPay ? 'active' : ''}" onclick="setKhataModalAction('receive_payment')">💵 Jama (-)</button>
                  <button type="button" class="printer-pill-btn ${mode === 'deduct_balance' ? 'active' : ''}" onclick="setKhataModalAction('deduct_balance')">➖ Nikalna (-)</button>
                </div>

                <div style="background: #f8fafc; border: 1px solid var(--border-color); border-radius: 10px; padding: 10px 12px; display: flex; flex-direction: column; gap: 4px;">
                  <div style="display: flex; justify-content: space-between; font-size: 13px;">
                    <span>Abhi Khata Balance (Baqi):</span>
                    <strong style="color: ${Number(cust?.current_balance || 0) > 0 ? 'var(--danger)' : 'var(--success)'};">${formatPKR(cust?.current_balance || 0)}</strong>
                  </div>
                  ${
                    lastPayTx && lastPayTx.created_at
                      ? `<div style="font-size: 12px; color: #166534; background: #ecfdf5; padding: 6px 8px; border-radius: 6px; margin-top: 4px;">
                           <strong>Pehle Diya Tha:</strong> ${formatPKR(lastPayTx.amount || 0)}
                           • <span>${new Date(lastPayTx.created_at).toLocaleDateString()} ${new Date(lastPayTx.created_at).toLocaleTimeString()}</span>
                           ${lastPayTx.previous_balance !== undefined && lastPayTx.previous_balance !== null ? ` (Us waqt balance: ${formatPKR(lastPayTx.previous_balance)})` : ''}
                         </div>`
                      : `<div style="font-size: 11.5px; color: var(--text-muted);">Pehle koi payment history record nahi hai.</div>`
                  }
                </div>

                <div>
                  <label class="form-label">${isAdd ? 'Kitna Add Karna Hai (PKR)' : isPay ? 'Kitni Payment Jama Hui (PKR)' : 'Kitna Nikalna / Minus Karna Hai (PKR)'}</label>
                  <input type="number" step="0.01" min="0.01" class="form-control" name="amount" required autofocus oninput="updateKhataBalancePreview(this.value)" placeholder="Amount likhein...">
                  <div id="khata-live-preview-bal" style="margin-top: 5px; font-size: 12px; font-weight: 700; color: var(--primary);">
                    Pehle: ${formatPKR(cust?.current_balance || 0)} ➔ Ab Naya Balance: ${formatPKR(cust?.current_balance || 0)}
                  </div>
                </div>

                <div>
                  <label class="form-label">Detail / Note (Optional)</label>
                  <input class="form-control" name="notes" placeholder="${isAdd ? 'e.g. Zinger Deal / Extra bill...' : isPay ? 'e.g. Cash wasool...' : 'e.g. Ghalat entry nikali / wapas...'}">
                </div>
              </div>
              <div class="modal-footer" style="flex-wrap: wrap; gap: 8px;">
                <button type="button" class="btn-secondary" onclick="openCustomerLedgerModal(${cust?.id})">📜 Poori Detail Dekhein</button>
                <button type="button" class="btn-secondary" onclick="closeModal()">Cancel</button>
                <button type="submit" class="btn-primary">${btnText}</button>
              </div>
            </form>
          </div>
        </div>
      `;
    }

    if (state.activeModal === 'customer_ledger_modal') {
      const cust = state.khataLedgerCustomer || state.customers.find((c) => Number(c.id) === Number(state.activeCustomerForPay));
      const txs = state.khataLedgerTransactions || [];
      const lastPay = txs.find((t) => t.type === 'payment_received') || null;
      return `
        <div class="modal-overlay">
          <div class="modal-dialog" style="max-width: min(95vw, 820px);">
            <div class="modal-header">
              <h3 class="modal-title">📜 Khata Detail &amp; History — ${escHtml(cust?.full_name || '')} (${escHtml(cust?.phone || '')})</h3>
              <button class="modal-close-btn" onclick="closeModal()">×</button>
            </div>
            <div class="modal-body" style="max-height: 74vh; overflow-y: auto; display: flex; flex-direction: column; gap: 14px;">
              <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px;">
                <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 10px; padding: 10px;">
                  <div style="font-size: 11px; color: #991b1b;">Ab Baqi (Current Balance)</div>
                  <div style="font-size: 18px; font-weight: 800; color: #dc2626;">${formatPKR(cust?.current_balance || 0)}</div>
                </div>
                <div style="background: #fffbeb; border: 1px solid #fde68a; border-radius: 10px; padding: 10px;">
                  <div style="font-size: 11px; color: #92400e;">Kul Add (Total Udhar)</div>
                  <div style="font-size: 18px; font-weight: 800; color: #b45309;">${formatPKR(cust?.total_added || 0)}</div>
                </div>
                <div style="background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 10px; padding: 10px;">
                  <div style="font-size: 11px; color: #065f46;">Kul Jama (Total Paid)</div>
                  <div style="font-size: 18px; font-weight: 800; color: #059669;">${formatPKR(cust?.total_paid || 0)}</div>
                </div>
                <div style="background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 10px; padding: 10px;">
                  <div style="font-size: 11px; color: #334155;">Kul Nikala (Deducted)</div>
                  <div style="font-size: 18px; font-weight: 800; color: #475569;">${formatPKR(cust?.total_deducted || 0)}</div>
                </div>
              </div>

              ${
                lastPay
                  ? `<div style="background: #ecfdf5; border: 1px solid #86efac; border-radius: 10px; padding: 10px 12px; font-size: 12.5px; color: #14532d;">
                       <strong>💵 Pehle Kitna Diya Tha (Last Payment):</strong>
                       <strong style="font-size: 14px;">${formatPKR(lastPay.amount)}</strong>
                       | <strong>Date:</strong> ${new Date(lastPay.created_at).toLocaleDateString()}
                       | <strong>Time:</strong> ${new Date(lastPay.created_at).toLocaleTimeString()}
                       | <strong>Us Waqt Balance:</strong> ${formatPKR(lastPay.previous_balance)} ➔ ${formatPKR(lastPay.new_balance)}
                     </div>`
                  : `<div style="background: #f8fafc; border: 1px solid var(--border-color); border-radius: 10px; padding: 10px 12px; font-size: 12.5px; color: var(--text-muted);">
                       Abhi tak is customer ne koi payment jama nahi karayi.
                     </div>`
              }

              <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                <button type="button" class="btn-secondary" style="color: #b45309; border-color: #fcd34d;" onclick="openKhataActionModal(${cust?.id}, 'add_credit')">➕ Add Payment / Udhar</button>
                <button type="button" class="btn-secondary" style="color: #166534; border-color: #86efac;" onclick="openKhataActionModal(${cust?.id}, 'receive_payment')">💵 Payment Jama Karein</button>
                <button type="button" class="btn-secondary" style="color: #b91c1c; border-color: #fca5a5;" onclick="openKhataActionModal(${cust?.id}, 'deduct_balance')">➖ Nikalna / Minus</button>
                <button type="button" class="btn-primary" onclick="printCustomerKhataReceipt()">🖨️ Print Khata Parchi</button>
              </div>

              ${
                state.khataLedgerLoading
                  ? `<div style="padding: 20px; text-align: center; color: var(--text-muted);">Loading Khata history...</div>`
                  : `<div style="overflow-x: auto;">
                      <table class="data-table">
                        <thead>
                          <tr>
                            <th>Date &amp; Time</th>
                            <th>Type</th>
                            <th>Pehle Balance</th>
                            <th>Amount (+ / -)</th>
                            <th>Naya Balance</th>
                            <th>Note / Entry By</th>
                            <th>Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          ${
                            txs.length === 0
                              ? `<tr><td colspan="7" style="text-align: center; color: var(--text-muted); padding: 20px;">Is customer ka abhi koi Khata hisab darj nahi hai.</td></tr>`
                              : txs
                                  .map((tx) => {
                                    const dt = new Date(tx.created_at);
                                    const isCredit = tx.type === 'credit_add';
                                    const isPaid = tx.type === 'payment_received';
                                    const badge = isCredit
                                      ? `<span class="badge badge-warning">➕ Udhar Add</span>`
                                      : isPaid
                                        ? `<span class="badge badge-success">💵 Payment Jama</span>`
                                        : `<span class="badge badge-danger">➖ Nikala / Minus</span>`;
                                    return `
                                      <tr>
                                        <td style="font-size: 11.5px; white-space: nowrap;">
                                          <strong>${dt.toLocaleDateString()}</strong><br>
                                          <span style="color: var(--text-muted);">${dt.toLocaleTimeString()}</span>
                                        </td>
                                        <td>${badge}</td>
                                        <td style="font-size: 12px;">${formatPKR(tx.previous_balance)}</td>
                                        <td style="font-weight: 800; color: ${isCredit ? '#b45309' : '#059669'};">${isCredit ? '+' : '-'}${formatPKR(tx.amount)}</td>
                                        <td style="font-weight: 700;">${formatPKR(tx.new_balance)}</td>
                                        <td style="font-size: 11.5px;">
                                          ${escHtml(tx.notes || '-')}<br>
                                          <span style="color: var(--text-muted); font-size: 10.5px;">By: ${escHtml(tx.created_by_name || 'Staff')}</span>
                                        </td>
                                        <td>
                                          <button type="button" class="btn-secondary" style="padding: 3px 8px; font-size: 11px; color: #dc2626;" onclick="deleteKhataTransaction(${cust?.id}, ${tx.id})" title="Yeh entry wapas nikal dein">↩️ Nikalein</button>
                                        </td>
                                      </tr>
                                    `;
                                  })
                                  .join('')
                          }
                        </tbody>
                      </table>
                    </div>`
              }
            </div>
            <div class="modal-footer">
              <button type="button" class="btn-secondary" onclick="closeModal()">Close</button>
            </div>
          </div>
        </div>
      `;
    }

    if (state.activeModal === 'pay_salary_modal') {
      const emp = state.staffLedgerEmployee || state.staff.find((e) => Number(e.id) === Number(state.activeEmployeeForPay));
      const mode = state.staffActionType || 'add_amount';
      const curBal = Number(emp?.remaining_balance ?? emp?.salary ?? 0);
      const lastTx = (state.staffLedgerTransactions || [])[0] || (emp?.last_activity_at ? { amount: emp.last_activity_amount, type: emp.last_activity_type, created_at: emp.last_activity_at, previous_balance: emp.last_activity_prev_balance } : null);
      const isAdd = mode === 'add_amount';
      const isPay = mode === 'pay_jama' || mode === 'advance';
      const titleIcon = isAdd ? '➕ Staff Paise Add (Bonus/Overtime)' : mode === 'advance' ? '💳 Staff Advance' : isPay ? '💵 Staff Jama / Salary Pay' : '➖ Staff Se Nikalna / Katoti';
      const btnText = isAdd ? '➕ Add Amount (+)' : mode === 'advance' ? '💳 Save Advance (-)' : isPay ? '💵 Confirm Jama / Pay (-)' : '➖ Nikalna / Minus (-)';

      return `
        <div class="modal-overlay">
          <div class="modal-dialog" style="max-width: 490px;">
            <div class="modal-header">
              <h3 class="modal-title">${titleIcon}: ${escHtml(emp?.full_name || '')}</h3>
              <button class="modal-close-btn" onclick="closeModal()">×</button>
            </div>
            <form onsubmit="submitStaffLedgerAction(event)">
              <div class="modal-body" style="display: flex; flex-direction: column; gap: 12px;">
                <input type="hidden" name="employee_id" value="${emp?.id}">
                <input type="hidden" name="action" value="${escHtml(mode)}">
                <div class="printer-option-pills">
                  <button type="button" class="printer-pill-btn ${isAdd ? 'active' : ''}" onclick="setStaffModalAction('add_amount')">➕ Add (+)</button>
                  <button type="button" class="printer-pill-btn ${mode === 'pay_jama' ? 'active' : ''}" onclick="setStaffModalAction('pay_jama')">💵 Jama (-)</button>
                  <button type="button" class="printer-pill-btn ${mode === 'advance' ? 'active' : ''}" onclick="setStaffModalAction('advance')">💳 Advance (-)</button>
                  <button type="button" class="printer-pill-btn ${mode === 'deduct_amount' ? 'active' : ''}" onclick="setStaffModalAction('deduct_amount')">➖ Nikalna (-)</button>
                </div>
                <div style="background: #f8fafc; border: 1px solid var(--border-color); border-radius: 10px; padding: 10px 12px;">
                  <div style="display: flex; justify-content: space-between; font-size: 13px;">
                    <span>Abhi Staff Baqi Payable:</span>
                    <strong style="color: ${curBal > 0 ? 'var(--success)' : '#475569'};">${formatPKR(curBal)}</strong>
                  </div>
                  ${
                    lastTx && lastTx.created_at
                      ? `<div style="font-size: 12px; color: #166534; background: #ecfdf5; padding: 6px 8px; border-radius: 6px; margin-top: 6px;">
                           <strong>Pehle Liya / Diya:</strong> ${formatPKR(lastTx.amount || 0)} (${escHtml(lastTx.type || '')}) • ${new Date(lastTx.created_at).toLocaleDateString()} ${new Date(lastTx.created_at).toLocaleTimeString()}
                         </div>`
                      : `<div style="font-size: 11.5px; color: var(--text-muted); margin-top: 4px;">Pehle koi payroll/hisab entry nahi hai.</div>`
                  }
                </div>
                <div style="display: grid; grid-template-columns: 1.3fr 1fr; gap: 10px;">
                  <div>
                    <label class="form-label">${isAdd ? 'Kitne Paise Add Karne Hain (PKR)' : isPay ? 'Kitne Diye / Jama (PKR)' : 'Kitne Nikalne / Katoti (PKR)'}</label>
                    <input type="number" step="0.01" min="0.01" class="form-control" name="amount" required autofocus oninput="updateStaffBalancePreview(this.value)" placeholder="Amount...">
                  </div>
                  <div>
                    <label class="form-label">Method</label>
                    <select class="form-control" name="payment_method"><option value="cash">Cash</option><option value="bank_transfer">Bank Transfer</option></select>
                  </div>
                </div>
                <div id="staff-live-preview-bal" style="font-size: 12px; font-weight: 700; color: var(--primary);">
                  Pehle Baqi: ${formatPKR(curBal)} ➔ Ab Naya Baqi: ${formatPKR(curBal)}
                </div>
                <div><label class="form-label">Detail / Wajah (Optional)</label><input class="form-control" name="notes" placeholder="e.g. Cash Advance / Overtime / Fine / Salary Paid..."></div>
              </div>
              <div class="modal-footer" style="flex-wrap: wrap; gap: 8px;">
                <button type="button" class="btn-secondary" onclick="openStaffLedgerModal(${emp?.id})">📜 Poori Detail</button>
                <button type="button" class="btn-secondary" onclick="closeModal()">Cancel</button>
                <button type="submit" class="btn-primary">${btnText}</button>
              </div>
            </form>
          </div>
        </div>
      `;
    }

    if (state.activeModal === 'staff_ledger_modal') {
      const emp = state.staffLedgerEmployee || state.staff.find((e) => Number(e.id) === Number(state.activeEmployeeForPay));
      return renderPartyLedgerDetailModalHtml({
        title: `📜 Staff Hisab &amp; Date/Time Record — ${escHtml(emp?.full_name || '')}`,
        balanceLabel: 'Ab Baqi Payable',
        balanceValue: Number(emp?.remaining_balance ?? emp?.salary ?? 0),
        addedLabel: 'Kul Add / Bonus',
        addedValue: emp?.total_added || 0,
        paidLabel: 'Kul Paid / Advance',
        paidValue: emp?.total_paid || 0,
        deductedLabel: 'Kul Nikala / Katoti',
        deductedValue: emp?.total_deducted || 0,
        actionsHtml: `
          <button type="button" class="btn-secondary" style="color: #b45309; border-color: #fcd34d;" onclick="openStaffActionModal(${emp?.id}, 'add_amount')">➕ Paise Add</button>
          <button type="button" class="btn-secondary" style="color: #166534; border-color: #86efac;" onclick="openStaffActionModal(${emp?.id}, 'pay_jama')">💵 Jama / Pay</button>
          <button type="button" class="btn-secondary" style="color: #1d4ed8; border-color: #93c5fd;" onclick="openStaffActionModal(${emp?.id}, 'advance')">💳 Advance</button>
          <button type="button" class="btn-secondary" style="color: #b91c1c; border-color: #fca5a5;" onclick="openStaffActionModal(${emp?.id}, 'deduct_amount')">➖ Nikalna</button>
          <button type="button" class="btn-primary" onclick="printStaffLedgerReceipt()">🖨️ Print Parchi</button>
        `,
        loading: state.staffLedgerLoading,
        txs: state.staffLedgerTransactions || [],
        emptyMsg: 'Is staff member ka abhi koi transaction record nahi hai.',
        noteColHeader: 'Note / Entry By',
        plusTypes: ['add_amount', 'bonus'],
        badgeForTx: (tx) => tx.type === 'add_amount' || tx.type === 'bonus' ? '<span class="badge badge-warning">➕ Add/Bonus</span>' : tx.type === 'advance' ? '<span class="badge badge-info">💳 Advance</span>' : tx.type === 'deduct_amount' ? '<span class="badge badge-danger">➖ Nikala</span>' : '<span class="badge badge-success">💵 Paid/Jama</span>',
        deleteFnName: 'deleteStaffLedgerTx',
        entityId: emp?.id,
      });
    }

    if (window.InventoryStudio && typeof window.InventoryStudio.renderModals === 'function') {
      const invCtx = window._invCtx || {
        state, api, escHtml, formatPKR, t, renderApp, loadRouteData, refreshCatalogData, compressImageFile, getLocalTodayStr,
      };
      const invModalHtml = window.InventoryStudio.renderModals(invCtx);
      if (invModalHtml) return invModalHtml;
    }

    if (state.activeModal === 'install_app_modal') {
      return renderInstallAppModalHtml();
    }

    return '';
  }

  window.triggerAppInstall = async function () {
    const promptEvt = state.deferredInstallPrompt;
    if (!promptEvt) {
      state.activeModal = 'install_app_modal';
      renderApp();
      return;
    }
    promptEvt.prompt();
    try {
      await promptEvt.userChoice;
    } catch (e) {}
    state.deferredInstallPrompt = null;
    state.activeModal = null;
    renderApp();
  };

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredInstallPrompt = e;
    renderApp();
  });

  window.addEventListener('appinstalled', () => {
    state.deferredInstallPrompt = null;
    renderApp();
  });

  document.addEventListener('input', () => {
    if (state.token && state.user && state.sessionRestoredReady) {
      setTimeout(() => scheduleWorkspaceSnapshot(), 0);
    }
  });

  document.addEventListener('change', () => {
    if (state.token && state.user && state.sessionRestoredReady) {
      setTimeout(() => scheduleWorkspaceSnapshot(), 0);
    }
  });

  document.addEventListener('focusout', () => {
    if (pendingSyncRerender) {
      setTimeout(() => {
        if (pendingSyncRerender && !isUserEditingField()) {
          renderAppSafely();
        }
      }, 80);
    }
  });

  window.addEventListener('pagehide', () => {
    syncRemoteWorkspaceSnapshot(true);
  });

  window.addEventListener('beforeunload', () => {
    syncRemoteWorkspaceSnapshot(true);
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      syncRemoteWorkspaceSnapshot(true);
    }
  });

  document.addEventListener('DOMContentLoaded', () => {
    loadInitialData();
  });
})();
