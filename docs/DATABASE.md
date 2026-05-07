# Database Schema Design

## Overview

The application uses SQLite for local persistence. The schema is designed for simplicity while supporting future multi-user capabilities.

## Schema Design

### Approach: JSON Blob Storage

For the MVP, we use a **JSON blob approach** to store the Kanban board data. This keeps the implementation simple and aligns with the application's current state management.

### Tables

```sql
CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE boards (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    board_data TEXT NOT NULL,  -- JSON blob of BoardData
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    role TEXT NOT NULL,  -- 'user' or 'assistant'
    content TEXT NOT NULL,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
);
```

### Schema Diagram

```
┌─────────────────┐
│     users       │
├─────────────────┤
│ id (PK)         │
│ username        │
│ password_hash   │
│ created_at      │
└────────┬────────┘
         │
         │ 1:1 (MVP)
         │ 1:N (future)
         │
┌────────┴────────┐         ┌─────────────────┐
│     boards      │         │  chat_messages  │
├─────────────────┤         ├─────────────────┤
│ id (PK)         │         │ id (PK)         │
│ user_id (FK)    │◄────────┤ user_id (FK)    │
│ board_data      │    1:N  │ role            │
│ updated_at      │         │ content         │
└─────────────────┘         │ timestamp       │
                            └─────────────────┘
```

## BoardData JSON Structure

The `board_data` column stores a JSON representation of the Kanban board:

```json
{
  "columns": [
    {
      "id": "col-backlog",
      "title": "Backlog",
      "cardIds": ["card-1", "card-2"]
    },
    {
      "id": "col-discovery",
      "title": "Discovery",
      "cardIds": ["card-3"]
    }
  ],
  "cards": {
    "card-1": {
      "id": "card-1",
      "title": "Task title",
      "details": "Task details"
    },
    "card-2": {
      "id": "card-2",
      "title": "Another task",
      "details": "More details"
    }
  }
}
```

## Design Rationale

### Why JSON Blob?

**Pros:**
- **Simplicity**: Single read/write operation for entire board
- **Fast prototyping**: Matches in-memory data structure
- **Atomic updates**: Board state changes are transactional
- **Flexible schema**: Easy to add new fields without migrations
- **Matches frontend**: No impedance mismatch with React state

**Cons:**
- **Querying limitations**: Can't easily query individual cards or columns
- **Data redundancy**: Card data duplicated if we need card-level queries later
- **Size limits**: SQLite text columns can be large, but entire board is small for MVP

### Alternative: Normalized Schema

A normalized approach would split into separate tables:

```sql
CREATE TABLE columns (
    id TEXT PRIMARY KEY,
    board_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    position INTEGER NOT NULL,
    FOREIGN KEY (board_id) REFERENCES boards(id)
);

CREATE TABLE cards (
    id TEXT PRIMARY KEY,
    column_id TEXT NOT NULL,
    title TEXT NOT NULL,
    details TEXT,
    position INTEGER NOT NULL,
    FOREIGN KEY (column_id) REFERENCES columns(id)
);
```

**Why we rejected this:**
- More complex queries (joins required)
- More code for CRUD operations
- Position management is tricky (reordering)
- Over-engineering for MVP scope
- Can migrate to this later if needed

## Example Queries

### Get user's board
```sql
SELECT board_data 
FROM boards 
WHERE user_id = ?;
```

### Update board
```sql
UPDATE boards 
SET board_data = ?, updated_at = CURRENT_TIMESTAMP 
WHERE user_id = ?;
```

### Insert new board (first time user)
```sql
INSERT INTO boards (user_id, board_data) 
VALUES (?, ?);
```

### Get chat history
```sql
SELECT role, content, timestamp 
FROM chat_messages 
WHERE user_id = ? 
ORDER BY timestamp ASC;
```

### Insert chat message
```sql
INSERT INTO chat_messages (user_id, role, content) 
VALUES (?, ?, ?);
```

## Migration Strategy

### Initial Setup
- Database is created automatically on first run if it doesn't exist
- `init_db()` function in `backend/database.py` creates all tables
- Default user created with hardcoded credentials (for MVP)

### Future Migrations
- SQLite doesn't support complex migrations well
- For MVP, we can drop and recreate tables (acceptable for local data)
- For production, would need a migration tool (e.g., Alembic)

### Data Migration Path (if needed later)
If we need to move to normalized schema:
1. Read JSON blob from `boards.board_data`
2. Parse JSON and extract columns and cards
3. Insert into new `columns` and `cards` tables
4. Keep old `boards` table for rollback safety

## Backup and Recovery

### Backup
SQLite database is a single file: `data/kanban.db`

**Manual backup:**
```bash
# Copy the database file
cp data/kanban.db data/kanban.backup.db

# Or use SQLite backup command
sqlite3 data/kanban.db ".backup data/kanban.backup.db"
```

**Docker volume:**
- Database is stored in mounted volume: `./data:/app/data`
- Survives container restarts
- Can be backed up like any file

### Recovery
```bash
# Restore from backup
cp data/kanban.backup.db data/kanban.db
```

### Data Loss Scenarios
- **Container deletion**: Data persists in volume
- **Volume deletion**: Data lost (need backup)
- **Corrupted database**: Restore from backup

## Performance Considerations

### Current Scale (MVP)
- Single user
- One board per user
- Estimated board size: ~10 columns, ~50 cards max
- JSON size: ~10-50 KB
- Performance: Sub-millisecond reads/writes

### Future Scale
If the application grows:
- **Multiple boards per user**: Add `board_id` to foreign keys
- **Large boards (100+ cards)**: Still fine with JSON blob (< 1 MB)
- **Many users (100+)**: SQLite can handle this
- **Concurrent writes**: SQLite supports this but may need WAL mode

### Optimization Opportunities
- Enable WAL mode for better concurrency: `PRAGMA journal_mode=WAL`
- Add indexes if querying by user_id frequently (already implicit via FK)
- Vacuum database periodically to reclaim space

## Security Considerations

### Password Storage
- **Never store plain text passwords**
- Use bcrypt or similar hashing (not implemented in MVP with hardcoded credentials)
- When adding real users, hash passwords before storing

### SQL Injection
- Use parameterized queries (always use `?` placeholders)
- FastAPI's SQLAlchemy/asyncpg handle this automatically

### Data Privacy
- Database file permissions should be restricted
- In Docker, volume is mounted with current user permissions

## Testing Database

### Unit Tests
```python
# Test database operations
def test_create_board():
    board_data = {"columns": [], "cards": {}}
    save_board(user_id=1, board_data=board_data)
    result = get_board(user_id=1)
    assert result == board_data

def test_get_nonexistent_board():
    result = get_board(user_id=999)
    assert result is None
```

### Manual Testing
```bash
# Connect to database
sqlite3 data/kanban.db

# Check tables
.tables

# Query boards
SELECT * FROM boards;

# Check schema
.schema boards
```

## Summary

The JSON blob approach is optimal for the MVP:
- Simple to implement
- Fast performance
- Easy to reason about
- Matches application structure
- Can migrate to normalized schema later if needed

The schema supports all required MVP features while leaving room for future growth.
