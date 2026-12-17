import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { runGaragemMenuMigration } from './garagemMigration.js';
import { formatMaterialCode, runInventoryUpgradeMigration } from './inventoryMigration.js';
import {
  applyStockAdjustment,
  deductOrderInventory,
  receivePurchaseItemsIntoStock,
  reverseOrWasteCancelledOrderStock,
  saveValidatedRecipe,
} from '../inventory/inventoryService.js';
import { computeBaseUnitCost, getDefaultRecipeUnitAndFactor, normalizeUnitKey } from '../inventory/unitConversion.js';
import { notifyChange, toLocalDateStr } from '../utils/syncBus.js';
import { DATA_FILE, ensureSeedDatabaseCopied } from '../config/paths.js';

ensureSeedDatabaseCopied();

function getInitialData() {
  const adminSalt = bcrypt.genSaltSync(10);
  const adminPassHash = bcrypt.hashSync('admin123', adminSalt);
  const cashierSalt = bcrypt.genSaltSync(10);
  const cashierPassHash = bcrypt.hashSync('cashier123', cashierSalt);

  return {
    roles: [
      { id: 1, name: 'admin', description: 'Full system and financial access' },
      { id: 2, name: 'manager', description: 'Store operations and reports access' },
      { id: 3, name: 'cashier', description: 'POS billing and customer management' },
      { id: 4, name: 'kitchen', description: 'Kitchen Order Display system' },
      { id: 5, name: 'inventory', description: 'Raw materials and stock management' },
      { id: 6, name: 'accountant', description: 'Financial books and ledger' },
    ],
    users: [
      {
        id: 1,
        full_name: 'Zohaib Mirza (Admin)',
        username: 'admin',
        email: 'admin@pizzacafe.com',
        password_hash: adminPassHash,
        role: 'admin',
        status: 'active',
        created_at: new Date().toISOString(),
      },
      {
        id: 2,
        full_name: 'Ali Raza (Cashier)',
        username: 'cashier1',
        email: 'cashier1@pizzacafe.com',
        password_hash: cashierPassHash,
        role: 'cashier',
        status: 'active',
        created_at: new Date().toISOString(),
      },
    ],
    categories: [
      { id: 1, name: 'Pizza', name_ur: 'پیزا', icon: '🍕', sort_order: 1, is_active: true },
      { id: 2, name: 'Burger', name_ur: 'برگر', icon: '🍔', sort_order: 2, is_active: true },
      { id: 3, name: 'Shawarma', name_ur: 'شاورما', icon: '🌯', sort_order: 3, is_active: true },
      { id: 4, name: 'Sandwich', name_ur: 'سینڈوچ', icon: '🥪', sort_order: 4, is_active: true },
      { id: 5, name: 'Fries', name_ur: 'فرائز', icon: '🍟', sort_order: 5, is_active: true },
      { id: 6, name: 'Cold Drinks', name_ur: 'کولڈ ڈرنکس', icon: '🥤', sort_order: 6, is_active: true },
      { id: 7, name: 'Water Bottles', name_ur: 'منرل واٹر', icon: '💧', sort_order: 7, is_active: true },
      { id: 8, name: 'Snacks', name_ur: 'سنیکس', icon: '🍗', sort_order: 8, is_active: true },
      { id: 9, name: 'Deals & Combos', name_ur: 'ڈیلز اینڈ کومبوز', icon: '🎁', sort_order: 9, is_active: true },
      { id: 10, name: 'Extra Items', name_ur: 'ایکسٹرا ٹاپنگز', icon: '🧀', sort_order: 10, is_active: true },
      { id: 11, name: 'Desserts', name_ur: 'میٹھے پکوان', icon: '🍰', sort_order: 11, is_active: true },
    ],
    products: [
      {
        id: 1,
        category_id: 1,
        name: 'Chicken Tikka Pizza',
        name_ur: 'چکن تکہ پیزا',
        description: 'Tender chicken tikka chunks with onions, cheese & signature tomato sauce',
        size: 'Large',
        selling_price: 1450,
        cost_price: 680,
        image_url: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=400&q=80',
        is_active: true,
        barcode: 'PZ-TIK-L',
        tax_percent: 5,
        prep_time_minutes: 18,
      },
      {
        id: 2,
        category_id: 1,
        name: 'Chicken Tikka Pizza',
        name_ur: 'چکن تکہ پیزا',
        description: 'Medium size chicken tikka with cheese and bell pepper',
        size: 'Medium',
        selling_price: 950,
        cost_price: 440,
        image_url: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=400&q=80',
        is_active: true,
        barcode: 'PZ-TIK-M',
        tax_percent: 5,
        prep_time_minutes: 15,
      },
      {
        id: 3,
        category_id: 1,
        name: 'Chicken Tikka Pizza',
        name_ur: 'چکن تکہ پیزا',
        description: 'Small size personal chicken tikka pizza',
        size: 'Small',
        selling_price: 550,
        cost_price: 250,
        image_url: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=400&q=80',
        is_active: true,
        barcode: 'PZ-TIK-S',
        tax_percent: 5,
        prep_time_minutes: 12,
      },
      {
        id: 4,
        category_id: 1,
        name: 'Fajita Sicilian Pizza',
        name_ur: 'فجیتا سسلین پیزا',
        description: 'Spicy chicken fajita, jalapenos, mushrooms, onions and extra cheese',
        size: 'Large',
        selling_price: 1550,
        cost_price: 720,
        image_url: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=400&q=80',
        is_active: true,
        barcode: 'PZ-FAJ-L',
        tax_percent: 5,
        prep_time_minutes: 20,
      },
      {
        id: 5,
        category_id: 2,
        name: 'Crispy Zinger Burger',
        name_ur: 'کرسپی زنگر برگر',
        description: 'Crispy fried chicken breast fillet with iceberg lettuce and mayonnaise',
        size: 'Regular',
        selling_price: 420,
        cost_price: 210,
        image_url: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=400&q=80',
        is_active: true,
        barcode: 'BGR-ZNG-01',
        tax_percent: 5,
        prep_time_minutes: 10,
      },
      {
        id: 6,
        category_id: 3,
        name: 'Chicken Cheese Shawarma',
        name_ur: 'چکن پنیر شاورما',
        description: 'Shredded roasted chicken with garlic mayo, pickles and cheese in pita bread',
        size: 'Regular',
        selling_price: 280,
        cost_price: 130,
        image_url: 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=400&q=80',
        is_active: true,
        barcode: 'SHW-CHK-01',
        tax_percent: 5,
        prep_time_minutes: 8,
      },
      {
        id: 7,
        category_id: 4,
        name: 'Grilled Club Sandwich',
        name_ur: 'گرلڈ کلب سینڈوچ',
        description: 'Triple decker toast with chicken, egg, cheese, and french fries',
        size: 'Regular',
        selling_price: 380,
        cost_price: 175,
        image_url: 'https://images.unsplash.com/photo-1528735602780-2552fd46c7af?w=400&q=80',
        is_active: true,
        barcode: 'SND-CLB-01',
        tax_percent: 5,
        prep_time_minutes: 12,
      },
      {
        id: 8,
        category_id: 5,
        name: 'Loaded Cheesy Fries',
        name_ur: 'لوڈڈ چیزی فرائز',
        description: 'Crispy potato fries loaded with cheddar cheese sauce, jalapenos & chicken',
        size: 'Regular',
        selling_price: 350,
        cost_price: 140,
        image_url: 'https://images.unsplash.com/photo-1576107232684-1279f3908594?w=400&q=80',
        is_active: true,
        barcode: 'FRS-LOD-01',
        tax_percent: 5,
        prep_time_minutes: 8,
      },
      {
        id: 9,
        category_id: 6,
        name: 'Cold Drink 1.5 Liter',
        name_ur: 'کولڈ ڈرنک 1.5 لٹر',
        description: 'Chilled Pepsi, 7up, or Mirinda 1.5L bottle',
        size: '1.5L',
        selling_price: 180,
        cost_price: 140,
        image_url: 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=400&q=80',
        is_active: true,
        barcode: 'DRK-15L-01',
        tax_percent: 5,
        prep_time_minutes: 1,
      },
      {
        id: 10,
        category_id: 7,
        name: 'Mineral Water 500ml',
        name_ur: 'منرل واٹر 500 ایم ایل',
        description: 'Clean purified chilled water bottle',
        size: '500ml',
        selling_price: 60,
        cost_price: 40,
        image_url: 'https://images.unsplash.com/photo-1548839140-29a749e1bc4e?w=400&q=80',
        is_active: true,
        barcode: 'WTR-500-01',
        tax_percent: 0,
        prep_time_minutes: 1,
      },
      {
        id: 11,
        category_id: 9,
        name: 'Mega Family Feast Deal',
        name_ur: 'میگا فیملی فیسٹ ڈیل',
        description: '1 Large Pizza + 2 Zinger Burgers + 1 Loaded Fries + 1.5L Drink',
        size: 'Family',
        selling_price: 2450,
        cost_price: 1350,
        image_url: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=400&q=80',
        is_active: true,
        barcode: 'DEL-FAM-01',
        tax_percent: 5,
        prep_time_minutes: 25,
      },
    ],
    ingredients: [
      { id: 1, name: 'Pizza Flour', name_ur: 'میدہ پیزا', unit: 'kg', current_stock: 0, min_stock_level: 10.0, cost_per_unit: 120 },
      { id: 2, name: 'Mozzarella Cheese', name_ur: 'موزریلا پنیر', unit: 'kg', current_stock: 0, min_stock_level: 5.0, cost_per_unit: 1400 },
      { id: 3, name: 'Marinated Chicken', name_ur: 'چکن میرینیٹڈ', unit: 'kg', current_stock: 0, min_stock_level: 5.0, cost_per_unit: 750 },
      { id: 4, name: 'Pizza Tomato Sauce', name_ur: 'پیزا سوس', unit: 'kg', current_stock: 0, min_stock_level: 3.0, cost_per_unit: 350 },
      { id: 5, name: 'Onion & Veggies', name_ur: 'پیاز و سبزیاں', unit: 'kg', current_stock: 0, min_stock_level: 3.0, cost_per_unit: 180 },
      { id: 6, name: 'Zinger Chicken Patty', name_ur: 'زنگر پیٹی', unit: 'piece', current_stock: 0, min_stock_level: 10, cost_per_unit: 150 },
      { id: 7, name: 'Burger Buns', name_ur: 'برگر بنز', unit: 'piece', current_stock: 0, min_stock_level: 15, cost_per_unit: 40 },
      { id: 8, name: 'Pita Bread for Shawarma', name_ur: 'پیٹا بریڈ', unit: 'piece', current_stock: 0, min_stock_level: 10, cost_per_unit: 35 },
      { id: 9, name: 'Cooking Oil', name_ur: 'کوکنگ آئل', unit: 'liter', current_stock: 0, min_stock_level: 8.0, cost_per_unit: 450 },
      { id: 10, name: 'Mayonnaise & Garlic Sauce', name_ur: 'مائیونیز سوس', unit: 'kg', current_stock: 0, min_stock_level: 2.5, cost_per_unit: 400 },
      { id: 11, name: 'Potatoes for Fries', name_ur: 'آلو برائے فرائز', unit: 'kg', current_stock: 0, min_stock_level: 8.0, cost_per_unit: 90 },
      { id: 12, name: 'Large Pizza Boxes', name_ur: 'لارج پیزا بکس', unit: 'piece', current_stock: 0, min_stock_level: 20, cost_per_unit: 45 },
      { id: 13, name: 'Medium Pizza Boxes', name_ur: 'میڈیم پیزا بکس', unit: 'piece', current_stock: 0, min_stock_level: 20, cost_per_unit: 38 },
      { id: 14, name: 'Cold Drink 1.5L Bottles', name_ur: 'کولڈ ڈرنک بوتلیں', unit: 'bottle', current_stock: 0, min_stock_level: 12, cost_per_unit: 140 },
      { id: 15, name: 'Mineral Water 500ml', name_ur: 'منرل واٹر بوتلیں', unit: 'bottle', current_stock: 0, min_stock_level: 15, cost_per_unit: 40 },
    ],
    recipes: [
      {
        id: 1,
        product_id: 1, // Large Chicken Tikka Pizza
        items: [
          { ingredient_id: 1, quantity: 0.300 }, // 300g Flour
          { ingredient_id: 2, quantity: 0.200 }, // 200g Cheese
          { ingredient_id: 3, quantity: 0.150 }, // 150g Chicken
          { ingredient_id: 4, quantity: 0.050 }, // 50g Sauce
          { ingredient_id: 5, quantity: 0.040 }, // 40g Veggies
          { ingredient_id: 12, quantity: 1.0 },  // 1 Box
        ],
      },
      {
        id: 2,
        product_id: 2, // Medium Chicken Tikka Pizza
        items: [
          { ingredient_id: 1, quantity: 0.200 }, // 200g Flour
          { ingredient_id: 2, quantity: 0.120 }, // 120g Cheese
          { ingredient_id: 3, quantity: 0.100 }, // 100g Chicken
          { ingredient_id: 4, quantity: 0.035 }, // 35g Sauce
          { ingredient_id: 13, quantity: 1.0 },  // 1 Box
        ],
      },
      {
        id: 3,
        product_id: 5, // Zinger Burger
        items: [
          { ingredient_id: 6, quantity: 1.0 },   // 1 Patty
          { ingredient_id: 7, quantity: 1.0 },   // 1 Bun
          { ingredient_id: 10, quantity: 0.030 },// 30g Mayo
          { ingredient_id: 9, quantity: 0.050 }, // 50ml Oil
        ],
      },
      {
        id: 4,
        product_id: 6, // Chicken Cheese Shawarma
        items: [
          { ingredient_id: 8, quantity: 1.0 },   // 1 Pita
          { ingredient_id: 3, quantity: 0.080 }, // 80g Chicken
          { ingredient_id: 2, quantity: 0.030 }, // 30g Cheese
          { ingredient_id: 10, quantity: 0.025 },// 25g Sauce
        ],
      },
      {
        id: 5,
        product_id: 8, // Loaded Fries
        items: [
          { ingredient_id: 11, quantity: 0.300 }, // 300g Potatoes
          { ingredient_id: 9, quantity: 0.080 },  // 80ml Oil
          { ingredient_id: 2, quantity: 0.050 },  // 50g Cheese
        ],
      },
      {
        id: 6,
        product_id: 9, // Cold Drink 1.5L
        items: [
          { ingredient_id: 14, quantity: 1.0 }, // 1 Bottle
        ],
      },
      {
        id: 7,
        product_id: 10, // Mineral Water 500ml
        items: [
          { ingredient_id: 15, quantity: 1.0 }, // 1 Bottle
        ],
      },
    ],
    stock_movements: [],
    suppliers: [],
    purchases: [],
    supplier_payments: [],
    customers: [
      {
        id: 1,
        full_name: 'Walk-in / Cash Customer',
        phone: '0300-0000000',
        address: 'Dine In / Counter',
        customer_type: 'regular',
        opening_balance: 0,
        current_balance: 0,
        created_at: new Date().toISOString(),
      },
    ],
    khata_transactions: [],
    tables: [
      { id: 1, table_number: 'T-01', capacity: 2, status: 'available' },
      { id: 2, table_number: 'T-02', capacity: 4, status: 'available' },
      { id: 3, table_number: 'T-03', capacity: 4, status: 'available' },
      { id: 4, table_number: 'T-04', capacity: 6, status: 'available' },
      { id: 5, table_number: 'T-05', capacity: 8, status: 'available' },
      { id: 6, table_number: 'T-06', capacity: 4, status: 'available' },
      { id: 7, table_number: 'T-07', capacity: 2, status: 'available' },
      { id: 8, table_number: 'T-08', capacity: 4, status: 'available' },
      { id: 9, table_number: 'Family Hall 1', capacity: 10, status: 'available' },
      { id: 10, table_number: 'Family Hall 2', capacity: 12, status: 'available' },
    ],
    employees: [],
    attendance: [],
    salary_records: [],
    salary_payments: [],
    orders: [],
    kitchen_orders: [],
    expense_categories: [
      { id: 1, name: 'Shop Rent', name_ur: 'دکان کا کرایہ' },
      { id: 2, name: 'Electricity Bill', name_ur: 'بجلی کا بل' },
      { id: 3, name: 'Gas Bill', name_ur: 'سوئی گیس کا بل' },
      { id: 4, name: 'Staff Food & Tea', name_ur: 'اسٹاف کا کھانا و چائے' },
      { id: 5, name: 'Packaging & Bags', name_ur: 'پیکنگ و شاپنگ بیگز' },
      { id: 6, name: 'Repair & Maintenance', name_ur: 'مرمت اور دیکھ بھال' },
      { id: 7, name: 'Marketing & Printing', name_ur: 'اشتہارات و مارکیٹنگ' },
      { id: 8, name: 'Cleaning & Washroom', name_ur: 'صفائی ستھرائی' },
      { id: 9, name: 'Miscellaneous', name_ur: 'متفرق اخراجات' },
    ],
    expenses: [],
    budgets: [],
    cash_sessions: [],
    cash_movements: [],
    audit_logs: [
      {
        id: 1,
        user_id: 1,
        action: 'SYSTEM_INITIALIZATION',
        module: 'Database',
        details: 'System database initialized cleanly with zero pre-filled financial values',
        timestamp: new Date().toISOString(),
      },
    ],
    app_settings: {
      cafe_name: 'PIZZA CAFE & RESTAURANT',
      cafe_name_ur: 'پیزا کیفے اینڈ ریسٹورنٹ',
      tagline: 'Freshly Baked Hot & Delicious Italian Crust',
      address: 'Shop # 4-5, Commercial Market, Main Boulevard, Lahore',
      phone: '042-35889900 / 0300-1234567',
      currency: 'PKR',
      currency_symbol: 'Rs.',
      tax_rate: 0,
      printer_paper_width: '58mm',
      printer_page_mode: 'sheet',
      printer_custom_width_mm: 58,
      printable_width_mm: 48,
      printer_margin_mm: 1.5,
      printer_margin_top_mm: 1.5,
      printer_margin_right_mm: 1.5,
      printer_margin_bottom_mm: 2,
      printer_margin_left_mm: 1.5,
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
      server_port: 5000,
      server_ip: '127.0.0.1',
      date_format: 'YYYY-MM-DD',
      time_format: '12h',
      language: 'en', // 'en' or 'ur'
      whatsapp_number: '',
      whatsapp_auto_send: true,
      whatsapp_include_prices: false,
    },
    workspace_drafts: {},
    day_sessions: [],
    print_jobs: [],
    staff_transactions: [],
    supplier_transactions: [],
    recipe_versions: [],
    material_cost_history: [],
    purchase_receipts: [],
    deleted_product_import_keys: [],
    deleted_category_import_keys: [],
  };
}

