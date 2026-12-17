# 🍕 PIZZA CAFE MANAGEMENT SYSTEM
### Professional Multi-Terminal Windows Desktop Restaurant & POS Software

A complete, production-ready, multi-computer restaurant management desktop solution engineered for high-volume pizza cafes, burger joints, and fast-food dining establishments.

---

## 🌟 Architecture & Highlights

* **Multi-Computer Architecture**: One computer acts as the **Main Server** hosting the central database and Express REST API on `0.0.0.0:5000`. Other client computers (Cashiers, Kitchen KDS, Inventory operators) connect over the local LAN/Wi-Fi to share real-time state.
* **Point of Sale (POS) & Fast Billing**: Clean, touch-friendly dual-pane cashier billing counter with search, category filtering, add-ons, discounts, and 5% GST tax calculation.
* **Pizza Multi-Size Engine**: Small (7"), Medium (10"), Large (13"), and Extra Large (16") with independent pricing.
* **Automated Recipe Ingredient Deduction**: Selling an item automatically deducts exact quantities of raw materials from pantry stock (e.g. 1x Large Pizza deducts 300g flour, 200g mozzarella, 150g chicken, 50g sauce, and 1 large box).
* **58mm Thermal Printer System**: ESC/POS formatted receipt layout with Cafe Name, Urdu name, tax breakdown, invoice number, items, and thank you message.
* **Kitchen Display System (KDS)**: Live digital kitchen tickets with real-time station routing and status transitions (*Pending* ➔ *Preparing* ➔ *Ready* ➔ *Served*).
* **Double-Entry Financial Reports**: Live Gross and Net Profit calculations derived directly from actual database transactions, deducting Cost of Goods Sold (COGS) and daily operating expenses.
* **Khata & Customer Credit**: Customer ledger with partial payments and balance tracking.
* **Employee Attendance & Payroll**: Daily staff attendance sheet, advances, deductions, and salary disbursements.
* **Bilingual UI**: Full English (LTR) and Urdu (RTL) support with instant dynamic switcher.
* **Database Backup & Recovery**: Instant one-click JSON database backups with verified restore procedures.

---

## 📂 Project Structure

```
pizza-cafe/
├── backend/
│   ├── data/
│   │   └── pizza_cafe_db.json        # Persistent relational database store
│   ├── src/
│   │   ├── database/
│   │   │   ├── dbStore.js            # In-memory relational store with auto-seeding
│   │   │   └── schema.sql            # Full PostgreSQL DDL schema (25+ tables)
│   │   ├── middleware/
│   │   │   └── auth.js               # JWT verification & Role-Based Access Control
│   │   ├── routes/
│   │   │   ├── authRoutes.js         # Authentication & session routes
│   │   │   ├── productRoutes.js      # Menu & multi-size pricing
│   │   │   ├── posRoutes.js          # Order checkout, recipe deduction & receipts
│   │   │   ├── kitchenRoutes.js      # KDS tickets & status management
│   │   │   ├── inventoryRoutes.js    # Ingredients, stock adjustment & recipes
│   │   │   ├── purchaseRoutes.js     # Supplier purchasing & auto-restock
│   │   │   ├── customerRoutes.js     # Customer accounts & Khata ledger
│   │   │   ├── employeeRoutes.js     # Attendance, salary advances & payroll
│   │   │   ├── expenseRoutes.js      # Daily expenses & category tracking
│   │   │   ├── cashRoutes.js         # Drawer session & shift closing
│   │   │   ├── reportRoutes.js       # Live KPIs & Profit and Loss statements
│   │   │   ├── tableRoutes.js        # Dining tables floor plan
│   │   │   └── settingRoutes.js      # Configuration & backup/restore
│   │   ├── app.js                    # Express app mounting routes & static SPA
│   │   └── server.js                 # Server entrypoint listening on 0.0.0.0:5000
├── frontend/
│   └── public/
│       ├── index.html                # Single-Page Desktop Application
│       ├── app.css                   # Responsive layout, RTL & 58mm print CSS
│       ├── app.js                    # Application logic & interactive state
│       └── translations.js           # Bilingual English & Urdu dictionary
├── desktop/
│   ├── main.cjs                      # Electron container & thermal printing IPC
│   ├── preload.cjs                   # Secure context bridge (desktopAPI)
│   └── package.json                  # Desktop runner config
├── scripts/
│   ├── start-server.bat              # One-click Windows Server Launcher
│   └── start-client.bat              # One-click Windows POS Client Launcher
├── tests/
│   ├── master_test_suite.js          # 14 business logic & recipe deduction tests
│   └── server_e2e_test.js            # 6 route dispatch & SPA fallback tests
└── backups/                          # Auto-generated database backup archives
```

---

## 🔑 Default Credentials

| Role | Username | Password | Permissions |
| :--- | :--- | :--- | :--- |
| **Administrator** | `admin` | `admin123` | Full Access: POS, Menu, Salaries, Reports, Backups |
| **Cashier Terminal** | `cashier1` | `cashier123` | POS Billing, Orders, Tables, Customers |
| **Kitchen Staff** | `kitchen1` | `kitchen123` | Kitchen Order Display (KDS) Only |

---

## 🚀 Quick Start Instructions (Windows)

### 1. Launch the Main Server (Main Computer)
Double-click `scripts\start-server.bat` or run in terminal:
```powershell
cd "pizza-cafe\backend"
node src\server.js
```
The server will bind to `0.0.0.0:5000`, making it accessible on the local network.

### 2. Launch Client POS (Cashier & Counter Computers)
Double-click `scripts\start-client.bat` or open in any browser on the LAN:
```
http://localhost:5000/
# Or on another computer in the cafe:
http://<SERVER_LAN_IP>:5000/
```

### 3. Run Automated Quality Assurance Tests
```powershell
node tests\master_test_suite.js
node tests\server_e2e_test.js
```
*(All 20 test cases pass with 100% success rate!)*

---

## 🖨️ 58mm Thermal Printer Configuration

* **Receipt Standard**: ESC/POS 58mm continuous roll.
* **Print Preview**: When an order is completed, the 58mm thermal receipt modal renders on-screen.
* **Direct Printing**: Press **Print Receipt** or `Ctrl + P`. The `@media print` CSS formats the receipt to exactly 58mm width, hiding UI chrome and headers automatically.
* In Electron desktop mode, `window.desktopAPI.printReceipt()` communicates directly with the Windows Spooler for silent 1-click printing.

---

## 🛡️ Data Security & Integrity

1. **Transactional Integrity**: When a cashier submits an order, the system updates:
   - Order & Invoice record
   - Kitchen Display Ticket
   - Inventory raw material stock via recipe formula
   - Customer Khata balance (if credit payment)
   - Active Cash Drawer session
2. **Audit Logging**: Every sensitive action (price change, stock adjustment, salary advance, backup restore) is stored in the persistent audit log.
3. **Verified Backups**: Backups are timestamped JSON archives saved in `backups/`.
