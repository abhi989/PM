"use client";

import { useState, useEffect } from "react";
import { KanbanBoard } from "@/components/KanbanBoard";
import { LoginForm } from "@/components/LoginForm";
import { isAuthenticated, login, register, logout } from "@/lib/api";

export default function Home() {
  const [mounted, setMounted] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);

  useEffect(() => {
    setMounted(true);
    setAuthenticated(isAuthenticated());
  }, []);

  const handleLogin = async (username: string, password: string) => {
    await login(username, password);
    setAuthenticated(true);
  };

  const handleRegister = async (username: string, password: string) => {
    await register(username, password);
    setAuthenticated(true);
  };

  const handleLogout = async () => {
    await logout();
    setAuthenticated(false);
  };

  if (!mounted) {
    return null;
  }

  if (!authenticated) {
    return <LoginForm onLogin={handleLogin} onRegister={handleRegister} />;
  }

  return <KanbanBoard onLogout={handleLogout} />;
}
