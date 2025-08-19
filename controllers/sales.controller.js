const db = require('../config/database');

// Get sales trend data
const getSalesTrend = async (req, res) => {
  try {
    const query = `
      SELECT 
        DATE(created_at) as date,
        SUM(revenue) as total_revenue,
        COUNT(*) as total_transactions
      FROM sales_data 
      WHERE created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)
      GROUP BY DATE(created_at)
      ORDER BY date DESC
    `;
    
    db.query(query, (err, rows) => {
      if (err) {
        console.error('Error fetching sales trend:', err);
        return res.status(500).json({ error: 'Failed to fetch sales trend', details: err.message });
      }
      res.json(rows);
    });
  } catch (error) {
    console.error('Error in sales trend controller:', error);
    res.status(500).json({ error: 'Failed to fetch sales trend', details: error.message });
  }
};

// Get sales trend detail
const getSalesTrendDetail = async (req, res) => {
  try {
    const { date } = req.query;
    const query = `
      SELECT 
        product_name,
        SUM(revenue) as total_revenue,
        COUNT(*) as total_transactions
      FROM sales_data 
      WHERE DATE(created_at) = ?
      GROUP BY product_name
      ORDER BY total_revenue DESC
    `;
    
    db.query(query, [date], (err, rows) => {
      if (err) {
        console.error('Error fetching sales trend detail:', err);
        return res.status(500).json({ error: 'Failed to fetch sales trend detail', details: err.message });
      }
      res.json(rows);
    });
  } catch (error) {
    console.error('Error in sales trend detail controller:', error);
    res.status(500).json({ error: 'Failed to fetch sales trend detail', details: error.message });
  }
};

// Get sales trend daily
const getSalesTrendDaily = async (req, res) => {
  try {
    const query = `
      SELECT 
        HOUR(created_at) as hour,
        SUM(revenue) as total_revenue,
        COUNT(*) as total_transactions
      FROM sales_data 
      WHERE created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)
      GROUP BY HOUR(created_at)
      ORDER BY hour
    `;
    
    db.query(query, (err, rows) => {
      if (err) {
        console.error('Error fetching sales trend daily:', err);
        return res.status(500).json({ error: 'Failed to fetch sales trend daily', details: err.message });
      }
      res.json(rows);
    });
  } catch (error) {
    console.error('Error in sales trend daily controller:', error);
    res.status(500).json({ error: 'Failed to fetch sales trend daily', details: error.message });
  }
};

// Get sales trend daily detail
const getSalesTrendDailyDetail = async (req, res) => {
  try {
    const { hour } = req.query;
    const query = `
      SELECT 
        product_name,
        SUM(revenue) as total_revenue,
        COUNT(*) as total_transactions
      FROM sales_data 
      WHERE HOUR(created_at) = ? AND created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)
      GROUP BY product_name
      ORDER BY total_revenue DESC
    `;
    
    db.query(query, [hour], (err, rows) => {
      if (err) {
        console.error('Error fetching sales trend daily detail:', err);
        return res.status(500).json({ error: 'Failed to fetch sales trend daily detail', details: err.message });
      }
      res.json(rows);
    });
  } catch (error) {
    console.error('Error in sales trend daily detail controller:', error);
    res.status(500).json({ error: 'Failed to fetch sales trend daily detail', details: error.message });
  }
};

// Get trend product
const getTrendProduct = async (req, res) => {
  try {
    const query = `
      SELECT 
        product_name,
        SUM(revenue) as total_revenue,
        COUNT(*) as total_transactions,
        AVG(revenue) as avg_revenue
      FROM sales_data 
      WHERE created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)
      GROUP BY product_name
      ORDER BY total_revenue DESC
      LIMIT 10
    `;
    
    db.query(query, (err, rows) => {
      if (err) {
        console.error('Error fetching trend product:', err);
        return res.status(500).json({ error: 'Failed to fetch trend product', details: err.message });
      }
      res.json(rows);
    });
  } catch (error) {
    console.error('Error in trend product controller:', error);
    res.status(500).json({ error: 'Failed to fetch trend product', details: error.message });
  }
};

module.exports = {
  getSalesTrend,
  getSalesTrendDetail,
  getSalesTrendDaily,
  getSalesTrendDailyDetail,
  getTrendProduct
}; 