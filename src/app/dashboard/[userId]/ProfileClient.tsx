"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import type { Project, Notification } from "@/server/db/database";

const PROJECT_COLORS = [
  "#4285F4", "#EA4335", "#FBBC04", "#34A853",
  "#FF6D00", "#9C27B0", "#00BCD4", "#E91E63",
];

interface ProjectWithCount extends Project { taskCount: number; }

interface Props {
  userId: string;
  userName: string;
  userEmail: string;
  userImage?: string;
  initialOwnedProjects: ProjectWithCount[];
  initialMemberProjects: ProjectWithCount[];
  initialNotifications: Notification[];
}

function pluralRu(n: number, one: string, few: string, many: string) {
  const m10 = n % 10, m100 = n % 100;
  if (m100 >= 11 && m100 <= 14) return `${n} ${many}`;
  if (m10 === 1) return `${n} ${one}`;
  if (m10 >= 2 && m10 <= 4) return `${n} ${few}`;
  return `${n} ${many}`;
}

const NOTIF_ICON: Record<Notification["type"], string> = {
  task_created: "✅", task_updated: "✏️", task_deleted: "🗑️",
  project_invitation: "📨", role_assigned: "🎖️",
};

/* ─── Reusable project card ─── */
function ProjectCard({
  project, userId, isOwner, onDelete, deleting,
}: {
  project: ProjectWithCount;
  userId: string;
  isOwner: boolean;
  onDelete?: () => void;
  deleting?: boolean;
}) {
  return (
    <div
      className="flex flex-col border rounded-2xl p-6 gap-4 transition-all duration-200"
      style={{ backgroundColor: "var(--card)", borderColor: "var(--border)" }}
      onMouseEnter={(e) => { e.currentTarget.style.borderColor = project.color; e.currentTarget.style.transform = "translateY(-2px)"; }}
      onMouseLeave={(e) => { e.currentTarget.style.borderColor = "var(--border)"; e.currentTarget.style.transform = ""; }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-4 h-4 rounded-full flex-shrink-0" style={{ backgroundColor: project.color }} />
          <h3 className="text-base font-bold leading-tight truncate">{project.name}</h3>
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          {!isOwner && (
            <span
              className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
              style={{ backgroundColor: "rgba(240,90,26,0.12)", color: "var(--orange)" }}
            >
              участник
            </span>
          )}
          {isOwner && onDelete && (
            <button
              onClick={onDelete}
              disabled={deleting}
              className="text-xs w-7 h-7 flex items-center justify-center rounded-lg border transition-colors duration-150"
              style={{ borderColor: "var(--border)", color: "var(--muted)" }}
              title="Удалить проект"
              onMouseEnter={(e) => { e.currentTarget.style.color = "#ff8080"; e.currentTarget.style.borderColor = "#ff8080"; }}
              onMouseLeave={(e) => { e.currentTarget.style.color = "var(--muted)"; e.currentTarget.style.borderColor = "var(--border)"; }}
            >
              {deleting ? "·" : "✕"}
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center gap-4 text-xs" style={{ color: "var(--muted)" }}>
        <span>📋 {pluralRu(project.taskCount, "задача", "задачи", "задач")}</span>
        <span>📅 {new Date(project.createdAt).toLocaleDateString("ru-RU", { day: "numeric", month: "short" })}</span>
      </div>

      <div className="h-1 rounded-full" style={{ backgroundColor: project.color, opacity: 0.5 }} />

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
  );
}

export default function ProfileClient({
  userId, userName, userEmail, userImage,
  initialOwnedProjects, initialMemberProjects, initialNotifications,
}: Props) {
  const [projects, setProjects]       = useState<ProjectWithCount[]>(initialOwnedProjects);
  const [memberProjects]              = useState<ProjectWithCount[]>(initialMemberProjects);
  const [notifs, setNotifs]         = useState<Notification[]>(initialNotifications);
  const [showNotifs, setShowNotifs] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm]             = useState({ name: "", color: PROJECT_COLORS[0] });
  const [creating, setCreating]     = useState(false);
  const [createError, setCreateError] = useState("");
  const [deleting, setDeleting]     = useState<string | null>(null);
  /* accepting invitation */
  const [accepting, setAccepting]   = useState<string | null>(null);
  const [acceptedTokens, setAcceptedTokens] = useState<Set<string>>(new Set());
  const [acceptErr, setAcceptErr]   = useState<Record<string, string>>({});
  /* toasts */
  const [toasts, setToasts] = useState<{id:string;msg:string;type:"success"|"error"|"info"}[]>([]);
  const addToast = useCallback((msg:string, type:"success"|"error"|"info"="info")=>{
    const id = Math.random().toString(36).slice(2);
    setToasts(p=>[...p,{id,msg,type}]);
    setTimeout(()=>setToasts(p=>p.filter(t=>t.id!==id)),3500);
  },[]);
  /* confirm modal */
  const [confirmModal, setConfirmModal] = useState<{msg:string;sub?:string;onOk:()=>void}|null>(null);
  const showConfirm = useCallback((msg:string, sub:string, onOk:()=>void)=>setConfirmModal({msg,sub,onOk}),[]);

  const initials = userName.split(" ").slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("");
  const unreadCount = notifs.filter((n) => !n.read).length;

  /* ─── Open notifications panel & mark all read ─── */
  const openNotifs = async () => {
    setShowNotifs(true);
    if (unreadCount > 0) {
      await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAllRead: true }),
      });
      setNotifs((p) => p.map((n) => ({ ...n, read: true })));
    }
  };

  /* ─── Accept invitation ─── */
  const acceptInvite = async (token: string) => {
    setAccepting(token);
    setAcceptErr((p) => ({ ...p, [token]: "" }));
    try {
      const res  = await fetch(`/api/invitations/${token}/accept`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setAcceptErr((p) => ({ ...p, [token]: data.error || "Ошибка" }));
        return;
      }
      /* Mark as accepted, then redirect after a moment */
      setAcceptedTokens((p) => new Set([...p, token]));
      if (data.projectId) {
        setTimeout(() => {
          window.location.href = `/dashboard/${userId}/project/${data.projectId}`;
        }, 1500);
      }
    } catch {
      setAcceptErr((p) => ({ ...p, [token]: "Ошибка сети" }));
    } finally {
      setAccepting(null);
    }
  };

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
      try { data = await res.json(); }
      catch { setCreateError(`Ошибка сервера (${res.status}). Перезапустите dev-сервер.`); return; }
      if (!res.ok) { setCreateError(data?.error || "Ошибка создания"); return; }
      if (!data?.project) { setCreateError("Нет данных проекта в ответе"); return; }
      setProjects((prev) => [...prev, { ...data!.project!, taskCount: 0 }]);
      setForm({ name: "", color: PROJECT_COLORS[0] });
      setShowCreate(false);
    } catch (err) { setCreateError("Ошибка сети: " + String(err)); }
    finally { setCreating(false); }
  };

  /* ─── Delete project ─── */
  const handleDelete = (id: string, name: string) => {
    showConfirm(
      `Удалить проект «${name}»?`,
      "Все задачи и участники будут безвозвратно удалены.",
      async () => {
        setDeleting(id);
        try {
          const res = await fetch(`/api/projects/${id}`, { method: "DELETE" });
          if (res.ok) {
            setProjects((prev) => prev.filter((p) => p.id !== id));
            addToast(`Проект «${name}» удалён`, "info");
          }
        } catch {}
        finally { setDeleting(null); }
      }
    );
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
          {/* ── Bell ── */}
          <button
            onClick={openNotifs}
            className="relative flex items-center justify-center rounded-xl transition-all duration-150"
            style={{
              width: 36, height: 36,
              backgroundColor: unreadCount > 0 ? "var(--orange)" : "transparent",
              border: unreadCount > 0 ? "none" : "1px solid var(--border)",
              color: unreadCount > 0 ? "#fff" : "var(--muted)",
            }}
            title="Уведомления"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2a7 7 0 0 0-7 7v4.586l-1.707 1.707A1 1 0 0 0 4 17h16a1 1 0 0 0 .707-1.707L19 13.586V9a7 7 0 0 0-7-7Zm0 20a3 3 0 0 0 2.83-2H9.17A3 3 0 0 0 12 22Z"/>
            </svg>
            {unreadCount > 0 && (
              <span
                className="absolute -top-1 -right-1 text-[9px] font-bold flex items-center justify-center rounded-full"
                style={{ width: 16, height: 16, backgroundColor: "#ff4040", color: "#fff" }}
              >
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </button>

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

        {/* ─── Empty state (own) ─── */}
        {projects.length === 0 && (
          <div
            className="flex flex-col items-center justify-center rounded-2xl border py-16 text-center mb-8"
            style={{ backgroundColor: "var(--bg2)", borderColor: "var(--border)" }}
          >
            <div className="text-5xl mb-4">📋</div>
            <h2 className="text-xl font-bold mb-2">Пока нет проектов</h2>
            <p className="text-sm mb-6 max-w-xs" style={{ color: "var(--muted)" }}>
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

        {/* ─── Own projects grid ─── */}
        {projects.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 mb-8">
            {projects.map((project) => (
              <ProjectCard
                key={project.id}
                project={project}
                userId={userId}
                onDelete={() => handleDelete(project.id, project.name)}
                deleting={deleting === project.id}
                isOwner
              />
            ))}
          </div>
        )}

        {/* ─── Divider + invited projects ─── */}
        {memberProjects.length > 0 && (
          <>
            <div className="flex items-center gap-4 mb-6">
              <div className="flex-1 h-px" style={{ backgroundColor: "var(--border)" }} />
              <span className="text-xs font-semibold uppercase tracking-widest flex-shrink-0" style={{ color: "var(--muted)" }}>
                Проекты, в которых вы участвуете
              </span>
              <div className="flex-1 h-px" style={{ backgroundColor: "var(--border)" }} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {memberProjects.map((project) => (
                <ProjectCard
                  key={project.id}
                  project={project}
                  userId={userId}
                  isOwner={false}
                />
              ))}
            </div>
          </>
        )}
      </main>

      {/* ─── NOTIFICATIONS PANEL ─── */}
      {showNotifs && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          style={{ backgroundColor: "rgba(0,0,0,0.5)" }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowNotifs(false); }}
        >
          <div className="w-full max-w-sm h-full flex flex-col border-l" style={{ backgroundColor: "var(--bg2)", borderColor: "var(--border)" }}>
            <div className="flex items-center justify-between px-5 py-4 border-b flex-shrink-0" style={{ borderColor: "var(--border)" }}>
              <h2 className="text-base font-bold">Уведомления</h2>
              <button onClick={() => setShowNotifs(false)} className="w-8 h-8 flex items-center justify-center rounded-lg" style={{ color: "var(--muted)" }}>✕</button>
            </div>
            <div className="flex-1 overflow-y-auto">
              {notifs.length === 0 && (
                <div className="text-center py-16 text-sm" style={{ color: "var(--muted)" }}>Уведомлений нет</div>
              )}
              {notifs.map((n) => (
                <div
                  key={n.id}
                  className="px-5 py-4 border-b"
                  style={{ borderColor: "var(--border)", backgroundColor: n.read ? "transparent" : "rgba(240,90,26,0.04)" }}
                >
                  <div className="flex items-start gap-3">
                    <span className="text-lg flex-shrink-0 mt-0.5">{NOTIF_ICON[n.type]}</span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <div className="text-sm font-semibold">{n.title}</div>
                        {!n.read && <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: "var(--orange)" }} />}
                      </div>
                      <div className="text-xs mt-0.5 leading-relaxed" style={{ color: "var(--muted)" }}>{n.message}</div>
                      <div className="text-[10px] mt-1" style={{ color: "var(--muted)" }}>
                        {new Date(n.createdAt).toLocaleDateString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                      </div>

                      {/* Accept invitation button */}
                      {n.type === "project_invitation" && n.invitationToken && (
                        <div className="mt-2.5">
                          {acceptErr[n.invitationToken] && (
                            <div className="text-xs mb-1.5 px-2 py-1 rounded-lg" style={{ backgroundColor: "rgba(255,80,80,0.1)", color: "#ff8080" }}>
                              {acceptErr[n.invitationToken]}
                            </div>
                          )}
                          {acceptedTokens.has(n.invitationToken) ? (
                            <div className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold"
                              style={{ backgroundColor: "rgba(96,200,144,0.15)", color: "#60c890" }}>
                              ✓ Вы приняли приглашение
                            </div>
                          ) : (
                            <button
                              onClick={() => acceptInvite(n.invitationToken!)}
                              disabled={accepting === n.invitationToken}
                              className="btn-primary px-4 py-1.5 rounded-lg text-xs font-semibold"
                              style={{ opacity: accepting === n.invitationToken ? 0.7 : 1 }}
                            >
                              {accepting === n.invitationToken ? "Принятие..." : "✓ Принять приглашение"}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ─── CREATE PROJECT MODAL ─── */}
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
              <button onClick={() => setShowCreate(false)} className="w-8 h-8 flex items-center justify-center rounded-lg transition-colors duration-150" style={{ color: "var(--muted)" }}>✕</button>
            </div>

            <form onSubmit={handleCreate} className="flex flex-col gap-4">
              <div>
                <label className="block text-sm font-medium mb-1.5" style={{ color: "var(--muted)" }}>Название *</label>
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

              <div>
                <label className="block text-sm font-medium mb-2.5" style={{ color: "var(--muted)" }}>Цвет проекта</label>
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
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-3 px-4 py-3 rounded-xl border" style={{ backgroundColor: "var(--bg3)", borderColor: "var(--border)" }}>
                <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: form.color }} />
                <span className="text-sm font-medium">{form.name || "Название проекта"}</span>
              </div>

              {createError && (
                <div className="text-sm px-3 py-2 rounded-xl" style={{ backgroundColor: "rgba(255,80,80,0.1)", color: "#ff8080" }}>{createError}</div>
              )}

              <div className="flex gap-3">
                <button type="button" onClick={() => setShowCreate(false)} className="btn-outline flex-1 py-2.5 rounded-xl text-sm font-semibold">Отмена</button>
                <button type="submit" disabled={creating} className="btn-primary flex-1 py-2.5 rounded-xl text-sm font-semibold" style={{ opacity: creating ? 0.7 : 1 }}>
                  {creating ? "Создание..." : "Создать"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── TOAST STACK ─── */}
      <div className="fixed bottom-5 right-5 z-[200] flex flex-col gap-2 pointer-events-none">
        {toasts.map(t => {
          const s = {
            success: { bg: "rgba(30,60,40,.97)",  border: "rgba(96,200,144,.4)",  icon: "✓", color: "#60c890" },
            error:   { bg: "rgba(60,20,20,.97)",  border: "rgba(255,80,80,.4)",   icon: "✕", color: "#ff8080" },
            info:    { bg: "rgba(40,28,14,.97)",  border: "rgba(240,90,26,.4)",   icon: "ℹ", color: "var(--orange)" },
          }[t.type];
          return (
            <div key={t.id} className="pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-2xl border text-sm font-medium shadow-xl"
              style={{ backgroundColor: s.bg, borderColor: s.border, color: "var(--text)", minWidth: 240, maxWidth: 340, backdropFilter: "blur(8px)" }}>
              <span className="text-base flex-shrink-0 font-bold" style={{ color: s.color }}>{s.icon}</span>
              <span className="flex-1 leading-snug">{t.msg}</span>
            </div>
          );
        })}
      </div>

      {/* ─── CONFIRM MODAL ─── */}
      {confirmModal && (
        <div className="fixed inset-0 z-[300] flex items-center justify-center p-4"
          style={{ backgroundColor: "rgba(0,0,0,0.7)", backdropFilter: "blur(4px)" }}>
          <div className="w-full max-w-sm rounded-2xl border p-6" style={{ backgroundColor: "var(--bg2)", borderColor: "var(--border)" }}>
            <p className="text-base font-bold mb-1">{confirmModal.msg}</p>
            {confirmModal.sub && <p className="text-sm mb-5" style={{ color: "var(--muted)" }}>{confirmModal.sub}</p>}
            <div className="flex gap-3 mt-5">
              <button onClick={() => setConfirmModal(null)}
                className="btn-outline flex-1 py-2.5 rounded-xl text-sm font-semibold">Отмена</button>
              <button onClick={() => { confirmModal.onOk(); setConfirmModal(null); }}
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold"
                style={{ backgroundColor: "rgba(255,80,80,0.15)", color: "#ff8080", border: "1px solid rgba(255,80,80,0.3)" }}>
                Удалить
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
