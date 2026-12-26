import app from '../src/app.js';
import { connectDB } from '../src/config/db.js';

// Vercel runs the Express app as a serverless function; the DB connection is cached between calls
export default async function handler(req, res) {
  try {
    await connectDB();
  } catch (err) {
    console.error('Database connection failed:', err.message);
    return res.status(503).json({ message: 'Service temporarily unavailable. Please try again shortly' });
  }
  return app(req, res);
}
