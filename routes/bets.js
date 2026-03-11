const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const { User, Bet, Transaction } = require('../models');
const { authenticate } = require('../middleware/auth');
const { asyncHandler, AppError } = require('../middleware/errorHandler');

// ============================================
// BETTING ROUTES - Panther369
// User Betting API
// ============================================

/**
 * @route   POST /api/bets/place
 * @desc    Place a new bet
 * @access  Private
 */
router.post('/place', [
  authenticate,
  body('matchId')
    .notEmpty()
    .withMessage('Match ID is required'),
  body('stake')
    .isFloat({ min: 1 })
    .withMessage('Stake must be at least 1'),
  body('odds')
    .isFloat({ min: 1.01 })
    .withMessage('Invalid odds'),
  body('selection')
    .notEmpty()
    .withMessage('Selection is required'),
  body('marketName')
    .notEmpty()
    .withMessage('Market name is required')
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }
  
  const {
    matchId,
    homeTeam,
    awayTeam,
    league,
    startTime,
    stake,
    odds,
    selection,
    selectionId,
    marketName,
    marketId,
    sport
  } = req.body;
  
  const user = await User.findById(req.user._id);
  
  // Check user status
  if (user.status !== 'active') {
    throw new AppError('Your account is not active', 403);
  }
  
  // Check betting limits
  if (stake < user.limits.minBet) {
    throw new AppError(`Minimum bet amount is ${user.limits.minBet}`, 400);
  }
  
  if (stake > user.limits.maxBet) {
    throw new AppError(`Maximum bet amount is ${user.limits.maxBet}`, 400);
  }
  
  // Check balance
  if (user.wallet.balance < stake) {
    throw new AppError('Insufficient balance', 400);
  }
  
  // Calculate potential win
  const potentialWin = stake * odds;
  
  // Generate bet ID
  const betId = Bet.generateBetId();
  
  // Create bet
  const bet = await Bet.create({
    betId,
    userId: user._id,
    sport: {
      id: sport?.id || 'unknown',
      name: sport?.name || 'Unknown',
      category: sport?.category || 'sports'
    },
    match: {
      matchId,
      homeTeam: {
        id: '',
        name: homeTeam,
        logo: ''
      },
      awayTeam: {
        id: '',
        name: awayTeam,
        logo: ''
      },
      league: league || 'Unknown',
      startTime: startTime ? new Date(startTime) : new Date()
    },
    market: {
      marketId: marketId || 'h2h',
      marketName,
      selection,
      selectionId: selectionId || selection,
      odds,
      oddsFormat: 'decimal'
    },
    stake,
    potentialWin,
    status: 'placed',
    ipAddress: req.ip,
    userAgent: req.headers['user-agent']
  });
  
  // Deduct stake from wallet
  const balanceBefore = user.wallet.balance;
  user.wallet.balance -= stake;
  user.wallet.totalWagered += stake;
  await user.save();
  
  // Create transaction record
  await Transaction.create({
    transactionId: Transaction.generateTransactionId('bet_placed'),
    userId: user._id,
    type: 'bet_placed',
    category: 'sports',
    amount: stake,
    direction: 'debit',
    balanceBefore,
    balanceAfter: user.wallet.balance,
    relatedEntity: {
      entityType: 'bet',
      entityId: bet.betId
    },
    remarks: `Bet placed on ${homeTeam} vs ${awayTeam} - ${selection} @ ${odds}`,
    ipAddress: req.ip
  });
  
  res.status(201).json({
    success: true,
    message: 'Bet placed successfully',
    data: {
      bet: {
        id: bet._id,
        betId: bet.betId,
        match: bet.match,
        market: bet.market,
        stake: bet.stake,
        potentialWin: bet.potentialWin,
        status: bet.status,
        createdAt: bet.createdAt
      },
      wallet: {
        balance: user.wallet.balance
      }
    }
  });
}));

/**
 * @route   POST /api/bets/place-multiple
 * @desc    Place multiple bets (accumulator)
 * @access  Private
 */
