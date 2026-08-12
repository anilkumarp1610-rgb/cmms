-- Widen UserPassword to fit bcrypt hashes (60 chars) - was varchar(50), which
-- truncated every hash and made the plaintext->bcrypt migrate-on-login path fail.
USE [Reydel_Home_Client_DB_V2];
GO

IF (SELECT CHARACTER_MAXIMUM_LENGTH FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'm_hr_employees' AND COLUMN_NAME = 'UserPassword') < 255
BEGIN
  ALTER TABLE m_hr_employees ALTER COLUMN UserPassword varchar(255) NOT NULL;
END
GO
