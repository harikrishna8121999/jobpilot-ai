/**
 * ============================================================
 * JobPilot AI — JobSearch.gs
 * Job discovery: manual input + AI-powered web search (Gemini)
 * ============================================================
 */

// Supported job boards for search filtering
var JOB_BOARDS = {
  'all': { name: 'All Sites', site: '' },
  'linkedin': { name: 'LinkedIn', site: 'LinkedIn' },
  'indeed': { name: 'Indeed', site: 'Indeed' },
  'glassdoor': { name: 'Glassdoor', site: 'Glassdoor' },
  'naukri': { name: 'Naukri', site: 'Naukri' },
  'wellfound': { name: 'Wellfound (AngelList)', site: 'Wellfound' },
  'remoteok': { name: 'RemoteOK', site: 'RemoteOK' },
  'weworkremotely': { name: 'We Work Remotely', site: 'WeWorkRemotely' }
};

/**
 * Search for jobs using Gemini AI with Google Search Grounding
 * @param {Object} params - Search parameters
 * @param {string} params.query - Search query (job title, skills, etc.)
 * @param {string} params.board - Job board key from JOB_BOARDS
 * @param {string} params.location - Location filter
 * @param {number} params.maxResults - Max results (10-20)
 * @returns {Object} { added: number, total: number, jobs: Object[] }
 */
