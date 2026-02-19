# 🛠️ JobPilot AI Setup Guide

Complete setup guide to get JobPilot AI running in your Google Sheets.

---

## Step 1: Get a Gemini API Key (Required)

This is the **only API key** you need. It powers AI features, resume parsing, job matching, email drafting, **and** job search.

1. Go to [**Google AI Studio**](https://aistudio.google.com/apikey)
2. Click **"Create API Key"**
3. Select or create a Google Cloud project
4. Copy the API key — you'll need this later

> 💡 **Free tier**: 15 requests/min, 1,500 requests/day — enough for daily job searching.
> 
> ⚠️ If you hit rate limits frequently, [enable billing](https://console.cloud.google.com/billing) on the associated Google Cloud project. Costs are minimal (~$0.001 per search).

---

## Step 2: Create the Google Sheet

1. Open [**Google Sheets**](https://sheets.google.com) and create a new spreadsheet
2. Name it **"JobPilot AI - Job Tracker"** (or whatever you prefer)

---

## Step 3: Add the Apps Script Code

1. In your Google Sheet, go to **Extensions → Apps Script**
2. This opens the Apps Script editor
3. **Delete** the default `Code.gs` content

### Add each file:

For each `.gs` file in the `src/` folder:
1. In the Apps Script editor, click **+** next to "Files"
2. Select **"Script"**
3. Name it (without the `.gs` extension):
   - `Code`
   - `GeminiService`
   - `SheetManager`
   - `Config`
   - `ResumeParser`
   - `JobSearch`
   - `JobMatcher`
   - `EmailDrafter`
   - `GmailService`
   - `Utils`
4. Copy-paste the content from each corresponding `src/*.gs` file

### Add the HTML file:

1. Click **+** next to "Files"
2. Select **"HTML"**
3. Name it `Sidebar` (without `.html`)
4. Copy-paste the content from `src/Sidebar.html`

### Update the manifest:

1. In the editor, click **⚙️ Project Settings** (gear icon)
2. Check **"Show appsscript.json manifest file in editor"**
3. Click on `appsscript.json` in the file list
4. Replace its contents with the `appsscript.json` from the `src/` folder of this repo

---

## Step 4: Authorize & Initialize

1. In the Apps Script editor, select `Code.gs`
2. Choose `onOpen` from the function dropdown
3. Click **▶️ Run**
4. Google will ask you to authorize — click through the permissions:
   - ✅ See, edit, create, delete spreadsheets
   - ✅ Create, modify, and send email drafts
   - ✅ See files in Google Drive
   - ✅ Connect to external services
5. Go back to your Google Sheet and **reload the page**
6. The **🚀 JobPilot AI** menu should appear in the menu bar
7. Click **🚀 JobPilot AI → 🔧 Initialize Sheets** to create all tracker sheets

---

## Step 5: Configure Settings

1. Click **🚀 JobPilot AI → ⚙️ Settings**
2. Enter your:
   - **Gemini API Key** (required)
   - **Your name and email**
   - **Target roles and locations**
   - **Email style preference**
3. Click **Save Settings**

---

## 🎉 You're Ready!

### Workflow:

1. **Parse Resume** → Upload your resume to teach JobPilot AI about your skills
2. **Search/Add Jobs** → AI searches the web for jobs, or add them manually
3. **Match Jobs** → AI scores each job against your resume (0-100)
4. **Draft Emails** → AI writes personalized application emails
5. **Create Gmail Drafts** → Push emails to Gmail, review, and send!

Or use **🚀 Run Full Pipeline** in the sidebar to do steps 3-5 in one click.

---

## 🔍 How Job Search Works

JobPilot AI uses **Gemini's Search Grounding** to find jobs across the web. This means:

- ✅ **No extra API keys** — your Gemini key does everything
- ✅ **Searches job boards**: Indeed, Glassdoor, Wellfound, RemoteOK, We Work Remotely, Cutshort, Instahyre
- ✅ **Searches company career pages**: Lever, Greenhouse, Ashby, Workable, and direct company sites
- ⚠️ **Login-gated sites** (LinkedIn, Naukri, Glassdoor) may have limited search results

### Adding jobs from LinkedIn / Naukri:

These sites require login, so automated search can't access them. Use these methods instead:

1. **Bulk Import** — Copy job descriptions from LinkedIn/Naukri and paste into the Bulk tab. AI parses them automatically.
2. **Add from URL** — Paste a job URL. If the site is login-gated, Gemini will attempt to look up the job details via web search.
3. **Manual Add** — Fill in the job details directly in the Add tab.

---

## 🔒 Security Notes

- API keys are stored in **Script Properties** (not visible in the sheet)
- The sheet only shows masked keys (e.g., `••••••a1b2`)
- Your resume data stays in your Google account
- No external servers — everything runs in Google's infrastructure

---

## 🐛 Troubleshooting

### Common Issues

| Issue | Solution |
|---|---|
| Menu doesn't appear | Reload the sheet, or run `onOpen` manually in Apps Script |
| "API key not configured" | Go to Settings and re-enter your Gemini API key |
| Email drafts are empty | Make sure you've parsed your resume first |
| Permission denied | Re-run authorization from Apps Script editor |

### Rate Limit Errors (429)

**Symptom**: `Rate limited: quota exceeded ... limit: 0`

This means you've hit the Gemini API free tier limit. Options:

1. **Wait** — the daily quota resets at midnight Pacific Time (~1:30 PM IST)
2. **Enable billing** — go to [Google Cloud Console](https://console.cloud.google.com/billing), select the project linked to your Gemini API key, and enable billing. Costs are minimal (~$0.001 per request).

> ⚠️ A Gemini Pro subscription covers the **Gemini app**, not API usage. API calls require separate billing via Google Cloud.

### Job Search Returns Few/No Results

- AI-powered search relies on Google Search — some queries work better than others
- Try different keywords (e.g., "react developer" instead of "frontend")
- Use specific locations for better targeting
- Search multiple times with different queries — duplicates are auto-skipped
- For LinkedIn/Naukri jobs, use the **Bulk Import** or **Add from URL** features

### "Could not parse job search results"

- Usually caused by rate limiting (Gemini returns garbled text when throttled)
- Wait 1-2 minutes and try again
- If persistent, check Apps Script **Execution Log** for the raw Gemini response

### "Please enter a valid URL"

- Ensure the URL starts with `http://` or `https://`
- Remove any extra spaces before/after the URL

### URL Added but No Details Extracted

- Login-gated sites (LinkedIn, Naukri) return a login page instead of job content
- JobPilot AI automatically tries to look up job details via AI, but individual job IDs may not be searchable
- **Workaround**: Copy the job description text manually and use **Bulk Import** instead

---

## 🔧 Advanced: Local Development with CLASP

For contributors who want to develop locally instead of copy-pasting code:

### 1. Install & Login

```bash
npm install -g @google/clasp
clasp login
```

### 2. Enable the Apps Script API

Go to [**script.google.com/home/usersettings**](https://script.google.com/home/usersettings) and toggle **Google Apps Script API** to **ON**.

> ⚠️ This is required for CLASP to work. Wait ~30 seconds after enabling before running commands.

### 3. Get your Script ID

In your Apps Script editor: **⚙️ Project Settings → IDs** → copy the Script ID.

### 4. Create `.clasp.json`

Create a `.clasp.json` file in the project root (you can copy from `.clasp.json.example`):

```json
{
  "scriptId": "YOUR_SCRIPT_ID_HERE",
  "rootDir": "src"
}
```

> 💡 **Note:** Since `rootDir` is set to `src`, the `appsscript.json` manifest must be inside the `src/` folder (it already is in this repo).

### 5. Push & Pull

```bash
# Push local changes to Apps Script
clasp push

# Pull remote changes to local
clasp pull
```

> ⚠️ `clasp push` **overwrites** the remote script. `clasp pull` **overwrites** local files. Use version control!
