import crypto from 'node:crypto';
import User from '../models/User.js';
import ApiError from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { mailConfigured, sendMail } from '../services/mailer.js';
import { STRONG_PASSWORD } from './account.controller.js';

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

export const forgotPassword = asyncHandler(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  // the same answer whether or not the account exists, so emails cannot be probed
  const reply = { message: 'If an account exists for that email, a reset link is on its way.' };

  const user = email ? await User.findOne({ email, authProvider: 'local', isActive: true }) : null;
  if (!user) return res.json(reply);

  const token = crypto.randomBytes(32).toString('hex');
  await User.updateOne(
    { _id: user._id },
    { $set: { resetTokenHash: sha256(token), resetTokenExpires: new Date(Date.now() + 30 * 60 * 1000) } }
  );

  const link = `${process.env.CLIENT_URL}/reset-password?token=${token}`;
  if (mailConfigured()) {
    try {
      await sendMail({
        to: user.email,
        subject: 'Reset your GreenBasket password',
        text: `Hi ${user.name},\n\nUse this link to set a new password (valid for 30 minutes):\n${link}\n\nIf you did not ask for this, you can ignore this email.`,
        html: `<p>Hi ${user.name},</p><p><a href="${link}">Set a new password</a> (valid for 30 minutes).</p><p>If you did not ask for this, you can ignore this email.</p>`,
      });
    } catch (err) {
      console.error('Reset email failed:', err.message);
    }
  } else if (process.env.NODE_ENV !== 'production') {
    console.log(`\nPassword reset link for ${email} (SMTP is not configured):\n${link}\n`);
  }
  res.json(reply);
});

export const resetPassword = asyncHandler(async (req, res) => {
  const { token = '', password = '' } = req.body;
  if (!STRONG_PASSWORD.test(password)) throw new ApiError(400, 'Password needs at least 6 characters with an upper and a lower case letter');

  const user = await User.findOne({ resetTokenHash: sha256(String(token)), resetTokenExpires: { $gt: new Date() } }).select(
    '+password +resetTokenHash +resetTokenExpires'
  );
  if (!user) throw new ApiError(400, 'This reset link is invalid or has expired');

  user.password = password;
  user.resetTokenHash = undefined;
  user.resetTokenExpires = undefined;
  await user.save();
  res.json({ message: 'Password updated. You can log in now.' });
});
