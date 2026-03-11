const express = require('express');
const router = express.Router();
const { body, param, validationResult } = require('express-validator');
const { User, Transaction, Bet } = require('../models');
const { authenticate, isSuperAdmin, isMaster, canManageUser } = require('../middleware/auth');
const { asyncHandler, AppError } = require('../middleware/errorHandler');

// ============================================
// SUPER MASTER PANEL ROUTES - Panther369
// Admin Dashboard for User & Coin Management
// ============================================

// ============================================
// DASHBOARD STATS
// ============================================

/**
 * @route   GET /api/admin/dashboard
 * @desc    Get admin dashboard statistics
 * @access  Private (Master+)
 */
router.get('/dashboard', 
  authenticate, 
  isMaster, 
  asyncHandler(async (req, res) => {
    const { role, _id } = req.user;
    
    // Base query for users
    let userQuery = {};
    if (role === 'master') {
      userQuery.parentId = _id;
    }
    
    // Get statistics
    const [
      totalUsers,
      totalMasters,
      totalAgents,
      activeUsers,
      suspendedUsers,
      betsToday,
      transactionsToday
    ] = await Promise.all([
      User.countDocuments({ role: 'user', ...userQuery }),
      User.countDocuments({ role: 'master' }),
      User.countDocuments({ role: 'agent' }),
      User.countDocuments({ status: 'active', role: 'user', ...userQuery }),
      User.countDocuments({ status: 'suspended', role: 'user', ...userQuery }),
      Bet.countDocuments({
        createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }
      }),
      Transaction.countDocuments({
        createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }
      })
    ]);
    
    // Get total wallet balance
    const walletStats = await User.aggregate([
      { $match: userQuery },
      {
        $group: {
          _id: null,
          totalBalance: { $sum: '$wallet.balance' },
          avgBalance: { $avg: '$wallet.balance' }
        }
      }
    ]);
    
    // Get today's transaction volume
    const todayStats = await Transaction.aggregate([
      {
        $match: {
          createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
          status: 'completed'
        }
      },
      {
        $group: {
          _id: '$direction',
          total: { $sum: '$amount' }
        }
      }
    ]);
    
    const todayDeposits = todayStats.find(s => s._id === 'credit')?.total || 0;
    const todayWithdrawals = todayStats.find(s => s._id === 'debit')?.total || 0;
    
    res.json({
      success: true,
      data: {
        users: {
          total: totalUsers,
          masters: totalMasters,
          agents: totalAgents,
          active: activeUsers,
          suspended: suspendedUsers
        },
        wallet: {
          totalBalance: walletStats[0]?.totalBalance || 0,
          averageBalance: Math.round(walletStats[0]?.avgBalance || 0)
        },
        activity: {
          betsToday,
          transactionsToday,
          todayDeposits,
          todayWithdrawals
        }
      }
    });
  })
);

// ============================================
// USER MANAGEMENT
// ============================================

/**
 * @route   GET /api/admin/users
 * @desc    Get all users with filters
 * @access  Private (Master+)
 */
router.get('/users', 
  authenticate, 
  isMaster, 
  asyncHandler(async (req, res) => {
    const { 
      page = 1, 
      limit = 20, 
      search, 
      role = 'user', 
      status,
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = req.query;
    
    const query = {};
    
    // Role filter
    if (role && role !== 'all') {
      query.role = role;
    }
    
    // Status filter
    if (status) {
      query.status = status;
    }
    
    // Search filter
    if (search) {
      query.$or = [
        { username: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { fullName: { $regex: search, $options: 'i' } }
      ];
    }
    
    // Hierarchy filter
    if (req.user.role === 'master') {
      query.parentId = req.user._id;
    }
    
    // Sorting
    const sort = {};
    sort[sortBy] = sortOrder === 'asc' ? 1 : -1;
    
    // Pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const [users, total] = await Promise.all([
      User.find(query)
        .select('-password')
        .populate('parentId', 'username fullName')
        .sort(sort)
        .skip(skip)
        .limit(parseInt(limit)),
      User.countDocuments(query)
    ]);
    
    res.json({
      success: true,
      data: {
        users,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / parseInt(limit))
        }
      }
    });
  })
);