export class DatabaseStore {
  constructor() {
    this.readyForSync = false;
    this.data = this.load();
    this.ensureAppSettingsDefaults();
    runGaragemMenuMigration(this);
    runInventoryUpgradeMigration(this);
    this.ensureBusinessDayActive();
    this.readyForSync = true;
  }

  ensureAppSettingsDefaults() {
    const defaultSettings = getInitialData().app_settings;
    let updated = false;
    if (!Array.isArray(this.data.khata_transactions)) {
      this.data.khata_transactions = [];
      updated = true;
    }
    if (!Array.isArray(this.data.day_sessions)) {
      this.data.day_sessions = [];
      updated = true;
    }
    if (!Array.isArray(this.data.print_jobs)) {
      this.data.print_jobs = [];
      updated = true;
    }
    if (!Array.isArray(this.data.staff_transactions)) {
      this.data.staff_transactions = [];
      updated = true;
    }
    if (!Array.isArray(this.data.supplier_transactions)) {
      this.data.supplier_transactions = [];
      updated = true;
    }
    if (!Array.isArray(this.data.deleted_product_import_keys)) {
      this.data.deleted_product_import_keys = [];
      updated = true;
    }
    if (!Array.isArray(this.data.deleted_category_import_keys)) {
      this.data.deleted_category_import_keys = [];
      updated = true;
    }
    if (!this.data.workspace_drafts || typeof this.data.workspace_drafts !== 'object') {
      this.data.workspace_drafts = {};
      updated = true;
    }
    if (!this.data.app_settings) {
      this.data.app_settings = { ...defaultSettings };
      this.save();
      return;
    }
    for (const [k, v] of Object.entries(defaultSettings)) {
      if (this.data.app_settings[k] === undefined) {
        this.data.app_settings[k] = v;
        updated = true;
      }
    }
    if (updated) this.save();
  }

  /**
   * Append a timestamped Khata ledger record so UI always shows previous balance and date/time.
   */
  addKhataTransaction({
    customerId,
    customerName = '',
    type = 'credit_add',
    amount = 0,
    previousBalance = 0,
    newBalance = 0,
    notes = '',
    orderId = null,
    invoiceNumber = null,
    userId = null,
  }) {
    if (!Array.isArray(this.data.khata_transactions)) {
      this.data.khata_transactions = [];
    }
    const nextId = this.data.khata_transactions.length
      ? Math.max(...this.data.khata_transactions.map((t) => t.id)) + 1
      : 1;
    const tx = {
      id: nextId,
      customer_id: Number(customerId),
      customer_name: customerName,
      type,
      amount: Number(Number(amount || 0).toFixed(2)),
      previous_balance: Number(Number(previousBalance || 0).toFixed(2)),
      new_balance: Number(Number(newBalance || 0).toFixed(2)),
      notes: String(notes || '').trim(),
      order_id: orderId ? Number(orderId) : null,
      invoice_number: invoiceNumber || null,
      created_by: userId ? Number(userId) : null,
      created_at: new Date().toISOString(),
    };
    this.data.khata_transactions.unshift(tx);
    return tx;
  }

  /**
   * Append a timestamped ledger record to a target collection (staff_transactions / supplier_transactions).
   */
  appendLedgerTransaction(collectionKey, recordFields = {}) {
    if (!Array.isArray(this.data[collectionKey])) {
      this.data[collectionKey] = [];
    }
    const list = this.data[collectionKey];
    const nextId = list.length ? Math.max(...list.map((t) => Number(t.id) || 0)) + 1 : 1;
    const tx = {
      id: nextId,
      ...recordFields,
      amount: Number(Number(recordFields.amount || 0).toFixed(2)),
      previous_balance:
        recordFields.previous_balance === null || recordFields.previous_balance === undefined
          ? null
          : Number(Number(recordFields.previous_balance).toFixed(2)),
      new_balance:
        recordFields.new_balance === null || recordFields.new_balance === undefined
          ? null
          : Number(Number(recordFields.new_balance).toFixed(2)),
      notes: String(recordFields.notes || '').trim(),
      created_by: recordFields.created_by ? Number(recordFields.created_by) : null,
      created_at: recordFields.created_at || new Date().toISOString(),
    };
    list.unshift(tx);
    return tx;
  }

