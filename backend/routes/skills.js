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

const SELECT_FIELDS = `
  s.Skill_Id AS id,
  s.Skill_Name AS skill_name,
  s.Skill_Duration AS skill_duration,
  s.Plant_Id AS plant_id,
  p.Plant_Name AS plant_name,
  CASE WHEN s.Skill_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

const FROM_JOIN = `
  FROM M_HR_EMployee_Skills s
  LEFT JOIN M_OS_Plants p ON p.Plant_Id = s.Plant_Id
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 200 ${SELECT_FIELDS} ${FROM_JOIN} ORDER BY s.Skill_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch skills' });
  }
});

router.post('/', async (req, res) => {
  const { skill_name, skill_duration, plant_id, status } = req.body;

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('skill_name', sql.VarChar, skill_name || '')
      .input('skill_duration', sql.VarChar, skill_duration || '')
      .input('plant_id', sql.Int, plant_id || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO M_HR_EMployee_Skills (Skill_Name, Skill_Duration, Plant_Id, Skill_Active, Created_By, Created_Date)
              OUTPUT INSERTED.Skill_Id AS id
              VALUES (@skill_name, @skill_duration, @plant_id, @active, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE s.Skill_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create skill' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { skill_name, skill_duration, plant_id, status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('skill_name', sql.VarChar, skill_name || '')
      .input('skill_duration', sql.VarChar, skill_duration || '')
      .input('plant_id', sql.Int, plant_id || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE M_HR_EMployee_Skills SET Skill_Name = @skill_name, Skill_Duration = @skill_duration, Plant_Id = @plant_id,
                Skill_Active = @active, Updated_By = @modified_by, Updated_Date = GETDATE()
              WHERE Skill_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE s.Skill_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update skill' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM M_HR_EMployee_Skills WHERE Skill_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete skill' });
  }
});

module.exports = router;
