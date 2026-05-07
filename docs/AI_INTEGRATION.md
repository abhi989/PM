# AI Integration Documentation

## Overview

The Kanban PM application integrates with OpenRouter AI to provide natural language control of the Kanban board. Users can chat with the AI to create, update, move, and delete cards, as well as rename columns.

## Architecture

### Components

1. **AI Client** (`backend/ai_client.py`)
   - Handles communication with OpenRouter API
   - Supports both plain text and structured JSON responses
   - Async/await for non-blocking requests

2. **System Prompt** (`backend/prompts.py`)
   - Defines AI's role and capabilities
   - Provides response format instructions
   - Includes examples of good responses

3. **Structured Output Models** (`backend/models.py`)
   - Pydantic models for type-safe AI responses
   - Separate models for each operation type
   - Validation of AI-generated updates

4. **Chat Endpoint** (`POST /api/chat`)
   - Orchestrates AI interaction
   - Applies board updates
   - Stores conversation history

## API Endpoint

### POST /api/chat

**Authentication**: Required (Bearer token)

**Request Body**:
```json
{
  "message": "Your natural language request"
}
```

**Response**:
```json
{
  "message": "AI's conversational response",
  "board": {
    "columns": [...],
    "cards": {...}
  }
}
```

The response includes both the AI's message and the updated board state.

## Structured Output Schema

### AIResponse

```python
class AIResponse(BaseModel):
    message: str                              # Conversational response to user
    board_updates: Optional[BoardUpdates]     # Changes to apply (if any)
```

### BoardUpdates

```python
class BoardUpdates(BaseModel):
    cards_to_add: list[CardToAdd] = []
    cards_to_update: list[CardToUpdate] = []
    cards_to_delete: list[str] = []           # Card IDs
    cards_to_move: list[CardToMove] = []
    columns_to_rename: list[ColumnToRename] = []
```

### Operation Models

**CardToAdd**:
```python
{
  "columnId": "col-backlog",
  "title": "Card title",
  "details": "Card details"
}
```

**CardToUpdate**:
```python
{
  "cardId": "card-123",
  "title": "New title",        # Optional
  "details": "New details"     # Optional
}
```

**CardToMove**:
```python
{
  "cardId": "card-123",
  "targetColumnId": "col-done",
  "position": 0                # 0-indexed position in column
}
```

**ColumnToRename**:
```python
{
  "columnId": "col-review",
  "title": "QA Testing"
}
```

## How It Works

### Request Flow

1. User sends chat message to `/api/chat`
2. Backend fetches current board state
3. Backend fetches conversation history (last 20 messages)
4. Backend builds prompt with:
   - System prompt (role and instructions)
   - Current board state as JSON
   - Conversation history
   - User's message
5. Backend calls OpenRouter API with JSON mode enabled
6. AI responds with structured JSON
7. Backend parses and validates response
8. Backend applies board updates (if any)
9. Backend saves user and AI messages to database
10. Backend returns AI message and updated board

### Board Update Processing

The chat endpoint processes updates in this order:

1. **Add cards**: Generate new IDs and append to specified columns
2. **Update cards**: Modify title/details of existing cards
3. **Delete cards**: Remove from both cards dict and column cardIds
4. **Move cards**: Remove from source column, insert at target position
5. **Rename columns**: Update column title

All updates are applied to the in-memory board data, then saved to the database as a single transaction.

## Conversation History

Chat messages are stored in the `chat_messages` table:

```sql
CREATE TABLE chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    role TEXT NOT NULL,              -- 'user' or 'assistant'
    content TEXT NOT NULL,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
)
```

The last 20 messages are included in each AI request to maintain context.

## AI Model Configuration

- **Provider**: OpenRouter
- **Model**: `openai/gpt-oss-120b:free`
- **Response Format**: `json_object` mode
- **Timeout**: 30 seconds
- **API Key**: Loaded from `OPENROUTER_API_KEY` environment variable

## Example Interactions

### Read-Only Query

**User**: "What cards are in the Backlog?"

**AI Response**:
```json
{
  "message": "In the Backlog column, you have two cards:\n1. Align roadmap themes\n2. Gather customer signals\nLet me know if you'd like to move any forward!",
  "board_updates": null
}
```

### Add Card

**User**: "Add a card 'Setup CI/CD' to Backlog"

**AI Response**:
```json
{
  "message": "I've added 'Setup CI/CD' to your Backlog!",
  "board_updates": {
    "cards_to_add": [
      {
        "columnId": "col-backlog",
        "title": "Setup CI/CD",
        "details": ""
      }
    ]
  }
}
```

### Move Card

**User**: "Move the Setup CI/CD card to In Progress"

**AI Response**:
```json
{
  "message": "I've moved 'Setup CI/CD' to In Progress. Good luck!",
  "board_updates": {
    "cards_to_move": [
      {
        "cardId": "card-abc123",
        "targetColumnId": "col-progress",
        "position": 0
      }
    ]
  }
}
```

### Rename Column

**User**: "Rename Review to QA Testing"

**AI Response**:
```json
{
  "message": "The Review column has been renamed to QA Testing!",
  "board_updates": {
    "columns_to_rename": [
      {
        "columnId": "col-review",
        "title": "QA Testing"
      }
    ]
  }
}
```

### Delete Card

**User**: "Delete the Setup CI/CD card"

**AI Response**:
```json
{
  "message": "The 'Setup CI/CD' card has been removed from your board.",
  "board_updates": {
    "cards_to_delete": ["card-abc123"]
  }
}
```

## Error Handling

### AI Client Errors

- **Timeout**: 30-second timeout with clear error message
- **Empty Response**: Validates response is not None or empty
- **Invalid JSON**: Catches JSON parse errors and logs raw response
- **HTTP Errors**: Handles 4xx/5xx responses from OpenRouter

### Chat Endpoint Errors

- **Board Not Found**: Returns 404 if user has no board
- **AI Client Error**: Returns 500 with error details
- **Processing Error**: Returns 500 with generic error message

## Rate Limiting

The free OpenRouter model has rate limits:
- Recommended to wait 5-10 seconds between requests
- Rate limit errors are caught and returned as 500 errors
- Consider upgrading to paid tier for production use

## Design Decisions

1. **JSON Mode**: Using OpenRouter's `json_object` response format for structured outputs
2. **Conversation History**: Limited to 20 messages to control token usage
3. **Optimistic Updates**: Updates applied immediately to board state
4. **Single Transaction**: All board updates saved together after AI response
5. **Error Recovery**: Failed AI requests don't affect board state
6. **Read-Only Detection**: AI only makes changes when explicitly requested

## Testing

### Manual Tests Completed

- ✓ Read-only query (no board changes)
- ✓ Add single card
- ✓ Move card between columns
- ✓ Rename column
- ✓ Delete card

### Observed Behavior

- Response times: 7-9 seconds for typical requests
- Free model works well for single operations
- Multi-operation requests may hit rate limits
- JSON parsing and validation working correctly
- Conversation history maintained across requests

## Future Enhancements

1. **Streaming Responses**: Use Server-Sent Events for real-time AI responses
2. **Retry Logic**: Automatic retry on rate limit errors
3. **Better Model**: Upgrade to paid tier for faster, more reliable responses
4. **Batch Operations**: Optimize multi-card operations
5. **Undo/Redo**: Add ability to rollback AI changes
6. **Card Details**: AI could auto-generate card descriptions
7. **Smart Suggestions**: Proactively suggest board improvements
