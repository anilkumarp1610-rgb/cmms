const express = require('express');
const router = express.Router();
const sql = require('mssql');

const APP_ID = 'Reydel01';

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

// PRPO_Entry.php (951 lines) covers Purchase Requisition -> Purchase Order, plus Service-type
// PR/PO variants (separate _Service_Line_Details tables, free-text Item_Name instead of an
// Item_Id FK), an Invoice screen, and a Provision Amount action layered onto the same PO header.
// Both real live PR/PO rows (2 of each) are PR_Type = 'Spare' - Service is unused in this DB, so
// this file builds the Spare-item PR -> Approve -> PO path only. Invoice/Provision/Service are
// deliberately deferred, same "materially bigger than what was asked, no real usage yet" call
// used for PokaYoke bulk-generation and AMC's Calendar/Report views.

const PR_SELECT_FIELDS = `
  p.PR_Header_Id AS id,
  p.PR_Number AS pr_number,
  p.PR_Date AS pr_date,
  p.PR_Type AS pr_type,
  p.Cost_Center_Id AS cost_center_id, cc.Cost_Center_Name AS cost_center_name,
  p.Expense_Category_Id AS expense_category_id, ec.Expense_Category_Name AS expense_category_name,
  p.Department_Id AS department_id, d.Department_Name AS department_name,
  p.SubDepartment_Id AS sub_department_id, sd.SubDepartment_Name AS sub_department_name,
  p.Cell_Id AS cell_id, c.Cell_Name AS cell_name,
  p.Equipment_Id AS equipment_id, e.Equipment_Name AS equipment_name,
  p.EquipmentSubUnits_Id AS sub_equipment_id, su.EquipmentSubUnit_Name AS sub_equipment_name,
  p.Purchase_Account_Id AS purchase_account_id, pa.Purchase_Account_Name AS purchase_account_name,
  p.Reason_Id AS reason_id, rs.Reason_Name AS reason_name,
  p.Route_Id AS route_id,
  p.PR_Value AS pr_value,
  p.Currency_Id AS currency_id, cur.Symbol AS currency_symbol, cur.Currency AS currency_name,
  p.PR_Value_As_Per_Currency AS pr_value_as_per_currency,
  p.Status_Area AS status_area,
  p.Status AS status,
  p.PR_Reference_Number AS pr_reference_number
`;

const PR_FROM_JOIN = `
  FROM T_MM_Purchase_Requisition_Details p
  LEFT JOIN M_PRPO_Cost_Center cc ON cc.Cost_Center_Id = p.Cost_Center_Id
  LEFT JOIN M_PRPO_Expense_Category ec ON ec.Expense_Category_Id = p.Expense_Category_Id
  LEFT JOIN M_OS_Departments d ON d.Department_Id = p.Department_Id
  LEFT JOIN M_OS_SubDepartments sd ON sd.SubDepartment_Id = p.SubDepartment_Id
  LEFT JOIN M_PP_Cells c ON c.Cell_Id = p.Cell_Id
  LEFT JOIN M_PP_Equipments e ON e.Equipment_Id = p.Equipment_Id
  LEFT JOIN M_PP_EquipmentSubUnitsMaster su ON su.EquipmentSubUnits_Id = p.EquipmentSubUnits_Id
  LEFT JOIN M_PRPO_Purchase_Account pa ON pa.Purchase_Account_Id = p.Purchase_Account_Id
  LEFT JOIN M_PRPO_Reason rs ON rs.Reason_Id = p.Reason_Id
  LEFT JOIN M_MM_Currency cur ON cur.Currency_Id = p.Currency_Id
`;

const PR_LINE_SELECT = `
  l.PR_Line_Id AS id,
  l.Item_Id AS item_id, i.Item_Name AS item_name, i.Item_Code AS item_code,
  l.UOM_Id AS uom_id, u.Item_UOM_Name AS uom_name,
  l.Quantity AS quantity,
  l.PR_Amount AS pr_amount
`;
const PR_LINE_FROM_JOIN = `
  FROM T_MM_Purchase_Requisition_Line_Details l
  LEFT JOIN m_mm_items_master i ON i.Item_Id = l.Item_Id
  LEFT JOIN m_mm_item_uom u ON u.Item_UOM_Id = l.UOM_Id
`;

