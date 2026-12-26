import 'dotenv/config';
import dns from 'node:dns';
import app from './src/app.js';
import { connectDB } from './src/config/db.js';

// Some ISPs/routers refuse the SRV DNS lookup MongoDB Atlas needs. Local dev only.
dns.setServers(['8.8.8.8', '1.1.1.1']);

const PORT = process.env.PORT || 5000;

connectDB()
  .then(() => {
    app.listen(PORT, () => console.log(`GreenBasket API running on http://localhost:${PORT}`));
  })
  .catch((err) => {
    console.error('Database connection failed:', err.message);
    process.exit(1);
  });
