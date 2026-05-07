# Stage 1: Build frontend
FROM node:22-slim AS frontend-builder

WORKDIR /app/frontend

COPY frontend/package*.json ./
RUN npm ci

COPY frontend/ ./
RUN npm run build

# Stage 2: Build final image
FROM python:3.12-slim

WORKDIR /app

RUN pip install uv

COPY backend/pyproject.toml backend/

WORKDIR /app/backend

RUN uv pip install --system -r pyproject.toml

COPY backend/ .

# Copy frontend build from previous stage
COPY --from=frontend-builder /app/frontend/out ./static/

EXPOSE 8000

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
