import mysql from "mysql2/promise";
import config from './config/index.js';

console.log('🔧 Simple Database Test\n');

async function testSimpleQuery() {
  try {
    console.log('1. Testing database connection...');
    
    const pool = mysql.createPool({
      host: config.DB_HOST,
      user: config.DB_USER,
      password: config.DB_PASSWORD,
      database: config.DB_NAME,
      port: config.DB_PORT,
      waitForConnections: true,
      connectionLimit: 5,
      queueLimit: 0
    });
    
    console.log('2. Executing simple query...');
    const [rows] = await pool.execute(`
      SELECT 
        witel_bill,
        regional_bill,
        SUM(total_revenue) as total_revenue,
        COUNT(*) as record_count
      FROM mart_revenue_resume 
      WHERE UPPER(witel_bill) LIKE '%BEKASI%'
      GROUP BY witel_bill, regional_bill
      ORDER BY total_revenue DESC
      LIMIT 5
    `);
    
    console.log('3. Query completed!');
    console.log(`   Rows returned: ${rows.length}`);
    
    if (rows.length > 0) {
      console.log('   Sample data:');
      console.log(JSON.stringify(rows[0], null, 2));
    }
    
    console.log('\n✅ Database test successful!');
    return rows;
    
  } catch (error) {
    console.error('❌ Database test failed:', error.message);
    throw error;
  }
}

// Run the test
testSimpleQuery().catch(console.error); 