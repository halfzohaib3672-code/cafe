import express from 'express';
import db from '../database/dbStore.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { toLocalDateStr } from '../utils/syncBus.js';
import { buildReceiptData } from '../printing/receiptBuilder.js';

const router = express.Router();

// POST /api/pos/orders (Create order, deduct recipes & deal components, dispatch KDS ticket)
router.post('/orders', requireAuth, requireRole(['admin', 'manager', 'cashier']), (req, res) => {
  const { items, order_type, table_id, guest_count, customer_id, customer_name, customer_phone, delivery_address, delivery_charges, payment_method, amount_paid, discount, idempotency_key, event_id } = req.body;
  const reqIdemKey = idempotency_key || event_id || null;
  if (reqIdemKey) {
    const existingOrder = (db.data.orders || []).find((o) => o.idempotency_key && o.idempotency_key === reqIdemKey);
    if (existingOrder) {
      return res.status(200).json({
        success: true,
        idempotent_replay: true,
        message: 'Duplicate order event skipped safely (already processed)',
        order: existingOrder,
      });
    }
  }

  if (!items || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ success: false, error: 'Order must contain at least one item' });
  }

  // Authoritative verification of items & unset-price protection
  const verifiedItems = [];
  let subtotal = 0;

  for (const item of items) {
    const qty = Number(item.quantity);
    if (!qty || qty <= 0) {
      return res.status(400).json({ success: false, error: `Invalid quantity for ${item.product_name || 'item'}` });
    }

    const dbProd = item.product_id ? db.getProductById(item.product_id) : null;
    if (!dbProd) {
      return res.status(400).json({ success: false, error: `Invalid or unknown product for ${item.product_name || 'item'}` });
    }
    if (dbProd.is_active === false) {
      return res.status(400).json({ success: false, error: `${dbProd.name} is archived and cannot be billed.` });
    }

    let authoritativePrice = null;
    const productSizes = Array.isArray(db.data.product_sizes)
      ? db.data.product_sizes.filter((s) => s.product_id === dbProd.id)
      : [];

    if (productSizes.length > 0) {
      const requestedSize = String(item.size || dbProd.size || '').trim().toLowerCase();
      const dbSize = productSizes.find((s) => s.size_name.toLowerCase() === requestedSize);
      if (!dbSize) {
        return res.status(400).json({
          success: false,
          error: `Invalid size "${item.size || ''}" for ${dbProd.name}.`,
        });
      }
      if (dbSize.selling_price === null || dbSize.selling_price === undefined || dbSize.price_status === 'unset') {
        return res.status(400).json({
          success: false,
          error: `Price for ${dbProd.name} (${dbSize.size_name}) is not set yet. Ask Administrator to set its price.`,
        });
      }
      authoritativePrice = Number(dbSize.selling_price);
    } else {
      if (dbProd.selling_price === null || dbProd.selling_price === undefined || dbProd.price_status === 'unset') {
        return res.status(400).json({
          success: false,
          error: `Price for ${dbProd.name} is not set yet. Ask Administrator to set its price.`,
        });
      }
      authoritativePrice = Number(dbProd.selling_price);
    }

    if (authoritativePrice === null || Number.isNaN(authoritativePrice) || authoritativePrice < 0) {
      return res.status(400).json({ success: false, error: `Price unset or invalid for ${item.product_name}` });
    }

    const lineSubtotal = Number((authoritativePrice * qty).toFixed(2));
    subtotal += lineSubtotal;

    verifiedItems.push({
      product_id: item.product_id,
      product_name: dbProd ? dbProd.name : item.product_name,
      size: item.size || (dbProd ? dbProd.size : 'Regular'),
      quantity: qty,
      unit_price: authoritativePrice,
      subtotal: lineSubtotal,
      special_instructions: item.special_instructions || '',
      modifiers: item.modifiers || null,
      is_deal: dbProd ? Boolean(dbProd.is_deal) : Boolean(item.is_deal),
    });
  }

  if (discount !== undefined && discount !== null && discount !== '' && (Number.isNaN(Number(discount)) || Number(discount) < 0)) {
    return res.status(400).json({ success: false, error: 'Discount must be a non-negative number' });
  }
  const discountAmount = Math.min(subtotal, Math.max(0, Number(discount) || 0));
  const taxableAmount = Math.max(0, subtotal - discountAmount);
  const tax = 0;
  let deliveryCharges = 0;
  if (order_type === 'delivery') {
    const hasDeliveryInput = delivery_charges !== undefined && delivery_charges !== null && delivery_charges !== '';
    if (hasDeliveryInput) {
      const dcNum = Number(delivery_charges);
      if (!Number.isFinite(dcNum) || dcNum < 0) {
        return res.status(400).json({ success: false, error: 'delivery_charges must be a non-negative number' });
      }
      deliveryCharges = Math.round(dcNum * 100) / 100;
    } else {
      deliveryCharges = Math.max(0, Number(db.data.app_settings?.delivery_charges ?? 150) || 0);
    }
  }
  const grandTotal = Math.round((taxableAmount + deliveryCharges) * 10) / 10;

  const hasPaidInput = amount_paid !== undefined && amount_paid !== null && amount_paid !== '';
  if (hasPaidInput && (!Number.isFinite(Number(amount_paid)) || Number(amount_paid) < 0)) {
    return res.status(400).json({ success: false, error: 'amount_paid must be a non-negative number' });
  }
  const paid = payment_method === 'credit' && !hasPaidInput ? 0 : (hasPaidInput ? Number(amount_paid) : grandTotal);
  const remaining = Math.max(0, Number((grandTotal - paid).toFixed(2)));
  const change = Math.max(0, Number((paid - grandTotal).toFixed(2)));

  let tableNumber = null;
  if (table_id) {
    const tbl = db.data.tables.find((t) => t.id === Number(table_id));
    if (tbl) tableNumber = tbl.table_number;
  }

  let matchedCust = null;
  if (customer_id) {
    matchedCust = (db.data.customers || []).find((c) => Number(c.id) === Number(customer_id)) || null;
  }
  if (!matchedCust && customer_phone) {
    matchedCust = (db.data.customers || []).find((c) => c.phone && c.phone === customer_phone) || null;
  }
  if (!matchedCust && payment_method === 'credit' && customer_name && String(customer_name).trim() !== 'Walk-in Customer') {
    const qName = String(customer_name).trim().toLowerCase();
    matchedCust = (db.data.customers || []).find((c) => String(c.full_name || '').trim().toLowerCase() === qName) || null;
  }

  const customerId = matchedCust ? matchedCust.id : null;
  const resolvedCustomerName = matchedCust ? matchedCust.full_name : (customer_name || 'Walk-in Customer');
  const resolvedCustomerPhone = matchedCust && matchedCust.phone ? matchedCust.phone : (customer_phone || '');

  const orderPayload = {
    order_type: order_type || 'dine_in',
    table_id: table_id ? Number(table_id) : null,
    table_number: tableNumber,
    guest_count: (order_type || 'dine_in') === 'dine_in' ? Math.max(1, parseInt(guest_count, 10) || 1) : 1,
    customer_id: customerId,
    customer_name: resolvedCustomerName,
    customer_phone: resolvedCustomerPhone,
    delivery_address: delivery_address || null,
    delivery_charges: deliveryCharges,
    subtotal,
    discount: discountAmount,
    tax,
    grand_total: grandTotal,
    amount_paid: paid,
    change_amount: change,
    remaining_balance: remaining,
    payment_method: payment_method || 'cash',
    idempotency_key: reqIdemKey,
    items: verifiedItems,
  };

  const { order, kitchenTicket } = db.createOrder(orderPayload, req.user.id);
  db.logAudit(req.user.id, 'ORDER_CREATE', 'POS', `Generated Invoice #${order.invoice_number} (Rs. ${order.grand_total})`);

  return res.status(201).json({
    success: true,
    message: 'Order placed & receipt generated successfully',
    order,
    kitchenTicket,
  });
});

