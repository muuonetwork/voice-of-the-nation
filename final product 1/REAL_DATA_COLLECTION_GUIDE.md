# Real Data Collection Setup Guide
## Voice of the Nation — Transition from Simulated to Real Data

---

## **What I've Updated**

Your app now supports **3 methods for collecting real voice submissions** across Kenya's counties:

1. **localStorage** (Browser-based) — ✅ **Recommended for quick start**
2. **Google Sheets** (Cloud) — ✅ **Best for easy analysis & sharing**
3. **Firebase** (Backend) — For large-scale production

Currently set to: **localStorage** (see lines 32-38 in `voice-app.js`)

---

## **QUICK START (localStorage - No Setup Needed)**

### How It Works:
- ✓ Every voice submitted is saved to your browser's local storage
- ✓ Data persists even after closing the browser
- ✓ No backend or server needed
- ✓ Data stays on YOUR computer only

### To Use:
1. Open `voice-of-the-nation-FINAL.html` in your browser
2. Have citizens select their **County** and submit voices
3. Their data is automatically saved locally
4. In **Explore** section, click **📊 Export CSV** or **📋 Export JSON** to download all submissions

### To View Downloads:
- **CSV**: Open in Excel/Google Sheets (best for analysis, charts, filtering)
- **JSON**: Open in any text editor (best for web processing)

---

## **ADVANCED: Google Sheets Integration (Recommended)**

### Why Use Google Sheets:
- ✅ See submissions appear in real-time in a spreadsheet
- ✅ Auto-generated link to share with stakeholders
- ✅ Built-in filtering, sorting, charting
- ✅ Easy to add notes/context columns
- ✅ Free (Google account required)
- ✅ Can set up automated emails for new submissions

### Setup (5 minutes):

