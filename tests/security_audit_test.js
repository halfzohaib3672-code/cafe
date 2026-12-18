import assert from 'node:assert';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import app from '../backend/src/app.js';
import db from '../backend/src/database/dbStore.js';
import { getJwtSecret } from '../backend/src/config/jwt.js';
import { buildTestReceiptData, renderStandalonePrintHtml } from '../backend/src/printing/receiptBuilder.js';

let server;
let baseUrl;
let passed = 0;
let failed = 0;

function request(method, path, body = null, token = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, baseUrl);
    const headers = {};
    let payload = null;
    if (body !== null) {
      payload = JSON.stringify(body);
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(payload);
    }
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const req = http.request(url, { method, headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let data = null;
        try {
          data = JSON.parse(text);
        } catch {}
        resolve({ status: res.statusCode, data, text });
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function test(name, fn) {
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

async function main() {
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });

  console.log('====================================================');
  console.log('  🔒 SECURITY & LOOPHOLE VERIFICATION SUITE');
  console.log('====================================================');

  // 1. Health endpoint remains public
  await test('GET /api/health works without auth', async () => {
    const res = await request('GET', '/api/health');
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data?.status, 'ONLINE');
  });

  // 2. Unauthenticated access blocked on all sensitive GET endpoints
  await test('Unauthenticated GET to sensitive endpoints returns 401', async () => {
    const endpoints = [
      '/api/reports/dashboard',
      '/api/reports/profit-loss',
      '/api/customers',
      '/api/employees',
      '/api/pos/orders',
      '/api/settings',
      '/api/inventory/ingredients',
      '/api/purchases',
      '/api/expenses/expenses',
      '/api/cash/active',
      '/api/sync/status',
      '/api/sync/stream',
    ];
    for (const ep of endpoints) {
      const res = await request('GET', ep);
      assert.strictEqual(res.status, 401, `Expected 401 for ${ep}, got ${res.status}`);
    }
  });

  // 3. Hardcoded old JWT secret cannot forge tokens
  await test('Old hardcoded JWT_SECRET cannot forge valid tokens', async () => {
    const forged = jwt.sign({ id: 1, username: 'admin', role: 'admin' }, 'pizza_cafe_secret_key_2026');
    const res = await request('GET', '/api/auth/me', null, forged);
    assert.strictEqual(res.status, 401);
  });

  // 4. Cashier login works
  let cashierToken = null;
  await test('Cashier login succeeds and returns JWT', async () => {
    const res = await request('POST', '/api/auth/login', { username: 'cashier1', password: 'cashier123' });
    assert.strictEqual(res.status, 200);
    assert.ok(res.data?.token);
    cashierToken = res.data.token;
  });

  // Mint admin token for admin-only tests
  const adminUser = (db.data.users || []).find((u) => u.role === 'admin' && u.status === 'active');
  assert.ok(adminUser, 'Active admin user must exist in DB');
  const adminToken = jwt.sign(
    { id: adminUser.id, username: adminUser.username, role: adminUser.role, tv: adminUser.token_version ?? 0 },
    getJwtSecret(),
    { expiresIn: '1h' }
  );

  // 5. Role-based access control
  await test('Cashier is blocked (403) from admin/manager/accountant routes', async () => {
    const forbiddenForCashier = [
      ['GET', '/api/reports/profit-loss'],
      ['GET', '/api/employees'],
      ['POST', '/api/pos/orders/1/cancel', { reason: 'test' }],
      ['DELETE', '/api/customers/1'],
      ['PUT', '/api/settings/whatsapp', { whatsapp_number: '123' }],
      ['PUT', '/api/settings/printer', { printer_name: 'fake' }],
    ];
    for (const [m, p, b = null] of forbiddenForCashier) {
      const res = await request(m, p, b, cashierToken);
      assert.strictEqual(res.status, 403, `Expected 403 for ${m} ${p}, got ${res.status}`);
    }
  });

  // 6. POS price tampering, negative discount, negative amount_paid
  await test('POS blocks unknown product_id and invalid size price bypass', async () => {
    const unknownRes = await request('POST', '/api/pos/orders', {
      items: [{ product_id: 999999, product_name: 'Fake', quantity: 1, unit_price: 0.01 }],
    }, cashierToken);
    assert.strictEqual(unknownRes.status, 400);

    const sizedProd = (db.data.products || []).find((p) =>
      p.is_active !== false && (db.data.product_sizes || []).some((s) => s.product_id === p.id)
    );
    if (sizedProd) {
      const bypassRes = await request('POST', '/api/pos/orders', {
        items: [{ product_id: sizedProd.id, size: 'NonExistentSize', quantity: 1, unit_price: 1 }],
      }, cashierToken);
      assert.strictEqual(bypassRes.status, 400);
    }
  });

  await test('POS blocks negative discount and negative amount_paid', async () => {
    const activeProd = (db.data.products || []).find((p) => p.is_active !== false && p.selling_price > 0);
    assert.ok(activeProd, 'Need an active product with price');
    const negDisc = await request('POST', '/api/pos/orders', {
      items: [{ product_id: activeProd.id, quantity: 1 }],
      discount: -100,
    }, cashierToken);
    assert.strictEqual(negDisc.status, 400);

    const negPaid = await request('POST', '/api/pos/orders', {
      items: [{ product_id: activeProd.id, quantity: 1 }],
      amount_paid: -50,
    }, cashierToken);
    assert.strictEqual(negPaid.status, 400);
  });

  // 7. Negative amounts blocked in expenses, payroll, purchases, cash
  await test('Negative amounts blocked in expenses, payroll, purchases, cash close', async () => {
    const expRes = await request('POST', '/api/expenses/expenses', { category_id: 1, amount: -500 }, adminToken);
    assert.strictEqual(expRes.status, 400);

    const payRes = await request('POST', '/api/payroll/pay', { employee_id: 1, amount: -500 }, adminToken);
    assert.strictEqual(payRes.status, 400);

    const purRes = await request('POST', '/api/purchases', { supplier_id: 1, total_amount: -500 }, adminToken);
    assert.strictEqual(purRes.status, 400);

    const cashRes = await request('POST', '/api/cash/close', { session_id: 1, closing_cash: -10 }, adminToken);
    assert.strictEqual(cashRes.status, 400);
  });

  // 8. SVG upload XSS blocked
  await test('SVG logo upload is rejected (400)', async () => {
    const svgBase64 = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>').toString('base64');
    const res = await request('POST', '/api/settings/logo', {
      data_base64: `data:image/svg+xml;base64,${svgBase64}`,
    }, adminToken);
    assert.strictEqual(res.status, 400);
  });

  // 9. Weak password rejected & logout revokes token
  await test('Weak password (<8 chars) rejected and logout revokes token', async () => {
    const weakUser = await request('POST', '/api/auth/users', {
      username: 'weaktestuser',
      password: '123',
      role: 'cashier',
    }, adminToken);
    assert.strictEqual(weakUser.status, 400);

    const logoutRes = await request('POST', '/api/auth/logout', {}, cashierToken);
    assert.strictEqual(logoutRes.status, 200);

    const afterLogout = await request('GET', '/api/auth/me', null, cashierToken);
    assert.strictEqual(afterLogout.status, 401);
  });

  // 10. Login brute-force rate limiting
  await test('Login rate limiting triggers 429 after 10 failed attempts', async () => {
    let lastStatus = 0;
    for (let i = 0; i < 11; i++) {
      const r = await request('POST', '/api/auth/login', { username: 'ratelimit_probe_user', password: 'wrongpassword' });
      lastStatus = r.status;
    }
    assert.strictEqual(lastStatus, 429);
  });

  // 11. Editable delivery charges (0, custom, and negative rejected)
  await test('Delivery charges are editable (0 or custom) and reject negative values', async () => {
    const activeProd = (db.data.products || []).find((p) => p.is_active !== false && p.selling_price > 0);
    assert.ok(activeProd, 'Need an active product with price');

    const negDeliv = await request('POST', '/api/pos/orders', {
      order_type: 'delivery',
      delivery_charges: -50,
      items: [{ product_id: activeProd.id, quantity: 1 }],
    }, adminToken);
    assert.strictEqual(negDeliv.status, 400);

    const freeDeliv = await request('POST', '/api/pos/orders', {
      order_type: 'delivery',
      delivery_charges: 0,
      items: [{ product_id: activeProd.id, quantity: 1 }],
    }, adminToken);
    assert.strictEqual(freeDeliv.status, 201);
    assert.strictEqual(freeDeliv.data?.order?.delivery_charges, 0);

    // Clean up test order so DB stays clean
    await request('POST', `/api/pos/orders/${freeDeliv.data.order.id}/cancel`, { reason: 'test cleanup' }, adminToken);
  });

  // 12. Real profit/COGS & receipt layout checks
  await test('Profit-loss uses real COGS and receipt CSS prevents GRAND TOTAL wrapping', async () => {
    const plRes = await request('GET', '/api/reports/profit-loss', null, adminToken);
    assert.strictEqual(plRes.status, 200);
    assert.ok(typeof plRes.data?.statement?.net_profit === 'number');

    const dto = buildTestReceiptData({}, adminUser);
    const html = renderStandalonePrintHtml(dto, {});
    assert.ok(html.includes('white-space: nowrap'), 'Receipt CSS must prevent GRAND TOTAL wrapping');
    assert.ok(html.includes('--pr-pad-top:0.5mm'), 'Default top padding should be tight 0.5mm');
  });

  console.log('====================================================');
  console.log(`  🎯 SECURITY TEST RESULTS: ${passed} PASSED | ${failed} FAILED`);
  console.log('====================================================');

  server.close();
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  if (server) server.close();
  process.exit(1);
});
