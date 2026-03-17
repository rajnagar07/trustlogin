/**
 * TrustLogin — Database Seed Script
 * Run: node seed.js
 * Creates: 1 admin user + 1 test user + sample login attempts
 */

require('dotenv').config();
const mongoose = require('mongoose');
const User = require('./models/User');
const LoginAttempt = require('./models/LoginAttempt');
const Device = require('./models/Device');

const MONGO_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/trustlogin';

async function seed() {
  await mongoose.connect(MONGO_URI);
  console.log('✅ Connected to MongoDB');

  // Clear existing data
  await Promise.all([
    User.deleteMany({}),
    LoginAttempt.deleteMany({}),
    Device.deleteMany({})
  ]);
  console.log('🗑️  Cleared existing data');

  // Create admin user
  const admin = await User.create({
    name: 'Admin User',
    email: 'admin@trustlogin.in',
    password: 'Admin@1234',
    phone: '+919999999999',
    role: 'admin',
    isActive: true
  });
  console.log('👤 Admin created: admin@trustlogin.in / Admin@1234');

  // Create test user
  const testUser = await User.create({
    name: 'Ravi Kumar',
    email: 'ravi@smallbiz.in',
    password: 'Test@1234',
    phone: '+918888888888',
    role: 'user',
    isActive: true
  });
  console.log('👤 Test user created: ravi@smallbiz.in / Test@1234');

  // Create trusted device for test user
  await Device.create({
    userId: testUser._id,
    fingerprint: 'seed-trusted-device-fingerprint-001',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/114.0',
    browser: 'Chrome',
    os: 'Windows 10',
    isTrusted: true,
    loginCount: 15
  });

  // Create sample login attempts
  const statuses = ['approved', 'approved', 'approved', 'blocked', 'failed', 'approved', 'blocked'];
  const ips = ['103.21.58.11', '192.168.1.1', '45.33.32.156', '185.220.101.5', '103.21.58.11'];
  const risks = [10, 15, 80, 75, 20, 12, 70];
  const factors = [[], ['untrusted_device'], ['new_device', 'vpn_or_proxy'], ['new_device', 'datacenter_ip'], [], [], ['new_device', 'vpn_or_proxy']];

  for (let i = 0; i < 7; i++) {
    await LoginAttempt.create({
      userId: testUser._id,
      email: testUser.email,
      ipAddress: ips[i % ips.length],
      fingerprint: `fp-${i}-seed`,
      userAgent: 'Mozilla/5.0 Chrome/114.0',
      location: { country: 'India', region: 'Maharashtra', city: 'Mumbai', lat: 19.076, lon: 72.877 },
      riskScore: risks[i],
      riskFactors: factors[i],
      status: statuses[i],
      createdAt: new Date(Date.now() - (7 - i) * 24 * 60 * 60 * 1000)
    });
  }
  console.log('📋 Sample login attempts created');

  console.log('\n🚀 Seed complete! Login credentials:');
  console.log('   Admin  → admin@trustlogin.in  / Admin@1234');
  console.log('   User   → ravi@smallbiz.in     / Test@1234\n');

  await mongoose.disconnect();
  process.exit(0);
}

seed().catch(err => {
  console.error('❌ Seed failed:', err);
  process.exit(1);
});