#### Step 1: Create a Google Form
1. Go to [forms.google.com](https://forms.google.com)
2. Click **"Blank"** to create new form
3. Title: `Voice of the Nation — Real Submissions`
4. Add questions:
   - **Issue** (Multiple choice): Roads, Water, Education, Health, Employment, Environment
   - **Your Message** (Long text): The voice/perspective
   - **Your County** (Dropdown): Taita Taveta, Nairobi, Mombasa, Nakuru, Kisumu, Eldoret, etc.
   - **Language** (Radio): English / Kiswahili
   - (Optional) **Your Name**: Text
   - (Optional) **Photo/Evidence**: File upload

#### Step 2: Connect to Google Sheet
1. In Form, click **Responses** tab
2. Click **Create Spreadsheet** icon (green)
3. Creates a Sheet automatically with columns

#### Step 3: Get Your Form URL
1. In Form, click **Send** (top right)
2. Copy the **short link** under "Link" tab
3. Share this link with citizens — they fill it out directly

#### Step 4: Your App Auto-Sends to Sheet
*Alternative to Google Form:*
- Citizens submit through YOUR app (better UX)
- Your app automatically sends data to Google Sheet
- Requires Google Apps Script deployment (5 min setup)

**To do this:**
1. Create a Google Sheet: [sheets.google.com](https://sheets.google.com)
2. Note the **Sheet ID** from URL: `docs.google.com/spreadsheets/d/[SHEET_ID]/`
3. Open [script.google.com](https://script.google.com)
4. Paste this code:

```javascript
function doPost(e) {
  const sheet = SpreadsheetApp.getActiveSheet();
  const data = JSON.parse(e.postData.contents);
  
  sheet.appendRow([
    new Date(),
    data.issue,
    data.content,
    data.sentiment,
    data.location,
    data.language
  ]);
  
  return ContentService.createTextOutput("OK");
}
```

5. Click **Deploy** → **New Deployment** → Type: **Web app**
6. Execute as: Your account
7. Allow access
8. Copy the **Deployment URL**
9. In `voice-app.js` line 61, replace `DEPLOYMENT_URL`:

```javascript
const DEPLOYMENT_URL = 'https://script.google.com/macros/d/YOUR_DEPLOYMENT_ID/usercontent';
```

10. Change line 32: `method: 'googleSheets'`

Now every submission appears in your Google Sheet instantly!

---

## **Configuration (voice-app.js, Lines 30-45)**

```javascript
const DATA_STORAGE = {
    method: 'localStorage',      // Change to 'googleSheets' or 'firebase'
    SHEET_ID: '',                 // Your Google Sheet ID (if using Sheets)
    FIREBASE_DB_URL: '',          // Your Firebase URL (if using Firebase)
    USE_SEED_DATA: true          // true = mix fake with real | false = real only
};
```

### Options:

| Setting | Value | Effect |
|---------|-------|--------|
| `method` | `'localStorage'` | Save to browser (local) |
| `method` | `'googleSheets'` | Send to Google Sheet (cloud) |
| `method` | `'firebase'` | Send to Firebase Realtime DB (production) |
| `USE_SEED_DATA` | `true` | Show fake examples + real submissions |
| `USE_SEED_DATA` | `false` | Show ONLY real submissions (once you have enough) |

---

## **How Citizens Use It**

1. **Open app** → Navigate to **Contribute** section
2. **Select Issue**: Roads, Water, Education, Health, Employment, or Environment
3. **Select County**: Where they're from
4. **Share voice**: Type or record audio
5. **Click Submit** → Groq AI analyzes sentiment instantly
6. **Success modal** shows: Sentiment verdict + analysis
7. ✓ **Data saved** to your chosen storage method

---

## **How YOU Use It (Admin)**

### View Real Submissions:
1. Go to **Explore** section
2. Click **📊 Export CSV** → Opens Excel
3. Filter by County, Issue, Sentiment
4. See real public opinions by location

### Generate Reports:
- **CSV downloads**: Use Excel/Google Sheets for pivot tables, charts
- **Dialogue Builders**: App auto-generates policy syntheses when 5+ voices per issue
- **Dashboard**: Real-time sentiment distribution by county

### Understand the Data:

Each voice submission includes:
```json
{
  "id": "v-1692485992341",          // Unique ID
  "issue": "roads",                  // Issue category
  "content": "Roads need urgent...", // User's voice
  "sentiment": "critical",           // Groq AI analysis
  "location": "Taita Taveta",        // County (from their choice)
  "timestamp": "2026-02-17T14:30:00Z",
  "language": "en",                  // English or Swahili
  "analysis": {                      // Full Groq sentiment breakdown
    "sentiment": "critical",
    "positive_pct": 10,
    "neutral_pct": 20,
    "critical_pct": 70,
    "key_theme": "infrastructure",
    "policy_tag": "urgent_action",
    "urgency": 9,
    "one_line_summary": "Critical road infrastructure gaps..."
  }
}
```

---

## **Transition Plan: Fake → Real Data**

### Phase 1: Setup & Testing (This Week)
- ✓ Citizens test with app using `USE_SEED_DATA: true`
- ✓ See how real submissions appear alongside fake examples
- ✓ Refine county list + issue design if needed
- ✓ Export functionality working

### Phase 2: Real Collection (Week 2+)
- Share county-specific links with representatives
- Monitor submissions in export/Google Sheet
- Once 20+ real voices per issue → switch Phase 3

### Phase 3: Pure Real Data (Ongoing)
- Change `USE_SEED_DATA: false` in voice-app.js
- Remove template data, show only citizen submissions
- Dashboard/Dialogue Builders work on real public opinion
- **You now have a genuine civic engagement platform**

---

## **Accessing Data by County**

### Current Counties in System:
- Taita Taveta
- Nairobi  
- Mombasa
- Nakuru
- Kisumu
- Eldoret
- Thika
- Kericho
- Machakos
- Kiambu
- Uasin Gishu
- Kajiado

**To add more counties:**
Edit `voice-app.js` line 626 (list of counties) in `submitVoice()` method

---

## **Troubleshooting**

### "Voices not saving"
→ Check browser console (F12) for errors
→ Ensure localStorage not disabled in browser settings
→ Try exporting in CSV first

### "Google Sheets not receiving submissions"
→ Check Deployment URL is correct (`voice-app.js` line 61)
→ Verify Google Apps Script has been deployed
→ Check Google Sheet sharing permissions

### "Want to keep fake data but add real?"
→ Keep `USE_SEED_DATA: true` 
→ Real submissions appear at the TOP of list (newest first)
→ Filter by county/issue to isolate real vs template data

### "How many submissions can I store?"
- **localStorage**: ~5-10MB per browser (~1000 detailed voices)
- **Google Sheets**: Unlimited (100M+ cells available)
- **Firebase**: Depends on plan (free tier: 1GB)

---

## **Next Steps**

1. **Choose storage method** (recommend: googleSheets)
2. **Update `voice-app.js`** with your configuration
3. **Share the app link** with county representatives
4. **Monitor submissions** using Export or Google Sheet
5. **Weekly reviews** of sentiment/themes by county
6. **Generate dialogue briefs** from real public opinion
7. **Share findings** with policymakers

---

## **Questions?**

The app will log real submissions to browser console. Open DevTools (F12) → Console to see:
```
✓ Loaded 5 real voice(s) from your county representatives
✓ Your voice has been saved and will be used for analysis
```

Monitor these logs as citizens submit to track data collection in real-time.

---

**Ready to launch real civic dialogue! 🚀**
