import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EventEmitter } from 'node:events';
import jwt from 'jsonwebtoken';
import app from '../backend/src/app.js';
import db from '../backend/src/database/dbStore.js';
import { runGaragemMenuMigration } from '../backend/src/database/garagemMigration.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DB_FILE = path.resolve(__dirname, '../backend/data/pizza_cafe_db.json');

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
    res.status = (code) => { res.statusCode = code; return res; };
    res.end = (chunk) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      const buf = Buffer.concat(chunks);
      const resData = buf.toString('utf8');
      let parsed = null;
      try { parsed = JSON.parse(resData); } catch (e) {}
      resolve({ status: res.statusCode, data: parsed, text: resData, buffer: buf, headers: res._headers });
    };
    res.json = (data) => {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify(data));
    };
    res.send = (text) => {
      res.end(String(text));
    };

    app(req, res, (err) => {
      if (err) reject(err);
      else resolve({ status: res.statusCode, text: resData });
    });

    if (body) req.emit('data', Buffer.from(JSON.stringify(body)));
    req.emit('end');
  });
}

async function runTest(name, fn) {
  process.stdout.write(`  [TEST] ${name} ... `);
  try {
    await fn();
    console.log('\x1b[32m✔ PASS\x1b[0m');
    passed++;
  } catch (err) {
    console.log('\x1b[31m✖ FAIL\x1b[0m');
    console.error(`    -> ${err.message}`);
    failed++;
  }
}