function searchJobs(params) {
  var apiKey = getGeminiApiKey_();
  if (!apiKey) {
    throw new Error('Gemini API key not configured. Go to JobPilot AI → Settings.');
  }

  var query = params.query || '';
  var board = params.board || 'all';
  var location = params.location || '';
  var maxResults = Math.min(params.maxResults || 15, 25);

  if (!query) {
    throw new Error('Please enter a search query.');
  }

  var boardName = (JOB_BOARDS[board] && JOB_BOARDS[board].site) ? JOB_BOARDS[board].site : '';
  var locationStr = location ? ' in ' + location : '';

  showToast('Searching: ' + query + locationStr, '🔍 Searching');

  var allJobs = [];

  // ══════════════════════════════════════════════════════════════
  // DIRECT SCRAPERS — FREE, no Gemini API quota used
  // Each scraper is independently try/caught so failures are isolated
  // ══════════════════════════════════════════════════════════════

  // ── LinkedIn (existing scraper) ──
  if (!boardName || boardName === 'LinkedIn') {
    showToast('Scraping LinkedIn jobs...', '💼 LinkedIn');
    try {
      var linkedInJobs = scrapeLinkedInJobs_(query, location);
      if (linkedInJobs.length > 0) {
        Logger.log('LinkedIn scrape: found ' + linkedInJobs.length + ' jobs');
        allJobs = allJobs.concat(linkedInJobs);
      }
    } catch (e) {
      Logger.log('LinkedIn scrape error: ' + e.message);
    }
  }

  // ── RemoteOK (public JSON API) ──
  if (!boardName || boardName === 'RemoteOK') {
    showToast('Fetching RemoteOK jobs...', '🌍 RemoteOK');
    try {
      var remoteOKJobs = scrapeRemoteOKJobs_(query);
      if (remoteOKJobs.length > 0) {
        Logger.log('RemoteOK: found ' + remoteOKJobs.length + ' jobs');
        allJobs = allJobs.concat(remoteOKJobs);
      }
    } catch (e) {
      Logger.log('RemoteOK scrape error: ' + e.message);
    }
  }

  // ── We Work Remotely (RSS feed) ──
  if (!boardName || boardName === 'WeWorkRemotely') {
    showToast('Fetching WeWorkRemotely jobs...', '🏠 WWR');
    try {
      var wwrJobs = scrapeWWRJobs_(query);
      if (wwrJobs.length > 0) {
        Logger.log('WeWorkRemotely: found ' + wwrJobs.length + ' jobs');
        allJobs = allJobs.concat(wwrJobs);
      }
    } catch (e) {
      Logger.log('WWR scrape error: ' + e.message);
    }
  }

  // ── Indeed (HTML hidden JSON extraction) ──
  if (!boardName || boardName === 'Indeed') {
    showToast('Fetching Indeed jobs...', '📋 Indeed');
    try {
      var indeedJobs = scrapeIndeedJobs_(query, location);
      if (indeedJobs.length > 0) {
        Logger.log('Indeed: found ' + indeedJobs.length + ' jobs');
        allJobs = allJobs.concat(indeedJobs);
      }
    } catch (e) {
      Logger.log('Indeed scrape error: ' + e.message);
    }
  }

  // ══════════════════════════════════════════════════════════════
  // GEMINI SEARCH — Only if direct scrapers didn't find enough
  // This saves API quota and avoids 429 errors
  // ══════════════════════════════════════════════════════════════
  // Only call Gemini if scrapers didn't find enough AND user didn't pick a board with a direct scraper
  // This prevents 429 errors by avoiding unnecessary API calls
  var needsGemini = allJobs.length < maxResults &&
    (boardName !== 'LinkedIn' && boardName !== 'RemoteOK' && boardName !== 'WeWorkRemotely' && boardName !== 'Indeed');

  if (needsGemini) {
    var geminiTarget = Math.max(maxResults - allJobs.length, 5);
    showToast('Searching career pages & job boards...', '🔍 AI Search');
    try {
      var searchFocus;
      if (boardName) {
        searchFocus = 'Search ' + boardName + ' for these jobs.';
      } else {
        searchFocus = 'Search company career pages (greenhouse.io, lever.co, workday, ashbyhq.com, company websites). Prefer direct employer postings. Skip staffing agencies.';
      }

      var prompt = 'Find ' + geminiTarget + ' REAL, currently open "' + query + '"' + locationStr + ' jobs.\n' +
        searchFocus + '\n' +
        'Return JSON array: [{"title":"...", "company":"...", "location":"...", "url":"DIRECT URL", "description":"brief summary", "source":"source site"}]\n' +
        'Rules: real URLs only (no Google redirects), no fabricated listings. Return ONLY JSON.';

      var response = callGeminiWithSearch(prompt,
        'You find real job openings. Return direct URLs to job pages.',
        { temperature: 0.3, maxTokens: 4096 });

      var geminiJobs = parseJobsFromResponse_(response);
      if (geminiJobs.length > 0) {
        Logger.log('Gemini search: found ' + geminiJobs.length + ' jobs');
        allJobs = allJobs.concat(geminiJobs);
      } else {
        Logger.log('Gemini returned 0 parseable jobs. Raw: ' + (response || '').substring(0, 300));
      }
    } catch (e) {
      Logger.log('Gemini search error: ' + e.message);
      if (allJobs.length === 0) {
        throw new Error('Job search failed: ' + e.message);
      }
    }
  } else if (allJobs.length >= maxResults) {
    Logger.log('Direct scrapers found ' + allJobs.length + ' jobs — skipping Gemini API call (saves quota)');
  }

  if (allJobs.length === 0) {
    throw new Error('No jobs found. Try different keywords or check back later.');
  }

  // ── Resolve redirect URLs and normalize ──
  showToast('Processing ' + allJobs.length + ' jobs...', '⏳ Processing');
  allJobs = allJobs.map(function(job) {
    var jobUrl = job.url ? job.url.trim() : '';
    if (jobUrl.indexOf('vertexaisearch.cloud.google.com') !== -1) {
      try { jobUrl = resolveRedirectURL(jobUrl); } catch (e) { Logger.log('URL resolve failed: ' + e.message); }
    }
    return {
      title: job.title || '',
      company: job.company || '',
      location: job.location || '',
      url: cleanURL(jobUrl),
      description: job.description || '',
      requirements: job.requirements || '',
      source: job.source || 'AI Search'
    };
  });

  // Filter out bad URLs
  allJobs = allJobs.filter(function(job) {
    if (!job.url || !job.title) return false;
    if (job.url.match(/indeed\.com\/(q-|jobs\?q=)/)) return false;
    return true;
  });

  // Deduplicate by URL
  var seenUrls = {};
  allJobs = allJobs.filter(function(job) {
    var key = job.url.replace(/[?#].*$/, '').toLowerCase();
    if (seenUrls[key]) return false;
    seenUrls[key] = true;
    return true;
  });

  var addedCount = addJobsBatch(allJobs);
  showToast('Found ' + allJobs.length + ' jobs, added ' + addedCount + ' new.', '✅ Search Complete');
  return { added: addedCount, total: allJobs.length, jobs: allJobs };
}

/**
 * Scrape LinkedIn public job search pages (no API key needed)
 * LinkedIn's public job search at linkedin.com/jobs/search is accessible without login
 * @private
 * @param {string} query - Job search query
 * @param {string} location - Location filter
 * @returns {Object[]} Array of job objects
 */
function scrapeLinkedInJobs_(query, location) {
  var jobs = [];
  var baseUrl = 'https://www.linkedin.com/jobs/search?keywords=' +
    encodeURIComponent(query) +
    (location ? '&location=' + encodeURIComponent(location) : '') +
    '&f_TPR=r604800'; // Last 7 days

  try {
    var response = UrlFetchApp.fetch(baseUrl, {
      muteHttpExceptions: true,
      followRedirects: true,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml',
        'Accept-Language': 'en-US,en;q=0.9'
      }
    });

    if (response.getResponseCode() !== 200) {
      Logger.log('LinkedIn returned status ' + response.getResponseCode());
      return [];
    }

    var html = response.getContentText();

    // Parse job cards from LinkedIn's public HTML
    // LinkedIn public pages have job cards with links like /jobs/view/XXXXXX
    // Pattern: title in link text, company in subtitle, URL in href
    var jobPattern = /\/jobs\/view\/[^"?]+/g;
    var titlePattern = /<h3[^>]*class="[^"]*base-search-card__title[^"]*"[^>]*>([^<]+)<\/h3>/g;
    var companyPattern = /<h4[^>]*class="[^"]*base-search-card__subtitle[^"]*"[^>]*>[\s\S]*?<a[^>]*>([^<]+)<\/a>/g;
    var locationPattern = /<span[^>]*class="[^"]*job-search-card__location[^"]*"[^>]*>([^<]+)<\/span>/g;

    var urls = [];
    var match;
    while ((match = jobPattern.exec(html)) !== null) {
      var jobUrl = 'https://www.linkedin.com' + match[0].split('"')[0].split('?')[0];
      if (urls.indexOf(jobUrl) === -1) {
        urls.push(jobUrl);
      }
    }

    var titles = [];
    while ((match = titlePattern.exec(html)) !== null) {
      titles.push(match[1].trim());
    }

    var companies = [];
    while ((match = companyPattern.exec(html)) !== null) {
      companies.push(match[1].trim());
    }

    var locations = [];
    while ((match = locationPattern.exec(html)) !== null) {
      locations.push(match[1].trim());
    }

    // Build job objects from parsed data
    var count = Math.min(urls.length, titles.length, 25);
    for (var i = 0; i < count; i++) {
      jobs.push({
        title: titles[i] || '',
        company: companies[i] || '',
        location: locations[i] || location || '',
        url: urls[i],
        description: '',
        source: 'LinkedIn'
      });
    }

    Logger.log('LinkedIn scrape: parsed ' + jobs.length + ' jobs from ' + urls.length + ' URLs, ' + titles.length + ' titles');

  } catch (e) {
    Logger.log('LinkedIn scrape failed: ' + e.message);
  }

  return jobs;
}

/**
 * Scrape RemoteOK jobs via their public JSON API
 * @private
 * @param {string} query - Job search query
 * @returns {Object[]} Array of job objects
 */
function scrapeRemoteOKJobs_(query) {
  var jobs = [];
  var queryTerms = query.toLowerCase().split(/\s+/);

  try {
    var response = UrlFetchApp.fetch('https://remoteok.io/api', {
      muteHttpExceptions: true,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': 'application/json'
      }
    });

    if (response.getResponseCode() !== 200) {
      Logger.log('RemoteOK returned status ' + response.getResponseCode());
      return [];
    }

    var data = JSON.parse(response.getContentText());
    // First element is a metadata/legal notice object, skip it
    if (Array.isArray(data) && data.length > 1) {
      for (var i = 1; i < data.length && jobs.length < 15; i++) {
        var item = data[i];
        if (!item.position || !item.company) continue;

        // Filter by query relevance — ALL search terms must appear in position, tags, or company
        var posLower = (item.position || '').toLowerCase();
        var tagsLower = (item.tags || []).join(' ').toLowerCase();
        var companyLower = (item.company || '').toLowerCase();
        var matchText = posLower + ' ' + tagsLower + ' ' + companyLower;

        var matches = queryTerms.every(function(term) {
          return matchText.indexOf(term) !== -1;
        });

        if (matches) {
          jobs.push({
            title: item.position,
            company: item.company,
            location: item.location || 'Remote',
            url: item.url || ('https://remoteok.io/remote-jobs/' + (item.slug || item.id)),
            description: (item.description || '').substring(0, 200).replace(/<[^>]*>/g, ''),
            source: 'RemoteOK'
          });
        }
      }
    }

    Logger.log('RemoteOK: filtered ' + jobs.length + ' matching jobs from API');
  } catch (e) {
    Logger.log('RemoteOK scrape failed: ' + e.message);
  }

  return jobs;
}

/**
 * Scrape We Work Remotely jobs via their public RSS feed
 * @private
 * @param {string} query - Job search query
 * @returns {Object[]} Array of job objects
 */
function scrapeWWRJobs_(query) {
  var jobs = [];
  var queryTerms = query.toLowerCase().split(/\s+/);

  try {
    var response = UrlFetchApp.fetch('https://weworkremotely.com/remote-jobs.rss', {
      muteHttpExceptions: true,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': 'application/rss+xml,application/xml,text/xml'
      }
    });

    if (response.getResponseCode() !== 200) {
      Logger.log('WWR returned status ' + response.getResponseCode());
      return [];
    }

    var xml = response.getContentText();

    // Parse RSS items using regex (Apps Script XML parsing can be tricky with namespaces)
    var itemPattern = /<item>([\s\S]*?)<\/item>/g;
    var match;

    while ((match = itemPattern.exec(xml)) !== null && jobs.length < 15) {
      var itemXml = match[1];

      var title = extractXmlTag_(itemXml, 'title');
      var link = extractXmlTag_(itemXml, 'link');
      var category = extractXmlTag_(itemXml, 'category');
      var pubDate = extractXmlTag_(itemXml, 'pubDate');

      if (!title || !link) continue;

      // Extract company from title — WWR format is "Company: Job Title"
      var company = '';
      var jobTitle = title;
      var colonIdx = title.indexOf(':');
      if (colonIdx > 0) {
        company = title.substring(0, colonIdx).trim();
        jobTitle = title.substring(colonIdx + 1).trim();
      }

      // Filter by query relevance — ALL search terms must appear
      var matchText = (title + ' ' + (category || '')).toLowerCase();
      var matches = queryTerms.every(function(term) {
        return matchText.indexOf(term) !== -1;
      });

      if (matches) {
        jobs.push({
          title: jobTitle,
          company: company,
          location: 'Remote',
          url: link,
          description: category || '',
          source: 'WeWorkRemotely'
        });
      }
    }

    Logger.log('WWR: filtered ' + jobs.length + ' matching jobs from RSS');
  } catch (e) {
    Logger.log('WWR scrape failed: ' + e.message);
  }

  return jobs;
}

