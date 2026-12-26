import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import User from '../models/User.js';

const CUSTOMERS = [
  { name: 'Nusrat Jahan', email: 'customer@greenbasket.com', password: 'Customer123', phone: '01712345678' },
  { name: 'Tanvir Ahmed', email: 'customer2@greenbasket.com', password: 'Customer123', phone: '01812345678' },
];

await connectDB();
for (const c of CUSTOMERS) {
  if (!(await User.findOne({ email: c.email }))) await User.create({ ...c, role: 'customer' });
  console.log(`Customer ready: ${c.email}`);
}
await mongoose.disconnect();
