import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import User from '../models/User.js';
import Store from '../models/Store.js';
import Category from '../models/Category.js';
import Product from '../models/Product.js';

const COLORS = ['2d8a4e', 'e07a1f', 'c0392b', '2980b9', '8e44ad', '16a085', 'd4a017', '7f8c8d'];
const img = (text, i) => `https://placehold.co/600x450/${COLORS[i % COLORS.length]}/ffffff.png?text=${encodeURIComponent(text)}`;

// [name, category slug, unit, price, discountPrice (0 = none), stock, description]
const MANAGERS = [
  {
    name: 'Rahim Uddin',
    email: 'manager@greenbasket.com',
    password: 'Manager123',
    store: {
      name: 'Fresh Valley Grocers',
      description: 'Farm-fresh fruits, vegetables, dairy and fish picked every morning.',
      address: 'Dhanmondi 27, Dhaka',
      logo: 'https://placehold.co/200x200/2d8a4e/ffffff.png?text=FV',
    },
    products: [
      ['Fresh Bananas', 'fruits', '12 pcs', 70, 0, 80, 'Sweet Sagor bananas, ripe and ready to eat.'],
      ['Himsagar Mango', 'fruits', '1 kg', 180, 150, 0, 'Juicy seasonal Himsagar mangoes from Rajshahi.'],
      ['Red Apples', 'fruits', '1 kg', 320, 280, 40, 'Crisp imported red apples.'],
      ['Fresh Tomatoes', 'vegetables', '500 g', 60, 0, 100, 'Firm, ripe tomatoes for curries and salads.'],
      ['Potatoes', 'vegetables', '1 kg', 45, 0, 150, 'All-purpose potatoes, washed and graded.'],
      ['Green Chili', 'vegetables', '250 g', 40, 35, 8, 'Fresh and spicy green chili.'],
      ['Fresh Spinach', 'vegetables', '1 bunch', 30, 0, 60, 'Tender spinach leaves, rich in iron.'],
      ['Farm Eggs', 'dairy-and-eggs', '12 pcs', 150, 135, 70, 'Farm fresh brown eggs.'],
      ['Full Cream Milk', 'dairy-and-eggs', '1 L', 95, 0, 90, 'Pasteurised full cream milk.'],
      ['Rohu Fish', 'meat-and-fish', '1 kg', 380, 350, 25, 'Fresh river rohu, cleaned on request.'],
      ['Broiler Chicken', 'meat-and-fish', '1 kg', 240, 0, 40, 'Skinless, cleaned broiler chicken.'],
      ['Sourdough Bread', 'bakery', '1 loaf', 120, 99, 30, 'Slow-fermented sourdough baked this morning.'],
    ],
  },
  {
    name: 'Karim Hossain',
    email: 'manager2@greenbasket.com',
    password: 'Manager123',
    store: {
      name: 'Daily Needs Market',
      description: 'Pantry staples, snacks, beverages and household essentials at fair prices.',
      address: 'Mirpur 10, Dhaka',
      logo: 'https://placehold.co/200x200/e07a1f/ffffff.png?text=DN',
    },
    products: [
      ['Miniket Rice', 'rice-and-grains', '5 kg', 420, 390, 60, 'Premium polished miniket rice.'],
      ['Red Lentils Masoor Dal', 'rice-and-grains', '1 kg', 130, 0, 80, 'Clean, quick-cooking red lentils.'],
      ['Soybean Oil', 'spices-and-oils', '2 L', 380, 355, 50, 'Refined soybean cooking oil.'],
      ['Turmeric Powder', 'spices-and-oils', '200 g', 90, 0, 70, 'Pure ground turmeric.'],
      ['Potato Chips', 'snacks', '100 g', 50, 45, 120, 'Crunchy salted potato chips.'],
      ['Chocolate Biscuits', 'snacks', '200 g', 85, 0, 5, 'Chocolate cream sandwich biscuits.'],
      ['Orange Juice', 'beverages', '1 L', 160, 140, 45, 'Not-from-concentrate orange juice.'],
      ['Green Tea', 'beverages', '25 bags', 220, 0, 35, 'Refreshing green tea bags.'],
      ['Frozen Paratha', 'frozen-food', '20 pcs', 280, 250, 40, 'Ready-to-fry layered parathas.'],
      ['Dishwashing Liquid', 'household', '500 ml', 140, 0, 55, 'Lemon dishwashing liquid, cuts grease.'],
      ['Laundry Detergent', 'household', '1 kg', 210, 185, 30, 'Powerful laundry powder for all fabrics.'],
      ['Herbal Shampoo', 'personal-care', '200 ml', 320, 290, 25, 'Gentle herbal shampoo for daily use.'],
    ],
  },
];

await connectDB();

const cats = new Map((await Category.find().lean()).map((c) => [c.slug, c._id]));
if (!cats.size) {
  console.error('No categories found. Run "npm run seed" first.');
  process.exit(1);
}

let n = 0;
for (const m of MANAGERS) {
  let user = await User.findOne({ email: m.email });
  if (!user) user = await User.create({ name: m.name, email: m.email, password: m.password, role: 'manager' });

  const store = await Store.findOneAndUpdate(
    { manager: user._id },
    { $set: { ...m.store, isActive: true } },
    { upsert: true, new: true, runValidators: true }
  );

  for (const [i, [name, slug, unit, price, discountPrice, stock, description]] of m.products.entries()) {
    await Product.updateOne(
      { name, store: store._id },
      { $set: { description, image: img(name, i), category: cats.get(slug), price, discountPrice, unit, stock, lowStockAt: 10, isActive: true } },
      { upsert: true }
    );
    n += 1;
  }
  console.log(`Store ready: ${store.name} (${m.email})`);
}
console.log(`Seeded ${n} products`);

await mongoose.disconnect();
