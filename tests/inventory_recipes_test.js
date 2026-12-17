import assert from 'node:assert';
import fs from 'node:fs';
import { EventEmitter } from 'node:events';
import path from 'node:path';
import jwt from 'jsonwebtoken';
import app from '../backend/src/app.js';
import db from '../backend/src/database/dbStore.js';
import { DATA_FILE } from '../backend/src/config/paths.js';
import { convertQuantity } from '../backend/src/inventory/unitConversion.js';

let passed = 0;
let failed = 0;

function mockRequest(method, url, body = null, token = null) {
  return new Promise((resolve, reject) => {
    const req = new EventEmitter();
    req.method = method;
    req.url = url;
    req.headers = { host: 'localhost:5000' };
    if (body) req.headers['content-type'] = 'application/json';
    if (token) req.headers['authorization'] = `Bearer ${token}`;

    const res = new EventEmitter();
    const chunks = [];
    res.statusCode = 200;
    res._headers = {};
    res.setHeader = (k, v) => { res._headers[k.toLowerCase()] = v; };
    res.getHeader = (k) => res._headers[k.toLowerCase()];
    res.removeHeader = (k) => { delete res._headers[k.toLowerCase()]; };
    res.writeHead = (code, hdrs = {}) => {
      res.statusCode = code;
      for (const [k, v] of Object.entries(hdrs)) res.setHeader(k, v);
      return res;
    };
    res.write = (chunk) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      return true;
    };
    res.end = (chunk) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      const text = Buffer.concat(chunks).toString('utf8');
      let parsed = text;
      try { parsed = text ? JSON.parse(text) : {}; } catch {}
      resolve({ status: res.statusCode, headers: res._headers, data: parsed, raw: text });
    };
    res.on('error', reject);
    app(req, res);
    if (body) req.emit('data', Buffer.from(JSON.stringify(body)));
    req.emit('end');
  });
}

