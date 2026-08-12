const express = require('express');
const router = express.Router();
const sql = require('mssql');

const getPool = async () => {
  const config = {
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    server: process.env.DB_SERVER,
    database: process.env.DB_NAME,
    options: {
      encrypt: false,
      trustServerCertificate: true,
    },
  };

  return await sql.connect(config);
};

// Current stock = signed sum of T_MM_Material_Transaction_Details.Mat_Trn_Qty, where
// Outward Entry (m_mm_transaction_type code 'OW') subtracts and everything else (Opening/Inward) adds.
router.get('/stock', async (req, res) => {
  const { search } = req.query;

  try {
    const pool = await getPool();
    const request = pool.request();
    let where = '';
    if (search) {
      request.input('search', sql.VarChar, `%${search}%`);
      where = `WHERE m.Item_Name LIKE @search OR m.Item_Code LIKE @search`;
    }
    const result = await request.query(`
      SELECT TOP 300
        m.Item_Id AS id,
        m.Item_Name AS item_name,
        m.Item_Code AS item_code,
        t.Item_Type_Name AS item_type_name,
        u.Item_UOM_Name AS uom_name,
        m.Min_Stock_Qty AS min_stock_qty,
        m.Max_Stock_Qty AS max_stock_qty,
        m.ReOrder_Level AS reorder_level,
        ISNULL(stock.current_qty, 0) AS current_qty
      FROM m_mm_items_master m
      LEFT JOIN m_mm_item_type t ON t.Item_Type_Id = m.Item_Type_Id
      LEFT JOIN m_mm_item_uom u ON u.Item_UOM_Id = m.Item_UOM_Id
      LEFT JOIN (
        SELECT trn.Mat_Id,
               SUM(CASE WHEN tt.Transaction_Type_Code = 'OW' THEN -trn.Mat_Trn_Qty ELSE trn.Mat_Trn_Qty END) AS current_qty
        FROM T_MM_Material_Transaction_Details trn
        LEFT JOIN m_mm_transaction_type tt ON tt.Transaction_Type_Id = trn.Mat_Trn_Type_Id
        GROUP BY trn.Mat_Id
      ) stock ON stock.Mat_Id = m.Item_Id
      ${where}
      ORDER BY m.Item_Id DESC
    `);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch stock report' });
  }
});

router.get('/inout', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT TOP 300
        trn.Mat_Trn_Id AS id,
        trn.Mat_Trn_Date AS transaction_date,
        tt.Transaction_Type_Name AS transaction_type_name,
        m.Item_Name AS item_name,
        m.Item_Code AS item_code,
        trn.Mat_Trn_Qty AS qty
      FROM T_MM_Material_Transaction_Details trn
      LEFT JOIN m_mm_transaction_type tt ON tt.Transaction_Type_Id = trn.Mat_Trn_Type_Id
      LEFT JOIN m_mm_items_master m ON m.Item_Id = trn.Mat_Id
      ORDER BY trn.Mat_Trn_Id DESC
    `);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch in/out report' });
  }
});

module.exports = router;
