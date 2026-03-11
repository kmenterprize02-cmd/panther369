// ============================================
// MODELS INDEX - Panther369
// Export all Mongoose models
// ============================================

const User = require('./User');
const Bet = require('./Bet');
const Transaction = require('./Transaction');
const Game = require('./Game');
const Settings = require('./Settings');

module.exports = {
  User,
  Bet,
  Transaction,
  Game,
  Settings
};
