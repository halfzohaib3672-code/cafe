import fs from 'node:fs';
import path from 'node:path';
import {
  BUNDLED_PUBLIC_ROOT,
  BUNDLED_STORAGE_GALLERY_DIR,
  IS_DESKTOP_USER_DATA,
  STORAGE_GALLERY_DIR,
  UPLOAD_GALLERY_DIR,
  resolvePublicAssetPath,
  resolveStorageGalleryPath,
} from '../config/paths.js';

// ============================================================================
// SAFE IDEMPOTENT MIGRATION: GARAGEM HAM BURGER MENU INTEGRATION & MEDIA GALLERY
// Preserves all existing orders, customers, staff, suppliers, and starter seeds.
// Prevents duplicate records when executed multiple times.
// ============================================================================

export function runGaragemMenuMigration(dbStore) {
  const data = dbStore.data;
  let changed = false;

  // Ensure new collections exist cleanly
  if (!Array.isArray(data.product_sizes)) { data.product_sizes = []; changed = true; }
  if (!Array.isArray(data.product_variations)) { data.product_variations = []; changed = true; }
  if (!Array.isArray(data.product_images)) { data.product_images = []; changed = true; }
  if (!Array.isArray(data.deal_components)) { data.deal_components = []; changed = true; }
  if (!Array.isArray(data.price_history)) { data.price_history = []; changed = true; }
  if (!Array.isArray(data.held_orders)) { data.held_orders = []; changed = true; }
  if (!Array.isArray(data.refunds)) { data.refunds = []; changed = true; }
  if (!Array.isArray(data.menu_gallery)) { data.menu_gallery = []; changed = true; }
  if (!Array.isArray(data.migrations_applied)) { data.migrations_applied = []; changed = true; }
  if (!Array.isArray(data.deleted_product_import_keys)) { data.deleted_product_import_keys = []; changed = true; }
  if (!Array.isArray(data.deleted_category_import_keys)) { data.deleted_category_import_keys = []; changed = true; }

  // 1. Update app_settings safely with GARAGEM HAM BURGER branding, real logo, address & phone
  if (!data.app_settings) data.app_settings = {};
  const logoDiskPath = resolvePublicAssetPath('uploads/branding/garagem_logo.jpg');
  const defaultLogoUrl = logoDiskPath ? '/uploads/branding/garagem_logo.jpg' : null;
  const brandingDefaults = {
    menu_brand_name: 'GARAGEM HAM BURGER',
    menu_brand_tagline: 'Burgers • Pizza • Fries • Turkish Wraps • Shakes • Fuel Up Deals',
    menu_theme: 'black_gold',
    menu_logo_url: defaultLogoUrl,
  };
  for (const [k, v] of Object.entries(brandingDefaults)) {
    if (data.app_settings[k] === undefined || (k === 'menu_logo_url' && data.app_settings[k] === null && !data.app_settings.logo_removed_by_admin && v !== null)) {
      data.app_settings[k] = v;
      changed = true;
    }
  }
  if (data.app_settings.address === 'Shop # 4-5, Commercial Market, Main Boulevard, Lahore') {
    data.app_settings.address = 'Near Middle School # 1, Multan Road Abdul Hakeem';
    changed = true;
  }
  if (data.app_settings.phone === '042-35889900 / 0300-1234567') {
    data.app_settings.phone = '0305-2840080 / 0302-6400158';
    changed = true;
  }

  // Ensure existing starter products (IDs 1..11) are cleanly tagged without deleting or breaking tests
  for (const p of data.products) {
    if (!p.menu_source) {
      p.menu_source = 'legacy_pizza_cafe';
      p.price_status = p.selling_price !== null && p.selling_price !== undefined ? 'confirmed' : 'unset';
      changed = true;
    }
  }

  // 2. Tag existing categories and add all 14 GARAGEM HAM BURGER categories safely
  const legacyCategoryNames = new Set(['Burger', 'Shawarma', 'Sandwich', 'Cold Drinks', 'Water Bottles', 'Snacks', 'Deals & Combos', 'Extra Items', 'Desserts']);
  for (const cat of data.categories) {
    if (!cat.menu_source) {
      if (cat.name === 'Pizza') {
        cat.import_key = 'cat_pizza';
        cat.slug = 'pizza';
        cat.menu_source = 'garagem_ham_burger';
        cat.garagem_sort_order = 12;
      } else if (cat.name === 'Fries') {
        cat.import_key = 'cat_fries';
        cat.slug = 'fries';
        cat.menu_source = 'garagem_ham_burger';
        cat.garagem_sort_order = 8;
      } else if (legacyCategoryNames.has(cat.name)) {
        cat.menu_source = 'legacy_pizza_cafe';
        cat.garagem_sort_order = 100 + cat.id;
      }
      changed = true;
    }
  }

  const garagemCategories = [
    { import_key: 'cat_regular_deals', name: 'Regular Deals', name_ur: 'ریگولر ڈیلز', slug: 'regular-deals', icon: '🔥', garagem_sort_order: 1 },
    { import_key: 'cat_birthday_deal', name: 'Birthday Deal', name_ur: 'برتھ ڈے ڈیل', slug: 'birthday-deal', icon: '🎂', garagem_sort_order: 2 },
    { import_key: 'cat_nuggets', name: 'Nuggets', name_ur: 'نگٹس', slug: 'nuggets', icon: '🍗', garagem_sort_order: 3 },
    { import_key: 'cat_oven_baked_wings', name: 'Oven Baked Wings', name_ur: 'اوون بیکڈ ونگز', slug: 'oven-baked-wings', icon: '🍗', garagem_sort_order: 4 },
    { import_key: 'cat_crispy_wings', name: 'Crispy Wings', name_ur: 'کرسپی ونگز', slug: 'crispy-wings', icon: '🔥', garagem_sort_order: 5 },
    { import_key: 'cat_freezing_beverages', name: 'Freezing / Beverages', name_ur: 'فریزنگ / مشروبات', slug: 'freezing-beverages', icon: '🧊', garagem_sort_order: 6 },
    { import_key: 'cat_ice_cream_shakes', name: 'Ice Cream / Shakes', name_ur: 'آئس کریم / شیکس', slug: 'ice-cream-shakes', icon: '🍨', garagem_sort_order: 7 },
    { import_key: 'cat_fries', name: 'Fries', name_ur: 'فرائز', slug: 'fries', icon: '🍟', garagem_sort_order: 8 },
    { import_key: 'cat_pasta', name: 'Pasta', name_ur: 'پاستا', slug: 'pasta', icon: '🍝', garagem_sort_order: 9 },
    { import_key: 'cat_sauces', name: 'Sauces', name_ur: 'ساسز', slug: 'sauces', icon: '🥣', garagem_sort_order: 10 },
    { import_key: 'cat_fuel_up_drinks', name: 'Fuel Up Drinks', name_ur: 'فیول اپ ڈرنکس', slug: 'fuel-up-drinks', icon: '🥤', garagem_sort_order: 11 },
    { import_key: 'cat_pizza', name: 'Pizza', name_ur: 'پیزا', slug: 'pizza', icon: '🍕', garagem_sort_order: 12 },
    { import_key: 'cat_main_drive_burgers', name: 'Main Drive Burgers', name_ur: 'مین ڈرائیو برگرز', slug: 'main-drive-burgers', icon: '🍔', garagem_sort_order: 13 },
    { import_key: 'cat_turkish_wraps', name: 'Turkish Wraps', name_ur: 'ترکش ریپس', slug: 'turkish-wraps', icon: '🌯', garagem_sort_order: 14 },
  ];

  const deletedCats = new Set(data.deleted_category_import_keys || []);
  const deletedProds = new Set(data.deleted_product_import_keys || []);

  const catMap = {};
  for (const catDef of garagemCategories) {
    if (deletedCats.has(catDef.import_key)) continue;
    let existing = data.categories.find(
      (c) => c.import_key === catDef.import_key || c.name.toLowerCase() === catDef.name.toLowerCase()
    );
    if (!existing) {
      const nextId = data.categories.length ? Math.max(...data.categories.map((c) => c.id)) + 1 : 1;
      existing = {
        id: nextId,
        name: catDef.name,
        name_ur: catDef.name_ur,
        slug: catDef.slug,
        icon: catDef.icon,
        import_key: catDef.import_key,
        menu_source: 'garagem_ham_burger',
        sort_order: catDef.garagem_sort_order,
        garagem_sort_order: catDef.garagem_sort_order,
        is_active: true,
      };
      data.categories.push(existing);
      changed = true;
    } else {
      if (!existing.import_key) { existing.import_key = catDef.import_key; changed = true; }
      if (!existing.slug) { existing.slug = catDef.slug; changed = true; }
      if (existing.menu_source !== 'garagem_ham_burger') { existing.menu_source = 'garagem_ham_burger'; changed = true; }
      if (existing.garagem_sort_order !== catDef.garagem_sort_order) {
        existing.garagem_sort_order = catDef.garagem_sort_order;
        changed = true;
      }
    }
    catMap[catDef.import_key] = existing.id;
  }

  // 3. Ensure raw ingredients & individual bottled drinks exist for stock tracking (WITHOUT inventing recipe gram weights)
  const ensureIngredients = [
    { key: 'ing_sting', name: 'Sting Energy Bottle', name_ur: 'اسٹنگ بوتل', unit: 'bottle', cost_per_unit: 0, min_stock_level: 12 },
    { key: 'ing_cola', name: 'Cola Bottle', name_ur: 'کولا بوتل', unit: 'bottle', cost_per_unit: 0, min_stock_level: 12 },
    { key: 'ing_7up', name: '7UP Bottle', name_ur: 'سیون اپ بوتل', unit: 'bottle', cost_per_unit: 0, min_stock_level: 12 },
    { key: 'ing_marinda', name: 'Marinda Bottle', name_ur: 'مرنڈا بوتل', unit: 'bottle', cost_per_unit: 0, min_stock_level: 12 },
    { key: 'ing_water_btl', name: 'Water Bottle (Fuel Up)', name_ur: 'واٹر بوتل', unit: 'bottle', cost_per_unit: 0, min_stock_level: 15 },
    { key: 'ing_beef_patty', name: 'Beef Patty', name_ur: 'بیف پیٹی', unit: 'piece', cost_per_unit: 0, min_stock_level: 10 },
    { key: 'ing_chapli_patty', name: 'Chapli Patty', name_ur: 'چپلی پیٹی', unit: 'piece', cost_per_unit: 0, min_stock_level: 10 },
    { key: 'ing_fish_fillet', name: 'Fish Fillet', name_ur: 'فش فلے', unit: 'piece', cost_per_unit: 0, min_stock_level: 8 },
    { key: 'ing_tortilla', name: 'Turkish Tortilla Wrap Sheet', name_ur: 'ترکش ریپ روٹی', unit: 'piece', cost_per_unit: 0, min_stock_level: 15 },
    { key: 'ing_wings_raw', name: 'Chicken Wings (Raw)', name_ur: 'چکن ونگز', unit: 'piece', cost_per_unit: 0, min_stock_level: 30 },
    { key: 'ing_nuggets_raw', name: 'Chicken Nuggets', name_ur: 'چکن نگٹس', unit: 'piece', cost_per_unit: 0, min_stock_level: 30 },
    { key: 'ing_pasta_penne', name: 'Pasta', name_ur: 'پاستا', unit: 'kg', cost_per_unit: 0, min_stock_level: 3 },
    { key: 'ing_sauce_sachet', name: 'Specialty Dip Sauces', name_ur: 'ڈپ ساسز', unit: 'piece', cost_per_unit: 0, min_stock_level: 20 },
  ];

  const ingMap = {};
  for (const ingDef of ensureIngredients) {
    let existing = data.ingredients.find((i) => i.import_key === ingDef.key || i.name.toLowerCase() === ingDef.name.toLowerCase());
    if (!existing) {
      const nextId = data.ingredients.length ? Math.max(...data.ingredients.map((i) => i.id)) + 1 : 1;
      existing = {
        id: nextId,
        import_key: ingDef.key,
        name: ingDef.name,
        name_ur: ingDef.name_ur,
        unit: ingDef.unit,
        current_stock: 0, // Zero until Admin/Purchase records stock
        min_stock_level: ingDef.min_stock_level,
        cost_per_unit: ingDef.cost_per_unit,
        updated_at: new Date().toISOString(),
      };
      data.ingredients.push(existing);
      changed = true;
    }
    ingMap[ingDef.key] = existing.id;
  }

  // Helper to idempotently insert Garagem product + its product_sizes
  const upsertProduct = (def) => {
    if (deletedProds.has(def.import_key)) return null;
    const catId = catMap[def.cat_key];
    if (!catId) return null;
    let existing = data.products.find((p) => p.import_key === def.import_key);

    // Calculate primary display price cleanly
    let primaryPrice = null;
    let priceStatus = def.price_status || 'confirmed';
    if (Array.isArray(def.sizes) && def.sizes.length > 0) {
      const firstConfirmed = def.sizes.find((s) => s.selling_price !== null && s.selling_price !== undefined);
      primaryPrice = firstConfirmed ? firstConfirmed.selling_price : null;
      if (!firstConfirmed) priceStatus = 'unset';
    } else if (def.selling_price !== null && def.selling_price !== undefined) {
      primaryPrice = def.selling_price;
    } else {
      priceStatus = 'unset';
    }

    if (!existing) {
      const nextId = data.products.length ? Math.max(...data.products.map((p) => p.id)) + 1 : 1;
      existing = {
        id: nextId,
        import_key: def.import_key,
        category_id: catId,
        menu_source: 'garagem_ham_burger',
        name: def.name,
        name_ur: def.name_ur || def.name,
        description: def.description || '',
        size: def.single_size || (def.sizes && def.sizes[0]?.size_name) || 'Regular',
        selling_price: primaryPrice,
        cost_price: 0,
        image_url: null, // Admin uploads authentic individual product photos
        is_active: true,
        is_deal: Boolean(def.is_deal),
        deal_label: def.deal_label || null,
        price_status: priceStatus,
        needs_review: Boolean(def.needs_review),
        review_notes: def.review_notes || null,
        track_stock: Boolean(def.track_stock),
        linked_ingredient_id: def.linked_ing_key ? ingMap[def.linked_ing_key] : null,
        barcode: def.barcode || def.import_key.toUpperCase(),
        tax_percent: def.tax_percent !== undefined ? def.tax_percent : 0,
        prep_time_minutes: def.prep_time_minutes || 15,
        created_at: new Date().toISOString(),
      };
      data.products.push(existing);
      changed = true;
    }

    // Ensure product_sizes rows exist for this product
    const targetSizes = Array.isArray(def.sizes) && def.sizes.length > 0
      ? def.sizes
      : [{
          size_name: def.single_size || (def.is_deal ? 'Deal' : 'Regular'),
          selling_price: def.selling_price !== undefined ? def.selling_price : null,
          price_status: priceStatus,
          needs_review: Boolean(def.needs_review),
          review_notes: def.review_notes || null,
        }];

    targetSizes.forEach((sz, idx) => {
      const sizeExists = data.product_sizes.find(
        (ps) => ps.product_id === existing.id && ps.size_name.toLowerCase() === sz.size_name.toLowerCase()
      );
      if (!sizeExists) {
        const nextSizeId = data.product_sizes.length ? Math.max(...data.product_sizes.map((s) => s.id)) + 1 : 1;
        data.product_sizes.push({
          id: nextSizeId,
          product_id: existing.id,
          size_name: sz.size_name,
          selling_price: sz.selling_price !== undefined ? sz.selling_price : null,
          cost_price: 0,
          price_status: sz.selling_price !== null && sz.selling_price !== undefined ? 'confirmed' : 'unset',
          needs_review: Boolean(sz.needs_review || def.needs_review),
          review_notes: sz.review_notes || def.review_notes || null,
          barcode: `${existing.barcode}-${sz.size_name.replace(/\s+/g, '').toUpperCase()}`,
          sort_order: idx + 1,
          is_active: true,
        });
        changed = true;
      }
    });

    return existing;
  };

  // ============================================================================
  // 4. IMPORT NON-DEAL MENU PRODUCTS FIRST (SO DEALS CAN REFERENCE THEM!)
  // ============================================================================

  // --- CATEGORY: NUGGETS ---
  upsertProduct({
    import_key: 'garagem_nuggets',
    cat_key: 'cat_nuggets',
    name: 'NUGGETS',
    name_ur: 'چکن نگٹس',
    description: 'Crispy golden chicken nuggets',
    sizes: [
      { size_name: '5 Pieces', selling_price: 300 },
      { size_name: '10 Pieces', selling_price: 600 },
    ],
  });

  // --- CATEGORY: OVEN BAKED WINGS ---
  upsertProduct({
    import_key: 'garagem_oven_baked_wings',
    cat_key: 'cat_oven_baked_wings',
    name: 'OVEN BAKED WINGS',
    name_ur: 'اوون بیکڈ ونگز',
    description: 'Flame oven-baked spiced wings',
    sizes: [
      { size_name: '5 Pieces', selling_price: 300 },
      { size_name: '10 Pieces', selling_price: 550 },
    ],
  });

  // --- CATEGORY: CRISPY WINGS ---
  upsertProduct({
    import_key: 'garagem_crispy_wings',
    cat_key: 'cat_crispy_wings',
    name: 'CRISPY WINGS',
    name_ur: 'کرسپی ونگز',
    description: 'Crunchy golden fried hot wings',
    sizes: [
      { size_name: '5 Pieces', selling_price: 300 },
      { size_name: '10 Pieces', selling_price: 600 },
    ],
  });

  // --- CATEGORY: FREEZING / BEVERAGES ---
  upsertProduct({
    import_key: 'garagem_mint_margarita',
    cat_key: 'cat_freezing_beverages',
    name: 'MINT MARGARITA',
    name_ur: 'منٹ مارگریٹا',
    description: 'Chilled refreshing mint lemon beverage',
    sizes: [
      { size_name: 'Medium', selling_price: 250 },
      { size_name: 'Large', selling_price: 300 },
    ],
    prep_time_minutes: 5,
  });

  upsertProduct({
    import_key: 'garagem_cold_coffee',
    cat_key: 'cat_freezing_beverages',
    name: 'COLD COFFEE',
    name_ur: 'کولڈ کافی',
    description: 'Iced blended cold coffee',
    sizes: [
      { size_name: 'Medium', selling_price: 300 },
      { size_name: 'Large', selling_price: 350 },
    ],
    prep_time_minutes: 5,
  });

  upsertProduct({
    import_key: 'garagem_hot_coffee',
    cat_key: 'cat_freezing_beverages',
    name: 'HOT COFFEE',
    name_ur: 'ہاٹ کافی',
    description: 'Hot brewed cafe coffee',
    sizes: [
      { size_name: 'Medium', selling_price: 300 },
      { size_name: 'Large', selling_price: 350 },
    ],
    prep_time_minutes: 5,
  });

  // --- CATEGORY: ICE CREAM / SHAKES ---
  for (const shake of [
    { key: 'garagem_oreo_shake', name: 'OREO SHAKE', ur: 'اوریو شیک' },
    { key: 'garagem_mango_shake', name: 'MANGO SHAKE', ur: 'مینگو شیک' },
    { key: 'garagem_strawberry_shake', name: 'STRAWBERRY SHAKE', ur: 'اسٹرابیری شیک' },
    { key: 'garagem_vanilla_shake', name: 'VANILLA SHAKE', ur: 'ونیلا شیک' },
  ]) {
    upsertProduct({
      import_key: shake.key,
      cat_key: 'cat_ice_cream_shakes',
      name: shake.name,
      name_ur: shake.ur,
      description: 'Thick creamy ice cream shake',
      sizes: [
        { size_name: 'Medium', selling_price: 350 },
        { size_name: 'Large', selling_price: 450 },
      ],
      prep_time_minutes: 6,
    });
  }

  // --- CATEGORY: FRIES ---
  const prodLoadedFries = upsertProduct({
    import_key: 'garagem_loaded_fries',
    cat_key: 'cat_fries',
    name: 'LOADED FRIES',
    name_ur: 'لوڈڈ فرائز',
    description: 'Loaded cheesy fries with signature sauces',
    sizes: [
      {
        size_name: 'Medium',
        selling_price: 600,
        needs_review: true,
        review_notes: 'Reference menu shows Medium Rs. 600 and Large Rs. 400 (appears reversed). Preserved verbatim.',
      },
      {
        size_name: 'Large',
        selling_price: 400,
        needs_review: true,
        review_notes: 'Reference menu shows Medium Rs. 600 and Large Rs. 400 (appears reversed). Preserved verbatim.',
      },
    ],
    needs_review: true,
    review_notes: 'Medium (Rs. 600) and Large (Rs. 400) prices appear reversed on reference menu artwork. Preserved verbatim; editable by Admin.',
  });

  const prodFrenchFries = upsertProduct({
    import_key: 'garagem_french_fries',
    cat_key: 'cat_fries',
    name: 'FRENCH FRIES',
    name_ur: 'فرینچ فرائز',
    description: 'Golden salted French fries',
    sizes: [
      { size_name: 'Medium', selling_price: 300 },
      { size_name: 'Large', selling_price: 400 },
    ],
  });

  upsertProduct({
    import_key: 'garagem_chicken_fries',
    cat_key: 'cat_fries',
    name: 'CHICKEN FRIES',
    name_ur: 'چکن فرائز',
    description: 'Crispy tender chicken fries strips',
    sizes: [
      { size_name: '5 Pieces', selling_price: 130 },
      { size_name: '10 Pieces', selling_price: 250 },
    ],
  });

  // --- CATEGORY: PASTA ---
  upsertProduct({
    import_key: 'garagem_kabab_bites',
    cat_key: 'cat_pasta',
    name: 'KABAB BITES',
    name_ur: 'کباب بائٹس پاستا',
    description: 'Signature kabab bites dish',
    single_size: 'Regular',
    selling_price: 700,
  });

  upsertProduct({
    import_key: 'garagem_flaming_pasta',
    cat_key: 'cat_pasta',
    name: 'FLAMING PASTA',
    name_ur: 'فلیمنگ پاستا',
    description: 'Spicy creamy baked flaming pasta',
    sizes: [
      { size_name: 'Medium', selling_price: 480 },
      { size_name: 'Large', selling_price: 750 },
    ],
  });

  upsertProduct({
    import_key: 'garagem_crunchy_pasta',
    cat_key: 'cat_pasta',
    name: 'CRUNCHY PASTA',
    name_ur: 'کرنچی پاستا',
    description: 'Cheese & crispy chicken crunchy pasta',
    sizes: [
      { size_name: 'Medium', selling_price: 480 },
      { size_name: 'Large', selling_price: 780 },
    ],
  });

  // --- CATEGORY: SAUCES ---
  for (const sauce of [
    { key: 'garagem_sauce_chipotle', name: 'Kix Chipotle' },
    { key: 'garagem_sauce_atomic', name: 'Zic Atomic' },
    { key: 'garagem_sauce_garlic', name: 'Helix Garlic' },
    { key: 'garagem_sauce_bbq', name: 'Havoline B.B.Q' },
  ]) {
    upsertProduct({
      import_key: sauce.key,
      cat_key: 'cat_sauces',
      name: sauce.name,
      description: 'Garagem signature dip sauce',
      single_size: 'Single',
      selling_price: 50,
      prep_time_minutes: 2,
    });
  }

  // --- CATEGORY: FUEL UP DRINKS (UNSET PRICES + BOTTLE STOCK TRACKING) ---
  for (const drink of [
    { key: 'garagem_drink_sting', name: 'Sting', ing_key: 'ing_sting', review_notes: 'Price not shown on reference menu artwork. Set price in Admin before billing.' },
    { key: 'garagem_drink_cola', name: 'Cola', ing_key: 'ing_cola', review_notes: 'Price not shown on reference menu artwork. Set price in Admin before billing.' },
    { key: 'garagem_drink_7up', name: '7UP', ing_key: 'ing_7up', review_notes: 'Price not shown on reference menu artwork. Set price in Admin before billing.' },
    { key: 'garagem_drink_marinda', name: 'Marinda', ing_key: 'ing_marinda', review_notes: 'Price not shown on reference menu artwork; artwork spelling "Marinda" preserved.' },
    { key: 'garagem_drink_water', name: 'Water', ing_key: 'ing_water_btl', review_notes: 'Price not shown on reference menu artwork. Set price in Admin before billing.' },
  ]) {
    upsertProduct({
      import_key: drink.key,
      cat_key: 'cat_fuel_up_drinks',
      name: drink.name,
      description: 'Chilled bottled beverage (Stock-tracked)',
      single_size: 'Bottle',
      selling_price: null,
      price_status: 'unset',
      needs_review: true,
      review_notes: drink.review_notes,
      track_stock: true,
      linked_ing_key: drink.ing_key,
      prep_time_minutes: 1,
    });
  }

  // --- CATEGORY: PIZZA (20 GARAGEM PIZZAS) ---
  upsertProduct({ import_key: 'garagem_pizza_deep_pan', cat_key: 'cat_pizza', name: 'DEEP PAN', sizes: [{ size_name: 'Medium', selling_price: 1000 }, { size_name: 'Large', selling_price: 1400 }] });
  upsertProduct({ import_key: 'garagem_pizza_extreme', cat_key: 'cat_pizza', name: 'EXTREME PIZZA', sizes: [{ size_name: 'Medium', selling_price: 1250 }, { size_name: 'Large', selling_price: 1950 }] });
  upsertProduct({ import_key: 'garagem_pizza_crown_crust', cat_key: 'cat_pizza', name: 'CROWN CRUST', sizes: [{ size_name: 'Medium', selling_price: 1050 }, { size_name: 'Large', selling_price: 1500 }] });
  upsertProduct({ import_key: 'garagem_pizza_stuffed_crust', cat_key: 'cat_pizza', name: 'STUFFED CRUST PIZZA', sizes: [{ size_name: 'Medium', selling_price: 1050 }, { size_name: 'Large', selling_price: 1500 }] });
  upsertProduct({ import_key: 'garagem_pizza_behari_kebab', cat_key: 'cat_pizza', name: 'BEHARI KEBAB', sizes: [{ size_name: 'Small', selling_price: 650 }, { size_name: 'Medium', selling_price: 1050 }, { size_name: 'Large', selling_price: 1500 }] });
  const prodLazania = upsertProduct({
    import_key: 'garagem_pizza_lazania', cat_key: 'cat_pizza', name: 'LAZANIA PIZZA',
    sizes: [{ size_name: 'Small', selling_price: 700 }, { size_name: 'Medium', selling_price: 1100 }, { size_name: 'Large', selling_price: 1500 }],
    needs_review: true, review_notes: 'Original artwork spelling "LAZANIA PIZZA" preserved for Admin review.',
  });
  upsertProduct({
    import_key: 'garagem_pizza_malai_botti', cat_key: 'cat_pizza', name: 'MALAI BOTTI PIZZA',
    sizes: [{ size_name: 'Small', selling_price: 600 }, { size_name: 'Medium', selling_price: 1000 }, { size_name: 'Large', selling_price: 1450 }],
    needs_review: true, review_notes: 'Original artwork spelling "MALAI BOTTI" preserved for Admin review.',
  });
  upsertProduct({ import_key: 'garagem_pizza_grilled', cat_key: 'cat_pizza', name: 'GRILLED PIZZA', sizes: [{ size_name: 'Medium', selling_price: 1100 }, { size_name: 'Large', selling_price: 1450 }] });
  const prodTrainPizza = upsertProduct({ import_key: 'garagem_pizza_train', cat_key: 'cat_pizza', name: 'TRAIN PIZZA', sizes: [{ size_name: 'Large', selling_price: 2000 }] });
  upsertProduct({ import_key: 'garagem_pizza_square', cat_key: 'cat_pizza', name: 'SQUARE PIZZA', sizes: [{ size_name: 'Small', selling_price: 650 }, { size_name: 'Medium', selling_price: 1050 }, { size_name: 'Large', selling_price: 1500 }] });
  const prodTikka = upsertProduct({ import_key: 'garagem_pizza_chicken_tikka', cat_key: 'cat_pizza', name: 'CHICKEN TIKKA', sizes: [{ size_name: 'Small', selling_price: 550 }, { size_name: 'Medium', selling_price: 850 }, { size_name: 'Large', selling_price: 1000 }] });
  upsertProduct({ import_key: 'garagem_pizza_cheese_lover', cat_key: 'cat_pizza', name: 'CHEESE LOVER', sizes: [{ size_name: 'Medium', selling_price: 900 }, { size_name: 'Large', selling_price: 1100 }] });
  upsertProduct({ import_key: 'garagem_pizza_two_flavours', cat_key: 'cat_pizza', name: 'TWO FLAVOURS', sizes: [{ size_name: 'Small', selling_price: 600 }, { size_name: 'Medium', selling_price: 900 }, { size_name: 'Large', selling_price: 1050 }] });
  upsertProduct({ import_key: 'garagem_pizza_chicken_lover', cat_key: 'cat_pizza', name: 'CHICKEN LOVER', sizes: [{ size_name: 'Medium', selling_price: 900 }, { size_name: 'Large', selling_price: 1100 }] });
  upsertProduct({ import_key: 'garagem_pizza_hot_n_spicy', cat_key: 'cat_pizza', name: 'HOT N SPICY', sizes: [{ size_name: 'Small', selling_price: 550 }, { size_name: 'Medium', selling_price: 850 }, { size_name: 'Large', selling_price: 1000 }] });
  upsertProduct({ import_key: 'garagem_pizza_stacker', cat_key: 'cat_pizza', name: 'PIZZA STACKER', single_size: 'Regular', selling_price: 750 });
  upsertProduct({
    import_key: 'garagem_pizza_garagam_sign', cat_key: 'cat_pizza', name: 'GARAGAM SIGN. PIZZA',
    sizes: [{ size_name: 'Medium', selling_price: 1200 }, { size_name: 'Large', selling_price: 1900 }],
    needs_review: true, review_notes: 'Original artwork spelling "GARAGAM SIGN. PIZZA" preserved for Admin review.',
  });
  upsertProduct({
    import_key: 'garagem_pizza_calazone_chuncks', cat_key: 'cat_pizza', name: 'CALAZONE CHUNCKS',
    single_size: 'Regular', selling_price: 1050,
    needs_review: true, review_notes: 'Original artwork spelling "CALAZONE CHUNCKS" preserved for Admin review.',
  });
  const prodXLFam = upsertProduct({ import_key: 'garagem_pizza_xl_family', cat_key: 'cat_pizza', name: 'XL FAMILY PIZZA', sizes: [{ size_name: 'Large', selling_price: 2200 }] });
  upsertProduct({ import_key: 'garagem_pizza_chicken_fajita', cat_key: 'cat_pizza', name: 'CHICKEN FAJITA', sizes: [{ size_name: 'Small', selling_price: 550 }, { size_name: 'Medium', selling_price: 850 }, { size_name: 'Large', selling_price: 1000 }] });

  // --- CATEGORY: MAIN DRIVE BURGERS ---
  const prodHillux = upsertProduct({
    import_key: 'garagem_burger_hillux_fillet', cat_key: 'cat_main_drive_burgers', name: 'HILLUX FILLET',
    sizes: [{ size_name: 'Medium', selling_price: 400 }, { size_name: 'Large', selling_price: 580 }],
    needs_review: true, review_notes: 'Burgers section uses "HILLUX FILLET" while Deal 2 artwork writes "Hilluxe Fillet Burger".',
  });
  const prodZinger = upsertProduct({
    import_key: 'garagem_burger_corolla_zinger', cat_key: 'cat_main_drive_burgers', name: 'COROLLA ZINGER',
    sizes: [{ size_name: 'Medium', selling_price: 380 }, { size_name: 'Large', selling_price: 530 }],
  });
  const prodCivic = upsertProduct({
    import_key: 'garagem_burger_civic_grilled', cat_key: 'cat_main_drive_burgers', name: 'CIVIC GRILLED',
    sizes: [{ size_name: 'Medium', selling_price: 400 }, { size_name: 'Large', selling_price: 600 }],
  });
  const prodPicanto = upsertProduct({
    import_key: 'garagem_burger_picanto_chapli', cat_key: 'cat_main_drive_burgers', name: 'PICANTO CHAPLI',
    sizes: [{ size_name: 'Medium', selling_price: 270 }, { size_name: 'Large', selling_price: 350 }],
  });
  const prodAltoo = upsertProduct({
    import_key: 'garagem_burger_altoo_patty', cat_key: 'cat_main_drive_burgers', name: 'ALTOO PATTY',
    sizes: [{ size_name: 'Medium', selling_price: 270 }, { size_name: 'Large', selling_price: 350 }],
    needs_review: true, review_notes: 'Original artwork spelling "ALTOO PATTY" preserved (Deals write "Alto Patty").',
  });
  upsertProduct({
    import_key: 'garagem_burger_fish', cat_key: 'cat_main_drive_burgers', name: 'FISH BURGER',
    description: 'Only One Sauce',
    single_size: 'Regular', selling_price: 650,
  });
  upsertProduct({
    import_key: 'garagem_burger_beef', cat_key: 'cat_main_drive_burgers', name: 'BEEF BURGER',
    sizes: [{ size_name: 'Medium', selling_price: 450 }, { size_name: 'Large', selling_price: 750 }],
  });

  // --- CATEGORY: TURKISH WRAPS ---
  const prod28W = upsertProduct({
    import_key: 'garagem_wrap_28_wheeler', cat_key: 'cat_turkish_wraps', name: '28-WHEELER',
    sizes: [{ size_name: 'Medium', selling_price: 450 }, { size_name: 'Large', selling_price: 680 }],
  });
  const prod24W = upsertProduct({
    import_key: 'garagem_wrap_24_wheeler', cat_key: 'cat_turkish_wraps', name: '24-WHEELER',
    sizes: [{ size_name: 'Medium', selling_price: 440 }, { size_name: 'Large', selling_price: 640 }],
  });
  const prod22W = upsertProduct({
    import_key: 'garagem_wrap_22_wheeler', cat_key: 'cat_turkish_wraps', name: '22-WHEELER',
    sizes: [{ size_name: 'Medium', selling_price: 460 }, { size_name: 'Large', selling_price: 660 }],
  });

  // ============================================================================
  // 5. IMPORT ALL 15 REGULAR DEALS + 1 BIRTHDAY DEAL + COMPONENT LINKS
  // ============================================================================
  const upsertDeal = (def) => {
    const dealProd = upsertProduct({
      import_key: def.import_key,
      cat_key: def.cat_key || 'cat_regular_deals',
      name: def.name,
      description: def.components.map((c) => c.label).join(' • '),
      single_size: 'Deal',
      selling_price: def.price,
      is_deal: true,
      deal_label: def.deal_label || def.name,
      needs_review: Boolean(def.needs_review),
      review_notes: def.review_notes || null,
      prep_time_minutes: 20,
    });
    if (!dealProd) return null;

    const hasComponents = data.deal_components.some((dc) => dc.deal_product_id === dealProd.id);
    if (!hasComponents) {
      def.components.forEach((comp, idx) => {
        const nextCompId = data.deal_components.length ? Math.max(...data.deal_components.map((d) => d.id)) + 1 : 1;
        data.deal_components.push({
          id: nextCompId,
          deal_product_id: dealProd.id,
          component_name: comp.label,
          linked_product_id: comp.linked_product_id || null,
          size_name: comp.size_name || null,
          quantity: comp.quantity || 1,
          sort_order: idx + 1,
        });
        changed = true;
      });
    }
    return dealProd;
  };

  upsertDeal({
    import_key: 'garagem_deal_1', name: 'DEAL NO. 1', price: 1250,
    components: [
      { label: '3 Corolla Zinger', linked_product_id: prodZinger?.id || null, size_name: 'Medium', quantity: 3 },
      { label: '1 Ltr Cold Drink', quantity: 1 },
      { label: 'Regular Fries', linked_product_id: prodFrenchFries?.id || null, size_name: 'Medium', quantity: 1 },
    ],
  });

  upsertDeal({
    import_key: 'garagem_deal_2', name: 'DEAL NO. 2', price: 900,
    needs_review: true,
    review_notes: 'Artwork writes "Hilluxe Fillet Burger"; main burger section writes "HILLUX FILLET".',
    components: [
      { label: '2 Hilluxe Fillet Burger', linked_product_id: prodHillux?.id || null, size_name: 'Medium', quantity: 2 },
      { label: '2 Regular Drink', quantity: 2 },
    ],
  });

  upsertDeal({
    import_key: 'garagem_deal_3', name: 'DEAL NO. 3', price: 1050,
    components: [
      { label: '1 28-Wheeler Wrap', linked_product_id: prod28W?.id || null, size_name: 'Medium', quantity: 1 },
      { label: '1 Alto Patty Burger', linked_product_id: prodAltoo?.id || null, size_name: 'Medium', quantity: 1 },
      { label: '1 Picanto Chapli', linked_product_id: prodPicanto?.id || null, size_name: 'Medium', quantity: 1 },
      { label: '1 NR Cold Drink', quantity: 1 },
    ],
  });

  upsertDeal({
    import_key: 'garagem_deal_4', name: 'DEAL NO. 4', price: 850,
    components: [
      { label: '1 Civic Grilled Burger', linked_product_id: prodCivic?.id || null, size_name: 'Medium', quantity: 1 },
      { label: '1 24-Wheeler Wrap', linked_product_id: prod24W?.id || null, size_name: 'Medium', quantity: 1 },
      { label: 'Medium French Fries', linked_product_id: prodFrenchFries?.id || null, size_name: 'Medium', quantity: 1 },
      { label: '2 Regular Cold Drink', quantity: 2 },
    ],
  });

  upsertDeal({
    import_key: 'garagem_deal_5', name: 'DEAL NO. 5', price: 1150,
    components: [
      { label: 'Large Loaded Fries', linked_product_id: prodLoadedFries?.id || null, size_name: 'Large', quantity: 1 },
      { label: '1 22-Wheeler Wrap', linked_product_id: prod22W?.id || null, size_name: 'Medium', quantity: 1 },
      { label: '2 Regular Cold Drink', quantity: 2 },
    ],
  });

  upsertDeal({
    import_key: 'garagem_deal_6', name: 'DEAL NO. 6', price: 1850,
    components: [
      { label: 'Medium Lazania Pizza', linked_product_id: prodLazania?.id || null, size_name: 'Medium', quantity: 1 },
      { label: 'Medium French Fries', linked_product_id: prodFrenchFries?.id || null, size_name: 'Medium', quantity: 1 },
      { label: '1 24-Wheeler Medium', linked_product_id: prod24W?.id || null, size_name: 'Medium', quantity: 1 },
      { label: '2 Sauces', quantity: 2 },
    ],
  });

  upsertDeal({
    import_key: 'garagem_deal_7', name: 'DEAL NO. 7', price: 2200,
    components: [
      { label: 'XL Large Family Pizza', linked_product_id: prodXLFam?.id || null, size_name: 'Large', quantity: 1 },
      { label: '1 Ltr Cold Drink', quantity: 1 },
    ],
  });

  upsertDeal({
    import_key: 'garagem_deal_8', name: 'DEAL NO. 8', price: 1900,
    components: [
      { label: '2 Large Pizza', linked_product_id: prodTikka?.id || null, size_name: 'Large', quantity: 2 },
    ],
  });

  upsertDeal({
    import_key: 'garagem_deal_9_a', name: 'DEAL NO. 9', price: 600,
    deal_label: 'Deal No. 9 (Entry A - Rs. 600)',
    needs_review: true,
    review_notes: 'First of two distinct Deal No. 9 entries on reference menu artwork (preserved separately).',
    components: [
      { label: '1 Corolla Zinger Burger', linked_product_id: prodZinger?.id || null, size_name: 'Medium', quantity: 1 },
      { label: '1 Small Fries', linked_product_id: prodFrenchFries?.id || null, size_name: 'Medium', quantity: 1 },
      { label: '345ml Drink', quantity: 1 },
    ],
  });

  upsertDeal({
    import_key: 'garagem_deal_9_b', name: 'DEAL NO. 9', price: 720,
    deal_label: 'Deal No. 9 (Entry B - Rs. 720)',
    needs_review: true,
    review_notes: 'Second of two distinct Deal No. 9 entries on reference menu artwork (preserved separately).',
    components: [
      { label: '1 Corolla Zinger Medium', linked_product_id: prodZinger?.id || null, size_name: 'Medium', quantity: 1 },
      { label: '1 Alto Patty', linked_product_id: prodAltoo?.id || null, size_name: 'Medium', quantity: 1 },
      { label: '500ml Drink', quantity: 1 },
    ],
  });

  upsertDeal({
    import_key: 'garagem_deal_10', name: 'DEAL NO. 10', price: 1199,
    components: [
      { label: '1 Medium Tikka Pizza', linked_product_id: prodTikka?.id || null, size_name: 'Medium', quantity: 1 },
      { label: '5 Hot Wings', quantity: 1 },
      { label: '1 Ltr Drink', quantity: 1 },
    ],
  });

  upsertDeal({
    import_key: 'garagem_deal_11', name: 'DEAL NO. 11', price: 1599,
    components: [
      { label: '1 Large Tikka Pizza', linked_product_id: prodTikka?.id || null, size_name: 'Large', quantity: 1 },
      { label: '10 Hot Wings', quantity: 1 },
      { label: '1 Ltr Cold Drink', quantity: 1 },
    ],
  });

  // Deal 12 deliberately omitted because it does not exist in reference menu artwork
  upsertDeal({
    import_key: 'garagem_deal_13', name: 'DEAL NO. 13', price: 999,
    needs_review: true,
    review_notes: 'Note: Deal No. 12 was not present on reference menu artwork and was not invented.',
    components: [
      { label: '1 Small Tikka', linked_product_id: prodTikka?.id || null, size_name: 'Small', quantity: 1 },
      { label: '1 Corolla Zinger', linked_product_id: prodZinger?.id || null, size_name: 'Medium', quantity: 1 },
      { label: '500ml Cold Drink', quantity: 1 },
    ],
  });

  upsertDeal({
    import_key: 'garagem_deal_14', name: 'DEAL NO. 14', price: 1650,
    components: [
      { label: '1 Medium Pizza', linked_product_id: prodTikka?.id || null, size_name: 'Medium', quantity: 1 },
      { label: '2 Corolla Zinger', linked_product_id: prodZinger?.id || null, size_name: 'Medium', quantity: 2 },
      { label: '1 Ltr Drink', quantity: 1 },
    ],
  });

  upsertDeal({
    import_key: 'garagem_deal_15', name: 'DEAL NO. 15', price: 900,
    needs_review: true,
    review_notes: 'Hot Wings piece count is not specified for Deal No. 15 on reference menu artwork.',
    components: [
      { label: '1 Small Pizza', linked_product_id: prodTikka?.id || null, size_name: 'Small', quantity: 1 },
      { label: 'Hot Wings', quantity: 1 },
      { label: '345ml Cold Drink', quantity: 1 },
    ],
  });

  // --- BIRTHDAY DEAL ---
  upsertDeal({
    import_key: 'garagem_birthday_deal',
    cat_key: 'cat_birthday_deal',
    name: 'BIRTHDAY DEAL',
    price: 3599,
    components: [
      { label: 'Train Pizza', linked_product_id: prodTrainPizza?.id || null, size_name: 'Large', quantity: 1 },
      { label: 'Medium 28-Wheeler', linked_product_id: prod28W?.id || null, size_name: 'Medium', quantity: 1 },
      { label: 'Corolla Zinger Medium', linked_product_id: prodZinger?.id || null, size_name: 'Medium', quantity: 1 },
      { label: 'Medium Picanto Chapli', linked_product_id: prodPicanto?.id || null, size_name: 'Medium', quantity: 1 },
      { label: 'Medium Loaded Fries', linked_product_id: prodLoadedFries?.id || null, size_name: 'Medium', quantity: 1 },
      { label: '2 x 1 Ltr Drinks', quantity: 2 },
    ],
  });

  // ============================================================================
  // 6. REGISTER PERMANENT ORIGINAL MENU GALLERY IMAGES & EXTRACTED PRODUCT PHOTOS
  // ============================================================================
  if (!fs.existsSync(UPLOAD_GALLERY_DIR)) fs.mkdirSync(UPLOAD_GALLERY_DIR, { recursive: true });
  if (!fs.existsSync(STORAGE_GALLERY_DIR)) fs.mkdirSync(STORAGE_GALLERY_DIR, { recursive: true });

  const defaultPosters = [
    {
      slot: 1,
      title: 'Menu Image 1 — Fries, Pasta, Sauces, Fuel Up Drinks, Pizza, Burgers & Wraps',
      filename: 'garagem_menu_1.jpg',
      width: 1024,
      height: 723,
    },
    {
      slot: 2,
      title: 'Menu Image 2 — Regular Deals, Birthday Deal, Brand Menu, Nuggets, Wings & Shakes',
      filename: 'garagem_menu_2.jpg',
      width: 1024,
      height: 723,
    },
  ];

  for (const poster of defaultPosters) {
    const publicPath = path.join(UPLOAD_GALLERY_DIR, poster.filename);
    const storagePath = path.join(STORAGE_GALLERY_DIR, poster.filename);
    const bundledStoragePath = path.join(BUNDLED_STORAGE_GALLERY_DIR, poster.filename);
    const bundledPublicPath = path.join(BUNDLED_PUBLIC_ROOT, 'uploads/menu-gallery', poster.filename);

    if (!IS_DESKTOP_USER_DATA) {
      if (!fs.existsSync(publicPath) && fs.existsSync(storagePath)) {
        fs.copyFileSync(storagePath, publicPath);
      } else if (!fs.existsSync(storagePath) && fs.existsSync(publicPath)) {
        fs.copyFileSync(publicPath, storagePath);
      }
    } else {
      if (!fs.existsSync(publicPath)) {
        const src = fs.existsSync(bundledPublicPath) ? bundledPublicPath : fs.existsSync(bundledStoragePath) ? bundledStoragePath : null;
        if (src) fs.copyFileSync(src, publicPath);
      }
      if (!fs.existsSync(storagePath)) {
        const src = fs.existsSync(bundledStoragePath) ? bundledStoragePath : fs.existsSync(publicPath) ? publicPath : null;
        if (src) fs.copyFileSync(src, storagePath);
      }
    }

    const resolvedFile = resolveStorageGalleryPath(poster.filename);
    const sizeBytes = resolvedFile ? fs.statSync(resolvedFile).size : 0;
    let existingSlot = data.menu_gallery.find((g) => g.slot === poster.slot);
    if (!existingSlot) {
      data.menu_gallery.push({
        id: poster.slot,
        slot: poster.slot,
        title: poster.title,
        file_path: `/uploads/menu-gallery/${poster.filename}`,
        storage_path: `backend/storage/menu_gallery/${poster.filename}`,
        original_name: poster.filename,
        mime_type: 'image/jpeg',
        width: poster.width,
        height: poster.height,
        size_bytes: sizeBytes,
        uploaded_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
      changed = true;
    } else if (!existingSlot.size_bytes && sizeBytes > 0) {
      existingSlot.size_bytes = sizeBytes;
      changed = true;
    }
  }

  // Assign extracted authentic individual dish photographs to matching Garagem products
  for (const p of data.products) {
    if (p.menu_source === 'garagem_ham_burger' && !p.image_url && !p.image_removed_by_admin && p.import_key) {
      const candidateFile = resolvePublicAssetPath(`uploads/products/${p.import_key}.jpg`);
      if (candidateFile) {
        const publicImgUrl = `/uploads/products/${p.import_key}.jpg`;
        p.image_url = publicImgUrl;
        const alreadyLogged = data.product_images.some((img) => img.product_id === p.id && img.file_path === publicImgUrl);
        if (!alreadyLogged) {
          const nextImgId = data.product_images.length ? Math.max(...data.product_images.map((i) => i.id)) + 1 : 1;
          data.product_images.push({
            id: nextImgId,
            product_id: p.id,
            file_path: publicImgUrl,
            original_name: `${p.import_key}.jpg`,
            mime_type: 'image/jpeg',
            size_bytes: fs.statSync(candidateFile).size,
            source: 'extracted_from_original_menu',
            uploaded_at: new Date().toISOString(),
          });
        }
        changed = true;
      }
    }
  }

  if (!data.migrations_applied.includes('002_garagem_menu_and_deals')) {
    data.migrations_applied.push('002_garagem_menu_and_deals');
    changed = true;
  }
  if (!data.migrations_applied.includes('003_menu_gallery_and_assets')) {
    data.migrations_applied.push('003_menu_gallery_and_assets');
    changed = true;
  }

  if (changed) {
    dbStore.save();
  }
}

export default runGaragemMenuMigration;
