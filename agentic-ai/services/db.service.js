const mysql = require('mysql2/promise');
const { DB_HOST, DB_USER, DB_PASSWORD, DB_NAME, DB_PORT } = require('../config');

let pool;
function getPool() {
  if (!pool) {
    pool = mysql.createPool({
      host: DB_HOST,
      user: DB_USER,
      password: DB_PASSWORD,
      database: DB_NAME,
      port: DB_PORT || 3306,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0
    });
  }
  return pool;
}

exports.getTrendRevenueByRegional = async (regional) => {
  const sql = `
    SELECT periode_revenue, SUM(revenue) AS total_revenue
    FROM mart_revenue_resume
    WHERE regional_bill = ?
    GROUP BY periode_revenue
    ORDER BY periode_revenue
  `;
  const [rows] = await getPool().execute(sql, [regional]);
  return rows;
};

exports.formatTableMarkdown = (table) => {
  if (!table || !table.length) return 'No data.';
  let md = '| Periode | Total Revenue |\n|---|---|\n';
  for (const row of table) {
    md += `| ${row.periode_revenue} | ${row.total_revenue} |\n`;
  }
  return md;
}; 