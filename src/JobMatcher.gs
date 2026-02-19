/**
 * ============================================================
 * JobPilot AI — JobMatcher.gs
 * AI-powered job-resume matching and scoring
 * ============================================================
 */

/**
 * Match a single job against the resume profile
 * @param {Object} job - Job object from the sheet
 * @returns {Object} Match result { score, summary, skillsMatch, experienceMatch }
 */
function matchJob(job) {
  var profile = getResumeProfile();

  if (!profile.resumeText && !profile.skills) {
    throw new Error('No resume data found. Please parse your resume first.');
  }

  var systemInstruction = 'You are an expert job recruiter and career advisor. ' +
    'Evaluate how well a candidate matches a job posting. ' +
    'Be realistic and honest in your scoring. Always return valid JSON.';

  var prompt = 'Evaluate how well this candidate matches this job.\n\n' +
    '=== CANDIDATE PROFILE ===\n' +
    'Name: ' + (profile.name || 'N/A') + '\n' +
    'Summary: ' + (profile.summary || 'N/A') + '\n' +
    'Skills: ' + (profile.skills || 'N/A') + '\n' +
    'Target Roles: ' + (profile.targetRoles || 'N/A') + '\n' +
    'Resume:\n' + truncateText(profile.resumeText, 3000) + '\n\n' +
    '=== JOB POSTING ===\n' +
    'Title: ' + (job.title || 'N/A') + '\n' +
    'Company: ' + (job.company || 'N/A') + '\n' +
    'Location: ' + (job.location || 'N/A') + '\n' +
    'Description: ' + (job.description || 'N/A') + '\n' +
    'Requirements: ' + (job.requirements || 'N/A') + '\n\n' +
    'Return JSON:\n' +
    '{\n' +
    '  "overallScore": 75,  // 0-100 match percentage\n' +
    '  "summary": "2-3 sentence explanation of the match quality",\n' +
    '  "matchingSkills": ["skill1", "skill2"],\n' +
    '  "missingSkills": ["skill3", "skill4"],\n' +
    '  "experienceMatch": "Good|Partial|Weak — brief explanation",\n' +
    '  "recommendation": "Strong Apply|Apply|Maybe|Skip — brief reason"\n' +
    '}';

  var result = callGeminiJSON(prompt, systemInstruction);
  return result;
}

/**
 * Match all unscored jobs in batch
 * @returns {Object} { matched: number, skipped: number }
 */
function matchAllUnscored() {
  var config = validateConfig();
  if (!config.valid) {
    showAlert('Please configure your Gemini API key first.\nGo to JobPilot AI → Settings.', '⚠️ Setup Required');
    return { matched: 0, skipped: 0 };
  }

  if (!hasResumeParsed()) {
    showAlert('Please parse your resume first.\nGo to JobPilot AI → Parse Resume.', '⚠️ Resume Required');
    return { matched: 0, skipped: 0 };
  }

  var jobs = getUnmatchedJobs();
  if (jobs.length === 0) {
    showToast('No unmatched jobs found. Add some jobs first!', 'ℹ️ Info');
    return { matched: 0, skipped: 0 };
  }

  showToast('Matching ' + jobs.length + ' jobs against your resume...', '🎯 Matching');

  var matched = 0;
  var skipped = 0;

  for (var i = 0; i < jobs.length; i++) {
    var job = jobs[i];

    try {
      showToast('Matching job ' + (i + 1) + '/' + jobs.length + ': ' + job.title, '🎯 Matching');

      var result = matchJob(job);

      updateJobRow(job.row, {
        matchScore: result.overallScore || 0,
        matchSummary: buildMatchSummary_(result),
        status: STATUS.MATCHED
      });

      matched++;

      // Rate limit: wait between API calls
      if (i < jobs.length - 1) sleep(1500);

    } catch (e) {
      logError('matchAllUnscored - Job: ' + job.title, e);
      skipped++;
      updateJobRow(job.row, {
        notes: 'Match error: ' + e.message
      });
    }
  }

  // Refresh dashboard after matching
  refreshDashboard();

  showToast('Matched ' + matched + ' jobs. ' + (skipped > 0 ? skipped + ' skipped due to errors.' : ''), '✅ Matching Complete');

  return { matched: matched, skipped: skipped };
}

/**
 * Re-match a specific job (e.g., after resume update)
 * @param {number} rowNumber - Row number in the sheet
 * @returns {Object} Match result
 */
function rematchJob(rowNumber) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_JOBS);
  if (!sheet) throw new Error('Jobs sheet not found.');

  var row = sheet.getRange(rowNumber, 1, 1, JOBS_HEADERS.length).getValues()[0];
  var job = rowToJobObject_(row, rowNumber);

  showToast('Re-matching: ' + job.title, '🎯 Matching');

  var result = matchJob(job);

  updateJobRow(rowNumber, {
    matchScore: result.overallScore || 0,
    matchSummary: buildMatchSummary_(result),
    status: STATUS.MATCHED
  });

  showToast('Match score: ' + result.overallScore + '%', '✅ Done');
  return result;
}

/**
 * Match only the currently selected row
 */
function matchSelectedJob() {
  var sheet = SpreadsheetApp.getActiveSheet();
  if (sheet.getName() !== SHEET_JOBS) {
    showAlert('Please select a job row in the Jobs sheet.', '⚠️ Wrong Sheet');
    return;
  }

  var row = SpreadsheetApp.getActiveRange().getRow();
  if (row < 2) {
    showAlert('Please select a data row (not the header).', '⚠️ Invalid Selection');
    return;
  }

  rematchJob(row);
}

// ── Private Helpers ──────────────────────────────────────────

/**
 * Build a human-readable match summary string
 * @private
 * @param {Object} result - Match result from Gemini
 * @returns {string} Formatted summary
 */
function buildMatchSummary_(result) {
  var parts = [];

  if (result.recommendation) {
    parts.push('📋 ' + result.recommendation);
  }

  if (result.summary) {
    parts.push(result.summary);
  }

  if (result.matchingSkills && result.matchingSkills.length > 0) {
    parts.push('✅ Skills: ' + result.matchingSkills.join(', '));
  }

  if (result.missingSkills && result.missingSkills.length > 0) {
    parts.push('❌ Missing: ' + result.missingSkills.join(', '));
  }

  if (result.experienceMatch) {
    parts.push('📊 Exp: ' + result.experienceMatch);
  }

  return parts.join('\n');
}
