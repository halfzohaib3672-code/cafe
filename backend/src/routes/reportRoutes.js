import express from 'express';
import db from '../database/dbStore.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { toLocalDateStr } from '../utils/syncBus.js';
import { calculateRecipeCostAnalytics } from '../inventory/inventoryService.js';

const router = express.Router();

function calculateOrdersRealCOGS(orders = []) {
  const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const orderStockCost = new Map();
  for (const m of db.data.stock_movements || []) {
    if (m.movement_type === 'order_deduction' && m.reference_id) {
      const oid = Number(m.reference_id);
      orderStockCost.set(oid, (orderStockCost.get(oid) || 0) + Math.abs(Number(m.total_cost || 0)));
    }
  }

  let totalCogs = 0;
  for (const o of orders) {
    if (o.order_status === 'cancelled' || o.payment_status === 'refunded') continue;
    const deductedCost = orderStockCost.get(Number(o.id)) || 0;
    if (deductedCost > 0) {
      totalCogs += deductedCost;
      continue;
    }
    for (const it of o.items || []) {
      const qty = Math.max(0, Number(it.quantity || 0));
      if (!qty) continue;
      const prod = it.product_id ? db.getProductById(it.product_id) : null;
      let unitCost = 0;
      if (prod) {
        const recAnalytics = calculateRecipeCostAnalytics(db, prod, it.size || null);
        if (recAnalytics && Number(recAnalytics.ingredient_cost) > 0) {
          unitCost = Number(recAnalytics.ingredient_cost);
        } else {
          const sz = it.size && Array.isArray(db.data.product_sizes)
            ? db.data.product_sizes.find((s) => s.product_id === prod.id && s.size_name.toLowerCase() === String(it.size).toLowerCase())
            : null;
          if (sz && Number(sz.cost_price) > 0) {
            unitCost = Number(sz.cost_price);
          } else if (Number(prod.cost_price) > 0) {
            unitCost = Number(prod.cost_price);
          }
        }
      }
      totalCogs += unitCost * qty;
    }
  }
  return round2(totalCogs);
}

function normalizePeriodParams(query = {}) {
  const today = toLocalDateStr();
  const mode = ['day', 'month', 'range', 'all'].includes(query.mode) ? query.mode : (query.month ? 'month' : 'day');
  const date = query.date && /^\d{4}-\d{2}-\d{2}$/.test(query.date) ? query.date : today;
  const month = query.month && /^\d{4}-\d{2}$/.test(query.month) ? query.month : today.slice(0, 7);
  const from = query.from && /^\d{4}-\d{2}-\d{2}$/.test(query.from) ? query.from : `${today.slice(0, 7)}-01`;
  const to = query.to && /^\d{4}-\d{2}-\d{2}$/.test(query.to) ? query.to : today;
  return { mode, date, month, from, to };
}

function matchesPeriod(rawDateOrTs, period) {
  if (!period || period.mode === 'all') return true;
  const dStr = toLocalDateStr(rawDateOrTs);
  if (!dStr) return false;
  if (period.mode === 'day') return dStr === period.date;
  if (period.mode === 'month') return dStr.startsWith(period.month);
  if (period.mode === 'range') {
    const start = period.from <= period.to ? period.from : period.to;
    const end = period.from <= period.to ? period.to : period.from;
    return dStr >= start && dStr <= end;
  }
  return true;
}

