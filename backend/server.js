require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
// const bodyParser = require('body-parser');

const authRoutes = require('./routes/auth');
const webhookRoutes = require('./routes/webhook');
const adminRoutes = require('./routes/admin');
const configRoutes = require('./routes/config');

const app = express();
const sessions = {};   
/* ---------------------- Middleware ---------------------- */

app.set('trust proxy', 1);

// app.use(bodyParser.urlencoded({ extended: false }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(morgan('dev'));

/* ---------------------- Rate Limiter ---------------------- */

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: { error: 'Too many requests, please try again later.' },
  skip: (req) =>
    req.originalUrl?.startsWith('/api/auth/poll/') ||
    req.path?.startsWith('/auth/poll/')
});

app.use('/api/', limiter);

/* ---------------------- CORS ---------------------- */

const envOrigins = (process.env.FRONTEND_URL || '')
  .split(',')
  .map(s => s.trim())
  .filter(Boolean);

const allowedOrigins = new Set([
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  ...envOrigins
]);

app.use(cors({
  origin: (origin, callback) => {

    if (!origin) return callback(null, true);

    if (allowedOrigins.has(origin)) return callback(null, true);

    // Dev convenience: allow localhost on any port (e.g. Next.js may move to 3001)
    if (process.env.NODE_ENV !== 'production') {
      if (/^http:\/\/localhost:\d+$/i.test(origin) || /^http:\/\/127\.0\.0\.1:\d+$/i.test(origin)) {
        return callback(null, true);
      }
    }

    if (/^https:\/\/[a-z0-9-]+\.ngrok-free\.app$/i.test(origin)) {
      return callback(null, true);
    }

    return callback(new Error(`CORS blocked for origin: ${origin}`));
  },
  credentials: true
}));

/* ---------------------- Routes ---------------------- */

app.use('/api/auth', authRoutes);
app.use('/api/webhook', webhookRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/config', configRoutes);

/* ---------------------- Root Route ---------------------- */

app.get('/', (req, res) => {
  res.json({
    message: 'TrustLogin API is running',
    endpoints: {
      health: '/health',
      auth: '/api/auth',
      admin: '/api/admin',
      webhook: '/api/webhook',
      config: '/api/config'
    }
  });
});

/* ---------------------- Health Check ---------------------- */

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'TrustLogin API' });
});

/* ---------------------- MongoDB Connection ---------------------- */

async function connectDB() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ MongoDB connected');

    startServer();

  } catch (error) {
    console.error('❌ MongoDB connection error:', error);
    process.exit(1);
  }
}

/* ---------------------- Start Server ---------------------- */

function startServer() {

  const PORT = process.env.PORT || 5000;

  app.listen(PORT, () => {
    console.log(`🚀 TrustLogin API running on port ${PORT}`);
  });

}

/* ---------------------- Start App ---------------------- */

connectDB();

module.exports = app;