@echo off
echo Building Kanban PM Docker image...
docker build -t kanban-pm:latest .
if %ERRORLEVEL% NEQ 0 (
    echo Failed to build Docker image
    exit /b 1
)

echo.
echo Starting Kanban PM container...
docker run -d ^
    --name kanban-pm ^
    -p 8000:8000 ^
    --env-file .env ^
    -v "%cd%\data":/app/data ^
    kanban-pm:latest

if %ERRORLEVEL% NEQ 0 (
    echo Failed to start container
    exit /b 1
)

echo.
echo Kanban PM is running!
echo.
echo Access the app at: http://localhost:8000
echo Health check: http://localhost:8000/health
echo API docs: http://localhost:8000/docs
echo.
echo To stop: run scripts\stop.bat
