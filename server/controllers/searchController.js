import Worker from '../models/Worker.js';

// Stops users from sending special characters that break or abuse the search
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const searchWorkers = async (req, res, next) => {
  try {
    const { skill, city, locality, minRating, available } = req.query;
    const page = Math.max(Number(req.query.page) || 1, 1);
    const limit = 20;
    const filter = { isSuspended: false };
    if (skill) filter.skill = String(skill).toLowerCase();
    if (city) filter.city = new RegExp('^' + escapeRegex(String(city)) + '$', 'i');
    if (locality) filter.locality = new RegExp(escapeRegex(String(locality)), 'i');
    if (minRating) filter.avgRating = { $gte: Number(minRating) || 0 };
    if (available === 'true') filter.availability = 'available';

    const total = await Worker.countDocuments(filter);
    const workers = await Worker.find(filter)
      .populate('user', 'name')
      .sort({ isVerified: -1, avgRating: -1 })
      .skip((page - 1) * limit)
      .limit(limit);
    res.json({ workers, page, totalPages: Math.max(Math.ceil(total / limit), 1), total });
  } catch (err) { next(err); }
};

export const getSkills = async (req, res, next) => {
  try {
    const skills = await Worker.aggregate([
      { $match: { isSuspended: false } },
      { $group: { _id: '$skill', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]);
    res.json(skills);
  } catch (err) { next(err); }
};
