-- m_os_company.company_city_Id / company_pincode and M_SA_Statemaster.StateCode existed on the
-- old dev DB (Reydel_Home_Client_DB_V2) but were added directly via ALTER TABLE at some point,
-- never captured in a migration. Missing on SMRC_CMMS_DB_20221029, which broke the Company page's
-- city/state cascading select ("Unable to fetch companies" / "Unable to fetch states").
USE [SMRC_CMMS_DB_20221029];
GO

IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'm_os_company' AND COLUMN_NAME = 'company_city_Id')
BEGIN
  ALTER TABLE m_os_company ADD company_city_Id INT NULL;
END
GO

IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'm_os_company' AND COLUMN_NAME = 'company_pincode')
BEGIN
  ALTER TABLE m_os_company ADD company_pincode VARCHAR(50) NULL;
END
GO

IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'M_SA_Statemaster' AND COLUMN_NAME = 'StateCode')
BEGIN
  ALTER TABLE M_SA_Statemaster ADD StateCode VARCHAR(10) NULL;
END
GO
