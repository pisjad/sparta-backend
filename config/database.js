require('dotenv').config();
const mysql = require('mysql2/promise');
const oracledb = require('oracledb');

// MySQL Database Configuration
const mysqlConfig = {
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
};

// Oracle Database Configuration for PMS
const oracleConfig = {
    user: process.env.ORACLE_USER,
    password: process.env.ORACLE_PASSWORD,
    connectString: process.env.ORACLE_CONNECT_STRING,
    poolMin: 2,
    poolMax: 10,
    poolIncrement: 1,
    queueTimeout: 120000, // 2 minutes
    poolTimeout: 60, // 60 seconds
    _enableStats: true
};

// Oracle Database Configuration for Revenue Data
const oracleRevenueConfig = {
    user: process.env.ORACLE_REVENUE_USER,
    password: process.env.ORACLE_REVENUE_PASSWORD,
    connectString: process.env.ORACLE_REVENUE_CONNECT_STRING,
    poolMin: 2,
    poolMax: 10,
    poolIncrement: 1,
    queueTimeout: 120000, // 2 minutes
    poolTimeout: 60, // 60 seconds
    _enableStats: true
};

// Create MySQL connection pool
const mysqlPool = mysql.createPool(mysqlConfig);

// Oracle connection pools
let oraclePool;
let revenueOraclePool;

// Initialize Oracle connection pool for PMS
async function initializeOraclePool() {
    try {
        oraclePool = await oracledb.createPool(oracleConfig);
        console.log('✅ Oracle PMS connection pool created successfully');
    } catch (err) {
        console.error('❌ Error creating Oracle PMS connection pool:', err);
        throw err; // Re-throw to handle in calling function
    }
}

// Initialize Oracle connection pool for Revenue
async function initializeRevenueOraclePool() {
    try {
        revenueOraclePool = await oracledb.createPool(oracleRevenueConfig);
        console.log('✅ Oracle Revenue connection pool created successfully');
    } catch (err) {
        console.error('❌ Error creating Oracle Revenue connection pool:', err);
        throw err; // Re-throw to handle in calling function
    }
}

// Function to refresh MySQL connection pool
const refreshMysqlConnection = () => {
    console.log('Refreshing MySQL database connection...');
    mysqlPool.end((err) => {
        if (err) console.error('Error closing old MySQL connection pool:', err);
        const newPool = mysql.createPool(mysqlConfig);
        Object.assign(mysqlPool, newPool);
        console.log('MySQL database connection refreshed');
    });
};

// Initialize all connection pools
const initializeAllPools = async () => {
    await initializeOraclePool();
    await initializeRevenueOraclePool();
};

// Helper functions for Oracle connections
const getOracleConnection = async () => {
    try {
        if (!oraclePool) {
            console.log('🔄 Oracle PMS pool not initialized, attempting to initialize...');
            await initializeOraclePool();
        }
        const connection = await oraclePool.getConnection();
        console.log(`✅ Oracle PMS connection acquired. Pool size: ${oraclePool.connectionsInUse}/${oraclePool.connectionsOpen}`);
        return connection;
    } catch (err) {
        console.error('❌ Error getting Oracle PMS connection:', err);
        throw err;
    }
};

const getRevenueOracleConnection = async () => {
    try {
        if (!revenueOraclePool) {
            console.log('🔄 Oracle Revenue pool not initialized, attempting to initialize...');
            await initializeRevenueOraclePool();
        }
        const connection = await revenueOraclePool.getConnection();
        console.log(`✅ Oracle Revenue connection acquired. Pool size: ${revenueOraclePool.connectionsInUse}/${revenueOraclePool.connectionsOpen}`);
        return connection;
    } catch (err) {
        console.error('❌ Error getting Oracle Revenue connection:', err);
        throw err;
    }
};

// Function to check if pools are initialized
const arePoolsInitialized = () => {
    return {
        oracle: !!oraclePool,
        revenue: !!revenueOraclePool
    };
};

// Function to get pool status
const getPoolStatus = () => {
    return {
        oracle: oraclePool ? {
            connectionsInUse: oraclePool.connectionsInUse,
            connectionsOpen: oraclePool.connectionsOpen,
            poolMax: oraclePool.poolMax,
            initialized: true
        } : { initialized: false },
        revenue: revenueOraclePool ? {
            connectionsInUse: revenueOraclePool.connectionsInUse,
            connectionsOpen: revenueOraclePool.connectionsOpen,
            poolMax: revenueOraclePool.poolMax,
            initialized: true
        } : { initialized: false }
    };
};

// Export configurations and pools
module.exports = {
    mysqlConfig,
    oracleConfig,
    oracleRevenueConfig,
    mysqlPool,
    oraclePool,
    revenueOraclePool,
    initializeAllPools,
    refreshMysqlConnection,
    getOracleConnection,
    getRevenueOracleConnection,
    getPoolStatus,
    arePoolsInitialized
}; 