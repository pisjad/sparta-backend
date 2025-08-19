const { mysqlPool } = require('../config/database');

// Update contract status
const updateContractStatus = async (req, res) => {
  try {
    const { agreenum } = req.params;
    const { status_fu, keterangan } = req.body;

    if (!status_fu) {
      return res.status(400).json({ message: 'Status follow-up is required.' });
    }

    const query = 'UPDATE kontrak_new SET status_fu = ?, keterangan = ? WHERE agreenum = ?';
    await mysqlPool.execute(query, [status_fu, keterangan, agreenum]);
    
    res.json({ message: 'Status kontrak berhasil diperbarui.' });
  } catch (error) {
    console.error('Error updating contract status:', error);
    res.status(500).json({ message: 'Gagal memperbarui status kontrak.', error: error.message });
  }
};

// Get all contracts
const getAllContracts = async (req, res) => {
  try {
    const query = 'SELECT * FROM kontrak_new WHERE cust_region = "B2B REGIONAL 2"';
    const [results] = await mysqlPool.execute(query);
    res.json(results);
  } catch (error) {
    console.error('Error fetching all contracts:', error);
    res.status(500).json({ error: error.message });
  }
};

// Get all contracts with AM (alias for backward compatibility)
const getAllContractsWithAM = async (req, res) => {
  try {
    const sql = 'SELECT * FROM kontrak_new WHERE cust_region = "B2B REGIONAL 2"';
    const [results] = await mysqlPool.execute(sql);
    res.json(results);
  } catch (error) {
    console.error('Error fetching contracts with AM:', error);
    res.status(500).json({ error: error.message });
  }
};

// Get available WITELs
const getWitels = async (req, res) => {
  try {
    const query = `
      SELECT DISTINCT CONCAT('Telkom ', new_witel) as witel_name 
      FROM sto_telda_data 
      WHERE new_regional = 'Regional 2' 
      AND new_witel IS NOT NULL 
      AND new_witel != '' 
      ORDER BY new_witel
    `;
    const [results] = await mysqlPool.execute(query);
    const witels = results.map(row => row.witel_name);
    res.json(witels);
  } catch (error) {
    console.error('Error fetching WITELs:', error);
    res.status(500).json({ error: error.message });
  }
};

// Get contracts by WITEL
const getContractsByWitel = async (req, res) => {
  try {
    const { witel } = req.params;
    const query = 'SELECT * FROM kontrak_new WHERE witel = ? AND cust_region = "B2B REGIONAL 2"';
    const [results] = await mysqlPool.execute(query, [witel]);
    res.json(results);
  } catch (error) {
    console.error('Error fetching contracts by WITEL:', error);
    res.status(500).json({ error: error.message });
  }
};

// Get contracts with AM by WITEL
const getContractsWithAMByWitel = async (req, res) => {
  try {
    const { witel } = req.params;
    const sql = 'SELECT * FROM kontrak_new WHERE witel = ? AND cust_region = "B2B REGIONAL 2"';
    const [results] = await mysqlPool.execute(sql, [witel]);
    res.json(results);
  } catch (error) {
    console.error('Error fetching contracts with AM by WITEL:', error);
    res.status(500).json({ error: error.message });
  }
};

// Get contract by contract number (agreenum)
const getContractByNumber = async (req, res) => {
  try {
    const { agreenum } = req.params;
    const sql = 'SELECT * FROM kontrak_new WHERE agreenum = ? AND cust_region = "B2B REGIONAL 2"';
    const [results] = await mysqlPool.execute(sql, [agreenum]);
    
    if (results.length === 0) {
      return res.status(404).json({ error: 'Contract not found' });
    }
    
    res.json(results[0]);
  } catch (error) {
    console.error('Error fetching contract by number:', error);
    res.status(500).json({ error: error.message });
  }
};

// Get ending contracts (N-1 year from now)
const getEndingContracts = async (req, res) => {
  try {
    const currentDate = new Date();
    const oneYearAgo = new Date(currentDate.getFullYear() - 1, currentDate.getMonth(), currentDate.getDate());
    
    const query = `
      SELECT * FROM kontrak_new 
      WHERE cust_region = "B2B REGIONAL 2" 
      AND agree_end_date <= ? 
      AND agree_end_date >= DATE_SUB(?, INTERVAL 1 YEAR)
      ORDER BY agree_end_date ASC
    `;
    
    const [results] = await mysqlPool.execute(query, [oneYearAgo, currentDate]);
    res.json(results);
  } catch (error) {
    console.error('Error fetching ending contracts:', error);
    res.status(500).json({ error: error.message });
  }
};

module.exports = {
  updateContractStatus,
  getAllContracts,
  getAllContractsWithAM,
  getWitels,
  getContractsByWitel,
  getContractsWithAMByWitel,
  getContractByNumber,
  getEndingContracts
}; 