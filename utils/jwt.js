const jwt = require('jsonwebtoken');

// ============================================
// JWT UTILITIES - Panther369
// ============================================

/**
 * Generate JWT Token
 * @param {Object} payload - Data to encode
 * @param {string} expiresIn - Token expiration time
 * @returns {string} JWT Token
 */
const generateToken = (payload, expiresIn = process.env.JWT_EXPIRE || '7d') => {
  return jwt.sign(payload, process.env.JWT_SECRET, { expiresIn });
};

/**
 * Generate Access Token for user
 * @param {Object} user - User document
 * @returns {string} JWT Access Token
 */
const generateAccessToken = (user) => {
  const payload = {
    id: user._id,
    username: user.username,
    email: user.email,
    role: user.role
  };
  
  return generateToken(payload, '7d');
};

/**
 * Generate Refresh Token
 * @param {Object} user - User document
 * @returns {string} JWT Refresh Token
 */
const generateRefreshToken = (user) => {
  const payload = {
    id: user._id,
    type: 'refresh'
  };
  
  return generateToken(payload, '30d');
};

/**
 * Verify JWT Token
 * @param {string} token - JWT Token
 * @returns {Object} Decoded payload
 */
const verifyToken = (token) => {
  return jwt.verify(token, process.env.JWT_SECRET);
};

/**
 * Decode token without verification
 * @param {string} token - JWT Token
 * @returns {Object} Decoded payload
 */
const decodeToken = (token) => {
  return jwt.decode(token);
};

/**
 * Get token expiration time
 * @param {string} token - JWT Token
 * @returns {number} Expiration timestamp
 */
const getTokenExpiration = (token) => {
  const decoded = decodeToken(token);
  return decoded ? decoded.exp : null;
};

/**
 * Check if token is expired
 * @param {string} token - JWT Token
 * @returns {boolean}
 */
const isTokenExpired = (token) => {
  const exp = getTokenExpiration(token);
  if (!exp) return true;
  return Date.now() >= exp * 1000;
};

module.exports = {
  generateToken,
  generateAccessToken,
  generateRefreshToken,
  verifyToken,
  decodeToken,
  getTokenExpiration,
  isTokenExpired
};