  load() {
    const bakFile = `${DATA_FILE}.bak`;
    try {
      if (fs.existsSync(DATA_FILE)) {
        const content = fs.readFileSync(DATA_FILE, 'utf8');
        if (content.trim()) return JSON.parse(content);
      }
    } catch (err) {
      console.warn('Primary database load error:', err.message);
      try {
        if (fs.existsSync(DATA_FILE)) {
          fs.copyFileSync(DATA_FILE, `${DATA_FILE}.corrupt.${Date.now()}`);
        }
      } catch (e) {}
    }

    // Attempt automatic recovery from last atomic .bak or .tmp snapshot before initializing empty DB
    for (const candidate of [bakFile, `${DATA_FILE}.tmp`]) {
      try {
        if (fs.existsSync(candidate)) {
          const candContent = fs.readFileSync(candidate, 'utf8');
          if (candContent.trim()) {
            const recovered = JSON.parse(candContent);
            this.saveData(recovered);
            console.warn(`Database recovered automatically from ${path.basename(candidate)} snapshot`);
            return recovered;
          }
        }
      } catch (candErr) {
        console.warn(`Snapshot (${path.basename(candidate)}) load error:`, candErr.message);
      }
    }

    const init = getInitialData();
    this.saveData(init);
    return init;
  }

  save(opts = {}) {
    this.saveData(this.data);
    if (this.readyForSync && !opts.silentSync) {
      notifyChange(opts.scope || 'db');
    }
  }

  writeFileDurableSync(filePath, content) {
    const fd = fs.openSync(filePath, 'w');
    try {
      const buf = Buffer.from(content, 'utf8');
      let offset = 0;
      while (offset < buf.length) {
        offset += fs.writeSync(fd, buf, offset, buf.length - offset);
      }
      try {
        fs.fsyncSync(fd);
      } catch (syncErr) {
        // Ignore fsync errors on virtual filesystems that forbid fsync
      }
    } finally {
      fs.closeSync(fd);
    }
  }

  saveData(dataObj) {
    const tmpFile = `${DATA_FILE}.tmp`;
    const bakFile = `${DATA_FILE}.bak`;
    try {
      const jsonStr = JSON.stringify(dataObj, null, 2);
      this.writeFileDurableSync(tmpFile, jsonStr);
      if (fs.existsSync(DATA_FILE)) {
        try {
          fs.copyFileSync(DATA_FILE, bakFile);
        } catch (e) {}
      }
      fs.renameSync(tmpFile, DATA_FILE);
    } catch (err) {
      console.error('Failed to write database file atomically:', err);
      try {
        if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
      } catch (e) {}
    }
  }

  // --- USERS & AUTH ---
  findUserByUsername(username) {
    return this.data.users.find((u) => u.username.toLowerCase() === String(username).toLowerCase());
  }

  findUserById(id) {
    return this.data.users.find((u) => u.id === Number(id));
  }

  createUser(userData) {
    const nextId = this.data.users.length ? Math.max(...this.data.users.map((u) => u.id)) + 1 : 1;
    const user = {
      id: nextId,
      ...userData,
      status: userData.status || 'active',
      created_at: new Date().toISOString(),
    };
    this.data.users.push(user);
    this.save();
    return user;
  }

  // --- PRODUCTS & CATEGORIES ---
  getCategories(options = {}) {
    let list = this.data.categories;
    if (!options.includeInactive) {
      list = list.filter((c) => c.is_active !== false);
    }
    if (options.menuSource) {
      list = list.filter((c) => c.menu_source === options.menuSource);
    }
    return [...list].sort((a, b) => (a.garagem_sort_order ?? a.sort_order ?? 999) - (b.garagem_sort_order ?? b.sort_order ?? 999));
  }

  createCategory(catData) {
    const nextId = this.data.categories.length ? Math.max(...this.data.categories.map((c) => c.id)) + 1 : 1;
    const slug = (catData.slug || catData.name || 'category').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const maxOrder = this.data.categories.reduce((m, c) => Math.max(m, c.garagem_sort_order || 0), 0);
    const cat = {
      id: nextId,
      name: catData.name,
      name_ur: catData.name_ur || catData.name,
      slug,
      icon: catData.icon || '🍽️',
      import_key: catData.import_key || `custom_cat_${nextId}_${Date.now()}`,
      menu_source: catData.menu_source || 'garagem_ham_burger',
      sort_order: catData.sort_order || maxOrder + 1,
      garagem_sort_order: catData.garagem_sort_order || maxOrder + 1,
      is_active: true,
    };
    this.data.categories.push(cat);
    this.save();
    return cat;
  }

  updateCategory(id, updates) {
    const cat = this.data.categories.find((c) => c.id === Number(id));
    if (!cat) return null;
    Object.assign(cat, updates);
    if (updates.name && !updates.slug) {
      cat.slug = updates.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    }
    this.save();
    return cat;
  }

  deleteCategory(id, archiveOnly = true) {
    const cat = this.data.categories.find((c) => c.id === Number(id));
    if (!cat) return null;
    if (archiveOnly) {
      cat.is_active = false;
    } else {
      if (cat.import_key) {
        if (!Array.isArray(this.data.deleted_category_import_keys)) {
          this.data.deleted_category_import_keys = [];
        }
        if (!this.data.deleted_category_import_keys.includes(cat.import_key)) {
          this.data.deleted_category_import_keys.push(cat.import_key);
        }
      }
      this.data.categories = this.data.categories.filter((c) => c.id !== Number(id));
    }
    this.save();
    return cat;
  }

  getProducts(categoryId = null, options = {}) {
    let list = this.data.products;
    if (!options.includeInactive) {
      list = list.filter((p) => p.is_active !== false);
    }
    if (categoryId) {
      list = list.filter((p) => p.category_id === Number(categoryId));
    }
    return list;
  }