router.post('/place-multiple', [
  authenticate,
  body('selections')
    .isArray({ min: 2 })
    .withMessage('At least 2 selections required for multiple bet'),
  body('stake')
    .isFloat({ min: 1 })
    .withMessage('Stake must be at least 1')
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }
  
  const { selections, stake } = req.body;
  
  const user = await User.findById(req.user._id);
  
  // Check balance
  if (user.wallet.balance < stake) {
    throw new AppError('Insufficient balance', 400);
  }
  
  // Calculate total odds
  const totalOdds = selections.reduce((acc, sel) => acc * sel.odds, 1);
  const potentialWin = stake * totalOdds;
  
  // Generate bet ID
  const betId = Bet.generateBetId();
  
  // Create bet selections
  const betSelections = selections.map(sel => ({
    matchId: sel.matchId,
    homeTeam: sel.homeTeam,
    awayTeam: sel.awayTeam,
    marketName: sel.marketName,
    selection: sel.selection,
    odds: sel.odds,
    status: 'pending'
  }));
  
  // Create bet
  const bet = await Bet.create({
    betId,
    userId: user._id,
    betType: 'multiple',
    selections: betSelections,
    totalOdds,
    stake,
    potentialWin,
    status: 'placed',
    ipAddress: req.ip,
    userAgent: req.headers['user-agent']
  });
  
  // Deduct stake from wallet
  const balanceBefore = user.wallet.balance;
  user.wallet.balance -= stake;
  user.wallet.totalWagered += stake;
  await user.save();
  
  // Create transaction record
  await Transaction.create({
    transactionId: Transaction.generateTransactionId('bet_placed'),
    userId: user._id,
    type: 'bet_placed',
    category: 'sports',
    amount: stake,
    direction: 'debit',
    balanceBefore,
    balanceAfter: user.wallet.balance,
    relatedEntity: {
      entityType: 'bet',
      entityId: bet.betId
    },
    remarks: `Multiple bet placed with ${selections.length} selections @ ${totalOdds.toFixed(2)}`,
    ipAddress: req.ip
  });
  
  res.status(201).json({
    success: true,
    message: 'Multiple bet placed successfully',
    data: {
      bet: {
        id: bet._id,
        betId: bet.betId,
        betType: bet.betType,
        selections: bet.selections,
        totalOdds: bet.totalOdds,
        stake: bet.stake,
        potentialWin: bet.potentialWin,
        status: bet.status,
        createdAt: bet.createdAt
      },
      wallet: {
        balance: user.wallet.balance
      }
    }
  });
}));

/**
 * @route   GET /api/bets/my-bets
 * @desc    Get user's betting history
 * @access  Private
 */