async function fetchPrLines(pool, prHeaderId) {
  const result = await pool.request().input('id', sql.Int, prHeaderId)
    .query(`SELECT ${PR_LINE_SELECT} ${PR_LINE_FROM_JOIN} WHERE l.PR_Header_Id = @id ORDER BY l.PR_Line_Id ASC`);
  return result.recordset;
}

router.get('/requisitions', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 300 ${PR_SELECT_FIELDS} ${PR_FROM_JOIN} ORDER BY p.PR_Header_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch purchase requisitions' });
  }
});

// PRs eligible to become a PO: Approved and not already converted (Status_Area <> 'PO Created').
// The reference's Create_PO() only filters on Status = 'PR Approved' and lets an already-PO'd PR
// be picked again - excluding already-converted PRs here is a deliberate improvement, not a
// faithful copy.
router.get('/requisitions/approved', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT TOP 300 ${PR_SELECT_FIELDS} ${PR_FROM_JOIN}
      WHERE p.Status = 'PR Approved' AND ISNULL(p.Status_Area, '') <> 'PO Created'
      ORDER BY p.PR_Header_Id DESC
    `);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch approved purchase requisitions' });
  }
});

router.get('/requisitions/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const pool = await getPool();
    const header = await pool.request().input('id', sql.Int, id)
      .query(`SELECT ${PR_SELECT_FIELDS} ${PR_FROM_JOIN} WHERE p.PR_Header_Id = @id`);
    if (!header.recordset.length) {
      return res.status(404).json({ message: 'Purchase requisition not found' });
    }
    const lines = await fetchPrLines(pool, id);
    res.json({ ...header.recordset[0], line_items: lines });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch purchase requisition' });
  }
});

router.post('/requisitions', async (req, res) => {
  const {
    pr_number, pr_date, cost_center_id, expense_category_id, department_id, sub_department_id,
    cell_id, equipment_id, sub_equipment_id, purchase_account_id, reason_id, route_id,
    pr_value, currency_id, pr_value_as_per_currency, line_items,
  } = req.body;

  if (!pr_number || !pr_date || !cost_center_id || !expense_category_id || !Array.isArray(line_items) || !line_items.length) {
    return res.status(400).json({ message: 'PR Number, Date, Cost Center, Expense Category and at least one line item are required' });
  }

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('pr_type', sql.VarChar, 'Spare')
      .input('pr_number', sql.VarChar, pr_number)
      .input('pr_date', sql.Date, pr_date)
      .input('cost_center_id', sql.Int, cost_center_id)
      .input('expense_category_id', sql.Int, expense_category_id)
      .input('department_id', sql.Int, department_id || null)
      .input('sub_department_id', sql.Int, sub_department_id || null)
      .input('cell_id', sql.Int, cell_id || null)
      .input('equipment_id', sql.Int, equipment_id || null)
      .input('sub_equipment_id', sql.Int, sub_equipment_id || null)
      .input('purchase_account_id', sql.Int, purchase_account_id || null)
      .input('reason_id', sql.Int, reason_id || null)
      .input('route_id', sql.Int, route_id || null)
      .input('pr_value', sql.Numeric(18, 2), pr_value ? Number(pr_value) : 0)
      .input('currency_id', sql.Int, currency_id || null)
      .input('pr_value_currency', sql.Numeric(18, 2), pr_value_as_per_currency ? Number(pr_value_as_per_currency) : 0)
      .input('app_id', sql.VarChar, APP_ID)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO T_MM_Purchase_Requisition_Details
                (PR_Type, PR_Number, PR_Date, Cost_Center_Id, Expense_Category_Id, Department_Id, SubDepartment_Id,
                 Cell_Id, Equipment_Id, EquipmentSubUnits_Id, Purchase_Account_Id, Reason_Id, Route_Id,
                 PR_Value, Currency_Id, PR_Value_As_Per_Currency, Status_Area, Company_Application_Id, Created_By, Created_Date)
              OUTPUT INSERTED.PR_Header_Id AS id
              VALUES
                (@pr_type, @pr_number, @pr_date, @cost_center_id, @expense_category_id, @department_id, @sub_department_id,
                 @cell_id, @equipment_id, @sub_equipment_id, @purchase_account_id, @reason_id, @route_id,
                 @pr_value, @currency_id, @pr_value_currency, 'PR Created', @app_id, @created_by, GETDATE())`);

    const prHeaderId = inserted.recordset[0].id;
    for (const line of line_items) {
      await pool.request()
        .input('pr_header_id', sql.Int, prHeaderId)
        .input('item_id', sql.Int, line.item_id)
        .input('uom_id', sql.Int, line.uom_id)
        .input('quantity', sql.Int, Number(line.quantity) || 0)
        .input('pr_amount', sql.Numeric(18, 2), Number(line.pr_amount) || 0)
        .input('app_id', sql.VarChar, APP_ID)
        .input('created_by', sql.Int, req.user.id)
        .query(`INSERT INTO T_MM_Purchase_Requisition_Line_Details
                  (PR_Header_Id, Item_Id, UOM_Id, Quantity, PR_Amount, Company_Application_Id, Created_By, Created_Date)
                VALUES (@pr_header_id, @item_id, @uom_id, @quantity, @pr_amount, @app_id, @created_by, GETDATE())`);
    }

    const header = await pool.request().input('id', sql.Int, prHeaderId)
      .query(`SELECT ${PR_SELECT_FIELDS} ${PR_FROM_JOIN} WHERE p.PR_Header_Id = @id`);
    const lines = await fetchPrLines(pool, prHeaderId);
    res.status(201).json({ ...header.recordset[0], line_items: lines });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create purchase requisition' });
  }
});