function summarizeDailyActivity(targetQuery = {}) {
  const period =
    typeof targetQuery === 'string'
      ? normalizePeriodParams({ mode: 'day', date: targetQuery })
      : normalizePeriodParams(targetQuery);
  const periodLabel = period.mode === 'month' ? period.month : period.mode === 'all' ? 'All Records' : period.mode === 'range' ? `${period.from} to ${period.to}` : period.date;
  const dayOrders = db.data.orders.filter((o) => matchesPeriod(o.created_at, period));
  const cancelledOrders = dayOrders.filter((o) => o.order_status === 'cancelled' || o.payment_status === 'refunded');
  const activeOrders = dayOrders.filter((o) => o.order_status !== 'cancelled' && o.payment_status !== 'refunded');

  const deliveryOrders = activeOrders.filter((o) => o.order_type === 'delivery');
  const dineInOrders = activeOrders.filter((o) => o.order_type === 'dine_in');
  const takeawayOrders = activeOrders.filter((o) => o.order_type === 'takeaway');

  const sumTotal = (arr) => Math.round(arr.reduce((s, o) => s + (Number(o.grand_total) || 0), 0) * 100) / 100;
  const deliveryChargesTotal = Math.round(deliveryOrders.reduce((s, o) => s + (Number(o.delivery_charges) || 0), 0) * 100) / 100;
  const dineInGuestsCount = dineInOrders.reduce((s, o) => s + Math.max(1, parseInt(o.guest_count, 10) || 1), 0);

  const tables = db.data.tables || [];
  const tableMap = new Map();
  for (const tb of tables) {
    tableMap.set(tb.table_number, {
      table_id: tb.id,
      table_number: tb.table_number,
      capacity: tb.capacity,
      live_status: tb.status,
      orders_count: 0,
      guests_count: 0,
      total_sales: 0,
    });
  }
  for (const o of dineInOrders) {
    const tKey = o.table_number || 'Counter / Walk-in Table';
    if (!tableMap.has(tKey)) {
      tableMap.set(tKey, {
        table_id: o.table_id || null,
        table_number: tKey,
        capacity: 0,
        live_status: 'available',
        orders_count: 0,
        guests_count: 0,
        total_sales: 0,
      });
    }
    const row = tableMap.get(tKey);
    row.orders_count += 1;
    row.guests_count += Math.max(1, parseInt(o.guest_count, 10) || 1);
    row.total_sales = Math.round((row.total_sales + (Number(o.grand_total) || 0)) * 100) / 100;
  }

  const tableBreakdown = Array.from(tableMap.values());
  const uniqueTablesUsed = tableBreakdown.filter((t) => t.orders_count > 0).length;

  // Payment method collection breakdown (excludes cancelled/refunded orders)
  const paymentBreakdown = {
    cash: { count: 0, amount: 0 },
    jazzcash: { count: 0, amount: 0 },
    easypaisa: { count: 0, amount: 0 },
    card: { count: 0, amount: 0 },
    online: { count: 0, amount: 0 },
    online_total: { count: 0, amount: 0 },
    credit: { count: 0, amount: 0 },
    total_collected: 0,
  };
  const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  for (const o of activeOrders) {
    const pm = String(o.payment_method || 'cash').trim().toLowerCase();
    const grand = Number(o.grand_total) || 0;
    const paidRaw =
      o.amount_paid !== undefined && o.amount_paid !== null
        ? Number(o.amount_paid) - Number(o.change_amount || 0)
        : (pm === 'credit' ? 0 : grand);
    const collected = Math.min(grand, Math.max(0, Number.isFinite(paidRaw) ? paidRaw : 0));

    if (pm === 'cash') {
      paymentBreakdown.cash.count += 1;
      paymentBreakdown.cash.amount = round2(paymentBreakdown.cash.amount + collected);
    } else if (pm === 'jazzcash') {
      paymentBreakdown.jazzcash.count += 1;
      paymentBreakdown.jazzcash.amount = round2(paymentBreakdown.jazzcash.amount + collected);
    } else if (pm === 'easypaisa') {
      paymentBreakdown.easypaisa.count += 1;
      paymentBreakdown.easypaisa.amount = round2(paymentBreakdown.easypaisa.amount + collected);
    } else if (pm === 'card') {
      paymentBreakdown.card.count += 1;
      paymentBreakdown.card.amount = round2(paymentBreakdown.card.amount + collected);
    } else if (pm === 'online') {
      paymentBreakdown.online.count += 1;
      paymentBreakdown.online.amount = round2(paymentBreakdown.online.amount + collected);
    } else if (pm === 'credit') {
      const rem = o.remaining_balance !== undefined && o.remaining_balance !== null ? Number(o.remaining_balance) : Math.max(0, grand - collected);
      paymentBreakdown.credit.count += 1;
      paymentBreakdown.credit.amount = round2(paymentBreakdown.credit.amount + rem);
    } else {
      paymentBreakdown.online.count += 1;
      paymentBreakdown.online.amount = round2(paymentBreakdown.online.amount + collected);
    }
  }
  paymentBreakdown.online_total = {
    count: paymentBreakdown.jazzcash.count + paymentBreakdown.easypaisa.count + paymentBreakdown.card.count + paymentBreakdown.online.count,
    amount: round2(
      paymentBreakdown.jazzcash.amount +
      paymentBreakdown.easypaisa.amount +
      paymentBreakdown.card.amount +
      paymentBreakdown.online.amount
    ),
  };
  paymentBreakdown.total_collected = round2(paymentBreakdown.cash.amount + paymentBreakdown.online_total.amount);

  return {
    date: periodLabel,
    period,
    payment_breakdown: paymentBreakdown,
    delivery: {
      orders_count: deliveryOrders.length,
      total_sales: sumTotal(deliveryOrders),
      delivery_charges_total: deliveryChargesTotal,
      orders: deliveryOrders,
    },
    dine_in: {
      orders_count: dineInOrders.length,
      guests_count: dineInGuestsCount,
      unique_tables_count: uniqueTablesUsed,
      total_sales: sumTotal(dineInOrders),
      table_breakdown: tableBreakdown,
      orders: dineInOrders,
    },
    takeaway: {
      orders_count: takeawayOrders.length,
      total_sales: sumTotal(takeawayOrders),
      orders: takeawayOrders,
    },
    tables_summary: {
      total: tables.length,
      occupied: tables.filter((t) => t.status === 'occupied').length,
      available: tables.filter((t) => t.status === 'available').length,
      reserved: tables.filter((t) => t.status === 'reserved').length,
    },
    overall: {
      orders_count: activeOrders.length,
      total_sales: sumTotal(activeOrders),
      cancelled_count: cancelledOrders.length,
    },
  };
}

