"use client";

import { useState } from "react";
import type { Task } from "@/server/db/database";

type Status = Task["status"];
type Priority = Task["priority"];

const COLUMNS: { key: Status; label: string; color: string }[] = [
  { key: "todo",        label: "К выполнению", color: "var(--muted)" },
  { key: "in_progress", label: "В процессе",   color: "var(--orange)" },
  { key: "done",        label: "Выполнено",     color: "#60c890" },
];

const PRIORITY_STYLES: Record<Priority, { bg: string; color: string; label: string }> = {
  high:   { bg: "rgba(255,80,80,.15)",   color: "#ff8080", label: "Срочно" },
  medium: { bg: "rgba(255,200,80,.15)",  color: "#ffd080", label: "Средний" },
  low:    { bg: "rgba(80,140,255,.15)",  color: "#80b0ff", label: "Низкий" },
};

interface Props {
  initialTasks: Task[];
  userId: string;
  userName: string;
  userEmail: string;
  userImage?: string;
}

export default function TaskBoard({ initialTasks, userId, userName, userEmail, userImage }: Props) {
  const [tasks, setTasks] = useState<Task[]>(initialTasks);
  const [showModal, setShowModal] = useState(false);
  const [newTask, setNewTask] = useState({ title: "", description: "", priority: "medium" as Priority, deadline: "" });
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState("");

  /* ─── Create task ─── */
  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    if (!newTask.title.trim()) { setFormError("Введите название задачи"); return; }
    setCreating(true);
    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newTask),
      });
      const data = await res.json();
      if (!res.ok) { setFormError(data.error || "Ошибка создания задачи"); return; }
      setTasks((prev) => [...prev, data.task]);
      setNewTask({ title: "", description: "", priority: "medium", deadline: "" });
      setShowModal(false);
    } catch { setFormError("Ошибка сети"); }
    finally { setCreating(false); }
  };

  /* ─── Move task to next status ─── */
  const moveTask = async (task: Task, direction: 1 | -1) => {
    const order: Status[] = ["todo", "in_progress", "done"];
    const idx = order.indexOf(task.status);
    const next = order[idx + direction];
    if (!next) return;

    const res = await fetch("/api/tasks", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: task.id, status: next }),
    });
    if (res.ok) {
      setTasks((prev) => prev.map((t) => t.id === task.id ? { ...t, status: next } : t));
    }
  };

  /* ─── Delete task ─── */
  const deleteTask = async (id: string) => {
    const res = await fetch(`/api/tasks?id=${id}`, { method: "DELETE" });
    if (res.ok) setTasks((prev) => prev.filter((t) => t.id !== id));
  };

  const tasksByStatus = (status: Status) => tasks.filter((t) => t.status === status);

  const initials = userName
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <div style={{ backgroundColor: "var(--bg)", minHeight: "100vh" }}>
      {/* ─── Header ─── */}
      <header
        className="sticky top-0 z-10 flex items-center justify-between px-8 h-16 border-b"
        style={{ backgroundColor: "rgba(13,13,15,.9)", backdropFilter: "blur(12px)", borderColor: "var(--border)" }}
      >
        <div className="text-xl font-black tracking-tight">
          Task<span style={{ color: "var(--orange)" }}>Flow</span>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right hidden sm:block">
            <div className="text-sm font-semibold">{userName}</div>
            <div className="text-xs" style={{ color: "var(--muted)" }}>{userEmail}</div>
          </div>
          {userImage ? (
            <img src={userImage} alt={userName} className="w-9 h-9 rounded-full border-2" style={{ borderColor: "var(--border)" }} />
          ) : (
            <div
              className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold border-2"
              style={{ backgroundColor: "rgba(240,90,26,0.2)", borderColor: "var(--orange)", color: "var(--orange)" }}
            >
              {initials}
            </div>
          )}
          <a
            href="/api/auth/logout"
            className="text-sm px-3 py-1.5 rounded-lg border no-underline transition-all duration-200"
            style={{ color: "var(--muted)", borderColor: "var(--border)" }}
            onMouseEnter={(e) => { e.currentTarget.style.color = "var(--text)"; e.currentTarget.style.borderColor = "var(--muted)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = "var(--muted)"; e.currentTarget.style.borderColor = "var(--border)"; }}
          >
            Выйти
          </a>
        </div>
      </header>

      {/* ─── Main ─── */}
      <main className="px-8 py-8 max-w-[1200px] mx-auto">
        {/* Welcome + Add button */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-2xl font-bold mb-1">
              Привет, <span style={{ color: "var(--orange)" }}>{userName.split(" ")[0]}</span> 👋
            </h1>
            <p className="text-sm" style={{ color: "var(--muted)" }}>
              {tasks.length === 0 ? "У вас пока нет задач. Создайте первую!" : `Всего задач: ${tasks.length} · Выполнено: ${tasksByStatus("done").length}`}
            </p>
          </div>
          <button
            onClick={() => setShowModal(true)}
            className="btn-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-lg font-semibold text-sm"
          >
            + Новая задача
          </button>
        </div>

        {/* ─── Kanban board ─── */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {COLUMNS.map((col) => {
            const colTasks = tasksByStatus(col.key);
            return (
              <div key={col.key} className="flex flex-col gap-3">
                {/* Column header */}
                <div className="flex items-center justify-between px-1">
                  <span className="text-[12px] font-bold uppercase tracking-[0.5px]" style={{ color: col.color }}>
                    {col.label}
                  </span>
                  <span
                    className="text-[11px] font-bold px-2 py-0.5 rounded-full"
                    style={{ background: "var(--border)" }}
                  >
                    {colTasks.length}
                  </span>
                </div>

                {/* Drop zone */}
                <div
                  className="rounded-[12px] p-3 flex flex-col gap-2 min-h-[120px]"
                  style={{ backgroundColor: "var(--bg2)", border: "1px solid var(--border)" }}
                >
                  {colTasks.length === 0 && (
                    <div
                      className="flex-1 flex items-center justify-center text-xs rounded-lg m-1"
                      style={{ color: "var(--muted)", border: "1px dashed var(--border)", minHeight: 80 }}
                    >
                      Пусто
                    </div>
                  )}

                  {colTasks.map((task) => {
                    const p = PRIORITY_STYLES[task.priority];
                    return (
                      <div
                        key={task.id}
                        className="rounded-lg p-3 border group"
                        style={{
                          backgroundColor: "var(--card)",
                          borderColor: "var(--border)",
                          borderLeft: col.key === "in_progress" ? "3px solid var(--orange)" : undefined,
                          opacity: col.key === "done" ? 0.7 : 1,
                        }}
                      >
                        <div className="text-[13px] font-semibold mb-2 leading-snug">{task.title}</div>
                        {task.description && (
                          <div className="text-[12px] mb-2 line-clamp-2" style={{ color: "var(--muted)" }}>
                            {task.description}
                          </div>
                        )}
                        {task.deadline && (
                          <div className="text-[11px] mb-2" style={{ color: "var(--muted)" }}>
                            📅 {new Date(task.deadline).toLocaleDateString("ru-RU")}
                          </div>
                        )}

                        <div className="flex items-center justify-between mt-1">
                          <span className="px-2 py-[2px] rounded-full text-[10px] font-bold" style={p}>
                            {p.label}
                          </span>
                          {/* Action buttons */}
                          <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity duration-150">
                            {col.key !== "todo" && (
                              <button
                                onClick={() => moveTask(task, -1)}
                                title="Назад"
                                className="text-[11px] px-2 py-1 rounded border transition-colors duration-150"
                                style={{ borderColor: "var(--border)", color: "var(--muted)", backgroundColor: "transparent" }}
                                onMouseEnter={(e) => e.currentTarget.style.color = "var(--text)"}
                                onMouseLeave={(e) => e.currentTarget.style.color = "var(--muted)"}
                              >
                                ←
                              </button>
                            )}
                            {col.key !== "done" && (
                              <button
                                onClick={() => moveTask(task, 1)}
                                title="Вперёд"
                                className="text-[11px] px-2 py-1 rounded border transition-colors duration-150"
                                style={{ borderColor: "var(--border)", color: "var(--orange)", backgroundColor: "transparent" }}
                              >
                                →
                              </button>
                            )}
                            <button
                              onClick={() => deleteTask(task.id)}
                              title="Удалить"
                              className="text-[11px] px-2 py-1 rounded border transition-colors duration-150"
                              style={{ borderColor: "var(--border)", color: "#ff8080", backgroundColor: "transparent" }}
                            >
                              ✕
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </main>

      {/* ─── New Task Modal ─── */}
      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "rgba(0,0,0,0.7)", backdropFilter: "blur(4px)" }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowModal(false); }}
        >
          <div
            className="w-full max-w-md rounded-2xl border p-6"
            style={{ backgroundColor: "var(--bg2)", borderColor: "var(--border)" }}
          >
            <div className="flex justify-between items-center mb-5">
              <h2 className="text-lg font-bold">Новая задача</h2>
              <button
                onClick={() => setShowModal(false)}
                className="text-xl leading-none"
                style={{ color: "var(--muted)" }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreate} className="flex flex-col gap-4">
              <div>
                <label className="block text-sm font-medium mb-1.5" style={{ color: "var(--muted)" }}>Название *</label>
                <input
                  type="text"
                  value={newTask.title}
                  onChange={(e) => setNewTask((f) => ({ ...f, title: e.target.value }))}
                  placeholder="Что нужно сделать?"
                  className="w-full px-4 py-2.5 rounded-lg border text-sm outline-none"
                  style={{ backgroundColor: "var(--bg3)", borderColor: "var(--border)", color: "var(--text)" }}
                  onFocus={(e) => (e.currentTarget.style.borderColor = "var(--orange)")}
                  onBlur={(e) => (e.currentTarget.style.borderColor = "var(--border)")}
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1.5" style={{ color: "var(--muted)" }}>Описание</label>
                <textarea
                  value={newTask.description}
                  onChange={(e) => setNewTask((f) => ({ ...f, description: e.target.value }))}
                  placeholder="Подробнее о задаче..."
                  rows={3}
                  className="w-full px-4 py-2.5 rounded-lg border text-sm outline-none resize-none"
                  style={{ backgroundColor: "var(--bg3)", borderColor: "var(--border)", color: "var(--text)" }}
                  onFocus={(e) => (e.currentTarget.style.borderColor = "var(--orange)")}
                  onBlur={(e) => (e.currentTarget.style.borderColor = "var(--border)")}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium mb-1.5" style={{ color: "var(--muted)" }}>Приоритет</label>
                  <select
                    value={newTask.priority}
                    onChange={(e) => setNewTask((f) => ({ ...f, priority: e.target.value as Priority }))}
                    className="w-full px-3 py-2.5 rounded-lg border text-sm outline-none"
                    style={{ backgroundColor: "var(--bg3)", borderColor: "var(--border)", color: "var(--text)" }}
                  >
                    <option value="high">🔴 Срочно</option>
                    <option value="medium">🟡 Средний</option>
                    <option value="low">🔵 Низкий</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1.5" style={{ color: "var(--muted)" }}>Дедлайн</label>
                  <input
                    type="date"
                    value={newTask.deadline}
                    onChange={(e) => setNewTask((f) => ({ ...f, deadline: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-lg border text-sm outline-none"
                    style={{ backgroundColor: "var(--bg3)", borderColor: "var(--border)", color: "var(--text)" }}
                  />
                </div>
              </div>

              {formError && (
                <div className="text-sm px-3 py-2 rounded-lg" style={{ backgroundColor: "rgba(255,80,80,0.1)", color: "#ff8080" }}>
                  {formError}
                </div>
              )}

              <div className="flex gap-3 mt-1">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="btn-outline flex-1 py-2.5 rounded-lg text-sm font-semibold"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="btn-primary flex-1 py-2.5 rounded-lg text-sm font-semibold"
                  style={{ opacity: creating ? 0.7 : 1 }}
                >
                  {creating ? "Создание..." : "Создать задачу"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
