/**
 * ============================================================
 * JobPilot AI — ResumeParser.gs
 * Resume analysis using Gemini
 * ============================================================
 */

/**
 * Parse resume from pasted text
 * @param {string} resumeText - Raw resume text
 * @returns {Object} Parsed resume profile
 */
function parseResumeFromText(resumeText) {
  if (!resumeText || resumeText.trim().length < 50) {
    throw new Error('Resume text is too short. Please paste your full resume.');
  }

  showToast('Analyzing your resume with Gemini...', '🤖 AI Working');

  var systemInstruction = 'You are a professional resume parser. Extract structured information from resumes accurately. Always return valid JSON.';

  var prompt = 'Analyze this resume and extract structured information.\n\n' +
    'Resume:\n"""\n' + resumeText + '\n"""\n\n' +
    'Extract the following in JSON format:\n' +
    '{\n' +
    '  "name": "Full name",\n' +
    '  "email": "Email address if found",\n' +
    '  "phone": "Phone number if found",\n' +
    '  "summary": "2-3 sentence professional summary",\n' +
    '  "totalExperienceYears": "Estimated total years of experience (number)",\n' +
    '  "skills": {\n' +
    '    "languages": ["programming languages"],\n' +
    '    "frameworks": ["frameworks and libraries"],\n' +
    '    "tools": ["tools, platforms, databases"],\n' +
    '    "softSkills": ["soft skills, methodologies"]\n' +
    '  },\n' +
    '  "experience": [\n' +
    '    {\n' +
    '      "role": "Job title",\n' +
    '      "company": "Company name",\n' +
    '      "duration": "Duration",\n' +
    '      "highlights": ["Key achievement 1", "Key achievement 2"]\n' +
    '    }\n' +
    '  ],\n' +
    '  "education": [\n' +
    '    {\n' +
    '      "degree": "Degree",\n' +
    '      "institution": "University/School",\n' +
    '      "year": "Year"\n' +
    '    }\n' +
    '  ],\n' +
    '  "suggestedRoles": ["3-5 job titles this person would be a good fit for"],\n' +
    '  "keyStrengths": ["Top 5 strengths for job applications"]\n' +
    '}';

  var result = callGeminiJSON(prompt, systemInstruction);

  // Store parsed data in config
  setConfig('RESUME_TEXT', truncateText(resumeText, 5000));
  setConfig('USER_NAME', result.name || '');
  setConfig('USER_EMAIL', result.email || '');
  setConfig('RESUME_SKILLS', JSON.stringify(result.skills || {}));
  setConfig('RESUME_SUMMARY', result.summary || '');

  if (result.suggestedRoles && result.suggestedRoles.length > 0) {
    var existingRoles = getConfig('TARGET_ROLES');
    if (!existingRoles) {
      setConfig('TARGET_ROLES', result.suggestedRoles.join(', '));
    }
  }

  showToast('Resume analyzed successfully! Found ' +
    (result.skills ? Object.values(result.skills).flat().length : 0) + ' skills.',
    '✅ Done');

  return result;
}

/**
 * Parse resume from a Google Drive file
 * @param {string} fileId - Google Drive file ID
 * @returns {Object} Parsed resume profile
 */
