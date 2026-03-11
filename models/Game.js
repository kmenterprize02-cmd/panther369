const mongoose = require('mongoose');

// ============================================
// GAME SCHEMA - Panther369
// Casino & Mini-Games (Aviator, Rummy, Chicken)
// ============================================

const gameSchema = new mongoose.Schema({
  // Game Identification
  gameId: {
    type: String,
    unique: true,
    required: true
  },
  
  // Game Name
  name: {
    type: String,
    required: true
  },
  
  // Game Code (for iframe integration)
  code: {
    type: String,
    unique: true,
    required: true
  },
  
  // Game Category
  category: {
    type: String,
    enum: ['crash', 'card', 'arcade', 'slots', 'table', 'live', 'other'],
    required: true
  },
  
  // Game Provider
  provider: {
    type: String,
    default: 'internal'
  },
  
  // Game Description
  description: {
    type: String,
    default: ''
  },
  
  // Game URL (for iframe)
  gameUrl: {
    type: String,
    default: ''
  },
  
  // Thumbnail/Image
  thumbnail: {
    type: String,
    default: ''
  },
  
  // Game Settings
  settings: {
    minBet: {
      type: Number,
      default: 10
    },
    maxBet: {
      type: Number,
      default: 100000
    },
    rtp: {  // Return to Player percentage
      type: Number,
      default: 97
    },
    volatility: {
      type: String,
      enum: ['low', 'medium', 'high'],
      default: 'medium'
    }
  },
  
  // Game Status
  status: {
    type: String,
    enum: ['active', 'maintenance', 'inactive', 'coming_soon'],
    default: 'active'
  },
  
  // Featured Game
  isFeatured: {
    type: Boolean,
    default: false
  },
  
  // Popular Game
  isPopular: {
    type: Boolean,
    default: false
  },
  
  // New Game
  isNew: {
    type: Boolean,
    default: false
  },
  
  // Display Order
  displayOrder: {
    type: Number,
    default: 0
  },
  
  // Tags
  tags: [{
    type: String
  }],
  
  // Statistics
  stats: {
    totalPlays: {
      type: Number,
      default: 0
    },
    totalWagered: {
      type: Number,
      default: 0
    },
    totalWon: {
      type: Number,
      default: 0
    },
    lastPlayedAt: {
      type: Date,
      default: null
    }
  }
}, {
  timestamps: true
});

// ============================================
// INDEXES
// ============================================
gameSchema.index({ gameId: 1 });
gameSchema.index({ code: 1 });
gameSchema.index({ category: 1 });
gameSchema.index({ status: 1 });
gameSchema.index({ isFeatured: 1 });
gameSchema.index({ isPopular: 1 });
gameSchema.index({ displayOrder: 1 });

// ============================================
// STATICS
// ============================================

// Get active games
gameSchema.statics.getActiveGames = function(category = null) {
  const query = { status: 'active' };
  if (category) {
    query.category = category;
  }
  return this.find(query).sort({ displayOrder: 1, name: 1 });
};

// Get featured games
gameSchema.statics.getFeaturedGames = function() {
  return this.find({ status: 'active', isFeatured: true })
    .sort({ displayOrder: 1 })
    .limit(10);
};

// Update game stats
gameSchema.statics.updateStats = async function(gameId, wagered, won) {
  return await this.findOneAndUpdate(
    { gameId },
    {
      $inc: {
        'stats.totalPlays': 1,
        'stats.totalWagered': wagered,
        'stats.totalWon': won
      },
      $set: {
        'stats.lastPlayedAt': new Date()
      }
    },
    { new: true }
  );
};

module.exports = mongoose.model('Game', gameSchema);
