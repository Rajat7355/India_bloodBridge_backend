// backend/server.js
import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5001;

const allowedOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(cors({
  origin: (origin, cb) => {
    // Allow non-browser tools / same-origin / configured hosts
    if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
      return cb(null, true);
    }
    return cb(null, true); // permissive for hosted demos; tighten via CORS_ORIGINS when needed
  },
  credentials: true
}));
app.use(express.json());

if (!process.env.MONGO_URI) {
  console.error('Missing MONGO_URI in backend/.env');
}

// Connect to MongoDB
mongoose.connect(process.env.MONGO_URI)
  .then(() => {
    console.log('Connected to MongoDB (clone1)');
    seedDatabase();
  })
  .catch(err => {
    console.error('MongoDB connection error:', err.message);
  });

app.get('/api/health', (_req, res) => {
  const state = mongoose.connection.readyState;
  const states = { 0: 'disconnected', 1: 'connected', 2: 'connecting', 3: 'disconnecting' };
  res.json({
    ok: state === 1,
    mongo: states[state] || 'unknown',
    db: mongoose.connection.name || null
  });
});

// --- MONGOOSE SCHEMAS & MODELS ---

// User Model
const userSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true, lowercase: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['admin', 'org', 'donor'], required: true },
  // Donor Fields
  bloodGroup: String,
  points: { type: Number, default: 0 },
  referralCode: String,
  referredBy: String,
  city: String,
  lastDonationDate: String,
  // Org Fields
  address: String,
  contact: String,
  certificateUrl: String,
  isVerified: { type: Boolean, default: false }
});
const User = mongoose.model('User', userSchema);

// Camp Model
const campSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  title: { type: String, required: true },
  orgId: { type: String, required: true },
  orgName: { type: String, required: true },
  date: { type: String, required: true },
  time: { type: String, required: true },
  locationName: { type: String, required: true },
  city: { type: String, required: true },
  coordinates: {
    lat: { type: Number, required: true },
    lng: { type: Number, required: true }
  },
  bloodGroupsNeeded: [String],
  status: { type: String, enum: ['active', 'closed'], default: 'active' },
  registeredDonors: [
    {
      donorId: String,
      donorName: String,
      bloodGroup: String,
      registeredAt: String,
      status: { type: String, enum: ['registered', 'donated'], default: 'registered' },
      donationDate: String,
      certificateId: String
    }
  ]
});
const Camp = mongoose.model('Camp', campSchema);

// Emergency Request Model
const emergencyRequestSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  requestedBy: { type: String, required: true },
  requestorName: { type: String, required: true },
  bloodGroup: { type: String, required: true },
  locationName: { type: String, required: true },
  city: { type: String, required: true },
  coordinates: {
    lat: { type: Number, required: true },
    lng: { type: Number, required: true }
  },
  urgency: { type: String, required: true },
  unitsNeeded: { type: Number, required: true },
  contact: { type: String, required: true },
  description: String,
  createdAt: { type: Date, default: Date.now },
  redeemedPriority: { type: Boolean, default: false },
  status: { type: String, enum: ['open', 'closed'], default: 'open' }
});
const EmergencyRequest = mongoose.model('EmergencyRequest', emergencyRequestSchema);

// Certificate Model
const certificateSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  donorId: { type: String, required: true },
  donorName: { type: String, required: true },
  campId: { type: String, required: true },
  campTitle: { type: String, required: true },
  orgId: { type: String, required: true },
  orgName: { type: String, required: true },
  date: { type: String, required: true },
  units: { type: Number, default: 1 }
});
const Certificate = mongoose.model('Certificate', certificateSchema);

// Referral History Model
const referralHistorySchema = new mongoose.Schema({
  referrerId: { type: String, required: true },
  referredId: { type: String, required: true },
  referredName: { type: String, required: true },
  status: { type: String, enum: ['pending', 'completed'], default: 'pending' },
  awardedAt: String
});
const ReferralHistory = mongoose.model('ReferralHistory', referralHistorySchema);

// Activity Log Model
const activityLogSchema = new mongoose.Schema({
  text: { type: String, required: true },
  time: { type: Date, default: Date.now }
});
const ActivityLog = mongoose.model('ActivityLog', activityLogSchema);


