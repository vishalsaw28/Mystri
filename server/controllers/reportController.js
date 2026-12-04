import Report from '../models/Report.js';
import Worker from '../models/Worker.js';

export const createReport = async (req, res, next) => {
  try {
    const { workerId, reason, description } = req.body;
    const worker = await Worker.findById(workerId);
    if (!worker) return res.status(404).json({ message: 'Worker not found' });
    const report = await Report.create({
      worker: workerId, reporter: req.user._id, reason, description,
    });
    // Auto-suspend if 3 or more different people reported in the last 30 days
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const reporters = await Report.distinct('reporter', {
      worker: workerId, createdAt: { $gte: since },
    });
    if (reporters.length >= 3) {
      worker.isSuspended = true;
      await worker.save();
    }
    res.status(201).json(report);
  } catch (err) { next(err); }
};
