import Contact from '../models/Contact.js';
import Worker from '../models/Worker.js';
import Review from '../models/Review.js';

export const createContact = async (req, res, next) => {
  try {
    const { workerId, jobDescription } = req.body;
    const worker = await Worker.findById(workerId).populate('user', 'name phone');
    if (!worker || worker.isSuspended) {
      return res.status(404).json({ message: 'Worker not found' });
    }
    if (worker.user._id.equals(req.user._id)) {
      return res.status(400).json({ message: 'You cannot contact yourself' });
    }
    // If already contacted this worker, reuse that contact
    let contact = await Contact.findOne({
      consumer: req.user._id, worker: workerId, status: 'initiated',
    });
    if (!contact) {
      // Limit: 10 new contacts per consumer per day
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      const todayCount = await Contact.countDocuments({
        consumer: req.user._id, createdAt: { $gte: startOfDay },
      });
      if (todayCount >= 10) {
        return res.status(429).json({ message: 'Daily contact limit reached' });
      }
      contact = await Contact.create({
        worker: workerId, consumer: req.user._id, jobDescription,
      });
    }
    res.status(201).json({ contactId: contact._id, phone: worker.user.phone });
  } catch (err) { next(err); }
};

export const updateContactStatus = async (req, res, next) => {
  try {
    const contact = await Contact.findById(req.params.id).populate('worker', 'user');
    if (!contact) return res.status(404).json({ message: 'Contact not found' });
    const isConsumer = contact.consumer.equals(req.user._id);
    const isWorker = contact.worker?.user?.equals(req.user._id);
    if (!isConsumer && !isWorker) {
      return res.status(403).json({ message: 'Not allowed' });
    }
    if (!['completed', 'cancelled'].includes(req.body.status)) {
      return res.status(400).json({ message: 'Invalid status' });
    }
    contact.status = req.body.status;
    await contact.save();
    res.json(contact);
  } catch (err) { next(err); }
};

export const myContacts = async (req, res, next) => {
  try {
    const contacts = await Contact.find({ consumer: req.user._id })
      .populate({
        path: 'worker',
        select: 'skill city user',
        populate: { path: 'user', select: 'name' },
      })
      .sort({ createdAt: -1 })
      .lean();
    const reviewed = await Review.find({ consumer: req.user._id }).distinct('contact');
    const reviewedIds = new Set(reviewed.map(String));
    res.json(contacts.map((c) => ({ ...c, reviewed: reviewedIds.has(String(c._id)) })));
  } catch (err) { next(err); }
};

export const workerContacts = async (req, res, next) => {
  try {
    const worker = await Worker.findOne({ user: req.user._id });
    if (!worker) return res.json([]);
    const contacts = await Contact.find({ worker: worker._id })
      .populate('consumer', 'name')
      .sort({ createdAt: -1 });
    res.json(contacts);
  } catch (err) { next(err); }
};
