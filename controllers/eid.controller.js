const { mysqlPool } = require('../config/database');

// Get EID data with pagination, search, and status filter
const getEidData = async (req, res) => {
  try {
    let { page = 1, limit = 10, search = '', status = '' } = req.query;
    page = parseInt(page);
    limit = parseInt(limit);
    const offset = (page - 1) * limit;

    // Query utama (pagination)
    let whereClause = '1=1';
    const params = [];
    if (search) {
      whereClause += ' AND (nama LIKE ? OR nd LIKE ? OR telda LIKE ? OR status LIKE ?)';
      const s = `%${search}%`;
      params.push(s, s, s, s);
    }
    if (status && status !== 'All') {
      whereClause += ' AND status LIKE ?';
      params.push(`%${status}%`);
    }

    const dataQuery = `
      SELECT * FROM hasil_ukur
      WHERE ${whereClause}
      LIMIT ? OFFSET ?
    `;
    const countQuery = `
      SELECT COUNT(*) as total FROM hasil_ukur
      WHERE ${whereClause}
    `;
    // Query untuk resume status
    const resumeQuery = `
      SELECT status, COUNT(*) as count FROM hasil_ukur GROUP BY status
    `;

    // Execute queries using promise style
    const [countResult] = await mysqlPool.execute(countQuery, params);
    const total = countResult[0]?.total || 0;
    
    const [dataResult] = await mysqlPool.execute(dataQuery, [...params, limit, offset]);
    const [resumeResult] = await mysqlPool.execute(resumeQuery);
    
    // Resume status: hitung per status (bisa multi status per row, split koma)
    const statusCount = {};
    resumeResult.forEach(row => {
      if (!row.status) return;
      row.status.split(',').map(s => s.trim()).filter(Boolean).forEach(st => {
        statusCount[st] = (statusCount[st] || 0) + row.count;
      });
    });

    res.json({
      data: dataResult,
      total,
      statusCount
    });
  } catch (error) {
    console.error('Error in EID controller:', error);
    res.status(500).json({ error: 'Failed to fetch EID data', details: error.message });
  }
};

// Get EID detail by ND
const getEidDetail = async (req, res) => {
  try {
    const { nd } = req.params;
    
    if (!nd) {
      return res.status(400).json({ error: 'ND parameter is required' });
    }

    const query = 'SELECT * FROM hasil_ukur WHERE nd = ?';
    
    const [rows] = await mysqlPool.execute(query, [nd]);

    if (rows.length === 0) {
      return res.status(404).json({ error: 'EID data not found' });
    }

    res.json(rows[0]);
  } catch (error) {
    console.error('Error in EID detail controller:', error);
    res.status(500).json({ error: 'Failed to fetch EID detail', details: error.message });
  }
};

module.exports = {
  getEidData,
  getEidDetail
}; 