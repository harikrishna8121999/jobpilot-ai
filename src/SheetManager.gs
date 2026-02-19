/**
 * ============================================================
 * JobPilot AI — SheetManager.gs
 * Google Sheets CRUD operations for all data sheets
 * ============================================================
 */

// Sheet names
var SHEET_JOBS = '📋 Jobs';
var SHEET_CONFIG = '⚙️ Config';
var SHEET_DASHBOARD = '📊 Dashboard';
var SHEET_LOGS = '📝 Logs';

// Jobs sheet column headers
var JOBS_HEADERS = [
  'ID', 'Date Found', 'Source', 'Job Title', 'Company', 'Location',
  'Job URL', 'Description', 'Requirements', 'Match Score', 'Match Summary',
  'Status', 'Email Subject', 'Email Draft', 'Gmail Draft ID', 'Notes'
];

// Job statuses
var STATUS = {
  NEW: '🆕 New',
  MATCHED: '🎯 Matched',
  SKIPPED: '⏭️ Skipped',
  DRAFT_READY: '📝 Draft Ready',
  DRAFT_CREATED: '📧 Draft Created',
  APPLIED: '✅ Applied',
  INTERVIEW: '🎤 Interview',
  REJECTED: '❌ Rejected',
  OFFER: '🎉 Offer'
};

/**
 * Initialize all required sheets with headers and formatting
 */
function initializeSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  
  // Create Jobs sheet
  initJobsSheet_(ss);
  
  // Create Config sheet
  initConfigSheet_(ss);
  
  // Create Dashboard sheet
  initDashboardSheet_(ss);
  
  showToast('All sheets initialized successfully!', '✅ Setup Complete');
}

/**
 * Get or create a sheet by name
 * @param {string} sheetName - Name of the sheet
 * @returns {Sheet} The sheet
 */
function getOrCreateSheet(sheetName) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
  }
  return sheet;
}

// ── Jobs Sheet Operations ────────────────────────────────────

/**
 * Add a new job to the Jobs sheet
 * @param {Object} jobData - Job data object
 * @returns {number} Row number of the added job
 */
function addJob(jobData) {
  var sheet = getOrCreateSheet(SHEET_JOBS);
  ensureJobHeaders_(sheet);
  
  // Check for duplicate URLs
  if (jobData.url && isJobURLExists(jobData.url)) {
    Logger.log('Duplicate job URL skipped: ' + jobData.url);
    return -1;
  }
  
  var row = [
    generateId(),
    formatDate(new Date()),
    jobData.source || 'Manual',
    jobData.title || '',
    jobData.company || '',
    jobData.location || '',
    jobData.url || '',
    truncateText(jobData.description, 2000),
    truncateText(jobData.requirements, 2000),
    '', // Match Score
    '', // Match Summary
    STATUS.NEW,
    '', // Email Subject
    '', // Email Draft
    '', // Gmail Draft ID
    jobData.notes || ''
  ];
  
  sheet.appendRow(row);
  return sheet.getLastRow();
}

/**
 * Add multiple jobs in batch
 * @param {Object[]} jobsArray - Array of job data objects
 * @returns {number} Number of jobs added (excluding duplicates)
 */
function addJobsBatch(jobsArray) {
  var added = 0;
  for (var i = 0; i < jobsArray.length; i++) {
    var result = addJob(jobsArray[i]);
    if (result > 0) added++;
  }
  return added;
}

/**
 * Get all jobs from the Jobs sheet
 * @returns {Object[]} Array of job objects
 */
function getAllJobs() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_JOBS);
  if (!sheet || sheet.getLastRow() < 2) return [];
  
  var data = sheet.getRange(2, 1, sheet.getLastRow() - 1, JOBS_HEADERS.length).getValues();
  return data.map(function(row, index) {
    return rowToJobObject_(row, index + 2);
  });
}

/**
 * Get jobs filtered by status
 * @param {string} status - Status to filter by
 * @returns {Object[]} Filtered jobs
 */
function getJobsByStatus(status) {
  return getAllJobs().filter(function(job) {
    return job.status === status;
  });
}

/**
 * Get jobs that need matching (status = New)
 * @returns {Object[]} Unmatched jobs
 */
function getUnmatchedJobs() {
  return getJobsByStatus(STATUS.NEW);
}

/**
 * Get jobs that need email drafts (status = Matched)
 * @returns {Object[]} Jobs needing drafts
 */
function getUndraftedJobs() {
  return getJobsByStatus(STATUS.MATCHED);
}

/**
 * Get jobs with drafts ready to push to Gmail
 * @returns {Object[]} Jobs with ready drafts
 */
function getDraftReadyJobs() {
  return getJobsByStatus(STATUS.DRAFT_READY);
}

/**
 * Update a job row with new data
 * @param {number} rowNumber - Row number in the sheet (1-indexed)
 * @param {Object} updates - Key-value pairs to update
 */
