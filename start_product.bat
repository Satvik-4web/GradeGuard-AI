@echo off
title GradeGuard AI — Production Server
cd /d "%~dp0"
echo Starting GradeGuard AI (API + Web UI) on http://127.0.0.1:8000 ...
start "" "http://127.0.0.1:8000"
python -m uvicorn server:app --host 127.0.0.1 --port 8000
