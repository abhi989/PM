const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "";

class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = "ApiError";
  }
}

function getAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  return sessionStorage.getItem("auth_token");
}

function setAuthToken(token: string): void {
  sessionStorage.setItem("auth_token", token);
}

function clearAuthToken(): void {
  sessionStorage.removeItem("auth_token");
}

async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: "Unknown error" }));
    throw new ApiError(response.status, error.detail || "Request failed");
  }

  return response.json();
}

export interface LoginResponse {
  token: string;
  user_id: string;
}

export async function login(username: string, password: string): Promise<LoginResponse> {
  const response = await apiRequest<LoginResponse>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
  
  setAuthToken(response.token);
  return response;
}

export async function logout(): Promise<void> {
  try {
    await apiRequest("/api/auth/logout", { method: "POST" });
  } finally {
    clearAuthToken();
  }
}

export async function getCurrentUser(): Promise<{ user_id: string; username: string }> {
  return apiRequest("/api/auth/me");
}

export function isAuthenticated(): boolean {
  return !!getAuthToken();
}

export interface BoardData {
  columns: Array<{
    id: string;
    title: string;
    cardIds: string[];
  }>;
  cards: Record<string, {
    id: string;
    title: string;
    details: string;
  }>;
}

export async function getBoard(): Promise<BoardData> {
  return apiRequest("/api/board");
}

export async function updateBoard(board: BoardData): Promise<BoardData> {
  return apiRequest("/api/board", {
    method: "PUT",
    body: JSON.stringify(board),
  });
}

export async function createCard(
  columnId: string,
  title: string,
  details: string
): Promise<BoardData> {
  return apiRequest("/api/cards", {
    method: "POST",
    body: JSON.stringify({ columnId, title, details }),
  });
}

export async function updateCard(
  cardId: string,
  updates: { title?: string; details?: string }
): Promise<BoardData> {
  return apiRequest(`/api/cards/${cardId}`, {
    method: "PATCH",
    body: JSON.stringify(updates),
  });
}

export async function deleteCard(cardId: string): Promise<BoardData> {
  return apiRequest(`/api/cards/${cardId}`, {
    method: "DELETE",
  });
}

export async function moveCard(
  cardId: string,
  targetColumnId: string,
  position: number
): Promise<BoardData> {
  return apiRequest(`/api/cards/${cardId}/move`, {
    method: "PATCH",
    body: JSON.stringify({ targetColumnId, position }),
  });
}

export async function updateColumnTitle(
  columnId: string,
  title: string
): Promise<BoardData> {
  return apiRequest(`/api/columns/${columnId}`, {
    method: "PATCH",
    body: JSON.stringify({ title }),
  });
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  timestamp?: string;
}

export interface ChatResponse {
  message: string;
  board: BoardData;
}

export async function sendChatMessage(message: string): Promise<ChatResponse> {
  return apiRequest("/api/chat", {
    method: "POST",
    body: JSON.stringify({ message }),
  });
}