// --- HELPERS ---
const generateId = () => Math.random().toString(36).substr(2, 9);

// --- SEED DATABASE ---
async function seedDatabase() {
  try {
    const userCount = await User.countDocuments();
    if (userCount > 0) {
      console.log('Database already has data. Skipping seed.');
      return;
    }

    console.log('Seeding initial database data...');

    // Seed data definitions
    const users = [
      { id: 'admin-1', name: 'Dr. Rajeev Sharma', email: 'admin@bloodbridge.in', password: 'password123', role: 'admin' },
      { id: 'org-redcross', name: 'Indian Red Cross Society', email: 'delhi@redcross.org', password: 'password123', role: 'org', address: 'Red Cross Road, New Delhi', contact: '+91 11 2371 6441', certificateUrl: 'red_cross_reg.pdf', isVerified: true },
      { id: 'org-fortis', name: 'Fortis Hospital Blood Bank', email: 'info@fortishealth.com', password: 'password123', role: 'org', address: 'Sector 62, Noida, UP', contact: '+91 120 4300222', certificateUrl: 'fortis_license.pdf', isVerified: true },
      { id: 'org-lifeline', name: 'Lifeline NGO', email: 'contact@lifelinengo.org', password: 'password123', role: 'org', address: 'Indiranagar, Bengaluru', contact: '+91 80 4567 8901', certificateUrl: 'lifeline_ngo_cert.pdf', isVerified: false },
      { id: 'donor-amit', name: 'Amit Patel', email: 'amit@gmail.com', password: 'password123', role: 'donor', bloodGroup: 'O+', contact: '+91 98765 43210', points: 15, referralCode: 'AMIT889', referredBy: null, city: 'Delhi', lastDonationDate: '2026-03-15' },
      { id: 'donor-priya', name: 'Priya Nair', email: 'priya@gmail.com', password: 'password123', role: 'donor', bloodGroup: 'A-', contact: '+91 87654 32109', points: 25, referralCode: 'PRIYA102', referredBy: 'AMIT889', city: 'Bengaluru', lastDonationDate: '2026-06-01' },
      { id: 'donor-rahul', name: 'Rahul Sen', email: 'rahul@gmail.com', password: 'password123', role: 'donor', bloodGroup: 'B+', contact: '+91 76543 21098', points: 5, referralCode: 'RAHUL776', referredBy: 'AMIT889', city: 'Delhi', lastDonationDate: null },
      { id: 'donor-ananya', name: 'Ananya Rao', email: 'ananya@gmail.com', password: 'password123', role: 'donor', bloodGroup: 'O-', contact: '+91 99999 88888', points: 0, referralCode: 'ANAN404', referredBy: null, city: 'Mumbai', lastDonationDate: null }
    ];

    const camps = [
      {
        id: 'camp-1',
        title: 'Mega Summer Donation Drive',
        orgId: 'org-redcross',
        orgName: 'Indian Red Cross Society',
        date: '2026-07-15',
        time: '09:00 AM - 04:00 PM',
        locationName: 'Connaught Place, New Delhi',
        city: 'Delhi',
        coordinates: { lat: 28.6304, lng: 77.2177 },
        bloodGroupsNeeded: ['O+', 'O-', 'A+', 'B+'],
        status: 'active',
        registeredDonors: [
          { donorId: 'donor-amit', donorName: 'Amit Patel', bloodGroup: 'O+', registeredAt: '2026-07-09', status: 'registered' },
          { donorId: 'donor-rahul', donorName: 'Rahul Sen', bloodGroup: 'B+', registeredAt: '2026-07-10', status: 'registered' }
        ]
      },
      {
        id: 'camp-2',
        title: 'Emergency Blood Camp (O- & A-)',
        orgId: 'org-fortis',
        orgName: 'Fortis Hospital Blood Bank',
        date: '2026-07-12',
        time: '10:00 AM - 06:00 PM',
        locationName: 'Sector 62 Main Crossing, Noida',
        city: 'Delhi',
        coordinates: { lat: 28.6273, lng: 77.3725 },
        bloodGroupsNeeded: ['O-', 'A-', 'B-', 'AB-'],
        status: 'active',
        registeredDonors: []
      },
      {
        id: 'camp-3',
        title: 'Bengaluru Tech Park Drive',
        orgId: 'org-lifeline',
        orgName: 'Lifeline NGO',
        date: '2026-07-20',
        time: '09:30 AM - 03:30 PM',
        locationName: 'Manyata Tech Park, Gate 2, Bengaluru',
        city: 'Bengaluru',
        coordinates: { lat: 13.0451, lng: 77.6266 },
        bloodGroupsNeeded: ['A+', 'B+', 'AB+', 'O+'],
        status: 'active',
        registeredDonors: []
      }
    ];

    const emergencyRequests = [
      {
        id: 'req-1',
        requestedBy: 'donor-rahul',
        requestorName: 'Rahul Sen',
        bloodGroup: 'O-',
        locationName: 'Max Super Speciality Hospital, Saket, Delhi',
        city: 'Delhi',
        coordinates: { lat: 28.5273, lng: 77.2104 },
        urgency: 'Critical',
        unitsNeeded: 2,
        contact: '+91 76543 21098',
        description: 'Accident emergency. Requires immediate negative blood transfusion.',
        createdAt: new Date('2026-07-09T14:30:00Z'),
        redeemedPriority: false,
        status: 'open'
      },
      {
        id: 'req-2',
        requestedBy: 'donor-priya',
        requestorName: 'Priya Nair',
        bloodGroup: 'A-',
        locationName: 'Apollo Hospitals, Bannerghatta Road, Bengaluru',
        city: 'Bengaluru',
        coordinates: { lat: 12.8959, lng: 77.5996 },
        urgency: 'Medium',
        unitsNeeded: 1,
        contact: '+91 87654 32109',
        description: 'Scheduled surgery support.',
        createdAt: new Date('2026-07-10T10:00:00Z'),
        redeemedPriority: true,
        status: 'open'
      }
    ];

    const certificates = [
      {
        id: 'IBB-20260315-AMIT',
        donorId: 'donor-amit',
        donorName: 'Amit Patel',
        campId: 'camp-past-1',
        campTitle: 'Spring Donor Festival',
        orgId: 'org-redcross',
        orgName: 'Indian Red Cross Society',
        date: '2026-03-15',
        units: 1
      }
    ];

    const referralHistory = [
      { referrerId: 'donor-amit', referredId: 'donor-priya', referredName: 'Priya Nair', status: 'completed', awardedAt: '2026-06-01' },
      { referrerId: 'donor-amit', referredId: 'donor-rahul', referredName: 'Rahul Sen', status: 'pending', awardedAt: null }
    ];

    const activityLogs = [
      { text: 'Platform initialized with seed data.', time: new Date('2026-07-10T00:00:00Z') },
      { text: 'Donor Priya Nair signed up using referral code AMIT889.', time: new Date('2026-06-01T09:15:00Z') },
      { text: 'Priya Nair completed donation at Spring Donor Festival, earning Amit Patel 2 referral points.', time: new Date('2026-06-01T12:00:00Z') }
    ];

    await User.insertMany(users);
    await Camp.insertMany(camps);
    await EmergencyRequest.insertMany(emergencyRequests);
    await Certificate.insertMany(certificates);
    await ReferralHistory.insertMany(referralHistory);
    await ActivityLog.insertMany(activityLogs);

    console.log('Seeding completed successfully!');
  } catch (err) {
    console.error('Error seeding database:', err);
  }
}


