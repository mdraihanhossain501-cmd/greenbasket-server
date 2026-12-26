import mongoose from 'mongoose';

const storeSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Store name is required'], trim: true, minlength: 2, maxlength: 60 },
    manager: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    description: { type: String, trim: true, maxlength: 300, default: '' },
    logo: { type: String, default: '' },
    address: { type: String, trim: true, maxlength: 160, default: '' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.model('Store', storeSchema);
