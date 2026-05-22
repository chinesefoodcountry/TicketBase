# 🎸 GIG TICKET SYSTEM — Setup Guide

## What you've got
| File | Purpose |
|------|---------|
| `bot.js` | AI chatbot brain — handles DMs, issues ticket codes |
| `sheets.js` | Google Sheets read/write integration |
| `server.js` | Express server — webhooks + REST API |
| `Dashboard.jsx` | React dashboard to manage all tickets |
| `verify.html` | Door-check page for the night of the event |

---

## Step 1 — Install dependencies
```bash
npm init -y
npm install @anthropic-ai/sdk googleapis express cors axios dotenv
```

Add to `package.json`:
```json
"type": "module"
```

---

## Step 2 — Create your `.env` file
```env
# Anthropic
ANTHROPIC_API_KEY=sk-ant-...

# Your event
EVENT_NAME=Your Gig Name
EVENT_DATE=Saturday, 14 June 2025
EVENT_VENUE=Venue Name, City
TICKET_PRICE=499
TOTAL_CAPACITY=100

# Your UPI
UPI_ID=yourname@okicici

# Meta (Facebook Developer Console)
META_VERIFY_TOKEN=any_random_string_you_choose
META_PAGE_ACCESS_TOKEN=EAAxxxxxxxxx
WA_PHONE_NUMBER_ID=1234567890   # WhatsApp only

# Google Sheets
GOOGLE_SHEET_ID=1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgVE2upms
GOOGLE_SERVICE_ACCOUNT_JSON={"type":"service_account","project_id":"..."}
```

---

## Step 3 — Google Sheet setup
1. Go to [console.cloud.google.com](https://console.cloud.google.com)
2. Create project → Enable **Google Sheets API**
3. IAM → Service Accounts → Create → Download JSON key
4. Create a Google Sheet, name the first tab **Tickets**
5. Row 1 headers (exact order):
   `Timestamp | Name | Platform | Sender ID | UTR | Quantity | Ticket Code | Amount | Status`
6. Share the sheet with your service account email (Editor access)
7. Copy the Sheet ID from the URL

---

## Step 4 — Meta (WhatsApp + Instagram) setup
1. Go to [developers.facebook.com](https://developers.facebook.com)
2. Create an App → Add **WhatsApp** and **Instagram** products
3. WhatsApp → Getting Started → note your Phone Number ID
4. Set webhook URL to: `https://your-server.com/webhook`
5. Subscribe to `messages` events for both platforms
6. Use your `META_VERIFY_TOKEN` from `.env` when verifying

---

## Step 5 — Deploy the server
### Option A: Railway (recommended, free tier)
```bash
# Push to GitHub, then:
# railway.app → New Project → Deploy from GitHub
# Add all env vars in the Railway dashboard
```

### Option B: Run locally (testing)
```bash
node server.js
# Use ngrok for a public URL: npx ngrok http 3000
```

---

## Step 6 — Dashboard
- Open `Dashboard.jsx` in a React project (Vite recommended)
- Replace `API_BASE` at the top with your server URL
- Run with `npm run dev`

---

## Step 7 — Door verifier (night of event)
- Open `verify.html` in any browser
- Replace `API_BASE_URL` with your server URL
- Works on mobile — just open it in Safari/Chrome
- Type in a ticket code → check status → tap "Mark as Checked In"

---

## How the DM flow works
```
Fan DMs you on Instagram or WhatsApp
        ↓
Bot greets them, shares event info
        ↓
Bot asks: name → ticket quantity → UPI payment
(UPI ID is shown, they pay and send UTR)
        ↓
Bot logs to Google Sheet (status: Pending Verification)
Bot sends them a unique ticket code e.g. GIG-RAH-4F2A1C
        ↓
You check UPI app → confirm payment received
→ Open dashboard → click "Verify" on their row
        ↓
Night of event: open verify.html
Fan shows code → you type it in → "Mark as Checked In"
```

---

## Ticket code format
`GIG-NAM-XXXXXX`
- `GIG` = first 3 letters of event name
- `NAM` = first 3 letters of buyer's name
- `XXXXXX` = random 6-char hex (cryptographically generated)

Each code is unique and tied to a verified payment in your sheet.

---

## Questions / tweaks
- Change ticket price? → update `TICKET_PRICE` in `.env`
- Sold out? → update `TOTAL_CAPACITY` in `.env` (bot will auto-block new orders)
- Multiple ticket types (e.g. Early Bird / General)? → ask for an update to the bot prompt
