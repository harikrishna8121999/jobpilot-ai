/**
 * ============================================================
 * JobPilot AI — Utils.gs
 * Utility functions used across all modules
 * ============================================================
 */

/**
 * Shows a toast notification in the spreadsheet
 * @param {string} message - Message to display
 * @param {string} title - Toast title
 * @param {number} duration - Duration in seconds (default 5)
 */
function showToast(message, title, duration) {
  title = title || '🚀 JobPilot AI';
  duration = duration || 5;
  SpreadsheetApp.getActiveSpreadsheet().toast(message, title, duration);
}

/**
 * Shows an alert dialog
 * @param {string} message - Alert message
 * @param {string} title - Alert title
 */
function showAlert(message, title) {
  title = title || '🚀 JobPilot AI';
  SpreadsheetApp.getUi().alert(title, message, SpreadsheetApp.getUi().ButtonSet.OK);
}

/**
 * Format date to readable string
 * @param {Date} date - Date object
 * @returns {string} Formatted date string
 */
function formatDate(date) {
  date = date || new Date();
  return Utilities.formatDate(date, Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm');
}

/**
 * Format date as short date only
 * @param {Date} date - Date object
 * @returns {string} Formatted date string
 */
function formatDateShort(date) {
  date = date || new Date();
  return Utilities.formatDate(date, Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

/**
 * Clean and normalize a URL
 * @param {string} url - URL to clean
 * @returns {string} Cleaned URL
 */
function cleanURL(url) {
  if (!url) return '';
  url = url.trim();
  // Remove common tracking parameters
  var trackingParams = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid', 'gclid'];
  trackingParams.forEach(function(param) {
    url = url.replace(new RegExp('[?&]' + param + '=[^&]*', 'gi'), '');
  });
  // Clean up leftover ? or & at the end
  url = url.replace(/[?&]$/, '');
  return url;
}

/**
 * Resolve a redirect URL to its final destination
 * Handles Gemini Search Grounding redirect URLs (vertexaisearch.cloud.google.com)
 * @param {string} url - URL that might be a redirect
 * @returns {string} The resolved real URL, or original if resolution fails
 */
function resolveRedirectURL(url) {
  if (!url) return '';
  // Only resolve vertexaisearch redirect URLs
  if (url.indexOf('vertexaisearch.cloud.google.com') === -1) {
    return url;
  }
  try {
    var response = UrlFetchApp.fetch(url, {
      followRedirects: false,
      muteHttpExceptions: true
    });
    var headers = response.getAllHeaders();
    var location = headers['Location'] || headers['location'];
    if (location) {
      return location;
    }
    // If no redirect header, try following fully
    var fullResponse = UrlFetchApp.fetch(url, {
      followRedirects: true,
      muteHttpExceptions: true
    });
    var finalUrl = fullResponse.getHeaders()['X-Final-Url'] || url;
    return finalUrl;
  } catch (e) {
    Logger.log('Failed to resolve redirect URL: ' + url + ' - ' + e.message);
    return url;
  }
}

/**
 * Truncate text to a maximum length with ellipsis
 * @param {string} text - Text to truncate
 * @param {number} maxLen - Maximum length (default 500)
 * @returns {string} Truncated text
 */
function truncateText(text, maxLen) {
  maxLen = maxLen || 500;
  if (!text) return '';
  if (text.length <= maxLen) return text;
  return text.substring(0, maxLen - 3) + '...';
}

/**
 * Extract domain from URL
 * @param {string} url - URL to extract domain from
 * @returns {string} Domain name
 */
function extractDomain(url) {
  if (!url) return '';
  try {
    var matches = url.match(/^https?:\/\/([^/?#]+)(?:[/?#]|$)/i);
    return matches ? matches[1].replace('www.', '') : '';
  } catch (e) {
    return '';
  }
}

/**
 * Generate a unique ID
 * @returns {string} UUID-like string
 */
function generateId() {
  return Utilities.getUuid();
}

/**
 * Log an error to the hidden Logs sheet
 * @param {string} context - Where the error occurred
 * @param {Error|string} error - The error object or message
 */
function logError(context, error) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var logSheet = ss.getSheetByName('📝 Logs');
    
    if (!logSheet) {
      logSheet = ss.insertSheet('📝 Logs');
      logSheet.appendRow(['Timestamp', 'Context', 'Error Message', 'Stack Trace']);
      logSheet.setFrozenRows(1);
      logSheet.hideSheet();
    }
    
    var errorMsg = typeof error === 'string' ? error : error.message || String(error);
    var stackTrace = error && error.stack ? error.stack : '';
    
    logSheet.appendRow([
      formatDate(new Date()),
      context,
      errorMsg,
      stackTrace
    ]);
    
    // Keep only last 200 log entries
    var lastRow = logSheet.getLastRow();
    if (lastRow > 201) {
      logSheet.deleteRows(2, lastRow - 201);
    }
  } catch (e) {
    // Last resort - log to Apps Script logger
    Logger.log('Error in logError: ' + e.message);
    Logger.log('Original error [' + context + ']: ' + error);
  }
}

/**
 * Safely parse JSON with error handling
 * @param {string} jsonString - JSON string to parse
 * @param {*} defaultValue - Default value if parsing fails
 * @returns {*} Parsed object or default value
 */
function safeParseJSON(jsonString, defaultValue) {
  defaultValue = defaultValue || null;
  if (!jsonString) return defaultValue;
  try {
    // Clean potential markdown code block wrappers
    var cleaned = jsonString.trim();
    if (cleaned.startsWith('```json')) {
      cleaned = cleaned.replace(/^```json\s*/, '').replace(/\s*```$/, '');
    } else if (cleaned.startsWith('```')) {
      cleaned = cleaned.replace(/^```\s*/, '').replace(/\s*```$/, '');
    }
    return JSON.parse(cleaned);
  } catch (e) {
    logError('safeParseJSON', e);
    return defaultValue;
  }
}

/**
 * Sleep for specified milliseconds
 * @param {number} ms - Milliseconds to sleep
 */
function sleep(ms) {
  Utilities.sleep(ms);
}

/**
 * Strip HTML tags from text
 * @param {string} html - HTML string
 * @returns {string} Plain text
 */
function stripHtml(html) {
  if (!html) return '';
  return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Check if a string is a valid URL
 * @param {string} str - String to check
 * @returns {boolean} True if valid URL
 */
function isValidURL(str) {
  if (!str) return false;
  var pattern = /^https?:\/\/[a-zA-Z0-9][-a-zA-Z0-9]*(\.[a-zA-Z0-9][-a-zA-Z0-9]*)+/;
  return pattern.test(str.trim());
}

/**
 * Batch an array into chunks
 * @param {Array} array - Array to batch
 * @param {number} size - Batch size
 * @returns {Array[]} Array of batches
 */
function batchArray(array, size) {
  var batches = [];
  for (var i = 0; i < array.length; i += size) {
    batches.push(array.slice(i, i + size));
  }
  return batches;
}
