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

// Items at or below their reorder/min-stock threshold, with the cheapest active vendor mapping
// (C_MM_Vendor_Item_Mapping_Details) surfaced as a suggestion - feeds the Reorder screen's
// "Create PR" action (client request, 2026-08-23). A threshold of 0 means "not configured" for
// that item, so it's excluded rather than treated as "always below zero".
router.get('/low-stock', async (req, res) => {
  const { search } = req.query;

  try {
    const pool = await getPool();
    const request = pool.request();
    let where = '';
    if (search) {
      request.input('search', sql.VarChar, `%${search}%`);
      where = `AND (m.Item_Name LIKE @search OR m.Item_Code LIKE @search)`;
    }
    const result = await request.query(`
      SELECT
        m.Item_Id AS id,
        m.Item_Name AS item_name,
        m.Item_Code AS item_code,
        m.Item_UOM_Id AS uom_id, u.Item_UOM_Name AS uom_name,
        m.Min_Stock_Qty AS min_stock_qty,
        m.Max_Stock_Qty AS max_stock_qty,
        m.ReOrder_Level_Qty AS reorder_level_qty,
        ISNULL(stock.current_qty, 0) AS current_qty,
        vim.Vendor_Id AS suggested_vendor_id, v.Vendor_Name AS suggested_vendor_name, vim.Vendor_Item_Price AS suggested_vendor_price
      FROM m_mm_items_master m
      LEFT JOIN m_mm_item_uom u ON u.Item_UOM_Id = m.Item_UOM_Id
      LEFT JOIN (
        SELECT trn.Mat_Id,
               SUM(CASE WHEN tt.Transaction_Type_Code = 'OW' THEN -trn.Mat_Trn_Qty ELSE trn.Mat_Trn_Qty END) AS current_qty
        FROM T_MM_Material_Transaction_Details trn
        LEFT JOIN m_mm_transaction_type tt ON tt.Transaction_Type_Id = trn.Mat_Trn_Type_Id
        GROUP BY trn.Mat_Id
      ) stock ON stock.Mat_Id = m.Item_Id
      OUTER APPLY (
        SELECT TOP 1 Vendor_Id, Vendor_Item_Price
        FROM C_MM_Vendor_Item_Mapping_Details
        WHERE Item_Id = m.Item_Id AND Active = 1
        ORDER BY Vendor_Item_Price ASC
      ) vim
      LEFT JOIN m_mm_vendors v ON v.Vendor_Id = vim.Vendor_Id
      WHERE m.Item_Active = 1
        AND (m.Min_Stock_Qty > 0 OR m.ReOrder_Level_Qty > 0)
        AND ISNULL(stock.current_qty, 0) <= (CASE WHEN m.ReOrder_Level_Qty > 0 THEN m.ReOrder_Level_Qty ELSE m.Min_Stock_Qty END)
        ${where}
      ORDER BY ISNULL(stock.current_qty, 0) ASC
    `);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch low stock report' });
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
