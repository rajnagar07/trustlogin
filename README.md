# 🔐 TrustLogin — WhatsApp-Based Phishing-Resistant Auth

> Hackathon MVP | Built for small businesses in India

TrustLogin replaces traditional SMS OTPs with **WhatsApp-based approval flows**, powered by a risk scoring engine that detects suspicious logins before they happen.

---

## 🏗️ Architecture

```
User → Login Page (Next.js)
     → Backend (Express + MongoDB)
     → Risk Engine (Device FP + IP + Behavior)
     → [High Risk] → Twilio WhatsApp Message
     → User replies YES/NO on WhatsApp
     → Twilio Webhook → Backend processes reply
     → [YES] → JWT issued → User logged in
     → [NO]  → Login blocked + security event logged
```

---

## 📁 Folder Structure

```
trustlogin/
├── backend/
│   ├── models/
│   │   ├── User.js
│   │   ├── Device.js
│   │   ├── LoginAttempt.js
│   │   └── WhatsappRequest.js
│   ├── routes/
│   │   ├── auth.js          # Login, register, poll
│   │   ├── webhook.js       # Twilio WhatsApp webhook
│   │   └── admin.js         # Admin dashboard API
│   ├── middleware/
│   │   └── auth.js          # JWT + role middleware
│   ├── utils/
│   │   ├── riskEngine.js    # Risk scoring logic
│   │   └── whatsapp.js      # Twilio WhatsApp helper
│   ├── server.js
│   ├── package.json
│   └── .env.example
│
└── frontend/
    ├── pages/
    │   ├── index.js          # Login + Register page
    │   └── dashboard.js      # User + Admin dashboard
    ├── lib/
    │   ├── api.js            # Axios instance
    │   └── fingerprint.js    # FingerprintJS helper
    ├── styles/
    │   └── globals.css
    ├── next.config.js
    ├── tailwind.config.js
    └── package.json
```

---

## 🚀 Local Setup

### Prerequisites
- Node.js 18+
- MongoDB (local or Atlas)
- Twilio account with WhatsApp sandbox enabled
- ngrok (for webhook testing)

---

### Step 1: Backend Setup

```bash
cd trustlogin/backend
npm install
cp .env.example .env
# Edit .env with your credentials
npm run dev
```

**Backend .env:**
```env
PORT=5000
MONGODB_URI=mongodb://localhost:27017/trustlogin
JWT_SECRET=change_this_to_random_string
TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=your_auth_token
TWILIO_WHATSAPP_FROM=whatsapp:+14155238886
GOOGLE_SAFE_BROWSING_API_KEY=optional
FRONTEND_URL=http://localhost:3000
```

---

### Step 2: Frontend Setup

```bash
cd trustlogin/frontend
npm install
cp .env.local.example .env.local
npm run dev
```

Open http://localhost:3000

---

## 🚢 Deployment (Docker Compose)

This repo includes `docker-compose.yml` to run **MongoDB + Backend + Frontend**.

### 1) Prepare environment files

- **Backend**: copy `backend/.env.production.example` to `backend/.env.production` and fill real values.
- **Frontend**: set `NEXT_PUBLIC_API_URL` to your backend public URL (see below).

### 2) Build and run

From the repo root (`trustlogin-main/trustlogin-main`):

```bash
NEXT_PUBLIC_API_URL=https://your-backend-domain.com docker compose -f docker-compose.prod.yml up --build
```

### 3) Configure Twilio webhook (WhatsApp)

Set your Twilio WhatsApp incoming webhook to:
- `POST /api/webhook/whatsapp`

Example:
- `https://your-backend-domain.com/api/webhook/whatsapp`

### Production notes

- Set **`MOCK_WHATSAPP=false`**, **`MOCK_SMS=false`**, **`FORCE_SMS_OTP=false`**
- Set **`FRONTEND_URL`** to your real frontend origin for CORS
- Run behind HTTPS (recommended)

---

### Step 3: Twilio WhatsApp Sandbox

1. Go to [Twilio Console](https://console.twilio.com) → Messaging → Try it out → Send a WhatsApp message
2. Note your sandbox number (usually +14155238886)
3. Have users join the sandbox by messaging: `join <your-sandbox-word>`

---

### Step 4: Expose Webhook with ngrok

```bash
ngrok http 5000
# Copy the https URL e.g. https://abc123.ngrok.io
```

In Twilio Console → WhatsApp Sandbox Settings:
- **When a message comes in:** `https://abc123.ngrok.io/api/webhook/whatsapp`
- Method: POST

---

### Step 5: Create Admin User

Register a user via the app, then in MongoDB:
```js
db.users.updateOne({ email: "admin@company.com" }, { $set: { role: "admin" } })
```

---

## ⚙️ Risk Engine Logic

| Factor | Risk Added |
|--------|-----------|
| New/untrusted device | +40 |
| Proxy/VPN detected | +25 |
| Hosting/datacenter IP | +20 |
| Foreign IP (non-India) | +15 |
| 3+ failed attempts (30min) | +30 |
| 5+ failed attempts | +50 |
| Suspicious user agent | +35 |
| Malicious referer URL | +50 |
| Odd hours (11pm-5am IST) | +10 |

**WhatsApp verification triggered when:** risk score ≥ 30 OR new device

---

## 🔑 API Routes

| Method | Route | Description |
|--------|-------|-------------|
| POST | /api/auth/register | Create account |
| POST | /api/auth/login | Login + risk check |
| GET | /api/auth/poll/:sessionId | Poll WhatsApp status |
| GET | /api/auth/me | Get current user |
| POST | /api/webhook/whatsapp | Twilio incoming webhook |
| GET | /api/admin/stats | Dashboard stats |
| GET | /api/admin/login-attempts | Login history |
| GET | /api/admin/risk-events | High risk events |

---

## 🛡️ Security Features

- ✅ bcrypt password hashing (cost factor 12)
- ✅ JWT with expiry
- ✅ Device fingerprinting (FingerprintJS)
- ✅ IP geolocation + proxy detection
- ✅ Rate limiting (100 req/15min)
- ✅ WhatsApp approval (impossible to phish)
- ✅ Login attempt audit log
- ✅ Google Safe Browsing integration
- ✅ 5-minute TTL on WhatsApp sessions

---

## 🏆 Hackathon Notes

This MVP demonstrates the core security loop. For production:
- Add Twilio signature validation in webhook
- Add email verification on register  
- Add TOTP as fallback if WhatsApp unavailable
- Encrypt device fingerprints at rest
- Add rate limiting per-user not just per-IP
