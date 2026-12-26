import User from '../models/User.js';
import ApiError from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const PHONE = /^(?:\+?88)?01[3-9]\d{8}$/;
export const STRONG_PASSWORD = /^(?=.*[a-z])(?=.*[A-Z]).{6,}$/;

export const updateProfile = asyncHandler(async (req, res) => {
  const name = String(req.body.name ?? '').trim();
  const phone = String(req.body.phone ?? '').replace(/[\s-]/g, '');
  const address = String(req.body.address ?? '').trim();
  const photoURL = String(req.body.photoURL ?? '').trim();

  if (name.length < 2 || name.length > 60) throw new ApiError(400, 'Name must be between 2 and 60 characters');
  if (phone && !PHONE.test(phone)) throw new ApiError(400, 'Please enter a valid Bangladeshi mobile number');
  if (address.length > 200) throw new ApiError(400, 'Address is too long (maximum 200 characters)');
  if (photoURL && !/^https?:\/\//i.test(photoURL)) throw new ApiError(400, 'Invalid image URL');

  await User.updateOne({ _id: req.user._id }, { $set: { name, phone, address, photoURL } });
  res.json({ message: 'Profile updated' });
});

export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword = '', newPassword = '' } = req.body;
  const user = await User.findById(req.user._id).select('+password');

  if (user.authProvider === 'google') throw new ApiError(400, 'Your account uses Google sign-in, so there is no password to change');
  if (!(await user.comparePassword(String(currentPassword)))) throw new ApiError(400, 'Your current password is incorrect');
  if (!STRONG_PASSWORD.test(newPassword)) throw new ApiError(400, 'New password needs at least 6 characters with an upper and a lower case letter');
  if (currentPassword === newPassword) throw new ApiError(400, 'New password must be different from the current one');

  user.password = newPassword; // hashed by the model's pre-save hook
  await user.save();
  res.json({ message: 'Password changed' });
});