router.get('/my-bets', 
  authenticate, 
  asyncHandler(async (req, res) => {
    const { 
      page = 1, 
      limit = 20, 
      status,
      fromDate,
      toDate
    } = req.query;
    
    const query = { userId: req.user._id };
    
    if (status) query.status = status;
    
    if (fromDate || toDate) {
      query.createdAt = {};
      if (fromDate) query.createdAt.$gte = new Date(fromDate);
      if (toDate) query.createdAt.$lte = new Date(toDate);
    }
    
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const [bets, total] = await Promise.all([
      Bet.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit)),
      Bet.countDocuments(query)
    ]);
    
    res.json({
      success: true,
      data: {
        bets,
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
 * @route   GET /api/bets/:betId
 * @desc    Get bet details
 * @access  Private
 */
router.get('/:betId', 
  authenticate, 
  asyncHandler(async (req, res) => {
    const { betId } = req.params;
    
    const bet = await Bet.findOne({
      $or: [{ _id: betId }, { betId }],
      userId: req.user._id
    });
    
    if (!bet) {
      throw new AppError('Bet not found', 404);
    }
    
    res.json({
      success: true,
      data: { bet }
    });
  })
);

/**
 * @route   GET /api/bets/stats/summary
 * @desc    Get user's betting statistics
 * @access  Private
 */
router.get('/stats/summary', 
  authenticate, 
  asyncHandler(async (req, res) => {
    const stats = await Bet.getUserStats(req.user._id);
    
    res.json({
      success: true,
      data: { stats }
    });
  })
);

/**
 * @route   POST /api/bets/:betId/cashout
 * @desc    Cashout a bet (if available)
 * @access  Private
 */
router.post('/:betId/cashout', 
  authenticate, 
  asyncHandler(async (req, res) => {
    const { betId } = req.params;
    
    const bet = await Bet.findOne({
      $or: [{ _id: betId }, { betId }],
      userId: req.user._id
    });
    
    if (!bet) {
      throw new AppError('Bet not found', 404);
    }
    
    if (bet.status !== 'placed') {
      throw new AppError('Bet cannot be cashed out', 400);
    }
    
    if (!bet.cashout.isAvailable) {
      throw new AppError('Cashout not available for this bet', 400);
    }
    
    const user = await User.findById(req.user._id);
    
    // Process cashout
    const cashoutAmount = bet.cashout.amount;
    const balanceBefore = user.wallet.balance;
    
    user.wallet.balance += cashoutAmount;
    await user.save();
    
    // Update bet
    bet.status = 'cashout';
    bet.cashout.cashedOutAt = new Date();
    await bet.save();
    
    // Create transaction
    await Transaction.create({
      transactionId: Transaction.generateTransactionId('cashout'),
      userId: user._id,
      type: 'cashout',
      category: 'sports',
      amount: cashoutAmount,
      direction: 'credit',
      balanceBefore,
      balanceAfter: user.wallet.balance,
      relatedEntity: {
        entityType: 'bet',
        entityId: bet.betId
      },
      remarks: `Cashout for bet ${bet.betId}`,
      ipAddress: req.ip
    });
    
    res.json({
      success: true,
      message: 'Cashout successful',
      data: {
        cashoutAmount,
        wallet: {
          balance: user.wallet.balance
        }
      }
    });
  })
);

// ============================================
// ADMIN BET MANAGEMENT
// ============================================

/**
 * @route   GET /api/bets/admin/all
 * @desc    Get all bets (Admin only)
 * @access  Private (Master+)
 */
router.get('/admin/all', 
  authenticate, 
  asyncHandler(async (req, res) => {
    // Check if user is master or higher
    if (!['superadmin', 'master'].includes(req.user.role)) {
      throw new AppError('Access denied', 403);
    }
    
    const { 
      page = 1, 
      limit = 50, 
      status,
      userId,
      fromDate,
      toDate
    } = req.query;
    
    const query = {};
    
    if (status) query.status = status;
    if (userId) query.userId = userId;
    
    if (fromDate || toDate) {
      query.createdAt = {};
      if (fromDate) query.createdAt.$gte = new Date(fromDate);
      if (toDate) query.createdAt.$lte = new Date(toDate);
    }
    
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const [bets, total] = await Promise.all([
      Bet.find(query)
        .populate('userId', 'username fullName')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit)),
      Bet.countDocuments(query)
    ]);
    
    res.json({
      success: true,
      data: {
        bets,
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
 * @route   POST /api/bets/admin/:betId/settle
 * @desc    Settle a bet (Admin only)
 * @access  Private (Master+)
 */
router.post('/admin/:betId/settle', [
  authenticate,
  body('result')
    .isIn(['win', 'loss', 'void'])
    .withMessage('Result must be win, loss, or void'),
  body('winAmount')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Win amount must be positive')
], asyncHandler(async (req, res) => {
  // Check if user is master or higher
  if (!['superadmin', 'master'].includes(req.user.role)) {
    throw new AppError('Access denied', 403);
  }
  
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }
  
  const { betId } = req.params;
  const { result, winAmount = 0 } = req.body;
  
  const bet = await Bet.findOne({
    $or: [{ _id: betId }, { betId }]
  });
  
  if (!bet) {
    throw new AppError('Bet not found', 404);
  }
  
  if (bet.status === 'settled' || bet.status === 'won' || bet.status === 'lost') {
    throw new AppError('Bet already settled', 400);
  }
  
  const user = await User.findById(bet.userId);
  
  if (result === 'win') {
    const finalWinAmount = winAmount || bet.potentialWin;
    const balanceBefore = user.wallet.balance;
    
    user.wallet.balance += finalWinAmount;
    user.wallet.totalWon += finalWinAmount;
    await user.save();
    
    await bet.settle(true, finalWinAmount, req.user._id);
    
    // Create transaction
    await Transaction.create({
      transactionId: Transaction.generateTransactionId('bet_won'),
      userId: user._id,
      type: 'bet_won',
      category: 'sports',
      amount: finalWinAmount,
      direction: 'credit',
      balanceBefore,
      balanceAfter: user.wallet.balance,
      relatedEntity: {
        entityType: 'bet',
        entityId: bet.betId
      },
      remarks: `Bet won: ${bet.match.homeTeam.name} vs ${bet.match.awayTeam.name}`,
      performedBy: {
        userId: req.user._id,
        username: req.user.username,
        role: req.user.role
      }
    });
    
    res.json({
      success: true,
      message: 'Bet settled as win',
      data: {
        bet,
        winAmount: finalWinAmount
      }
    });
  } else if (result === 'void') {
    // Refund stake
    const balanceBefore = user.wallet.balance;
    
    user.wallet.balance += bet.stake;
    await user.save();
    
    bet.status = 'void';
    await bet.save();
    
    // Create transaction
    await Transaction.create({
      transactionId: Transaction.generateTransactionId('bet_cancelled'),
      userId: user._id,
      type: 'bet_cancelled',
      category: 'sports',
      amount: bet.stake,
      direction: 'credit',
      balanceBefore,
      balanceAfter: user.wallet.balance,
      relatedEntity: {
        entityType: 'bet',
        entityId: bet.betId
      },
      remarks: `Bet voided: ${bet.match.homeTeam.name} vs ${bet.match.awayTeam.name}`,
      performedBy: {
        userId: req.user._id,
        username: req.user.username,
        role: req.user.role
      }
    });
    
    res.json({
      success: true,
      message: 'Bet voided and stake refunded',
      data: { bet }
    });
  } else {
    // Loss
    await bet.settle(false, 0, req.user._id);
    
    // Create transaction for loss (record keeping)
    await Transaction.create({
      transactionId: Transaction.generateTransactionId('bet_lost'),
      userId: user._id,
      type: 'bet_lost',
      category: 'sports',
      amount: bet.stake,
      direction: 'debit',
      balanceBefore: user.wallet.balance,
      balanceAfter: user.wallet.balance,
      relatedEntity: {
        entityType: 'bet',
        entityId: bet.betId
      },
      remarks: `Bet lost: ${bet.match.homeTeam.name} vs ${bet.match.awayTeam.name}`,
      performedBy: {
        userId: req.user._id,
        username: req.user.username,
        role: req.user.role
      }
    });
    
    res.json({
      success: true,
      message: 'Bet settled as loss',
      data: { bet }
    });
  }
}));

module.exports = router;