/**
 * Extract text content from an XML tag
 * @private
 */
function extractXmlTag_(xml, tagName) {
  var openTag = '<' + tagName;
  var closeTag = '</' + tagName + '>';
  var startIdx = xml.indexOf(openTag);
  if (startIdx === -1) return '';
  var contentStart = xml.indexOf('>', startIdx);
  if (contentStart === -1) return '';
  contentStart += 1;
  var contentEnd = xml.indexOf(closeTag, contentStart);
  if (contentEnd === -1) return '';
  var content = xml.substring(contentStart, contentEnd).trim();
  if (content.indexOf('<![CDATA[') === 0) {
    content = content.substring(9);
    if (content.length >= 3 && content.substring(content.length - 3) === ']]>') {
      content = content.substring(0, content.length - 3);
    }
  }
  return content.trim();
}

/**
 * Scrape Indeed jobs by extracting hidden JSON from page source
 * Uses the window.mosaic.providerData technique used by professional scrapers
 * @private
 * @param {string} query - Job search query
 * @param {string} location - Location filter
 * @returns {Object[]} Array of job objects
 */
function scrapeIndeedJobs_(query, location) {
  var jobs = [];
  var url = 'https://www.indeed.com/jobs?q=' + encodeURIComponent(query) +
    (location ? '&l=' + encodeURIComponent(location) : '') +
    '&fromage=7'; // Last 7 days

  try {
    var response = UrlFetchApp.fetch(url, {
      muteHttpExceptions: true,
      followRedirects: true,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml',
        'Accept-Language': 'en-US,en;q=0.9'
      }
    });

    if (response.getResponseCode() !== 200) {
      Logger.log('Indeed returned status ' + response.getResponseCode());
      return [];
    }

    var html = response.getContentText();

    // Technique 1: Extract hidden JSON from mosaic provider data
    // This is the same technique used by Apify, ScrapeOps, and other pro scrapers
    var mosaicMatch = html.match(/window\.mosaic\.providerData\["mosaic-provider-jobcards"\]\s*=\s*(\{.+?\});/);
    if (mosaicMatch) {
      try {
        var mosaicData = JSON.parse(mosaicMatch[1]);
        var results = (mosaicData.metaData && mosaicData.metaData.mosaicProviderJobCardsModel &&
          mosaicData.metaData.mosaicProviderJobCardsModel.results) || mosaicData.results || [];

        for (var i = 0; i < results.length && jobs.length < 15; i++) {
          var r = results[i];
          if (!r.title) continue;

          jobs.push({
            title: r.title || '',
            company: r.company || '',
            location: r.formattedLocation || r.location || location || '',
            url: r.link ? 'https://www.indeed.com' + r.link : (r.jobkey ? 'https://www.indeed.com/viewjob?jk=' + r.jobkey : ''),
            description: (r.snippet || '').replace(/<[^>]*>/g, ''),
            source: 'Indeed'
          });
        }
        Logger.log('Indeed: extracted ' + jobs.length + ' jobs from mosaic data');
      } catch (parseErr) {
        Logger.log('Indeed mosaic JSON parse error: ' + parseErr.message);
      }
    }

    // Technique 2: Fallback — parse job cards from HTML if mosaic data not found
    if (jobs.length === 0) {
      var jobCardPattern = /class="job_seen_beacon"[\s\S]*?<a[^>]*href="\/rc\/clk\?jk=([^&"]+)[^>]*>[\s\S]*?<span[^>]*>([^<]+)<\/span>/g;
      var titleMatch;
      while ((titleMatch = jobCardPattern.exec(html)) !== null && jobs.length < 15) {
        jobs.push({
          title: titleMatch[2].trim(),
          company: '',
          location: location || '',
          url: 'https://www.indeed.com/viewjob?jk=' + titleMatch[1],
          description: '',
          source: 'Indeed'
        });
      }
      if (jobs.length > 0) {
        Logger.log('Indeed: extracted ' + jobs.length + ' jobs from HTML fallback');
      }
    }

  } catch (e) {
    Logger.log('Indeed scrape failed: ' + e.message);
  }

  return jobs;
}