router.put('/requisitions/:id', async (req, res) => {
  const { id } = req.params;
  const {
    pr_number, pr_date, cost_center_id, expense_category_id, department_id, sub_department_id,
    cell_id, equipment_id, sub_equipment_id, purchase_account_id, reason_id, route_id,
    pr_value, currency_id, pr_value_as_per_currency, line_items,
  } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('pr_number', sql.VarChar, pr_number)
      .input('pr_date', sql.Date, pr_date)
      .input('cost_center_id', sql.Int, cost_center_id)
      .input('expense_category_id', sql.Int, expense_category_id)
      .input('department_id', sql.Int, department_id || null)
      .input('sub_department_id', sql.Int, sub_department_id || null)
      .input('cell_id', sql.Int, cell_id || null)
      .input('equipment_id', sql.Int, equipment_id || null)
      .input('sub_equipment_id', sql.Int, sub_equipment_id || null)
      .input('purchase_account_id', sql.Int, purchase_account_id || null)
      .input('reason_id', sql.Int, reason_id || null)
      .input('route_id', sql.Int, route_id || null)
      .input('pr_value', sql.Numeric(18, 2), pr_value ? Number(pr_value) : 0)
      .input('currency_id', sql.Int, currency_id || null)
      .input('pr_value_currency', sql.Numeric(18, 2), pr_value_as_per_currency ? Number(pr_value_as_per_currency) : 0)
      .input('updated_by', sql.Int, req.user.id)
      .query(`UPDATE T_MM_Purchase_Requisition_Details SET
                PR_Number = @pr_number, PR_Date = @pr_date, Cost_Center_Id = @cost_center_id,
                Expense_Category_Id = @expense_category_id, Department_Id = @department_id, SubDepartment_Id = @sub_department_id,
                Cell_Id = @cell_id, Equipment_Id = @equipment_id, EquipmentSubUnits_Id = @sub_equipment_id,
                Purchase_Account_Id = @purchase_account_id, Reason_Id = @reason_id, Route_Id = @route_id,
                PR_Value = @pr_value, Currency_Id = @currency_id, PR_Value_As_Per_Currency = @pr_value_currency,
                Updated_By = @updated_by, Updated_Date = GETDATE()
              WHERE PR_Header_Id = @id`);

    if (Array.isArray(line_items)) {
      await pool.request().input('id', sql.Int, id).query('DELETE FROM T_MM_Purchase_Requisition_Line_Details WHERE PR_Header_Id = @id');
      for (const line of line_items) {
        await pool.request()
          .input('pr_header_id', sql.Int, id)
          .input('item_id', sql.Int, line.item_id)
          .input('uom_id', sql.Int, line.uom_id)
          .input('quantity', sql.Int, Number(line.quantity) || 0)
          .input('pr_amount', sql.Numeric(18, 2), Number(line.pr_amount) || 0)
          .input('app_id', sql.VarChar, APP_ID)
          .input('created_by', sql.Int, req.user.id)
          .query(`INSERT INTO T_MM_Purchase_Requisition_Line_Details
                    (PR_Header_Id, Item_Id, UOM_Id, Quantity, PR_Amount, Company_Application_Id, Created_By, Created_Date)
                  VALUES (@pr_header_id, @item_id, @uom_id, @quantity, @pr_amount, @app_id, @created_by, GETDATE())`);
      }
    }

    const header = await pool.request().input('id', sql.Int, id)
      .query(`SELECT ${PR_SELECT_FIELDS} ${PR_FROM_JOIN} WHERE p.PR_Header_Id = @id`);
    const lines = await fetchPrLines(pool, id);
    res.json({ ...header.recordset[0], line_items: lines });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update purchase requisition' });
  }
});

