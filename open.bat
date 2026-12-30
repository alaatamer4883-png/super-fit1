@echo off
cd /d "%~dp0"
start "" http://localhost:8080/dashboard.html
npx --yes serve -l 8080 .
