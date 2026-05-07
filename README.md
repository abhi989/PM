# Kanban PM - AI-Powered Project Management

A modern, AI-assisted Kanban board application built with Next.js and FastAPI.

## Features

- **Kanban Board**: Drag-and-drop card management across five customizable columns
- **AI Assistant**: Natural language interface to manage your board
- **Real-time Updates**: All changes persist immediately to SQLite database
- **Authentication**: Simple login system (MVP uses hardcoded credentials)
- **Docker**: Everything packaged in a single container
- **Beautiful UI**: Modern design with gradient backgrounds and smooth animations

## Quick Start

### Prerequisites

- Docker Desktop installed and running
- Windows: PowerShell or Command Prompt
- Mac/Linux: Terminal with bash

### Installation

1. Clone the repository
2. Ensure `.env` file exists in project root with `OPENROUTER_API_KEY`
3. Start the application:

**Windows:**
```bash
scripts\start.bat
```

**Mac/Linux:**
```bash
scripts/start.sh
```

The application will be available at: http://localhost:8000

### Login Credentials (MVP)

- Username: `user`
- Password: `password`

### Stopping the Application

**Windows:**
```bash
scripts\stop.bat
```

**Mac/Linux:**
```bash
scripts/stop.sh
```

## Using the AI Assistant

1. Click the "AI Chat" button in the header
2. Type natural language commands like:
   - "What cards are in the Backlog?"
   - "Add a card 'Design new feature' to In Progress"
   - "Move the Design new feature card to Done"
   - "Rename the Review column to QA Testing"
   - "Delete the old task card"

The AI will understand your request and update the board accordingly!

## Project Structure

```
pm/
├── backend/              # FastAPI backend
│   ├── main.py          # API routes and application entry
│   ├── auth.py          # Authentication logic
│   ├── database.py      # SQLite database operations
│   ├── models.py        # Pydantic models
│   ├── ai_client.py     # OpenRouter AI integration
│   ├── prompts.py       # AI system prompts
│   └── pyproject.toml   # Python dependencies
├── frontend/            # Next.js frontend
│   ├── src/
│   │   ├── app/        # Next.js app directory
│   │   ├── components/ # React components
│   │   └── lib/        # Utilities and API client
│   └── package.json    # Node dependencies
├── data/               # SQLite database (created on first run)
├── docs/               # Project documentation
├── scripts/            # Start/stop scripts
├── Dockerfile          # Multi-stage Docker build
└── .env               # Environment variables (API keys)
```

## Technology Stack

### Frontend
- **Next.js 16** - React framework with static export
- **React 19** - UI library
- **TypeScript** - Type safety
- **Tailwind CSS** - Styling
- **dnd-kit** - Drag and drop functionality

### Backend
- **FastAPI** - Python web framework
- **SQLite** - Database
- **OpenRouter** - AI API integration
- **Pydantic** - Data validation
- **uvicorn** - ASGI server

### DevOps
- **Docker** - Containerization
- **uv** - Fast Python package manager

## API Documentation

When the application is running, interactive API documentation is available at:

- Swagger UI: http://localhost:8000/docs
- ReDoc: http://localhost:8000/redoc

## Database

The application uses SQLite with three main tables:

- **users** - User authentication (MVP uses single hardcoded user)
- **boards** - Board data stored as JSON blobs
- **chat_messages** - Conversation history with AI

The database file is created automatically at `data/kanban.db` on first run.

## AI Integration

The application uses OpenRouter to access AI models:

- **Model**: `openai/gpt-oss-120b:free`
- **Response Time**: 7-9 seconds average
- **Features**:
  - Read board state
  - Create cards in any column
  - Update card titles and details
  - Move cards between columns
  - Delete cards
  - Rename columns
  - Maintain conversation history

## Development

### Backend Development

```bash
cd backend
uv pip install -r pyproject.toml
uvicorn main:app --reload
```

### Frontend Development

```bash
cd frontend
npm install
npm run dev
```

### Running Tests

```bash
cd backend
pytest tests/
```

```bash
cd frontend
npm test
```

## Configuration

### Environment Variables

Create a `.env` file in the project root:

```
OPENROUTER_API_KEY=your_api_key_here
```

### Color Scheme

The application uses a consistent color palette:

- **Accent Yellow**: `#ecad0a` - Highlights and accents
- **Blue Primary**: `#209dd7` - Links and key sections
- **Purple Secondary**: `#753991` - Buttons and important actions
- **Dark Navy**: `#032147` - Main headings
- **Gray Text**: `#888888` - Supporting text

## Documentation

- `docs/PLAN.md` - Detailed implementation plan and progress
- `docs/DATABASE.md` - Database schema and design decisions
- `docs/AI_INTEGRATION.md` - AI implementation details
- `backend/AGENTS.md` - Backend architecture documentation
- `frontend/AGENTS.md` - Frontend architecture documentation

## Limitations (MVP)

- Single hardcoded user (user/password)
- One board per user
- No team collaboration features
- Free AI model with rate limits
- In-memory session storage (lost on restart)
- Local deployment only

## Future Enhancements

- Multiple user support with proper authentication
- Multiple boards per user
- Team collaboration and sharing
- Upgrade to paid AI model for faster responses
- Persistent sessions with database storage
- Card attachments and comments
- Export/import functionality
- Mobile app version
- Real-time collaboration with WebSockets

## Contributing

This is an MVP project. Contributions are welcome!

## License

All rights reserved.

## Support

For issues or questions, please refer to the documentation in the `docs/` directory.
