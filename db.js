require('dotenv').config();
const { mysqlPool } = require('./config/database');

// Test the connection on startup
(async () => {
    try {
        const connection = await mysqlPool.getConnection();
        console.log('✅ Database connected successfully');
        connection.release();
    } catch (error) {
        console.error('❌ Database connection error:', error);
        process.exit(1); // Exit if the database is not reachable
    }
})();

// Create a wrapper object that supports both callback and promise style
const db = {
    // Direct access to promise pool
    pool: mysqlPool,
    
    // Promise-based methods
    execute: (...args) => mysqlPool.execute(...args),
    getConnection: () => mysqlPool.getConnection(),
    
    // Callback-compatible query method
    query: (sql, params, callback) => {
        // Handle overloaded function signatures
        if (typeof params === 'function') {
            callback = params;
            params = [];
        }
        
        // If no callback provided, return promise
        if (!callback) {
            return mysqlPool.execute(sql, params);
        }
        
        // Execute query with callback
        mysqlPool.execute(sql, params)
            .then(([results, fields]) => {
                callback(null, results, fields);
            })
            .catch(err => {
                callback(err);
            });
    },
    
    // Promise wrapper for async/await
    promise: () => ({
        query: (sql, params) => mysqlPool.execute(sql, params).then(([results]) => results),
        execute: (sql, params) => mysqlPool.execute(sql, params)
    })
};

module.exports = db;