  getEnrichedProducts(filters = {}) {
    let list = this.getProducts(filters.category_id || null, { includeInactive: Boolean(filters.includeInactive) });
    if (filters.menu_source) {
      list = list.filter((p) => p.menu_source === filters.menu_source);
    }

    const catById = new Map(this.data.categories.map((c) => [c.id, c]));
    const ingById = new Map(this.data.ingredients.map((i) => [i.id, i]));

    return list.map((p) => {
      const cat = catById.get(p.category_id);
      const sizes = (this.data.product_sizes || [])
        .filter((s) => s.product_id === p.id && (filters.includeInactive || s.is_active !== false))
        .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));

      const dealComponents = p.is_deal
        ? (this.data.deal_components || [])
            .filter((dc) => dc.deal_product_id === p.id)
            .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
        : [];

      const recipesForProduct = (this.data.recipes || []).filter((r) => r.product_id === p.id);
      const linkedIng = p.linked_ingredient_id ? ingById.get(p.linked_ingredient_id) : null;

      return {
        ...p,
        category_name: cat ? cat.name : 'Menu',
        category_slug: cat ? (cat.slug || cat.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')) : 'menu',
        sizes,
        deal_components: dealComponents,
        has_recipe: recipesForProduct.length > 0,
        recipes: recipesForProduct,
        linked_stock: linkedIng ? { id: linkedIng.id, name: linkedIng.name, current_stock: linkedIng.current_stock, unit: linkedIng.unit } : null,
      };
    });
  }

  getProductById(id) {
    return this.data.products.find((p) => p.id === Number(id));
  }

  recordPriceChange(productId, sizeId, sizeName, oldPrice, newPrice, userId = null, reason = 'Price update') {
    if (oldPrice === newPrice) return null;
    const nextId = this.data.price_history.length ? Math.max(...this.data.price_history.map((h) => h.id)) + 1 : 1;
    const entry = {
      id: nextId,
      product_id: Number(productId),
      size_id: sizeId ? Number(sizeId) : null,
      size_name: sizeName || null,
      old_price: oldPrice === undefined ? null : oldPrice,
      new_price: newPrice === undefined ? null : newPrice,
      reason,
      changed_by: userId,
      changed_at: new Date().toISOString(),
    };
    this.data.price_history.unshift(entry);
    if (userId) {
      this.data.audit_logs.unshift({
        id: this.data.audit_logs.length ? Math.max(...this.data.audit_logs.map((l) => l.id)) + 1 : 1,
        user_id: userId,
        action: 'PRICE_UPDATE',
        module: 'Menu',
        details: `Product #${productId} (${sizeName || 'Standard'}) price: Rs. ${oldPrice ?? 'UNSET'} -> Rs. ${newPrice ?? 'UNSET'} (${reason})`,
        timestamp: new Date().toISOString(),
      });
    }
    return entry;
  }

  createProduct(productData, userId = null) {
    const nextId = this.data.products.length ? Math.max(...this.data.products.map((p) => p.id)) + 1 : 1;
    const sizesInput = Array.isArray(productData.sizes) ? productData.sizes : null;
    const dealComponentsInput = Array.isArray(productData.deal_components) ? productData.deal_components : null;

    const cleanData = { ...productData };
    delete cleanData.sizes;
    delete cleanData.deal_components;

    let sellingPrice = cleanData.selling_price;
    if (sellingPrice === '' || sellingPrice === undefined) sellingPrice = null;
    else sellingPrice = Number(sellingPrice);

    if (sizesInput && sizesInput.length > 0 && sellingPrice === null) {
      const firstConfirmed = sizesInput.find((s) => s.selling_price !== null && s.selling_price !== undefined && s.selling_price !== '');
      sellingPrice = firstConfirmed ? Number(firstConfirmed.selling_price) : null;
    }

    const priceStatus = sellingPrice !== null && !Number.isNaN(sellingPrice) ? 'confirmed' : 'unset';

    const prod = {
      id: nextId,
      import_key: cleanData.import_key || `custom_prod_${nextId}_${Date.now()}`,
      menu_source: cleanData.menu_source || 'garagem_ham_burger',
      ...cleanData,
      selling_price: sellingPrice,
      price_status: priceStatus,
      is_active: cleanData.is_active !== false,
      is_deal: Boolean(cleanData.is_deal),
      needs_review: Boolean(cleanData.needs_review),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    this.data.products.push(prod);

    // Create default/multi product_sizes rows
    const sizesToCreate = sizesInput && sizesInput.length > 0
      ? sizesInput
      : [{ size_name: prod.size || (prod.is_deal ? 'Deal' : 'Regular'), selling_price: prod.selling_price }];

    sizesToCreate.forEach((sz, idx) => {
      const nextSizeId = this.data.product_sizes.length ? Math.max(...this.data.product_sizes.map((s) => s.id)) + 1 : 1;
      const szPrice = sz.selling_price === null || sz.selling_price === undefined || sz.selling_price === '' ? null : Number(sz.selling_price);
      this.data.product_sizes.push({
        id: nextSizeId,
        product_id: prod.id,
        size_name: sz.size_name,
        selling_price: szPrice,
        cost_price: Number(sz.cost_price) || 0,
        price_status: szPrice !== null ? 'confirmed' : 'unset',
        sort_order: idx + 1,
        is_active: true,
      });
    });

    if (prod.is_deal && dealComponentsInput) {
      this.saveDealComponents(prod.id, dealComponentsInput);
    }

    if (prod.selling_price !== null) {
      this.recordPriceChange(prod.id, null, prod.size, null, prod.selling_price, userId, 'Initial product creation');
    }

    this.save();
    return prod;
  }

  updateProduct(id, updates, userId = null) {
    const prod = this.getProductById(id);
    if (!prod) return null;

    const oldPrice = prod.selling_price;
    const cleanUpdates = { ...updates };
    const sizesInput = cleanUpdates.sizes;
    const dealComponentsInput = cleanUpdates.deal_components;
    delete cleanUpdates.sizes;
    delete cleanUpdates.deal_components;

    if (cleanUpdates.selling_price !== undefined) {
      if (cleanUpdates.selling_price === '' || cleanUpdates.selling_price === null) {
        cleanUpdates.selling_price = null;
        cleanUpdates.price_status = 'unset';
      } else {
        cleanUpdates.selling_price = Number(cleanUpdates.selling_price);
        cleanUpdates.price_status = 'confirmed';
      }
    }

    Object.assign(prod, cleanUpdates, { updated_at: new Date().toISOString() });

    if (cleanUpdates.selling_price !== undefined && oldPrice !== prod.selling_price) {
      this.recordPriceChange(prod.id, null, prod.size, oldPrice, prod.selling_price, userId, cleanUpdates.price_change_reason || 'Admin product price update');
      // If product only has a single size row matching default, keep it synced
      const prodSizes = this.data.product_sizes.filter((s) => s.product_id === prod.id);
      if (prodSizes.length === 1) {
        prodSizes[0].selling_price = prod.selling_price;
        prodSizes[0].price_status = prod.price_status;
      }
    }

    if (Array.isArray(sizesInput)) {
      sizesInput.forEach((sz, idx) => {
        if (sz.id) {
          this.updateSizePrice(prod.id, sz.id, sz, userId, 'Admin menu size edit');
        } else {
          this.upsertSize(prod.id, { ...sz, sort_order: idx + 1 }, userId);
        }
      });
    }

    if (Array.isArray(dealComponentsInput)) {
      this.saveDealComponents(prod.id, dealComponentsInput);
    }

    this.save();
    return prod;
  }

  upsertSize(productId, sizeData, userId = null) {
    const prod = this.getProductById(productId);
    if (!prod) return null;
    const szPrice = sizeData.selling_price === null || sizeData.selling_price === undefined || sizeData.selling_price === '' ? null : Number(sizeData.selling_price);

    let existing = this.data.product_sizes.find(
      (s) => s.product_id === Number(productId) && s.size_name.toLowerCase() === String(sizeData.size_name).toLowerCase()
    );
    if (existing) {
      const oldPrice = existing.selling_price;
      existing.selling_price = szPrice;
      existing.price_status = szPrice !== null ? 'confirmed' : 'unset';
      if (sizeData.needs_review !== undefined) existing.needs_review = Boolean(sizeData.needs_review);
      if (oldPrice !== szPrice) {
        this.recordPriceChange(productId, existing.id, existing.size_name, oldPrice, szPrice, userId, 'Size price updated');
      }
    } else {
      const nextSizeId = this.data.product_sizes.length ? Math.max(...this.data.product_sizes.map((s) => s.id)) + 1 : 1;
      existing = {
        id: nextSizeId,
        product_id: Number(productId),
        size_name: sizeData.size_name,
        selling_price: szPrice,
        cost_price: Number(sizeData.cost_price) || 0,
        price_status: szPrice !== null ? 'confirmed' : 'unset',
        sort_order: sizeData.sort_order || this.data.product_sizes.filter((s) => s.product_id === Number(productId)).length + 1,
        is_active: true,
      };
      this.data.product_sizes.push(existing);
      if (szPrice !== null) {
        this.recordPriceChange(productId, existing.id, existing.size_name, null, szPrice, userId, 'New size added');
      }
    }

    // Sync parent product summary price
    const allSizes = this.data.product_sizes.filter((s) => s.product_id === Number(productId) && s.is_active !== false);
    const firstConfirmed = allSizes.find((s) => s.selling_price !== null);
    prod.selling_price = firstConfirmed ? firstConfirmed.selling_price : null;
    prod.price_status = firstConfirmed ? 'confirmed' : 'unset';
    this.save();
    return existing;
  }

  updateSizePrice(productId, sizeId, updates, userId = null, reason = 'Admin size update') {
    const size = this.data.product_sizes.find((s) => s.id === Number(sizeId) && s.product_id === Number(productId));
    if (!size) return null;
    const oldPrice = size.selling_price;
    if (updates.size_name) size.size_name = updates.size_name;
    if (updates.selling_price !== undefined) {
      const szPrice = updates.selling_price === null || updates.selling_price === '' ? null : Number(updates.selling_price);
      size.selling_price = szPrice;
      size.price_status = szPrice !== null ? 'confirmed' : 'unset';
      if (oldPrice !== szPrice) {
        this.recordPriceChange(productId, size.id, size.size_name, oldPrice, szPrice, userId, reason);
      }
    }
    if (updates.is_active !== undefined) size.is_active = Boolean(updates.is_active);
    if (updates.needs_review !== undefined) size.needs_review = Boolean(updates.needs_review);

    const prod = this.getProductById(productId);
    if (prod) {
      const firstConfirmed = this.data.product_sizes.find((s) => s.product_id === Number(productId) && s.is_active !== false && s.selling_price !== null);
      prod.selling_price = firstConfirmed ? firstConfirmed.selling_price : null;
      prod.price_status = firstConfirmed ? 'confirmed' : 'unset';
    }
    this.save();
    return size;
  }

  deleteSize(productId, sizeId) {
    const before = this.data.product_sizes.length;
    this.data.product_sizes = this.data.product_sizes.filter((s) => !(s.id === Number(sizeId) && s.product_id === Number(productId)));
    if (this.data.product_sizes.length !== before) {
      this.save();
      return true;
    }
    return false;
  }

  deleteProduct(id, permanent = false) {
    const numId = Number(id);
    const prod = this.getProductById(numId);
    if (!prod) return null;
    if (!permanent) {
      return this.updateProduct(numId, { is_active: false });
    }
    if (prod.import_key) {
      if (!Array.isArray(this.data.deleted_product_import_keys)) {
        this.data.deleted_product_import_keys = [];
      }
      if (!this.data.deleted_product_import_keys.includes(prod.import_key)) {
        this.data.deleted_product_import_keys.push(prod.import_key);
      }
    }
    this.data.products = this.data.products.filter((p) => p.id !== numId);
    if (Array.isArray(this.data.product_sizes)) {
      this.data.product_sizes = this.data.product_sizes.filter((s) => s.product_id !== numId);
    }
    if (Array.isArray(this.data.deal_components)) {
      this.data.deal_components = this.data.deal_components
        .filter((dc) => dc.deal_product_id !== numId)
        .map((dc) => (dc.linked_product_id === numId ? { ...dc, linked_product_id: null } : dc));
    }
    if (Array.isArray(this.data.recipes)) {
      this.data.recipes = this.data.recipes.filter((r) => r.product_id !== numId);
    }
    if (Array.isArray(this.data.product_images)) {
      this.data.product_images = this.data.product_images.filter((img) => img.product_id !== numId);
    }
    this.save();
    return { ...prod, permanently_deleted: true };
  }

  saveDealComponents(dealProductId, components) {
    this.data.deal_components = this.data.deal_components.filter((dc) => dc.deal_product_id !== Number(dealProductId));
    components.forEach((comp, idx) => {
      const nextId = this.data.deal_components.length ? Math.max(...this.data.deal_components.map((d) => d.id)) + 1 : 1;
      this.data.deal_components.push({
        id: nextId,
        deal_product_id: Number(dealProductId),
        component_name: comp.component_name || comp.label,
        linked_product_id: comp.linked_product_id ? Number(comp.linked_product_id) : null,
        size_name: comp.size_name || null,
        quantity: Number(comp.quantity) || 1,
        sort_order: idx + 1,
      });
    });
    const prod = this.getProductById(dealProductId);
    if (prod) {
      prod.description = components.map((c) => c.component_name || c.label).join(' • ');
    }
    this.save();
    return this.data.deal_components.filter((dc) => dc.deal_product_id === Number(dealProductId));
  }

  getMenuSummary() {
    const garagemCats = this.getCategories({ menuSource: 'garagem_ham_burger' });
    const garagemProds = this.getEnrichedProducts({ menu_source: 'garagem_ham_burger', includeInactive: false });
    const sizeVariationsCount = garagemProds.reduce((sum, p) => sum + (p.sizes ? p.sizes.length : 0), 0);
    const deals = garagemProds.filter((p) => p.is_deal);
    const unsetPrices = garagemProds.filter((p) => p.price_status === 'unset');
    const flaggedReview = garagemProds.filter((p) => p.needs_review);
    const withImages = garagemProds.filter((p) => Boolean(p.image_url));
    const configuredRecipes = garagemProds.filter((p) => p.has_recipe || p.track_stock);

    return {
      restaurant_name: this.data.app_settings.menu_brand_name || 'GARAGEM HAM BURGER',
      total_categories: garagemCats.length,
      total_products: garagemProds.length,
      total_size_variations: sizeVariationsCount,
      total_deals: deals.length,
      products_without_confirmed_prices: unsetPrices.map((p) => ({ id: p.id, name: p.name, category: p.category_name })),
      entries_requiring_review: flaggedReview.map((p) => ({
        id: p.id,
        name: p.name,
        category: p.category_name,
        reason: p.review_notes,
      })),
      products_with_images: withImages.length,
      products_with_recipes_or_stock: configuredRecipes.length,
      total_all_db_products: this.data.products.length,
    };
  }

  // --- INGREDIENTS & RAW MATERIAL INVENTORY ---
  getIngredients() {
    return this.data.ingredients;
  }

  getIngredientById(id) {
    return this.data.ingredients.find((i) => i.id === Number(id));
  }

  createIngredient(ingData) {
    const nextId = this.data.ingredients.length ? Math.max(...this.data.ingredients.map((i) => i.id)) + 1 : 1;
    const purUnit = normalizeUnitKey(ingData.purchase_unit || ingData.unit) || 'kg';
    const defConv = getDefaultRecipeUnitAndFactor(purUnit);
    const recUnit = normalizeUnitKey(ingData.recipe_unit || defConv.recipe_unit) || purUnit;
    const convFactor = purUnit === recUnit ? 1 : (Number(ingData.conversion_factor) > 0 ? Number(ingData.conversion_factor) : defConv.conversion_factor);
    const costPerUnit = Number(ingData.cost_per_unit) || 0;
    const ing = {
      id: nextId,
      material_code: formatMaterialCode(nextId),
      name: ingData.name,
      name_ur: ingData.name_ur || ingData.name,
      category: ingData.category || 'Other Items',
      subcategory: ingData.subcategory || '',
      supplier_id: ingData.supplier_id ? Number(ingData.supplier_id) : null,
      supplier_name: ingData.supplier_name || '',
      unit: purUnit,
      purchase_unit: purUnit,
      recipe_unit: recUnit,
      conversion_factor: convFactor,
      purchase_price: costPerUnit,
      cost_per_unit: costPerUnit,
      cost_per_base_unit: computeBaseUnitCost(costPerUnit, purUnit, recUnit, convFactor),
      current_stock: Number(ingData.current_stock) || 0,
      min_stock_level: Number(ingData.min_stock_level) || 5,
      reorder_quantity: Number(ingData.reorder_quantity) || Math.max(1, (Number(ingData.min_stock_level) || 5) * 2),
      storage_location: ingData.storage_location || '',
      expiry_date: ingData.expiry_date || null,
      barcode: ingData.barcode || '',
      image_url: ingData.image_url || null,
      notes: ingData.notes || '',
      status: ingData.status || 'active',
      is_active: ingData.status !== 'archived',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    this.data.ingredients.push(ing);
    this.save();
    return ing;
  }

  updateStock(ingredientId, quantityChange, movementType, reason, referenceId = null, userId = null, extraOpts = {}) {
    return applyStockAdjustment(this, {
      ingredient_id: ingredientId,
      quantity: quantityChange,
      input_unit: extraOpts.input_unit || extraOpts.unit,
      movement_type: movementType || 'adjustment',
      reason: reason || movementType,
      reference_type: extraOpts.reference_type || null,
      reference_id: referenceId,
      idempotency_key: extraOpts.idempotency_key || null,
      user_id: userId,
      skipSave: Boolean(extraOpts.skipSave),
    });
  }

  // --- RECIPES & AUTOMATIC INVENTORY DEDUCTION ---
  getRecipeForProduct(productId, sizeName = null) {
    if (sizeName) {
      const exact = this.data.recipes.find(
        (r) => r.product_id === Number(productId) && r.size_name && r.size_name.toLowerCase() === String(sizeName).toLowerCase()
      );
      if (exact) return exact;
    }
    return this.data.recipes.find((r) => r.product_id === Number(productId) && !r.size_name);
  }

  saveRecipe(productId, items, sizeName = null, options = {}) {
    const res = saveValidatedRecipe(this, productId, items, sizeName, options);
    return res.recipe;
  }

  /**
   * CRITICAL FEATURE: Automatically deduct ingredients when order is billed
   * Supports size-specific recipes, deal component aggregation, unit conversions,
   * order modifiers (toppings/removals), bottle stock & idempotent event keys.
   */
  deductIngredientsForOrder(orderItems, orderId, userId = null, orderObj = null) {
    const order = orderObj || this.getOrderById(orderId) || { id: orderId, items: orderItems };
    const result = deductOrderInventory(this, order, userId, {
      idempotencyKey: order.idempotency_key || undefined,
    });
    return result.deductions;
  }

  // --- ORDERS & POS BILLING ---
  getOrders(filterDate = null) {
    if (filterDate) {
      return (this.data.orders || []).filter((o) => toLocalDateStr(o.created_at) === filterDate);
    }
    return this.data.orders;
  }

  getOrderById(id) {
    return this.data.orders.find((o) => o.id === Number(id));
  }

  createOrder(orderData, userId = null) {
    const nextId = this.data.orders.length ? Math.max(...this.data.orders.map((o) => o.id)) + 1 : 1;
    const invNum = `INV-${new Date().getFullYear()}-${1000 + nextId}`;

    // Snapshot deal components onto order items so historical invoices stay exact even if deals change later
    const snapItems = (orderData.items || []).map((it) => {
      const prod = this.getProductById(it.product_id);
      const comps = prod && prod.is_deal
        ? (this.data.deal_components || []).filter((dc) => dc.deal_product_id === prod.id).map((dc) => dc.component_name)
        : null;
      return {
        ...it,
        deal_components: it.deal_components || comps,
      };
    });

    const newOrder = {
      id: nextId,
      invoice_number: invNum,
      order_type: orderData.order_type || 'dine_in', // dine_in, takeaway, delivery
      table_id: orderData.table_id || null,
      table_number: orderData.table_number || null,
      guest_count: (orderData.order_type || 'dine_in') === 'dine_in' ? Math.max(1, parseInt(orderData.guest_count, 10) || 1) : 1,
      customer_id: orderData.customer_id || null,
      customer_name: orderData.customer_name || 'Walk-in Customer',
      customer_phone: orderData.customer_phone || '',
      delivery_address: orderData.delivery_address || null,
      delivery_charges: Number(orderData.delivery_charges) || 0,
      subtotal: Number(orderData.subtotal) || 0,
      discount: Number(orderData.discount) || 0,
      tax: Number(orderData.tax) || 0,
      grand_total: Number(orderData.grand_total) || 0,
      amount_paid: Number(orderData.amount_paid) || 0,
      change_amount: Number(orderData.change_amount) || 0,
      remaining_balance: Number(orderData.remaining_balance) || 0,
      payment_method: orderData.payment_method || 'cash',
      payment_status: orderData.remaining_balance > 0 ? (orderData.amount_paid > 0 ? 'partial' : 'unpaid') : 'paid',
      order_status: 'preparing',
      cashier_id: userId,
      idempotency_key: orderData.idempotency_key || null,
      items: snapItems,
      created_at: new Date().toISOString(),
    };

    // If Dine-in, mark table as occupied
    if (newOrder.table_id) {
      const tbl = this.data.tables.find((t) => t.id === Number(newOrder.table_id));
      if (tbl) tbl.status = 'occupied';
    }

    // If credit customer, add remaining balance to customer ledger
    if (newOrder.customer_id && newOrder.remaining_balance > 0) {
      const cust = this.data.customers.find((c) => c.id === Number(newOrder.customer_id));
      if (cust) {
        const prevBalance = Number(cust.current_balance || 0);
        const nextBalance = Number((prevBalance + newOrder.remaining_balance).toFixed(2));
        cust.current_balance = nextBalance;
        this.addKhataTransaction({
          customerId: cust.id,
          customerName: cust.full_name,
          type: 'credit_add',
          amount: newOrder.remaining_balance,
          previousBalance: prevBalance,
          newBalance: nextBalance,
          notes: `POS Order Credit (${newOrder.invoice_number})`,
          orderId: newOrder.id,
          invoiceNumber: newOrder.invoice_number,
          userId,
        });
      }
    }

    // Sync active cash session on cash payment
    const activeSession = this.getActiveCashSession();
    if (activeSession && newOrder.payment_method === 'cash' && newOrder.amount_paid > 0) {
      const cashReceivedNet = Math.max(0, newOrder.amount_paid - newOrder.change_amount);
      activeSession.expected_cash = Number(((activeSession.expected_cash || 0) + cashReceivedNet).toFixed(2));
    }

    this.data.orders.unshift(newOrder);

    // Auto-create Kitchen Order Ticket (includes Deal component details!)
    const kNextId = this.data.kitchen_orders.length ? Math.max(...this.data.kitchen_orders.map((k) => k.id)) + 1 : 1;
    const kitchenTicket = {
      id: kNextId,
      order_id: newOrder.id,
      order_number: newOrder.invoice_number,
      order_type: newOrder.order_type,
      table_number: newOrder.table_number || (newOrder.order_type === 'delivery' ? 'Delivery' : 'Takeaway'),
      station: 'pizza_station',
      items: snapItems.map((it) => ({
        name: `${it.product_name} ${it.size ? '(' + it.size + ')' : ''}`,
        quantity: it.quantity,
        notes: it.special_instructions || (it.deal_components ? it.deal_components.join(', ') : ''),
      })),
      status: 'pending',
      created_at: new Date().toISOString(),
    };
    this.data.kitchen_orders.unshift(kitchenTicket);

    // Deduct inventory ingredients automatically (idempotent with unit conversion & modifiers)
    this.deductIngredientsForOrder(newOrder.items, newOrder.id, userId, newOrder);

    this.save();
    return { order: newOrder, kitchenTicket };
  }

  /**
   * Cancel an order/invoice safely and reverse table occupancy, kitchen ticket,
   * cash drawer expectation, Khata credit balance, and deducted stock.
   */
  cancelOrder(orderId, reason = 'Cancelled / Refunded', userId = null, options = {}) {
    const order = this.getOrderById(orderId);
    if (!order) return { notFound: true };
    if (order.order_status === 'cancelled' || order.payment_status === 'refunded') {
      return { alreadyCancelled: true, order };
    }

    const now = new Date().toISOString();
    const cleanReason = String(reason || 'Cancelled / Refunded').trim() || 'Cancelled / Refunded';

    // Capture kitchen preparation state before marking ticket cancelled
    const prepStarted = (this.data.kitchen_orders || []).some(
      (kt) =>
        Number(kt.order_id) === order.id &&
        ['preparing', 'ready', 'completed'].includes(String(kt.status || '').toLowerCase())
    );

    order.order_status = 'cancelled';
    order.payment_status = 'refunded';
    order.refund_reason = cleanReason;
    order.cancelled_at = now;
    order.refunded_at = now;
    order.cancelled_by = userId || null;

    // 1. Cancel matching Kitchen Display ticket(s)
    for (const kt of this.data.kitchen_orders || []) {
      if (Number(kt.order_id) === order.id && kt.status !== 'cancelled' && kt.status !== 'completed') {
        kt.previous_status = kt.status;
        kt.status = 'cancelled';
        kt.updated_at = now;
      }
    }

    // 2. Release dine-in table if no other active order occupies it
    if (order.table_id) {
      const stillOccupied = (this.data.orders || []).some(
        (o) =>
          o.id !== order.id &&
          Number(o.table_id) === Number(order.table_id) &&
          !['cancelled', 'completed', 'served'].includes(o.order_status)
      );
      if (!stillOccupied) {
        const tbl = (this.data.tables || []).find((t) => t.id === Number(order.table_id));
        if (tbl) tbl.status = 'available';
      }
    }

    // 3. Reverse Khata credit balance added by this order
    if (order.customer_id && Number(order.remaining_balance) > 0) {
      const cust = (this.data.customers || []).find((c) => c.id === Number(order.customer_id));
      if (cust) {
        const prevBalance = Number(cust.current_balance || 0);
        const reverseAmt = Math.min(prevBalance, Number(order.remaining_balance));
        if (reverseAmt > 0) {
          const nextBalance = Number((prevBalance - reverseAmt).toFixed(2));
          cust.current_balance = nextBalance;
          this.addKhataTransaction({
            customerId: cust.id,
            customerName: cust.full_name,
            type: 'payment_subtract',
            amount: reverseAmt,
            previousBalance: prevBalance,
            newBalance: nextBalance,
            notes: `Order Cancelled (${order.invoice_number}): ${cleanReason}`,
            orderId: order.id,
            invoiceNumber: order.invoice_number,
            userId,
          });
        }
      }
    }

    // 4. Reverse net cash added to open cash drawer session
    const activeSession = this.getActiveCashSession();
    if (activeSession && order.payment_method === 'cash' && Number(order.amount_paid) > 0) {
      const cashNet = Math.max(0, Number(order.amount_paid) - Number(order.change_amount || 0));
      activeSession.expected_cash = Math.max(0, Number(((activeSession.expected_cash || 0) - cashNet).toFixed(2)));
    }

    // 5. Restore deducted inventory OR record wastage when already prepared/consumed
    const reversalResult = reverseOrWasteCancelledOrderStock(this, order, userId, {
      ...options,
      prepStarted,
    });
    order.stock_reversal_action = reversalResult.action;

    if (!Array.isArray(this.data.refunds)) this.data.refunds = [];
    this.data.refunds.unshift({
      id: this.data.refunds.length ? Math.max(...this.data.refunds.map((r) => r.id)) + 1 : 1,
      order_id: order.id,
      invoice_number: order.invoice_number,
      amount: order.amount_paid,
      reason: cleanReason,
      approved_by: userId,
      created_at: now,
    });

    this.save();
    return { order };
  }

  /**
   * Update a placed order's payment method (e.g. Cash <-> JazzCash / EasyPaisa / Online / Card / Credit)
   * while keeping active cash drawer session and customer Khata balance synchronized cleanly.
   */
  updateOrderPaymentMethod(orderId, nextMethodRaw, userId = null, options = {}) {
    const order = this.getOrderById(orderId);
    if (!order) return { notFound: true };
    if (order.order_status === 'cancelled' || order.payment_status === 'refunded') {
      return { cancelled: true, order };
    }

    const validMethods = ['cash', 'jazzcash', 'easypaisa', 'card', 'online', 'credit'];
    const nextMethod = String(nextMethodRaw || '').trim().toLowerCase();
    if (!validMethods.includes(nextMethod)) {
      return { invalidMethod: true };
    }

    const oldMethod = String(order.payment_method || 'cash').trim().toLowerCase();
    const now = new Date().toISOString();
    const oldCashNet = oldMethod === 'cash'
      ? Math.min(Number(order.grand_total) || 0, Math.max(0, Number(order.amount_paid || 0) - Number(order.change_amount || 0)))
      : 0;

    let targetCust = null;
    if (options.customer_id) {
      targetCust = (this.data.customers || []).find((c) => Number(c.id) === Number(options.customer_id)) || null;
    } else if (nextMethod === 'credit' && options.customer_name && String(options.customer_name).trim() !== 'Walk-in Customer') {
      const targetName = String(options.customer_name).trim().toLowerCase();
      targetCust = (this.data.customers || []).find((c) => String(c.full_name || '').trim().toLowerCase() === targetName) || null;
    }

    // Handle transition between Credit (Khata) and Immediate Payment, OR transferring Khata between customers
    if (oldMethod === 'credit' && nextMethod === 'credit' && targetCust && Number(order.customer_id) !== Number(targetCust.id)) {
      const transferAmt = Number(order.remaining_balance || order.grand_total || 0);
      if (order.customer_id && transferAmt > 0) {
        const prevCust = (this.data.customers || []).find((c) => Number(c.id) === Number(order.customer_id));
        if (prevCust) {
          const prevBal = Number(prevCust.current_balance || 0);
          const dec = Math.min(prevBal, transferAmt);
          if (dec > 0) {
            prevCust.current_balance = Number((prevBal - dec).toFixed(2));
            this.addKhataTransaction({
              customerId: prevCust.id,
              customerName: prevCust.full_name,
              type: 'payment_subtract',
              amount: dec,
              previousBalance: prevBal,
              newBalance: prevCust.current_balance,
              notes: `Khata transferred to ${targetCust.full_name} (${order.invoice_number})`,
              orderId: order.id,
              invoiceNumber: order.invoice_number,
              userId,
            });
          }
        }
      }
      order.customer_id = targetCust.id;
      order.customer_name = targetCust.full_name;
      order.customer_phone = targetCust.phone || order.customer_phone || '';
      if (transferAmt > 0) {
        const nextPrevBal = Number(targetCust.current_balance || 0);
        targetCust.current_balance = Number((nextPrevBal + transferAmt).toFixed(2));
        this.addKhataTransaction({
          customerId: targetCust.id,
          customerName: targetCust.full_name,
          type: 'credit_add',
          amount: transferAmt,
          previousBalance: nextPrevBal,
          newBalance: targetCust.current_balance,
          notes: `POS Order Credit (${order.invoice_number})`,
          orderId: order.id,
          invoiceNumber: order.invoice_number,
          userId,
        });
      }
    } else if (oldMethod === 'credit' && nextMethod !== 'credit' && Number(order.remaining_balance || 0) > 0) {
      const rem = Number(order.remaining_balance || 0);
      if (order.customer_id) {
        const cust = (this.data.customers || []).find((c) => Number(c.id) === Number(order.customer_id));
        if (cust) {
          const prevBal = Number(cust.current_balance || 0);
          const dec = Math.min(prevBal, rem);
          if (dec > 0) {
            cust.current_balance = Number((prevBal - dec).toFixed(2));
            this.addKhataTransaction({
              customerId: cust.id,
              customerName: cust.full_name,
              type: 'payment_subtract',
              amount: dec,
              previousBalance: prevBal,
              newBalance: cust.current_balance,
              notes: `Payment switched to ${nextMethod.toUpperCase()} (${order.invoice_number})`,
              orderId: order.id,
              invoiceNumber: order.invoice_number,
              userId,
            });
          }
        }
      }
      order.amount_paid = Number(order.grand_total) || 0;
      order.change_amount = 0;
      order.remaining_balance = 0;
      order.payment_status = 'paid';
    } else if (oldMethod !== 'credit' && nextMethod === 'credit') {
      if (targetCust) {
        order.customer_id = targetCust.id;
        order.customer_name = targetCust.full_name;
        order.customer_phone = targetCust.phone || order.customer_phone || '';
      } else if (options.customer_name && String(options.customer_name).trim()) {
        order.customer_name = String(options.customer_name).trim();
      }
      const rem = Number(order.grand_total) || 0;
      order.amount_paid = 0;
      order.change_amount = 0;
      order.remaining_balance = rem;
      order.payment_status = rem > 0 ? 'unpaid' : 'paid';
      if (order.customer_id && rem > 0) {
        const cust = (this.data.customers || []).find((c) => Number(c.id) === Number(order.customer_id));
        if (cust) {
          const prevBal = Number(cust.current_balance || 0);
          cust.current_balance = Number((prevBal + rem).toFixed(2));
          this.addKhataTransaction({
            customerId: cust.id,
            customerName: cust.full_name,
            type: 'credit_add',
            amount: rem,
            previousBalance: prevBal,
            newBalance: cust.current_balance,
            notes: `Switched to Credit/Khata (${order.invoice_number})`,
            orderId: order.id,
            invoiceNumber: order.invoice_number,
            userId,
          });
        }
      }
    } else if (nextMethod !== 'credit' && Number(order.amount_paid || 0) <= 0) {
      order.amount_paid = Number(order.grand_total) || 0;
      order.change_amount = 0;
      order.remaining_balance = 0;
      order.payment_status = 'paid';
    }

    order.payment_method = nextMethod;
    order.payment_updated_at = now;
    order.payment_updated_by = userId || null;
    if (oldMethod !== nextMethod) {
      if (!Array.isArray(order.payment_history)) order.payment_history = [];
      order.payment_history.push({
        from: oldMethod,
        to: nextMethod,
        changed_at: now,
        changed_by: userId || null,
      });
    }

    const newCashNet = nextMethod === 'cash'
      ? Math.min(Number(order.grand_total) || 0, Math.max(0, Number(order.amount_paid || 0) - Number(order.change_amount || 0)))
      : 0;
    const cashDelta = Number((newCashNet - oldCashNet).toFixed(2));
    const activeSession = this.getActiveCashSession();
    if (activeSession && cashDelta !== 0) {
      activeSession.expected_cash = Math.max(0, Number(((activeSession.expected_cash || 0) + cashDelta).toFixed(2)));
    }

    this.save();
    const updatedCustomer = order.customer_id
      ? (this.data.customers || []).find((c) => Number(c.id) === Number(order.customer_id)) || null
      : null;
    return { order, previous_method: oldMethod, customer: updatedCustomer };
  }

  // --- KITCHEN ORDERS ---
  getKitchenOrders(filterDate = null) {
    if (filterDate) {
      return (this.data.kitchen_orders || []).filter((k) => toLocalDateStr(k.created_at) === filterDate);
    }
    return this.data.kitchen_orders;
  }

  updateKitchenOrderStatus(ticketId, status) {
    const ticket = this.data.kitchen_orders.find((k) => k.id === Number(ticketId));
    if (!ticket) return null;
    ticket.status = status;
    ticket.updated_at = new Date().toISOString();

    // Sync with main order
    const mainOrder = this.getOrderById(ticket.order_id);
    if (mainOrder) {
      mainOrder.order_status = status;
    }

    this.save();
    return ticket;
  }

  // --- SUPPLIERS ---
  createSupplier(supData) {
    const nextId = this.data.suppliers.length ? Math.max(...this.data.suppliers.map((s) => s.id)) + 1 : 1;
    const sup = {
      id: nextId,
      name: supData.name,
      phone: supData.phone || '',
      address: supData.address || '',
      contact_person: supData.contact_person || '',
      opening_balance: 0,
      current_balance: 0,
      created_at: new Date().toISOString(),
    };
    this.data.suppliers.push(sup);
    this.save();
    return sup;
  }

  deleteSupplier(id) {
    const before = this.data.suppliers.length;
    this.data.suppliers = this.data.suppliers.filter((s) => s.id !== Number(id));
    if (this.data.suppliers.length !== before) {
      if (Array.isArray(this.data.supplier_transactions)) {
        this.data.supplier_transactions = this.data.supplier_transactions.filter((t) => Number(t.supplier_id) !== Number(id));
      }
      this.save();
      return true;
    }
    return false;
  }

  // --- PURCHASES & SUPPLIERS ---
  getPurchases() {
    return this.data.purchases;
  }

  createPurchase(purchaseData, userId = null) {
    const nextId = this.data.purchases.length ? Math.max(...this.data.purchases.map((p) => p.id)) + 1 : 1;
    const invNum = purchaseData.invoice_number || `PUR-${new Date().getFullYear()}-${1000 + nextId}`;
    const ingById = new Map((this.data.ingredients || []).map((i) => [Number(i.id), i]));
    const enrichedItems = Array.isArray(purchaseData.items)
      ? purchaseData.items.map((it) => {
          const ing = ingById.get(Number(it.ingredient_id));
          return {
            ...it,
            ingredient_name: it.ingredient_name || ing?.name || (it.ingredient_id ? `Item #${it.ingredient_id}` : ''),
            unit: it.unit || ing?.unit || '',
          };
        })
      : [];

    const receiptStatus = ['pending', 'partial', 'received'].includes(purchaseData.receipt_status)
      ? purchaseData.receipt_status
      : 'received';
    const paymentStatus = Number(purchaseData.paid_amount || 0) >= Number(purchaseData.total_amount || 0)
      ? 'paid'
      : Number(purchaseData.paid_amount || 0) > 0
        ? 'partial'
        : 'unpaid';

    const purchase = {
      id: nextId,
      invoice_number: invNum,
      supplier_id: Number(purchaseData.supplier_id),
      supplier_name: purchaseData.supplier_name,
      purchase_date: purchaseData.purchase_date || new Date().toISOString().slice(0, 10),
      discount: Number(purchaseData.discount) || 0,
      tax_amount: Number(purchaseData.tax_amount) || 0,
      transport_cost: Number(purchaseData.transport_cost) || 0,
      total_amount: Number(purchaseData.total_amount),
      paid_amount: Number(purchaseData.paid_amount) || 0,
      remaining_balance: Number(purchaseData.remaining_balance) || 0,
      payment_method: purchaseData.payment_method || 'cash',
      payment_status: purchaseData.payment_status || paymentStatus,
      receipt_status: receiptStatus,
      notes: purchaseData.notes || '',
      items: enrichedItems.map((it) => ({
        ...it,
        received_quantity: receiptStatus === 'received' ? Number(it.quantity || 0) : 0,
      })),
      created_by: userId,
      created_at: new Date().toISOString(),
    };

    // Update supplier ledger balance and preserve timestamped purchase record
    const supplier = this.data.suppliers.find((s) => s.id === purchase.supplier_id);
    const prevBalance = supplier ? Number(supplier.current_balance || 0) : 0;
    if (supplier) {
      supplier.current_balance = Number((prevBalance + purchase.remaining_balance).toFixed(2));
    }

    const itemSummary = enrichedItems.length
      ? enrichedItems.map((it) => `${it.quantity} ${it.unit || ''} ${it.ingredient_name}`.replace(/\s+/g, ' ').trim()).join(', ')
      : '';
    this.appendLedgerTransaction('supplier_transactions', {
      supplier_id: purchase.supplier_id,
      supplier_name: supplier?.name || purchase.supplier_name || '',
      type: 'purchase_add',
      amount: purchase.total_amount,
      paid_on_invoice: purchase.paid_amount,
      previous_balance: prevBalance,
      new_balance: supplier ? supplier.current_balance : purchase.remaining_balance,
      payment_method: purchase.payment_method,
      purchase_id: purchase.id,
      invoice_number: purchase.invoice_number,
      notes: `Purchase #${purchase.invoice_number}${itemSummary ? ' — ' + itemSummary : ''}${purchase.notes ? ' (' + purchase.notes + ')' : ''}`,
      created_by: userId,
      created_at: purchase.created_at,
    });

    // Physically receive stock + update weighted-average material cost when receipt_status === 'received'
    if (receiptStatus === 'received' && Array.isArray(purchase.items) && purchase.items.length > 0) {
      try {
        receivePurchaseItemsIntoStock(this, purchase, purchase.items, {
          userId,
          idempotencyKey: `grn:init:${purchase.id}`,
          allocateOverhead: true,
        });
      } catch (e) {
        console.error('Purchase stock addition notice:', e.message);
      }
    }

    this.data.purchases.unshift(purchase);
    this.save();
    return purchase;
  }

  // --- EMPLOYEES & PAYROLL ---
  getEmployees() {
    return this.data.employees;
  }

  createEmployee(empData) {
    const nextId = this.data.employees.length ? Math.max(...this.data.employees.map((e) => e.id)) + 1 : 1;
    const today = new Date();
    const todayLocal = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const emp = {
      id: nextId,
      full_name: empData.full_name,
      phone: empData.phone || '',
      address: empData.address || '',
      job_title: empData.job_title || 'Staff',
      salary: Number(empData.salary) || 0,
      salary_type: empData.salary_type || 'monthly',
      status: 'active',
      joining_date: empData.joining_date || todayLocal,
      emergency_contact: empData.emergency_contact || '',
      created_at: new Date().toISOString(),
    };
    this.data.employees.push(emp);
    this.save();
    return emp;
  }

  deleteEmployee(id) {
    const before = this.data.employees.length;
    this.data.employees = this.data.employees.filter((e) => e.id !== Number(id));
    if (this.data.employees.length !== before) {
      if (Array.isArray(this.data.staff_transactions)) {
        this.data.staff_transactions = this.data.staff_transactions.filter((t) => Number(t.employee_id) !== Number(id));
      }
      this.save();
      return true;
    }
    return false;
  }

  recordAttendance(attendanceList) {
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    for (const record of attendanceList) {
      let existing = this.data.attendance.find((a) => a.employee_id === Number(record.employee_id) && a.date === today);
      if (existing) {
        existing.status = record.status;
        existing.check_in_time = record.check_in_time || existing.check_in_time;
      } else {
        const nextId = this.data.attendance.length ? Math.max(...this.data.attendance.map((a) => a.id)) + 1 : 1;
        this.data.attendance.push({
          id: nextId,
          employee_id: Number(record.employee_id),
          date: today,
          status: record.status || 'present',
          check_in_time: record.check_in_time || '11:00 AM',
          notes: record.notes || '',
          created_at: new Date().toISOString(),
        });
      }
    }
    this.save();
    return this.data.attendance;
  }

  getOrCreateSalaryRecord(empId, monthStr = null) {
    const d = new Date();
    const todayLocal = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const payMonth = monthStr || todayLocal.slice(0, 7);
    const id = Number(empId);
    let rec =
      this.data.salary_records.find((r) => Number(r.employee_id) === id && r.month === payMonth) ||
      this.data.salary_records.find((r) => Number(r.employee_id) === id);
    if (!rec) {
      const emp = this.data.employees.find((e) => Number(e.id) === id);
      const baseSal = Number(emp?.salary) || 0;
      const recNextId = this.data.salary_records.length ? Math.max(...this.data.salary_records.map((r) => r.id)) + 1 : 1;
      rec = {
        id: recNextId,
        employee_id: id,
        month: payMonth,
        base_salary: baseSal,
        advance_paid: 0,
        deductions: 0,
        bonus: 0,
        net_payable: baseSal,
        paid_amount: 0,
        remaining_balance: baseSal,
        status: 'unpaid',
      };
      this.data.salary_records.push(rec);
    }
    return rec;
  }

  paySalary(paymentData) {
    const d = new Date();
    const todayLocal = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const paymentDate = paymentData.payment_date || todayLocal;
    const payMonth = paymentDate.slice(0, 7);
    const empId = Number(paymentData.employee_id);
    const payAmt = Number(paymentData.amount);
    const emp = this.data.employees.find((e) => Number(e.id) === empId);

    const rec = this.getOrCreateSalaryRecord(empId, payMonth);
    const prevRemaining = Number(rec.remaining_balance || 0);

    const nextId = this.data.salary_payments.length ? Math.max(...this.data.salary_payments.map((p) => p.id)) + 1 : 1;
    const payment = {
      id: nextId,
      employee_id: empId,
      salary_record_id: Number(paymentData.salary_record_id || rec.id),
      amount: payAmt,
      payment_type: paymentData.payment_type || 'salary_payment',
      payment_method: paymentData.payment_method || 'cash',
      payment_date: paymentDate,
      notes: paymentData.notes || '',
      created_by: paymentData.user_id || null,
      created_at: new Date().toISOString(),
    };

    if (payment.payment_type === 'advance') {
      rec.advance_paid = (Number(rec.advance_paid) || 0) + payAmt;
    } else if (payment.payment_type === 'bonus') {
      rec.bonus = (Number(rec.bonus) || 0) + payAmt;
      rec.net_payable = (Number(rec.net_payable) || 0) + payAmt;
    }
    rec.paid_amount = (Number(rec.paid_amount) || 0) + payAmt;
    rec.remaining_balance = Math.max(0, Number(((Number(rec.net_payable) || 0) - rec.paid_amount).toFixed(2)));
    rec.status = rec.remaining_balance === 0 ? 'paid' : 'partial';

    this.data.salary_payments.unshift(payment);
    this.appendLedgerTransaction('staff_transactions', {
      employee_id: empId,
      employee_name: emp?.full_name || '',
      salary_record_id: rec.id,
      payment_id: payment.id,
      type: payment.payment_type,
      amount: payAmt,
      previous_balance: prevRemaining,
      new_balance: rec.remaining_balance,
      payment_method: payment.payment_method,
      notes: payment.notes || (payment.payment_type === 'advance' ? 'Salary Advance' : 'Salary Payment'),
      created_by: paymentData.user_id || null,
      created_at: payment.created_at,
    });
    this.save();
    return payment;
  }

  // --- EXPENSES & BUDGETS ---
  getExpenses() {
    return this.data.expenses;
  }

  createExpense(expenseData, userId = null) {
    const nextId = this.data.expenses.length ? Math.max(...this.data.expenses.map((e) => e.id)) + 1 : 1;
    const cat = this.data.expense_categories.find((c) => c.id === Number(expenseData.category_id));
    const d = new Date();
    const todayLocal = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

    const exp = {
      id: nextId,
      category_id: Number(expenseData.category_id),
      category_name: cat ? cat.name : (expenseData.category_name || 'General Expense'),
      amount: Number(expenseData.amount),
      expense_date: expenseData.expense_date || todayLocal,
      paid_to: expenseData.paid_to || '',
      payment_method: expenseData.payment_method || 'cash',
      description: expenseData.description || '',
      created_by: userId,
      created_at: new Date().toISOString(),
    };

    this.data.expenses.unshift(exp);
    this.save();
    return exp;
  }

  // --- CASH DRAWER & SESSIONS ---
  getActiveCashSession() {
    return this.data.cash_sessions.find((s) => s.status === 'open');
  }

  openCashSession(openingCash = 0, user = null, notes = '') {
    const existing = this.getActiveCashSession();
    if (existing) return existing;
    const nextId = this.data.cash_sessions.length ? Math.max(...this.data.cash_sessions.map((s) => s.id)) + 1 : 1;
    const floatAmt = Math.max(0, Number(openingCash) || 0);
    const session = {
      id: nextId,
      user_id: user?.id || null,
      cashier_name: user?.full_name || user?.username || 'Cashier',
      opened_at: new Date().toISOString(),
      closed_at: null,
      opening_cash: floatAmt,
      closing_cash: null,
      expected_cash: floatAmt,
      difference: null,
      status: 'open',
      notes: notes || `Shift opened with Rs. ${floatAmt}`,
    };
    this.data.cash_sessions.unshift(session);
    this.save();
    return session;
  }

  closeCashSession(sessionId, closingCash, notes = '') {
    const session = this.data.cash_sessions.find((s) => s.id === Number(sessionId));
    if (!session) return null;

    session.closed_at = new Date().toISOString();
    session.closing_cash = Number(closingCash);
    session.difference = Number((session.closing_cash - session.expected_cash).toFixed(2));
    session.notes = notes;
    session.status = 'closed';

    this.save();
    return session;
  }

  resetTransactionalRecords({ scope = 'all', month = '', clear_parties = false, reset_stock = true } = {}) {
    const toLocalYM = (raw) => {
      if (!raw) return '';
      if (typeof raw === 'string' && /^\d{4}-\d{2}/.test(raw.trim())) {
        return raw.trim().slice(0, 7);
      }
      const d = new Date(raw);
      if (Number.isNaN(d.getTime())) return '';
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    };

    if (scope === 'month' && /^\d{4}-\d{2}$/.test(month)) {
      const removedOrderIds = new Set();
      this.data.orders = (this.data.orders || []).filter((o) => {
        if (toLocalYM(o.created_at) === month) {
          removedOrderIds.add(o.id);
          return false;
        }
        return true;
      });
      this.data.kitchen_orders = (this.data.kitchen_orders || []).filter(
        (k) => !removedOrderIds.has(k.order_id) && toLocalYM(k.created_at) !== month
      );
      this.data.purchases = (this.data.purchases || []).filter((p) => toLocalYM(p.purchase_date || p.created_at) !== month);
      this.data.supplier_payments = (this.data.supplier_payments || []).filter((sp) => toLocalYM(sp.payment_date || sp.created_at) !== month);
      this.data.supplier_transactions = (this.data.supplier_transactions || []).filter((st) => toLocalYM(st.created_at) !== month);
      this.data.stock_movements = (this.data.stock_movements || []).filter((m) => toLocalYM(m.created_at) !== month);
      this.data.attendance = (this.data.attendance || []).filter((a) => toLocalYM(a.date || a.created_at) !== month);
      this.data.salary_records = (this.data.salary_records || []).filter((sr) => sr.month !== month);
      this.data.salary_payments = (this.data.salary_payments || []).filter((sp) => toLocalYM(sp.payment_date || sp.created_at) !== month);
      this.data.staff_transactions = (this.data.staff_transactions || []).filter((st) => toLocalYM(st.created_at) !== month);
      this.data.expenses = (this.data.expenses || []).filter((e) => toLocalYM(e.expense_date || e.created_at) !== month);
      this.data.budgets = (this.data.budgets || []).filter((b) => b.month !== month);
      this.data.cash_sessions = (this.data.cash_sessions || []).filter((cs) => toLocalYM(cs.opened_at) !== month);
      this.data.khata_transactions = (this.data.khata_transactions || []).filter((kt) => toLocalYM(kt.created_at) !== month);
      if (this.data.orders.length === 0) {
        this.data.held_orders = [];
        this.data.refunds = [];
      }
      this.save();
      return { scope: 'month', month, removed_orders: removedOrderIds.size };
    }

    // Full transactional & balance fresh start (preserves menu, products, prices, recipes, images, settings, users)
    this.data.orders = [];
    this.data.kitchen_orders = [];
    this.data.held_orders = [];
    this.data.refunds = [];
    this.data.purchases = [];
    this.data.supplier_payments = [];
    this.data.supplier_transactions = [];
    this.data.stock_movements = [];
    this.data.attendance = [];
    this.data.salary_records = [];
    this.data.salary_payments = [];
    this.data.staff_transactions = [];
    this.data.expenses = [];
    this.data.budgets = [];
    this.data.cash_sessions = [];
    this.data.cash_movements = [];
    this.data.khata_transactions = [];
    this.data.workspace_drafts = {};
    this.data.day_sessions = [];
    this.data.price_history = [];
    (this.data.tables || []).forEach((t) => {
      t.status = 'available';
    });

    if (reset_stock) {
      (this.data.ingredients || []).forEach((ing) => {
        ing.current_stock = 0;
      });
    }

    if (clear_parties) {
      this.data.suppliers = [];
      this.data.employees = [];
      const walkin = (this.data.customers || []).find((c) => /walk-?in/i.test(c.full_name)) || {
        id: 1,
        full_name: 'Walk-in / Cash Customer',
        phone: '0300-0000000',
        address: 'Dine In / Counter',
        customer_type: 'regular',
        opening_balance: 0,
        current_balance: 0,
        created_at: new Date().toISOString(),
      };
      walkin.id = 1;
      walkin.opening_balance = 0;
      walkin.current_balance = 0;
      this.data.customers = [walkin];
    } else {
      (this.data.suppliers || []).forEach((s) => {
        s.opening_balance = 0;
        s.current_balance = 0;
      });
      (this.data.customers || []).forEach((c) => {
        c.opening_balance = 0;
        c.current_balance = 0;
      });
    }

    this.save();
    return { scope: 'all', clear_parties: Boolean(clear_parties), reset_stock: Boolean(reset_stock) };
  }

  // --- DAILY BUSINESS DAY ENGINE (DIN SHURU / DIN KHATAM / AUTO ROLLOVER) ---
  buildDayMetricsSnapshot(dateStr) {
    const orders = (this.data.orders || []).filter((o) => toLocalDateStr(o.created_at) === dateStr);
    const activeOrders = orders.filter((o) => o.order_status !== 'cancelled' && o.payment_status !== 'refunded');
    const cancelledOrders = orders.filter((o) => o.order_status === 'cancelled' || o.payment_status === 'refunded');
    const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

    const deliveryOrders = activeOrders.filter((o) => o.order_type === 'delivery');
    const dineInOrders = activeOrders.filter((o) => o.order_type === 'dine_in');
    const takeawayOrders = activeOrders.filter((o) => o.order_type === 'takeaway');
    const cashOrders = activeOrders.filter((o) => (o.payment_method || 'cash') === 'cash');
    const khataCreditTotal = round2(activeOrders.reduce((s, o) => s + (Number(o.remaining_balance) || 0), 0));
    const totalSales = round2(activeOrders.reduce((s, o) => s + (Number(o.grand_total) || 0), 0));

    const expenses = (this.data.expenses || []).filter((e) => toLocalDateStr(e.expense_date || e.created_at) === dateStr);
    const expensesTotal = round2(expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0));

    const purchases = (this.data.purchases || []).filter((p) => toLocalDateStr(p.purchase_date || p.created_at) === dateStr);
    const purchasesTotal = round2(purchases.reduce((s, p) => s + (Number(p.total_amount) || 0), 0));

    const salaries = (this.data.salary_payments || []).filter((sp) => toLocalDateStr(sp.payment_date || sp.created_at) === dateStr);
    const salariesTotal = round2(salaries.reduce((s, sp) => s + (Number(sp.amount) || 0), 0));

    const khataTxs = (this.data.khata_transactions || []).filter((kt) => toLocalDateStr(kt.created_at) === dateStr);
    const khataCollected = round2(khataTxs.filter((k) => k.type === 'payment_received').reduce((s, k) => s + (Number(k.amount) || 0), 0));
    const khataAdded = round2(khataTxs.filter((k) => k.type === 'credit_add').reduce((s, k) => s + (Number(k.amount) || 0), 0));

    return {
      date: dateStr,
      orders_count: activeOrders.length,
      cancelled_count: cancelledOrders.length,
      total_sales: totalSales,
      delivery_orders: deliveryOrders.length,
      delivery_sales: round2(deliveryOrders.reduce((s, o) => s + (Number(o.grand_total) || 0), 0)),
      dine_in_orders: dineInOrders.length,
      dine_in_guests: dineInOrders.reduce((s, o) => s + Math.max(1, parseInt(o.guest_count, 10) || 1), 0),
      dine_in_sales: round2(dineInOrders.reduce((s, o) => s + (Number(o.grand_total) || 0), 0)),
      takeaway_orders: takeawayOrders.length,
      takeaway_sales: round2(takeawayOrders.reduce((s, o) => s + (Number(o.grand_total) || 0), 0)),
      cash_sales: round2(cashOrders.reduce((s, o) => s + (Number(o.amount_paid) || 0) - (Number(o.change_amount) || 0), 0)),
      khata_credit_sales: khataCreditTotal,
      khata_collected: khataCollected,
      khata_added: khataAdded,
      expenses_count: expenses.length,
      expenses_total: expensesTotal,
      purchases_total: purchasesTotal,
      salaries_total: salariesTotal,
      estimated_net_profit: round2(totalSales - purchasesTotal - expensesTotal - salariesTotal),
    };
  }

  ensureBusinessDayActive() {
    if (!Array.isArray(this.data.day_sessions)) {
      this.data.day_sessions = [];
    }
    const todayStr = toLocalDateStr();
    let changed = false;

    // Auto-close any open previous-day sessions when a new calendar day starts
    for (const ds of this.data.day_sessions) {
      if (ds.business_date < todayStr && ds.status === 'open') {
        ds.status = 'auto_closed';
        ds.closed_at = ds.closed_at || new Date().toISOString();
        ds.closed_by_name = ds.closed_by_name || 'Auto Midnight Rollover';
        ds.metrics = this.buildDayMetricsSnapshot(ds.business_date);
        changed = true;
      }
    }

    if (changed) {
      // Auto-close leftover previous-day cash shifts & old kitchen tickets cleanly
      for (const cs of this.data.cash_sessions || []) {
        if (cs.status === 'open' && toLocalDateStr(cs.opened_at) < todayStr) {
          cs.status = 'auto_closed';
          cs.closed_at = new Date().toISOString();
          cs.closing_cash = Number(cs.expected_cash || 0);
          cs.difference = 0;
          cs.notes = (cs.notes ? cs.notes + ' | ' : '') + 'Auto-closed on new day rollover';
        }
      }
      for (const kt of this.data.kitchen_orders || []) {
        if (kt.status !== 'completed' && kt.status !== 'cancelled' && toLocalDateStr(kt.created_at) < todayStr) {
          kt.status = 'completed';
          kt.auto_closed_day = true;
        }
      }
      for (const tb of this.data.tables || []) {
        tb.status = 'available';
      }
    }

    let todaySess = this.data.day_sessions.find((d) => d.business_date === todayStr);
    if (!todaySess) {
      const nextId = this.data.day_sessions.length
        ? Math.max(...this.data.day_sessions.map((d) => d.id)) + 1
        : 1;
      todaySess = {
        id: nextId,
        business_date: todayStr,
        status: 'open',
        opening_cash: 0,
        closing_cash: null,
        opened_at: new Date().toISOString(),
        opened_by_name: 'Auto Day Start',
        closed_at: null,
        closed_by_name: null,
        notes: 'Fresh daily session started',
        metrics: null,
      };
      this.data.day_sessions.unshift(todaySess);
      changed = true;
    }

    if (changed) {
      this.save({ silentSync: !this.readyForSync, scope: 'day' });
    }
    return todaySess;
  }

  getDayOverview() {
    const todayStr = toLocalDateStr();
    const currentDay = this.ensureBusinessDayActive();
    const todayMetrics = this.buildDayMetricsSnapshot(todayStr);

    const sessionMap = new Map();
    for (const ds of this.data.day_sessions || []) {
      sessionMap.set(ds.business_date, {
        ...ds,
        metrics: ds.status === 'open' || !ds.metrics ? this.buildDayMetricsSnapshot(ds.business_date) : ds.metrics,
      });
    }

    // Ensure past activity dates (even before this feature) appear cleanly as separate daily books
    const seenDates = new Set(sessionMap.keys());
    const addActivityDate = (raw) => {
      const d = toLocalDateStr(raw);
      if (d && !seenDates.has(d)) {
        seenDates.add(d);
        sessionMap.set(d, {
          id: 0,
          business_date: d,
          status: d < todayStr ? 'auto_recorded' : 'open',
          opening_cash: 0,
          closing_cash: null,
          opened_at: null,
          closed_at: null,
          notes: 'Recorded day summary',
          metrics: this.buildDayMetricsSnapshot(d),
        });
      }
    };
    (this.data.orders || []).forEach((o) => addActivityDate(o.created_at));
    (this.data.expenses || []).forEach((e) => addActivityDate(e.expense_date || e.created_at));
    (this.data.purchases || []).forEach((p) => addActivityDate(p.purchase_date || p.created_at));

    const allDays = Array.from(sessionMap.values()).sort((a, b) =>
      b.business_date.localeCompare(a.business_date)
    );

    return {
      today_date: todayStr,
      current_day: { ...currentDay, metrics: todayMetrics },
      today_metrics: todayMetrics,
      past_days: allDays,
    };
  }

  startBusinessDay({ openingCash = 0, notes = '', user = null } = {}) {
    const todayStr = toLocalDateStr();
    const current = this.ensureBusinessDayActive();
    const floatAmt = Math.max(0, Number(openingCash) || 0);
    current.status = 'open';
    current.opening_cash = floatAmt;
    current.opened_at = new Date().toISOString();
    current.opened_by_name = user?.full_name || user?.username || 'Staff';
    current.closed_at = null;
    current.closed_by_name = null;
    current.notes = String(notes || `Day started with Rs. ${floatAmt}`).trim();
    if (!this.getActiveCashSession()) {
      this.openCashSession(floatAmt, user, current.notes);
    }
    this.save({ scope: 'day' });
    return { ...current, metrics: this.buildDayMetricsSnapshot(todayStr) };
  }

  closeBusinessDay({ closingCash = null, notes = '', user = null } = {}) {
    const todayStr = toLocalDateStr();
    const current = this.ensureBusinessDayActive();
    const activeCash = this.getActiveCashSession();
    const cashClosingVal = closingCash !== null && closingCash !== undefined && closingCash !== ''
      ? Number(closingCash)
      : (activeCash ? Number(activeCash.expected_cash || 0) : 0);

    if (activeCash && activeCash.status === 'open') {
      this.closeCashSession(activeCash.id, cashClosingVal, notes || 'End of Day Closing');
    }

    for (const kt of this.data.kitchen_orders || []) {
      if (kt.status !== 'completed' && kt.status !== 'cancelled' && toLocalDateStr(kt.created_at) === todayStr) {
        kt.status = 'completed';
        kt.updated_at = new Date().toISOString();
      }
    }
    for (const tb of this.data.tables || []) {
      tb.status = 'available';
    }

    const frozenMetrics = this.buildDayMetricsSnapshot(todayStr);
    current.status = 'closed';
    current.closing_cash = cashClosingVal;
    current.closed_at = new Date().toISOString();
    current.closed_by_name = user?.full_name || user?.username || 'Staff';
    current.notes = String(notes || 'End of Day Closed').trim();
    current.metrics = frozenMetrics;
    this.save({ scope: 'day' });
    return current;
  }

  reopenBusinessDay(user = null) {
    const todayStr = toLocalDateStr();
    const current = this.ensureBusinessDayActive();
    current.status = 'open';
    current.closed_at = null;
    current.notes = `${current.notes ? current.notes + ' | ' : ''}Reopened by ${user?.full_name || 'Staff'}`;
    this.save({ scope: 'day' });
    return { ...current, metrics: this.buildDayMetricsSnapshot(todayStr) };
  }

  // --- AUDIT LOGGING ---
  logAudit(userId, action, module, details) {
    const log = {
      id: this.data.audit_logs.length ? Math.max(...this.data.audit_logs.map((l) => l.id)) + 1 : 1,
      user_id: userId,
      action,
      module,
      details,
      timestamp: new Date().toISOString(),
    };
    this.data.audit_logs.unshift(log);
    if (this.data.audit_logs.length > 1000) {
      this.data.audit_logs.length = 1000;
    }
    this.save();
  }
}

export const db = new DatabaseStore();
export default db;