/**
 * Parse job listings from a Gemini response (handles various formats)
 * @private
 * @param {string} responseText - Raw response from Gemini
 * @returns {Object[]} Parsed job objects
 */
function parseJobsFromResponse_(responseText) {
  if (!responseText || responseText.trim().length === 0) return [];

  var jobs = safeParseJSON(responseText.trim());

  if (!jobs || !Array.isArray(jobs)) {
    var jsonMatch = responseText.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (jsonMatch) jobs = safeParseJSON(jsonMatch[1].trim());
  }

  if (!jobs || !Array.isArray(jobs)) {
    var arrayMatch = responseText.match(/\[[\s\S]*\]/);
    if (arrayMatch) jobs = safeParseJSON(arrayMatch[0]);
  }

  if (!jobs || !Array.isArray(jobs)) {
    var obj = safeParseJSON(responseText.trim());
    if (obj && obj.jobs && Array.isArray(obj.jobs)) jobs = obj.jobs;
  }

  return (jobs && Array.isArray(jobs)) ? jobs : [];
}

/**
 * Add a job from a URL — fetches the page and uses Gemini to extract details
 * Falls back to Gemini Search Grounding for login-gated sites (LinkedIn, Naukri, etc.)
 * @param {string} url - Job listing URL
 * @returns {Object} Extracted job data
 */
