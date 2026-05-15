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
  sessionStorage.removeItem("username");
  sessionStorage.removeItem("user_id");
}

export function getCurrentUsername(): string | null {
  if (typeof window === "undefined") return null;
  return sessionStorage.getItem("username");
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

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json();
}

export interface AuthResponse {
  token: string;
  user_id: string;
  username: string;
}

function persistAuth(response: AuthResponse): void {
  setAuthToken(response.token);
  sessionStorage.setItem("username", response.username);
  sessionStorage.setItem("user_id", response.user_id);
}

export async function login(username: string, password: string): Promise<AuthResponse> {
  const response = await apiRequest<AuthResponse>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
  persistAuth(response);
  return response;
}

export async function register(username: string, password: string): Promise<AuthResponse> {
  const response = await apiRequest<AuthResponse>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
  persistAuth(response);
  return response;
}

export async function logout(): Promise<void> {
  try {
    await apiRequest("/api/auth/logout", { method: "POST" });
  } finally {
    clearAuthToken();
  }
}

export function isAuthenticated(): boolean {
  return !!getAuthToken();
}

export type Priority = "low" | "medium" | "high";

export interface CardMeta {
  priority?: Priority;
  assignee?: string;
  dueDate?: string;
}

export interface BoardData {
  columns: Array<{
    id: string;
    title: string;
    cardIds: string[];
    wipLimit?: number;
  }>;
  cards: Record<string, {
    id: string;
    title: string;
    details: string;
    priority?: Priority;
    assignee?: string;
    dueDate?: string;
  }>;
}

export interface BoardSummary {
  id: number;
  name: string;
  created_at?: string | null;
  updated_at?: string | null;
  card_count: number;
}

// --- Board management ---

export async function getBoards(): Promise<BoardSummary[]> {
  return apiRequest("/api/boards");
}

export async function createBoard(name: string): Promise<BoardSummary> {
  return apiRequest("/api/boards", {
    method: "POST",
    body: JSON.stringify({ name }),
  });
}

export async function renameBoard(boardId: number, name: string): Promise<BoardSummary> {
  return apiRequest(`/api/boards/${boardId}`, {
    method: "PATCH",
    body: JSON.stringify({ name }),
  });
}

export async function deleteBoard(boardId: number): Promise<void> {
  await apiRequest(`/api/boards/${boardId}`, { method: "DELETE" });
}

export async function getBoard(boardId: number): Promise<BoardData> {
  return apiRequest(`/api/boards/${boardId}`);
}

export async function updateBoard(boardId: number, board: BoardData): Promise<BoardData> {
  return apiRequest(`/api/boards/${boardId}`, {
    method: "PUT",
    body: JSON.stringify(board),
  });
}

// --- Cards & columns (board-scoped) ---

export async function createCard(
  boardId: number,
  columnId: string,
  title: string,
  details: string,
  meta: CardMeta = {}
): Promise<BoardData> {
  return apiRequest(`/api/boards/${boardId}/cards`, {
    method: "POST",
    body: JSON.stringify({ columnId, title, details, ...meta }),
  });
}

export async function updateCard(
  boardId: number,
  cardId: string,
  updates: { title?: string; details?: string } & CardMeta
): Promise<BoardData> {
  return apiRequest(`/api/boards/${boardId}/cards/${cardId}`, {
    method: "PATCH",
    body: JSON.stringify(updates),
  });
}

export async function deleteCard(boardId: number, cardId: string): Promise<BoardData> {
  return apiRequest(`/api/boards/${boardId}/cards/${cardId}`, {
    method: "DELETE",
  });
}

export async function moveCard(
  boardId: number,
  cardId: string,
  targetColumnId: string,
  position: number
): Promise<BoardData> {
  return apiRequest(`/api/boards/${boardId}/cards/${cardId}/move`, {
    method: "PATCH",
    body: JSON.stringify({ targetColumnId, position }),
  });
}

export async function updateColumnTitle(
  boardId: number,
  columnId: string,
  title: string
): Promise<BoardData> {
  return apiRequest(`/api/boards/${boardId}/columns/${columnId}`, {
    method: "PATCH",
    body: JSON.stringify({ title }),
  });
}

export async function createColumn(
  boardId: number,
  title: string
): Promise<BoardData> {
  return apiRequest(`/api/boards/${boardId}/columns`, {
    method: "POST",
    body: JSON.stringify({ title }),
  });
}

export async function deleteColumn(
  boardId: number,
  columnId: string
): Promise<BoardData> {
  return apiRequest(`/api/boards/${boardId}/columns/${columnId}`, {
    method: "DELETE",
  });
}

export async function setColumnWipLimit(
  boardId: number,
  columnId: string,
  wipLimit: number | null
): Promise<BoardData> {
  return apiRequest(`/api/boards/${boardId}/columns/${columnId}/wip`, {
    method: "PATCH",
    body: JSON.stringify({ wipLimit }),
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

export async function sendChatMessage(
  boardId: number,
  message: string
): Promise<ChatResponse> {
  return apiRequest(`/api/boards/${boardId}/chat`, {
    method: "POST",
    body: JSON.stringify({ message }),
  });
}
