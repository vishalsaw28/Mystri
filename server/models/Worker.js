import mongoose from 'mongoose';

const workerSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  skill: { type: String, required: true },
  city: { type: String, required: true },
  locality: { type: String, default: '' },
  experienceYears: { type: Number, default: 0, min: 0 },
  dailyRate: { type: Number, required: true, min: 0 },
  bio: { type: String, maxlength: 300, default: '' },
  profilePhoto: { type: String, default: '' },
  workPhotos: { type: [String], default: [] },
  availability: {
    type: String,
    enum: ['available', 'tomorrow', 'unavailable'],
    default: 'available',
  },
  isVerified: { type: Boolean, default: false },
  isSuspended: { type: Boolean, default: false },
  avgRating: { type: Number, default: 0 },
  totalReviews: { type: Number, default: 0 },
}, { timestamps: true });

workerSchema.index({ skill: 1, city: 1 });

export default mongoose.model('Worker', workerSchema);
