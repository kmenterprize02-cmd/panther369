const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const { Transaction } = require('../models');

// ============================================
// TRANSACTION ROUTES - Panther369
// User Transaction History / Passbook
// ============================================

/**
 * @route   GET /api/transactions/my-transactions
 * @desc    Get user's transaction history
 * @access  Private
 */
router.get('/my-transactions', 
  authenticate, 
  asyncHandler(async (req, res) => {
    const { 
      page = 1, 
      limit = 20, 
      type,
      types,
      category,
      fromDate,
      toDate,
      direction
    } = req.query;
    
    const options = {
      page: parseInt(page),
      limit: parseInt(limit)
    };
    
    if (type) options.type = type;
    if (types) options.types = types.split(',');
    if (category) options.category = category;
    if (fromDate) options.fromDate = fromDate;
    if (toDate) options.toDate = toDate;
    if (direction) options.direction = direction;
    
    const transactions = await Transaction.getUserHistory(req.user._id, options);
    
    // Get total count for pagination
    const countQuery = { userId: req.user._id };
    if (type) countQuery.type = type;
    if (types) countQuery.type = { $in: types.split(',') };
    if (category) countQuery.category = category;
    if (direction) countQuery.direction = direction;
    if (fromDate || toDate) {
      countQuery.createdAt = {};
      if (fromDate) countQuery.createdAt.$gte = new Date(fromDate);
      if (toDate) countQuery.createdAt.$lte = new Date(toDate);
    }
    
    const total = await Transaction.countDocuments(countQuery);
    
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
 * @route   GET /api/transactions/summary
 * @desc    Get transaction summary for user
 * @access  Private
 */
router.get('/summary', 
  authenticate, 
  asyncHandler(async (req, res) => {
    const { days = 30 } = req.query;
    
    const [balanceSummary, typeStats] = await Promise.all([
      Transaction.getBalanceSummary(req.user._id),
      Transaction.getStatsByType(req.user._id, parseInt(days))
    ]);
    
    res.json({
      success: true,
      data: {
        balance: balanceSummary,
        byType: typeStats,
        period: {
          days: parseInt(days)
        }
      }
    });
  })
);

/**
 * @route   GET /api/transactions/:transactionId
 * @desc    Get transaction details
 * @access  Private
 */
router.get('/:transactionId', 
  authenticate, 
  asyncHandler(async (req, res) => {
    const { transactionId } = req.params;
    
    const transaction = await Transaction.findOne({
      $or: [
        { _id: transactionId },
        { transactionId }
      ],
      userId: req.user._id
    });
    
    if (!transaction) {
      return res.status(404).json({
        success: false,
        message: 'Transaction not found'
      });
    }
    
    res.json({
      success: true,
      data: { transaction }
    });
  })
);

/**
 * @route   GET /api/transactions/types/list
 * @desc    Get list of transaction types
 * @access  Private
 */
router.get('/types/list', 
  authenticate, 
  asyncHandler(async (req, res) => {
    const types = [
      { id: 'deposit', name: 'Deposit', category: 'wallet' },
      { id: 'withdraw', name: 'Withdrawal', category: 'wallet' },
      { id: 'bet_placed', name: 'Bet Placed', category: 'sports' },
      { id: 'bet_won', name: 'Bet Won', category: 'sports' },
      { id: 'bet_lost', name: 'Bet Lost', category: 'sports' },
      { id: 'bet_cancelled', name: 'Bet Cancelled', category: 'sports' },
      { id: 'bonus', name: 'Bonus', category: 'bonus' },
      { id: 'commission', name: 'Commission', category: 'wallet' },
      { id: 'transfer_in', name: 'Transfer In', category: 'wallet' },
      { id: 'transfer_out', name: 'Transfer Out', category: 'wallet' },
      { id: 'cashout', name: 'Cashout', category: 'sports' },
      { id: 'adjustment', name: 'Adjustment', category: 'wallet' },
      { id: 'game_win', name: 'Game Win', category: 'casino' },
      { id: 'game_loss', name: 'Game Loss', category: 'casino' }
    ];
    
    res.json({
      success: true,
      data: { types }
    });
  })
);

module.exports = router;
