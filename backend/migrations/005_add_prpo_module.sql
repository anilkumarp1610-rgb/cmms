-- PR-PO Module masters (Cost Center, Expense Category, Purchase Account, Reason, Route,
-- Currency, Currency Rate) were scoped out of every earlier phase — Phase 7 confirmed they
-- aren't in the real 76-menu RBAC inventory and deliberately left the whole "Purchase &
-- Finance" list unbuilt (see development-plan.md). The client asked for this module by name
-- (PR-PO Module screenshot, 2026-08-23), which is the documented trigger to finally build it.
--
-- These CREATE TABLE blocks are copied verbatim from the gap-analysis in
-- 001_sync_with_smrc_source.sql (same IF NOT EXISTS guards) rather than re-derived, since that
-- file is the one place in this project where "does this table exist on the live DB" was
-- already checked against SMRC_CMMS_DB_20221029 table-by-table. Pulled into their own file
-- because 001 covers the whole schema and was never run as one big batch — each module's
-- tables get created only when that module is actually being built, same as 002/003/004.
USE [SMRC_CMMS_DB_20221029];
GO

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'M_MM_Currency')
BEGIN
  CREATE TABLE [dbo].[M_MM_Currency] (
    [Currency_Id] int IDENTITY(1,1) NOT NULL,
    [Country] varchar(50) NOT NULL,
    [Currency] varchar(50) NOT NULL,
    [Code] varchar(50) NOT NULL,
    [Symbol] varchar(50) NOT NULL,
    CONSTRAINT [PK_M_MM_Currency] PRIMARY KEY ([Currency_Id])
  );
END
GO

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'M_MM_Currency_Rate')
BEGIN
  CREATE TABLE [dbo].[M_MM_Currency_Rate] (
    [Currency_Rate_id] int IDENTITY(1,1) NOT NULL,
    [Currency_Id] int NOT NULL,
    [Currency_Rate] float(53) NOT NULL,
    [Is_Active] bit NOT NULL,
    [Created_By] int NOT NULL,
    [Created_Date] date NOT NULL,
    [Modified_By] int NULL,
    [Modified_Date] date NULL
  );
END
GO

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'M_PRPO_Cost_Center')
BEGIN
  CREATE TABLE [dbo].[M_PRPO_Cost_Center] (
    [Cost_Center_Id] int IDENTITY(1,1) NOT NULL,
    [Cost_Center_Name] varchar(50) NOT NULL,
    [Cost_Center_Code] varchar(50) NOT NULL,
    [Cost_Center_Active] bit NOT NULL,
    [Created_By] int NOT NULL,
    [Created_Date] date NOT NULL,
    [Updated_By] int NULL,
    [Updated_Date] date NULL,
    [Company_Application_Id] varchar(50) NOT NULL,
    CONSTRAINT [PK_M_PRPO_Cost_Center] PRIMARY KEY ([Cost_Center_Id])
  );
END
GO

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'M_PRPO_Expense_Category')
BEGIN
  CREATE TABLE [dbo].[M_PRPO_Expense_Category] (
    [Expense_Category_Id] int IDENTITY(1,1) NOT NULL,
    [Expense_Category_Name] varchar(50) NOT NULL,
    [Expense_Category_Code] varchar(50) NOT NULL,
    [Expense_Category_Active] bit NOT NULL,
    [Created_By] int NOT NULL,
    [Created_Date] date NOT NULL,
    [Updated_By] int NULL,
    [Updated_Date] date NULL,
    [Company_Application_Id] varchar(50) NOT NULL,
    CONSTRAINT [PK_M_PRPO_Expense_Category] PRIMARY KEY ([Expense_Category_Id])
  );
END
GO

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'M_PRPO_Purchase_Account')
BEGIN
  CREATE TABLE [dbo].[M_PRPO_Purchase_Account] (
    [Purchase_Account_Id] int IDENTITY(1,1) NOT NULL,
    [Purchase_Account_Name] varchar(50) NOT NULL,
    [Purchase_Account_Code] varchar(50) NOT NULL,
    [Purchase_Account_Active] bit NOT NULL,
    [Created_By] int NOT NULL,
    [Created_Date] date NOT NULL,
    [Updated_By] int NULL,
    [Updated_Date] date NULL,
    [Company_Application_Id] varchar(50) NOT NULL,
    CONSTRAINT [PK_M_PRPO_Purchase_Account] PRIMARY KEY ([Purchase_Account_Id])
  );
END
GO

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'M_PRPO_Reason')
BEGIN
  CREATE TABLE [dbo].[M_PRPO_Reason] (
    [Reason_Id] int IDENTITY(1,1) NOT NULL,
    [Reason_Name] varchar(50) NOT NULL,
    [Reason_Code] varchar(50) NOT NULL,
    [Reason_Active] bit NOT NULL,
    [Created_By] int NOT NULL,
    [Created_Date] date NOT NULL,
    [Updated_By] int NULL,
    [Updated_Date] date NULL,
    [Company_Application_Id] varchar(50) NOT NULL,
    CONSTRAINT [PK_M_PRPO_Reason] PRIMARY KEY ([Reason_Id])
  );
END
GO

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'M_PRPO_Route')
BEGIN
  CREATE TABLE [dbo].[M_PRPO_Route] (
    [Route_Id] int IDENTITY(1,1) NOT NULL,
    [Employee_Id] int NOT NULL,
    [Route_Active] bit NOT NULL,
    [Created_By] int NOT NULL,
    [Created_Date] date NOT NULL,
    [Updated_By] int NULL,
    [Updated_Date] date NULL,
    [Company_Application_Id] varchar(50) NOT NULL,
    CONSTRAINT [PK_M_PRPO_Route] PRIMARY KEY ([Route_Id])
  );
END
GO
