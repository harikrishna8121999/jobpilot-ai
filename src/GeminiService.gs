/**
 * ============================================================
 * JobPilot AI — GeminiService.gs
 * Wrapper for Google's Gemini API via REST
 * ============================================================
 */

var GEMINI_MODEL = 'gemini-2.0-flash';
var GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models/';
var MAX_RETRIES = 3;
var RETRY_DELAY_MS = 2000;

/**
 * Call Gemini API with a text prompt
 * @param {string} prompt - The user prompt
 * @param {string} systemInstruction - Optional system instruction
 * @param {Object} options - Optional configuration overrides
 * @returns {string} Generated text response
 */
function callGemini(prompt, systemInstruction, options) {
  var apiKey = getGeminiApiKey_();
  if (!apiKey) {
    throw new Error('Gemini API key not configured. Go to JobPilot AI → Settings to add your API key.');
  }

  options = options || {};
  var model = options.model || GEMINI_MODEL;
  var temperature = options.temperature !== undefined ? options.temperature : 0.7;
  var maxTokens = options.maxTokens || 8192;

  var url = GEMINI_BASE_URL + model + ':generateContent?key=' + apiKey;

  var requestBody = {
    contents: [{
      parts: [{ text: prompt }]
    }],
    generationConfig: {
      temperature: temperature,
      maxOutputTokens: maxTokens
    }
  };

  // Add system instruction if provided
  if (systemInstruction) {
    requestBody.systemInstruction = {
      parts: [{ text: systemInstruction }]
    };
  }

  // Add tools (e.g., google_search for Search Grounding)
  if (options.tools) {
    requestBody.tools = options.tools;
  }

  // Add JSON response format if requested
  if (options.jsonMode) {
    requestBody.generationConfig.responseMimeType = 'application/json';
    if (options.responseSchema) {
      requestBody.generationConfig.responseSchema = options.responseSchema;
    }
  }

  var response = fetchWithRetry_(url, requestBody);
  return extractTextFromResponse_(response);
}

/**
 * Call Gemini API with Google Search grounding enabled
 * Uses Gemini's built-in web search to find real-time information
 * @param {string} prompt - The user prompt
 * @param {string} systemInstruction - Optional system instruction
 * @param {Object} extraOptions - Optional additional config overrides
 * @returns {string} Generated text response (grounded with web search)
 */
function callGeminiWithSearch(prompt, systemInstruction, extraOptions) {
  var options = extraOptions || {};
  options.tools = [{ google_search: {} }];
  return callGemini(prompt, systemInstruction, options);
}

/**
 * Call Gemini API and parse response as JSON
 * @param {string} prompt - The user prompt
 * @param {string} systemInstruction - Optional system instruction
 * @param {Object} responseSchema - Optional JSON schema for structured output
 * @returns {Object} Parsed JSON response
 */
function callGeminiJSON(prompt, systemInstruction, responseSchema) {
  var options = {
    jsonMode: true,
    temperature: 0.3, // Lower temperature for structured output
    responseSchema: responseSchema || undefined
  };

  var responseText = callGemini(prompt, systemInstruction, options);
  var parsed = safeParseJSON(responseText);

  if (!parsed) {
    throw new Error('Failed to parse Gemini response as JSON. Response: ' + truncateText(responseText, 200));
  }

  return parsed;
}

/**
 * Call Gemini with file content (e.g., resume PDF)
 * @param {string} prompt - The user prompt
 * @param {string} mimeType - MIME type of the file
 * @param {Blob} fileBlob - File content as blob
 * @param {string} systemInstruction - Optional system instruction
 * @returns {string} Generated text response
 */