/**
 * @route   GET /api/admin/users/:userId
 * @desc    Get single user details
 * @access  Private (Master+)
 */
router.get('/users/:userId', 
  authenticate, 
  isMaster,
  canManageUser,
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.params.userId)
      .select('-password')
      .populate('parentId', 'username fullName role')
      .populate('referredBy', 'username fullName');
    
    if (!user) {
      throw new AppError('User not found', 404);
    }
    
    // Get user's recent transactions
    const recentTransactions = await Transaction.find({ userId: user._id })
      .sort({ createdAt: -1 })
      .limit(10);
    
    // Get user's recent bets
    const recentBets = await Bet.find({ userId: user._id })
      .sort({ createdAt: -1 })
      .limit(10);
    
    // Get betting statistics
    const betStats = await Bet.getUserStats(user._id);
    
    res.json({
      success: true,
      data: {
        user,
        recentTransactions,
        recentBets,
        betStats
      }
    });
  })
);

/**
 * @route   POST /api/admin/users
 * @desc    Create new user/master/agent
 * @access  Private (Master+)
 */
router.post('/users', [
  authenticate,
  isMaster,
  body('username')
    .trim()
    .isLength({ min: 3, max: 30 })
    .withMessage('Username must be 3-30 characters'),
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Please provide a valid email'),
  body('password')
    .isLength({ min: 6 })
    .withMessage('Password must be at least 6 characters'),
  body('fullName')
    .trim()
    .isLength({ min: 2 })
    .withMessage('Full name is required'),
  body('role')
    .isIn(['user', 'agent'])
    .withMessage('Role must be user or agent'),
  body('initialBalance')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Initial balance must be positive')
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }
  
  const { username, email, password, fullName, phone, role, initialBalance = 0 } = req.body;
  
  // Check if user exists
  const existingUser = await User.findOne({
    $or: [{ email }, { username }]
  });
  
  if (existingUser) {
    throw new AppError(
      existingUser.email === email ? 'Email already registered' : 'Username already taken',
      400
    );
  }
  
  // Create user
  const userData = {
    username: username.toLowerCase(),
    email: email.toLowerCase(),
    password,
    fullName,
    phone: phone || '',
    role,
    parentId: req.user._id,
    'wallet.balance': initialBalance,
    'wallet.totalDeposited': initialBalance
  };
  
  const user = await User.create(userData);
  
  // Create transaction record for initial balance
  if (initialBalance > 0) {
    await Transaction.create({
      transactionId: Transaction.generateTransactionId('deposit'),
      userId: user._id,
      type: 'deposit',
      category: 'wallet',
      amount: initialBalance,
      direction: 'credit',
      balanceBefore: 0,
      balanceAfter: initialBalance,
      remarks: `Initial balance credited by ${req.user.username}`,
      performedBy: {
        userId: req.user._id,
        username: req.user.username,
        role: req.user.role
      },
      ipAddress: req.ip
    });
  }
  
  res.status(201).json({
    success: true,
    message: `${role === 'user' ? 'User' : 'Agent'} created successfully`,
    data: {
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        wallet: user.wallet,
        referralCode: user.referralCode
      }
    }
  });
}));

/**
 * @route   PUT /api/admin/users/:userId/status
 * @desc    Update user status (suspend/activate/block)
 * @access  Private (Master+)
 */
router.put('/users/:userId/status', [
  authenticate,
  isMaster,
  canManageUser,
  body('status')
    .isIn(['active', 'suspended', 'blocked'])
    .withMessage('Invalid status'),
  body('reason')
    .optional()
    .trim()
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }
  
  const { status, reason } = req.body;
  const { userId } = req.params;
  
  const user = await User.findByIdAndUpdate(
    userId,
    { status },
    { new: true }
  );
  
  res.json({
    success: true,
    message: `User ${status === 'active' ? 'activated' : status} successfully`,
    data: {
      user: {
        id: user._id,
        username: user.username,
        status: user.status
      },
      reason: reason || null
    }
  });
}));