// GET /api/pos/orders
router.get('/orders', requireAuth, (req, res) => {
  const filterDate =
    req.query?.date && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
      ? req.query.date
      : req.query?.scope === 'today'
        ? toLocalDateStr()
        : null;
  const orders = db.getOrders(filterDate);
  return res.json({ success: true, count: orders.length, filter_date: filterDate, orders });
});

// GET /api/pos/orders/:id
router.get('/orders/:id', requireAuth, (req, res) => {
  const order = db.getOrderById(req.params.id);
  if (!order) return res.status(404).json({ success: false, error: 'Order not found' });
  return res.json({ success: true, order });
});

// Shared handler for cancelling / refunding an order safely
function handleCancelOrRefundOrder(req, res) {
  const { reason, restore_stock, waste_consumed } = req.body || {};
  const result = db.cancelOrder(req.params.id, reason, req.user.id, {
    restoreStock: restore_stock !== undefined ? Boolean(restore_stock) : undefined,
    wasteConsumed: Boolean(waste_consumed),
  });
  if (result.notFound) {
    return res.status(404).json({ success: false, error: 'Order not found' });
  }
  if (result.alreadyCancelled) {
    return res.status(400).json({ success: false, error: 'Order is already cancelled' });
  }

  db.logAudit(
    req.user.id,
    'ORDER_CANCEL',
    'POS',
    `Cancelled Invoice #${result.order.invoice_number}: ${result.order.refund_reason}`
  );
  return res.json({
    success: true,
    message: 'Order cancelled and records updated',
    order: result.order,
  });
}

