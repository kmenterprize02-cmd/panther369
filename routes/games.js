const express = require('express');
const router = express.Router();
const { authenticate, optionalAuth } = require('../middleware/auth');
const { asyncHandler, AppError } = require('../middleware/errorHandler');
const { Game, User, Transaction } = require('../models');
const { generateAccessToken } = require('../utils/jwt');

// ============================================
// GAMES ROUTES - Panther369
// Casino & Mini-Games API
// ============================================

/**
 * @route   GET /api/games
 * @desc    Get all active games
 * @access  Public
 */
router.get('/', asyncHandler(async (req, res) => {
  const { category, featured, popular } = req.query;
  
  const query = { status: 'active' };
  
  if (category) query.category = category;
  if (featured === 'true') query.isFeatured = true;
  if (popular === 'true') query.isPopular = true;
  
  const games = await Game.find(query)
    .sort({ displayOrder: 1, name: 1 });
  
  res.json({
    success: true,
    data: {
      games,
      total: games.length
    }
  });
}));

/**
 * @route   GET /api/games/featured
 * @desc    Get featured games
 * @access  Public
 */
router.get('/featured', asyncHandler(async (req, res) => {
  const games = await Game.getFeaturedGames();
  
  res.json({
    success: true,
    data: {
      games,
      total: games.length
    }
  });
}));

/**
 * @route   GET /api/games/categories
 * @desc    Get game categories
 * @access  Public
 */
router.get('/categories', asyncHandler(async (req, res) => {
  const categories = [
    { id: 'crash', name: 'Crash Games', icon: '🚀' },
    { id: 'card', name: 'Card Games', icon: '🃏' },
    { id: 'arcade', name: 'Arcade', icon: '🎮' },
    { id: 'slots', name: 'Slots', icon: '🎰' },
    { id: 'table', name: 'Table Games', icon: '🎲' },
    { id: 'live', name: 'Live Casino', icon: '🎪' }
  ];
  
  res.json({
    success: true,
    data: { categories }
  });
}));

/**
 * @route   GET /api/games/:gameId
 * @desc    Get game details
 * @access  Public
 */
router.get('/:gameId', asyncHandler(async (req, res) => {
  const { gameId } = req.params;
  
  const game = await Game.findOne({
    $or: [{ _id: gameId }, { gameId }, { code: gameId }]
  });
  
  if (!game) {
    throw new AppError('Game not found', 404);
  }
  
  res.json({
    success: true,
    data: { game }
  });
}));

/**
 * @route   POST /api/games/:gameId/launch
 * @desc    Launch game and get session URL
 * @access  Private
 */
router.post('/:gameId/launch', 
  authenticate, 
  asyncHandler(async (req, res) => {
    const { gameId } = req.params;
    const { demo = false } = req.body;
    
    const game = await Game.findOne({
      $or: [{ _id: gameId }, { gameId }, { code: gameId }]
    });
    
    if (!game) {
      throw new AppError('Game not found', 404);
    }
    
    if (game.status !== 'active') {
      throw new AppError('Game is currently unavailable', 400);
    }
    
    // Check if user can play (not in demo mode)
    if (!demo) {
      const user = await User.findById(req.user._id);
      
      if (user.wallet.balance < game.settings.minBet) {
        throw new AppError('Insufficient balance to play', 400);
      }
    }
    
    // Generate game session token
    const sessionToken = generateAccessToken({
      id: req.user._id,
      gameId: game.gameId,
      demo: demo,
      timestamp: Date.now()
    });
    
    // Build game URL with authentication
    const gameUrl = buildGameUrl(game, req.user, sessionToken, demo);
    
    res.json({
      success: true,
      data: {
        game: {
          id: game._id,
          gameId: game.gameId,
          name: game.name,
          category: game.category
        },
        session: {
          token: sessionToken,
          gameUrl,
          demo
        }
      }
    });
  })
);

/**
 * @route   POST /api/games/:gameId/bet
 * @desc    Place a bet in a game
 * @access  Private
 */
router.post('/:gameId/bet', 
  authenticate, 
  asyncHandler(async (req, res) => {
    const { gameId } = req.params;
    const { amount } = req.body;
    
    if (!amount || amount <= 0) {
      throw new AppError('Invalid bet amount', 400);
    }
    
    const game = await Game.findOne({
      $or: [{ _id: gameId }, { gameId }, { code: gameId }]
    });
    
    if (!game) {
      throw new AppError('Game not found', 404);
    }
    
    // Validate bet limits
    if (amount < game.settings.minBet) {
      throw new AppError(`Minimum bet is ${game.settings.minBet}`, 400);
    }
    
    if (amount > game.settings.maxBet) {
      throw new AppError(`Maximum bet is ${game.settings.maxBet}`, 400);
    }
    
    const user = await User.findById(req.user._id);
    
    if (user.wallet.balance < amount) {
      throw new AppError('Insufficient balance', 400);
    }
    
    // Deduct bet amount
    const balanceBefore = user.wallet.balance;
    user.wallet.balance -= amount;
    await user.save();
    
    // Create transaction
    const transaction = await Transaction.create({
      transactionId: Transaction.generateTransactionId('game_loss'),
      userId: user._id,
      type: 'game_loss',
      category: 'casino',
      amount: amount,
      direction: 'debit',
      balanceBefore,
      balanceAfter: user.wallet.balance,
      relatedEntity: {
        entityType: 'game',
        entityId: game.gameId
      },
      remarks: `Bet placed in ${game.name}`,
      ipAddress: req.ip
    });
    
    // Update game stats
    await Game.updateStats(game.gameId, amount, 0);
    
    res.json({
      success: true,
      data: {
        bet: {
          amount,
          game: game.name,
          transactionId: transaction.transactionId
        },
        wallet: {
          balance: user.wallet.balance
        }
      }
    });
  })
);