// GET /api/reports/daily-activity?date=YYYY-MM-DD&mode=day|month|all&month=YYYY-MM
router.get('/daily-activity', requireAuth, (req, res) => {
  const summary = summarizeDailyActivity(req.query);
  return res.json({ success: true, activity: summary });
});

// GET /api/reports/period-records (Complete Date / Month / Range Audit Explorer)
router.get('/period-records', requireAuth, requireRole(['admin', 'manager', 'accountant']), (req, res) => {
  const period = normalizePeriodParams(req.query);
  const daily = summarizeDailyActivity(period);

  const empMap = new Map((db.data.employees || []).map((e) => [e.id, e]));
  const supMap = new Map((db.data.suppliers || []).map((s) => [s.id, s]));
  const ingMap = new Map((db.data.ingredients || []).map((i) => [i.id, i]));

  const purchases = (db.data.purchases || [])
    .filter((p) => matchesPeriod(p.purchase_date || p.created_at, period))
    .map((p) => ({
      ...p,
      supplier_name: p.supplier_name || supMap.get(p.supplier_id)?.name || 'Supplier',
      items_summary: (p.items || [])
        .map((it) => {
          const ing = ingMap.get(Number(it.ingredient_id));
          return `${it.quantity} ${ing?.unit || ''} ${ing?.name || 'Item #' + it.ingredient_id}`.trim();
        })
        .join(', '),
    }));

  const supplierPayments = (db.data.supplier_payments || [])
    .filter((sp) => matchesPeriod(sp.payment_date || sp.created_at, period))
    .map((sp) => ({
      ...sp,
      supplier_name: sp.supplier_name || supMap.get(sp.supplier_id)?.name || 'Supplier',
    }));

  const stockMovements = (db.data.stock_movements || [])
    .filter((m) => matchesPeriod(m.created_at, period))
    .map((m) => ({
      ...m,
      unit: ingMap.get(Number(m.ingredient_id))?.unit || '',
    }));

  const salaryPayments = (db.data.salary_payments || [])
    .filter((sp) => matchesPeriod(sp.payment_date || sp.created_at, period))
    .map((sp) => {
      const emp = empMap.get(Number(sp.employee_id));
      return {
        ...sp,
        employee_name: emp?.full_name || `Staff #${sp.employee_id}`,
        job_title: emp?.job_title || '',
      };
    });

  const salaryRecords = (db.data.salary_records || [])
    .filter((sr) => (period.mode === 'month' ? sr.month === period.month : period.mode === 'day' ? sr.month === period.date.slice(0, 7) : true))
    .map((sr) => {
      const emp = empMap.get(Number(sr.employee_id));
      return {
        ...sr,
        employee_name: emp?.full_name || `Staff #${sr.employee_id}`,
        job_title: emp?.job_title || '',
      };
    });

  const attendance = (db.data.attendance || [])
    .filter((a) => matchesPeriod(a.date || a.created_at, period))
    .map((a) => {
      const emp = empMap.get(Number(a.employee_id));
      return {
        ...a,
        employee_name: emp?.full_name || `Staff #${a.employee_id}`,
        job_title: emp?.job_title || '',
      };
    });

  const expenses = (db.data.expenses || []).filter((e) => matchesPeriod(e.expense_date || e.created_at, period));
  const cashSessions = (db.data.cash_sessions || []).filter((cs) => matchesPeriod(cs.opened_at, period));

  const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const totalRevenue = round2(daily.overall.total_sales);
  const purchasesTotal = round2(purchases.reduce((s, p) => s + (Number(p.total_amount) || 0), 0));
  const purchasesPaid = round2(purchases.reduce((s, p) => s + (Number(p.paid_amount) || 0), 0));
  const purchasesDue = round2(purchases.reduce((s, p) => s + (Number(p.remaining_balance) || 0), 0));
  const supplierPaymentsTotal = round2(supplierPayments.reduce((s, sp) => s + (Number(sp.amount) || 0), 0));
  const expensesTotal = round2(expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0));
  const salaryPaymentsTotal = round2(salaryPayments.reduce((s, sp) => s + (Number(sp.amount) || 0), 0));

  const ordersAll = [...daily.delivery.orders, ...daily.dine_in.orders, ...daily.takeaway.orders].sort(
    (a, b) => new Date(b.created_at) - new Date(a.created_at)
  );
  const cogs = calculateOrdersRealCOGS(ordersAll);
  const grossProfit = round2(totalRevenue - cogs);
  const netProfit = round2(grossProfit - expensesTotal - salaryPaymentsTotal);
  const netCashFlow = round2(totalRevenue - purchasesPaid - supplierPaymentsTotal - expensesTotal - salaryPaymentsTotal);

  return res.json({
    success: true,
    filter: {
      ...period,
      label: daily.date,
    },
    summary: {
      total_revenue: totalRevenue,
      orders_count: daily.overall.orders_count,
      delivery_count: daily.delivery.orders_count,
      delivery_sales: daily.delivery.total_sales,
      dine_in_orders: daily.dine_in.orders_count,
      dine_in_guests: daily.dine_in.guests_count,
      dine_in_sales: daily.dine_in.total_sales,
      takeaway_count: daily.takeaway.orders_count,
      takeaway_sales: daily.takeaway.total_sales,
      cancelled_count: daily.overall.cancelled_count,
      purchases_count: purchases.length,
      purchases_total: purchasesTotal,
      purchases_paid: purchasesPaid,
      purchases_due: purchasesDue,
      supplier_payments_count: supplierPayments.length,
      supplier_payments_total: supplierPaymentsTotal,
      stock_movements_count: stockMovements.length,
      salary_payments_count: salaryPayments.length,
      salary_payments_total: salaryPaymentsTotal,
      attendance_count: attendance.length,
      expenses_count: expenses.length,
      expenses_total: expensesTotal,
      cogs,
      gross_profit: grossProfit,
      net_profit: netProfit,
      net_cash_flow: netCashFlow,
    },
    records: {
      orders: ordersAll,
      purchases,
      supplier_payments: supplierPayments,
      stock_movements: stockMovements,
      salary_payments: salaryPayments,
      salary_records: salaryRecords,
      attendance,
      expenses,
      cash_sessions: cashSessions,
    },
  });
});