// POST /api/pos/orders/:id/cancel & POST /api/pos/orders/:id/refund
router.post('/orders/:id/cancel', requireAuth, requireRole(['admin', 'manager']), handleCancelOrRefundOrder);
router.post('/orders/:id/refund', requireAuth, requireRole(['admin', 'manager']), handleCancelOrRefundOrder);

// POST /api/pos/orders/:id/partial-return (Return or reduce part of an active order with wastage or stock restore)
router.post('/orders/:id/partial-return', requireAuth, requireRole(['admin', 'manager']), (req, res) => {
  const order = db.getOrderById(req.params.id);
  if (!order) return res.status(404).json({ success: false, error: 'Order not found' });
  if (order.order_status === 'cancelled') return res.status(400).json({ success: false, error: 'Cancelled order cannot be partially returned' });

  const { item_index = 0, return_qty, waste_consumed = false, reason = 'Partial item return' } = req.body || {};
  const targetItem = (order.items || [])[Number(item_index)];
  const qtyToReturn = Number(return_qty);
  if (!targetItem || !(qtyToReturn > 0) || qtyToReturn > Number(targetItem.quantity)) {
    return res.status(400).json({ success: false, error: 'Invalid item_index or return_qty' });
  }

  const prevGrandTotal = Number(order.grand_total || 0);
  const returnAmount = Number((qtyToReturn * Number(targetItem.unit_price || 0)).toFixed(2));
  targetItem.quantity = Number((Number(targetItem.quantity) - qtyToReturn).toFixed(3));
  targetItem.subtotal = Number((targetItem.quantity * Number(targetItem.unit_price || 0)).toFixed(2));
  order.subtotal = Number((order.items || []).reduce((s, it) => s + Number(it.subtotal || 0), 0).toFixed(2));
  order.grand_total = Math.max(0, Number((order.subtotal - Number(order.discount || 0) + Number(order.delivery_charges || 0)).toFixed(2)));
  const returnDelta = Math.max(0, Number((prevGrandTotal - order.grand_total).toFixed(2)));

  // Synchronize remaining_balance, Khata balance, amount_paid, and active cash drawer session
  let leftoverDelta = returnDelta;
  if (leftoverDelta > 0 && Number(order.remaining_balance || 0) > 0) {
    const balReduce = Math.min(Number(order.remaining_balance || 0), leftoverDelta);
    order.remaining_balance = Number((Number(order.remaining_balance) - balReduce).toFixed(2));
    leftoverDelta = Number((leftoverDelta - balReduce).toFixed(2));
    if (order.customer_id && balReduce > 0) {
      const cust = (db.data.customers || []).find((c) => Number(c.id) === Number(order.customer_id));
      if (cust) {
        const prevBal = Number(cust.current_balance || 0);
        const dec = Math.min(prevBal, balReduce);
        if (dec > 0) {
          cust.current_balance = Number((prevBal - dec).toFixed(2));
          db.addKhataTransaction({
            customerId: cust.id,
            customerName: cust.full_name,
            type: 'payment_subtract',
            amount: dec,
            previousBalance: prevBal,
            newBalance: cust.current_balance,
            notes: `Partial Return (#${order.invoice_number}): ${targetItem.product_name}`,
            orderId: order.id,
            invoiceNumber: order.invoice_number,
            userId: req.user.id,
          });
        }
      }
    }
  }
  if (leftoverDelta > 0 && Number(order.amount_paid || 0) > 0) {
    const paidReduce = Math.min(Number(order.amount_paid || 0), leftoverDelta);
    order.amount_paid = Number((Number(order.amount_paid) - paidReduce).toFixed(2));
    const activeSession = db.getActiveCashSession();
    if (activeSession && String(order.payment_method || '').toLowerCase() === 'cash') {
      activeSession.expected_cash = Math.max(0, Number(((activeSession.expected_cash || 0) - paidReduce).toFixed(2)));
    }
  }
  order.payment_status = order.remaining_balance > 0 ? (order.amount_paid > 0 ? 'partial' : 'unpaid') : 'paid';
  order.partial_returns = order.partial_returns || [];
  order.partial_returns.push({
    product_name: targetItem.product_name,
    quantity: qtyToReturn,
    amount: returnAmount,
    waste_consumed: Boolean(waste_consumed),
    reason,
    created_by: req.user.id,
    created_at: new Date().toISOString(),
  });

  // Reverse proportional recipe/bottle stock if not wasted
  const rec = db.getRecipeForProduct(targetItem.product_id, targetItem.size || null);
  const prod = db.getProductById(targetItem.product_id);
  if (rec && Array.isArray(rec.items)) {
    for (const ri of rec.items) {
      try {
        db.updateStock(
          ri.ingredient_id,
          waste_consumed ? -(Number(ri.quantity) * qtyToReturn) : (Number(ri.quantity) * qtyToReturn),
          waste_consumed ? 'wastage' : 'return',
          `Partial Return (#${order.invoice_number} - ${qtyToReturn}x ${targetItem.product_name}): ${reason}`,
          order.id,
          req.user.id
        );
      } catch (err) {
        console.error('Partial return recipe stock update error:', err?.message || err);
      }
    }
  } else if (prod && prod.track_stock && prod.linked_ingredient_id) {
    try {
      db.updateStock(
        prod.linked_ingredient_id,
        waste_consumed ? -qtyToReturn : qtyToReturn,
        waste_consumed ? 'wastage' : 'return',
        `Partial Return (#${order.invoice_number} - ${qtyToReturn}x ${targetItem.product_name})`,
        order.id,
        req.user.id
      );
    } catch (err) {
      console.error('Partial return product stock update error:', err?.message || err);
    }
  }

  db.save();
  db.logAudit(req.user.id, 'ORDER_PARTIAL_RETURN', 'POS', `Partial return ${qtyToReturn}x ${targetItem.product_name} on #${order.invoice_number}`);
  return res.json({ success: true, message: 'Partial return recorded', order });
});

