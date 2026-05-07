@echo off
echo Stopping Kanban PM container...
docker stop kanban-pm 2>nul
docker rm kanban-pm 2>nul

if %ERRORLEVEL% EQU 0 (
    echo Kanban PM stopped successfully
) else (
    echo No running container found or error stopping
)
