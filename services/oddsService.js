const axios = require('axios');

// ============================================
// ODDS SERVICE - Panther369
// RapidAPI Sports Odds Integration
// ============================================

const RAPIDAPI_KEY = process.env.RAPIDAPI_KEY;
const RAPIDAPI_HOST = process.env.RAPIDAPI_HOST || 'odds-api1.p.rapidapi.com';

// Axios instance for RapidAPI
const rapidApiClient = axios.create({
  baseURL: `https://${RAPIDAPI_HOST}`,
  headers: {
    'X-RapidAPI-Key': RAPIDAPI_KEY,
    'X-RapidAPI-Host': RAPIDAPI_HOST
  },
  timeout: 10000
});

// ============================================
// SPORTS & LEAGUES
// ============================================

/**
 * Get all available sports
 * @returns {Promise<Array>} List of sports
 */
const getSports = async () => {
  try {
    const response = await rapidApiClient.get('/sports');
    return response.data;
  } catch (error) {
    console.error('Error fetching sports:', error.message);
    throw new Error('Failed to fetch sports');
  }
};

/**
 * Get leagues by sport
 * @param {string} sport - Sport key
 * @returns {Promise<Array>} List of leagues
 */
const getLeagues = async (sport = 'soccer') => {
  try {
    const response = await rapidApiClient.get('/leagues', {
      params: { sport }
    });
    return response.data;
  } catch (error) {
    console.error('Error fetching leagues:', error.message);
    throw new Error('Failed to fetch leagues');
  }
};

// ============================================
// ODDS & MATCHES
// ============================================

/**
 * Get live odds for a sport
 * @param {Object} params - Query parameters
 * @returns {Promise<Array>} Live odds data
 */
const getLiveOdds = async (params = {}) => {
  try {
    const {
      sport = 'soccer',
      league = null,
      region = 'uk',
      oddsFormat = 'decimal',
      market = 'h2h'
    } = params;
    
    const queryParams = {
      sport,
      region,
      oddsFormat,
      market
    };
    
    if (league) queryParams.league = league;
    
    const response = await rapidApiClient.get('/odds', {
      params: queryParams
    });
    
    return response.data;
  } catch (error) {
    console.error('Error fetching live odds:', error.message);
    throw new Error('Failed to fetch live odds');
  }
};

/**
 * Get live matches (in-play)
 * @param {Object} params - Query parameters
 * @returns {Promise<Array>} Live matches
 */
const getLiveMatches = async (params = {}) => {
  try {
    const {
      sport = null,
      league = null,
      region = 'uk'
    } = params;
    
    const queryParams = {
      region,
      live: true
    };
    
    if (sport) queryParams.sport = sport;
    if (league) queryParams.league = league;
    
    const response = await rapidApiClient.get('/sports/events', {
      params: queryParams
    });
    
    return response.data;
  } catch (error) {
    console.error('Error fetching live matches:', error.message);
    throw new Error('Failed to fetch live matches');
  }
};

/**
 * Get upcoming matches
 * @param {Object} params - Query parameters
 * @returns {Promise<Array>} Upcoming matches
 */
const getUpcomingMatches = async (params = {}) => {
  try {
    const {
      sport = 'soccer',
      league = null,
      region = 'uk',
      days = 3
    } = params;
    
    const queryParams = {
      sport,
      region,
      daysFrom: 1,
      daysTo: days
    };
    
    if (league) queryParams.league = league;
    
    const response = await rapidApiClient.get('/sports/events', {
      params: queryParams
    });
    
    return response.data;
  } catch (error) {
    console.error('Error fetching upcoming matches:', error.message);
    throw new Error('Failed to fetch upcoming matches');
  }
};

/**
 * Get match details by ID
 * @param {string} eventId - Match/Event ID
 * @returns {Promise<Object>} Match details
 */
const getMatchDetails = async (eventId) => {
  try {
    const response = await rapidApiClient.get(`/sports/event/${eventId}`);
    return response.data;
  } catch (error) {
    console.error('Error fetching match details:', error.message);
    throw new Error('Failed to fetch match details');
  }
};

/**
 * Get odds for specific match
 * @param {string} eventId - Match/Event ID
 * @param {Object} params - Query parameters
 * @returns {Promise<Object>} Match odds
 */
const getMatchOdds = async (eventId, params = {}) => {
  try {
    const {
      region = 'uk',
      oddsFormat = 'decimal',
      market = 'h2h'
    } = params;
    
    const response = await rapidApiClient.get(`/sports/event/${eventId}/odds`, {
      params: {
        region,
        oddsFormat,
        market
      }
    });
    
    return response.data;
  } catch (error) {
    console.error('Error fetching match odds:', error.message);
    throw new Error('Failed to fetch match odds');
  }
};

// ============================================
// MARKETS & SELECTIONS
// ============================================

/**
 * Get available markets for a match
 * @param {string} eventId - Match/Event ID
 * @returns {Promise<Array>} Available markets
 */