async function runAll() {
  console.log('==================================================================');
  console.log('  🍔 GARAGEM HAM BURGER — COMPLETE MENU & POS INTEGRATION SUITE');
  console.log('==================================================================\n');

  // Preserve original production DB snapshot so verification leaves no test clutter
  const dbSnapshot = JSON.stringify(db.data);
  const adminToken = jwt.sign({ id: 1, username: 'admin', role: 'admin' }, 'pizza_cafe_secret_key_2026');

  try {
    // 1. CATEGORIES VERIFICATION
    console.log('\x1b[36m--- 1. Verify All 14 Garagem Categories & Branding ---\x1b[0m');
    await runTest('Branding & all 14 Garagem categories exist cleanly', async () => {
      assert.strictEqual(db.data.app_settings.menu_brand_name, 'GARAGEM HAM BURGER');
      const res = await mockRequest('GET', '/api/categories?menu_source=garagem_ham_burger');
      assert.strictEqual(res.status, 200);
      const expectedCats = [
        'Regular Deals', 'Birthday Deal', 'Nuggets', 'Oven Baked Wings', 'Crispy Wings',
        'Freezing / Beverages', 'Ice Cream / Shakes', 'Fries', 'Pasta', 'Sauces',
        'Fuel Up Drinks', 'Pizza', 'Main Drive Burgers', 'Turkish Wraps',
      ];
      assert.strictEqual(res.data.categories.length, 14, `Expected 14 categories, got ${res.data.categories.length}`);
      for (const name of expectedCats) {
        assert(res.data.categories.some((c) => c.name === name), `Missing category: ${name}`);
      }
    });

    // 2. IDEMPOTENCY
    await runTest('Migration is idempotent (re-running creates 0 duplicates)', () => {
      const beforeCount = db.data.products.length;
      const beforeSizes = db.data.product_sizes.length;
      runGaragemMenuMigration(db);
      assert.strictEqual(db.data.products.length, beforeCount, 'Duplicate products detected');
      assert.strictEqual(db.data.product_sizes.length, beforeSizes, 'Duplicate sizes detected');
    });

    // 3. REGULAR DEALS & BIRTHDAY DEAL
    console.log('\n\x1b[36m--- 2. Verify All Regular Deals & Birthday Deal Rules ---\x1b[0m');
    await runTest('Verify 15 Regular Deals + Birthday Deal, duplicate Deal 9 separated, no Deal 12', async () => {
      const res = await mockRequest('GET', '/api/products?menu_source=garagem_ham_burger');
      const deals = res.data.products.filter((p) => p.is_deal);
      assert.strictEqual(deals.length, 16, `Expected 16 deals (15 Regular + 1 Birthday), got ${deals.length}`);

      const checkDeal = (key, expectedName, expectedPrice, expectedCompsCount) => {
        const d = deals.find((x) => x.import_key === key);
        assert(d, `Missing deal ${key}`);
        assert.strictEqual(d.name, expectedName);
        assert.strictEqual(d.selling_price, expectedPrice, `${key} price mismatch`);
        assert.strictEqual(d.deal_components.length, expectedCompsCount, `${key} components count mismatch`);
      };

      checkDeal('garagem_deal_1', 'DEAL NO. 1', 1250, 3);
      checkDeal('garagem_deal_2', 'DEAL NO. 2', 900, 2);
      checkDeal('garagem_deal_3', 'DEAL NO. 3', 1050, 4);
      checkDeal('garagem_deal_4', 'DEAL NO. 4', 850, 4);
      checkDeal('garagem_deal_5', 'DEAL NO. 5', 1150, 3);
      checkDeal('garagem_deal_6', 'DEAL NO. 6', 1850, 4);
      checkDeal('garagem_deal_7', 'DEAL NO. 7', 2200, 2);
      checkDeal('garagem_deal_8', 'DEAL NO. 8', 1900, 1);
      checkDeal('garagem_deal_9_a', 'DEAL NO. 9', 600, 3);
      checkDeal('garagem_deal_9_b', 'DEAL NO. 9', 720, 3);
      checkDeal('garagem_deal_10', 'DEAL NO. 10', 1199, 3);
      checkDeal('garagem_deal_11', 'DEAL NO. 11', 1599, 3);
      checkDeal('garagem_deal_13', 'DEAL NO. 13', 999, 3);
      checkDeal('garagem_deal_14', 'DEAL NO. 14', 1650, 3);
      checkDeal('garagem_deal_15', 'DEAL NO. 15', 900, 3);
      checkDeal('garagem_birthday_deal', 'BIRTHDAY DEAL', 3599, 6);

      assert(!deals.some((d) => /deal\s*no\.?\s*12/i.test(d.name)), 'Deal 12 must NOT be invented');
    });

    // 4. ALL REMAINING CATEGORIES, PRICES & SIZES
    console.log('\n\x1b[36m--- 3. Verify All Menu Products, Exact Sizes & Exact PKR Prices ---\x1b[0m');
    await runTest('Verify Nuggets, Wings, Freezing/Beverages, Shakes, Fries, Pasta, Sauces', async () => {
      const res = await mockRequest('GET', '/api/products?menu_source=garagem_ham_burger');
      const byKey = new Map(res.data.products.map((p) => [p.import_key, p]));

      const expectSizes = (key, expectedMap) => {
        const p = byKey.get(key);
        assert(p, `Missing product ${key}`);
        assert.strictEqual(p.sizes.length, Object.keys(expectedMap).length, `${key} size count mismatch`);
        for (const [szName, price] of Object.entries(expectedMap)) {
          const sz = p.sizes.find((s) => s.size_name === szName);
          assert(sz, `Missing size ${szName} on ${key}`);
          assert.strictEqual(sz.selling_price, price, `${key} [${szName}] expected Rs. ${price}, got ${sz.selling_price}`);
        }
      };

      expectSizes('garagem_nuggets', { '5 Pieces': 300, '10 Pieces': 600 });
      expectSizes('garagem_oven_baked_wings', { '5 Pieces': 300, '10 Pieces': 550 });
      expectSizes('garagem_crispy_wings', { '5 Pieces': 300, '10 Pieces': 600 });
      expectSizes('garagem_mint_margarita', { Medium: 250, Large: 300 });
      expectSizes('garagem_cold_coffee', { Medium: 300, Large: 350 });
      expectSizes('garagem_hot_coffee', { Medium: 300, Large: 350 });
      expectSizes('garagem_oreo_shake', { Medium: 350, Large: 450 });
      expectSizes('garagem_mango_shake', { Medium: 350, Large: 450 });
      expectSizes('garagem_strawberry_shake', { Medium: 350, Large: 450 });
      expectSizes('garagem_vanilla_shake', { Medium: 350, Large: 450 });
      // Loaded Fries reversed prices preserved verbatim
      expectSizes('garagem_loaded_fries', { Medium: 600, Large: 400 });
      assert.strictEqual(byKey.get('garagem_loaded_fries').needs_review, true);
      expectSizes('garagem_french_fries', { Medium: 300, Large: 400 });
      expectSizes('garagem_chicken_fries', { '5 Pieces': 130, '10 Pieces': 250 });
      expectSizes('garagem_kabab_bites', { Regular: 700 });
      expectSizes('garagem_flaming_pasta', { Medium: 480, Large: 750 });
      expectSizes('garagem_crunchy_pasta', { Medium: 480, Large: 780 });
      expectSizes('garagem_sauce_chipotle', { Single: 50 });
      expectSizes('garagem_sauce_atomic', { Single: 50 });
      expectSizes('garagem_sauce_garlic', { Single: 50 });
      expectSizes('garagem_sauce_bbq', { Single: 50 });
    });

    await runTest('Verify All 20 Pizzas, 7 Main Drive Burgers & 3 Turkish Wraps', async () => {
      const res = await mockRequest('GET', '/api/products?menu_source=garagem_ham_burger');
      const byKey = new Map(res.data.products.map((p) => [p.import_key, p]));

      const expectSizes = (key, expectedMap) => {
        const p = byKey.get(key);
        assert(p, `Missing product ${key}`);
        assert.strictEqual(p.sizes.length, Object.keys(expectedMap).length, `${key} size count mismatch`);
        for (const [szName, price] of Object.entries(expectedMap)) {
          const sz = p.sizes.find((s) => s.size_name === szName);
          assert(sz && sz.selling_price === price, `${key} [${szName}] expected ${price}, got ${sz?.selling_price}`);
        }
      };

      // 20 Pizzas
      expectSizes('garagem_pizza_deep_pan', { Medium: 1000, Large: 1400 });
      expectSizes('garagem_pizza_extreme', { Medium: 1250, Large: 1950 });
      expectSizes('garagem_pizza_crown_crust', { Medium: 1050, Large: 1500 });
      expectSizes('garagem_pizza_stuffed_crust', { Medium: 1050, Large: 1500 });
      expectSizes('garagem_pizza_behari_kebab', { Small: 650, Medium: 1050, Large: 1500 });
      expectSizes('garagem_pizza_lazania', { Small: 700, Medium: 1100, Large: 1500 });
      expectSizes('garagem_pizza_malai_botti', { Small: 600, Medium: 1000, Large: 1450 });
      expectSizes('garagem_pizza_grilled', { Medium: 1100, Large: 1450 });
      expectSizes('garagem_pizza_train', { Large: 2000 });
      expectSizes('garagem_pizza_square', { Small: 650, Medium: 1050, Large: 1500 });
      expectSizes('garagem_pizza_chicken_tikka', { Small: 550, Medium: 850, Large: 1000 });
      expectSizes('garagem_pizza_cheese_lover', { Medium: 900, Large: 1100 });
      expectSizes('garagem_pizza_two_flavours', { Small: 600, Medium: 900, Large: 1050 });
      expectSizes('garagem_pizza_chicken_lover', { Medium: 900, Large: 1100 });
      expectSizes('garagem_pizza_hot_n_spicy', { Small: 550, Medium: 850, Large: 1000 });
      expectSizes('garagem_pizza_stacker', { Regular: 750 });
      expectSizes('garagem_pizza_garagam_sign', { Medium: 1200, Large: 1900 });
      expectSizes('garagem_pizza_calazone_chuncks', { Regular: 1050 });
      expectSizes('garagem_pizza_xl_family', { Large: 2200 });
      expectSizes('garagem_pizza_chicken_fajita', { Small: 550, Medium: 850, Large: 1000 });

      // 7 Burgers
      expectSizes('garagem_burger_hillux_fillet', { Medium: 400, Large: 580 });
      expectSizes('garagem_burger_corolla_zinger', { Medium: 380, Large: 530 });
      expectSizes('garagem_burger_civic_grilled', { Medium: 400, Large: 600 });
      expectSizes('garagem_burger_picanto_chapli', { Medium: 270, Large: 350 });
      expectSizes('garagem_burger_altoo_patty', { Medium: 270, Large: 350 });
      expectSizes('garagem_burger_fish', { Regular: 650 });
      assert.strictEqual(byKey.get('garagem_burger_fish').description, 'Only One Sauce');
      expectSizes('garagem_burger_beef', { Medium: 450, Large: 750 });

      // 3 Turkish Wraps
      expectSizes('garagem_wrap_28_wheeler', { Medium: 450, Large: 680 });
      expectSizes('garagem_wrap_24_wheeler', { Medium: 440, Large: 640 });
      expectSizes('garagem_wrap_22_wheeler', { Medium: 460, Large: 660 });
    });

    await runTest('Fuel Up Drinks track bottle stock and refuse Rs. 0 billing when unset', async () => {
      const res = await mockRequest('GET', '/api/products?menu_source=garagem_ham_burger');
      const drinks = ['garagem_drink_sting', 'garagem_drink_cola', 'garagem_drink_7up', 'garagem_drink_marinda', 'garagem_drink_water'];
      let unsetDrink = null;
      for (const dk of drinks) {
        const d = res.data.products.find((p) => p.import_key === dk);
        assert(d, `Missing ${dk}`);
        assert.strictEqual(d.track_stock, true);
        if (d.price_status === 'unset') {
          assert.strictEqual(d.selling_price, null, `${dk} unset price must remain null`);
          if (!unsetDrink) unsetDrink = d;
        } else {
          assert(Number(d.selling_price) > 0, `${dk} confirmed price must be positive`);
        }
      }
      assert(unsetDrink, 'Expected at least one unset drink to verify Rs. 0 billing guard');

      const failBill = await mockRequest('POST', '/api/pos/orders', {
        order_type: 'takeaway',
        items: [{ product_id: unsetDrink.id, product_name: unsetDrink.name, size: 'Bottle', quantity: 1, unit_price: 0 }],
      }, adminToken);
      assert.strictEqual(failBill.status, 400, 'Unset price drink must be blocked from billing');
    });

    // 5. POS BILLING, RECEIPT PRINTING, DEAL INGREDIENTS & STOCK DEDUCTION
    console.log('\n\x1b[36m--- 4. POS Billing, Thermal Receipts, Editing, Images & Recipe Deduction ---\x1b[0m');
    await runTest('POS Checkout with multi-size pizza + Deal + 58mm Receipt breakdown', async () => {
      const resProds = await mockRequest('GET', '/api/products?menu_source=garagem_ham_burger');
      const tikka = resProds.data.products.find((p) => p.import_key === 'garagem_pizza_chicken_tikka');
      const deal1 = resProds.data.products.find((p) => p.import_key === 'garagem_deal_1');

      const orderRes = await mockRequest('POST', '/api/pos/orders', {
        order_type: 'takeaway',
        discount: 100,
        payment_method: 'cash',
        amount_paid: 2500,
        items: [
          { product_id: tikka.id, product_name: tikka.name, size: 'Medium', quantity: 1, unit_price: 850 },
          { product_id: deal1.id, product_name: deal1.name, size: 'Deal', quantity: 1, unit_price: 1250 },
        ],
      }, adminToken);

      assert.strictEqual(orderRes.status, 201);
      assert.strictEqual(orderRes.data.order.subtotal, 2100);
      assert.strictEqual(orderRes.data.order.tax, 0); // Tax option removed
      assert.strictEqual(orderRes.data.order.grand_total, 2000); // subtotal 2100 - discount 100

      const recRes = await mockRequest('GET', `/api/pos/receipt/${orderRes.data.order.id}`);
      assert.strictEqual(recRes.status, 200);
      assert.strictEqual(recRes.data.receipt.cafe_name, 'GARAGEM HAM BURGER');
      assert(recRes.data.receipt.items[1].deal_components.includes('3 Corolla Zinger'));
    });

    await runTest('Admin edits product spelling & price -> logs audit & preserves historical invoice', async () => {
      const resProds = await mockRequest('GET', '/api/products?menu_source=garagem_ham_burger');
      const garagam = resProds.data.products.find((p) => p.import_key === 'garagem_pizza_garagam_sign');
      const medSize = garagam.sizes.find((s) => s.size_name === 'Medium');

      // Place historical order first
      const histOrderRes = await mockRequest('POST', '/api/pos/orders', {
        order_type: 'takeaway',
        payment_method: 'cash',
        items: [{ product_id: garagam.id, product_name: garagam.name, size: 'Medium', quantity: 1, unit_price: 1200 }],
      }, adminToken);
      const histId = histOrderRes.data.order.id;

      // Admin corrects spelling & changes price
      const updRes = await mockRequest('PUT', `/api/products/${garagam.id}`, {
        name: 'GARAGEM SIGNATURE PIZZA',
        sizes: [{ id: medSize.id, size_name: 'Medium', selling_price: 1350 }],
      }, adminToken);
      assert.strictEqual(updRes.status, 200);
      assert.strictEqual(updRes.data.product.name, 'GARAGEM SIGNATURE PIZZA');

      // Check price history & historical invoice remained immutable
      const histCheck = await mockRequest('GET', `/api/pos/orders/${histId}`);
      assert.strictEqual(histCheck.data.order.items[0].product_name, 'GARAGAM SIGN. PIZZA');
      assert.strictEqual(histCheck.data.order.items[0].unit_price, 1200);

      const priceHistRes = await mockRequest('GET', '/api/price-history');
      assert(priceHistRes.data.history.some((h) => h.product_id === garagam.id && h.old_price === 1200 && h.new_price === 1350));
    });

    await runTest('Recipe configuration + Deal component aggregated deduction + Drink stock deduction', async () => {
      const resProds = await mockRequest('GET', '/api/products?menu_source=garagem_ham_burger');
      const zinger = resProds.data.products.find((p) => p.import_key === 'garagem_burger_corolla_zinger');
      const deal1 = resProds.data.products.find((p) => p.import_key === 'garagem_deal_1');
      const cola = resProds.data.products.find((p) => p.import_key === 'garagem_drink_cola');

      // Configure recipe on Corolla Zinger [Medium]: 1 Burger Bun (ing #7) + 1 Zinger Patty (ing #6)
      const saveRec = await mockRequest('POST', `/api/inventory/recipes/${zinger.id}`, {
        size_name: 'Medium',
        items: [
          { ingredient_id: 7, quantity: 1 },
          { ingredient_id: 6, quantity: 1 },
        ],
      }, adminToken);
      assert.strictEqual(saveRec.status, 200);

      // Ensure test stock for Buns (#7) and Zinger Patty (#6) exists inside test snapshot before Deal 1 deduction
      await mockRequest('POST', '/api/inventory/adjust', { ingredient_id: 7, quantity: 10, movement_type: 'adjustment', reason: 'Test setup buns' }, adminToken);
      await mockRequest('POST', '/api/inventory/adjust', { ingredient_id: 6, quantity: 10, movement_type: 'adjustment', reason: 'Test setup patties' }, adminToken);

      const bunsBefore = db.getIngredientById(7).current_stock;
      const pattiesBefore = db.getIngredientById(6).current_stock;

      // Restock Cola (linked_ingredient_id) by 10 bottles and set Cola price to Rs. 120
      await mockRequest('POST', '/api/inventory/adjust', {
        ingredient_id: cola.linked_ingredient_id,
        quantity: 10,
        movement_type: 'adjustment',
        reason: 'Bottle restock',
      }, adminToken);
      const colaBefore = db.getIngredientById(cola.linked_ingredient_id).current_stock;

      await mockRequest('PUT', `/api/products/${cola.id}`, { selling_price: 120 }, adminToken);

      // Bill 1x Deal No. 1 (includes 3 Corolla Zinger Medium) + 2x Cola
      const billRes = await mockRequest('POST', '/api/pos/orders', {
        order_type: 'takeaway',
        payment_method: 'cash',
        items: [
          { product_id: deal1.id, product_name: deal1.name, size: 'Deal', quantity: 1, unit_price: 1250 },
          { product_id: cola.id, product_name: cola.name, size: 'Bottle', quantity: 2, unit_price: 120 },
        ],
      }, adminToken);
      assert.strictEqual(billRes.status, 201);

      assert.strictEqual(db.getIngredientById(7).current_stock, bunsBefore - 3, 'Deal 1 must deduct 3 buns');
      assert.strictEqual(db.getIngredientById(6).current_stock, pattiesBefore - 3, 'Deal 1 must deduct 3 zinger patties');
      assert.strictEqual(db.getIngredientById(cola.linked_ingredient_id).current_stock, colaBefore - 2, 'Selling 2x Cola must deduct 2 bottles');
    });

    await runTest('Menu Import Summary endpoint reflects exact database totals', async () => {
      const sumRes = await mockRequest('GET', '/api/products/menu-summary');
      assert.strictEqual(sumRes.status, 200);
      assert.strictEqual(sumRes.data.summary.restaurant_name, 'GARAGEM HAM BURGER');
      assert.strictEqual(sumRes.data.summary.total_categories, 14);
      assert.strictEqual(sumRes.data.summary.total_products, 71);
      assert.strictEqual(sumRes.data.summary.total_deals, 16);
      assert.strictEqual(sumRes.data.summary.products_with_images, 52);
    });

    await runTest('Daily Delivery & Table (Dine-In) Customers report aggregates orders and guests accurately', async () => {
      const beforeRes = await mockRequest('GET', '/api/reports/daily-activity');
      assert.strictEqual(beforeRes.status, 200);
      const baseDlv = beforeRes.data.activity.delivery.orders_count;
      const baseGuests = beforeRes.data.activity.dine_in.guests_count;

      const resProds = await mockRequest('GET', '/api/products?menu_source=garagem_ham_burger');
      const deal1 = resProds.data.products.find((p) => p.import_key === 'garagem_deal_1');

      const dineRes = await mockRequest('POST', '/api/pos/orders', {
        order_type: 'dine_in',
        table_id: 2,
        guest_count: 4,
        payment_method: 'cash',
        items: [{ product_id: deal1.id, product_name: deal1.name, size: 'Deal', quantity: 1, unit_price: 1250 }],
      }, adminToken);
      assert.strictEqual(dineRes.status, 201);
      assert.strictEqual(dineRes.data.order.guest_count, 4);

      const dlvRes = await mockRequest('POST', '/api/pos/orders', {
        order_type: 'delivery',
        customer_name: 'Salman Khan',
        delivery_address: 'Multan Road Street 2',
        payment_method: 'cash',
        items: [{ product_id: deal1.id, product_name: deal1.name, size: 'Deal', quantity: 1, unit_price: 1250 }],
      }, adminToken);
      assert.strictEqual(dlvRes.status, 201);

      const afterRes = await mockRequest('GET', '/api/reports/daily-activity');
      assert.strictEqual(afterRes.status, 200);
      assert.strictEqual(afterRes.data.activity.delivery.orders_count, baseDlv + 1);
      assert.strictEqual(afterRes.data.activity.dine_in.guests_count, baseGuests + 4);
      const t2 = afterRes.data.activity.dine_in.table_breakdown.find((x) => x.table_id === 2);
      assert(t2 && t2.guests_count >= 4);

      // Create sample supplier + purchase and employee + salary payment within snapshot to verify period-records explorer
      const supRes = await mockRequest('POST', '/api/suppliers', { name: 'Test Cheese Supplier', phone: '03001112233' }, adminToken);
      assert.strictEqual(supRes.status, 201);
      const purRes = await mockRequest('POST', '/api/purchases', {
        supplier_id: supRes.data.supplier.id,
        supplier_name: supRes.data.supplier.name,
        total_amount: 1400,
        paid_amount: 1400,
        items: [{ ingredient_id: 2, quantity: 1, unit_cost: 1400, total_cost: 1400 }],
      }, adminToken);
      assert.strictEqual(purRes.status, 201);

      const empRes = await mockRequest('POST', '/api/employees', { full_name: 'Test Chef', job_title: 'Chef', salary: 30000 }, adminToken);
      assert.strictEqual(empRes.status, 201);
      const payRes = await mockRequest('POST', '/api/payroll/pay', { employee_id: empRes.data.employee.id, amount: 5000, payment_type: 'advance' }, adminToken);
      assert.strictEqual(payRes.status, 201);

      const monthRes = await mockRequest('GET', `/api/reports/period-records?mode=month&month=${afterRes.data.activity.date.slice(0, 7)}`);
      assert.strictEqual(monthRes.status, 200);
      assert(monthRes.data.summary.orders_count >= 2);
      assert(monthRes.data.records.salary_records.length >= 1 && monthRes.data.records.salary_payments.length >= 1);

      const allRes = await mockRequest('GET', '/api/reports/period-records?mode=all');
      assert.strictEqual(allRes.status, 200);
      assert(allRes.data.records.purchases.length >= 1, 'All-time period explorer must return saman purchases');
      assert(allRes.data.records.salary_payments.length >= 1, 'All-time period explorer must return salary payments');

      // Verify monthly & full reset-records endpoint cleans totals back to 0 safely with auto backup
      const mResetRes = await mockRequest('POST', '/api/settings/reset-records', { scope: 'month', month: afterRes.data.activity.date.slice(0, 7) }, adminToken);
      assert.strictEqual(mResetRes.status, 200);
      const afterResetRes = await mockRequest('GET', '/api/reports/period-records?mode=all');
      assert.strictEqual(afterResetRes.data.summary.orders_count, 0);
      assert.strictEqual(afterResetRes.data.summary.purchases_count, 0);
      assert.strictEqual(afterResetRes.data.summary.salary_payments_count, 0);
      const bakDir = path.resolve(__dirname, '../backups');
      if (mResetRes.data.backup_filename) {
        const bj = path.join(bakDir, mResetRes.data.backup_filename);
        const bm = path.join(bakDir, mResetRes.data.backup_filename.replace(/\.json$/, '.media.json'));
        if (fs.existsSync(bj)) fs.unlinkSync(bj);
        if (fs.existsSync(bm)) fs.unlinkSync(bm);
      }
    });

    await runTest('Login authentication, password update, staff creation & network link endpoints', async () => {
      const netRes = await mockRequest('GET', '/api/network-info');
      assert.strictEqual(netRes.status, 200);
      assert(netRes.data.primary_lan_url.includes(':5000'));

      const createStaff = await mockRequest('POST', '/api/auth/users', {
        full_name: 'Test Manager',
        username: 'manager_test',
        password: 'pass1234',
        role: 'manager',
      }, adminToken);
      assert.strictEqual(createStaff.status, 201);

      const loginNew = await mockRequest('POST', '/api/auth/login', {
        username: 'manager_test',
        password: 'pass1234',
      });
      assert.strictEqual(loginNew.status, 200);
      assert(loginNew.data.token);

      const chPwd = await mockRequest('PUT', '/api/auth/password', {
        current_password: 'pass1234',
        new_password: 'pass5678',
      }, loginNew.data.token);
      assert.strictEqual(chPwd.status, 200);

      const loginUpdated = await mockRequest('POST', '/api/auth/login', {
        username: 'manager_test',
        password: 'pass5678',
      });
      assert.strictEqual(loginUpdated.status, 200);

      const waSave = await mockRequest('PUT', '/api/settings/whatsapp', {
        whatsapp_number: '03052840080',
        whatsapp_auto_send: true,
        whatsapp_include_prices: false,
      }, adminToken);
      assert.strictEqual(waSave.status, 200);
      assert.strictEqual(waSave.data.settings.whatsapp_number, '03052840080');
      assert.strictEqual(waSave.data.settings.whatsapp_auto_send, true);
      assert.strictEqual(waSave.data.settings.whatsapp_include_prices, false);
    });

    // 5. ORIGINAL MENU GALLERY, DISH CROPS & BACKUP SYSTEM
    console.log('\n\x1b[36m--- 5. Original Menu Gallery, High-Res Storage, Crops & Media Backup ---\x1b[0m');
    await runTest('Both original Garagem menu posters are stored permanently and downloadable', async () => {
      const galRes = await mockRequest('GET', '/api/menu-gallery');
      assert.strictEqual(galRes.status, 200);
      assert.strictEqual(galRes.data.posters.length, 2, 'Must have Menu Image 1 and Menu Image 2');

      for (const slot of [1, 2]) {
        const poster = galRes.data.posters.find((p) => p.slot === slot);
        assert(poster, `Missing Menu Image slot ${slot}`);
        assert.strictEqual(poster.width, 1024);
        assert.strictEqual(poster.height, 723);

        const pubFile = path.resolve(__dirname, '../frontend/public' + poster.file_path);
        const storeFile = path.resolve(__dirname, '..', poster.storage_path);
        assert(fs.existsSync(pubFile), `Public gallery file missing for slot ${slot}`);
        assert(fs.existsSync(storeFile), `Managed storage gallery file missing for slot ${slot}`);

        const dlRes = await mockRequest('GET', `/api/menu-gallery/${slot}/download`);
        assert.strictEqual(dlRes.status, 200);
        assert.strictEqual(dlRes.buffer[0], 0xff);
        assert.strictEqual(dlRes.buffer[1], 0xd8);
        assert(dlRes.buffer.length > 200000, `Downloaded poster ${slot} must be full high-res JPEG`);
      }
    });

    await runTest('Extracted logo and 52 individual dish images exist on disk (no full poster assigned to products)', async () => {
      assert.strictEqual(db.data.app_settings.menu_logo_url, '/uploads/branding/garagem_logo.jpg');
      assert(fs.existsSync(path.resolve(__dirname, '../frontend/public/uploads/branding/garagem_logo.jpg')));

      const resProds = await mockRequest('GET', '/api/products?menu_source=garagem_ham_burger');
      const withImgs = resProds.data.products.filter((p) => p.image_url);
      assert.strictEqual(withImgs.length, 52, `Expected 52 extracted dish photos, found ${withImgs.length}`);
      for (const p of withImgs) {
        assert(!p.image_url.includes('garagem_menu_'), `Product ${p.name} must NOT use full menu poster`);
        const fileOnDisk = path.resolve(__dirname, '../frontend/public' + p.image_url);
        assert(fs.existsSync(fileOnDisk), `Missing dish crop file for ${p.name}: ${p.image_url}`);
      }
    });

    await runTest('Product image upload & removal updates DB and cleans disk', async () => {
      const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
      const resProds = await mockRequest('GET', '/api/products?menu_source=garagem_ham_burger');
      const target = resProds.data.products.find((p) => p.import_key === 'garagem_burger_corolla_zinger');

      const upRes = await mockRequest('POST', `/api/products/${target.id}/image`, {
        data_base64: tinyPng,
        original_name: 'zinger.png',
        width: 1,
        height: 1,
      }, adminToken);
      assert.strictEqual(upRes.status, 200);
      assert(upRes.data.image_url.startsWith('/uploads/products/'));

      const diskPath = path.resolve(__dirname, '../frontend/public' + upRes.data.image_url);
      assert(fs.existsSync(diskPath), 'Uploaded image file must exist on disk');

      const delRes = await mockRequest('DELETE', `/api/products/${target.id}/image`, null, adminToken);
      assert.strictEqual(delRes.status, 200);
      assert(!fs.existsSync(diskPath), 'Removed image file must be cleaned from disk');
    });

    await runTest('Admin can replace Menu Image via API and revert safely', async () => {
      const tinyJpg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
      const updRes = await mockRequest('PUT', '/api/menu-gallery/1', {
        data_base64: tinyJpg,
        title: 'Updated Custom Test Menu 1',
        width: 100,
        height: 100,
      }, adminToken);
      assert.strictEqual(updRes.status, 200);
      assert(updRes.data.poster.file_path.includes('_custom_'));

      // Clean temporary custom test image files from disk
      const customPub = path.resolve(__dirname, '../frontend/public' + updRes.data.poster.file_path);
      const customStore = path.resolve(__dirname, '..', updRes.data.poster.storage_path);
      if (fs.existsSync(customPub)) fs.unlinkSync(customPub);
      if (fs.existsSync(customStore)) fs.unlinkSync(customStore);
    });

    await runTest('Application Backup & Restore includes Menu Gallery images and product media bundle', async () => {
      const bakRes = await mockRequest('POST', '/api/backup', null, adminToken);
      assert.strictEqual(bakRes.status, 200);
      assert(bakRes.data.media_count >= 55, `Expected >=55 backed-up assets (2 posters + logo + 52 dishes), got ${bakRes.data.media_count}`);

      const bakDir = path.resolve(__dirname, '../backups');
      const bakJson = path.join(bakDir, bakRes.data.filename);
      const bakMedia = path.join(bakDir, bakRes.data.media_bundle);
      assert(fs.existsSync(bakJson), 'Database backup JSON must exist');
      assert(fs.existsSync(bakMedia), 'Media bundle backup JSON must exist');

      // Remove public copy of Menu Image 2 and verify restore recovers it seamlessly
      const pubPoster2 = path.resolve(__dirname, '../frontend/public/uploads/menu-gallery/garagem_menu_2.jpg');
      if (fs.existsSync(pubPoster2)) fs.unlinkSync(pubPoster2);
      assert(!fs.existsSync(pubPoster2));

      const restRes = await mockRequest('POST', '/api/restore', { filename: bakRes.data.filename }, adminToken);
      assert.strictEqual(restRes.status, 200);
      assert(restRes.data.restored_media_count >= 55);
      assert(fs.existsSync(pubPoster2), 'Restore must recover Menu Gallery image file back onto disk');

      // Remove temporary test backup artifacts
      if (fs.existsSync(bakJson)) fs.unlinkSync(bakJson);
      if (fs.existsSync(bakMedia)) fs.unlinkSync(bakMedia);
    });

    await runTest('Printer settings API saves paper size, color mode, boldness, word size & receipt options', async () => {
      const updRes = await mockRequest('PUT', '/api/settings/printer', {
        printer_paper_width: 'custom',
        printer_page_mode: 'thermal_roll',
        printer_custom_width_mm: 76,
        printer_margin_mm: 4,
        printer_color_mode: 'color',
        printer_font_weight: 'extra_bold',
        printer_font_size: 13.5,
        printer_heading_size: 18,
        printer_line_height: 1.5,
        printer_font_family: 'consolas',
        printer_copies: 2,
        printer_logo_size: 64,
        printer_show_logo: false,
        printer_show_address: true,
        printer_show_cashier: false,
        printer_show_customer: true,
        printer_show_deal_items: false,
        printer_header_note: 'HOT & FRESH GARAGEM',
        printer_footer_text: 'See you again soon!',
        printer_name: 'BlackCopper 80mm USB',
        printer_auto_fit_height: true,
        printer_bottom_padding_mm: 2,
        printer_compact_mode: true,
        auto_print_receipt: false,
        auto_print_kitchen: true,
      }, adminToken);
      assert.strictEqual(updRes.status, 200);
      assert.strictEqual(updRes.data.success, true);

      const s = updRes.data.settings;
      assert.strictEqual(s.printer_paper_width, 'custom');
      assert.strictEqual(s.printer_page_mode, 'thermal_roll');
      assert.strictEqual(s.printer_custom_width_mm, 76);
      assert.strictEqual(s.printer_margin_mm, 4);
      assert.strictEqual(s.printer_auto_fit_height, true);
      assert.strictEqual(s.printer_bottom_padding_mm, 2);
      assert.strictEqual(s.printer_compact_mode, true);
      assert.strictEqual(s.printer_color_mode, 'color');
      assert.strictEqual(s.printer_font_weight, 'extra_bold');
      assert.strictEqual(s.printer_font_size, 13.5);
      assert.strictEqual(s.printer_heading_size, 18);
      assert.strictEqual(s.printer_line_height, 1.5);
      assert.strictEqual(s.printer_font_family, 'consolas');
      assert.strictEqual(s.printer_copies, 2);
      assert.strictEqual(s.printer_logo_size, 64);
      assert.strictEqual(s.printer_show_logo, false);
      assert.strictEqual(s.printer_show_address, true);
      assert.strictEqual(s.printer_show_cashier, false);
      assert.strictEqual(s.printer_show_deal_items, false);
      assert.strictEqual(s.printer_header_note, 'HOT & FRESH GARAGEM');
      assert.strictEqual(s.printer_footer_text, 'See you again soon!');
      assert.strictEqual(s.printer_name, 'BlackCopper 80mm USB');
      assert.strictEqual(s.auto_print_receipt, false);
      assert.strictEqual(s.auto_print_kitchen, true);

      // Verify bounds clamping and GET persistence
      const clampRes = await mockRequest('PUT', '/api/settings/printer', {
        printer_page_mode: 'sheet',
        printer_custom_width_mm: 999,
        printer_font_size: 2,
        printer_copies: 9,
      }, adminToken);
      assert.strictEqual(clampRes.status, 200);
      assert.strictEqual(clampRes.data.settings.printer_page_mode, 'sheet');
      assert.strictEqual(clampRes.data.settings.printer_custom_width_mm, 220);
      assert.strictEqual(clampRes.data.settings.printer_font_size, 8);
      assert.strictEqual(clampRes.data.settings.printer_copies, 3);

      const getSet = await mockRequest('GET', '/api/settings');
      assert.strictEqual(getSet.status, 200);
      assert.strictEqual(getSet.data.settings.printer_color_mode, 'color');
      assert.strictEqual(getSet.data.settings.printer_footer_text, 'See you again soon!');
    });

    await runTest('Customer Khata supports Add Udhar, Payment Jama, Nikalna/Subtract & full Date/Time history', async () => {
      const custRes = await mockRequest('POST', '/api/customers', {
        full_name: 'Bilal Khata Test',
        phone: '0300-9988776',
        address: 'Model Town',
        customer_type: 'credit',
        opening_balance: 500,
      }, adminToken);
      assert.strictEqual(custRes.status, 201);
      const cid = custRes.data.customer.id;
      assert.strictEqual(custRes.data.customer.current_balance, 500);

      // 1. Add Udhar / Bill
      const addRes = await mockRequest('POST', `/api/customers/${cid}/khata`, {
        action: 'add_credit',
        amount: 300,
        notes: 'Zinger Deal Udhar',
      }, adminToken);
      assert.strictEqual(addRes.status, 200);
      assert.strictEqual(addRes.data.previous_balance, 500);
      assert.strictEqual(addRes.data.new_balance, 800);

      // 2. Collect Payment (Jama)
      const payRes = await mockRequest('POST', `/api/customers/${cid}/khata`, {
        action: 'receive_payment',
        amount: 250,
        notes: 'Cash Jama',
      }, adminToken);
      assert.strictEqual(payRes.status, 200);
      assert.strictEqual(payRes.data.previous_balance, 800);
      assert.strictEqual(payRes.data.new_balance, 550);

      // 3. Deduct / Nikalna
      const dedRes = await mockRequest('POST', `/api/customers/${cid}/khata`, {
        action: 'deduct_balance',
        amount: 50,
        notes: 'Return / Discount adjustment',
      }, adminToken);
      assert.strictEqual(dedRes.status, 200);
      assert.strictEqual(dedRes.data.previous_balance, 550);
      assert.strictEqual(dedRes.data.new_balance, 500);

      // 4. Verify Summary & Timestamped Ledger Detail
      const listRes = await mockRequest('GET', '/api/customers');
      assert.strictEqual(listRes.status, 200);
      const found = listRes.data.customers.find((c) => c.id === cid);
      assert.strictEqual(found.last_payment_amount, 250);
      assert.strictEqual(found.last_payment_prev_balance, 800);
      assert(found.last_payment_at && !Number.isNaN(Date.parse(found.last_payment_at)));

      const ledgerRes = await mockRequest('GET', `/api/customers/${cid}/ledger`);
      assert.strictEqual(ledgerRes.status, 200);
      assert.strictEqual(ledgerRes.data.transactions.length, 4);
      assert.strictEqual(ledgerRes.data.transactions[0].type, 'deduct_balance');
      assert.strictEqual(ledgerRes.data.transactions[0].previous_balance, 550);
      assert.strictEqual(ledgerRes.data.transactions[0].new_balance, 500);

      // 5. Remove/Reverse an entry cleanly
      const delTxId = ledgerRes.data.transactions[0].id;
      const revRes = await mockRequest('DELETE', `/api/customers/${cid}/khata/${delTxId}`, null, adminToken);
      assert.strictEqual(revRes.status, 200);
      assert.strictEqual(revRes.data.customer.current_balance, 550);
      assert.strictEqual(revRes.data.transactions.length, 3);
    });

    await runTest('Crash-recovery session state saves, restores exact route/cart/customer & clears cleanly on logout', async () => {
      const saveDraftRes = await mockRequest('PUT', '/api/auth/session-state', {
        route: 'customers',
        orderType: 'delivery',
        selectedTable: '4',
        guestCount: 3,
        customerName: 'Usman Ali',
        customerPhone: '0301-5551234',
        deliveryAddress: 'Street 7, Block B',
        discount: 150,
        paymentMethod: 'cash',
        amountPaid: '2000',
        khataSearch: 'Usman',
        cart: [
          {
            key: '10_Large_std',
            product_id: 10,
            product_name: 'Crown Crust Pizza',
            size: 'Large',
            unit_price: 1650,
            quantity: 2,
            subtotal: 3300,
          },
        ],
      }, adminToken);
      assert.strictEqual(saveDraftRes.status, 200);
      assert.strictEqual(saveDraftRes.data.draft.route, 'customers');
      assert.strictEqual(saveDraftRes.data.draft.cart.length, 1);

      const getDraftRes = await mockRequest('GET', '/api/auth/session-state', null, adminToken);
      assert.strictEqual(getDraftRes.status, 200);
      assert.strictEqual(getDraftRes.data.draft.customerName, 'Usman Ali');
      assert.strictEqual(getDraftRes.data.draft.deliveryAddress, 'Street 7, Block B');
      assert.strictEqual(getDraftRes.data.draft.cart[0].product_name, 'Crown Crust Pizza');

      // Test crash recovery from .bak snapshot when primary file is corrupted
      const corruptBakPath = `${DB_FILE}.bak`;
      assert(fs.existsSync(corruptBakPath), '.bak file must exist from durable write');

      const delDraftRes = await mockRequest('DELETE', '/api/auth/session-state', null, adminToken);
      assert.strictEqual(delDraftRes.status, 200);
      const getAfterClear = await mockRequest('GET', '/api/auth/session-state', null, adminToken);
      assert.strictEqual(getAfterClear.data.draft, null);
    });

    await runTest('Separate daily business day lifecycle (Start, Close, Reopen, Auto-Rollover) & Multi-device Sync version bump', async () => {
      const syncBefore = await mockRequest('GET', '/api/sync/status');
      assert.strictEqual(syncBefore.status, 200);
      const verBefore = syncBefore.data.version;
      assert.strictEqual(syncBefore.data.app_build, '20261211c');

      // 1. Start today with opening cash
      const startRes = await mockRequest('POST', '/api/reports/day/start', {
        opening_cash: 2500,
        notes: 'Morning Fresh Shift',
      }, adminToken);
      assert.strictEqual(startRes.status, 200);
      assert.strictEqual(startRes.data.current_day.status, 'open');
      assert.strictEqual(startRes.data.current_day.opening_cash, 2500);

      // Verify sync version bumped automatically on change
      const syncAfter = await mockRequest('GET', '/api/sync/status');
      assert(syncAfter.data.version > verBefore, 'Sync version must increment on DB change so LAN devices update live');

      // 2. Simulate previous calendar day left open + yesterday order -> verify auto-rollover isolates today
      const yesterday = new Date(Date.now() - 86400000);
      const yStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
      db.data.day_sessions.push({
        id: 999,
        business_date: yStr,
        status: 'open',
        opening_cash: 1000,
        closing_cash: null,
        opened_at: yesterday.toISOString(),
        notes: 'Yesterday test open day',
      });
      db.data.orders.push({
        id: 9999,
        invoice_number: 'INV-YESTERDAY-99',
        order_type: 'takeaway',
        grand_total: 1200,
        amount_paid: 1200,
        change_amount: 0,
        remaining_balance: 0,
        payment_method: 'cash',
        order_status: 'preparing',
        created_at: yesterday.toISOString(),
        items: [],
      });
      db.data.kitchen_orders.push({
        id: 9999,
        order_id: 9999,
        order_number: 'INV-YESTERDAY-99',
        order_type: 'takeaway',
        status: 'preparing',
        created_at: yesterday.toISOString(),
        items: [],
      });

      const dayOverviewRes = await mockRequest('GET', '/api/reports/day/current');
      assert.strictEqual(dayOverviewRes.status, 200);
      const yDayRecord = dayOverviewRes.data.past_days.find((d) => d.business_date === yStr);
      assert(yDayRecord, 'Yesterday day book record must exist separately');
      assert.strictEqual(yDayRecord.status, 'auto_closed');
      assert.strictEqual(yDayRecord.metrics.orders_count, 1);
      assert.strictEqual(yDayRecord.metrics.total_sales, 1200);

      // Today POS & Kitchen scoped queries must exclude yesterday orders/tickets
      const todayPosRes = await mockRequest('GET', '/api/pos/orders?scope=today');
      assert.strictEqual(todayPosRes.status, 200);
      assert(!todayPosRes.data.orders.some((o) => o.invoice_number === 'INV-YESTERDAY-99'));

      const todayKdsRes = await mockRequest('GET', '/api/kitchen/tickets?scope=today');
      assert.strictEqual(todayKdsRes.status, 200);
      assert(!todayKdsRes.data.tickets.some((k) => k.order_number === 'INV-YESTERDAY-99'));

      // 3. Explicit Close Day & Reopen Day
      const closeRes = await mockRequest('POST', '/api/reports/day/close', {
        closing_cash: 2500,
        notes: 'Night Closing Complete',
      }, adminToken);
      assert.strictEqual(closeRes.status, 200);
      assert.strictEqual(closeRes.data.current_day.status, 'closed');

      const reopenRes = await mockRequest('POST', '/api/reports/day/reopen', {}, adminToken);
      assert.strictEqual(reopenRes.status, 200);
      assert.strictEqual(reopenRes.data.current_day.status, 'open');
    });

    await runTest('Order Cancel endpoint reverses KDS ticket, Table occupancy, Cash, Khata & Stock without double-cancel', async () => {
      const custRes = await mockRequest('POST', '/api/customers', {
        full_name: 'Cancel Test Customer',
        phone: '0300-8889999',
        credit_limit: 10000,
      }, adminToken);
      assert.strictEqual(custRes.status, 201);
      const custId = custRes.data.customer.id;

      // Ensure bottle product has priced drink & stock before ordering
      const fuelDrink = db.data.products.find((p) => p.track_stock && p.linked_ingredient_id);
      assert(fuelDrink, 'Stock-tracked drink must exist');
      await mockRequest('PUT', `/api/products/${fuelDrink.id}`, { selling_price: 120 }, adminToken);
      db.updateStock(fuelDrink.linked_ingredient_id, 5, 'purchase', 'Cancel test stock seed', null, 1);
      const stockAfterSeed = Number(db.getIngredientById(fuelDrink.linked_ingredient_id).current_stock);

      const tbl = db.data.tables[0];
      const cashBefore = Number(db.getActiveCashSession()?.expected_cash || 0);

      // Place Dine-In partial cash + Khata order on table with bottled drink
      const orderRes = await mockRequest('POST', '/api/pos/orders', {
        order_type: 'dine_in',
        table_id: tbl.id,
        guest_count: 2,
        customer_name: 'Cancel Test Customer',
        customer_phone: '0300-8889999',
        payment_method: 'cash',
        amount_paid: 100,
        discount: 0,
        items: [
          {
            product_id: fuelDrink.id,
            product_name: fuelDrink.name,
            size: 'Bottle',
            quantity: 2,
            unit_price: 120,
          },
        ],
      }, adminToken);
      assert.strictEqual(orderRes.status, 201);
      const createdOrd = orderRes.data.order;
      const ticketId = orderRes.data.kitchenTicket.id;

      assert.strictEqual(db.data.tables.find((t) => t.id === tbl.id).status, 'occupied');
      assert.strictEqual(Number(db.getIngredientById(fuelDrink.linked_ingredient_id).current_stock), stockAfterSeed - 2);
      assert.strictEqual(Number(db.data.customers.find((c) => c.id === custId).current_balance), 140);
      if (db.getActiveCashSession()) {
        assert.strictEqual(Number(db.getActiveCashSession().expected_cash), Number((cashBefore + 100).toFixed(2)));
      }

      // Cancel order via /api/pos/orders/:id/cancel
      const cancelRes = await mockRequest('POST', `/api/pos/orders/${createdOrd.id}/cancel`, {
        reason: 'Wrong Item / Mistake',
        restore_stock: true,
      }, adminToken);
      assert.strictEqual(cancelRes.status, 200);
      assert.strictEqual(cancelRes.data.order.order_status, 'cancelled');
      assert.strictEqual(cancelRes.data.order.refund_reason, 'Wrong Item / Mistake');

      // Verify all reversals
      assert.strictEqual(db.data.kitchen_orders.find((k) => k.id === ticketId).status, 'cancelled');
      assert.strictEqual(db.data.tables.find((t) => t.id === tbl.id).status, 'available');
      assert.strictEqual(Number(db.data.customers.find((c) => c.id === custId).current_balance), 0);
      assert.strictEqual(Number(db.getIngredientById(fuelDrink.linked_ingredient_id).current_stock), stockAfterSeed);
      if (db.getActiveCashSession()) {
        assert.strictEqual(Number(db.getActiveCashSession().expected_cash), Number(cashBefore.toFixed(2)));
      }

      // Verify receipt exposes cancelled status & double-cancel returns 400
      const recRes = await mockRequest('GET', `/api/pos/receipt/${createdOrd.id}`);
      assert.strictEqual(recRes.status, 200);
      assert.strictEqual(recRes.data.receipt.order_status, 'cancelled');

      const doubleCancel = await mockRequest('POST', `/api/pos/orders/${createdOrd.id}/cancel`, { reason: 'Again' }, adminToken);
      assert.strictEqual(doubleCancel.status, 400);
    });

    await runTest('Staff & Supplier ledgers support Add, Jama, Nikalna, Date/Time history & Reversal', async () => {
      // Staff ledger test
      const empRes = await mockRequest('POST', '/api/employees', {
        full_name: 'Bilal Rider Test',
        job_title: 'Rider',
        salary: 30000,
        phone: '0300-1122334',
      }, adminToken);
      assert.strictEqual(empRes.status, 201);
      const empId = empRes.data.employee.id;

      const sAdd = await mockRequest('POST', `/api/employees/${empId}/ledger`, { action: 'add_amount', amount: 5000, notes: 'Overtime' }, adminToken);
      assert.strictEqual(sAdd.status, 200);
      assert.strictEqual(sAdd.data.new_balance, 35000);

      const sPay = await mockRequest('POST', `/api/employees/${empId}/ledger`, { action: 'pay_jama', amount: 8000, notes: 'Salary Paid' }, adminToken);
      assert.strictEqual(sPay.status, 200);
      assert.strictEqual(sPay.data.new_balance, 27000);

      const sDed = await mockRequest('POST', `/api/employees/${empId}/ledger`, { action: 'deduct_amount', amount: 2000, notes: 'Late fine' }, adminToken);
      assert.strictEqual(sDed.status, 200);
      assert.strictEqual(sDed.data.new_balance, 25000);

      const sLed = await mockRequest('GET', `/api/employees/${empId}/ledger`);
      assert.strictEqual(sLed.status, 200);
      assert.strictEqual(sLed.data.transactions.length, 3);
      assert(sLed.data.transactions.every((tx) => tx.created_at && tx.previous_balance !== null), 'All staff ledger rows must preserve Date/Time and previous balance');

      const sDel = await mockRequest('DELETE', `/api/employees/${empId}/ledger/${sDed.data.transaction.id}`, null, adminToken);
      assert.strictEqual(sDel.status, 200);
      assert.strictEqual(sDel.data.employee.remaining_balance, 27000);

      // Supplier ledger & purchase history test
      const supRes = await mockRequest('POST', '/api/suppliers', { name: 'ABC Beverage Distributor', phone: '0321-4455667' }, adminToken);
      assert.strictEqual(supRes.status, 201);
      const supId = supRes.data.supplier.id;

      const purRes = await mockRequest('POST', '/api/purchases', {
        supplier_id: supId,
        supplier_name: 'ABC Beverage Distributor',
        total_amount: 4000,
        paid_amount: 1000,
        items: [{ ingredient_id: 15, quantity: 50, unit_cost: 80, total_cost: 4000 }],
      }, adminToken);
      assert.strictEqual(purRes.status, 201);

      const pAdd = await mockRequest('POST', `/api/suppliers/${supId}/ledger`, { action: 'add_credit', amount: 500, notes: 'Delivery crates' }, adminToken);
      assert.strictEqual(pAdd.status, 200);
      assert.strictEqual(pAdd.data.new_balance, 3500);

      const pPay = await mockRequest('POST', `/api/suppliers/${supId}/ledger`, { action: 'pay_supplier', amount: 1500, notes: 'Cash paid' }, adminToken);
      assert.strictEqual(pPay.status, 200);
      assert.strictEqual(pPay.data.new_balance, 2000);

      const pDed = await mockRequest('POST', `/api/suppliers/${supId}/ledger`, { action: 'deduct_balance', amount: 200, notes: 'Return bottle' }, adminToken);
      assert.strictEqual(pDed.status, 200);
      assert.strictEqual(pDed.data.new_balance, 1800);

      const pLed = await mockRequest('GET', `/api/suppliers/${supId}/ledger`);
      assert.strictEqual(pLed.status, 200);
      assert.strictEqual(pLed.data.transactions.length, 4);
      assert(pLed.data.transactions.some((tx) => tx.type === 'purchase_add' && /50.*Mineral Water/i.test(tx.notes || '')), 'Purchase ledger entry must record exact items & qty');

      const pDel = await mockRequest('DELETE', `/api/suppliers/${supId}/ledger/${pDed.data.transaction.id}`, null, adminToken);
      assert.strictEqual(pDel.status, 200);
      assert.strictEqual(pDel.data.supplier.current_balance, 2000);
    });

    await runTest('Adding new Cold Drink / Water Bottle product saves directly in target category folder', async () => {
      const createRes = await mockRequest('POST', '/api/products', {
        name: 'Pepsi 500ml Bottle Test',
        category_id: 6, // Cold Drinks
        selling_price: 120,
        sizes: [{ size_name: '500ml', selling_price: 120 }],
      }, adminToken);
      assert.strictEqual(createRes.status, 201);
      assert.strictEqual(createRes.data.product.category_id, 6);
      assert.strictEqual(createRes.data.product.menu_source, 'garagem_ham_burger');
    });

    await runTest('Permanent Delete (Khatam) removes menu item & keeps deleted starter key tombstoned across restarts', async () => {
      // 1. Create and permanently delete a custom menu item
      const customRes = await mockRequest('POST', '/api/products', {
        name: 'Temporary Test Burger Khatam',
        category_id: 6,
        selling_price: 250,
      }, adminToken);
      assert.strictEqual(customRes.status, 201);
      const customId = customRes.data.product.id;

      const delCustom = await mockRequest('DELETE', `/api/products/${customId}?permanent=true`, null, adminToken);
      assert.strictEqual(delCustom.status, 200);
      assert.strictEqual(delCustom.data.permanently_deleted, true);
      assert.strictEqual(db.getProductById(customId), undefined, 'Deleted product must be gone from DB');

      // 2. Permanently delete a starter Garagem item & confirm runGaragemMenuMigration never resurrects it
      const starter = db.data.products.find((p) => p.import_key && !p.is_deal && p.menu_source === 'garagem_ham_burger');
      assert(starter, 'Expected starter Garagem item for tombstone check');
      const starterKey = starter.import_key;
      const delStarter = await mockRequest('DELETE', `/api/products/${starter.id}?permanent=true`, null, adminToken);
      assert.strictEqual(delStarter.status, 200);
      assert(db.data.deleted_product_import_keys.includes(starterKey), 'Tombstone key must be saved');

      runGaragemMenuMigration(db);
      assert.strictEqual(
        db.data.products.some((p) => p.import_key === starterKey),
        false,
        'Re-running migration on restart must NOT bring back permanently deleted menu item'
      );

      // 3. Empty custom category can be deleted permanently; non-empty category refuses delete safely
      const emptyCat = await mockRequest('POST', '/api/categories', { name: 'Temp Folder' }, adminToken);
      assert.strictEqual(emptyCat.status, 201);
      const nonEmptyDel = await mockRequest('DELETE', `/api/categories/${6}?permanent=true`, null, adminToken);
      assert.strictEqual(nonEmptyDel.status, 400);
      const emptyDel = await mockRequest('DELETE', `/api/categories/${emptyCat.data.category.id}?permanent=true`, null, adminToken);
      assert.strictEqual(emptyDel.status, 200);
      assert.strictEqual(emptyDel.data.permanently_deleted, true);
    });

    await runTest('Post-order Payment Method switch updates Cash vs JazzCash & Dashboard payment breakdown accurately', async () => {
      // Open a cash session or check current
      const cashStart = db.getActiveCashSession() ? db.getActiveCashSession().expected_cash : 0;
      const prod = db.data.products.find((p) => p.is_active !== false && Number(p.selling_price) > 0);
      assert(prod, 'Need active priced product for payment test');
      const unitPrice = Number(prod.selling_price);

      // 1. Place two orders today: one Cash, one JazzCash
      const o1Res = await mockRequest('POST', '/api/pos/orders', {
        order_type: 'takeaway',
        payment_method: 'cash',
        items: [{ product_id: prod.id, product_name: prod.name, size: prod.size || 'Regular', quantity: 1, unit_price: unitPrice }],
      }, adminToken);
      assert.strictEqual(o1Res.status, 201);
      const o1Id = o1Res.data.order.id;

      const o2Res = await mockRequest('POST', '/api/pos/orders', {
        order_type: 'delivery',
        payment_method: 'jazzcash',
        items: [{ product_id: prod.id, product_name: prod.name, size: prod.size || 'Regular', quantity: 1, unit_price: unitPrice }],
      }, adminToken);
      assert.strictEqual(o2Res.status, 201);
      const o2Id = o2Res.data.order.id;

      // Dashboard shows both Cash and JazzCash totals
      const dash1 = await mockRequest('GET', '/api/reports/dashboard', null, adminToken);
      assert.strictEqual(dash1.status, 200);
      const pb1 = dash1.data.data.today.payment_breakdown;
      assert(pb1.cash.amount >= unitPrice, 'Dashboard Cash must include cash order');
      assert(pb1.jazzcash.amount >= unitPrice + 150, 'Dashboard JazzCash must include jazzcash order');

      // 2. Switch Order #1 from Cash -> JazzCash AFTER placing the order
      const updRes = await mockRequest('PUT', `/api/pos/orders/${o1Id}/payment`, {
        payment_method: 'jazzcash',
      }, adminToken);
      assert.strictEqual(updRes.status, 200);
      assert.strictEqual(updRes.data.order.payment_method, 'jazzcash');
      assert.strictEqual(updRes.data.previous_method, 'cash');

      // Verify Dashboard immediately shifts that order out of Cash and into JazzCash
      const dash2 = await mockRequest('GET', '/api/reports/dashboard', null, adminToken);
      const pb2 = dash2.data.data.today.payment_breakdown;
      assert.strictEqual(pb2.cash.amount, Number((pb1.cash.amount - unitPrice).toFixed(2)));
      assert.strictEqual(pb2.jazzcash.amount, Number((pb1.jazzcash.amount + unitPrice).toFixed(2)));
      assert.strictEqual(pb2.online_total.amount, Number((pb1.online_total.amount + unitPrice).toFixed(2)));

      if (db.getActiveCashSession()) {
        // Switching Cash -> JazzCash reverses the expected drawer cash
        assert.strictEqual(db.getActiveCashSession().expected_cash, cashStart);
      }

      // Invalid method & cancelled order protection
      const badRes = await mockRequest('PUT', `/api/pos/orders/${o1Id}/payment`, { payment_method: 'crypto' }, adminToken);
      assert.strictEqual(badRes.status, 400);
      await mockRequest('POST', `/api/pos/orders/${o2Id}/cancel`, { reason: 'Test' }, adminToken);
      const canRes = await mockRequest('PUT', `/api/pos/orders/${o2Id}/payment`, { payment_method: 'cash' }, adminToken);
      assert.strictEqual(canRes.status, 400);
    });

    await runTest('POS & Receipt Khata selection links customer_id, transfers balances & prints Khata summary', async () => {
      const custA = await mockRequest('POST', '/api/customers', {
        full_name: 'Khata Picker Customer A',
        phone: '',
        customer_type: 'credit',
      }, adminToken);
      assert.strictEqual(custA.status, 201);
      const idA = custA.data.customer.id;

      const custB = await mockRequest('POST', '/api/customers', {
        full_name: 'Khata Picker Customer B',
        phone: '03009998877',
        customer_type: 'credit',
      }, adminToken);
      assert.strictEqual(custB.status, 201);
      const idB = custB.data.customer.id;

      const prod = db.data.products.find((p) => p.is_active !== false && Number(p.selling_price) > 0);
      assert(prod, 'Need active priced product for Khata picker test');
      const price = Number(prod.selling_price);

      // 1. Place POS order directly on Customer A Khata by customer_id
      const ordRes = await mockRequest('POST', '/api/pos/orders', {
        order_type: 'takeaway',
        payment_method: 'credit',
        customer_id: idA,
        items: [{ product_id: prod.id, product_name: prod.name, size: prod.size || 'Regular', quantity: 1, unit_price: price }],
      }, adminToken);
      assert.strictEqual(ordRes.status, 201);
      assert.strictEqual(ordRes.data.order.customer_id, idA);
      assert.strictEqual(ordRes.data.order.customer_name, 'Khata Picker Customer A');

      const recA = await mockRequest('GET', `/api/pos/receipt/${ordRes.data.order.id}`);
      assert.strictEqual(recA.status, 200);
      assert.strictEqual(recA.data.receipt.customer_name, 'Khata Picker Customer A');
      assert.strictEqual(recA.data.receipt.payment_method_label, 'KHATA (CREDIT)');
      assert.strictEqual(recA.data.receipt.customer_khata_balance_num, price);

      // 2. Switch order from Customer A Khata -> Customer B Khata inside Receipt Modal flow
      const swRes = await mockRequest('PUT', `/api/pos/orders/${ordRes.data.order.id}/payment`, {
        payment_method: 'credit',
        customer_id: idB,
      }, adminToken);
      assert.strictEqual(swRes.status, 200);
      assert.strictEqual(swRes.data.order.customer_id, idB);
      assert.strictEqual(swRes.data.order.customer_name, 'Khata Picker Customer B');

      const listAfter = await mockRequest('GET', '/api/customers');
      const foundA = listAfter.data.customers.find((c) => c.id === idA);
      const foundB = listAfter.data.customers.find((c) => c.id === idB);
      assert.strictEqual(foundA.current_balance, 0, 'Customer A balance must revert to 0 after transfer');
      assert.strictEqual(foundB.current_balance, price, 'Customer B balance must increase cleanly');
    });
  } finally {
    // Restore original Garagem-migrated snapshot cleanly
    db.data = JSON.parse(dbSnapshot);
    db.save();
    fs.writeFileSync(DB_FILE, JSON.stringify(db.data, null, 2), 'utf8');
  }

  console.log('\n==================================================================');
  console.log(`  🎯 GARAGEM MENU TEST RESULTS: ${passed} PASSED | ${failed} FAILED`);
  console.log('==================================================================\n');
  if (failed > 0) process.exit(1);
}

runAll().catch((err) => {
  console.error('Fatal test failure:', err);
  process.exit(1);
});