function addJobFromURL(url) {
  if (!url || !isValidURL(url)) {
    throw new Error('Please enter a valid URL.');
  }

  if (isJobURLExists(url)) {
    showToast('This job URL already exists in your tracker.', '⚠️ Duplicate');
    return null;
  }

  showToast('Fetching job details from URL...', '🔗 Loading');

  try {
    var cleanedHtml = '';
    var usedSearchGrounding = false;

    // Try fetching the page directly first
    try {
      var response = UrlFetchApp.fetch(url, {
        muteHttpExceptions: true,
        followRedirects: true,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        }
      });

      var html = response.getContentText();
      cleanedHtml = stripHtml(html);
      cleanedHtml = truncateText(cleanedHtml, 8000);
    } catch (fetchErr) {
      Logger.log('Fetch failed for ' + url + ': ' + fetchErr.message);
    }

    var jobData;

    // If page content is too small (login wall / blocked), use Gemini Search Grounding
    if (!cleanedHtml || cleanedHtml.trim().length < 200) {
      showToast('Site requires login. Using AI to look up job details...', '🤖 AI Lookup');
      usedSearchGrounding = true;

      var searchPrompt = 'Look up this job listing URL and extract the job details:\n\n' +
        'URL: ' + url + '\n\n' +
        'Search the web for information about this specific job posting. ' +
        'Return a JSON object with:\n' +
        '{\n' +
        '  "title": "Exact job title",\n' +
        '  "company": "Company name",\n' +
        '  "location": "Job location",\n' +
        '  "description": "Job description (3-5 sentences)",\n' +
        '  "requirements": "Key requirements and qualifications",\n' +
        '  "salary": "Salary range if available"\n' +
        '}\n\nReturn ONLY valid JSON.';

      var searchResponse = callGeminiWithSearch(searchPrompt,
        'You are a job listing researcher. Find real information about the given job URL. Return only factual data you find.',
        { temperature: 0.2, maxTokens: 4096 });

      // Parse the response
      var jsonStr = searchResponse;
      var jsonMatch = searchResponse.match(/```(?:json)?\s*([\s\S]*?)```/);
      if (jsonMatch) jsonStr = jsonMatch[1].trim();

      var objMatch = jsonStr.match(/\{[\s\S]*\}/);
      if (objMatch) jsonStr = objMatch[0];

      jobData = safeParseJSON(jsonStr);
      if (!jobData || typeof jobData !== 'object') {
        throw new Error('Could not find details for this job. Try the Bulk Import tab — copy the job text from the page and paste it there.');
      }
    } else {
      // Normal flow — parse fetched HTML
      var systemInstruction = 'You are a job listing parser. Extract structured job information from webpage content. Always return valid JSON.';

      var prompt = 'Extract job details from this webpage content:\n\n' +
        'URL: ' + url + '\n' +
        'Content:\n"""\n' + cleanedHtml + '\n"""\n\n' +
        'Return JSON:\n' +
        '{\n' +
        '  "title": "Job title",\n' +
        '  "company": "Company name",\n' +
        '  "location": "Job location",\n' +
        '  "description": "Brief job description (2-3 sentences)",\n' +
        '  "requirements": "Key requirements and qualifications",\n' +
        '  "salary": "Salary range if mentioned"\n' +
        '}';

      jobData = callGeminiJSON(prompt, systemInstruction);
    }

    jobData.url = cleanURL(url);
    jobData.source = extractDomain(url);

    var rowNum = addJob(jobData);
    if (rowNum > 0) {
      showToast('Added: ' + jobData.title + ' at ' + jobData.company, '✅ Job Added');
    }

    return jobData;

  } catch (e) {
    logError('addJobFromURL', e);
    throw new Error('Failed to extract job from URL: ' + e.message);
  }
}

