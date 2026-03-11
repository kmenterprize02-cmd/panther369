const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

// ============================================
// USER SCHEMA - Panther369
// Hierarchy: Super Admin -> Master/Agent -> User
// ============================================

const userSchema = new mongoose.Schema({
  // Basic Information
  username: {
    type: String,
    required: [true, 'Username is required'],
    unique: true,
    trim: true,
    minlength: [3, 'Username must be at least 3 characters'],
    maxlength: [30, 'Username cannot exceed 30 characters']
  },
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    lowercase: true,
    trim: true
  },
  password: {
    type: String,
    required: [true, 'Password is required'],
    minlength: [6, 'Password must be at least 6 characters'],
    select: false
  },
  fullName: {
    type: String,
    required: [true, 'Full name is required'],
    trim: true
  },
  phone: {
    type: String,
    trim: true,
    default: ''
  },
  
  // Role & Hierarchy
  role: {
    type: String,
    enum: ['superadmin', 'master', 'agent', 'user'],
    default: 'user'
  },
  
  // Parent reference for hierarchy
  parentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  
  // Commission rates for Master/Agent
  commissionRate: {
    type: Number,
    default: 0,
    min: 0,
    max: 100
  },
  
  // Wallet/Balance
  wallet: {
    balance: {
      type: Number,
      default: 0,
      min: 0
    },
    totalDeposited: {
      type: Number,
      default: 0
    },
    totalWithdrawn: {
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
    }
  },
  
  // Betting Limits
  limits: {
    minBet: {
      type: Number,
      default: 10
    },
    maxBet: {
      type: Number,
      default: 100000
    },
    dailyBetLimit: {
      type: Number,
      default: 500000
    }
  },
  
  // Account Status
  status: {
    type: String,
    enum: ['active', 'suspended', 'blocked', 'inactive'],
    default: 'active'
  },
  
  // KYC Information
  kyc: {
    isVerified: {
      type: Boolean,
      default: false
    },
    documentType: {
      type: String,
      enum: ['', 'aadhar', 'pan', 'passport', 'driving_license'],
      default: ''
    },
    documentNumber: {
      type: String,
      default: ''
    },
    verifiedAt: {
      type: Date,
      default: null
    }
  },
  
  // Login History
  lastLogin: {
    type: Date,
    default: null
  },
  loginIp: {
    type: String,
    default: ''
  },
  
  // Referral
  referralCode: {
    type: String,
    unique: true,
    sparse: true
  },
  referredBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// ============================================
// INDEXES
// ============================================
userSchema.index({ username: 1 });
userSchema.index({ email: 1 });
userSchema.index({ role: 1 });
userSchema.index({ parentId: 1 });
userSchema.index({ status: 1 });

// ============================================
// VIRTUALS
// ============================================

// Get all children (for hierarchy)
userSchema.virtual('children', {
  ref: 'User',
  localField: '_id',
  foreignField: 'parentId'
});

// Get net profit/loss
userSchema.virtual('netProfit').get(function() {
  return this.wallet.totalWon - this.wallet.totalWagered;
});

// ============================================
// MIDDLEWARE
// ============================================

// Hash password before saving
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  
  try {
    const salt = await bcrypt.genSalt(12);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// Generate referral code before saving
userSchema.pre('save', async function(next) {
  if (!this.referralCode && this.isNew) {
    this.referralCode = `P369${this._id.toString().slice(-8).toUpperCase()}`;
  }
  next();
});

// ============================================
// METHODS
// ============================================

// Compare password
userSchema.methods.comparePassword = async function(candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

// Check if user has sufficient balance
userSchema.methods.hasSufficientBalance = function(amount) {
  return this.wallet.balance >= amount;
};

// Add coins to wallet
userSchema.methods.addCoins = function(amount) {
  this.wallet.balance += amount;
  this.wallet.totalDeposited += amount;
  return this.save();
};

// Deduct coins from wallet
userSchema.methods.deductCoins = function(amount) {
  if (this.wallet.balance < amount) {
    throw new Error('Insufficient balance');
  }
  this.wallet.balance -= amount;
  this.wallet.totalWithdrawn += amount;
  return this.save();
};

// Get user hierarchy level
userSchema.methods.getHierarchyLevel = function() {
  const levels = {
    'superadmin': 1,
    'master': 2,
    'agent': 3,
    'user': 4
  };
  return levels[this.role] || 4;
};

// Check if user can manage other user
userSchema.methods.canManage = function(targetUser) {
  const userLevel = this.getHierarchyLevel();
  const targetLevel = targetUser.getHierarchyLevel();
  return userLevel < targetLevel || this._id.equals(targetUser.parentId);
};

module.exports = mongoose.model('User', userSchema);
