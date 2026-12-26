import mongoose from 'mongoose';

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Product name is required'], trim: true, minlength: 2, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 1000, default: '' },
    image: { type: String, required: [true, 'Product image is required'] },
    category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: [true, 'Category is required'], index: true },
    store: { type: mongoose.Schema.Types.ObjectId, ref: 'Store', required: true, index: true },
    price: { type: Number, required: [true, 'Price is required'], min: [1, 'Price must be at least 1'] },
    discountPrice: { type: Number, default: 0, min: [0, 'Discount price cannot be negative'] },
    unit: { type: String, required: [true, 'Unit is required (for example 1 kg)'], trim: true, maxlength: 30 },
    stock: { type: Number, default: 0, min: [0, 'Stock cannot be negative'] },
    lowStockAt: { type: Number, default: 10, min: 0 },
    isActive: { type: Boolean, default: true },
    ratingAvg: { type: Number, default: 0, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

productSchema.pre('validate', function () {
  if (this.discountPrice > 0 && this.discountPrice >= this.price) {
    const err = new Error('Discount price must be lower than the regular price');
    err.statusCode = 400;
    throw err;
  }
});

export default mongoose.model('Product', productSchema);
