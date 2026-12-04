import 'dotenv/config';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import User from '../models/User.js';

await mongoose.connect(process.env.MONGO_URI);

const exists = await User.findOne({ email: 'admin@skillsetu.com' });
if (!exists) {
  await User.create({
    name: 'Admin',
    email: 'admin@skillsetu.com',
    phone: '9999999999',
    password: await bcrypt.hash('Admin@123', 10),
    role: 'admin',
  });
  console.log('Admin created');
} else {
  console.log('Admin already exists');
}

process.exit();