// ============================================
// COIN WALLET MANAGEMENT
// ============================================

/**
 * @route   POST /api/admin/users/:userId/deposit
 * @desc    Deposit coins to user wallet
 * @access  Private (Master+)
 */
router.post('/users/:userId/deposit', [
  authenticate,
  isMaster,
  canManageUser,
  body('amount')
    .isFloat({ min: 1 })
    .withMessage('Amount must be at least 1'),
  body('remarks')
    .optional()
    .trim()
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }
  
  const { amount, remarks } = req.body;
  const { userId } = req.params;
  const user = req.targetUser;
  
  const balanceBefore = user.wallet.balance;
  
  // Add coins to wallet
  user.wallet.balance += amount;
  user.wallet.totalDeposited += amount;
  await user.save();
  
  // Create transaction record
  const transaction = await Transaction.create({
    transactionId: Transaction.generateTransactionId('deposit'),
    userId: user._id,
    type: 'deposit',
    category: 'wallet',
    amount: amount,
    direction: 'credit',
    balanceBefore,
    balanceAfter: user.wallet.balance,
    remarks: remarks || `Coins deposited by ${req.user.username}`,
    performedBy: {
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role
    },
    ipAddress: req.ip
  });
  
  res.json({
    success: true,
    message: `${amount} coins deposited successfully`,
    data: {
      user: {
        id: user._id,
        username: user.username,
        wallet: user.wallet
      },
      transaction: {
        id: transaction._id,
        transactionId: transaction.transactionId,
        amount: transaction.amount,
        balanceAfter: transaction.balanceAfter,
        remarks: transaction.remarks,
        createdAt: transaction.createdAt
      }
    }
  });
}));

/**
 * @route   POST /api/admin/users/:userId/withdraw
 * @desc    Withdraw coins from user wallet
 * @access  Private (Master+)
 */
router.post('/users/:userId/withdraw', [
  authenticate,
  isMaster,
  canManageUser,
  body('amount')
    .isFloat({ min: 1 })
    .withMessage('Amount must be at least 1'),
  body('remarks')
    .optional()
    .trim()
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }
  
  const { amount, remarks } = req.body;
  const { userId } = req.params;
  const user = req.targetUser;
  
  // Check sufficient balance
  if (user.wallet.balance < amount) {
    throw new AppError(
      `Insufficient balance. Available: ${user.wallet.balance}`,
      400
    );
  }
  
  const balanceBefore = user.wallet.balance;
  
  // Deduct coins from wallet
  user.wallet.balance -= amount;
  user.wallet.totalWithdrawn += amount;
  await user.save();
  
  // Create transaction record
  const transaction = await Transaction.create({
    transactionId: Transaction.generateTransactionId('withdraw'),
    userId: user._id,
    type: 'withdraw',
    category: 'wallet',
    amount: amount,
    direction: 'debit',
    balanceBefore,
    balanceAfter: user.wallet.balance,
    remarks: remarks || `Coins withdrawn by ${req.user.username}`,
    performedBy: {
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role
    },
    ipAddress: req.ip
  });
  
  res.json({
    success: true,
    message: `${amount} coins withdrawn successfully`,
    data: {
      user: {
        id: user._id,
        username: user.username,
        wallet: user.wallet
      },
      transaction: {
        id: transaction._id,
        transactionId: transaction.transactionId,
        amount: transaction.amount,
        balanceAfter: transaction.balanceAfter,
        remarks: transaction.remarks,
        createdAt: transaction.createdAt
      }
    }
  });
}));

/**
 * @route   POST /api/admin/users/:userId/adjust
 * @desc    Adjust user balance (add/deduct)
 * @access  Private (Super Admin only)
 */
