/**
 * ============================================================
 * JobPilot AI — GmailService.gs
 * Gmail draft creation and management
 * ============================================================
 */

/**
 * Create a Gmail draft for a single job
 * @param {Object} job - Job object with emailSubject and emailDraft
 * @returns {string} Gmail draft ID
 */
function createGmailDraftForJob(job) {
  if (!job.emailSubject || !job.emailDraft) {
    throw new Error('No email draft found for this job. Draft an email first.');
  }

  var recipientEmail = '';  // User fills this in Gmail
  var subject = job.emailSubject;
  var body = job.emailDraft;

  // Replace \n with actual newlines if needed
  body = body.replace(/\\n/g, '\n');

  var draft = GmailApp.createDraft(recipientEmail, subject, body);
  return draft.getId();
}

/**
 * Create Gmail drafts for all jobs with status "Draft Ready"
 * @returns {Object} { created: number, skipped: number }
 */
function createAllGmailDrafts() {
  var jobs = getDraftReadyJobs();
  if (jobs.length === 0) {
    showToast('No draft-ready jobs found. Draft some emails first!', 'ℹ️ Info');
    return { created: 0, skipped: 0 };
  }

  showToast('Creating ' + jobs.length + ' Gmail drafts...', '📧 Creating');
  var created = 0, skipped = 0;

  for (var i = 0; i < jobs.length; i++) {
    try {
      showToast('Creating draft ' + (i + 1) + '/' + jobs.length + ': ' + jobs[i].title, '📧');
      var draftId = createGmailDraftForJob(jobs[i]);

      updateJobRow(jobs[i].row, {
        gmailDraftId: draftId,
        status: STATUS.DRAFT_CREATED
      });
      created++;
    } catch (e) {
      logError('createAllGmailDrafts - ' + jobs[i].title, e);
      skipped++;
    }
  }

  refreshDashboard();
  showToast('Created ' + created + ' Gmail drafts.' + (skipped > 0 ? ' ' + skipped + ' skipped.' : ''), '✅ Done');
  return { created: created, skipped: skipped };
}

/**
 * Create Gmail draft for the currently selected job row
 */
function createDraftForSelectedJob() {
  var sheet = SpreadsheetApp.getActiveSheet();
  if (sheet.getName() !== SHEET_JOBS) {
    showAlert('Select a job row in the Jobs sheet.', '⚠️ Wrong Sheet');
    return;
  }

  var rowNum = SpreadsheetApp.getActiveRange().getRow();
  if (rowNum < 2) {
    showAlert('Select a data row (not the header).', '⚠️ Invalid');
    return;
  }

  var row = sheet.getRange(rowNum, 1, 1, JOBS_HEADERS.length).getValues()[0];
  var job = rowToJobObject_(row, rowNum);

  if (!job.emailDraft) {
    showAlert('No email draft for this job. Draft an email first.', '⚠️ No Draft');
    return;
  }

  var draftId = createGmailDraftForJob(job);
  updateJobRow(rowNum, { gmailDraftId: draftId, status: STATUS.DRAFT_CREATED });
  showToast('Gmail draft created! Check your Gmail Drafts folder.', '✅ Done');
}

/**
 * Open Gmail draft in browser (shows instruction)
 */
function openGmailDrafts() {
  var html = HtmlService.createHtmlOutput(
    '<html><head><base target="_top"><link rel="stylesheet" href="https://ssl.gstatic.com/docs/script/css/add-ons1.css">' +
    '<style>body{font-family:Arial,sans-serif;padding:20px;text-align:center}a{color:#1a73e8;font-size:16px}</style></head>' +
    '<body><p>Your drafts have been created in Gmail!</p>' +
    '<a href="https://mail.google.com/mail/#drafts" target="_blank">📧 Open Gmail Drafts →</a>' +
    '<p style="font-size:12px;color:#666;margin-top:16px">Review each draft, add the recipient email, and send when ready.</p>' +
    '<button onclick="google.script.host.close()" style="margin-top:12px">Close</button></body></html>'
  ).setWidth(350).setHeight(200);
  SpreadsheetApp.getUi().showModalDialog(html, '📧 Gmail Drafts');
}
