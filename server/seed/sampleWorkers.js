import 'dotenv/config';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import User from '../models/User.js';
import Worker from '../models/Worker.js';

const samples = [
  ['Ramesh Kumar', 'plumber', 'Bengaluru', 'Indiranagar', 8, 900, true, 4.6, 12],
  ['Suresh Yadav', 'electrician', 'Bengaluru', 'Koramangala', 5, 850, true, 4.3, 7],
  ['Anil Sharma', 'painter', 'Pune', 'Kothrud', 10, 750, false, 4.0, 3],
  ['Mohammed Irfan', 'carpenter', 'Hyderabad', 'Banjara Hills', 12, 1100, true, 4.8, 20],
  ['Vijay Patil', 'mason', 'Pune', 'Hadapsar', 6, 700, false, 0, 0],
  ['Ravi Teja', 'welder', 'Hyderabad', 'Kukatpally', 4, 800, false, 3.9, 2],
  ['Sanjay Gupta', 'ac technician', 'Delhi', 'Dwarka', 7, 1000, true, 4.5, 9],
  ['Deepak Singh', 'plumber', 'Delhi', 'Rohini', 3, 650, false, 0, 0],
];

await mongoose.connect(process.env.MONGO_URI);
const password = await bcrypt.hash('Worker@123', 10);
let created = 0;

for (const [i, s] of samples.entries()) {
  const [name, skill, city, locality, experienceYears, dailyRate, isVerified, avgRating, totalReviews] = s;
  const email = 'worker' + (i + 1) + '@skillsetu.com';
  if (await User.findOne({ email })) continue;
  const user = await User.create({
    name, email, phone: '98000000' + String(i + 1).padStart(2, '0'), password, role: 'worker',
  });
  await Worker.create({
    user: user._id, skill, city, locality, experienceYears, dailyRate, isVerified,
    avgRating, totalReviews,
    bio: `${experienceYears} years of ${skill} work in ${city}. Honest pricing, on-time work.`,
  });
  created += 1;
}

console.log(created + ' sample workers created (password: Worker@123)');
process.exit();
