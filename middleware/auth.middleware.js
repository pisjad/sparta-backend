const jwt = require('jsonwebtoken');
const config = require('../config/env');
const apiResponse = require('../utils/apiResponse');

/**
 * Enhanced JWT Authentication Middleware
 * Supports both httpOnly cookies and Authorization header for backward compatibility
 * Implements proper error handling and security best practices
 */
const authenticateJWT = (req, res, next) => {
    let token = null;
    
    // Priority 1: Check httpOnly cookie (most secure)
    if (req.cookies && req.cookies.accessToken) {
        token = req.cookies.accessToken;
    }
    
    // Priority 2: Check Authorization header (backward compatibility)
    if (!token) {
        const authHeader = req.headers.authorization;
        if (authHeader && authHeader.startsWith('Bearer ')) {
            token = authHeader.split(' ')[1];
        }
    }
    
    // No token found
    if (!token) {
        return res.status(401).json(apiResponse.unauthorized('Access token is required'));
    }
    
    // Verify token
    jwt.verify(token, config.JWT_SECRET, (err, decoded) => {
        if (err) {
            console.error('JWT verification error:', err.message);
            
            if (err.name === 'TokenExpiredError') {
                return res.status(401).json(apiResponse.unauthorized('Access token has expired', 'TOKEN_EXPIRED'));
            }
            
            if (err.name === 'JsonWebTokenError') {
                return res.status(401).json(apiResponse.unauthorized('Invalid access token', 'TOKEN_INVALID'));
            }
            
            if (err.name === 'NotBeforeError') {
                return res.status(401).json(apiResponse.unauthorized('Token not active yet', 'TOKEN_NOT_ACTIVE'));
            }
            
            return res.status(401).json(apiResponse.unauthorized('Token verification failed', 'TOKEN_ERROR'));
        }
        
        // Validate token payload
        if (!decoded.nik) {
            return res.status(401).json(apiResponse.unauthorized('Invalid token payload', 'TOKEN_PAYLOAD_INVALID'));
        }
        
        // Add user info to request
        req.user = {
            nik: decoded.nik,
            role: decoded.role || 'user',
            iat: decoded.iat,
            exp: decoded.exp
        };
        
        next();
    });
};

/**
 * Optional Authentication Middleware
 * Sets req.user if valid token is provided, but doesn't block request if not
 */
const optionalAuth = (req, res, next) => {
    let token = null;
    
    // Check cookie first
    if (req.cookies && req.cookies.accessToken) {
        token = req.cookies.accessToken;
    }
    
    // Check Authorization header
    if (!token) {
        const authHeader = req.headers.authorization;
        if (authHeader && authHeader.startsWith('Bearer ')) {
            token = authHeader.split(' ')[1];
        }
    }
    
    if (!token) {
        req.user = null;
        return next();
    }
    
    jwt.verify(token, config.JWT_SECRET, (err, decoded) => {
        if (err) {
            req.user = null;
        } else {
            req.user = {
                nik: decoded.nik,
                role: decoded.role || 'user',
                iat: decoded.iat,
                exp: decoded.exp
            };
        }
        next();
    });
};

/**
 * Role-based Authorization Middleware
 * Checks if authenticated user has required role(s)
 */
const requireRole = (roles) => {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json(apiResponse.unauthorized('Authentication required'));
        }
        
        const userRoles = Array.isArray(req.user.role) ? req.user.role : [req.user.role];
        const requiredRoles = Array.isArray(roles) ? roles : [roles];
        
        const hasRequiredRole = requiredRoles.some(role => userRoles.includes(role));
        
        if (!hasRequiredRole) {
            return res.status(403).json(apiResponse.forbidden(`Required role: ${requiredRoles.join(' or ')}`));
        }
        
        next();
    };
};

/**
 * Admin Authorization Middleware
 * Shortcut for admin-only access
 */
const requireAdmin = requireRole(['admin', 'Management', 'Sales']);

/**
 * Refresh Token Verification Middleware
 * For refresh token endpoints
 */
const verifyRefreshToken = (req, res, next) => {
    let refreshToken = null;
    
    // Check cookie first
    if (req.cookies && req.cookies.refreshToken) {
        refreshToken = req.cookies.refreshToken;
    }
    
    // Check request body
    if (!refreshToken && req.body && req.body.refreshToken) {
        refreshToken = req.body.refreshToken;
    }
    
    if (!refreshToken) {
        return res.status(401).json(apiResponse.unauthorized('Refresh token is required'));
    }
    
    jwt.verify(refreshToken, config.JWT_REFRESH_SECRET, (err, decoded) => {
        if (err) {
            console.error('Refresh token verification error:', err.message);
            return res.status(401).json(apiResponse.unauthorized('Invalid or expired refresh token'));
        }
        
        req.refreshUser = {
            nik: decoded.nik,
            role: decoded.role || 'user'
        };
        
        next();
    });
};

/**
 * Token Blacklist Middleware (for enhanced security)
 * Check if token is blacklisted (for logout functionality)
 */
const checkBlacklist = (req, res, next) => {
    // This would check against a blacklist stored in Redis/Database
    // For now, we'll skip this implementation
    next();
};

module.exports = {
    authenticateJWT,
    optionalAuth,
    requireRole,
    requireAdmin,
    verifyRefreshToken,
    checkBlacklist,
    // Legacy aliases for backward compatibility
    isAdmin: requireAdmin,
    hasRole: requireRole
}; 