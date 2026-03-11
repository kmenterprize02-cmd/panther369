const jwt = require('jsonwebtoken');
const { User } = require('../models');

// ============================================
// AUTHENTICATION MIDDLEWARE - Panther369
// ============================================

/**
 * Verify JWT Token and attach user to request
 */
const authenticate = async (req, res, next) => {
  try {
    // Get token from header
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: 'Access denied. No token provided.'
      });
    }
    
    const token = authHeader.split(' ')[1];
    
    // Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Find user
    const user = await User.findById(decoded.id).select('-password');
    
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'User not found. Token invalid.'
      });
    }
    
    // Check if user is active
    if (user.status !== 'active') {
      return res.status(403).json({
        success: false,
        message: `Account is ${user.status}. Please contact support.`
      });
    }
    
    // Attach user to request
    req.user = user;
    next();
    
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({
        success: false,
        message: 'Invalid token.'
      });
    }
    
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Token expired. Please login again.'
      });
    }
    
    console.error('Auth Middleware Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error in authentication.'
    });
  }
};

/**
 * Check if user has required role
 * @param {...string} roles - Allowed roles
 */
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required.'
      });
    }
    
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. Insufficient permissions.'
      });
    }
    
    next();
  };
};

/**
 * Check if user is Super Admin
 */
const isSuperAdmin = (req, res, next) => {
  if (!req.user || req.user.role !== 'superadmin') {
    return res.status(403).json({
      success: false,
      message: 'Access denied. Super Admin only.'
    });
  }
  next();
};

/**
 * Check if user is Master or higher
 */
const isMaster = (req, res, next) => {
  if (!req.user || !['superadmin', 'master'].includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      message: 'Access denied. Master or higher required.'
    });
  }
  next();
};

/**
 * Check if user is Agent or higher
 */
const isAgent = (req, res, next) => {
  if (!req.user || !['superadmin', 'master', 'agent'].includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      message: 'Access denied. Agent or higher required.'
    });
  }
  next();
};

/**
 * Optional authentication - attaches user if token valid, but doesn't require it
 */
const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next();
    }
    
    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select('-password');
    
    if (user && user.status === 'active') {
      req.user = user;
    }
    
    next();
  } catch (error) {
    next();
  }
};

/**
 * Check if user can manage target user (hierarchy check)
 */
const canManageUser = async (req, res, next) => {
  try {
    const { userId } = req.params;
    
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required.'
      });
    }
    
    // Super admin can manage anyone
    if (req.user.role === 'superadmin') {
      return next();
    }
    
    // Check if managing self
    if (req.user._id.toString() === userId) {
      return res.status(403).json({
        success: false,
        message: 'Cannot manage yourself.'
      });
    }
    
    // Find target user
    const targetUser = await User.findById(userId);
    
    if (!targetUser) {
      return res.status(404).json({
        success: false,
        message: 'Target user not found.'
      });
    }
    
    // Check hierarchy
    if (!targetUser.parentId || !targetUser.parentId.equals(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. Not your subordinate.'
      });
    }
    
    req.targetUser = targetUser;
    next();
    
  } catch (error) {
    console.error('Can Manage User Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error.'
    });
  }
};

module.exports = {
  authenticate,
  authorize,
  isSuperAdmin,
  isMaster,
  isAgent,
  optionalAuth,
  canManageUser
};
