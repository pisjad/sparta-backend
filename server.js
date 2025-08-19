const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');
const oracledb = require('oracledb');
const axios = require('axios');

const config = require('./config/env');
const { initializeAllPools,getOracleConnection } = require('./config/database');


// Middleware imports
const { securityHeaders, corsOptions } = require('./middleware/security.middleware');
const { globalErrorHandler, notFoundHandler } = require('./middleware/errorHandler.middleware');
const { apiRateLimiter } = require('./middleware/rateLimiter.middleware');
const { sanitizeInput } = require('./middleware/validation.middleware');
const { authenticateJWT } = require('./middleware/auth.middleware');

// Routes imports
const authRoutes = require('./routes/auth.routes');
const dashboardRoutes = require('./routes/dashboard.routes');
const aiAnalysisRoutes = require('./routes/aiAnalysis.routes');
const battlefieldRoutes = require('./routes/battlefield.routes');
const performanceRoutes = require('./routes/performance.routes');
const customerRoutes = require('./routes/customer.routes');
const eidRoutes = require('./routes/eid.routes');
const salesRoutes = require('./routes/sales.routes');
const operationalRoutes = require('./routes/operational.routes');
const kontrakRoutes = require('./routes/kontrak.routes');
const collectionRoutes = require('./routes/collection.routes');
const salesFunnelRoutes = require('./routes/salesFunnel.routes');
const amProductivityRoutes = require('./routes/amProductivity.routes');
const agenticAiRoutes = require('./routes/agenticAi.routes');
// const customerRoutes = require('./routes/customer.routes');
// const analyticsRoutes = require('./routes/analytics.routes');
// const adminRoutes = require('./routes/admin.routes');

const app = express();

// Trust proxy for accurate IP addresses
app.set('trust proxy', 1);

// Security middleware
app.use(helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com", "https:"],
            fontSrc: ["'self'", "https://fonts.gstatic.com", "https:"],
            scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'", "https:"],
            imgSrc: ["'self'", "data:", "https:"],
            connectSrc: [
                "'self'",
                "https:",
                "http://localhost:*",
                "http://127.0.0.1:*",
                "https://auth.telkom.co.id",
                "https://maas-api.mytens.id",
                "https://carent-backend-prod-msacrm-prod.apps.kpaasjtn1.telkom.co.id"
            ],
            frameSrc: ["'self'", "https:"],
            objectSrc: ["'none'"],
            mediaSrc: ["'self'", "https:"]
        }
    }
}));

app.use(securityHeaders);
app.use(compression());

// CORS
app.use(cors(corsOptions));

// Request logging
if (config.NODE_ENV === 'development') {
    app.use(morgan('combined'));
}

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

// Input sanitization
app.use(sanitizeInput);

// Rate limiting
app.use('/api', apiRateLimiter);

// Static files
app.use('/uploads', express.static('uploads'));

