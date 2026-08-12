require('dotenv').config();
const sql = require('mssql');
(async () => {
  const pool = await sql.connect({
    user: process.env.DB_USER, password: process.env.DB_PASSWORD, server: process.env.DB_SERVER, database: process.env.DB_NAME,
    options: { encrypt: false, trustServerCertificate: true },
  });

  const tables = [
    'T_CMMS_PokaYoke_Assignment_Details',
    'T_CMMS_PokaYoke_Checklist_Config_Details',
    'T_CMMS_PokaYoke_Checklist_Answers',
    'Pokayoke_Graph1',
    'Pokayoke_Graph2',
    'Pokayoke_Graph3',
    'Pokayoke_Graph4',
  ];

  for (const t of tables) {
    console.log('\n=====', t, '=====');
    const cols = await pool.request().query(`
      SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE, CHARACTER_MAXIMUM_LENGTH
      FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = '${t}'
      ORDER BY ORDINAL_POSITION
    `);
    if (!cols.recordset.length) {
      console.log('  (not found)');
      continue;
    }
    cols.recordset.forEach((c) => console.log(`  ${c.COLUMN_NAME} ${c.DATA_TYPE}${c.CHARACTER_MAXIMUM_LENGTH ? '(' + c.CHARACTER_MAXIMUM_LENGTH + ')' : ''} ${c.IS_NULLABLE === 'NO' ? 'NOT NULL' : ''}`));
    try {
      const cnt = await pool.request().query(`SELECT COUNT(*) AS c FROM ${t}`);
      console.log('  ROWS:', cnt.recordset[0].c);
    } catch (e) {
      console.log('  ROW COUNT ERROR:', e.message);
    }
  }

  await pool.close();
})();
