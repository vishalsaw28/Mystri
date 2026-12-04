import cloudinary from '../config/cloudinary.js';
import Worker from '../models/Worker.js';

export const createWorker = async (req, res, next) => {
  try {
    const exists = await Worker.findOne({ user: req.user._id });
    if (exists) return res.status(400).json({ message: 'Profile already exists' });
    const { skill, city, locality, experienceYears, dailyRate, bio } = req.body;
    if (!skill || !city || dailyRate === undefined) {
      return res.status(400).json({ message: 'Skill, city and daily rate are required' });
    }
    const worker = await Worker.create({
      user: req.user._id,
      skill: String(skill).toLowerCase(),
      city,
      locality,
      experienceYears,
      dailyRate,
      bio,
    });
    res.status(201).json(worker);
  } catch (err) { next(err); }
};

export const getWorker = async (req, res, next) => {
  try {
    const worker = await Worker.findById(req.params.id).populate('user', 'name createdAt');
    if (!worker || worker.isSuspended) {
      return res.status(404).json({ message: 'Worker not found' });
    }
    res.json(worker);
  } catch (err) { next(err); }
};

export const getMyProfile = async (req, res, next) => {
  try {
    const worker = await Worker.findOne({ user: req.user._id });
    if (!worker) return res.status(404).json({ message: 'No profile yet' });
    res.json(worker);
  } catch (err) { next(err); }
};

export const updateWorker = async (req, res, next) => {
  try {
    const worker = await Worker.findById(req.params.id);
    if (!worker) return res.status(404).json({ message: 'Worker not found' });
    if (!worker.user.equals(req.user._id)) {
      return res.status(403).json({ message: 'You can edit only your own profile' });
    }
    // Only copy allowed fields to protect against mass assignment
    const allowed = ['skill', 'city', 'locality', 'experienceYears', 'dailyRate', 'bio'];
    allowed.forEach((f) => { if (req.body[f] !== undefined) worker[f] = req.body[f]; });
    worker.skill = String(worker.skill).toLowerCase();
    await worker.save();
    res.json(worker);
  } catch (err) { next(err); }
};

export const setAvailability = async (req, res, next) => {
  try {
    const worker = await Worker.findById(req.params.id);
    if (!worker) return res.status(404).json({ message: 'Worker not found' });
    if (!worker.user.equals(req.user._id)) {
      return res.status(403).json({ message: 'Not allowed' });
    }
    const { availability } = req.body;
    if (!['available', 'tomorrow', 'unavailable'].includes(availability)) {
      return res.status(400).json({ message: 'Invalid availability' });
    }
    worker.availability = availability;
    await worker.save();
    res.json(worker);
  } catch (err) { next(err); }
};

const uploadToCloudinary = (buffer, folder) =>
  new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        transformation: [{ width: 800, height: 600, crop: 'limit' }],
        quality: 'auto',
        fetch_format: 'auto',
      },
      (err, result) => (err ? reject(err) : resolve(result))
    );
    stream.end(buffer);
  });

export const uploadWorkPhotos = async (req, res, next) => {
  try {
    const worker = await Worker.findById(req.params.id);
    if (!worker) return res.status(404).json({ message: 'Worker not found' });
    if (!worker.user.equals(req.user._id)) {
      return res.status(403).json({ message: 'Not allowed' });
    }
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ message: 'No files uploaded' });
    }
    if (worker.workPhotos.length + req.files.length > 5) {
      return res.status(400).json({ message: 'Maximum 5 work photos' });
    }
    for (const file of req.files) {
      const result = await uploadToCloudinary(file.buffer, 'skillsetu/work');
      worker.workPhotos.push(result.secure_url);
    }
    await worker.save();
    res.json(worker);
  } catch (err) { next(err); }
};

export const uploadProfilePhoto = async (req, res, next) => {
  try {
    const worker = await Worker.findById(req.params.id);
    if (!worker) return res.status(404).json({ message: 'Worker not found' });
    if (!worker.user.equals(req.user._id)) {
      return res.status(403).json({ message: 'Not allowed' });
    }
    if (!req.file) return res.status(400).json({ message: 'No file uploaded' });
    const result = await uploadToCloudinary(req.file.buffer, 'skillsetu/profile');
    worker.profilePhoto = result.secure_url;
    await worker.save();
    res.json(worker);
  } catch (err) { next(err); }
};
