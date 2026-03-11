const mongoose = require('mongoose');

// ============================================
// TRANSACTION SCHEMA - Panther369
// Ledger/Passbook - Records all financial transactions
// ============================================

const transactionSchema = new mongoose.Schema({
  // Transaction ID
  transactionId: {
    type: String,
    unique: true,
    required: true
  },
  
  // User involved in transaction
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  
  // Transaction Type
  type: {
    type: String,
    enum: [
      'deposit',           // Admin deposit to user
      'withdraw',          // Admin withdrawal from user
      'bet_placed',        // User placed a bet
      'bet_won',           // User won a bet
      'bet_lost',          // User lost a bet
      'bet_cancelled',     // Bet cancelled, refund
      'bonus',             // Bonus credited
      'commission',        // Commission for master/agent
      'transfer_in',       // Transfer from another user
      'transfer_out',      // Transfer to another user
      'cashout',           // Cashout amount
      'adjustment',        // Manual adjustment by admin
      'game_win',          // Casino game win
      'game_loss'          // Casino game loss
    ],
    required: true
  },
  
  // Transaction Category
  category: {
    type: String,
    enum: ['sports', 'casino', 'wallet', 'bonus', 'other'],
    default: 'other'
  },
  
  // Amount Details
  amount: {
    type: Number,
    required: true
  },
  
  // Credit or Debit
  direction: {
    type: String,
    enum: ['credit', 'debit'],
    required: true
  },
  
  // Balance before transaction
  balanceBefore: {
    type: Number,
    required: true
  },
  
  // Balance after transaction
  balanceAfter: {
    type: Number,
    required: true
  },
  
  // Currency
  currency: {
    type: String,
    default: 'COINS'
  },
  
  // Related Entity (Bet, Game, etc.)
  relatedEntity: {
    entityType: {
      type: String,
      enum: ['bet', 'game', 'user', 'none'],
      default: 'none'
    },
    entityId: {
      type: String,
      default: ''
    }
  },
  
  // Status
  status: {
    type: String,
    enum: ['pending', 'completed', 'failed', 'cancelled', 'reversed'],
    default: 'completed'
  },
  
  // Remarks/Description
  remarks: {
    type: String,
    required: true
  },
  
  // Additional Metadata
  metadata: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  
  // Performed By (for admin actions)
  performedBy: {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    username: {
      type: String,
      default: ''
    },
    role: {
      type: String,
      default: ''
    }
  },
  
  // IP Address
  ipAddress: {
    type: String,
    default: ''
  },
  
  // Device Info
  deviceInfo: {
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
transactionSchema.index({ transactionId: 1 });
transactionSchema.index({ userId: 1 });
transactionSchema.index({ type: 1 });
transactionSchema.index({ status: 1 });
transactionSchema.index({ createdAt: -1 });
transactionSchema.index({ userId: 1, createdAt: -1 });
transactionSchema.index({ userId: 1, type: 1 });

// ============================================
// STATIC METHODS
// ============================================

// Generate unique transaction ID
transactionSchema.statics.generateTransactionId = function(type) {
  const prefix = {
    'deposit': 'DEP',
    'withdraw': 'WDR',
    'bet_placed': 'BET',
    'bet_won': 'WIN',
    'bet_lost': 'LOS',
    'bet_cancelled': 'RFD',
    'bonus': 'BON',
    'commission': 'COM',
    'transfer_in': 'TRI',
    'transfer_out': 'TRO',
    'cashout': 'CSH',
    'adjustment': 'ADJ',
    'game_win': 'GMW',
    'game_loss': 'GML'
  };
  
  const timestamp = Date.now().toString(36).toUpperCase();
  const random = Math.random().toString(36).substring(2, 5).toUpperCase();
  const typePrefix = prefix[type] || 'TXN';
  
  return `${typePrefix}${timestamp}${random}`;
};

// Get transaction history for user
transactionSchema.statics.getUserHistory = function(userId, options = {}) {
  const query = { userId };
  
  if (options.type) {
    query.type = options.type;
  }
  
  if (options.types && Array.isArray(options.types)) {
    query.type = { $in: options.types };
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

// Get balance summary
transactionSchema.statics.getBalanceSummary = async function(userId) {
  const summary = await this.aggregate([
    { 
      $match: { 
        userId: new mongoose.Types.ObjectId(userId),
        status: 'completed'
      } 
    },
    {
      $group: {
        _id: '$direction',
        totalAmount: { $sum: '$amount' }
      }
    }
  ]);
  
  const result = {
    totalCredit: 0,
    totalDebit: 0,
    netBalance: 0
  };
  
  summary.forEach(item => {
    if (item._id === 'credit') {
      result.totalCredit = item.totalAmount;
    } else if (item._id === 'debit') {
      result.totalDebit = item.totalAmount;
    }
  });
  
  result.netBalance = result.totalCredit - result.totalDebit;
  
  return result;
};

// Get transaction statistics by type
transactionSchema.statics.getStatsByType = async function(userId, days = 30) {
  const fromDate = new Date();
  fromDate.setDate(fromDate.getDate() - days);
  
  return await this.aggregate([
    {
      $match: {
        userId: new mongoose.Types.ObjectId(userId),
        createdAt: { $gte: fromDate },
        status: 'completed'
      }
    },
    {
      $group: {
        _id: '$type',
        count: { $sum: 1 },
        totalAmount: { $sum: '$amount' },
        direction: { $first: '$direction' }
      }
    },
    {
      $sort: { count: -1 }
    }
  ]);
};

// ============================================
// INSTANCE METHODS
// ============================================

// Reverse transaction
transactionSchema.methods.reverse = function(reason = '') {
  this.status = 'reversed';
  this.metadata = {
    ...this.metadata,
    reversedAt: new Date(),
    reverseReason: reason
  };
  return this.save();
};

// Mark as failed
transactionSchema.methods.markFailed = function(reason = '') {
  this.status = 'failed';
  this.metadata = {
    ...this.metadata,
    failedAt: new Date(),
    failReason: reason
  };
  return this.save();
};

module.exports = mongoose.model('Transaction', transactionSchema);
