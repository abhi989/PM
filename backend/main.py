from fastapi import FastAPI, HTTPException, Depends, Header
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel
from typing import Optional
import os
import auth

app = FastAPI(title="Kanban PM API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class LoginRequest(BaseModel):
    username: str
    password: str


class LoginResponse(BaseModel):
    token: str
    user_id: str


def get_current_user(authorization: Optional[str] = Header(None)) -> str:
    if not authorization:
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    if not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Invalid authentication scheme")
    
    token = authorization.replace("Bearer ", "")
    user_id = auth.get_user_from_token(token)
    
    if not user_id:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    
    return user_id


@app.get("/health")
def health_check():
    return {"status": "healthy", "service": "kanban-pm"}

@app.get("/api/hello")
def hello():
    return {"message": "Hello from FastAPI!", "version": "0.1.0"}

@app.post("/api/auth/login", response_model=LoginResponse)
def login(request: LoginRequest):
    if not auth.validate_credentials(request.username, request.password):
        raise HTTPException(status_code=401, detail="Invalid username or password")
    
    token = auth.create_session(request.username)
    return LoginResponse(token=token, user_id="1")

@app.post("/api/auth/logout")
def logout(user_id: str = Depends(get_current_user), authorization: Optional[str] = Header(None)):
    if authorization and authorization.startswith("Bearer "):
        token = authorization.replace("Bearer ", "")
        auth.invalidate_session(token)
    return {"message": "Logged out successfully"}

@app.get("/api/auth/me")
def get_current_user_info(user_id: str = Depends(get_current_user)):
    return {"user_id": user_id, "username": "user"}

static_dir = os.path.join(os.path.dirname(__file__), "static")
if os.path.exists(static_dir):
    app.mount("/", StaticFiles(directory=static_dir, html=True), name="static")
