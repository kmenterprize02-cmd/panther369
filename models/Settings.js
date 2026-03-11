const mongoose = require('mongoose');

// ============================================
// SETTINGS SCHEMA - Panther369
// Admin Configuration Settings
// ============================================

const settingsSchema = new mongoose.Schema({
  // Site Settings
  site: {
    name: {
      type: String,
      default: 'Panther369'
    },
    logo: {
      type: String,
      default: ''
    },
    favicon: {
      type: String,
      default: ''
    },
    maintenanceMode: {
      type: Boolean,
      default: false
    },
    maintenanceMessage: {
      type: String,
      default: 'Site is under maintenance. Please check back later.'
    }
  },
  
  // Betting Settings
  betting: {
    globalMinBet: {
      type: Number,
      default: 10
    },
    globalMaxBet: {
      type: Number,
      default: 1000000
    },
    maxOdds: {
      type: Number,
      default: 1000
    },
    maxSelectionsPerBet: {
      type: Number,
      default: 20
    },
    allowCashout: {
      type: Boolean,
      default: true
    },
    cashoutFee: {
      type: Number,
      default: 0
    }
  },
  
  // Registration Settings
  registration: {
    allowRegistration: {
      type: Boolean,
      default: true
    },
    requireEmailVerification: {
      type: Boolean,
      default: false
    },
    requireKyc: {
      type: Boolean,
      default: false
    },
    defaultUserBalance: {
      type: Number,
      default: 0
    },
    allowReferral: {
      type: Boolean,
      default: true
    },
    referralBonus: {
      type: Number,
      default: 0
    }
  },
  
  // Payment Settings
  payment: {
    minDeposit: {
      type: Number,
      default: 100
    },
    maxDeposit: {
      type: Number,
      default: 1000000
    },
    minWithdrawal: {
      type: Number,
      default: 500
    },
    maxWithdrawal: {
      type: Number,
      default: 500000
    },
    withdrawalFee: {
      type: Number,
      default: 0
    },
    withdrawalProcessingTime: {
      type: Number,
      default: 24 // hours
    }
  },
  
  // Commission Settings
  commission: {
    masterDefaultRate: {
      type: Number,
      default: 5
    },
    agentDefaultRate: {
      type: Number,
      default: 2
    }
  },
  
  // API Settings
  api: {
    oddsRefreshInterval: {
      type: Number,
      default: 30 // seconds
    },
    zenrowsCacheDuration: {
      type: Number,
      default: 300 // 5 minutes
    },
    rapidApiTimeout: {
      type: Number,
      default: 10000 // 10 seconds
    }
  },
  
  // Notification Settings
  notifications: {
    enableEmailNotifications: {
      type: Boolean,
      default: false
    },
    enableSmsNotifications: {
      type: Boolean,
      default: false
    },
    betConfirmation: {
      type: Boolean,
      default: true
    },
    winNotification: {
      type: Boolean,
      default: true
    }
  },
  
  // Security Settings
  security: {
    maxLoginAttempts: {
      type: Number,
      default: 5
    },
    lockoutDuration: {
      type: Number,
      default: 30 // minutes
    },
    sessionTimeout: {
      type: Number,
      default: 60 // minutes
    },
    requireStrongPassword: {
      type: Boolean,
      default: true
    },
    twoFactorAuth: {
      type: Boolean,
      default: false
    }
  },
  
  // Updated By
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  }
}, {
  timestamps: true
});

// ============================================
// STATICS
// ============================================

// Get settings (singleton)
settingsSchema.statics.getSettings = async function() {
  let settings = await this.findOne();
  if (!settings) {
    settings = await this.create({});
  }
  return settings;
};

// Update settings
settingsSchema.statics.updateSettings = async function(updateData, userId) {
  let settings = await this.findOne();
  if (!settings) {
    settings = new this(updateData);
  } else {
    Object.assign(settings, updateData);
  }
  settings.updatedBy = userId;
  return await settings.save();
};

module.exports = mongoose.model('Settings', settingsSchema);
