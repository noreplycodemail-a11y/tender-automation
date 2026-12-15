@echo off
title TenderBot - do not close this window
cd /d "D:\Abhay\Projects\tender_automation_v3" || (echo Project folder not found & pause & exit /b)
start "" http://127.0.0.1:3000
call npm start
pause