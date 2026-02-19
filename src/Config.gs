/**
 * ============================================================
 * JobPilot AI — Config.gs
 * Configuration management and settings dialog
 * ============================================================
 */

/**
 * Validate that all required config keys are present
 * @returns {Object} Validation result { valid: boolean, missing: string[] }
 */
function validateConfig() {
  var required = ['GEMINI_API_KEY'];
  var missing = [];

  required.forEach(function(key) {
    var val = getConfig(key);
    if (!val) {
      // Check Script Properties as fallback
      val = PropertiesService.getScriptProperties().getProperty(key);
    }
    if (!val) missing.push(key);
  });

  return {
    valid: missing.length === 0,
    missing: missing
  };
}

/**
 * Show the settings dialog
 */
function showSettingsDialog() {
  var html = HtmlService.createHtmlOutput(getSettingsHtml_())
    .setWidth(500)
    .setHeight(550)
    .setTitle('⚙️ JobPilot AI Settings');

  SpreadsheetApp.getUi().showModalDialog(html, '⚙️ JobPilot AI Settings');
}

/**
 * Save settings from the dialog
 * @param {Object} settings - Settings object from the dialog
 */
function saveSettings(settings) {
  if (settings.geminiKey) {
    // Store API keys in Script Properties (more secure, not visible in sheet)
    PropertiesService.getScriptProperties().setProperty('GEMINI_API_KEY', settings.geminiKey);
    setConfig('GEMINI_API_KEY', '••••••' + settings.geminiKey.slice(-4));
  }

  if (settings.emailStyle) {
    setConfig('DEFAULT_EMAIL_STYLE', settings.emailStyle);
  }

  if (settings.targetRoles) {
    setConfig('TARGET_ROLES', settings.targetRoles);
  }

  if (settings.locations) {
    setConfig('PREFERRED_LOCATIONS', settings.locations);
  }

  if (settings.userName) {
    setConfig('USER_NAME', settings.userName);
  }

  if (settings.userEmail) {
    setConfig('USER_EMAIL', settings.userEmail);
  }

  showToast('Settings saved successfully!', '✅ Saved');
}

/**
 * Get current settings for the dialog
 * @returns {Object} Current settings
 */
function getCurrentSettings() {
  return {
    geminiKey: getConfig('GEMINI_API_KEY').indexOf('••••••') === 0 ? getConfig('GEMINI_API_KEY') : '',
    emailStyle: getConfig('DEFAULT_EMAIL_STYLE') || 'casual',
    targetRoles: getConfig('TARGET_ROLES'),
    locations: getConfig('PREFERRED_LOCATIONS'),
    userName: getConfig('USER_NAME'),
    userEmail: getConfig('USER_EMAIL')
  };
}

/**
 * Get resume profile data from config
 * @returns {Object} Resume profile
 */
function getResumeProfile() {
  return {
    name: getConfig('USER_NAME'),
    email: getConfig('USER_EMAIL'),
    resumeText: getConfig('RESUME_TEXT'),
    skills: getConfig('RESUME_SKILLS'),
    summary: getConfig('RESUME_SUMMARY'),
    targetRoles: getConfig('TARGET_ROLES'),
    locations: getConfig('PREFERRED_LOCATIONS')
  };
}

/**
 * Check if resume has been parsed
 * @returns {boolean} True if resume data exists
 */
function hasResumeParsed() {
  var resumeText = getConfig('RESUME_TEXT');
  return resumeText && resumeText.length > 0;
}

// ── Private Helpers ──────────────────────────────────────────

/**
 * Generate settings dialog HTML
 * @private
 */
function getSettingsHtml_() {
  return '<!DOCTYPE html>\
<html>\
<head>\
  <base target="_top">\
  <link rel="stylesheet" href="https://ssl.gstatic.com/docs/script/css/add-ons1.css">\
  <style>\
    body { font-family: Arial, sans-serif; padding: 16px; }\
    .section { margin-bottom: 20px; }\
    .section-title { font-size: 14px; font-weight: bold; color: #1a73e8; margin-bottom: 8px; border-bottom: 1px solid #e0e0e0; padding-bottom: 4px; }\
    label { display: block; margin-top: 10px; font-size: 13px; font-weight: 500; color: #333; }\
    input, select { width: 100%; padding: 8px; margin-top: 4px; border: 1px solid #dadce0; border-radius: 4px; font-size: 13px; box-sizing: border-box; }\
    input:focus, select:focus { border-color: #1a73e8; outline: none; }\
    .hint { font-size: 11px; color: #666; margin-top: 2px; }\
    .btn-row { margin-top: 20px; text-align: right; }\
    .btn-row button { margin-left: 8px; }\
    .status { font-size: 12px; color: #34a853; margin-top: 8px; display: none; }\
  </style>\
</head>\
<body>\
  <div class="section">\
    <div class="section-title">🔑 API Keys</div>\
    <label>Gemini API Key *</label>\
    <input type="password" id="geminiKey" placeholder="Enter your Gemini API key">\
    <div class="hint">Get from <a href="https://aistudio.google.com/apikey" target="_blank">AI Studio</a>. Powers both AI features and job search.</div>\
  </div>\
  <div class="section">\
    <div class="section-title">👤 Profile</div>\
    <label>Your Name</label>\
    <input type="text" id="userName" placeholder="John Doe">\
    <label>Your Email</label>\
    <input type="email" id="userEmail" placeholder="john@example.com">\
  </div>\
  <div class="section">\
    <div class="section-title">🎯 Preferences</div>\
    <label>Target Roles</label>\
    <input type="text" id="targetRoles" placeholder="Full Stack Developer, Frontend Engineer">\
    <label>Preferred Locations</label>\
    <input type="text" id="locations" placeholder="Remote, Bangalore, San Francisco">\
    <label>Email Style</label>\
    <select id="emailStyle">\
      <option value="casual">Casual / Short</option>\
      <option value="formal">Formal / Professional</option>\
      <option value="custom">Custom (describe when drafting)</option>\
    </select>\
  </div>\
  <div class="btn-row">\
    <button onclick="google.script.host.close()">Cancel</button>\
    <button class="action" onclick="saveAll()">Save Settings</button>\
  </div>\
  <div class="status" id="status">✅ Settings saved!</div>\
  <script>\
    function loadSettings() {\
      google.script.run.withSuccessHandler(function(s) {\
        if (s.geminiKey) document.getElementById("geminiKey").placeholder = s.geminiKey;\
        if (s.userName) document.getElementById("userName").value = s.userName;\
        if (s.userEmail) document.getElementById("userEmail").value = s.userEmail;\
        if (s.targetRoles) document.getElementById("targetRoles").value = s.targetRoles;\
        if (s.locations) document.getElementById("locations").value = s.locations;\
        if (s.emailStyle) document.getElementById("emailStyle").value = s.emailStyle;\
      }).getCurrentSettings();\
    }\
    function saveAll() {\
      var settings = {\
        geminiKey: document.getElementById("geminiKey").value,\
        userName: document.getElementById("userName").value,\
        userEmail: document.getElementById("userEmail").value,\
        targetRoles: document.getElementById("targetRoles").value,\
        locations: document.getElementById("locations").value,\
        emailStyle: document.getElementById("emailStyle").value\
      };\
      google.script.run.withSuccessHandler(function() {\
        document.getElementById("status").style.display = "block";\
        setTimeout(function() { google.script.host.close(); }, 1500);\
      }).saveSettings(settings);\
    }\
    loadSettings();\
  </script>\
</body>\
</html>';
}