// PUT /api/pos/orders/:id/payment (Switch payment method after placing order: Cash / JazzCash / EasyPaisa / Card / Online / Credit)
router.put('/orders/:id/payment', requireAuth, requireRole(['admin', 'manager', 'cashier']), (req, res) => {
  const { payment_method, customer_id, customer_name, customer_phone } = req.body || {};
  const result = db.updateOrderPaymentMethod(req.params.id, payment_method, req.user.id, {
    customer_id,
    customer_name,
    customer_phone,
  });
  if (result.notFound) {
    return res.status(404).json({ success: false, error: 'Order not found' });
  }
  if (result.cancelled) {
    return res.status(400).json({ success: false, error: 'Cancelled order payment cannot be changed' });
  }
  if (result.invalidMethod) {
    return res.status(400).json({ success: false, error: 'Invalid payment method' });
  }

  db.logAudit(
    req.user.id,
    'ORDER_PAYMENT_UPDATE',
    'POS',
    `Updated Invoice #${result.order.invoice_number} payment: ${result.previous_method} -> ${result.order.payment_method}${result.order.customer_name ? ` (${result.order.customer_name})` : ''}`
  );
  return res.json({
    success: true,
    message: `Payment updated to ${String(result.order.payment_method || '').toUpperCase()}`,
    order: result.order,
    customer: result.customer || null,
    previous_method: result.previous_method,
  });
});