/**
 * @route   POST /api/games/:gameId/win
 * @desc    Credit win amount from game
 * @access  Private (Internal - called by game provider)
 */
router.post('/:gameId/win', 
  authenticate, 
  asyncHandler(async (req, res) => {
    const { gameId } = req.params;
    const { amount, roundId } = req.body;
    
    if (!amount || amount <= 0) {
      throw new AppError('Invalid win amount', 400);
    }
    
    const game = await Game.findOne({
      $or: [{ _id: gameId }, { gameId }, { code: gameId }]
    });
    
    if (!game) {
      throw new AppError('Game not found', 404);
    }
    
    const user = await User.findById(req.user._id);
    
    // Credit win amount
    const balanceBefore = user.wallet.balance;
    user.wallet.balance += amount;
    user.wallet.totalWon += amount;
    await user.save();
    
    // Create transaction
    const transaction = await Transaction.create({
      transactionId: Transaction.generateTransactionId('game_win'),
      userId: user._id,
      type: 'game_win',
      category: 'casino',
      amount: amount,
      direction: 'credit',
      balanceBefore,
      balanceAfter: user.wallet.balance,
      relatedEntity: {
        entityType: 'game',
        entityId: game.gameId
      },
      remarks: `Win in ${game.name}${roundId ? ` (Round: ${roundId})` : ''}`,
      metadata: { roundId },
      ipAddress: req.ip
    });
    
    // Update game stats
    await Game.updateStats(game.gameId, 0, amount);
    
    res.json({
      success: true,
      data: {
        win: {
          amount,
          game: game.name,
          transactionId: transaction.transactionId
        },
        wallet: {
          balance: user.wallet.balance
        }
      }
    });
  })
);

/**
 * @route   GET /api/games/session/validate
 * @desc    Validate game session token
 * @access  Public (Called by game iframe)
 */
router.get('/session/validate', asyncHandler(async (req, res) => {
  const { token } = req.query;
  
  if (!token) {
    throw new AppError('Token required', 400);
  }
  
  try {
    const decoded = require('../utils/jwt').verifyToken(token);
    
    const user = await User.findById(decoded.id).select('-password');
    
    if (!user || user.status !== 'active') {
      throw new AppError('Invalid session', 401);
    }
    
    res.json({
      success: true,
      data: {
        valid: true,
        user: {
          id: user._id,
          username: user.username,
          balance: user.wallet.balance,
          demo: decoded.demo || false
        }
      }
    });
  } catch (error) {
    throw new AppError('Invalid or expired token', 401);
  }
}));

// ============================================
// ADMIN GAME MANAGEMENT
// ============================================

/**
 * @route   POST /api/games/admin/create
 * @desc    Create new game (Admin only)
 * @access  Private (Super Admin)
 */
router.post('/admin/create', 
  authenticate, 
  asyncHandler(async (req, res) => {
    if (req.user.role !== 'superadmin') {
      throw new AppError('Access denied', 403);
    }
    
    const gameData = req.body;
    
    // Generate game ID
    gameData.gameId = `GAME${Date.now().toString(36).toUpperCase()}`;
    
    const game = await Game.create(gameData);
    
    res.status(201).json({
      success: true,
      message: 'Game created successfully',
      data: { game }
    });
  })
);

/**
 * @route   PUT /api/games/admin/:gameId
 * @desc    Update game (Admin only)
 * @access  Private (Super Admin)
 */
router.put('/admin/:gameId', 
  authenticate, 
  asyncHandler(async (req, res) => {
    if (req.user.role !== 'superadmin') {
      throw new AppError('Access denied', 403);
    }
    
    const { gameId } = req.params;
    const updateData = req.body;
    
    const game = await Game.findOneAndUpdate(
      { $or: [{ _id: gameId }, { gameId }] },
      updateData,
      { new: true }
    );
    
    if (!game) {
      throw new AppError('Game not found', 404);
    }
    
    res.json({
      success: true,
      message: 'Game updated successfully',
      data: { game }
    });
  })
);

// ============================================
// HELPER FUNCTIONS
// ============================================

/**
 * Build game URL with authentication parameters
 * @param {Object} game - Game document
 * @param {Object} user - User document
 * @param {string} token - Session token
 * @param {boolean} demo - Demo mode
 * @returns {string} Game URL
 */
const buildGameUrl = (game, user, token, demo = false) => {
  // If game has custom URL, use it
  if (game.gameUrl) {
    const url = new URL(game.gameUrl);
    url.searchParams.append('token', token);
    url.searchParams.append('userId', user._id);
    url.searchParams.append('username', user.username);
    url.searchParams.append('balance', demo ? 10000 : user.wallet.balance);
    url.searchParams.append('currency', 'COINS');
    url.searchParams.append('demo', demo ? 'true' : 'false');
    url.searchParams.append('lang', 'en');
    return url.toString();
  }
  
  // Default internal game URL
  return `/games/play/${game.code}?token=${token}&demo=${demo}`;
};

module.exports = router;