// GET /api/reports/dashboard
router.get('/dashboard', requireAuth, requireRole(['admin', 'manager', 'accountant']), (req, res) => {
  const today = toLocalDateStr();
  const daily = summarizeDailyActivity(today);

  // Today Orders & Sales
  const todaySales = daily.overall.total_sales;

  // Today Purchases
  const todayPurchases = db.data.purchases
    .filter((p) => toLocalDateStr(p.purchase_date || p.created_at) === today)
    .reduce((sum, p) => sum + Number(p.total_amount), 0);

  // Today Expenses & Salaries
  const todayExpenses = db.data.expenses
    .filter((e) => toLocalDateStr(e.expense_date || e.created_at) === today)
    .reduce((sum, e) => sum + Number(e.amount), 0);
  const todaySalaries = (db.data.salary_payments || [])
    .filter((sp) => toLocalDateStr(sp.payment_date || sp.created_at) === today)
    .reduce((sum, sp) => sum + Number(sp.amount || 0), 0);

  // Real Cost of Goods Sold (from stock deductions, configured recipes, or product cost_price)
  const todayActiveOrders = [...daily.delivery.orders, ...daily.dine_in.orders, ...daily.takeaway.orders];
  const todayCOGS = calculateOrdersRealCOGS(todayActiveOrders);
  const todayGrossProfit = Math.round((todaySales - todayCOGS) * 100) / 100;
  const todayNetProfit = Math.round((todayGrossProfit - todayExpenses - todaySalaries) * 100) / 100;

  // Counts & Stock
  const totalCustomers = db.data.customers.length;
  const totalProducts = db.data.products.length;
  const lowStockCount = db.data.ingredients.filter((i) => i.current_stock <= i.min_stock_level).length;
  const totalStockValue = db.data.ingredients.reduce((sum, i) => sum + i.current_stock * i.cost_per_unit, 0);

  // Supplier & Customer Balances
  const supplierPendingTotal = db.data.suppliers.reduce((sum, s) => sum + Number(s.current_balance), 0);
  const customerCreditTotal = db.data.customers.reduce((sum, c) => sum + Number(c.current_balance), 0);

  // Active Cash Session
  const activeSession = db.getActiveCashSession();

  // Monthly Sales & Expense Chart Data (computed from actual DB records for last 6 calendar months)
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const nowDate = new Date();
  const monthlyData = [];
  for (let offset = 5; offset >= 0; offset--) {
    const dt = new Date(nowDate.getFullYear(), nowDate.getMonth() - offset, 1);
    const ym = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    const mSales = (db.data.orders || [])
      .filter((o) => o.order_status !== 'cancelled' && o.payment_status !== 'refunded' && toLocalDateStr(o.created_at).startsWith(ym))
      .reduce((sum, o) => sum + (Number(o.grand_total) || 0), 0);
    const mExp = (db.data.expenses || [])
      .filter((e) => toLocalDateStr(e.expense_date || e.created_at).startsWith(ym))
      .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    const mSal = (db.data.salary_payments || [])
      .filter((sp) => toLocalDateStr(sp.payment_date || sp.created_at).startsWith(ym))
      .reduce((sum, sp) => sum + (Number(sp.amount) || 0), 0);
    monthlyData.push({
      month: monthNames[dt.getMonth()],
      ym,
      sales: Math.round(mSales),
      expenses: Math.round(mExp + mSal),
    });
  }

  return res.json({
    success: true,
    data: {
      today: {
        sales: todaySales,
        orders_count: daily.overall.orders_count,
        delivery_orders_count: daily.delivery.orders_count,
        delivery_sales: daily.delivery.total_sales,
        dine_in_orders_count: daily.dine_in.orders_count,
        dine_in_guests_count: daily.dine_in.guests_count,
        dine_in_sales: daily.dine_in.total_sales,
        takeaway_orders_count: daily.takeaway.orders_count,
        purchases: todayPurchases,
        expenses: todayExpenses,
        gross_profit: todayGrossProfit,
        net_profit: todayNetProfit,
        payment_breakdown: daily.payment_breakdown,
      },
      counts: {
        customers: totalCustomers,
        products: totalProducts,
        low_stock: lowStockCount,
        stock_value: Math.round(totalStockValue),
        supplier_pending: supplierPendingTotal,
        customer_credit: customerCreditTotal,
        cash_balance: activeSession ? activeSession.expected_cash : 0,
      },
      day_session: db.ensureBusinessDayActive(),
      recent_orders: [...daily.delivery.orders, ...daily.dine_in.orders, ...daily.takeaway.orders]
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        .slice(0, 8),
      monthly_chart: monthlyData,
    },
  });
});