function parseResumeFromDrive(fileId) {
  if (!fileId) {
    throw new Error('Please provide a Google Drive file ID.');
  }

  showToast('Reading resume from Google Drive...', '📄 Fetching');

  try {
    var file = DriveApp.getFileById(fileId);
    var mimeType = file.getMimeType();
    var fileName = file.getName();

    Logger.log('Parsing resume: ' + fileName + ' (' + mimeType + ')');

    var resumeText = '';

    if (mimeType === 'application/pdf') {
      // For PDFs, use Gemini's multimodal capability
      var blob = file.getBlob();
      var systemInstruction = 'You are a professional resume parser. Extract ALL text content from this resume PDF accurately and completely. Preserve the structure and formatting as much as possible.';
      var prompt = 'Extract all the text content from this resume PDF. Return the complete text, preserving sections, bullet points, and formatting.';

      var extractedText = callGeminiWithFile(prompt, mimeType, blob, systemInstruction);

      // The response might be JSON or plain text
      var parsed = safeParseJSON(extractedText);
      if (parsed && parsed.text) {
        resumeText = parsed.text;
      } else {
        resumeText = extractedText;
      }
    } else if (mimeType === 'application/vnd.google-apps.document') {
      // Google Doc — export as plain text
      resumeText = DocumentApp.openById(fileId).getBody().getText();
    } else if (mimeType === 'text/plain') {
      resumeText = file.getBlob().getDataAsString();
    } else if (mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
      // DOCX — convert to Google Doc first, then extract text
      var tempDoc = Drive.Files.copy(
        { title: 'temp_resume_parse', mimeType: 'application/vnd.google-apps.document' },
        fileId
      );
      resumeText = DocumentApp.openById(tempDoc.id).getBody().getText();
      // Clean up temp file
      DriveApp.getFileById(tempDoc.id).setTrashed(true);
    } else {
      throw new Error('Unsupported file type: ' + mimeType + '. Please use PDF, DOCX, Google Doc, or plain text.');
    }

    if (!resumeText || resumeText.trim().length < 50) {
      throw new Error('Could not extract enough text from the file. Please try pasting your resume text directly.');
    }

    return parseResumeFromText(resumeText);

  } catch (e) {
    logError('parseResumeFromDrive', e);
    throw new Error('Failed to parse resume: ' + e.message);
  }
}

/**
 * Show the resume upload dialog
 */
function showResumeDialog() {
  var config = validateConfig();
  if (!config.valid) {
    showAlert('Please set up your Gemini API key first.\nGo to JobPilot AI → Settings.', '⚠️ Configuration Required');
    return;
  }

  var html = HtmlService.createHtmlOutput(getResumeDialogHtml_())
    .setWidth(550)
    .setHeight(500)
    .setTitle('📄 Parse Resume');

  SpreadsheetApp.getUi().showModalDialog(html, '📄 Parse Resume');
}

/**
 * Handle resume submission from dialog
 * @param {Object} data - { mode: 'text'|'drive', text: string, fileId: string }
 * @returns {Object} Parsed resume result
 */
function submitResume(data) {
  try {
    if (data.mode === 'text') {
      return parseResumeFromText(data.text);
    } else if (data.mode === 'drive') {
      return parseResumeFromDrive(data.fileId);
    } else {
      throw new Error('Invalid mode: ' + data.mode);
    }
  } catch (e) {
    logError('submitResume', e);
    throw e;
  }
}

// ── Private Helpers ──────────────────────────────────────────

/**
 * Generate resume dialog HTML
 * @private
 */
