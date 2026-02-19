/**
 * ============================================================
 * JobPilot AI — EmailDrafter.gs
 * Personalized application email generation via Gemini
 * ============================================================
 */

/**
 * Draft an application email for a job
 * @param {Object} job - Job object from the sheet
 * @param {string} style - Email style: 'casual', 'formal', or custom instruction
 * @returns {Object} { subject, body }
 */
function draftEmail(job, style) {
  var profile = getResumeProfile();
  if (!profile.resumeText && !profile.skills) {
    throw new Error('No resume data found. Please parse your resume first.');
  }

  style = style || getConfig('DEFAULT_EMAIL_STYLE') || 'casual';

  var styleInstruction = '';
  if (style === 'casual') {
    styleInstruction = 'Write a SHORT, casual yet professional email. Keep it under 150 words. Be conversational, no generic phrases. Mention 2-3 specific relevant skills. End with a simple call to action.';
  } else if (style === 'formal') {
    styleInstruction = 'Write a professional, formal application email under 250 words. Include compelling opening, relevant experience highlights, and professional closing.';
  } else {
    styleInstruction = 'Follow these writing instructions: ' + style;
  }

  var systemInstruction = 'You are an expert job application email writer. Write personalized, compelling emails. Never use generic templates. Reference specific job/company details. Always return valid JSON.';

  var prompt = 'Write a job application email.\n\n' +
    '=== CANDIDATE ===\nName: ' + (profile.name || 'N/A') + '\nSummary: ' + (profile.summary || 'N/A') +
    '\nSkills: ' + (profile.skills || 'N/A') + '\nResume:\n' + truncateText(profile.resumeText, 2000) +
    '\n\n=== JOB ===\nTitle: ' + (job.title || 'N/A') + '\nCompany: ' + (job.company || 'N/A') +
    '\nDescription: ' + (job.description || 'N/A') + '\nRequirements: ' + (job.requirements || 'N/A') +
    '\n\n=== STYLE ===\n' + styleInstruction +
    '\n\nReturn JSON:\n{"subject": "Email subject line", "body": "Complete email body (use \\n for line breaks)"}';

  var result = callGeminiJSON(prompt, systemInstruction);
  if (!result.subject || !result.body) throw new Error('Failed to generate email.');
  return result;
}

/**
 * Draft emails for all matched but undrafted jobs
 */
function draftAllUndrafted(style) {
  var config = validateConfig();
  if (!config.valid) { showAlert('Please configure your Gemini API key first.', '⚠️ Setup Required'); return { drafted: 0, skipped: 0 }; }
  if (!hasResumeParsed()) { showAlert('Please parse your resume first.', '⚠️ Resume Required'); return { drafted: 0, skipped: 0 }; }

  var jobs = getUndraftedJobs();
  if (jobs.length === 0) { showToast('No undrafted jobs found.', 'ℹ️ Info'); return { drafted: 0, skipped: 0 }; }

  showToast('Drafting emails for ' + jobs.length + ' jobs...', '✉️ Writing');
  var drafted = 0, skipped = 0;

  for (var i = 0; i < jobs.length; i++) {
    try {
      showToast('Drafting ' + (i + 1) + '/' + jobs.length + ': ' + jobs[i].title, '✉️ Writing');
      var email = draftEmail(jobs[i], style);
      updateJobRow(jobs[i].row, { emailSubject: email.subject, emailDraft: email.body, status: STATUS.DRAFT_READY });
      drafted++;
      if (i < jobs.length - 1) sleep(2000);
    } catch (e) {
      logError('draftAllUndrafted - ' + jobs[i].title, e);
      skipped++;
    }
  }

  showToast('Drafted ' + drafted + ' emails.' + (skipped > 0 ? ' ' + skipped + ' skipped.' : ''), '✅ Done');
  return { drafted: drafted, skipped: skipped };
}

/**
 * Draft email for the currently selected job row
 */
function draftSelectedJob(customInstruction) {
  var sheet = SpreadsheetApp.getActiveSheet();
  if (sheet.getName() !== SHEET_JOBS) { showAlert('Select a job row in the Jobs sheet.', '⚠️ Wrong Sheet'); return; }
  var rowNum = SpreadsheetApp.getActiveRange().getRow();
  if (rowNum < 2) { showAlert('Select a data row (not the header).', '⚠️ Invalid'); return; }

  var row = sheet.getRange(rowNum, 1, 1, JOBS_HEADERS.length).getValues()[0];
  var job = rowToJobObject_(row, rowNum);
  var style = customInstruction || getConfig('DEFAULT_EMAIL_STYLE') || 'casual';
  var email = draftEmail(job, style);
  updateJobRow(rowNum, { emailSubject: email.subject, emailDraft: email.body, status: STATUS.DRAFT_READY });
  showToast('Email drafted for: ' + job.title, '✅ Done');
}

/**
 * Regenerate an email with custom instructions
 */
function regenerateEmail(rowNumber, instruction) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_JOBS);
  var row = sheet.getRange(rowNumber, 1, 1, JOBS_HEADERS.length).getValues()[0];
  var job = rowToJobObject_(row, rowNumber);
  var email = draftEmail(job, instruction);
  updateJobRow(rowNumber, { emailSubject: email.subject, emailDraft: email.body, status: STATUS.DRAFT_READY });
  showToast('Email regenerated!', '✅ Done');
  return email;
}

/**
 * Show a dialog for custom email style
 */
function showEmailStyleDialog() {
  var sheet = SpreadsheetApp.getActiveSheet();
  if (sheet.getName() !== SHEET_JOBS) { showAlert('Select a job in the Jobs sheet first.', '⚠️ Wrong Sheet'); return; }

  var html = HtmlService.createHtmlOutput(
    '<html><head><base target="_top"><link rel="stylesheet" href="https://ssl.gstatic.com/docs/script/css/add-ons1.css">' +
    '<style>body{font-family:Arial,sans-serif;padding:16px}textarea{width:100%;height:120px;padding:8px;border:1px solid #dadce0;border-radius:4px;font-size:13px;box-sizing:border-box}label{display:block;font-size:13px;font-weight:500;margin-bottom:6px}.btn-row{margin-top:16px;text-align:right}.btn-row button{margin-left:8px}</style>' +
    '</head><body><label>Describe how you want the email:</label>' +
    '<textarea id="i" placeholder="e.g. Make it enthusiastic, mention React experience, ask about remote work."></textarea>' +
    '<div class="btn-row"><button onclick="google.script.host.close()">Cancel</button>' +
    '<button class="action" onclick="var i=document.getElementById(\'i\').value;google.script.run.withSuccessHandler(function(){google.script.host.close()}).draftSelectedJob(i||null)">Draft</button></div></body></html>'
  ).setWidth(450).setHeight(220);
  SpreadsheetApp.getUi().showModalDialog(html, '✉️ Custom Email Style');
}