router.put('/requisitions/:id/approve', async (req, res) => {
  const { id } = req.params;
  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).input('updated_by', sql.Int, req.user.id)
      .query(`UPDATE T_MM_Purchase_Requisition_Details SET Status = 'PR Approved', Updated_By = @updated_by, Updated_Date = GETDATE() WHERE PR_Header_Id = @id`);
    const header = await pool.request().input('id', sql.Int, id).query(`SELECT ${PR_SELECT_FIELDS} ${PR_FROM_JOIN} WHERE p.PR_Header_Id = @id`);
    res.json(header.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to approve purchase requisition' });
  }
});

router.put('/requisitions/:id/reject', async (req, res) => {
  const { id } = req.params;
  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).input('updated_by', sql.Int, req.user.id)
      .query(`UPDATE T_MM_Purchase_Requisition_Details SET Status = 'PR Rejected', Updated_By = @updated_by, Updated_Date = GETDATE() WHERE PR_Header_Id = @id`);
    const header = await pool.request().input('id', sql.Int, id).query(`SELECT ${PR_SELECT_FIELDS} ${PR_FROM_JOIN} WHERE p.PR_Header_Id = @id`);
    res.json(header.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to reject purchase requisition' });
  }
});

router.delete('/requisitions/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM T_MM_Purchase_Requisition_Line_Details WHERE PR_Header_Id = @id');
    await pool.request().input('id', sql.Int, id).query('DELETE FROM T_MM_Purchase_Requisition_Details WHERE PR_Header_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete purchase requisition' });
  }
});

// ---------------------------------------------------------------------------------------------
// Purchase Orders
// ---------------------------------------------------------------------------------------------

const PO_SELECT_FIELDS = `
  o.PO_Header_Id AS id,
  o.PR_Header_Id AS pr_header_id, p.PR_Number AS pr_number,
  o.PO_Number AS po_number,
  o.PO_Date AS po_date,
  o.Cost_Saving AS cost_saving,
  o.Action_For_Cost_Saving AS action_for_cost_saving,
  o.Saving_Amount AS saving_amount,
  o.Vendor_Id AS vendor_id, v.Vendor_Name AS vendor_name,
  o.Vendor_Contact_Number AS vendor_contact_number,
  o.Working_Status AS working_status,
  o.PO_Value AS po_value,
  o.Currency_Id AS currency_id, cur.Symbol AS currency_symbol, cur.Currency AS currency_name,
  o.PO_Not_Share AS po_not_share
`;
const PO_FROM_JOIN = `
  FROM T_MM_Purchase_Order_Details o
  LEFT JOIN T_MM_Purchase_Requisition_Details p ON p.PR_Header_Id = o.PR_Header_Id
  LEFT JOIN M_MM_Vendors v ON v.Vendor_Id = o.Vendor_Id
  LEFT JOIN M_MM_Currency cur ON cur.Currency_Id = o.Currency_Id
`;

const PO_LINE_SELECT = `
  l.PO_Line_Id AS id,
  l.PR_Line_Id AS pr_line_id,
  l.Item_Id AS item_id, i.Item_Name AS item_name, i.Item_Code AS item_code,
  l.UOM_Id AS uom_id, u.Item_UOM_Name AS uom_name,
  l.Quantity AS quantity,
  l.PR_Amount AS pr_amount
`;
const PO_LINE_FROM_JOIN = `
  FROM T_MM_Purchase_Order_Line_Details l
  LEFT JOIN m_mm_items_master i ON i.Item_Id = l.Item_Id
  LEFT JOIN m_mm_item_uom u ON u.Item_UOM_Id = l.UOM_Id
`;