// GET /api/reports/day/current (Daily Start/Close Status & Separate Per-Day Ledger History)
router.get('/day/current', requireAuth, (req, res) => {
  return res.json({ success: true, ...db.getDayOverview() });
});

// POST /api/reports/day/start (Explicitly Start / Open Today's Fresh Day Book)
router.post('/day/start', requireAuth, requireRole(['admin', 'manager', 'cashier']), (req, res) => {
  const { opening_cash = 0, notes = '' } = req.body || {};
  const day = db.startBusinessDay({
    openingCash: Number(opening_cash) || 0,
    notes,
    user: req.user,
  });
  db.logAudit(req.user.id, 'DAY_START', 'DayBook', `Started business day ${day.business_date} (Opening Cash: Rs. ${day.opening_cash})`);
  return res.json({ success: true, message: 'Aaj ka din shuru ho gaya', ...db.getDayOverview(), day });
});

// POST /api/reports/day/close (Din Khatam — Freeze Today Summary, Close Shift, Archive KDS & Reset Tables)
router.post('/day/close', requireAuth, requireRole(['admin', 'manager', 'cashier']), (req, res) => {
  const { closing_cash, notes = '' } = req.body || {};
  const closedDay = db.closeBusinessDay({
    closingCash: closing_cash !== undefined && closing_cash !== '' ? Number(closing_cash) : null,
    notes,
    user: req.user,
  });
  db.logAudit(req.user.id, 'DAY_CLOSE', 'DayBook', `Closed business day ${closedDay.business_date} (Sales: Rs. ${closedDay.metrics?.total_sales || 0})`);
  return res.json({ success: true, message: 'Aaj ka din khatam aur save ho gaya', ...db.getDayOverview(), day: closedDay });
});

