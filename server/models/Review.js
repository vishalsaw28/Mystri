import mongoose from 'mongoose';

const reviewSchema = new mongoose.Schema({
  worker: { type: mongoose.Schema.Types.ObjectId, ref: 'Worker', required: true },
  consumer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  contact: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact', required: true, unique: true },
  rating: { type: Number, required: true, min: 1, max: 5 },
  text: { type: String, maxlength: 500, default: '' },
  isHidden: { type: Boolean, default: false },
}, { timestamps: true });

export default mongoose.model('Review', reviewSchema);