async function fetchPoLines(pool, poHeaderId) {
  const result = await pool.request().input('id', sql.Int, poHeaderId)
    .query(`SELECT ${PO_LINE_SELECT} ${PO_LINE_FROM_JOIN} WHERE l.PO_Header_Id = @id ORDER BY l.PO_Line_Id ASC`);
  return result.recordset;
}

router.get('/orders', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 300 ${PO_SELECT_FIELDS} ${PO_FROM_JOIN} ORDER BY o.PO_Header_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch purchase orders' });
  }
});

router.get('/orders/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const pool = await getPool();
    const header = await pool.request().input('id', sql.Int, id)
      .query(`SELECT ${PO_SELECT_FIELDS} ${PO_FROM_JOIN} WHERE o.PO_Header_Id = @id`);
    if (!header.recordset.length) {
      return res.status(404).json({ message: 'Purchase order not found' });
    }
    const lines = await fetchPoLines(pool, id);
    res.json({ ...header.recordset[0], line_items: lines });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch purchase order' });
  }
});

router.post('/orders', async (req, res) => {
  const {
    pr_header_id, po_number, po_date, cost_saving, action_for_cost_saving, saving_amount,
    vendor_id, vendor_contact_number, working_status, po_value, currency_id, po_not_share, line_items,
  } = req.body;

  if (!pr_header_id || !po_number || !po_date || !vendor_id || !Array.isArray(line_items) || !line_items.length) {
    return res.status(400).json({ message: 'Purchase Requisition, PO Number, Date, Vendor and at least one line item are required' });
  }

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('pr_header_id', sql.Int, pr_header_id)
      .input('po_number', sql.VarChar, po_number)
      .input('po_date', sql.Date, po_date)
      .input('cost_saving', sql.VarChar, cost_saving || '')
      .input('action_for_cost_saving', sql.VarChar, action_for_cost_saving || '')
      .input('saving_amount', sql.Numeric(18, 2), saving_amount ? Number(saving_amount) : 0)
      .input('vendor_id', sql.Int, vendor_id)
      .input('vendor_contact_number', sql.VarChar, vendor_contact_number || '')
      .input('working_status', sql.VarChar, working_status || 'Pending')
      .input('po_value', sql.Numeric(18, 2), po_value ? Number(po_value) : 0)
      .input('currency_id', sql.Int, currency_id || null)
      .input('po_not_share', sql.VarChar, po_not_share || '')
      .input('app_id', sql.VarChar, APP_ID)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO T_MM_Purchase_Order_Details
                (PR_Header_Id, PO_Number, PO_Date, Cost_Saving, Action_For_Cost_Saving, Saving_Amount, Vendor_Id,
                 Vendor_Contact_Number, Working_Status, PO_Value, Currency_Id, PO_Not_Share, Company_Application_Id, Created_By, Created_Date)
              OUTPUT INSERTED.PO_Header_Id AS id
              VALUES
                (@pr_header_id, @po_number, @po_date, @cost_saving, @action_for_cost_saving, @saving_amount, @vendor_id,
                 @vendor_contact_number, @working_status, @po_value, @currency_id, @po_not_share, @app_id, @created_by, GETDATE())`);

    const poHeaderId = inserted.recordset[0].id;
    for (const line of line_items) {
      await pool.request()
        .input('po_header_id', sql.Int, poHeaderId)
        .input('pr_line_id', sql.Int, line.pr_line_id)
        .input('item_id', sql.Int, line.item_id)
        .input('uom_id', sql.Int, line.uom_id)
        .input('quantity', sql.Int, Number(line.quantity) || 0)
        .input('pr_amount', sql.Numeric(18, 2), Number(line.pr_amount) || 0)
        .input('app_id', sql.VarChar, APP_ID)
        .input('created_by', sql.Int, req.user.id)
        .query(`INSERT INTO T_MM_Purchase_Order_Line_Details
                  (PO_Header_Id, PR_Line_Id, Item_Id, UOM_Id, Quantity, PR_Amount, Company_Application_Id, Created_By, Created_Date)
                VALUES (@po_header_id, @pr_line_id, @item_id, @uom_id, @quantity, @pr_amount, @app_id, @created_by, GETDATE())`);
    }

    await pool.request().input('pr_id', sql.Int, pr_header_id).input('updated_by', sql.Int, req.user.id)
      .query(`UPDATE T_MM_Purchase_Requisition_Details SET Status_Area = 'PO Created', Updated_By = @updated_by, Updated_Date = GETDATE() WHERE PR_Header_Id = @pr_id`);

    const header = await pool.request().input('id', sql.Int, poHeaderId)
      .query(`SELECT ${PO_SELECT_FIELDS} ${PO_FROM_JOIN} WHERE o.PO_Header_Id = @id`);
    const lines = await fetchPoLines(pool, poHeaderId);
    res.status(201).json({ ...header.recordset[0], line_items: lines });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create purchase order' });
  }
});

router.put('/orders/:id', async (req, res) => {
  const { id } = req.params;
  const {
    po_number, po_date, cost_saving, action_for_cost_saving, saving_amount,
    vendor_id, vendor_contact_number, working_status, po_value, currency_id, po_not_share, line_items,
  } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('po_number', sql.VarChar, po_number)
      .input('po_date', sql.Date, po_date)
      .input('cost_saving', sql.VarChar, cost_saving || '')
      .input('action_for_cost_saving', sql.VarChar, action_for_cost_saving || '')
      .input('saving_amount', sql.Numeric(18, 2), saving_amount ? Number(saving_amount) : 0)
      .input('vendor_id', sql.Int, vendor_id)
      .input('vendor_contact_number', sql.VarChar, vendor_contact_number || '')
      .input('working_status', sql.VarChar, working_status || 'Pending')
      .input('po_value', sql.Numeric(18, 2), po_value ? Number(po_value) : 0)
      .input('currency_id', sql.Int, currency_id || null)
      .input('po_not_share', sql.VarChar, po_not_share || '')
      .input('updated_by', sql.VarChar, String(req.user.id))
      .query(`UPDATE T_MM_Purchase_Order_Details SET
                PO_Number = @po_number, PO_Date = @po_date, Cost_Saving = @cost_saving,
                Action_For_Cost_Saving = @action_for_cost_saving, Saving_Amount = @saving_amount, Vendor_Id = @vendor_id,
                Vendor_Contact_Number = @vendor_contact_number, Working_Status = @working_status, PO_Value = @po_value,
                Currency_Id = @currency_id, PO_Not_Share = @po_not_share, Updated_By = @updated_by, Updated_Date = GETDATE()
              WHERE PO_Header_Id = @id`);

    if (Array.isArray(line_items)) {
      await pool.request().input('id', sql.Int, id).query('DELETE FROM T_MM_Purchase_Order_Line_Details WHERE PO_Header_Id = @id');
      for (const line of line_items) {
        await pool.request()
          .input('po_header_id', sql.Int, id)
          .input('pr_line_id', sql.Int, line.pr_line_id)
          .input('item_id', sql.Int, line.item_id)
          .input('uom_id', sql.Int, line.uom_id)
          .input('quantity', sql.Int, Number(line.quantity) || 0)
          .input('pr_amount', sql.Numeric(18, 2), Number(line.pr_amount) || 0)
          .input('app_id', sql.VarChar, APP_ID)
          .input('created_by', sql.Int, req.user.id)
          .query(`INSERT INTO T_MM_Purchase_Order_Line_Details
                    (PO_Header_Id, PR_Line_Id, Item_Id, UOM_Id, Quantity, PR_Amount, Company_Application_Id, Created_By, Created_Date)
                  VALUES (@po_header_id, @pr_line_id, @item_id, @uom_id, @quantity, @pr_amount, @app_id, @created_by, GETDATE())`);
      }
    }

    const header = await pool.request().input('id', sql.Int, id)
      .query(`SELECT ${PO_SELECT_FIELDS} ${PO_FROM_JOIN} WHERE o.PO_Header_Id = @id`);
    const lines = await fetchPoLines(pool, id);
    res.json({ ...header.recordset[0], line_items: lines });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update purchase order' });
  }
});

router.delete('/orders/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM T_MM_Purchase_Order_Line_Details WHERE PO_Header_Id = @id');
    await pool.request().input('id', sql.Int, id).query('DELETE FROM T_MM_Purchase_Order_Details WHERE PO_Header_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete purchase order' });
  }
});

module.exports = router;
