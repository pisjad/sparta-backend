const db = require('../config/database');

// Get target operational data
const getTargetOperational = async (req, res) => {
  try {
    const query = `
      SELECT 
        witel,
        regional,
        target_revenue,
        target_customers,
        target_date
      FROM target_operational 
      WHERE target_date >= DATE_SUB(NOW(), INTERVAL 12 MONTH)
      ORDER BY target_date DESC
    `;
    
    db.query(query, (err, rows) => {
      if (err) {
        console.error('Error fetching target operational:', err);
        return res.status(500).json({ error: 'Failed to fetch target operational', details: err.message });
      }
      res.json(rows);
    });
  } catch (error) {
    console.error('Error in target operational controller:', error);
    res.status(500).json({ error: 'Failed to fetch target operational', details: error.message });
  }
};

// Get realisasi operational data
const getRealisasiOperational = async (req, res) => {
  try {
    const query = `
      SELECT 
        witel,
        regional,
        realisasi_revenue,
        realisasi_customers,
        realisasi_date
      FROM realisasi_operational 
      WHERE realisasi_date >= DATE_SUB(NOW(), INTERVAL 12 MONTH)
      ORDER BY realisasi_date DESC
    `;
    
    db.query(query, (err, rows) => {
      if (err) {
        console.error('Error fetching realisasi operational:', err);
        return res.status(500).json({ error: 'Failed to fetch realisasi operational', details: err.message });
      }
      res.json(rows);
    });
  } catch (error) {
    console.error('Error in realisasi operational controller:', error);
    res.status(500).json({ error: 'Failed to fetch realisasi operational', details: error.message });
  }
};

module.exports = {
  getTargetOperational,
  getRealisasiOperational
}; 