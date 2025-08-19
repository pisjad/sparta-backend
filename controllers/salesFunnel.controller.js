const { mysqlPool } = require('../config/database');

// Get sales funnel by NIPNAS
const getSalesFunnelByNipnas = async (req, res) => {
  try {
    const { nipnas } = req.params;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 3;
    const offset = (page - 1) * limit;

    const query = 'SELECT * FROM sales_funnel WHERE nipnas = ? ORDER BY revenue DESC LIMIT ? OFFSET ?';
    const countQuery = 'SELECT COUNT(*) as total FROM sales_funnel WHERE nipnas = ?';

    const [results] = await mysqlPool.execute(query, [nipnas, limit, offset]);
    const [countResult] = await mysqlPool.execute(countQuery, [nipnas]);

    res.status(200).json({
      data: results,
      total: countResult[0].total,
      page,
      limit
    });
  } catch (error) {
    console.error('Error fetching sales funnel by nipnas:', error);
    res.status(500).json({ message: 'Error fetching sales funnel by nipnas', error: error.message });
  }
};

module.exports = {
  getSalesFunnelByNipnas
}; 