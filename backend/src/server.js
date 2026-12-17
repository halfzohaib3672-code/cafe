import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import app from './app.js';
import db from './database/dbStore.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const PORT = process.env.PORT || 5000;
const HOST = process.env.HOST || '0.0.0.0';

app.listen(PORT, HOST, () => {
  console.log('====================================================');
  console.log('  🍕 PIZZA CAFE MANAGEMENT SYSTEM — CENTRAL SERVER');
  console.log('  Production Multi-Terminal Restaurant Architecture');
  console.log('====================================================');
  console.log(`🚀 Main Server listening on: http://${HOST}:${PORT}`);
  console.log(`📡 Local Network Access URL: http://localhost:${PORT}`);
  console.log(`🏥 Health Check: http://localhost:${PORT}/api/health`);
  console.log(`💾 Relational Database: Loaded (${db.data.users.length} Users, ${db.data.products.length} Products)`);
  console.log(`🖨️ Thermal Printer: Configured for 58mm ESC/POS`);
  console.log('====================================================');
});
