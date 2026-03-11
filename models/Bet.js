const mongoose = require('mongoose');

// ============================================
// BET SCHEMA - Panther369
// Stores all betting transactions
// ============================================

const betSchema = new mongoose.Schema({
  // Bet Identification
  betId: {
    type: String,
    unique: true,
    required: true
  },
  
  // User who placed the bet
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  
  // Bet Type
  betType: {
    type: String,
    enum: ['single', 'multiple', 'system'],
    default: 'single'
  },
  
  // Sport Information
  sport: {
    id: String,
    name: String,
    category: String
  },
  
  // Match/Event Information
  match: {
    matchId: String,
    homeTeam: {
      id: String,
      name: String,
      logo: String
    },
    awayTeam: {
      id: String,
      name: String,
      logo: String
    },
    league: String,
    startTime: Date,
    status: {
      type: String,
      enum: ['upcoming', 'live', 'completed', 'cancelled', 'postponed'],
      default: 'upcoming'
    },
    score: {
      home: { type: Number, default: 0 },
      away: { type: Number, default: 0 }
    }
  },
  
  // Market & Odds
  market: {
    marketId: String,
    marketName: String,
    selection: String,
    selectionId: String,
    odds: {
      type: Number,
      required: true,
      min: 1.01
    },
    oddsFormat: {
      type: String,
      enum: ['decimal', 'fractional', 'american'],
      default: 'decimal'
    }
  },
  
  // Stake & Potential Win
  stake: {
    type: Number,
    required: true,
    min: 1
  },
  potentialWin: {
    type: Number,
    required: true
  },
  
  // Bet Status
  status: {
    type: String,
    enum: ['pending', 'placed', 'won', 'lost', 'void', 'cancelled', 'cashout'],
    default: 'pending'
  },
  
  // Result
  result: {
    isWin: {
      type: Boolean,
      default: null
    },
    winAmount: {
      type: Number,
      default: 0
    },
    settledAt: {
      type: Date,
      default: null
    },
    settledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    }
  },
  
  // Cashout
  cashout: {
    isAvailable: {
      type: Boolean,
      default: false
    },
    amount: {
      type: Number,
      default: 0
    },
    cashedOutAt: {
      type: Date,
      default: null
    }
  },
  
  // For multiple bets
  selections: [{
    matchId: String,
    homeTeam: String,
    awayTeam: String,
    marketName: String,
    selection: String,
    odds: Number,
    status: {
      type: String,
      enum: ['pending', 'won', 'lost', 'void'],
      default: 'pending'
    }
  }],
  
  // Total odds for multiple bets
  totalOdds: {
    type: Number,
    default: null
  },
  
  // IP Address
  ipAddress: {
    type: String,
    default: ''
  },
  
  // User Agent
  userAgent: {
    type: String,
    default: ''
  },
  
  // Additional Notes
  notes: {
    type: String,
    default: ''
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// ============================================
// INDEXES
// ============================================
betSchema.index({ betId: 1 });
betSchema.index({ userId: 1 });
betSchema.index({ status: 1 });
betSchema.index({ 'match.matchId': 1 });
betSchema.index({ createdAt: -1 });
betSchema.index({ userId: 1, status: 1 });

// ============================================
// VIRTUALS
// ============================================

// Calculate profit/loss
betSchema.virtual('profitLoss').get(function() {
  if (this.status === 'won') {
    return this.result.winAmount - this.stake;
  } else if (this.status === 'lost') {
    return -this.stake;
  }
  return 0;
});

// ============================================
// STATIC METHODS
// ============================================

// Generate unique bet ID
betSchema.statics.generateBetId = function() {
  const timestamp = Date.now().toString(36).toUpperCase();
  const random = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `BET${timestamp}${random}`;
};

// Get bets by user
betSchema.statics.getBetsByUser = function(userId, options = {}) {
  const query = { userId };
  
  if (options.status) {
    query.status = options.status;
  }
  
  if (options.fromDate && options.toDate) {
    query.createdAt = {
      $gte: new Date(options.fromDate),
      $lte: new Date(options.toDate)
    };
  }
  
  return this.find(query)
    .sort({ createdAt: -1 })
    .limit(options.limit || 50)
    .skip(options.skip || 0);
};

// Get betting statistics
betSchema.statics.getUserStats = async function(userId) {
  const stats = await this.aggregate([
    { $match: { userId: new mongoose.Types.ObjectId(userId) } },
    {
      $group: {
        _id: null,
        totalBets: { $sum: 1 },
        totalStake: { $sum: '$stake' },
        totalWon: { 
          $sum: { 
            $cond: [{ $eq: ['$status', 'won'] }, '$result.winAmount', 0] 
          } 
        },
        totalLost: { 
          $sum: { 
            $cond: [{ $eq: ['$status', 'lost'] }, '$stake', 0] 
          } 
        },
        wonBets: { 
          $sum: { $cond: [{ $eq: ['$status', 'won'] }, 1, 0] } 
        },
        lostBets: { 
          $sum: { $cond: [{ $eq: ['$status', 'lost'] }, 1, 0] } 
        },
        pendingBets: { 
          $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } 
        }
      }
    }
  ]);
  
  return stats[0] || {
    totalBets: 0,
    totalStake: 0,
    totalWon: 0,
    totalLost: 0,
    wonBets: 0,
    lostBets: 0,
    pendingBets: 0
  };
};

// ============================================
// INSTANCE METHODS
// ============================================

// Settle bet
betSchema.methods.settle = async function(isWin, winAmount, settledBy = null) {
  this.status = isWin ? 'won' : 'lost';
  this.result.isWin = isWin;
  this.result.winAmount = winAmount || 0;
  this.result.settledAt = new Date();
  if (settledBy) {
    this.result.settledBy = settledBy;
  }
  return this.save();
};

// Cancel bet
betSchema.methods.cancel = function(reason = '') {
  this.status = 'cancelled';
  this.notes = reason;
  return this.save();
};

module.exports = mongoose.model('Bet', betSchema);
