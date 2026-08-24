@echo off

:: Start backend
start "Backend Server" cmd /k "cd /d D:\AV Projects\cmms\backend && npm start"

:: Start frontend (npm run dev)
start "Frontend Server" cmd /k "cd /d D:\AV Projects\cmms\frontend && npm run dev"

exit