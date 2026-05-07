#!/bin/bash
set -e

echo "Building Kanban PM Docker image..."
docker build -t kanban-pm:latest .

echo ""
echo "Starting Kanban PM container..."
docker run -d \
    --name kanban-pm \
    -p 8000:8000 \
    --env-file .env \
    -v "$(pwd)/data":/app/data \
    kanban-pm:latest

echo ""
echo "Kanban PM is running!"
echo ""
echo "Access the app at: http://localhost:8000"
echo "Health check: http://localhost:8000/health"
echo "API docs: http://localhost:8000/docs"
echo ""
echo "To stop: run scripts/stop.sh"