// Hold & Resume Orders
router.get('/held', requireAuth, (req, res) => {
  return res.json({ success: true, held_orders: db.data.held_orders || [] });
});

router.post('/hold', requireAuth, requireRole(['admin', 'manager', 'cashier']), (req, res) => {
  if (!Array.isArray(db.data.held_orders)) db.data.held_orders = [];
  const nextId = db.data.held_orders.length ? Math.max(...db.data.held_orders.map((h) => h.id)) + 1 : 1;
  const held = {
    id: nextId,
    hold_ref: `HOLD-${nextId}`,
    ...req.body,
    cashier_id: req.user.id,
    created_at: new Date().toISOString(),
  };
  db.data.held_orders.unshift(held);
  db.save();
  return res.status(201).json({ success: true, held });
});

router.delete('/held/:id', requireAuth, requireRole(['admin', 'manager', 'cashier']), (req, res) => {
  db.data.held_orders = (db.data.held_orders || []).filter((h) => h.id !== Number(req.params.id));
  db.save();
  return res.json({ success: true });
});

// GET /api/pos/receipt/:id (58mm Thermal Printer Payload)
router.get('/receipt/:id', requireAuth, (req, res) => {
  const order = db.getOrderById(req.params.id);
  if (!order) return res.status(404).json({ success: false, error: 'Order not found' });

  const settings = db.data.app_settings;
  const cashier = db.findUserById(order.cashier_id);
  const linkedCust = order.customer_id
    ? (db.data.customers || []).find((c) => Number(c.id) === Number(order.customer_id)) || null
    : null;
  const built = buildReceiptData(order, settings, {
    cashierName: cashier ? cashier.full_name : 'Staff',
    products: db.data.products,
    isReprint: req.query?.reprint === '1',
    customerKhataBalance: linkedCust && String(order.payment_method || '').toLowerCase() === 'credit'
      ? Number(linkedCust.current_balance || 0)
      : null,
  });

  const receipt = {
    ...built,
    paper_width: settings.printer_paper_width || '58mm',
    cafe_name: settings.menu_brand_name || built.cafe_name || 'GARAGEM BURGER PIZZA',
    cafe_name_ur: settings.cafe_name_ur || '',
    logo_url: settings.menu_logo_url || null,
    tagline: settings.menu_brand_tagline || settings.tagline,
    subtotal: `Rs. ${order.subtotal.toFixed(2)}`,
    discount: `Rs. ${order.discount.toFixed(2)}`,
    tax: `Rs. ${order.tax.toFixed(2)}`,
    delivery_charges: `Rs. ${order.delivery_charges.toFixed(2)}`,
    grand_total: `Rs. ${order.grand_total.toFixed(2)}`,
    amount_paid: `Rs. ${order.amount_paid.toFixed(2)}`,
    change_amount: `Rs. ${order.change_amount.toFixed(2)}`,
    remaining_balance: `Rs. ${order.remaining_balance.toFixed(2)}`,
  };

  return res.json({ success: true, receipt });
});

export default router;
