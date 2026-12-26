import multer from 'multer';
import ApiError from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (/^image\/(jpeg|png|webp|gif)$/.test(file.mimetype)) return cb(null, true);
    cb(new ApiError(400, 'Only JPG, PNG, WEBP or GIF images are allowed'));
  },
});

// The ImgBB key stays on the server, the browser never sees it
export const uploadImage = asyncHandler(async (req, res) => {
  if (!req.file) throw new ApiError(400, 'Please choose an image to upload');
  const key = process.env.IMGBB_API_KEY;
  if (!key) throw new ApiError(503, 'Image uploads are not configured yet');

  const form = new FormData();
  form.append('image', req.file.buffer.toString('base64'));

  let response;
  try {
    response = await fetch(`https://api.imgbb.com/1/upload?key=${encodeURIComponent(key)}`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw new ApiError(504, 'Image upload timed out. Please try again');
  }

  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.success) throw new ApiError(502, 'Image upload failed. Please try another image');
  res.status(201).json({ url: json.data.url });
});