function callGeminiWithFile(prompt, mimeType, fileBlob, systemInstruction) {
  var apiKey = getGeminiApiKey_();
  if (!apiKey) {
    throw new Error('Gemini API key not configured.');
  }

  var url = GEMINI_BASE_URL + GEMINI_MODEL + ':generateContent?key=' + apiKey;
  var base64Data = Utilities.base64Encode(fileBlob.getBytes());

  var requestBody = {
    contents: [{
      parts: [
        {
          inlineData: {
            mimeType: mimeType,
            data: base64Data
          }
        },
        { text: prompt }
      ]
    }],
    generationConfig: {
      temperature: 0.3,
      maxOutputTokens: 8192,
      responseMimeType: 'application/json'
    }
  };

  if (systemInstruction) {
    requestBody.systemInstruction = {
      parts: [{ text: systemInstruction }]
    };
  }

  var response = fetchWithRetry_(url, requestBody);
  return extractTextFromResponse_(response);
}

// ── Private Helpers ──────────────────────────────────────────

/**
 * Get Gemini API key from config
 * @private
 * @returns {string} API key
 */
function getGeminiApiKey_() {
  // Try Script Properties first (more secure)
  var key = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  if (key) return key;

  // Fall back to Config sheet
  try {
    return getConfig('GEMINI_API_KEY');
  } catch (e) {
    return null;
  }
}

/**
 * Make API request with exponential backoff retry
 * @private
 * @param {string} url - API URL
 * @param {Object} body - Request body
 * @returns {Object} Parsed response
 */
function fetchWithRetry_(url, body) {
  var lastError = null;

  for (var attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      var response = UrlFetchApp.fetch(url, {
        method: 'post',
        contentType: 'application/json',
        payload: JSON.stringify(body),
        muteHttpExceptions: true
      });

      var statusCode = response.getResponseCode();
      var responseText = response.getContentText();

      if (statusCode === 200) {
        return JSON.parse(responseText);
      }

      // Rate limit — retry
      if (statusCode === 429) {
        Logger.log('Rate limited (attempt ' + attempt + '/' + MAX_RETRIES + '). Waiting...');
        lastError = new Error('Rate limited: ' + responseText);
        sleep(RETRY_DELAY_MS * attempt);
        continue;
      }

      // Server error — retry
      if (statusCode >= 500) {
        Logger.log('Server error ' + statusCode + ' (attempt ' + attempt + '/' + MAX_RETRIES + ')');
        lastError = new Error('Server error ' + statusCode + ': ' + responseText);
        sleep(RETRY_DELAY_MS * attempt);
        continue;
      }

      // Client error — don't retry
      var errorData = safeParseJSON(responseText, {});
      var errorMsg = errorData.error ? errorData.error.message : responseText;
      throw new Error('Gemini API error (' + statusCode + '): ' + errorMsg);

    } catch (e) {
      if (e.message && e.message.indexOf('Gemini API error') === 0) {
        throw e; // Don't retry client errors
      }
      lastError = e;
      if (attempt < MAX_RETRIES) {
        sleep(RETRY_DELAY_MS * attempt);
      }
    }
  }

  throw lastError || new Error('Gemini API request failed after ' + MAX_RETRIES + ' attempts');
}

/**
 * Extract text from Gemini API response
 * Handles Search Grounding responses which may have multiple parts (text + grounding metadata)
 * @private
 * @param {Object} response - Parsed API response
 * @returns {string} Extracted text
 */
function extractTextFromResponse_(response) {
  try {
    if (response.candidates && response.candidates.length > 0) {
      var candidate = response.candidates[0];
      if (candidate.content && candidate.content.parts && candidate.content.parts.length > 0) {
        // Collect text from ALL parts (Search Grounding responses have multiple parts)
        var textParts = [];
        for (var i = 0; i < candidate.content.parts.length; i++) {
          if (candidate.content.parts[i].text) {
            textParts.push(candidate.content.parts[i].text);
          }
        }
        if (textParts.length > 0) {
          return textParts.join('\n');
        }
      }
    }

    // Check for blocked content
    if (response.promptFeedback && response.promptFeedback.blockReason) {
      throw new Error('Content blocked by Gemini: ' + response.promptFeedback.blockReason);
    }

    Logger.log('Unexpected Gemini response: ' + JSON.stringify(response).substring(0, 500));
    throw new Error('Unexpected Gemini response structure');
  } catch (e) {
    logError('extractTextFromResponse_', e);
    throw e;
  }
}
