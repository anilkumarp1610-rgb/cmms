-- New fields found on M_HR_Employees in SMRC_CMMS_DB_20221029 that our
-- m_hr_employees (33 vs 26 columns) doesn't have yet.
USE [Reydel_Home_Client_DB_V2];
GO

IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.m_hr_employees') AND name = 'Skill_Id')
  ALTER TABLE m_hr_employees ADD Skill_Id int NULL;
GO
IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.m_hr_employees') AND name = 'Station_Id')
  ALTER TABLE m_hr_employees ADD Station_Id int NULL;
GO
IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.m_hr_employees') AND name = 'ReportingTo_Id')
  ALTER TABLE m_hr_employees ADD ReportingTo_Id int NULL;
GO
IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.m_hr_employees') AND name = 'Employee_Image_Path')
  ALTER TABLE m_hr_employees ADD Employee_Image_Path varchar(5000) NULL;
GO
IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.m_hr_employees') AND name = 'Is_Manager')
  ALTER TABLE m_hr_employees ADD Is_Manager bit NULL;
GO
IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.m_hr_employees') AND name = 'Plant_Id')
  ALTER TABLE m_hr_employees ADD Plant_Id int NULL;
GO
IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.m_hr_employees') AND name = 'IsSA')
  ALTER TABLE m_hr_employees ADD IsSA bit NULL;
GO
