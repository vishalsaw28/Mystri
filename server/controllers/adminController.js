import Worker from '../models/Worker.js';
import Report from '../models/Report.js';
import User from '../models/User.js';

const updateOptions = { returnDocument: 'after', runValidators: true };

export const pendingWorkers = async (req, res, next) => {
  try {
    const workers = await Worker.find({ isVerified: false, isSuspended: false })
      .populate('user', 'name email phone')
      .sort({ createdAt: -1 });
    res.json(workers);
  } catch (err) { next(err); }
};

export const verifyWorker = async (req, res, next) => {
  try {
    const worker = await Worker.findByIdAndUpdate(
      req.params.id, { isVerified: req.body?.isVerified !== false }, updateOptions);
    if (!worker) return res.status(404).json({ message: 'Worker not found' });
    res.json(worker);
  } catch (err) { next(err); }
};

export const suspendWorker = async (req, res, next) => {
  try {
    const worker = await Worker.findByIdAndUpdate(
      req.params.id, { isSuspended: req.body?.isSuspended !== false }, updateOptions);
    if (!worker) return res.status(404).json({ message: 'Worker not found' });
    res.json(worker);
  } catch (err) { next(err); }
};

export const listReports = async (req, res, next) => {
  try {
    const reports = await Report.find({ status: 'open' })
      .populate({
        path: 'worker',
        select: 'skill city user',
        populate: { path: 'user', select: 'name' },
      })
      .populate('reporter', 'name')
      .sort({ createdAt: -1 });
    res.json(reports);
  } catch (err) { next(err); }
};

export const updateReport = async (req, res, next) => {
  try {
    const { status } = req.body;
    if (!['resolved', 'dismissed'].includes(status)) {
      return res.status(400).json({ message: 'Invalid status' });
    }
    const report = await Report.findByIdAndUpdate(req.params.id, { status }, updateOptions);
    if (!report) return res.status(404).json({ message: 'Report not found' });
    res.json(report);
  } catch (err) { next(err); }
};

export const stats = async (req, res, next) => {
  try {
    const [workers, consumers, openReports] = await Promise.all([
      Worker.countDocuments(),
      User.countDocuments({ role: 'consumer' }),
      Report.countDocuments({ status: 'open' }),
    ]);
    res.json({ workers, consumers, openReports });
  } catch (err) { next(err); }
};
