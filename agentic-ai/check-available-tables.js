import mysql from "mysql2/promise";
import config from './config/index.js';

// Pool MariaDB
let pool;
function getPool() {
  if (!pool) {
    pool = mysql.createPool({
      host: config.DB_HOST,
      user: config.DB_USER,
      password: config.DB_PASSWORD,
      database: config.DB_NAME,
      port: config.DB_PORT,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0
    });
  }
  return pool;
}

async function checkAvailableTables() {
  try {
    console.log('🔍 Checking available tables in database:', config.DB_NAME);
    console.log('Host:', config.DB_HOST);
    console.log('User:', config.DB_USER);
    console.log('');
    
    const connection = getPool();
    
    // Get all tables in the database
    const [tables] = await connection.execute(`
      SELECT TABLE_NAME 
      FROM INFORMATION_SCHEMA.TABLES 
      WHERE TABLE_SCHEMA = ?
      ORDER BY TABLE_NAME
    `, [config.DB_NAME]);
    
    console.log(`📊 Found ${tables.length} tables:`);
    tables.forEach((table, index) => {
      console.log(`   ${index + 1}. ${table.TABLE_NAME}`);
    });
    
    // Check for revenue-related tables specifically
    console.log('\n🎯 Looking for revenue-related tables:');
    const revenueTables = tables.filter(t => 
      t.TABLE_NAME.toLowerCase().includes('revenue') ||
      t.TABLE_NAME.toLowerCase().includes('fact') ||
      t.TABLE_NAME.toLowerCase().includes('mart') ||
      t.TABLE_NAME.toLowerCase().includes('target') ||
      t.TABLE_NAME.toLowerCase().includes('operational')
    );
    
    if (revenueTables.length > 0) {
      console.log('✅ Found revenue-related tables:');
      revenueTables.forEach((table, index) => {
        console.log(`   ${index + 1}. ${table.TABLE_NAME}`);
      });
    } else {
      console.log('❌ No revenue-related tables found');
    }
    
    // Check structure of a few tables
    if (tables.length > 0) {
      console.log('\n🔍 Checking structure of first 3 tables:');
      for (let i = 0; i < Math.min(3, tables.length); i++) {
        const tableName = tables[i].TABLE_NAME;
        console.log(`\n   Table: ${tableName}`);
        
        try {
          const [columns] = await connection.execute(`
            SELECT COLUMN_NAME, DATA_TYPE 
            FROM INFORMATION_SCHEMA.COLUMNS 
            WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?
            ORDER BY ORDINAL_POSITION
            LIMIT 10
          `, [config.DB_NAME, tableName]);
          
          console.log(`   Columns (first 10): ${columns.map(c => `${c.COLUMN_NAME}(${c.DATA_TYPE})`).join(', ')}`);
          
          // Get row count
          const [countResult] = await connection.execute(`SELECT COUNT(*) as count FROM ${tableName}`);
          console.log(`   Row count: ${countResult[0].count.toLocaleString()}`);
          
        } catch (error) {
          console.log(`   Error checking table: ${error.message}`);
        }
      }
    }
    
    return tables;
    
  } catch (error) {
    console.error('❌ Error checking tables:', error);
    return [];
  }
}

// Run the check
checkAvailableTables().then(tables => {
  console.log('\n✅ Table check completed!');
  console.log(`Total tables found: ${tables.length}`);
}).catch(console.error); 