function getResumeDialogHtml_() {
  return '<!DOCTYPE html>\
<html>\
<head>\
  <base target="_top">\
  <link rel="stylesheet" href="https://ssl.gstatic.com/docs/script/css/add-ons1.css">\
  <style>\
    body { font-family: Arial, sans-serif; padding: 16px; }\
    .tab-bar { display: flex; border-bottom: 2px solid #e0e0e0; margin-bottom: 16px; }\
    .tab { padding: 10px 20px; cursor: pointer; font-size: 14px; font-weight: 500; color: #666; border-bottom: 2px solid transparent; margin-bottom: -2px; }\
    .tab.active { color: #1a73e8; border-bottom-color: #1a73e8; }\
    .tab-content { display: none; }\
    .tab-content.active { display: block; }\
    textarea { width: 100%; height: 250px; padding: 10px; border: 1px solid #dadce0; border-radius: 4px; font-size: 13px; resize: vertical; box-sizing: border-box; }\
    input { width: 100%; padding: 8px; border: 1px solid #dadce0; border-radius: 4px; font-size: 13px; box-sizing: border-box; }\
    label { display: block; font-size: 13px; font-weight: 500; margin-bottom: 6px; color: #333; }\
    .hint { font-size: 11px; color: #666; margin-top: 4px; }\
    .btn-row { margin-top: 16px; text-align: right; }\
    .btn-row button { margin-left: 8px; }\
    .spinner { display: none; text-align: center; padding: 20px; }\
    .spinner.active { display: block; }\
    .result { display: none; padding: 12px; background: #e8f5e9; border-radius: 6px; margin-top: 12px; font-size: 13px; }\
    .result.active { display: block; }\
    .result.error { background: #fce4ec; }\
  </style>\
</head>\
<body>\
  <div class="tab-bar">\
    <div class="tab active" onclick="switchTab(\'text\')">📝 Paste Text</div>\
    <div class="tab" onclick="switchTab(\'drive\')">📁 Google Drive</div>\
  </div>\
  <div id="tab-text" class="tab-content active">\
    <label>Paste your resume text below:</label>\
    <textarea id="resumeText" placeholder="Paste your full resume here..."></textarea>\
  </div>\
  <div id="tab-drive" class="tab-content">\
    <label>Google Drive File ID:</label>\
    <input type="text" id="fileId" placeholder="e.g., 1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74">\
    <div class="hint">Open the file in Drive → click Share → copy the ID from the URL: drive.google.com/file/d/<strong>[THIS_PART]</strong>/view</div>\
  </div>\
  <div class="spinner" id="spinner">🤖 Analyzing your resume with Gemini AI...<br>This may take 10-15 seconds.</div>\
  <div class="result" id="result"></div>\
  <div class="btn-row">\
    <button onclick="google.script.host.close()">Cancel</button>\
    <button class="action" id="submitBtn" onclick="submitResume()">Analyze Resume</button>\
  </div>\
  <script>\
    var currentTab = "text";\
    function switchTab(tab) {\
      currentTab = tab;\
      document.querySelectorAll(".tab").forEach(function(t) { t.classList.remove("active"); });\
      document.querySelectorAll(".tab-content").forEach(function(t) { t.classList.remove("active"); });\
      event.target.classList.add("active");\
      document.getElementById("tab-" + tab).classList.add("active");\
    }\
    function submitResume() {\
      var data = { mode: currentTab };\
      if (currentTab === "text") {\
        data.text = document.getElementById("resumeText").value;\
        if (!data.text || data.text.length < 50) { alert("Please paste your full resume text."); return; }\
      } else {\
        data.fileId = document.getElementById("fileId").value.trim();\
        if (!data.fileId) { alert("Please enter a file ID."); return; }\
      }\
      document.getElementById("spinner").classList.add("active");\
      document.getElementById("submitBtn").disabled = true;\
      document.getElementById("result").classList.remove("active", "error");\
      google.script.run\
        .withSuccessHandler(function(res) {\
          document.getElementById("spinner").classList.remove("active");\
          var el = document.getElementById("result");\
          el.innerHTML = "✅ <strong>Resume parsed!</strong><br>" +\
            "Name: " + (res.name || "N/A") + "<br>" +\
            "Skills found: " + (res.skills ? Object.values(res.skills).flat().length : 0) + "<br>" +\
            "Experience: " + (res.totalExperienceYears || "N/A") + " years<br>" +\
            "Suggested roles: " + (res.suggestedRoles ? res.suggestedRoles.join(", ") : "N/A");\
          el.classList.add("active");\
          setTimeout(function() { google.script.host.close(); }, 3000);\
        })\
        .withFailureHandler(function(err) {\
          document.getElementById("spinner").classList.remove("active");\
          document.getElementById("submitBtn").disabled = false;\
          var el = document.getElementById("result");\
          el.innerHTML = "❌ " + err.message;\
          el.classList.add("active", "error");\
        })\
        .submitResume(data);\
    }\
  </script>\
</body>\
</html>';
}
