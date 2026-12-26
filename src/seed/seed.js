import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import User from '../models/User.js';
import Category from '../models/Category.js';

const CATEGORIES = [
  { name: 'Fruits', slug: 'fruits', icon: '🍎' },
  { name: 'Vegetables', slug: 'vegetables', icon: '🥦' },
  { name: 'Dairy & Eggs', slug: 'dairy-and-eggs', icon: '🥛' },
  { name: 'Meat & Fish', slug: 'meat-and-fish', icon: '🐟' },
  { name: 'Bakery', slug: 'bakery', icon: '🍞' },
  { name: 'Rice & Grains', slug: 'rice-and-grains', icon: '🌾' },
  { name: 'Spices & Oils', slug: 'spices-and-oils', icon: '🌶️' },
  { name: 'Snacks', slug: 'snacks', icon: '🍪' },
  { name: 'Beverages', slug: 'beverages', icon: '🧃' },
  { name: 'Frozen Food', slug: 'frozen-food', icon: '🧊' },
  { name: 'Household', slug: 'household', icon: '🧽' },
  { name: 'Personal Care', slug: 'personal-care', icon: '🧴' },
];

await connectDB();

const email = (process.env.SEED_ADMIN_EMAIL || 'admin@greenbasket.com').toLowerCase();
if (await User.findOne({ email })) {
  console.log(`Admin already exists: ${email}`);
} else {
  await User.create({
    name: process.env.SEED_ADMIN_NAME || 'GreenBasket Admin',
    email,
    password: process.env.SEED_ADMIN_PASSWORD || 'Admin123',
    role: 'admin',
  });
  console.log(`Admin created: ${email}`);
}

for (const c of CATEGORIES) {
  await Category.updateOne({ slug: c.slug }, { $set: c }, { upsert: true });
}
console.log(`Seeded ${CATEGORIES.length} categories`);

await mongoose.disconnect();
