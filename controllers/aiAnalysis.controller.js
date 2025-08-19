const db = require('../config/database');

// Get AI analysis revenue trend
const getRevenueTrend = async (req, res) => {
  try {
    const query = `
      SELECT 
        DATE(created_at) as date,
        SUM(revenue) as total_revenue,
        AVG(revenue) as avg_revenue,
        COUNT(*) as total_transactions
      FROM revenue_data 
      WHERE created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)
      GROUP BY DATE(created_at)
      ORDER BY date DESC
    `;
    
    db.query(query, (err, rows) => {
      if (err) {
        console.error('Error fetching AI revenue trend:', err);
        return res.status(500).json({ error: 'Failed to fetch AI revenue trend', details: err.message });
      }
      res.json(rows);
    });
  } catch (error) {
    console.error('Error in AI revenue trend controller:', error);
    res.status(500).json({ error: 'Failed to fetch AI revenue trend', details: error.message });
  }
};

// Get AI analysis sales resume
const getSalesResume = async (req, res) => {
  try {
    const query = `
      SELECT 
        product_category,
        SUM(revenue) as total_revenue,
        COUNT(*) as total_sales,
        AVG(revenue) as avg_revenue
      FROM sales_data 
      WHERE created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)
      GROUP BY product_category
      ORDER BY total_revenue DESC
    `;
    
    db.query(query, (err, rows) => {
      if (err) {
        console.error('Error fetching AI sales resume:', err);
        return res.status(500).json({ error: 'Failed to fetch AI sales resume', details: err.message });
      }
      res.json(rows);
    });
  } catch (error) {
    console.error('Error in AI sales resume controller:', error);
    res.status(500).json({ error: 'Failed to fetch AI sales resume', details: error.message });
  }
};

// Get AI analysis summary
const getSummary = async (req, res) => {
  try {
    const query = `
      SELECT 
        'Total Revenue' as metric,
        SUM(revenue) as value
      FROM revenue_data 
      WHERE created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)
      UNION ALL
      SELECT 
        'Total Sales' as metric,
        COUNT(*) as value
      FROM sales_data 
      WHERE created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)
      UNION ALL
      SELECT 
        'Average Revenue' as metric,
        AVG(revenue) as value
      FROM revenue_data 
      WHERE created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)
    `;
    
    db.query(query, (err, rows) => {
      if (err) {
        console.error('Error fetching AI summary:', err);
        return res.status(500).json({ error: 'Failed to fetch AI summary', details: err.message });
      }
      res.json(rows);
    });
  } catch (error) {
    console.error('Error in AI summary controller:', error);
    res.status(500).json({ error: 'Failed to fetch AI summary', details: error.message });
  }
};

module.exports = {
  getRevenueTrend,
  getSalesResume,
  getSummary
}; 