router.post('/users/:userId/adjust', [
  authenticate,
  isSuperAdmin,
  body('amount')
    .isFloat()
    .withMessage('Amount is required'),
  body('type')
    .isIn(['add', 'deduct'])
    .withMessage('Type must be add or deduct'),
  body('remarks')
    .trim()
    .notEmpty()
    .withMessage('Remarks are required for adjustments')
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }
  
  const { amount, type, remarks } = req.body;
  const { userId } = req.params;
  
  const user = await User.findById(userId);
  
  if (!user) {
    throw new AppError('User not found', 404);
  }
  
  const balanceBefore = user.wallet.balance;
  
  if (type === 'add') {
    user.wallet.balance += amount;
  } else {
    if (user.wallet.balance < amount) {
      throw new AppError('Insufficient balance for deduction', 400);
    }
    user.wallet.balance -= amount;
  }
  
  await user.save();
  
  // Create transaction record
  const transaction = await Transaction.create({
    transactionId: Transaction.generateTransactionId('adjustment'),
    userId: user._id,
    type: 'adjustment',
    category: 'wallet',
    amount: amount,
    direction: type === 'add' ? 'credit' : 'debit',
    balanceBefore,
    balanceAfter: user.wallet.balance,
    remarks: remarks,
    performedBy: {
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role
    },
    ipAddress: req.ip
  });
  
  res.json({
    success: true,
    message: `Balance ${type === 'add' ? 'added' : 'deducted'} successfully`,
    data: {
      user: {
        id: user._id,
        username: user.username,
        wallet: user.wallet
      },
      transaction: {
        id: transaction._id,
        transactionId: transaction.transactionId,
        amount: transaction.amount,
        type,
        balanceAfter: transaction.balanceAfter,
        remarks: transaction.remarks,
        createdAt: transaction.createdAt
      }
    }
  });
}));

// ============================================
// TRANSACTION HISTORY / LEDGER
// ============================================

/**
 * @route   GET /api/admin/transactions
 * @desc    Get all transactions with filters
 * @access  Private (Master+)
 */
router.get('/transactions', 
  authenticate, 
  isMaster, 
  asyncHandler(async (req, res) => {
    const { 
      page = 1, 
      limit = 20, 
      userId,
      type,
      fromDate,
      toDate,
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = req.query;
    
    const query = {};
    
    // User filter
    if (userId) {
      query.userId = userId;
    }
    
    // Type filter
    if (type) {
      query.type = type;
    }
    
    // Date range filter
    if (fromDate || toDate) {
      query.createdAt = {};
      if (fromDate) query.createdAt.$gte = new Date(fromDate);
      if (toDate) query.createdAt.$lte = new Date(toDate);
    }
    
    // Sorting
    const sort = {};
    sort[sortBy] = sortOrder === 'asc' ? 1 : -1;
    
    // Pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const [transactions, total] = await Promise.all([
      Transaction.find(query)
        .populate('userId', 'username fullName')
        .sort(sort)
        .skip(skip)
        .limit(parseInt(limit)),
      Transaction.countDocuments(query)
    ]);
    
    res.json({
      success: true,
      data: {
        transactions,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / parseInt(limit))
        }
      }
    });
  })
);

/**
 * @route   GET /api/admin/users/:userId/transactions
 * @desc    Get user transaction history
 * @access  Private (Master+)
 */
router.get('/users/:userId/transactions', 
  authenticate, 
  isMaster,
  canManageUser,
  asyncHandler(async (req, res) => {
    const { page = 1, limit = 20, type } = req.query;
    const { userId } = req.params;
    
    const query = { userId };
    if (type) query.type = type;
    
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const [transactions, total] = await Promise.all([
      Transaction.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit)),
      Transaction.countDocuments(query)
    ]);
    
    res.json({
      success: true,
      data: {
        transactions,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / parseInt(limit))
        }
      }
    });
  })
);

module.exports = router;