// POST /api/reports/day/reopen (Reopen Today's Closed Business Day)
router.post('/day/reopen', requireAuth, requireRole(['admin', 'manager']), (req, res) => {
  const day = db.reopenBusinessDay(req.user);
  db.logAudit(req.user.id, 'DAY_REOPEN', 'DayBook', `Reopened business day ${day.business_date}`);
  return res.json({ success: true, message: 'Aaj ka din dubara open ho gaya', ...db.getDayOverview(), day });
});

// GET /api/reports/profit-loss
router.get('/profit-loss', requireAuth, requireRole(['admin', 'manager', 'accountant']), (req, res) => {
  const currentMonth = new Date().toISOString().slice(0, 7);
  const activeOrders = (db.data.orders || []).filter(
    (o) => o.order_status !== 'cancelled' && o.payment_status !== 'refunded'
  );
  const totalRevenue = Math.round(activeOrders.reduce((sum, o) => sum + (Number(o.grand_total) || 0), 0) * 100) / 100;
  const totalCOGS = calculateOrdersRealCOGS(activeOrders);
  const grossProfit = Math.round((totalRevenue - totalCOGS) * 100) / 100;

  const totalExpenses = db.data.expenses.reduce((sum, e) => sum + Number(e.amount), 0);
  const totalSalaries = db.data.salary_payments.reduce((sum, s) => sum + Number(s.amount), 0);
  const totalOperatingCosts = totalExpenses + totalSalaries;
  const netProfit = Math.round((grossProfit - totalOperatingCosts) * 100) / 100;

  return res.json({
    success: true,
    statement: {
      period: currentMonth,
      total_revenue: totalRevenue,
      cogs: totalCOGS,
      gross_profit: grossProfit,
      gross_margin_percent: totalRevenue > 0 ? Math.round((grossProfit / totalRevenue) * 100) : 0,
      operating_expenses: {
        general_expenses: totalExpenses,
        employee_salaries: totalSalaries,
        total: totalOperatingCosts,
      },
      net_profit: netProfit,
      net_margin_percent: totalRevenue > 0 ? Math.round((netProfit / totalRevenue) * 100) : 0,
    },
  });
});

export default router;