// Health check endpoint
app.get('/health', (req, res) => {
    res.status(200).json({
        status: 'success',
        message: 'Server is running',
        timestamp: new Date().toISOString(),
        environment: config.NODE_ENV
    });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api', dashboardRoutes);
app.use('/api/ai-analysis', aiAnalysisRoutes);
app.use('/api/battlefield', battlefieldRoutes);
app.use('/api/performance', performanceRoutes);
app.use('/api', customerRoutes);
app.use('/api', eidRoutes);
app.use('/api', salesRoutes);
app.use('/api', operationalRoutes);
app.use('/api/kontrak', kontrakRoutes);
app.use('/api', collectionRoutes);
app.use('/api', salesFunnelRoutes);
app.use('/api/am-productivity', amProductivityRoutes);
app.use('/api/agentic-ai', agenticAiRoutes);
// app.use('/api/customers', customerRoutes);
// app.use('/api/analytics', analyticsRoutes);
// app.use('/api/admin', adminRoutes);

// Legacy market trend endpoint for backward compatibility
app.get('/api/market-trend', authenticateJWT, async (req, res) => {
  const { q } = req.query;
  if (!q) return res.status(400).json({ error: 'Missing query' });
  const apiKey = '46aca5367102490fc5ea845789090dfd';
  const url = `https://gnews.io/api/v4/search?q=${encodeURIComponent(q)}&max=3&lang=id&token=${apiKey}`;
  try {
    const response = await axios.get(url);
    res.json(response.data);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch market trend', detail: err.message });
  }
});

// Database connection check
app.get('/checkdb', async (req, res) => {
    const { mysqlPool } = require('./config/database');
    try {
        await mysqlPool.query('SELECT 1');
        res.status(200).json({
            status: 'success',
            message: 'Database connection is healthy'
        });
    } catch (err) {
        console.error('Database connection error:', err);
        res.status(500).json({
            status: 'error',
            message: 'Database connection failed',
            error: err.message,
            code: err.code
        });
    }
});

// Auth health check endpoint
app.get('/api/auth/health', async (req, res) => {
    const { mysqlPool } = require('./config/database');
    try {
        // Test database connection
        await mysqlPool.query('SELECT 1');
        
        // Test users table
        const [userCount] = await mysqlPool.query('SELECT COUNT(*) as count FROM users');
        
        res.status(200).json({
            status: 'success',
            message: 'Auth service is healthy',
            database: 'connected',
            usersTable: 'exists',
            userCount: userCount[0].count
        });
    } catch (err) {
        console.error('Auth health check error:', err);
        res.status(500).json({
            status: 'error',
            message: 'Auth service health check failed',
            error: err.message,
            code: err.code
        });
    }
});

// Root endpoint
app.get('/', (req, res) => {
    res.json({
        status: 'success',
        message: 'SPARTA Backend API',
        version: '2.0.0',
        apiUrl: `${req.protocol}://${req.get('host')}`,
        environment: config.NODE_ENV,
        timestamp: new Date().toISOString()
    });
});

// Test endpoint to list tables
app.get('/list-tables', async (req, res) => {
    let connection;
    try {
        connection = await getOracleConnection();
        const result = await connection.execute(
            `SELECT table_name FROM all_tables WHERE owner = 'PMSDBS' ORDER BY table_name`,
            [],
            { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );
        res.json(result.rows);
    } catch (err) {
        console.error('Error listing tables:', err);
        res.status(500).json({ error: 'Failed to list tables', details: err.message });
    } finally {
        if (connection) {
            try {
                await connection.close();
            } catch (err) {
                console.error('Error closing Oracle connection:', err);
            }
        }
    }
});

// Handle 404 errors
app.use(notFoundHandler);

// Global error handler
app.use(globalErrorHandler);

// Graceful shutdown
process.on('SIGTERM', () => {
    console.log('SIGTERM received, shutting down gracefully...');
    process.exit(0);
});

process.on('SIGINT', () => {
    console.log('SIGINT received, shutting down gracefully...');
    process.exit(0);
});

// Start server
async function startServer() {
    try {
        console.log('🔄 Initializing database connection pools...');
        
        // Only initialize Oracle pools if environment variables are set
        if (process.env.ORACLE_CONNECT_STRING && process.env.ORACLE_USER && process.env.ORACLE_PASSWORD) {
            await initializeAllPools();
            console.log('✅ All database connection pools initialized successfully');
        } else {
            console.log('⚠️  Oracle connection not configured, skipping Oracle pool initialization');
            console.log('ℹ️  Set ORACLE_CONNECT_STRING, ORACLE_USER, and ORACLE_PASSWORD in .env to enable Oracle features');
        }
        
        const PORT = config.PORT || 8000;
        const server = app.listen(PORT, () => {
            console.log(`🚀 Server running on port ${PORT} in ${config.NODE_ENV} mode`);
            console.log(`📡 Health check: http://localhost:${PORT}/health`);
        });

        // Handle server errors
        server.on('error', (error) => {
            console.error('❌ Server error:', error);
            process.exit(1);
        });

    } catch (error) {
        console.error('❌ Failed to start server:', error);
        console.log('⚠️  Server will start without Oracle functionality');
        
        const PORT = config.PORT || 8000;
        const server = app.listen(PORT, () => {
            console.log(`🚀 Server running on port ${PORT} in ${config.NODE_ENV} mode (MySQL only)`);
            console.log(`📡 Health check: http://localhost:${PORT}/health`);
        });
    }
}

// Only start server if this file is run directly
if (require.main === module) {
    startServer();
}



module.exports = app; 