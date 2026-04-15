"use client";

import { useState } from "react";
import Link from "next/link";
import type { Project } from "@/server/db/database";

const PROJECT_COLORS = [
  "#4285F4", "#EA4335", "#FBBC04", "#34A853",
  "#FF6D00", "#9C27B0", "#00BCD4", "#E91E63",
];

interface ProjectWithCount extends Project {
  taskCount: number;
}

interface Props {
  userId: string;
  userName: string;
  userEmail: string;
  userImage?: string;
  initialProjects: ProjectWithCount[];
}

function pluralRu(n: number, one: string, few: string, many: string) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 14) return `${n} ${many}`;
  if (mod10 === 1) return `${n} ${one}`;
  if (mod10 >= 2 && mod10 <= 4) return `${n} ${few}`;
  return `${n} ${many}`;
}

export default function ProfileClient({
  userId, userName, userEmail, userImage, initialProjects,
}: Props) {
  const [projects, setProjects] = useState<ProjectWithCount[]>(initialProjects);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ name: "", color: PROJECT_COLORS[0] });
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [deleting, setDeleting] = useState<string | null>(null);

  const initials = userName.split(" ").slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("");

  /* ─── Create project ─── */
  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError("");
    if (!form.name.trim()) { setCreateError("Введите название проекта"); return; }
    setCreating(true);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      let data: { error?: string; project?: Project } | null = null;
      try {
        data = await res.json();
      } catch {
        setCreateError(`Ошибка сервера (${res.status}). Перезапустите dev-сервер.`);
        return;
      }
      if (!res.ok) { setCreateError(data?.error || "Ошибка создания"); return; }
      if (!data?.project) { setCreateError("Нет данных проекта в ответе"); return; }
      setProjects((prev) => [...prev, { ...data!.project!, taskCount: 0 }]);
      setForm({ name: "", color: PROJECT_COLORS[0] });
      setShowCreate(false);
    } catch (err) {
      setCreateError("Ошибка сети: " + String(err));
    }
    finally { setCreating(false); }
  };

  /* ─── Delete project ─── */
  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Удалить проект «${name}»?\nВсе задачи в нём будут безвозвратно удалены.`)) return;
    setDeleting(id);
    try {
      const res = await fetch(`/api/projects/${id}`, { method: "DELETE" });
      if (res.ok) setProjects((prev) => prev.filter((p) => p.id !== id));
    } catch {}
    finally { setDeleting(null); }
  };

  return (
    <div style={{ backgroundColor: "var(--bg)", minHeight: "100vh" }}>
      {/* ─── Header ─── */}
      <header
        className="sticky top-0 z-10 flex items-center justify-between px-5 md:px-10 h-16 border-b"
        style={{ backgroundColor: "rgba(13,13,15,.92)", backdropFilter: "blur(14px)", borderColor: "var(--border)" }}
      >
        <div className="text-xl font-black tracking-tight">
          Task<span style={{ color: "var(--orange)" }}>Flow</span>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right hidden sm:block">
            <div className="text-sm font-semibold">{userName}</div>
            <div className="text-xs" style={{ color: "var(--muted)" }}>{userEmail}</div>
          </div>
          {userImage ? (
            <img src={userImage} alt={userName} className="w-9 h-9 rounded-full border-2" style={{ borderColor: "var(--border)" }} />
          ) : (
            <div
              className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold border-2 flex-shrink-0"
              style={{ backgroundColor: "rgba(240,90,26,0.2)", borderColor: "var(--orange)", color: "var(--orange)" }}
            >
              {initials}
            </div>
          )}
          <a
            href="/api/auth/logout"
            className="text-sm px-3 py-1.5 rounded-lg border no-underline transition-all duration-150"
            style={{ color: "var(--muted)", borderColor: "var(--border)" }}
            onMouseEnter={(e) => { e.currentTarget.style.color = "var(--text)"; e.currentTarget.style.borderColor = "var(--muted)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = "var(--muted)"; e.currentTarget.style.borderColor = "var(--border)"; }}
          >
            Выйти
          </a>
        </div>
      </header>

      {/* ─── Main ─── */}
      <main className="px-5 md:px-10 py-8 max-w-[1100px] mx-auto">
        {/* Hero row */}
        <div className="flex items-start sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold mb-1">
              Привет, <span style={{ color: "var(--orange)" }}>{userName.split(" ")[0]}</span> 👋
            </h1>
            <p className="text-sm" style={{ color: "var(--muted)" }}>
              {projects.length === 0
                ? "Создайте первый проект, чтобы начать"
                : `${pluralRu(projects.length, "проект", "проекта", "проектов")} в вашем пространстве`}
            </p>
          </div>
          <button
            onClick={() => setShowCreate(true)}
            className="btn-primary inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-sm flex-shrink-0"
          >
            <span className="text-lg leading-none">+</span>
            <span className="hidden sm:inline">Новый проект</span>
          </button>
        </div>

        {/* ─── Empty state ─── */}
        {projects.length === 0 && (
          <div
            className="flex flex-col items-center justify-center rounded-2xl border py-20 text-center"
            style={{ backgroundColor: "var(--bg2)", borderColor: "var(--border)" }}
          >
            <div className="text-6xl mb-5">📋</div>
            <h2 className="text-xl font-bold mb-2">Пока нет проектов</h2>
            <p className="text-sm mb-7 max-w-xs" style={{ color: "var(--muted)" }}>
              Создайте первый проект и начните управлять задачами вашей команды
            </p>
            <button
              onClick={() => setShowCreate(true)}
              className="btn-primary px-7 py-3 rounded-xl font-semibold text-sm"
            >
              Создать проект
            </button>
          </div>
        )}

        {/* ─── Projects grid ─── */}
        {projects.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {projects.map((project) => (
              <div
                key={project.id}
                className="flex flex-col border rounded-2xl p-6 gap-4 transition-all duration-200"
                style={{ backgroundColor: "var(--card)", borderColor: "var(--border)" }}
                onMouseEnter={(e) => { e.currentTarget.style.borderColor = project.color; e.currentTarget.style.transform = "translateY(-2px)"; }}
                onMouseLeave={(e) => { e.currentTarget.style.borderColor = "var(--border)"; e.currentTarget.style.transform = ""; }}
              >
                {/* Top row: color + name + delete */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-4 h-4 rounded-full flex-shrink-0"
                      style={{ backgroundColor: project.color }}
                    />
                    <h3 className="text-base font-bold leading-tight truncate">{project.name}</h3>
                  </div>
                  <button
                    onClick={() => handleDelete(project.id, project.name)}
                    disabled={deleting === project.id}
                    className="text-xs w-7 h-7 flex items-center justify-center rounded-lg border flex-shrink-0 transition-colors duration-150"
                    style={{ borderColor: "var(--border)", color: "var(--muted)" }}
                    title="Удалить проект"
                    onMouseEnter={(e) => { e.currentTarget.style.color = "#ff8080"; e.currentTarget.style.borderColor = "#ff8080"; }}
                    onMouseLeave={(e) => { e.currentTarget.style.color = "var(--muted)"; e.currentTarget.style.borderColor = "var(--border)"; }}
                  >
                    {deleting === project.id ? "·" : "✕"}
                  </button>
                </div>

                {/* Stats row */}
                <div className="flex items-center gap-4 text-xs" style={{ color: "var(--muted)" }}>
                  <span>📋 {pluralRu(project.taskCount, "задача", "задачи", "задач")}</span>
                  <span>
                    📅 {new Date(project.createdAt).toLocaleDateString("ru-RU", { day: "numeric", month: "short" })}
                  </span>
                </div>

                {/* Color strip */}
                <div className="h-1 rounded-full" style={{ backgroundColor: project.color, opacity: 0.5 }} />

                {/* Open button */}
                <Link
                  href={`/dashboard/${userId}/project/${project.id}`}
                  className="btn-primary text-center py-2.5 rounded-xl text-sm font-semibold no-underline mt-auto"
                  style={{ backgroundColor: project.color, borderColor: project.color }}
                  onMouseEnter={(e) => { e.currentTarget.style.opacity = "0.85"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.opacity = "1"; }}
                >
                  Открыть →
                </Link>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* ─── Create Project Modal ─── */}
      {showCreate && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          style={{ backgroundColor: "rgba(0,0,0,0.75)", backdropFilter: "blur(4px)" }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowCreate(false); }}
        >
          <div
            className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border p-6"
            style={{ backgroundColor: "var(--bg2)", borderColor: "var(--border)" }}
          >
            <div className="flex justify-between items-center mb-5">
              <h2 className="text-lg font-bold">Новый проект</h2>
              <button
                onClick={() => setShowCreate(false)}
                className="w-8 h-8 flex items-center justify-center rounded-lg transition-colors duration-150"
                style={{ color: "var(--muted)" }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreate} className="flex flex-col gap-4">
              {/* Name */}
              <div>
                <label className="block text-sm font-medium mb-1.5" style={{ color: "var(--muted)" }}>
                  Название *
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Например: Маркетинг Q2"
                  className="w-full px-4 py-2.5 rounded-xl border text-sm outline-none transition-colors duration-150"
                  style={{ backgroundColor: "var(--bg3)", borderColor: "var(--border)", color: "var(--text)" }}
                  onFocus={(e) => (e.currentTarget.style.borderColor = "var(--orange)")}
                  onBlur={(e) => (e.currentTarget.style.borderColor = "var(--border)")}
                  autoFocus
                />
              </div>

              {/* Color picker */}
              <div>
                <label className="block text-sm font-medium mb-2.5" style={{ color: "var(--muted)" }}>
                  Цвет проекта
                </label>
                <div className="flex gap-2.5 flex-wrap">
                  {PROJECT_COLORS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, color }))}
                      className="w-9 h-9 rounded-full transition-all duration-150"
                      style={{
                        backgroundColor: color,
                        outline: form.color === color ? `3px solid ${color}` : "none",
                        outlineOffset: 2,
                        transform: form.color === color ? "scale(1.15)" : "scale(1)",
                      }}
                      aria-label={color}
                    />
                  ))}
                </div>
              </div>

              {/* Preview */}
              <div
                className="flex items-center gap-3 px-4 py-3 rounded-xl border"
                style={{ backgroundColor: "var(--bg3)", borderColor: "var(--border)" }}
              >
                <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: form.color }} />
                <span className="text-sm font-medium">{form.name || "Название проекта"}</span>
              </div>

              {createError && (
                <div className="text-sm px-3 py-2 rounded-xl" style={{ backgroundColor: "rgba(255,80,80,0.1)", color: "#ff8080" }}>
                  {createError}
                </div>
              )}

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="btn-outline flex-1 py-2.5 rounded-xl text-sm font-semibold"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="btn-primary flex-1 py-2.5 rounded-xl text-sm font-semibold"
                  style={{ opacity: creating ? 0.7 : 1 }}
                >
                  {creating ? "Создание..." : "Создать"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
