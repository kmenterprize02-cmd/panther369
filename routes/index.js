// ============================================
// ROUTES INDEX - Panther369
// Export all route modules
// ============================================

const authRoutes = require('./auth');
const adminRoutes = require('./admin');
const sportsRoutes = require('./sports');
const betsRoutes = require('./bets');
const gamesRoutes = require('./games');
const transactionsRoutes = require('./transactions');
const scraperRoutes = require('./scraper');

module.exports = {
  auth: authRoutes,
  admin: adminRoutes,
  sports: sportsRoutes,
  bets: betsRoutes,
  games: gamesRoutes,
  transactions: transactionsRoutes,
  scraper: scraperRoutes
};
