import app from '../backend/src/app.js';
import db from '../backend/src/database/dbStore.js';
import assert from 'node:assert';
import { EventEmitter } from 'node:events';

// In-memory HTTP caller for sandboxed environments
function mockRequest(app, method, url, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = new EventEmitter();
    req.method = method;
    req.url = url;
    req.headers = { host: 'localhost:5000', ...headers };
    if (body) {
      req.headers['content-type'] = 'application/json';
    }

    const res = new EventEmitter();
    let resData = '';
    res.statusCode = 200;
    res._headers = {};

    res.setHeader = (k, v) => { res._headers[k.toLowerCase()] = v; };
    res.getHeader = (k) => res._headers[k.toLowerCase()];
    res.status = (code) => { res.statusCode = code; return res; };
    res.end = (chunk) => {
      if (chunk) resData += chunk;
      let parsed = null;
      try { parsed = JSON.parse(resData); } catch(e) {}
      resolve({ status: res.statusCode, data: parsed, text: resData });
    };
    res.json = (data) => {
      res.setHeader('content-type', 'application/json');
      resData = JSON.stringify(data);
      res.end(resData);
    };
    res.send = (text) => {
      resData = String(text);
      res.end(resData);
    };
    res.sendFile = (filePath) => {
      resolve({ status: 200, file: filePath });
    };

    app(req, res, (err) => {
      if (err) reject(err);
      else resolve({ status: res.statusCode, text: resData });
    });

    if (body) {
      req.emit('data', Buffer.from(JSON.stringify(body)));
    }
    req.emit('end');
  });
}

async function runDirectTests() {
  console.log('====================================================');
  console.log('  🍕 PIZZA CAFE — APP ROUTE & DISPATCH TEST');
  console.log('====================================================\n');

  // 1. Health check
  const health = await mockRequest(app, 'GET', '/api/health');
  assert.strictEqual(health.status, 200);
  assert.strictEqual(health.data.status, 'ONLINE');
  console.log('  [PASS] 1. GET /api/health -> Status ONLINE');

  // 2. Categories
  const categories = await mockRequest(app, 'GET', '/api/categories');
  assert.strictEqual(categories.status, 200);
  assert(categories.data.categories.length >= 11);
  console.log(`  [PASS] 2. GET /api/categories -> ${categories.data.categories.length} categories found`);

  // 3. Products
  const products = await mockRequest(app, 'GET', '/api/products');
  assert.strictEqual(products.status, 200);
  assert(products.data.products.length > 0);
  console.log(`  [PASS] 3. GET /api/products -> ${products.data.products.length} products loaded`);

  // 4. Tables
  const tables = await mockRequest(app, 'GET', '/api/tables');
  assert.strictEqual(tables.status, 200);
  assert.strictEqual(tables.data.tables.length, 10);
  console.log(`  [PASS] 4. GET /api/tables -> 10 dining tables verified`);

  // 5. Dashboard Reports
  const dashboard = await mockRequest(app, 'GET', '/api/reports/dashboard');
  assert.strictEqual(dashboard.status, 200);
  assert(dashboard.data.success);
  console.log('  [PASS] 5. GET /api/reports/dashboard -> KPI metrics verified');

  // 6. Daily Delivery & Table Customers Activity
  const dailyActivity = await mockRequest(app, 'GET', '/api/reports/daily-activity');
  assert.strictEqual(dailyActivity.status, 200);
  assert(dailyActivity.data.success && dailyActivity.data.activity);
  assert(typeof dailyActivity.data.activity.delivery.orders_count === 'number');
  assert(typeof dailyActivity.data.activity.dine_in.guests_count === 'number');
  console.log(`  [PASS] 6. GET /api/reports/daily-activity -> Delivery=${dailyActivity.data.activity.delivery.orders_count}, Table Guests=${dailyActivity.data.activity.dine_in.guests_count}`);

  // 7. Period Records Explorer (Salaries, Saman Purchases, Expenses, Stock, Orders by Date & Month)
  const periodRes = await mockRequest(app, 'GET', '/api/reports/period-records?mode=all');
  assert.strictEqual(periodRes.status, 200);
  assert(periodRes.data.success && periodRes.data.summary && periodRes.data.records);
  assert(Array.isArray(periodRes.data.records.purchases) && Array.isArray(periodRes.data.records.salary_payments));
  assert(Array.isArray(periodRes.data.records.expenses) && Array.isArray(periodRes.data.records.stock_movements));
  console.log(`  [PASS] 7. GET /api/reports/period-records -> Purchases=${periodRes.data.records.purchases.length}, Salaries=${periodRes.data.records.salary_payments.length}, Expenses=${periodRes.data.records.expenses.length}`);

  // 8. Network Share Link Info
  const netRes = await mockRequest(app, 'GET', '/api/network-info');
  assert.strictEqual(netRes.status, 200);
  assert(netRes.data.success && netRes.data.local_url && netRes.data.primary_lan_url);
  console.log(`  [PASS] 8. GET /api/network-info -> LAN=${netRes.data.primary_lan_url}`);

  // 9. SPA fallback
  const spa = await mockRequest(app, 'GET', '/pos');
  assert.strictEqual(spa.status, 200);
  assert(spa.file && spa.file.includes('index.html'));
  console.log('  [PASS] 9. GET /pos (SPA Client Route) -> index.html fallback confirmed');

  console.log('\n====================================================');
  console.log('  🎉 ALL 9 APP DISPATCH CHECKS PASSED WITH 100% SUCCESS');
  console.log('====================================================\n');
}

runDirectTests().catch((err) => {
  console.error('Test Failed:', err);
  process.exit(1);
});
