/**
 * ============================================================
 * JobPilot AI — Code.gs
 * Main entry point: custom menu, orchestration, sidebar
 * ============================================================
 */

/**
 * Triggered when the spreadsheet is opened — adds the custom menu
 */
function onOpen() {
  var ui = SpreadsheetApp.getUi();

  ui.createMenu('🚀 JobPilot AI')
    .addItem('📄 Parse Resume', 'showResumeDialog')
    .addSeparator()
    .addItem('🔍 Search & Add Jobs', 'showSidebar')
    .addItem('🔗 Add Job from URL', 'showAddJobURLDialog')
    .addSeparator()
    .addItem('🎯 Match All Jobs', 'matchAllUnscored')
    .addItem('🎯 Match Selected Job', 'matchSelectedJob')
    .addSeparator()
    .addItem('✉️ Draft All Emails', 'draftAllUndraftedDefault')
    .addItem('✉️ Draft Selected (Custom Style)', 'showEmailStyleDialog')
    .addSeparator()
    .addItem('📧 Create Gmail Drafts', 'createAllGmailDrafts')
    .addItem('📧 Create Draft for Selected', 'createDraftForSelectedJob')
    .addItem('📧 Open Gmail Drafts', 'openGmailDrafts')
    .addSeparator()
    .addItem('📊 Refresh Dashboard', 'refreshDashboard')
    .addItem('⚙️ Settings', 'showSettingsDialog')
    .addItem('🔧 Initialize Sheets', 'initializeSheets')
    .addToUi();
}

/**
 * Draft all undrafted with default style
 */
function draftAllUndraftedDefault() {
  draftAllUndrafted(null);
}

/**
 * Show the main sidebar
 */
function showSidebar() {
  var config = validateConfig();
  if (!config.valid) {
    showAlert('Please set up your API keys first.\nGo to 🚀 JobPilot AI → ⚙️ Settings', '⚠️ Setup Required');
    return;
  }

  var html = HtmlService.createHtmlOutputFromFile('Sidebar')
    .setTitle('🚀 JobPilot AI');
  SpreadsheetApp.getUi().showSidebar(html);
}

/**
 * Show dialog to add a job from URL
 */
function showAddJobURLDialog() {
  var html = HtmlService.createHtmlOutput(
    '<html><head><base target="_top"><link rel="stylesheet" href="https://ssl.gstatic.com/docs/script/css/add-ons1.css">' +
    '<style>body{font-family:Arial,sans-serif;padding:16px}input{width:100%;padding:8px;border:1px solid #dadce0;border-radius:4px;font-size:13px;box-sizing:border-box}label{display:block;font-size:13px;font-weight:500;margin-bottom:6px}.btn-row{margin-top:16px;text-align:right}.btn-row button{margin-left:8px}.spinner{display:none;text-align:center;padding:10px;font-size:13px}.spinner.on{display:block}.result{display:none;padding:10px;border-radius:6px;margin-top:10px;font-size:13px}.result.ok{display:block;background:#e8f5e9}.result.err{display:block;background:#fce4ec}</style></head><body>' +
    '<label>Paste the job listing URL:</label>' +
    '<input type="url" id="url" placeholder="https://linkedin.com/jobs/...">' +
    '<div class="spinner" id="sp">🤖 Extracting job details with AI...</div>' +
    '<div class="result" id="res"></div>' +
    '<div class="btn-row"><button onclick="google.script.host.close()">Cancel</button>' +
    '<button class="action" id="btn" onclick="go()">Add Job</button></div>' +
    '<script>function go(){var u=document.getElementById("url").value.trim();if(!u){alert("Enter a URL");return}' +
    'document.getElementById("sp").classList.add("on");document.getElementById("btn").disabled=true;' +
    'google.script.run.withSuccessHandler(function(r){document.getElementById("sp").classList.remove("on");' +
    'if(r){var el=document.getElementById("res");el.innerHTML="✅ Added: <b>"+r.title+"</b> at "+r.company;el.className="result ok";' +
    'setTimeout(function(){google.script.host.close()},2000)}else{document.getElementById("res").innerHTML="⚠️ Duplicate URL";' +
    'document.getElementById("res").className="result err";document.getElementById("btn").disabled=false}})' +
    '.withFailureHandler(function(e){document.getElementById("sp").classList.remove("on");document.getElementById("btn").disabled=false;' +
    'document.getElementById("res").innerHTML="❌ "+e.message;document.getElementById("res").className="result err"})' +
    '.addJobFromURL(u)}</script></body></html>'
  ).setWidth(450).setHeight(250);
  SpreadsheetApp.getUi().showModalDialog(html, '🔗 Add Job from URL');
}

/**
 * Run the full pipeline: Match → Draft → Create Gmail Drafts
 */
function runFullPipeline() {
  var config = validateConfig();
  if (!config.valid) {
    showAlert('Please configure your API keys first.', '⚠️ Setup Required');
    return;
  }
  if (!hasResumeParsed()) {
    showAlert('Please parse your resume first.', '⚠️ Resume Required');
    return;
  }

  showToast('Starting full pipeline...', '🚀 Running');

  // Step 1: Match
  var matchResult = matchAllUnscored();
  showToast('Matched ' + matchResult.matched + ' jobs. Now drafting emails...', '🎯 Step 1 Done');

  // Step 2: Draft
  var draftResult = draftAllUndrafted(null);
  showToast('Drafted ' + draftResult.drafted + ' emails. Now creating Gmail drafts...', '✉️ Step 2 Done');

  // Step 3: Gmail
  var gmailResult = createAllGmailDrafts();

  showAlert(
    'Pipeline complete!\n\n' +
    '🎯 Jobs matched: ' + matchResult.matched + '\n' +
    '✉️ Emails drafted: ' + draftResult.drafted + '\n' +
    '📧 Gmail drafts: ' + gmailResult.created + '\n\n' +
    'Open Gmail Drafts to review and send!',
    '🚀 Pipeline Complete'
  );
}

/**
 * Handle sidebar search request
 * @param {Object} params - Search params from sidebar
 * @returns {Object} Search results
 */
function sidebarSearchJobs(params) {
  return searchJobs(params);
}

/**
 * Handle sidebar add job request
 * @param {Object} jobData - Job data from sidebar
 * @returns {number} Row number
 */
function sidebarAddJob(jobData) {
  return addJobManually(jobData);
}

/**
 * Handle sidebar bulk import
 * @param {string} text - Bulk text
 * @returns {Object} Import results
 */
function sidebarBulkImport(text) {
  return addJobsFromBulkText(text);
}

/**
 * Get stats for the sidebar
 * @returns {Object} Current stats
 */
function getSidebarStats() {
  var jobs = getAllJobs();
  var newCount = 0, matchedCount = 0, draftCount = 0, appliedCount = 0;

  jobs.forEach(function(j) {
    if (j.status === STATUS.NEW) newCount++;
    if (j.status === STATUS.MATCHED) matchedCount++;
    if (j.status === STATUS.DRAFT_READY || j.status === STATUS.DRAFT_CREATED) draftCount++;
    if (j.status === STATUS.APPLIED) appliedCount++;
  });

  return {
    total: jobs.length,
    new: newCount,
    matched: matchedCount,
    drafted: draftCount,
    applied: appliedCount
  };
}
