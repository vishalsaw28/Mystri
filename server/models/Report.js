import mongoose from 'mongoose';

const reportSchema = new mongoose.Schema({
  worker: { type: mongoose.Schema.Types.ObjectId, ref: 'Worker', required: true },
  reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  reason: {
    type: String,
    enum: ['fake_profile', 'no_show', 'overcharge', 'abusive', 'spam', 'other'],
    required: true,
  },
  description: { type: String, default: '' },
  status: { type: String, enum: ['open', 'resolved', 'dismissed'], default: 'open' },
}, { timestamps: true });

export default mongoose.model('Report', reportSchema);
