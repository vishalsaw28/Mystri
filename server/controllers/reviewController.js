import mongoose from 'mongoose';
import Review from '../models/Review.js';
import Contact from '../models/Contact.js';
import Worker from '../models/Worker.js';

const updateWorkerRating = async (workerId) => {
  const stats = await Review.aggregate([
    { $match: { worker: new mongoose.Types.ObjectId(String(workerId)), isHidden: false } },
    { $group: { _id: '$worker', avg: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);
  const avg = stats.length ? Math.round(stats[0].avg * 10) / 10 : 0;
  const count = stats.length ? stats[0].count : 0;
  await Worker.findByIdAndUpdate(workerId, { avgRating: avg, totalReviews: count });
};

export const createReview = async (req, res, next) => {
  try {
    const { contactId, text } = req.body;
    const rating = Number(req.body.rating);
    const contact = await Contact.findById(contactId);
    if (!contact || !contact.consumer.equals(req.user._id)) {
      return res.status(403).json({ message: 'You can review only your own contacts' });
    }
    const already = await Review.findOne({ contact: contactId });
    if (already) return res.status(400).json({ message: 'Already reviewed' });
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ message: 'Rating must be 1 to 5' });
    }
    const review = await Review.create({
      worker: contact.worker, consumer: req.user._id, contact: contactId, rating, text,
    });
    contact.status = 'completed';
    await contact.save();
    await updateWorkerRating(contact.worker);
    res.status(201).json(review);
  } catch (err) { next(err); }
};

export const getWorkerReviews = async (req, res, next) => {
  try {
    const reviews = await Review.find({ worker: req.params.workerId, isHidden: false })
      .populate('consumer', 'name')
      .sort({ createdAt: -1 });
    res.json(reviews);
  } catch (err) { next(err); }
};

export { updateWorkerRating };
