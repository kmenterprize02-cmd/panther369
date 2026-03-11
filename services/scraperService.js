const axios = require('axios');

// ============================================
// SCRAPER SERVICE - Panther369
// ZenRows API Integration for Competitor Scraping
// With 5-minute caching mechanism
// ============================================

const ZENROWS_API_KEY = process.env.ZENROWS_API_KEY;
const ZENROWS_BASE_URL = 'https://api.zenrows.com/v1/';

// In-memory cache (use Redis in production)
const cache = new Map();
const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes in milliseconds

// ============================================
// CACHE UTILITIES
// ============================================

/**
 * Generate cache key
 * @param {string} type - Cache type
 * @param {string} identifier - Unique identifier
 * @returns {string} Cache key
 */
const generateCacheKey = (type, identifier = '') => {
  return `zenrows:${type}:${identifier}`;
};

/**
 * Get cached data
 * @param {string} key - Cache key
 * @returns {Object|null} Cached data or null
 */
const getCachedData = (key) => {
  const cached = cache.get(key);
  
  if (!cached) return null;
  
  // Check if cache is expired
  if (Date.now() > cached.expiry) {
    cache.delete(key);
    return null;
  }
  
  return cached.data;
};

/**
 * Set cached data
 * @param {string} key - Cache key
 * @param {Object} data - Data to cache
 * @param {number} duration - Cache duration in ms
 */
const setCachedData = (key, data, duration = CACHE_DURATION) => {
  cache.set(key, {
    data,
    expiry: Date.now() + duration
  });
};

/**
 * Clear expired cache entries
 */
const clearExpiredCache = () => {
  const now = Date.now();
  for (const [key, value] of cache.entries()) {
    if (now > value.expiry) {
      cache.delete(key);
    }
  }
};

// Run cache cleanup every 10 minutes
setInterval(clearExpiredCache, 10 * 60 * 1000);

// ============================================
// ZENROWS SCRAPING
// ============================================

/**
 * Scrape URL using ZenRows
 * @param {string} url - URL to scrape
 * @param {Object} options - Scraping options
 * @returns {Promise<Object>} Scraped data
 */
const scrapeUrl = async (url, options = {}) => {
  try {
    const {
      jsRender = true,
      premiumProxy = true,
      waitFor = 2000,
      screenshot = false
    } = options;
    
    const params = new URLSearchParams({
      url: url,
      apikey: ZENROWS_API_KEY,
      js_render: jsRender ? 'true' : 'false',
      premium_proxy: premiumProxy ? 'true' : 'false'
    });
    
    if (waitFor) params.append('wait_for', waitFor);
    if (screenshot) params.append('screenshot', 'true');
    
    const response = await axios.get(`${ZENROWS_BASE_URL}?${params.toString()}`, {
      timeout: 30000,
      responseType: screenshot ? 'arraybuffer' : 'text'
    });
    
    return {
      success: true,
      data: response.data,
      url: url
    };
  } catch (error) {
    console.error('ZenRows scraping error:', error.message);
    throw new Error(`Failed to scrape URL: ${error.message}`);
  }
};

// ============================================
// COMPETITOR SCRAPING - LOTUSBET365
// ============================================

/**
 * Scrape LotusBet365 odds
 * @returns {Promise<Object>} Scraped odds data
 */
const scrapeLotusBet365 = async () => {
  const cacheKey = generateCacheKey('lotusbet365', 'odds');
  
  // Check cache first
  const cached = getCachedData(cacheKey);
  if (cached) {
    return {
      success: true,
      data: cached,
      source: 'cache',
      cachedAt: new Date(Date.now() - CACHE_DURATION + (5 * 60 * 1000))
    };
  }
  
  try {
    const url = 'https://www.lotusbet365.com/';
    
    const result = await scrapeUrl(url, {
      jsRender: true,
      premiumProxy: true,
      waitFor: 3000
    });
    
    // Parse the HTML to extract odds data
    // Note: This is a simplified parser. You may need to adjust based on actual HTML structure
    const parsedData = parseLotusBet365Data(result.data);
    
    // Cache the parsed data
    setCachedData(cacheKey, parsedData, CACHE_DURATION);
    
    return {
      success: true,
      data: parsedData,
      source: 'live',
      scrapedAt: new Date()
    };
  } catch (error) {
    console.error('LotusBet365 scraping error:', error.message);
    
    // Return cached data even if expired (stale-while-revalidate pattern)
    const staleData = cache.get(cacheKey)?.data;
    if (staleData) {
      return {
        success: true,
        data: staleData,
        source: 'stale-cache',
        warning: 'Using stale data due to scraping error'
      };
    }
    
    throw error;
  }
};

/**
 * Parse LotusBet365 HTML data
 * @param {string} html - Raw HTML
 * @returns {Object} Parsed data
 */