/**
 * Add a job from manually entered details
 * @param {Object} jobData - Job details
 * @returns {number} Row number
 */
function addJobManually(jobData) {
  jobData.source = jobData.source || 'Manual';
  var rowNum = addJob(jobData);
  if (rowNum > 0) {
    showToast('Job added: ' + (jobData.title || 'Untitled'), '✅ Added');
  }
  return rowNum;
}

/**
 * Parse bulk text containing multiple job descriptions
 * @param {string} text - Text with multiple job listings
 * @returns {Object} { added: number, jobs: Object[] }
 */
function addJobsFromBulkText(text) {
  if (!text || text.trim().length < 50) {
    throw new Error('Please paste some job listings.');
  }

  showToast('Parsing job listings...', '🤖 AI Working');

  var systemInstruction = 'You are a job listing parser. Parse multiple job listings from text and return structured data. Always return valid JSON.';

  var prompt = 'Parse ALL job listings from this text and return as a JSON array:\n\n' +
    'Text:\n"""\n' + truncateText(text, 10000) + '\n"""\n\n' +
    'Return JSON array:\n' +
    '[\n' +
    '  {\n' +
    '    "title": "Job title",\n' +
    '    "company": "Company name",\n' +
    '    "location": "Location",\n' +
    '    "url": "URL if found",\n' +
    '    "description": "Brief description",\n' +
    '    "requirements": "Key requirements"\n' +
    '  }\n' +
    ']';

  var jobs = callGeminiJSON(prompt, systemInstruction);
  if (!Array.isArray(jobs)) {
    jobs = jobs.jobs || [jobs];
  }

  jobs.forEach(function(job) {
    job.source = 'Bulk Import';
    if (job.url) job.url = cleanURL(job.url);
  });

  var addedCount = addJobsBatch(jobs);
  showToast('Parsed ' + jobs.length + ' jobs, added ' + addedCount + ' new.', '✅ Import Complete');

  return { added: addedCount, jobs: jobs };
}

