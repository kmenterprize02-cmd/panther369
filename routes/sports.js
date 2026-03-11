const express = require('express');
const router = express.Router();
const { authenticate, optionalAuth } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const oddsService = require('../services/oddsService');

// ============================================
// SPORTS ROUTES - Panther369
// Live Sports & Odds API
// ============================================

/**
 * @route   GET /api/sports/list
 * @desc    Get all available sports
 * @access  Public
 */
router.get('/list', asyncHandler(async (req, res) => {
  // Return popular sports (can be fetched from API if needed)
  res.json({
    success: true,
    data: {
      sports: oddsService.POPULAR_SPORTS
    }
  });
}));

/**
 * @route   GET /api/sports/odds
 * @desc    Get live odds for a sport
 * @access  Public
 */
router.get('/odds', asyncHandler(async (req, res) => {
  const { 
    sport = 'soccer', 
    league, 
    region = 'uk',
    oddsFormat = 'decimal'
  } = req.query;
  
  const odds = await oddsService.getLiveOdds({
    sport,
    league,
    region,
    oddsFormat
  });
  
  const transformedOdds = oddsService.transformOddsData(odds);
  
  res.json({
    success: true,
    data: {
      sport,
      league: league || 'All',
      matches: transformedOdds,
      total: transformedOdds.length,
      lastUpdated: new Date()
    }
  });
}));

/**
 * @route   GET /api/sports/live
 * @desc    Get live (in-play) matches
 * @access  Public
 */
router.get('/live', asyncHandler(async (req, res) => {
  const { 
    sport, 
    league,
    region = 'uk'
  } = req.query;
  
  const liveMatches = await oddsService.getLiveMatches({
    sport,
    league,
    region
  });
  
  const transformedMatches = oddsService.transformOddsData(liveMatches);
  
  res.json({
    success: true,
    data: {
      matches: transformedMatches,
      total: transformedMatches.length,
      isLive: true,
      lastUpdated: new Date()
    }
  });
}));

/**
 * @route   GET /api/sports/upcoming
 * @desc    Get upcoming matches
 * @access  Public
 */
router.get('/upcoming', asyncHandler(async (req, res) => {
  const { 
    sport = 'soccer', 
    league,
    region = 'uk',
    days = 3
  } = req.query;
  
  const upcomingMatches = await oddsService.getUpcomingMatches({
    sport,
    league,
    region,
    days: parseInt(days)
  });
  
  const transformedMatches = oddsService.transformOddsData(upcomingMatches);
  
  res.json({
    success: true,
    data: {
      sport,
      matches: transformedMatches,
      total: transformedMatches.length,
      days: parseInt(days),
      lastUpdated: new Date()
    }
  });
}));

/**
 * @route   GET /api/sports/match/:matchId
 * @desc    Get match details
 * @access  Public
 */
router.get('/match/:matchId', asyncHandler(async (req, res) => {
  const { matchId } = req.params;
  const { region = 'uk', oddsFormat = 'decimal' } = req.query;
  
  const [matchDetails, matchOdds] = await Promise.all([
    oddsService.getMatchDetails(matchId),
    oddsService.getMatchOdds(matchId, { region, oddsFormat })
  ]);
  
  res.json({
    success: true,
    data: {
      match: {
        ...matchDetails,
        odds: matchOdds
      },
      lastUpdated: new Date()
    }
  });
}));

/**
 * @route   GET /api/sports/match/:matchId/markets
 * @desc    Get available markets for a match
 * @access  Public
 */
router.get('/match/:matchId/markets', asyncHandler(async (req, res) => {
  const { matchId } = req.params;
  
  const markets = await oddsService.getMarkets(matchId);
  
  res.json({
    success: true,
    data: {
      matchId,
      markets,
      total: markets.length
    }
  });
}));

/**
 * @route   GET /api/sports/featured
 * @desc    Get featured matches (popular/upcoming)
 * @access  Public
 */
router.get('/featured', asyncHandler(async (req, res) => {
  // Get featured matches from multiple sports
  const sports = ['soccer', 'cricket', 'tennis'];
  
  const featuredMatches = await Promise.all(
    sports.map(sport => 
      oddsService.getUpcomingMatches({ sport, days: 1 })
        .then(matches => matches.slice(0, 3))
        .catch(() => [])
    )
  );
  
  const allMatches = featuredMatches
    .flat()
    .map(match => oddsService.transformOddsData([match])[0])
    .filter(Boolean);
  
  res.json({
    success: true,
    data: {
      matches: allMatches.slice(0, 9),
      total: allMatches.length
    }
  });
}));

/**
 * @route   GET /api/sports/dashboard
 * @desc    Get dashboard data (live + upcoming)
 * @access  Public
 */
router.get('/dashboard', asyncHandler(async (req, res) => {
  const [liveMatches, upcomingMatches] = await Promise.all([
    oddsService.getLiveMatches({}).catch(() => []),
    oddsService.getUpcomingMatches({ days: 1 }).catch(() => [])
  ]);
  
  res.json({
    success: true,
    data: {
      live: {
        matches: oddsService.transformOddsData(liveMatches.slice(0, 10)),
        total: liveMatches.length
      },
      upcoming: {
        matches: oddsService.transformOddsData(upcomingMatches.slice(0, 10)),
        total: upcomingMatches.length
      },
      lastUpdated: new Date()
    }
  });
}));

module.exports = router;
