#!/bin/bash

echo "Stopping Kanban PM container..."
docker stop kanban-pm 2>/dev/null || true
docker rm kanban-pm 2>/dev/null || true

echo "Kanban PM stopped successfully"
