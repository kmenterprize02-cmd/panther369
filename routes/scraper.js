const express = require('express');
const router = express.Router();
const { authenticate, isSuperAdmin } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const scraperService = require('../services/scraperService');

// ============================================
// SCRAPER ROUTES - Panther369
// Competitor Odds Scraping API
// ============================================

/**
 * @route   GET /api/scraper/lotusbet365
 * @desc    Scrape LotusBet365 odds (with caching)
 * @access  Private
 */
router.get('/lotusbet365', 
  authenticate, 
  asyncHandler(async (req, res) => {
    const result = await scraperService.scrapeLotusBet365();
    
    res.json({
      success: true,
      ...result
    });
  })
);

/**
 * @route   GET /api/scraper/compare
 * @desc    Compare our odds with LotusBet365
 * @access  Private
 */
router.get('/compare', 
  authenticate, 
  asyncHandler(async (req, res) => {
    const { sport = 'soccer' } = req.query;
    
    // Get our odds
    const oddsService = require('../services/oddsService');
    const [ourOdds, competitorData] = await Promise.all([
      oddsService.getLiveOdds({ sport }),
      scraperService.scrapeLotusBet365()
    ]);
    
    // Transform our odds
    const transformedOurOdds = ourOdds.map(match => ({
      matchId: match.id,
      homeTeam: match.home_team,
      awayTeam: match.away_team,
      homeOdds: match.bookmakers?.[0]?.markets?.[0]?.outcomes?.find(o => o.name === match.home_team)?.price || 0,
      drawOdds: match.bookmakers?.[0]?.markets?.[0]?.outcomes?.find(o => o.name === 'Draw')?.price || 0,
      awayOdds: match.bookmakers?.[0]?.markets?.[0]?.outcomes?.find(o => o.name === match.away_team)?.price || 0
    }));
    
    // Compare odds
    const comparison = scraperService.compareOdds(
      transformedOurOdds,
      competitorData.data.matches || []
    );
    
    res.json({
      success: true,
      data: {
        comparison,
        totalCompared: comparison.length,
        ourTotalOdds: transformedOurOdds.length,
        competitorTotalOdds: competitorData.data.totalMatches || 0
      }
    });
  })
);

/**
 * @route   GET /api/scraper/cache/stats
 * @desc    Get cache statistics
 * @access  Private (Super Admin)
 */
router.get('/cache/stats', 
  authenticate, 
  isSuperAdmin, 
  asyncHandler(async (req, res) => {
    const stats = scraperService.getCacheStats();
    
    res.json({
      success: true,
      data: stats
    });
  })
);

/**
 * @route   DELETE /api/scraper/cache
 * @desc    Clear scraper cache
 * @access  Private (Super Admin)
 */
router.delete('/cache', 
  authenticate, 
  isSuperAdmin, 
  asyncHandler(async (req, res) => {
    const { type } = req.query;
    
    scraperService.clearCache(type);
    
    res.json({
      success: true,
      message: `Cache${type ? ` for type '${type}'` : ''} cleared successfully`
    });
  })
);

/**
 * @route   POST /api/scraper/refresh
 * @desc    Force refresh scraped data
 * @access  Private (Super Admin)
 */
router.post('/refresh', 
  authenticate, 
  isSuperAdmin, 
  asyncHandler(async (req, res) => {
    const { source = 'lotusbet365' } = req.body;
    
    // Clear cache first
    scraperService.clearCache(source);
    
    // Fetch fresh data
    let result;
    if (source === 'lotusbet365') {
      result = await scraperService.scrapeLotusBet365();
    } else {
      throw new Error('Unknown source');
    }
    
    res.json({
      success: true,
      message: 'Data refreshed successfully',
      data: result
    });
  })
);

module.exports = router;
