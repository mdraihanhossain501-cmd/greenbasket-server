import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import User from '../models/User.js';
import ApiError from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { COOKIE_NAME, setAuthCookie, clearAuthCookie } from '../utils/token.js';

const SIGNUP_ROLES = ['customer', 'manager'];

export const publicUser = (u) => ({
  id: u._id,
  name: u.name,
  email: u.email,
  photoURL: u.photoURL,
  role: u.role,
  authProvider: u.authProvider,
  phone: u.phone,
  address: u.address,
  createdAt: u.createdAt,
});

export const register = asyncHandler(async (req, res) => {
  const { name, email, password, role, photoURL } = req.body || {};
  if (!name?.trim() || !email?.trim() || !password) throw new ApiError(400, 'Name, email and password are required');
  if (password.length < 6) throw new ApiError(400, 'Password must be at least 6 characters');

  const cleanEmail = email.toLowerCase().trim();
  if (await User.findOne({ email: cleanEmail })) throw new ApiError(409, 'An account with this email already exists');

  const user = await User.create({
    name: name.trim(),
    email: cleanEmail,
    password,
    photoURL: photoURL?.trim() || '',
    role: SIGNUP_ROLES.includes(role) ? role : 'customer',
  });

  setAuthCookie(res, user);
  res.status(201).json({ user: publicUser(user) });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) throw new ApiError(400, 'Email and password are required');

  const user = await User.findOne({ email: String(email).toLowerCase().trim() }).select('+password');
  if (user && !user.password && user.authProvider === 'google') {
    throw new ApiError(400, 'This account uses Google sign-in. Please continue with Google');
  }
  if (!user || !(await user.comparePassword(String(password)))) throw new ApiError(401, 'Invalid email or password');
  if (!user.isActive) throw new ApiError(403, 'Your account has been deactivated');

  setAuthCookie(res, user);
  res.json({ user: publicUser(user) });
});

export const googleAuth = asyncHandler(async (req, res) => {
  const { credential, role } = req.body || {};
  if (!credential) throw new ApiError(400, 'Google credential is missing');

  const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
  let payload;
  try {
    const ticket = await client.verifyIdToken({ idToken: credential, audience: process.env.GOOGLE_CLIENT_ID });
    payload = ticket.getPayload();
  } catch {
    throw new ApiError(401, 'Google sign-in failed. Please try again');
  }
  if (!payload?.email || !payload.email_verified) throw new ApiError(401, 'Your Google email is not verified');

  const email = payload.email.toLowerCase();
  let user = await User.findOne({ email });
  if (!user) {
    user = await User.create({
      name: payload.name || email.split('@')[0],
      email,
      photoURL: payload.picture || '',
      authProvider: 'google',
      role: SIGNUP_ROLES.includes(role) ? role : 'customer',
    });
  } else if (!user.isActive) {
    throw new ApiError(403, 'Your account has been deactivated');
  }

  setAuthCookie(res, user);
  res.json({ user: publicUser(user) });
});

export const logout = asyncHandler(async (req, res) => {
  clearAuthCookie(res);
  res.json({ message: 'Logged out' });
});

// Returns { user: null } (status 200) for visitors, so the browser console stays clean
export const me = asyncHandler(async (req, res) => {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) return res.json({ user: null });

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    clearAuthCookie(res);
    return res.json({ user: null });
  }

  const user = await User.findById(payload.id);
  if (!user || !user.isActive) {
    clearAuthCookie(res);
    return res.json({ user: null });
  }
  res.json({ user: publicUser(user) });
});