function updateJobRow(rowNumber, updates) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_JOBS);
  if (!sheet) return;
  
  var columnMap = {};
  JOBS_HEADERS.forEach(function(header, index) {
    columnMap[header] = index + 1;
  });
  
  // Map friendly keys to column headers
  var keyToHeader = {
    matchScore: 'Match Score',
    matchSummary: 'Match Summary',
    status: 'Status',
    emailSubject: 'Email Subject',
    emailDraft: 'Email Draft',
    gmailDraftId: 'Gmail Draft ID',
    notes: 'Notes',
    title: 'Job Title',
    company: 'Company',
    location: 'Location',
    url: 'Job URL',
    description: 'Description',
    requirements: 'Requirements',
    source: 'Source'
  };
  
  for (var key in updates) {
    var header = keyToHeader[key] || key;
    var col = columnMap[header];
    if (col) {
      sheet.getRange(rowNumber, col).setValue(updates[key]);
    }
  }
}

/**
 * Check if a job URL already exists
 * @param {string} url - URL to check
 * @returns {boolean} True if URL exists
 */
function isJobURLExists(url) {
  if (!url) return false;
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_JOBS);
  if (!sheet || sheet.getLastRow() < 2) return false;
  
  var urlCol = JOBS_HEADERS.indexOf('Job URL') + 1;
  var urls = sheet.getRange(2, urlCol, sheet.getLastRow() - 1, 1).getValues();
  
  var cleanedInput = cleanURL(url).toLowerCase();
  return urls.some(function(row) {
    return cleanURL(row[0]).toLowerCase() === cleanedInput;
  });
}

// ── Config Sheet Operations ──────────────────────────────────

/**
 * Get a config value by key
 * @param {string} key - Config key
 * @returns {string} Config value
 */
function getConfig(key) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_CONFIG);
  if (!sheet || sheet.getLastRow() < 2) return '';
  
  var data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues();
  for (var i = 0; i < data.length; i++) {
    if (data[i][0] === key) return data[i][1] || '';
  }
  return '';
}

/**
 * Set a config value
 * @param {string} key - Config key
 * @param {string} value - Config value
 */
function setConfig(key, value) {
  var sheet = getOrCreateSheet(SHEET_CONFIG);
  ensureConfigHeaders_(sheet);
  
  var data = sheet.getRange(2, 1, Math.max(sheet.getLastRow() - 1, 1), 2).getValues();
  
  for (var i = 0; i < data.length; i++) {
    if (data[i][0] === key) {
      sheet.getRange(i + 2, 2).setValue(value);
      return;
    }
  }
  
  // Key not found — add new row
  sheet.appendRow([key, value]);
}

/**
 * Get all config as an object
 * @returns {Object} All config key-value pairs
 */
function getAllConfig() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_CONFIG);
  if (!sheet || sheet.getLastRow() < 2) return {};
  
  var data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues();
  var config = {};
  data.forEach(function(row) {
    if (row[0]) config[row[0]] = row[1] || '';
  });
  return config;
}

// ── Dashboard Operations ─────────────────────────────────────

/**
 * Refresh the dashboard with current statistics
 */
function refreshDashboard() {
  var sheet = getOrCreateSheet(SHEET_DASHBOARD);
  sheet.clear();
  
  var jobs = getAllJobs();
  var totalJobs = jobs.length;
  
  // Count by status
  var statusCounts = {};
  Object.values(STATUS).forEach(function(s) { statusCounts[s] = 0; });
  jobs.forEach(function(job) {
    if (statusCounts[job.status] !== undefined) {
      statusCounts[job.status]++;
    }
  });
  
  // Average match score
  var scoredJobs = jobs.filter(function(j) { return j.matchScore > 0; });
  var avgScore = scoredJobs.length > 0
    ? Math.round(scoredJobs.reduce(function(sum, j) { return sum + j.matchScore; }, 0) / scoredJobs.length)
    : 0;
  
  // Top companies
  var companyCounts = {};
  jobs.forEach(function(j) {
    if (j.company) {
      companyCounts[j.company] = (companyCounts[j.company] || 0) + 1;
    }
  });
  
  // Build dashboard
  var data = [
    ['📊 JobPilot AI Dashboard', '', ''],
    ['', '', ''],
    ['📈 Overview', '', ''],
    ['Total Jobs Found', totalJobs, ''],
    ['Average Match Score', avgScore + '%', ''],
    ['', '', ''],
    ['📋 Status Breakdown', '', '']
  ];
  
  Object.keys(statusCounts).forEach(function(status) {
    data.push([status, statusCounts[status], '']);
  });
  
  data.push(['', '', '']);
  data.push(['🏢 Top Companies', 'Jobs', '']);
  
  var sortedCompanies = Object.entries(companyCounts)
    .sort(function(a, b) { return b[1] - a[1]; })
    .slice(0, 10);
  
  sortedCompanies.forEach(function(entry) {
    data.push([entry[0], entry[1], '']);
  });
  
  sheet.getRange(1, 1, data.length, 3).setValues(data);
  
  // Format header
  sheet.getRange(1, 1).setFontSize(16).setFontWeight('bold');
  sheet.getRange(3, 1).setFontSize(12).setFontWeight('bold');
  sheet.getRange(7, 1).setFontSize(12).setFontWeight('bold');
  
  sheet.setColumnWidth(1, 250);
  sheet.setColumnWidth(2, 150);
}

