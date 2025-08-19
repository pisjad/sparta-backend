require('dotenv').config();
const { mysqlPool } = require('./database');

// Test the connection on startup
mysqlPool.getConnection((err, connection) => {
    if (err) {
        console.error('Database connection error:', err);
        process.exit(1); // Exit if the database is not reachable
    }
    console.log('Database connected');
    connection.release();
});

module.exports = mysqlPool;