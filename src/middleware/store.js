import Store from '../models/Store.js';
import ApiError from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const requireStore = asyncHandler(async (req, res, next) => {
  const store = await Store.findOne({ manager: req.user._id });
  if (!store) throw new ApiError(404, 'Create your store first');
  if (!store.isActive) throw new ApiError(403, 'Your store has been deactivated by an admin');
  req.store = store;
  next();
});