// ── Private Helpers ──────────────────────────────────────────

/**
 * Convert a row array to a job object
 * @private
 */
function rowToJobObject_(row, rowNumber) {
  return {
    row: rowNumber,
    id: row[0],
    dateFound: row[1],
    source: row[2],
    title: row[3],
    company: row[4],
    location: row[5],
    url: row[6],
    description: row[7],
    requirements: row[8],
    matchScore: row[9] ? Number(row[9]) : 0,
    matchSummary: row[10],
    status: row[11],
    emailSubject: row[12],
    emailDraft: row[13],
    gmailDraftId: row[14],
    notes: row[15]
  };
}

/**
 * Ensure Jobs sheet has correct headers
 * @private
 */
function ensureJobHeaders_(sheet) {
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(JOBS_HEADERS);
    sheet.setFrozenRows(1);
    
    // Format header row
    var headerRange = sheet.getRange(1, 1, 1, JOBS_HEADERS.length);
    headerRange.setFontWeight('bold');
    headerRange.setBackground('#4285F4');
    headerRange.setFontColor('#FFFFFF');
    
    // Set column widths
    sheet.setColumnWidth(1, 100);  // ID
    sheet.setColumnWidth(2, 140);  // Date
    sheet.setColumnWidth(3, 100);  // Source
    sheet.setColumnWidth(4, 250);  // Title
    sheet.setColumnWidth(5, 180);  // Company
    sheet.setColumnWidth(6, 140);  // Location
    sheet.setColumnWidth(7, 200);  // URL
    sheet.setColumnWidth(8, 300);  // Description
    sheet.setColumnWidth(9, 300);  // Requirements
    sheet.setColumnWidth(10, 100); // Match Score
    sheet.setColumnWidth(11, 250); // Match Summary
    sheet.setColumnWidth(12, 140); // Status
    sheet.setColumnWidth(13, 250); // Email Subject
    sheet.setColumnWidth(14, 400); // Email Draft
    sheet.setColumnWidth(15, 120); // Gmail Draft ID
    sheet.setColumnWidth(16, 200); // Notes
  }
}

/**
 * Ensure Config sheet has correct headers
 * @private
 */
function ensureConfigHeaders_(sheet) {
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(['Key', 'Value']);
    sheet.setFrozenRows(1);
    
    var headerRange = sheet.getRange(1, 1, 1, 2);
    headerRange.setFontWeight('bold');
    headerRange.setBackground('#34A853');
    headerRange.setFontColor('#FFFFFF');
    
    sheet.setColumnWidth(1, 250);
    sheet.setColumnWidth(2, 500);
  }
}

/**
 * Initialize Jobs sheet
 * @private
 */
function initJobsSheet_(ss) {
  var sheet = ss.getSheetByName(SHEET_JOBS);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_JOBS);
  }
  ensureJobHeaders_(sheet);
  
  // Add data validation for Status column
  var statusList = Object.values(STATUS);
  var statusCol = JOBS_HEADERS.indexOf('Status') + 1;
  var rule = SpreadsheetApp.newDataValidation()
    .requireValueInList(statusList)
    .setAllowInvalid(false)
    .build();
  
  // Apply to 1000 rows
  sheet.getRange(2, statusCol, 1000, 1).setDataValidation(rule);
}

/**
 * Initialize Config sheet with default values
 * @private
 */
function initConfigSheet_(ss) {
  var sheet = ss.getSheetByName(SHEET_CONFIG);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_CONFIG);
  }
  ensureConfigHeaders_(sheet);
  
  // Add default config entries if empty
  if (sheet.getLastRow() <= 1) {
    var defaults = [
      ['GEMINI_API_KEY', ''],
      ['DEFAULT_EMAIL_STYLE', 'casual'],
      ['TARGET_ROLES', ''],
      ['PREFERRED_LOCATIONS', ''],
      ['RESUME_TEXT', ''],
      ['RESUME_SKILLS', ''],
      ['RESUME_SUMMARY', ''],
      ['USER_NAME', ''],
      ['USER_EMAIL', '']
    ];
    
    sheet.getRange(2, 1, defaults.length, 2).setValues(defaults);
    
    // Add notes for guidance
    sheet.getRange(2, 2).setNote('Get from https://aistudio.google.com/apikey');
    sheet.getRange(3, 2).setNote('Options: casual, formal, custom');
    sheet.getRange(4, 2).setNote('Comma-separated, e.g. "Full Stack Developer, Frontend Engineer"');
    sheet.getRange(5, 2).setNote('Comma-separated, e.g. "Remote, Bangalore, San Francisco"');
  }
}

/**
 * Initialize Dashboard sheet
 * @private
 */
function initDashboardSheet_(ss) {
  var sheet = ss.getSheetByName(SHEET_DASHBOARD);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_DASHBOARD);
  }
  refreshDashboard();
}
