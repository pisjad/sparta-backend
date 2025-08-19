const config = require('../config/env');

// Security Headers Middleware
const securityHeaders = (req, res, next) => {
    try {
        // Remove X-Powered-By header
        res.removeHeader('X-Powered-By');
        
        // Security headers
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('X-Frame-Options', 'DENY');
        res.setHeader('X-XSS-Protection', '1; mode=block');
        res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
        
        // Content Security Policy - Simplified for better compatibility
        const csp = [
            "default-src 'self'",
            "script-src 'self' 'unsafe-inline' 'unsafe-eval' https:",
            "style-src 'self' 'unsafe-inline' https:",
            "img-src 'self' data: https:",
            "font-src 'self' data: https:",
            "connect-src 'self' https: http://localhost:3000 http://localhost:3001 http://127.0.0.1:3000 http://127.0.0.1:3001 https://api.telkom.co.id https://maas-api.mytens.id https://carent-backend-prod-msacrm-prod.apps.kpaasjtn1.telkom.co.id",
            "frame-ancestors 'self'",
            "base-uri 'self'",
            "form-action 'self'"
        ].join('; ');
        
        res.setHeader('Content-Security-Policy', csp);
        
        // Strict Transport Security (HTTPS only)
        if (req.secure || req.get('x-forwarded-proto') === 'https') {
            res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
        }
        
        next();
    } catch (error) {
        console.error('Error in security headers middleware:', error);
        // Continue without security headers if there's an error
        next();
    }
};

// CORS Configuration
const corsOptions = {
    origin: function (origin, callback) {
        try {
            // Allow requests with no origin (like mobile apps or curl requests)
            if (!origin) return callback(null, true);
            
            const allowedOrigins = [
                config.CORS_ORIGIN,
                'http://localhost:3000',
                'http://localhost:3001',
                'https://localhost:3000',
                'https://localhost:3001',
                // Add common HTTPS domains
                'https://sparta.telkom.co.id',
                'https://bridge.telkom.co.id',
                'https://bridge-frontend.telkom.co.id',
                'https://bridge-backend.telkom.co.id',
                // Add wildcard for Telkom domains
                /^https:\/\/.*\.telkom\.co\.id$/,
                // Add wildcard for localhost HTTPS
                /^https:\/\/localhost:\d+$/,
                // Add wildcard for 127.0.0.1 HTTPS
                /^https:\/\/127\.0\.0\.1:\d+$/
            ];
            
            if (config.NODE_ENV === 'development') {
                allowedOrigins.push('http://127.0.0.1:3000');
                allowedOrigins.push('http://[::1]:3000');
                allowedOrigins.push('https://127.0.0.1:3000');
                allowedOrigins.push('https://[::1]:3000');
            }
            
            // Check if origin matches any allowed origin (including regex patterns)
            const isAllowed = allowedOrigins.some(allowedOrigin => {
                if (typeof allowedOrigin === 'string') {
                    return allowedOrigin === origin;
                } else if (allowedOrigin instanceof RegExp) {
                    return allowedOrigin.test(origin);
                }
                return false;
            });
            
            if (isAllowed) {
                return callback(null, true);
            }
            
            // Log blocked origins for debugging
            console.log(`CORS blocked origin: ${origin}`);
            callback(new Error('Not allowed by CORS'));
        } catch (error) {
            console.error('Error in CORS origin check:', error);
            // Allow the request if there's an error in CORS checking
            callback(null, true);
        }
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
    allowedHeaders: [
        'Origin',
        'X-Requested-With',
        'Content-Type',
        'Accept',
        'Authorization',
        'Cache-Control',
        'X-API-Key',
        'X-Forwarded-For',
        'X-Forwarded-Proto',
        'X-Real-IP'
    ],
    credentials: true, // Allow cookies to be sent
    optionsSuccessStatus: 204, // For legacy browser support
    maxAge: 86400, // 24 hours
    preflightContinue: false
};

// IP Whitelist Middleware (optional)
const ipWhitelist = (allowedIPs = []) => {
    return (req, res, next) => {
        if (allowedIPs.length === 0) {
            return next(); // Skip if no whitelist defined
        }
        
        const clientIP = req.ip || req.connection.remoteAddress || req.headers['x-forwarded-for'];
        
        if (!allowedIPs.includes(clientIP)) {
            return res.status(403).json({
                error: 'Forbidden',
                message: 'Your IP address is not allowed to access this resource',
                code: 'IP_NOT_ALLOWED'
            });
        }
        
        next();
    };
};

// Request logging middleware
const requestLogger = (req, res, next) => {
    const start = Date.now();
    
    res.on('finish', () => {
        const duration = Date.now() - start;
        const logData = {
            method: req.method,
            url: req.originalUrl,
            status: res.statusCode,
            duration: `${duration}ms`,
            ip: req.ip,
            userAgent: req.get('User-Agent'),
            user: req.user ? req.user.nik : 'anonymous',
            timestamp: new Date().toISOString()
        };
        
        if (config.NODE_ENV === 'development') {
            console.log(`${logData.method} ${logData.url} ${logData.status} ${logData.duration} - ${logData.ip}`);
        }
        
        // In production, you might want to use a proper logging service
        if (res.statusCode >= 400) {
            console.error('Request Error:', logData);
        }
    });
    
    next();
};

// API Key validation middleware
const validateApiKey = (req, res, next) => {
    const apiKey = req.headers['x-api-key'];
    
    if (!apiKey) {
        return res.status(401).json({
            error: 'Unauthorized',
            message: 'API key is required',
            code: 'API_KEY_REQUIRED'
        });
    }
    
    // Here you would validate the API key against your database
    // For now, we'll just check if it's not empty
    if (apiKey.length < 10) {
        return res.status(401).json({
            error: 'Unauthorized',
            message: 'Invalid API key',
            code: 'INVALID_API_KEY'
        });
    }
    
    next();
};

// Body size limiter
const bodySizeLimit = (limit = '10mb') => {
    return (req, res, next) => {
        if (req.headers['content-length'] && parseInt(req.headers['content-length']) > parseSize(limit)) {
            return res.status(413).json({
                error: 'Payload Too Large',
                message: `Request body size exceeds limit of ${limit}`,
                code: 'PAYLOAD_TOO_LARGE'
            });
        }
        next();
    };
};

// Helper function to parse size strings
const parseSize = (size) => {
    if (typeof size === 'number') return size;
    
    const units = {
        'b': 1,
        'kb': 1024,
        'mb': 1024 * 1024,
        'gb': 1024 * 1024 * 1024
    };
    
    const match = size.toLowerCase().match(/^(\d+(?:\.\d+)?)\s*(b|kb|mb|gb)$/);
    if (!match) return 0;
    
    return parseFloat(match[1]) * units[match[2]];
};

module.exports = {
    securityHeaders,
    corsOptions,
    ipWhitelist,
    requestLogger,
    validateApiKey,
    bodySizeLimit
}; 