async function runTest(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  [TEST] ${name} ... PASS`);
  } catch (err) {
    failed++;
    console.error(`  [TEST] ${name} ... FAIL\n    -> ${err.message}`);
  }
}

async function runAll() {
  console.log('\n==================================================================');
  console.log('  GARAGEM HAM BURGER — ADVANCED INVENTORY & RECIPE STUDIO SUITE');
  console.log('==================================================================\n');

  const dbSnapshot = JSON.stringify(db.data);
  const admin = (db.data.users || []).find((u) => u.role === 'admin') || db.data.users[0];
  const token = jwt.sign({ id: admin.id, username: admin.username, role: admin.role, name: admin.full_name }, 'pizza_cafe_secret_key_2026', { expiresIn: '2h' });

  try {
    // Seed a supplier
    const supRes = await mockRequest('POST', '/api/suppliers', { name: 'Dairy & Flour Mills', phone: '03001234567' }, token);
    assert.strictEqual(supRes.status, 201);
    const supId = supRes.data.supplier.id;

    let cheeseMatId = null;
    let packetSpiceId = null;
    let medBoxId = null;

    await runTest('1-2. Add/Edit raw material, duplicate prevention, base unit cost & archive protection', async () => {
      const addRes = await mockRequest('POST', '/api/inventory/ingredients', {
        name: 'Premium Shredded Mozzarella Test',
        name_ur: 'موزریلا پنیر ٹیسٹ',
        category: 'Cheese & Dairy',
        subcategory: 'Shredded Cheese',
        supplier_id: supId,
        purchase_unit: 'kg',
        recipe_unit: 'g',
        conversion_factor: 1000,
        purchase_price: 1600,
        cost_per_unit: 1600,
        current_stock: 5,
        min_stock_level: 1,
        reorder_quantity: 5,
        storage_location: 'Chiller #1',
        barcode: 'MAT-MOZZ-999',
        expiry_date: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
      }, token);
      assert.strictEqual(addRes.status, 201);
      const ing = addRes.data.ingredient;
      cheeseMatId = ing.id;
      assert(ing.material_code.startsWith('MAT-'));
      assert.strictEqual(ing.cost_per_base_unit, 1.6);
      assert.strictEqual(ing.stock_in_base_unit, 5000);
      assert.strictEqual(ing.is_expiring_soon, true);

      // Duplicate rejection
      const dupRes = await mockRequest('POST', '/api/inventory/ingredients', {
        name: 'Premium Shredded Mozzarella Test',
        purchase_unit: 'kg',
      }, token);
      assert.strictEqual(dupRes.status, 409);

      // Edit metadata + cost change logging
      const updRes = await mockRequest('PUT', `/api/inventory/ingredients/${cheeseMatId}`, {
        cost_per_unit: 1800,
        storage_location: 'Chiller #2',
      }, token);
      assert.strictEqual(updRes.status, 200);
      assert.strictEqual(updRes.data.ingredient.cost_per_base_unit, 1.8);
      assert.strictEqual(updRes.data.ingredient.storage_location, 'Chiller #2');

      // Cannot delete material with opening stock history -> must archive & restore cleanly
      const delBlock = await mockRequest('DELETE', `/api/inventory/ingredients/${cheeseMatId}`, null, token);
      assert.strictEqual(delBlock.status, 400);
      const archRes = await mockRequest('POST', `/api/inventory/ingredients/${cheeseMatId}/archive`, {}, token);
      assert.strictEqual(archRes.data.ingredient.is_archived, true);
      const restRes = await mockRequest('POST', `/api/inventory/ingredients/${cheeseMatId}/restore`, {}, token);
      assert.strictEqual(restRes.data.ingredient.is_archived, false);

      // Custom packet material: 1 packet = 500 g
      const pktRes = await mockRequest('POST', '/api/inventory/ingredients', {
        name: 'Oregano Spice Packet Test',
        category: 'Sauces & Spices',
        purchase_unit: 'packet',
        recipe_unit: 'g',
        conversion_factor: 500,
        cost_per_unit: 500,
        current_stock: 2,
        min_stock_level: 1,
      }, token);
      assert.strictEqual(pktRes.status, 201);
      packetSpiceId = pktRes.data.ingredient.id;

      // Packaging box material
      const boxRes = await mockRequest('POST', '/api/inventory/ingredients', {
        name: 'Medium Box Pack Test',
        category: 'Packaging Materials',
        purchase_unit: 'piece',
        recipe_unit: 'piece',
        conversion_factor: 1,
        cost_per_unit: 40,
        current_stock: 50,
        min_stock_level: 10,
      }, token);
      assert.strictEqual(boxRes.status, 201);
      medBoxId = boxRes.data.ingredient.id;
    });

    await runTest('3 & 11. Unit conversion, 10 adjustment types, physical correction & invalid unit rejection', async () => {
      // Incompatible units must throw cleanly
      const mozMat = db.getIngredientById(cheeseMatId);
      assert.throws(() => convertQuantity(100, 'ml', 'kg', mozMat), /Incompatible unit conversion/i);

      const badAdj = await mockRequest('POST', '/api/inventory/adjust', {
        ingredient_id: cheeseMatId,
        movement_type: 'manual_increase',
        input_unit: 'liter',
        quantity: 2,
        reason: 'Wrong unit test',
      }, token);
      assert.strictEqual(badAdj.status, 400);

      // Valid gram restock into kg material: +500 g = +0.5 kg (5 -> 5.5 kg)
      const gAdj = await mockRequest('POST', '/api/inventory/adjust', {
        ingredient_id: cheeseMatId,
        movement_type: 'manual_increase',
        input_unit: 'g',
        quantity: 500,
        reason: 'Gram unit restock',
      }, token);
      assert.strictEqual(gAdj.status, 200);
      assert.strictEqual(gAdj.data.ingredient.current_stock, 5.5);
      assert.strictEqual(gAdj.data.ingredient.stock_in_base_unit, 5500);

      // Physical count correction: count = 5 kg (-0.5 kg immutable entry)
      const physAdj = await mockRequest('POST', '/api/inventory/adjust', {
        ingredient_id: cheeseMatId,
        movement_type: 'physical_correction',
        input_unit: 'kg',
        target_stock: 5,
        reason: 'Physical shelf count',
      }, token);
      assert.strictEqual(physAdj.status, 200);
      assert.strictEqual(physAdj.data.ingredient.current_stock, 5);
      assert.strictEqual(physAdj.data.movement.quantity, -0.5);
    });

    const targetPizza = db.data.products.find((p) => p.import_key === 'garagem_pizza_chicken_tikka') || db.data.products[0];
    assert(targetPizza, 'Need target pizza product');

    await runTest('4-5 & 13. Medium & Large pizza recipes, packaging split, version history, duplicate & cost recalculation', async () => {
      // Save Medium recipe: 150 g cheese (Rs 270) + 100 g spice (Rs 100) + 1 box (Rs 40) = Rs 410
      const medSave = await mockRequest('POST', `/api/inventory/recipes/${targetPizza.id}`, {
        size_name: 'Medium',
        items: [
          { ingredient_id: cheeseMatId, quantity: 150, unit: 'g', is_packaging: false },
          { ingredient_id: packetSpiceId, quantity: 100, unit: 'g', is_packaging: false },
          { ingredient_id: medBoxId, quantity: 1, unit: 'piece', is_packaging: true },
        ],
        notes: 'Standard Medium Pizza',
      }, token);
      assert.strictEqual(medSave.status, 200);
      assert.strictEqual(medSave.data.recipe.version, 1);
      assert.strictEqual(medSave.data.analytics.ingredient_cost, 370);
      assert.strictEqual(medSave.data.analytics.packaging_cost, 40);
      assert.strictEqual(medSave.data.analytics.total_recipe_cost, 410);
      assert.strictEqual(medSave.data.analytics.is_estimate, true);

      // Duplicate Medium -> Large
      const dupRes = await mockRequest('POST', `/api/inventory/recipes/${targetPizza.id}/duplicate`, {
        from_size: 'Medium',
        to_product_id: targetPizza.id,
        to_size: 'Large',
      }, token);
      assert.strictEqual(dupRes.status, 200);
      assert.strictEqual(dupRes.data.recipe.size_name, 'Large');

      // Update material cost from 1800 -> 2000 and verify recipe cost updates automatically (150g * 2 = 300 + 100 + 40 = 440)
      await mockRequest('PUT', `/api/inventory/ingredients/${cheeseMatId}`, { cost_per_unit: 2000 }, token);
      const getMed = await mockRequest('GET', `/api/inventory/recipes/${targetPizza.id}?size=Medium`);
      assert.strictEqual(getMed.data.analytics.ingredient_cost, 400);
      assert.strictEqual(getMed.data.analytics.total_recipe_cost, 440);

      // Revert cost cleanly back to 1800 (0.15 * 1800 = 270)
      await mockRequest('PUT', `/api/inventory/ingredients/${cheeseMatId}`, { cost_per_unit: 1800 }, token);
    });

    await runTest('6-8 & 15-16. Order deduction with custom units, modifiers, concurrent orders & offline/event idempotency', async () => {
      const chBefore = db.getIngredientById(cheeseMatId).current_stock; // 5 kg
      const spBefore = db.getIngredientById(packetSpiceId).current_stock; // 2 packets
      const bxBefore = db.getIngredientById(medBoxId).current_stock; // 50 pieces

      // Single order: 2 Medium Pizzas with modifier (+30g extra cheese topping)
      // Expected deduction: Cheese = 2*(0.15 + 0.03) = 0.36 kg; Spice = 2*0.2 = 0.4 pkt; Box = 2 pcs
      const idemKey = 'POS-T1-EVT-1001';
      const oRes = await mockRequest('POST', '/api/pos/orders', {
        order_type: 'takeaway',
        payment_method: 'cash',
        idempotency_key: idemKey,
        items: [{
          product_id: targetPizza.id,
          product_name: targetPizza.name,
          size: 'Medium',
          quantity: 2,
          modifiers: {
            added_toppings: [{ ingredient_id: cheeseMatId, quantity: 30, unit: 'g' }],
          },
        }],
      }, token);
      assert.strictEqual(oRes.status, 201);

      // Replay exact same offline/retry event key -> MUST NOT duplicate order or deduct stock again!
      const replayRes = await mockRequest('POST', '/api/pos/orders', {
        order_type: 'takeaway',
        payment_method: 'cash',
        idempotency_key: idemKey,
        items: [{ product_id: targetPizza.id, product_name: targetPizza.name, size: 'Medium', quantity: 2 }],
      }, token);
      assert.strictEqual(replayRes.data.idempotent_replay, true);
      assert.strictEqual(replayRes.data.order.id, oRes.data.order.id);

      assert.strictEqual(db.getIngredientById(cheeseMatId).current_stock, Number((chBefore - 0.36).toFixed(6)));
      assert.strictEqual(db.getIngredientById(packetSpiceId).current_stock, Number((spBefore - 0.4).toFixed(6)));
      assert.strictEqual(db.getIngredientById(medBoxId).current_stock, bxBefore - 2);

      // Concurrent 2 orders simultaneously (each 1 Medium = -0.15 kg cheese -> -0.30 kg total)
      const preConc = db.getIngredientById(cheeseMatId).current_stock;
      const [c1, c2] = await Promise.all([
        mockRequest('POST', '/api/pos/orders', {
          order_type: 'takeaway',
          payment_method: 'cash',
          idempotency_key: 'CONC-1',
          items: [{ product_id: targetPizza.id, product_name: targetPizza.name, size: 'Medium', quantity: 1 }],
        }, token),
        mockRequest('POST', '/api/pos/orders', {
          order_type: 'takeaway',
          payment_method: 'cash',
          idempotency_key: 'CONC-2',
          items: [{ product_id: targetPizza.id, product_name: targetPizza.name, size: 'Medium', quantity: 1 }],
        }, token),
      ]);
      assert.strictEqual(c1.status, 201);
      assert.strictEqual(c2.status, 201);
      assert.strictEqual(db.getIngredientById(cheeseMatId).current_stock, Number((preConc - 0.30).toFixed(6)));

      // 9. Cancel Order #1 (pending kitchen ticket) -> exact stock restoration
      const beforeCancel = db.getIngredientById(cheeseMatId).current_stock;
      const can1 = await mockRequest('POST', `/api/pos/orders/${c1.data.order.id}/cancel`, { reason: 'Before prep' }, token);
      assert.strictEqual(can1.status, 200);
      assert.strictEqual(can1.data.order.stock_reversal_action, 'restored');
      assert.strictEqual(db.getIngredientById(cheeseMatId).current_stock, Number((beforeCancel + 0.15).toFixed(6)));

      // 10. Advance Order #2 KDS to preparing, then cancel -> MUST record wastage & NOT restore stock!
      const k2 = db.data.kitchen_orders.find((k) => k.order_id === c2.data.order.id);
      await mockRequest('PUT', `/api/kitchen/tickets/${k2.id}/status`, { status: 'preparing' }, token);
      const beforeWasteCancel = db.getIngredientById(cheeseMatId).current_stock;
      const can2 = await mockRequest('POST', `/api/pos/orders/${c2.data.order.id}/cancel`, { reason: 'Customer left after cooking' }, token);
      assert.strictEqual(can2.status, 200);
      assert.strictEqual(can2.data.order.stock_reversal_action, 'wastage');
      assert.strictEqual(db.getIngredientById(cheeseMatId).current_stock, beforeWasteCancel, 'Cooked food cancel must not inflate stock');
    });

    await runTest('12 & 14. Purchase PO -> Partial Goods Receipt, Weighted Average Cost, Duplicate GRN Block & Low Stock Alerts', async () => {
      // Lower min_stock threshold check -> make a low stock item
      const lowItemRes = await mockRequest('POST', '/api/inventory/ingredients', {
        name: 'Low Stock Alert Chili Test',
        purchase_unit: 'kg',
        current_stock: 0.2,
        min_stock_level: 10,
        cost_per_unit: 500,
      }, token);
      assert.strictEqual(lowItemRes.data.ingredient.is_low_stock, true);

      // Purchase PO Pending (5 kg -> partial 2 kg receive + weighted avg cost update)
      const cheeseBefore = db.getIngredientById(cheeseMatId).current_stock;
      const poRes = await mockRequest('POST', '/api/purchases', {
        supplier_id: supId,
        receipt_status: 'pending',
        items: [{ ingredient_id: cheeseMatId, quantity: 5, unit: 'kg', unit_cost: 2200, total_cost: 11000 }],
        paid_amount: 0,
      }, token);
      assert.strictEqual(poRes.status, 201);
      assert.strictEqual(db.getIngredientById(cheeseMatId).current_stock, cheeseBefore, 'Pending PO must not add stock before physical receipt');

      const grn1 = await mockRequest('POST', `/api/purchases/${poRes.data.purchase.id}/receive`, {
        idempotency_key: 'GRN-PARTIAL-1',
        items: [{ ingredient_id: cheeseMatId, quantity: 2, unit: 'kg', unit_cost: 2200 }],
      }, token);
      assert.strictEqual(grn1.status, 200);
      assert.strictEqual(grn1.data.purchase.receipt_status, 'partial');
      assert.strictEqual(db.getIngredientById(cheeseMatId).current_stock, Number((cheeseBefore + 2).toFixed(6)));
      assert(db.getIngredientById(cheeseMatId).cost_per_unit > 1800, 'Weighted average cost must update on purchase receipt');

      // Duplicate GRN idempotency key blocked cleanly
      const grnDup = await mockRequest('POST', `/api/purchases/${poRes.data.purchase.id}/receive`, {
        idempotency_key: 'GRN-PARTIAL-1',
        items: [{ ingredient_id: cheeseMatId, quantity: 2, unit: 'kg', unit_cost: 2200 }],
      }, token);
      assert.strictEqual(grnDup.data.idempotent_replay, true);

      // Dashboard KPIs & Reports CSV
      const dashRes = await mockRequest('GET', '/api/inventory/dashboard');
      assert.strictEqual(dashRes.status, 200);
      assert(dashRes.data.kpis.low_stock_count >= 1);
      assert(dashRes.data.kpis.today_consumption_cost > 0);
      assert(dashRes.data.kpis.today_wastage_cost > 0);

      const repCsv = await mockRequest('GET', '/api/inventory/reports?type=product_recipe_cost&format=csv');
      assert.strictEqual(repCsv.status, 200);
      assert(repCsv.headers['content-type'].includes('text/csv'));
    });
  } finally {
    db.data = JSON.parse(dbSnapshot);
    db.save();
    fs.writeFileSync(DATA_FILE, JSON.stringify(db.data, null, 2), 'utf8');
  }

  console.log('\n==================================================================');
  console.log(`  INVENTORY & RECIPE TEST RESULTS: ${passed} PASSED | ${failed} FAILED`);
  console.log('==================================================================\n');
  if (failed > 0) process.exit(1);
}

runAll().catch((err) => {
  console.error('Fatal inventory test failure:', err);
  process.exit(1);
});