/**
 * Search jobs based on resume profile
 * @param {string} board - Job board key
 * @returns {Object} Search results
 */
function searchJobsFromResume(board) {
  var profile = getResumeProfile();

  if (!profile.resumeText && !profile.skills) {
    throw new Error('Please parse your resume first. Go to JobPilot AI → Parse Resume.');
  }

  var targetRoles = profile.targetRoles || '';
  var locations = profile.locations || '';
  var skills = profile.skills || '';

  // Build a smart search query from resume data
  var queryParts = [];
  if (targetRoles) {
    queryParts.push(targetRoles.split(',')[0].trim()); // Use first target role
  }
  if (skills) {
    try {
      var skillsObj = JSON.parse(skills);
      var topSkills = (skillsObj.languages || []).concat(skillsObj.frameworks || []).slice(0, 3);
      if (topSkills.length > 0) {
        queryParts.push(topSkills.join(' OR '));
      }
    } catch (e) {
      // Skills not JSON, use as-is
      queryParts.push(skills.split(',').slice(0, 3).join(' '));
    }
  }

  var query = queryParts.join(' ') + ' jobs hiring';
  var location = locations ? locations.split(',')[0].trim() : '';

  return searchJobs({
    query: query,
    board: board || 'all',
    location: location,
    maxResults: 20
  });
}

/**
 * Get available job boards for the UI
 * @returns {Object[]} Array of { key, name }
 */
function getAvailableBoards() {
  return Object.keys(JOB_BOARDS).map(function(key) {
    return { key: key, name: JOB_BOARDS[key].name };
  });
}


