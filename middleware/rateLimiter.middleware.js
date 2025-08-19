const config = require('../config/env');

// Simple in-memory rate limiter (for production, use Redis)
class RateLimiter {
    constructor() {
        this.clients = new Map();
        this.cleanupInterval = setInterval(() => this.cleanup(), 60000); // Clean up every minute
    }

    isAllowed(identifier, maxRequests = config.RATE_LIMIT_MAX, windowMs = config.RATE_LIMIT_WINDOW_MS) {
        const now = Date.now();
        const windowStart = now - windowMs;
        
        if (!this.clients.has(identifier)) {
            this.clients.set(identifier, []);
        }
        
        const requests = this.clients.get(identifier);
        
        // Remove old requests outside the window
        const validRequests = requests.filter(timestamp => timestamp > windowStart);
        
        if (validRequests.length >= maxRequests) {
            return false;
        }
        
        // Add current request
        validRequests.push(now);
        this.clients.set(identifier, validRequests);
        
        return true;
    }
    
    cleanup() {
        const now = Date.now();
        const windowMs = config.RATE_LIMIT_WINDOW_MS;
        
        for (const [identifier, requests] of this.clients.entries()) {
            const validRequests = requests.filter(timestamp => timestamp > now - windowMs);
            
            if (validRequests.length === 0) {
                this.clients.delete(identifier);
            } else {
                this.clients.set(identifier, validRequests);
            }
        }
    }
    
    getStats(identifier) {
        if (!this.clients.has(identifier)) {
            return { count: 0, remaining: config.RATE_LIMIT_MAX };
        }
        
        const requests = this.clients.get(identifier);
        const now = Date.now();
        const windowStart = now - config.RATE_LIMIT_WINDOW_MS;
        const validRequests = requests.filter(timestamp => timestamp > windowStart);
        
        return {
            count: validRequests.length,
            remaining: Math.max(0, config.RATE_LIMIT_MAX - validRequests.length)
        };
    }
}

const rateLimiter = new RateLimiter();

// General rate limiter middleware
const createRateLimiter = (options = {}) => {
    const maxRequests = options.max || config.RATE_LIMIT_MAX;
    const windowMs = options.windowMs || config.RATE_LIMIT_WINDOW_MS;
    const keyGenerator = options.keyGenerator || ((req) => req.ip);
    const skipSuccessfulRequests = options.skipSuccessfulRequests || false;
    const skipFailedRequests = options.skipFailedRequests || false;
    
    return (req, res, next) => {
        const identifier = keyGenerator(req);
        const stats = rateLimiter.getStats(identifier);
        
        // Set headers
        res.set('X-RateLimit-Limit', maxRequests);
        res.set('X-RateLimit-Remaining', stats.remaining);
        res.set('X-RateLimit-Reset', new Date(Date.now() + windowMs).toISOString());
        
        if (!rateLimiter.isAllowed(identifier, maxRequests, windowMs)) {
            return res.status(429).json({
                error: 'Too many requests',
                message: `Rate limit exceeded. Try again in ${Math.ceil(windowMs / 60000)} minutes.`,
                code: 'RATE_LIMIT_EXCEEDED'
            });
        }
        
        // Skip counting based on options
        const originalSend = res.send;
        res.send = function(data) {
            const shouldSkip = (skipSuccessfulRequests && res.statusCode < 400) ||
                             (skipFailedRequests && res.statusCode >= 400);
            
            if (shouldSkip) {
                // Remove the request from count
                const requests = rateLimiter.clients.get(identifier) || [];
                if (requests.length > 0) {
                    requests.pop(); // Remove the last request
                    rateLimiter.clients.set(identifier, requests);
                }
            }
            
            originalSend.call(this, data);
        };
        
        next();
    };
};

// Strict rate limiter for authentication endpoints
const authRateLimiter = createRateLimiter({
    max: 5, // 5 login attempts
    windowMs: 2 * 60 * 1000, // 2 minutes
    keyGenerator: (req) => `auth:${req.ip}:${req.body.nik || req.body.email || 'unknown'}`,
    skipSuccessfulRequests: true
});

// API rate limiter for general endpoints - DISABLED
const apiRateLimiter = (req, res, next) => {
    // Rate limiting disabled for API endpoints
    next();
};

// Upload rate limiter - DISABLED
const uploadRateLimiter = (req, res, next) => {
    // Rate limiting disabled for upload endpoints
    next();
};

module.exports = {
    rateLimiter,
    createRateLimiter,
    authRateLimiter,
    apiRateLimiter,
    uploadRateLimiter
}; 