// --- API ROUTES ---

// Auth Routes
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  try {
    const user = await User.findOne({ email: email.toLowerCase(), password });
    if (!user) {
      return res.status(400).json({ error: 'Invalid email or password' });
    }
    res.json(user);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/register/donor', async (req, res) => {
  const { name, email, password, contact, bloodGroup, city, referralCode } = req.body;
  try {
    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res.status(400).json({ error: 'Email already registered' });
    }

    const donorId = 'donor-' + generateId();
    let referredBy = null;
    let referrerUser = null;

    const cleanReferral = referralCode ? referralCode.trim().toUpperCase() : '';
    if (cleanReferral) {
      referrerUser = await User.findOne({ role: 'donor', referralCode: cleanReferral });
      if (!referrerUser) {
        return res.status(400).json({ error: 'Invalid referral code' });
      }
      referredBy = cleanReferral;
    }

    const uniqueCode = name.substring(0, 4).toUpperCase() + Math.floor(100 + Math.random() * 900);

    const newUser = new User({
      id: donorId,
      name,
      email,
      password,
      role: 'donor',
      bloodGroup,
      contact,
      points: 0,
      referralCode: uniqueCode,
      referredBy,
      city,
      lastDonationDate: null
    });

    await newUser.save();

    if (referrerUser) {
      const refHist = new ReferralHistory({
        referrerId: referrerUser.id,
        referredId: donorId,
        referredName: name,
        status: 'pending',
        awardedAt: null
      });
      await refHist.save();

      const log = new ActivityLog({
        text: `New donor ${name} signed up using referral code ${cleanReferral}.`,
        time: new Date()
      });
      await log.save();
    } else {
      const log = new ActivityLog({
        text: `New donor ${name} signed up.`,
        time: new Date()
      });
      await log.save();
    }

    res.json(newUser);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/register/org', async (req, res) => {
  const { name, email, password, contact, address, docName } = req.body;
  try {
    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res.status(400).json({ error: 'Email already registered' });
    }

    const orgId = 'org-' + generateId();
    const newOrg = new User({
      id: orgId,
      name,
      email,
      password,
      role: 'org',
      contact,
      address,
      certificateUrl: docName || 'uploaded_license.pdf',
      isVerified: false
    });

    await newOrg.save();

    const log = new ActivityLog({
      text: `Organization ${name} registered. Awaiting Admin verification.`,
      time: new Date()
    });
    await log.save();

    res.json(newOrg);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// User routes
app.get('/api/users/:id', async (req, res) => {
  try {
    const user = await User.findOne({ id: req.params.id });
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json(user);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Camps routes
app.get('/api/camps', async (req, res) => {
  try {
    const camps = await Camp.find();
    res.json(camps);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/camps', async (req, res) => {
  const { orgId, title, date, time, locationName, cityName, lat, lng, bloodGroupsNeeded } = req.body;
  try {
    const org = await User.findOne({ id: orgId });
    if (!org) return res.status(404).json({ error: 'Organization not found' });
    if (!org.isVerified) return res.status(403).json({ error: 'Only verified organizations can create camps' });

    const campId = 'camp-' + generateId();
    const newCamp = new Camp({
      id: campId,
      title,
      orgId,
      orgName: org.name,
      date,
      time,
      locationName,
      city: cityName,
      coordinates: { lat: parseFloat(lat), lng: parseFloat(lng) },
      bloodGroupsNeeded: Array.isArray(bloodGroupsNeeded) ? bloodGroupsNeeded : [bloodGroupsNeeded],
      status: 'active',
      registeredDonors: []
    });

    await newCamp.save();

    const log = new ActivityLog({
      text: `Camp "${title}" created by ${org.name} in ${cityName}.`,
      time: new Date()
    });
    await log.save();

    res.json(newCamp);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/camps/:id', async (req, res) => {
  const { title, date, time, locationName, cityName, lat, lng, bloodGroupsNeeded } = req.body;
  try {
    const camp = await Camp.findOne({ id: req.params.id });
    if (!camp) return res.status(404).json({ error: 'Camp not found' });

    camp.title = title;
    camp.date = date;
    camp.time = time;
    camp.locationName = locationName;
    camp.city = cityName;
    camp.coordinates = { lat: parseFloat(lat), lng: parseFloat(lng) };
    camp.bloodGroupsNeeded = bloodGroupsNeeded;

    await camp.save();

    const log = new ActivityLog({
      text: `Camp "${title}" was updated.`,
      time: new Date()
    });
    await log.save();

    res.json(camp);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/camps/:id/close', async (req, res) => {
  try {
    const camp = await Camp.findOne({ id: req.params.id });
    if (!camp) return res.status(404).json({ error: 'Camp not found' });

    camp.status = 'closed';
    await camp.save();

    const log = new ActivityLog({
      text: `Camp "${camp.title}" was marked as closed.`,
      time: new Date()
    });
    await log.save();

    res.json(camp);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/camps/:id/register', async (req, res) => {
  const { donorId } = req.body;
  try {
    const donor = await User.findOne({ id: donorId });
    const camp = await Camp.findOne({ id: req.params.id });

    if (!donor) return res.status(404).json({ error: 'Donor not found' });
    if (!camp) return res.status(404).json({ error: 'Camp not found' });
    if (camp.status !== 'active') return res.status(400).json({ error: 'Camp is no longer active' });

    if (camp.registeredDonors.some(d => d.donorId === donorId)) {
      return res.status(400).json({ error: 'You are already registered for this camp' });
    }

    if (donor.lastDonationDate) {
      const lastDon = new Date(donor.lastDonationDate);
      const nextEligible = new Date(lastDon);
      nextEligible.setMonth(nextEligible.getMonth() + 3);

      const today = new Date();
      if (today < nextEligible) {
        const dateStr = nextEligible.toLocaleDateString('en-IN', {
          year: 'numeric',
          month: 'long',
          day: 'numeric'
        });
        return res.status(400).json({ error: `Medically required gap: You cannot donate again until ${dateStr}.` });
      }
    }

    camp.registeredDonors.push({
      donorId: donor.id,
      donorName: donor.name,
      bloodGroup: donor.bloodGroup,
      registeredAt: new Date().toISOString().split('T')[0],
      status: 'registered'
    });

    await camp.save();

    const log = new ActivityLog({
      text: `Donor ${donor.name} registered for camp "${camp.title}".`,
      time: new Date()
    });
    await log.save();

    res.json(camp);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/camps/:id/confirm-donation', async (req, res) => {
  const { donorId } = req.body;
  try {
    const camp = await Camp.findOne({ id: req.params.id });
    if (!camp) return res.status(404).json({ error: 'Camp not found' });

    const registration = camp.registeredDonors.find(r => r.donorId === donorId);
    if (!registration) return res.status(400).json({ error: 'Donor is not registered for this camp' });
    if (registration.status === 'donated') return res.status(400).json({ error: 'Donation already confirmed' });

    const donor = await User.findOne({ id: donorId });
    if (!donor) return res.status(404).json({ error: 'Donor not found' });

    const donationDate = new Date().toISOString().split('T')[0];
    const certId = `IBB-${donationDate.replace(/-/g, '')}-${donor.name.substring(0, 4).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;

    registration.status = 'donated';
    registration.donationDate = donationDate;
    registration.certificateId = certId;

    await camp.save();

    donor.lastDonationDate = donationDate;
    donor.points = (donor.points || 0) + 5;
    await donor.save();

    const newCert = new Certificate({
      id: certId,
      donorId: donor.id,
      donorName: donor.name,
      campId: camp.id,
      campTitle: camp.title,
      orgId: camp.orgId,
      orgName: camp.orgName,
      date: donationDate,
      units: 1
    });
    await newCert.save();

    const log = new ActivityLog({
      text: `Donation confirmed for ${donor.name} (1 unit) at "${camp.title}". Generated certificate: ${certId}.`,
      time: new Date()
    });
    await log.save();

    if (donor.referredBy) {
      const referral = await ReferralHistory.findOne({
        referredId: donor.id,
        status: 'pending'
      });

      if (referral) {
        const referrer = await User.findOne({ role: 'donor', referralCode: donor.referredBy });
        if (referrer) {
          referrer.points = (referrer.points || 0) + 2;
          await referrer.save();

          referral.status = 'completed';
          referral.awardedAt = donationDate;
          await referral.save();

          const referralLog = new ActivityLog({
            text: `Referral referral bonus: Referrer ${referrer.name} awarded +2 points for donation by referred user ${donor.name}.`,
            time: new Date()
          });
          await referralLog.save();
        }
      }
    }

    res.json({ registration, certId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Certificates routes
app.get('/api/certificates/:id', async (req, res) => {
  try {
    const cert = await Certificate.findOne({ id: req.params.id });
    if (!cert) return res.status(404).json({ error: 'Certificate not found' });
    res.json(cert);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/certificates/donor/:donorId', async (req, res) => {
  try {
    const certs = await Certificate.find({ donorId: req.params.donorId });
    res.json(certs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Referrals
app.get('/api/referrals/:donorId', async (req, res) => {
  try {
    const list = await ReferralHistory.find({ referrerId: req.params.donorId });
    res.json(list);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Emergency requests
app.get('/api/emergency-requests', async (req, res) => {
  try {
    const requests = await EmergencyRequest.find();
    res.json(requests);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/emergency-requests', async (req, res) => {
  const { requestorId, bloodGroup, locationName, cityName, lat, lng, urgency, unitsNeeded, contact, description, redeemPoints } = req.body;
  try {
    const requestor = await User.findOne({ id: requestorId });
    if (!requestor) return res.status(404).json({ error: 'User not found' });

    if (redeemPoints) {
      if ((requestor.points || 0) < 20) {
        return res.status(400).json({ error: 'Insufficient points. You need 20 points to redeem a priority unit.' });
      }
      requestor.points -= 20;
      await requestor.save();
    }

    const reqId = 'req-' + generateId();
    const newRequest = new EmergencyRequest({
      id: reqId,
      requestedBy: requestorId,
      requestorName: requestor.name,
      bloodGroup,
      locationName,
      city: cityName,
      coordinates: { lat: parseFloat(lat), lng: parseFloat(lng) },
      urgency,
      unitsNeeded: parseInt(unitsNeeded),
      contact,
      description,
      createdAt: new Date(),
      redeemedPriority: !!redeemPoints,
      status: 'open'
    });

    await newRequest.save();

    const log = new ActivityLog({
      text: `Emergency blood request posted for ${bloodGroup} at ${locationName} (${urgency}).${redeemPoints ? ' [Redeemed 20 points for priority]' : ''}`,
      time: new Date()
    });
    await log.save();

    res.json(newRequest);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/emergency-requests/matching-donors', async (req, res) => {
  const { bloodGroup, city } = req.query;
  try {
    const compatibility = {
      'O-': ['O-'],
      'O+': ['O-', 'O+'],
      'A-': ['O-', 'A-'],
      'A+': ['O-', 'O+', 'A-', 'A+'],
      'B-': ['O-', 'B-'],
      'B+': ['O-', 'O+', 'B-', 'B+'],
      'AB-': ['O-', 'A-', 'B-', 'AB-'],
      'AB+': ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+']
    };

    const compatibleDonors = compatibility[bloodGroup] || [bloodGroup];

    const users = await User.find({
      role: 'donor',
      bloodGroup: { $in: compatibleDonors },
      city: city
    });

    // Filter by eligibility (3-month medical waiting period)
    const eligibleDonors = users.filter(u => {
      if (!u.lastDonationDate) return true;
      const lastDon = new Date(u.lastDonationDate);
      const eligible = new Date(lastDon);
      eligible.setMonth(eligible.getMonth() + 3);
      return new Date() >= eligible;
    });

    // Sort by points descending
    eligibleDonors.sort((a, b) => (b.points || 0) - (a.points || 0));

    res.json(eligibleDonors);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Admin routes
app.get('/api/admin/stats', async (req, res) => {
  try {
    const donorsCount = await User.countDocuments({ role: 'donor' });
    const orgs = await User.find({ role: 'org' });
    const certificatesCount = await Certificate.countDocuments();
    const activeEmergencies = await EmergencyRequest.countDocuments({ status: 'open' });

    res.json({
      totalDonors: donorsCount,
      totalOrgs: orgs.length,
      verifiedOrgs: orgs.filter(o => o.isVerified).length,
      pendingOrgs: orgs.filter(o => !o.isVerified).length,
      totalUnitsDonated: certificatesCount,
      activeEmergencies: activeEmergencies
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/admin/pending-orgs', async (req, res) => {
  try {
    const pending = await User.find({ role: 'org', isVerified: false });
    res.json(pending);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/admin/verify-org/:id', async (req, res) => {
  const { verify } = req.body;
  try {
    const org = await User.findOne({ id: req.params.id });
    if (!org) return res.status(404).json({ error: 'Organization not found' });

    org.isVerified = !!verify;
    await org.save();

    const log = new ActivityLog({
      text: `Organization ${org.name} was ${verify ? 'verified' : 'rejected'} by Administrator.`,
      time: new Date()
    });
    await log.save();

    res.json(org);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/admin/logs', async (req, res) => {
  try {
    const logs = await ActivityLog.find().sort({ time: -1 });
    res.json(logs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// Serve built frontend when present (single-host deployment)
const frontendDist = path.join(__dirname, '../frontend/dist');
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

// Start server
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server is running on port ${PORT}`);
  console.log(`Health: http://localhost:${PORT}/api/health`);
});