const getMarkets = async (eventId) => {
  try {
    const response = await rapidApiClient.get(`/sports/event/${eventId}/markets`);
    return response.data;
  } catch (error) {
    console.error('Error fetching markets:', error.message);
    throw new Error('Failed to fetch markets');
  }
};

/**
 * Format odds for display
 * @param {number} odds - Raw odds value
 * @param {string} format - Desired format (decimal, fractional, american)
 * @returns {string} Formatted odds
 */
const formatOdds = (odds, format = 'decimal') => {
  switch (format) {
    case 'fractional':
      // Convert decimal to fractional
      const fractional = oddsToFractional(odds);
      return `${fractional.numerator}/${fractional.denominator}`;
    
    case 'american':
      // Convert decimal to american
      if (odds >= 2) {
        return `+${Math.round((odds - 1) * 100)}`;
      } else {
        return `${Math.round(-100 / (odds - 1))}`;
      }
    
    case 'decimal':
    default:
      return odds.toFixed(2);
  }
};

/**
 * Convert decimal odds to fractional
 * @param {number} decimal - Decimal odds
 * @returns {Object} Fractional odds
 */
const oddsToFractional = (decimal) => {
  const tolerance = 0.001;
  let numerator = 1;
  let denominator = 1;
  
  const target = decimal - 1;
  
  while (Math.abs(numerator / denominator - target) > tolerance) {
    if (numerator / denominator < target) {
      numerator++;
    } else {
      denominator++;
      numerator = Math.round(target * denominator);
    }
  }
  
  return { numerator, denominator };
};

// ============================================
// DATA TRANSFORMATION
// ============================================

/**
 * Transform raw odds data to platform format
 * @param {Array} rawData - Raw API response
 * @returns {Array} Transformed data
 */
const transformOddsData = (rawData) => {
  if (!Array.isArray(rawData)) return [];
  
  return rawData.map(event => ({
    matchId: event.id || event.event_id,
    sport: event.sport_key || event.sport,
    sportTitle: event.sport_title || event.sport_name,
    homeTeam: event.home_team,
    awayTeam: event.away_team,
    startTime: event.commence_time || event.start_time,
    status: event.status || 'upcoming',
    league: event.league || event.sport_title,
    scores: event.scores || null,
    odds: event.bookmakers ? transformBookmakers(event.bookmakers) : [],
    lastUpdated: new Date()
  }));
};

/**
 * Transform bookmakers data
 * @param {Array} bookmakers - Bookmakers array
 * @returns {Array} Transformed bookmakers
 */
const transformBookmakers = (bookmakers) => {
  if (!Array.isArray(bookmakers)) return [];
  
  // Get first bookmaker for simplicity (can be enhanced)
  const bookmaker = bookmakers[0];
  
  if (!bookmaker || !bookmaker.markets) return [];
  
  return bookmaker.markets.map(market => ({
    marketId: market.key,
    marketName: getMarketName(market.key),
    outcomes: market.outcomes.map(outcome => ({
      selectionId: outcome.name,
      selectionName: outcome.name,
      odds: outcome.price,
      point: outcome.point || null
    }))
  }));
};

/**
 * Get market display name
 * @param {string} key - Market key
 * @returns {string} Market name
 */
const getMarketName = (key) => {
  const marketNames = {
    'h2h': 'Match Winner',
    'spreads': 'Handicap',
    'totals': 'Over/Under',
    'outrights': 'Outright Winner',
    'btts': 'Both Teams To Score',
    'correct_score': 'Correct Score',
    'first_half_winner': 'First Half Winner',
    'double_chance': 'Double Chance',
    'draw_no_bet': 'Draw No Bet'
  };
  
  return marketNames[key] || key;
};

// ============================================
// POPULAR SPORTS CONFIGURATION
// ============================================

const POPULAR_SPORTS = [
  { key: 'soccer', name: 'Football', icon: '⚽' },
  { key: 'basketball', name: 'Basketball', icon: '🏀' },
  { key: 'tennis', name: 'Tennis', icon: '🎾' },
  { key: 'cricket', name: 'Cricket', icon: '🏏' },
  { key: 'baseball', name: 'Baseball', icon: '⚾' },
  { key: 'americanfootball', name: 'American Football', icon: '🏈' },
  { key: 'icehockey', name: 'Ice Hockey', icon: '🏒' },
  { key: 'volleyball', name: 'Volleyball', icon: '🏐' },
  { key: 'handball', name: 'Handball', icon: '🤾' },
  { key: 'rugby', name: 'Rugby', icon: '🏉' }
];

module.exports = {
  // Sports & Leagues
  getSports,
  getLeagues,
  
  // Odds & Matches
  getLiveOdds,
  getLiveMatches,
  getUpcomingMatches,
  getMatchDetails,
  getMatchOdds,
  
  // Markets
  getMarkets,
  formatOdds,
  
  // Data Transformation
  transformOddsData,
  transformBookmakers,
  
  // Constants
  POPULAR_SPORTS
};
