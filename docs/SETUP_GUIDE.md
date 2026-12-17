# 📖 Multi-Computer Restaurant Installation & Network Setup Guide
## Pizza Cafe Management System

This guide explains how to set up the Pizza Cafe Management System across multiple computers inside a restaurant.

---

### Step 1: Designate the Main Server Computer
Select the computer in the restaurant that stays on during business hours (e.g., manager desk or billing computer 1).
1. Open PowerShell / Command Prompt and find its local IP address:
   ```cmd
   ipconfig
   ```
   Look for `IPv4 Address`, for example: `192.168.1.50`.
2. Ensure port `5000` is allowed in Windows Defender Firewall:
   ```powershell
   netsh advfirewall firewall add rule name="Pizza Cafe Server" dir=in action=allow protocol=TCP localport=5000
   ```
3. Run `scripts\start-server.bat`.

---

### Step 2: Connect Cashier & Kitchen Terminals
On any other computer or tablet connected to the restaurant's local Wi-Fi / LAN:
1. Open Google Chrome, Microsoft Edge, or launch `scripts\start-client.bat`.
2. Navigate to:
   ```
   http://192.168.1.50:5000/
   ```
3. Log in with:
   - Cashier 1: Username `cashier1` / Password `cashier123`
   - Kitchen Display: Username `kitchen1` / Password `kitchen123`

---

### Step 3: Setting Up the 58mm Thermal Printer
1. Connect your 58mm USB/Bluetooth thermal printer to the cashier computer.
2. In Windows Settings > Printers & Scanners, set the thermal printer as default or name it `POS-58`.
3. In printer properties, set paper size to `58mm x Receipt` (or `58mm Roll`).
4. In the POS software, complete a sale and click **Print Receipt**.

---

### Step 4: Daily Shift Closing Routine
1. At the end of each shift, open **Cash Register** from the sidebar.
2. Verify total cash sales against physical cash in the drawer.
3. Click **Close Shift & Print Summary**.
4. Click the 💾 icon in the sidebar or go to Settings to create a timestamped database backup.
