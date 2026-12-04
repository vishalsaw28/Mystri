import mongoose from 'mongoose';

const contactSchema = new mongoose.Schema({
  worker: { type: mongoose.Schema.Types.ObjectId, ref: 'Worker', required: true },
  consumer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  jobDescription: { type: String, maxlength: 500, default: '' },
  status: {
    type: String,
    enum: ['initiated', 'completed', 'cancelled'],
    default: 'initiated',
  },
}, { timestamps: true });

export default mongoose.model('Contact', contactSchema);