const parseLotusBet365Data = (html) => {
  // This is a placeholder parser
  // You'll need to inspect the actual HTML structure and adjust accordingly
  
  const matches = [];
  
  // Example regex patterns (adjust based on actual HTML)
  const matchPattern = /<div[^>]*class="[^"]*match[^"]*"[^>]*>.*?<\/div>/gis;
  const oddsPattern = /<span[^>]*class="[^"]*odds[^"]*"[^>]*>([\d.]+)<\/span>/gi;
  
  // Extract matches (simplified)
  const matchBlocks = html.match(matchPattern) || [];
  
  matchBlocks.forEach((block, index) => {
    const odds = [];
    let match;
    while ((match = oddsPattern.exec(block)) !== null) {
      odds.push(parseFloat(match[1]));
    }
    
    if (odds.length >= 3) {
      matches.push({
        matchId: `lotus_${index}`,
        homeOdds: odds[0],
        drawOdds: odds[1],
        awayOdds: odds[2],
        source: 'lotusbet365'
      });
    }
  });
  
  return {
    matches,
    totalMatches: matches.length,
    parsedAt: new Date()
  };
};

/**
 * Scrape specific match odds from LotusBet365
 * @param {string} matchId - Match identifier
 * @returns {Promise<Object>} Match odds
 */
const scrapeMatchOdds = async (matchId) => {
  const cacheKey = generateCacheKey('lotusbet365', `match:${matchId}`);
  
  // Check cache
  const cached = getCachedData(cacheKey);
  if (cached) {
    return {
      success: true,
      data: cached,
      source: 'cache'
    };
  }
  
  try {
    // Construct match URL (adjust based on actual URL structure)
    const url = `https://www.lotusbet365.com/match/${matchId}`;
    
    const result = await scrapeUrl(url, {
      jsRender: true,
      premiumProxy: true,
      waitFor: 2000
    });
    
    const parsedData = parseMatchOddsData(result.data);
    
    // Cache for shorter duration (2 minutes for individual matches)
    setCachedData(cacheKey, parsedData, 2 * 60 * 1000);
    
    return {
      success: true,
      data: parsedData,
      source: 'live',
      scrapedAt: new Date()
    };
  } catch (error) {
    console.error(`Match odds scraping error for ${matchId}:`, error.message);
    throw error;
  }
};

/**
 * Parse individual match odds
 * @param {string} html - Raw HTML
 * @returns {Object} Parsed odds
 */
const parseMatchOddsData = (html) => {
  // Placeholder parser - adjust based on actual HTML
  return {
    markets: [],
    parsedAt: new Date()
  };
};

// ============================================
// COMPARISON UTILITIES
// ============================================

/**
 * Compare our odds with competitor odds
 * @param {Array} ourOdds - Our platform odds
 * @param {Array} competitorOdds - Competitor odds
 * @returns {Array} Comparison results
 */
const compareOdds = (ourOdds, competitorOdds) => {
  const comparisons = [];
  
  ourOdds.forEach(ourMatch => {
    const competitorMatch = competitorOdds.find(c => 
      c.homeTeam === ourMatch.homeTeam && 
      c.awayTeam === ourMatch.awayTeam
    );
    
    if (competitorMatch) {
      comparisons.push({
        matchId: ourMatch.matchId,
        homeTeam: ourMatch.homeTeam,
        awayTeam: ourMatch.awayTeam,
        ourOdds: {
          home: ourMatch.homeOdds,
          draw: ourMatch.drawOdds,
          away: ourMatch.awayOdds
        },
        competitorOdds: {
          home: competitorMatch.homeOdds,
          draw: competitorMatch.drawOdds,
          away: competitorMatch.awayOdds
        },
        differences: {
          home: ((ourMatch.homeOdds - competitorMatch.homeOdds) / competitorMatch.homeOdds * 100).toFixed(2),
          draw: ((ourMatch.drawOdds - competitorMatch.drawOdds) / competitorMatch.drawOdds * 100).toFixed(2),
          away: ((ourMatch.awayOdds - competitorMatch.awayOdds) / competitorMatch.awayOdds * 100).toFixed(2)
        }
      });
    }
  });
  
  return comparisons;
};

// ============================================
// CACHE MANAGEMENT API
// ============================================

/**
 * Get cache statistics
 * @returns {Object} Cache stats
 */
const getCacheStats = () => {
  const stats = {
    totalEntries: cache.size,
    entries: []
  };
  
  for (const [key, value] of cache.entries()) {
    stats.entries.push({
      key,
      expiry: new Date(value.expiry),
      isExpired: Date.now() > value.expiry
    });
  }
  
  return stats;
};

/**
 * Clear specific cache
 * @param {string} type - Cache type to clear
 */
const clearCache = (type = null) => {
  if (type) {
    for (const key of cache.keys()) {
      if (key.startsWith(`zenrows:${type}`)) {
        cache.delete(key);
      }
    }
  } else {
    cache.clear();
  }
};

module.exports = {
  // Scraping
  scrapeUrl,
  scrapeLotusBet365,
  scrapeMatchOdds,
  
  // Comparison
  compareOdds,
  
  // Cache Management
  getCacheStats,
  clearCache,
  getCachedData,
  setCachedData,
  
  // Constants
  CACHE_DURATION
};
