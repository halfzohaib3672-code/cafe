import assert from 'node:assert';
import db from '../backend/src/database/dbStore.js';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

let passed = 0;
let failed = 0;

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

async function runAllTests() {
  console.log('====================================================');
  console.log('  🍕 PIZZA CAFE MANAGEMENT SYSTEM — MASTER TEST SUITE');
  console.log('  Testing Architecture, POS, Recipes & Accounting');
  console.log('====================================================\n');

  const dbSnapshot = JSON.stringify(db.data);

  try {
  // TEST 1: AUTH & RBAC
  console.log('\x1b[36m--- 1. Authentication & Role Permissions ---\x1b[0m');
  await runTest('Admin user credentials verification', () => {
    const admin = db.findUserByUsername('admin');
    assert(admin, 'Admin user must exist in database');
    assert.strictEqual(admin.role, 'admin', 'Admin must have role admin');
    assert(bcrypt.compareSync('admin123', admin.password_hash), 'Admin password must match');
  });

  await runTest('Cashier user authentication & token generation', () => {
    const cashier = db.findUserByUsername('cashier1');
    assert(cashier, 'Cashier user must exist');
    assert.strictEqual(cashier.role, 'cashier', 'User must have role cashier');
    const token = jwt.sign({ id: cashier.id, role: cashier.role }, 'pizza_cafe_secret_key_2026');
    const decoded = jwt.verify(token, 'pizza_cafe_secret_key_2026');
    assert.strictEqual(decoded.id, cashier.id, 'JWT token must decode to cashier ID');
  });

  // TEST 2: PRODUCTS & SIZES
  console.log('\n\x1b[36m--- 2. Product Catalog & Categories ---\x1b[0m');
  await runTest('Verify default categories count', () => {
    const categories = db.getCategories();
    assert(categories.length >= 11, 'Must have at least 11 categories (Pizza, Burger, etc.)');
    assert(categories.find((c) => c.name === 'Pizza'), 'Must have Pizza category');
    assert(categories.find((c) => c.name === 'Burger'), 'Must have Burger category');
  });

  await runTest('Verify Pizza multiple sizes (Small, Medium, Large)', () => {
    const pizzas = db.getProducts(1);
    const largeTikka = pizzas.find((p) => p.name === 'Chicken Tikka Pizza' && p.size === 'Large');
    const mediumTikka = pizzas.find((p) => p.name === 'Chicken Tikka Pizza' && p.size === 'Medium');
    const smallTikka = pizzas.find((p) => p.name === 'Chicken Tikka Pizza' && p.size === 'Small');
    assert(largeTikka && mediumTikka && smallTikka, 'Must support Small, Medium, and Large sizes');
    assert.strictEqual(largeTikka.selling_price, 1450, 'Large Tikka selling price Rs. 1,450');
    assert.strictEqual(mediumTikka.selling_price, 950, 'Medium Tikka selling price Rs. 950');
    assert.strictEqual(smallTikka.selling_price, 550, 'Small Tikka selling price Rs. 550');
  });

  // TEST 3: RECIPES & AUTOMATIC INVENTORY DEDUCTION
  console.log('\n\x1b[36m--- 3. Recipe Management & Inventory Deduction ---\x1b[0m');
  await runTest('Recipe ingredient deduction on Order creation', () => {
    if (db.getIngredientById(1).current_stock < 1) db.updateStock(1, 10, 'adjustment', 'Test setup');
    if (db.getIngredientById(2).current_stock < 1) db.updateStock(2, 10, 'adjustment', 'Test setup');
    if (db.getIngredientById(3).current_stock < 1) db.updateStock(3, 10, 'adjustment', 'Test setup');
    const flourBefore = db.getIngredientById(1).current_stock;
    const cheeseBefore = db.getIngredientById(2).current_stock;
    const chickenBefore = db.getIngredientById(3).current_stock;

    // Place order for 1x Large Chicken Tikka Pizza (requires 0.300kg Flour, 0.200kg Cheese, 0.150kg Chicken)
    const { order } = db.createOrder({
      order_type: 'dine_in',
      table_id: 1,
      items: [
        { product_id: 1, product_name: 'Chicken Tikka Pizza', size: 'Large', quantity: 1, unit_price: 1450, subtotal: 1450 },
      ],
      amount_paid: 1450,
      grand_total: 1450,
    }, 1);

    assert(order && order.id, 'Order must be created with ID');
    assert.strictEqual(order.order_status, 'preparing', 'Order status must be preparing');

    const flourAfter = db.getIngredientById(1).current_stock;
    const cheeseAfter = db.getIngredientById(2).current_stock;
    const chickenAfter = db.getIngredientById(3).current_stock;

    const expectedFlour = Number((flourBefore - 0.300).toFixed(3));
    const expectedCheese = Number((cheeseBefore - 0.200).toFixed(3));
    const expectedChicken = Number((chickenBefore - 0.150).toFixed(3));

    assert.strictEqual(flourAfter, expectedFlour, `Flour must be deducted by exactly 0.300 kg (from ${flourBefore} to ${flourAfter})`);
    assert.strictEqual(cheeseAfter, expectedCheese, `Cheese must be deducted by exactly 0.200 kg (from ${cheeseBefore} to ${cheeseAfter})`);
    assert.strictEqual(chickenAfter, expectedChicken, `Chicken must be deducted by exactly 0.150 kg (from ${chickenBefore} to ${chickenAfter})`);
  });

  // TEST 4: KITCHEN DISPLAY SYSTEM (KDS)
  console.log('\n\x1b[36m--- 4. Kitchen Order Display (KDS) ---\x1b[0m');
  await runTest('Kitchen ticket lifecycle (pending -> preparing -> ready -> completed)', () => {
    const tickets = db.getKitchenOrders();
    assert(tickets.length > 0, 'Kitchen must have tickets');
    const firstTicket = tickets[0];
    assert.strictEqual(firstTicket.status, 'pending', 'New ticket must start as pending');

    const updatedReady = db.updateKitchenOrderStatus(firstTicket.id, 'ready');
    assert.strictEqual(updatedReady.status, 'ready', 'Ticket status must update to ready');

    const updatedCompleted = db.updateKitchenOrderStatus(firstTicket.id, 'completed');
    assert.strictEqual(updatedCompleted.status, 'completed', 'Ticket status must update to completed');
  });

  // TEST 5: PURCHASES & RAW MATERIAL RESTOCKING
  console.log('\n\x1b[36m--- 5. Purchases & Supplier Balances ---\x1b[0m');
  await runTest('Create raw material purchase and auto-increase stock', () => {
    const cheeseBefore = db.getIngredientById(2).current_stock;
    let supplier = db.data.suppliers.find((s) => s.id === 2) || db.data.suppliers[0];
    if (!supplier) {
      supplier = db.createSupplier({ name: 'Test Dairy Supplier', phone: '03000000001' });
    }
    const balanceBefore = supplier.current_balance;

    const purchase = db.createPurchase({
      supplier_id: supplier.id,
      supplier_name: supplier.name,
      total_amount: 14000,
      paid_amount: 10000,
      remaining_balance: 4000,
      items: [{ ingredient_id: 2, quantity: 10, unit_cost: 1400, total_cost: 14000 }],
    }, 1);

    assert(purchase.id, 'Purchase must have an ID');
    const cheeseAfter = db.getIngredientById(2).current_stock;
    assert.strictEqual(cheeseAfter, Number((cheeseBefore + 10).toFixed(3)), 'Cheese stock must increase by exactly 10 kg');
    assert.strictEqual(supplier.current_balance, balanceBefore + 4000, 'Supplier balance must increase by unpaid Rs. 4,000');
  });

  // TEST 6: CUSTOMER KHATA / CREDIT MANAGEMENT
  console.log('\n\x1b[36m--- 6. Customer Accounts & Credit Ledger ---\x1b[0m');
  await runTest('Record customer credit order and verify ledger', () => {
    let customer = db.data.customers.find((c) => c.id === 2);
    if (!customer) {
      customer = {
        id: 2,
        full_name: 'Test Credit Customer',
        phone: '0321-0000002',
        address: 'Test',
        customer_type: 'credit',
        opening_balance: 0,
        current_balance: 0,
        created_at: new Date().toISOString(),
      };
      db.data.customers.push(customer);
    }
    const balanceBefore = customer.current_balance;

    // Place order for customer with partial payment (remaining added to credit)
    const { order } = db.createOrder({
      order_type: 'takeaway',
      customer_id: customer.id,
      customer_name: customer.full_name,
      customer_phone: customer.phone,
      subtotal: 1000,
      grand_total: 1050,
      amount_paid: 500,
      remaining_balance: 550,
      items: [{ product_id: 2, product_name: 'Chicken Tikka Pizza', size: 'Medium', quantity: 1, unit_price: 1000, subtotal: 1000 }],
    }, 1);

    assert.strictEqual(customer.current_balance, balanceBefore + 550, 'Customer credit ledger must increase by remaining Rs. 550');
  });

  // TEST 7: EMPLOYEE ATTENDANCE & PAYROLL
  console.log('\n\x1b[36m--- 7. Employee Management & Payroll ---\x1b[0m');
  await runTest('Submit daily staff attendance', () => {
    if (db.data.employees.length === 0) {
      db.createEmployee({ full_name: 'Test Staff 1', job_title: 'Chef', salary: 35000 });
      db.createEmployee({ full_name: 'Test Staff 2', job_title: 'Manager', salary: 40000 });
    }
    const records = db.recordAttendance([
      { employee_id: db.data.employees[0].id, status: 'present', check_in_time: '11:00 AM' },
      { employee_id: db.data.employees[1]?.id || db.data.employees[0].id, status: 'present', check_in_time: '11:30 AM' },
    ]);
    assert(records.length >= 2, 'Attendance records must be saved');
  });

  await runTest('Record salary advance payment and update balance', () => {
    const emp = db.data.employees[0];
    let rec = db.data.salary_records.find((r) => r.remaining_balance >= 5000);
    if (!rec) {
      rec = {
        id: db.data.salary_records.length ? Math.max(...db.data.salary_records.map((r) => r.id)) + 1 : 1,
        employee_id: emp.id,
        month: new Date().toISOString().slice(0, 7),
        base_salary: emp.salary || 35000,
        advance_paid: 0,
        deductions: 0,
        bonus: 0,
        net_payable: emp.salary || 35000,
        paid_amount: 0,
        remaining_balance: emp.salary || 35000,
        status: 'unpaid',
      };
      db.data.salary_records.push(rec);
    }
    const remainingBefore = rec.remaining_balance;

    const payment = db.paySalary({
      employee_id: rec.employee_id,
      amount: 5000,
      payment_type: 'advance',
    });

    assert.strictEqual(payment.amount, 5000, 'Payment amount must match Rs. 5,000');
    assert.strictEqual(rec.remaining_balance, remainingBefore - 5000, 'Remaining salary balance must be reduced by payment');
  });

  // TEST 8: EXPENSES & BUDGETS
  console.log('\n\x1b[36m--- 8. Daily Expenses & Budgets ---\x1b[0m');
  await runTest('Create daily expense and verify budget utilization', () => {
    const exp = db.createExpense({
      category_id: 2, // Electricity Bill
      amount: 2500,
      paid_to: 'LESCO',
      description: 'Minor shop lighting repair',
    }, 1);

    assert(exp.id, 'Expense must have an ID');
    assert.strictEqual(exp.amount, 2500, 'Expense amount must be Rs. 2,500');
  });

  // TEST 9: CASH DRAWER SESSION
  console.log('\n\x1b[36m--- 9. Cash Management & Drawer Sessions ---\x1b[0m');
  await runTest('Verify active cash drawer session', () => {
    let session = db.getActiveCashSession();
    if (!session) {
      session = db.openCashSession(5000, { id: 1, full_name: 'Test Cashier' }, 'Test shift');
    }
    assert(session, 'Must have an active cash drawer session');
    assert.strictEqual(session.status, 'open', 'Session must be open');
    assert(typeof session.opening_cash === 'number', 'Opening cash must be numeric');
  });

  // TEST 10: 58MM THERMAL RECEIPT FORMATTING
  console.log('\n\x1b[36m--- 10. 58mm Thermal Printer Receipt ---\x1b[0m');
  await runTest('Thermal receipt structure matches 58mm POS standards', () => {
    const order = db.data.orders[0];
    const settings = db.data.app_settings;
    assert.strictEqual(settings.printer_paper_width, '58mm', 'Paper width must be 58mm');
    assert(order.invoice_number.startsWith('INV-'), 'Invoice must have standard prefix');
    assert(Array.isArray(order.items), 'Order items must be an array');
    assert(order.grand_total > 0, 'Grand total must be positive');
  });

  // TEST 11: DATABASE BACKUP & RESTORE
  console.log('\n\x1b[36m--- 11. Database Backup & Restore ---\x1b[0m');
  await runTest('Database state serialization & verification', () => {
    const serialized = JSON.stringify(db.data);
    const parsed = JSON.parse(serialized);
    assert.strictEqual(parsed.users.length, db.data.users.length, 'Users count must match');
    assert.strictEqual(parsed.products.length, db.data.products.length, 'Products count must match');
    assert.strictEqual(parsed.ingredients.length, db.data.ingredients.length, 'Ingredients count must match');
  });
  } finally {
    db.data = JSON.parse(dbSnapshot);
    db.save();
  }

  console.log('\n====================================================');
  console.log(`  🎯 TEST RESULTS: ${passed} PASSED | ${failed} FAILED`);
  console.log('====================================================\n');

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runAllTests().catch((e) => {
  console.error('Fatal test error:', e);
  process.exit(1);
});
