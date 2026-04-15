"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import Link from "next/link";
import type { Task, Project, TaskItem } from "@/server/db/database";

type Status     = Task["status"];
type Complexity = Task["complexity"];

const COLUMNS: { key: Status; label: string; color: string }[] = [
  { key: "todo",        label: "К выполнению", color: "var(--muted)"  },
  { key: "in_progress", label: "В процессе",   color: "var(--orange)" },
  { key: "done",        label: "Выполнено",     color: "#60c890"       },
];

const COMPLEXITY: Record<Complexity, { bg: string; color: string; label: string }> = {
  easy:   { bg: "rgba(80,140,255,.15)", color: "#80b0ff", label: "Лёгкая"  },
  medium: { bg: "rgba(255,200,80,.15)", color: "#ffd080", label: "Средняя" },
  hard:   { bg: "rgba(255,80,80,.15)",  color: "#ff8080", label: "Сложная" },
};

interface UserInfo { id: string; name: string; email: string; image?: string; }

interface FormItem extends TaskItem { _key: string; }

interface TaskForm {
  title: string;
  items: FormItem[];
  complexity: Complexity;
  deadline: string;
  urgentDate: string;
  maxParticipants: number;
  participants: string[];
}

const defaultForm = (): TaskForm => ({
  title: "",
  items: [],
  complexity: "medium",
  deadline: "",
  urgentDate: "",
  maxParticipants: 1,
  participants: [],
});

const taskToForm = (task: Task): TaskForm => ({
  title: task.title,
  items: (task.items ?? []).map((item) => ({ ...item, _key: item.id })),
  complexity: task.complexity ?? "medium",
  deadline: task.deadline ? task.deadline.substring(0, 10) : "",
  urgentDate: task.urgentDate ? task.urgentDate.substring(0, 10) : "",
  maxParticipants: task.maxParticipants ?? 1,
  participants: task.participants ?? [],
});

type View = "board" | "all" | "deadlines";

interface Props {
  initialTasks: Task[];
  project:      Project;
  allProjects:  Project[];
  userId:       string;
  userName:     string;
  userEmail:    string;
  userImage?:   string;
}

/* ─── shared input styles ─── */
const inputClass = "w-full px-4 py-2.5 rounded-xl border text-sm outline-none transition-colors duration-150";
const inputStyle = { backgroundColor: "var(--bg3)", borderColor: "var(--border)", color: "var(--text)" };
const focusBorder = (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) =>
  (e.currentTarget.style.borderColor = "var(--orange)");
const blurBorder = (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) =>
  (e.currentTarget.style.borderColor = "var(--border)");

/* ─── pluralRu ─── */
function pluralRu(n: number, one: string, few: string, many: string) {
  const m10 = n % 10, m100 = n % 100;
  if (m100 >= 11 && m100 <= 14) return `${n} ${many}`;
  if (m10 === 1) return `${n} ${one}`;
  if (m10 >= 2 && m10 <= 4) return `${n} ${few}`;
  return `${n} ${many}`;
}

export default function TaskBoard({
  initialTasks, project, allProjects, userId, userName, userEmail, userImage,
}: Props) {
  /* ─── state ─── */
  const [tasks, setTasks]             = useState<Task[]>(initialTasks);
  const [users, setUsers]             = useState<UserInfo[]>([]);
  const [view, setView]               = useState<View>("board");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  /* unified form */
  const [activeForm, setActiveForm]   = useState<{ mode: "create" | "edit"; taskId?: string } | null>(null);
  const [formValues, setFormValues]   = useState<TaskForm>(defaultForm());
  const [formErr, setFormErr]         = useState("");
  const [formSaving, setFormSaving]   = useState(false);

  /* drag — desktop */
  const [dragId, setDragId]           = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<Status | null>(null);

  /* drag — touch */
  const touchDragIdRef  = useRef<string | null>(null);
  const touchOverColRef = useRef<Status | null>(null);
  const [touchActive, setTouchActive]             = useState(false);
  const [touchOverCol, setTouchOverColState]       = useState<Status | null>(null);
  const ghostRef    = useRef<HTMLDivElement>(null);
  const colDropRefs = useRef<Partial<Record<Status, HTMLDivElement>>>({});

  /* ─── load users ─── */
  useEffect(() => {
    fetch("/api/users")
      .then((r) => r.json())
      .then((d) => { if (d.users) setUsers(d.users); })
      .catch(() => {});
  }, []);

  /* ─── helpers ─── */
  const initials      = userName.split(" ").slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("");
  const tasksByStatus = (s: Status) => tasks.filter((t) => t.status === s);
  const getUserInfo   = (id: string) => users.find((u) => u.id === id);
  const userInitials  = (name: string) =>
    name.split(" ").slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("");

  const isUrgent = (task: Task): boolean => {
    if (!task.urgentDate) return false;
    const ud = new Date(task.urgentDate); ud.setHours(0, 0, 0, 0);
    const now = new Date();               now.setHours(0, 0, 0, 0);
    return now >= ud;
  };

  /* ─── stable task mover ─── */
  const moveTaskById = useCallback(async (taskId: string, status: Status) => {
    const task = tasks.find((t) => t.id === taskId);
    if (!task || task.status === status) return;
    const res = await fetch("/api/tasks", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: taskId, status }),
    });
    if (res.ok) setTasks((prev) => prev.map((t) => t.id === taskId ? { ...t, status } : t));
  }, [tasks]);

  const moveTaskRef = useRef(moveTaskById);
  useEffect(() => { moveTaskRef.current = moveTaskById; }, [moveTaskById]);

  /* ─── Touch DnD ─── */
  useEffect(() => {
    const handleTouchMove = (e: TouchEvent) => {
      if (!touchDragIdRef.current) return;
      e.preventDefault();
      const t = e.touches[0];
      if (ghostRef.current) {
        ghostRef.current.style.left = `${t.clientX - 80}px`;
        ghostRef.current.style.top  = `${t.clientY - 25}px`;
      }
      let found: Status | null = null;
      for (const col of ["todo", "in_progress", "done"] as Status[]) {
        const el = colDropRefs.current[col];
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (t.clientX >= r.left && t.clientX <= r.right && t.clientY >= r.top && t.clientY <= r.bottom) { found = col; break; }
      }
      touchOverColRef.current = found;
      setTouchOverColState(found);
    };
    const handleTouchEnd = async () => {
      const taskId = touchDragIdRef.current;
      const col    = touchOverColRef.current;
      touchDragIdRef.current  = null;
      touchOverColRef.current = null;
      setTouchActive(false);
      setTouchOverColState(null);
      if (taskId && col) await moveTaskRef.current(taskId, col);
    };
    document.addEventListener("touchmove", handleTouchMove, { passive: false });
    document.addEventListener("touchend",  handleTouchEnd);
    return () => {
      document.removeEventListener("touchmove", handleTouchMove);
      document.removeEventListener("touchend",  handleTouchEnd);
    };
  }, []);

  const startTouchDrag = (taskId: string, x: number, y: number) => {
    touchDragIdRef.current = taskId;
    setTouchActive(true);
    if (ghostRef.current) {
      ghostRef.current.style.left = `${x - 80}px`;
      ghostRef.current.style.top  = `${y - 25}px`;
    }
  };

  /* ─── Desktop DnD ─── */
  const onDragStart = (e: React.DragEvent, taskId: string) => { setDragId(taskId); e.dataTransfer.effectAllowed = "move"; };
  const onDragEnd   = () => { setDragId(null); setDragOverCol(null); };
  const onDragOver  = (e: React.DragEvent, col: Status) => { e.preventDefault(); setDragOverCol(col); };
  const onDrop      = async (e: React.DragEvent, col: Status) => {
    e.preventDefault();
    if (dragId) await moveTaskById(dragId, col);
    setDragId(null); setDragOverCol(null);
  };

  /* ─── Direction buttons ─── */
  const moveDir = async (task: Task, dir: 1 | -1) => {
    const order: Status[] = ["todo", "in_progress", "done"];
    const next = order[order.indexOf(task.status) + dir];
    if (next) await moveTaskById(task.id, next);
  };

  /* ─── Delete task ─── */
  const deleteTask = async (id: string) => {
    const res = await fetch(`/api/tasks?id=${id}`, { method: "DELETE" });
    if (res.ok) setTasks((prev) => prev.filter((t) => t.id !== id));
  };

  /* ─── Join / Leave ─── */
  const joinTask = async (taskId: string) => {
    const res = await fetch("/api/tasks/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskId }),
    });
    if (res.ok) {
      const data = await res.json();
      setTasks((prev) => prev.map((t) => t.id === taskId ? data.task : t));
    }
  };
  const leaveTask = async (taskId: string) => {
    const res = await fetch("/api/tasks/join", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskId }),
    });
    if (res.ok) {
      const data = await res.json();
      setTasks((prev) => prev.map((t) => t.id === taskId ? data.task : t));
    }
  };

  /* ─── Form open/close ─── */
  const openCreate = () => { setFormValues(defaultForm()); setFormErr(""); setActiveForm({ mode: "create" }); };
  const openEdit   = (task: Task) => { setFormValues(taskToForm(task)); setFormErr(""); setActiveForm({ mode: "edit", taskId: task.id }); };
  const closeForm  = () => setActiveForm(null);

  /* ─── Form item helpers ─── */
  const addItem = () => {
    if (formValues.items.length >= 10) return;
    const newId = typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `item-${Date.now()}-${Math.random()}`;
    setFormValues((f) => ({
      ...f,
      items: [...f.items, { id: newId, _key: newId, title: "", description: "" }],
    }));
  };
  const removeItem = (key: string) =>
    setFormValues((f) => ({ ...f, items: f.items.filter((it) => it._key !== key) }));
  const updateItem = (key: string, field: "title" | "description", value: string) =>
    setFormValues((f) => ({ ...f, items: f.items.map((it) => it._key === key ? { ...it, [field]: value } : it) }));
  const toggleParticipant = (uid: string) =>
    setFormValues((f) => ({
      ...f,
      participants: f.participants.includes(uid)
        ? f.participants.filter((id) => id !== uid)
        : [...f.participants, uid],
    }));

  /* ─── Form submit ─── */
  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr("");
    if (!formValues.title.trim()) { setFormErr("Введите название задачи"); return; }
    if (formValues.urgentDate && formValues.deadline && formValues.urgentDate > formValues.deadline) {
      setFormErr("Дата «Срочно» не может быть позже дедлайна"); return;
    }
    const bigItem = formValues.items.find((it) => it.description.length > 200);
    if (bigItem) { setFormErr(`Описание пункта "${bigItem.title || "без названия"}" превышает 200 символов`); return; }

    setFormSaving(true);
    try {
      const payload = {
        title:           formValues.title.trim(),
        items:           formValues.items.map(({ id, title, description }) => ({ id, title, description })),
        complexity:      formValues.complexity,
        deadline:        formValues.deadline || null,
        urgentDate:      formValues.urgentDate || null,
        maxParticipants: formValues.maxParticipants,
        participants:    formValues.participants,
        projectId:       project.id,
      };

      if (activeForm?.mode === "create") {
        const res  = await fetch("/api/tasks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
        const data = await res.json();
        if (!res.ok) { setFormErr(data.error || "Ошибка"); return; }
        setTasks((prev) => [...prev, data.task]);
        closeForm();
      } else if (activeForm?.mode === "edit" && activeForm.taskId) {
        const res  = await fetch("/api/tasks", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: activeForm.taskId, ...payload }) });
        const data = await res.json();
        if (!res.ok) { setFormErr(data.error || "Ошибка"); return; }
        setTasks((prev) => prev.map((t) => t.id === activeForm.taskId ? data.task : t));
        closeForm();
      }
    } catch (err) {
      setFormErr("Ошибка сети: " + String(err));
    } finally {
      setFormSaving(false);
    }
  };

  /* ─── renderTaskCard ─── */
  const renderTaskCard = (task: Task, col: Status) => {
    const cx          = COMPLEXITY[task.complexity ?? "medium"];
    const isDragging  = dragId === task.id || (touchActive && touchDragIdRef.current === task.id);
    const urgent      = isUrgent(task);
    const parts       = task.participants ?? [];
    const isParticipant = parts.includes(userId);
    const isFull      = parts.length >= (task.maxParticipants ?? 1);
    const items       = task.items ?? [];

    return (
      <div
        key={task.id}
        draggable
        onDragStart={(e) => onDragStart(e, task.id)}
        onDragEnd={onDragEnd}
        onTouchStart={(e) => { const t = e.touches[0]; startTouchDrag(task.id, t.clientX, t.clientY); }}
        className="rounded-xl p-3 border group cursor-grab active:cursor-grabbing select-none"
        style={{
          backgroundColor: "var(--card)",
          borderColor:     urgent ? "rgba(255,80,80,0.5)" : "var(--border)",
          borderLeft:      col === "in_progress" ? "3px solid var(--orange)" : undefined,
          opacity:         isDragging ? 0.35 : col === "done" ? 0.72 : 1,
          touchAction:     "none",
          transition:      "opacity 0.15s, border-color 0.15s",
        }}
      >
        {/* Title row + urgent badge */}
        <div className="flex items-start gap-2 mb-2">
          <div className="text-[13px] font-semibold leading-snug flex-1">{task.title}</div>
          {urgent && (
            <span className="text-[10px] font-bold px-1.5 py-[2px] rounded-full flex-shrink-0"
              style={{ background: "rgba(255,80,80,.2)", color: "#ff8080" }}>
              Срочно
            </span>
          )}
        </div>

        {/* Items count */}
        {items.length > 0 && (
          <div className="text-[11px] mb-2 flex items-center gap-1" style={{ color: "var(--muted)" }}>
            <span>📋</span>
            <span>{pluralRu(items.length, "пункт", "пункта", "пунктов")}</span>
          </div>
        )}

        {/* Deadline */}
        {task.deadline && (
          <div className="text-[11px] mb-2 flex items-center gap-1" style={{ color: "var(--muted)" }}>
            <span>📅</span>
            <span>{new Date(task.deadline).toLocaleDateString("ru-RU", { day: "numeric", month: "short" })}</span>
          </div>
        )}

        {/* Complexity + participants */}
        <div className="flex items-center justify-between gap-2 mt-1">
          <span className="px-2 py-[2px] rounded-full text-[10px] font-bold flex-shrink-0"
            style={{ background: cx.bg, color: cx.color }}>
            {cx.label}
          </span>

          <div className="flex items-center gap-1">
            {/* Participant avatars */}
            {parts.slice(0, 3).map((pid) => {
              const u = getUserInfo(pid);
              return u ? (
                <div key={pid} title={u.name}
                  className="w-5 h-5 rounded-full text-[9px] font-bold flex items-center justify-center flex-shrink-0"
                  style={{ backgroundColor: "rgba(240,90,26,0.25)", color: "var(--orange)", border: "1px solid var(--orange)" }}>
                  {userInitials(u.name)}
                </div>
              ) : null;
            })}
            {parts.length > 3 && (
              <div className="w-5 h-5 rounded-full text-[9px] font-bold flex items-center justify-center flex-shrink-0"
                style={{ backgroundColor: "var(--border)", color: "var(--muted)" }}>
                +{parts.length - 3}
              </div>
            )}
            {/* Join button */}
            {!isParticipant && !isFull && (
              <button
                onClick={(e) => { e.stopPropagation(); joinTask(task.id); }}
                title={`Присоединиться (${parts.length}/${task.maxParticipants ?? 1})`}
                className="w-5 h-5 rounded-full text-[10px] flex items-center justify-center flex-shrink-0 transition-colors"
                style={{ border: "1px dashed var(--muted)", color: "var(--muted)" }}
                onMouseEnter={(e) => { e.currentTarget.style.borderColor = "var(--orange)"; e.currentTarget.style.color = "var(--orange)"; }}
                onMouseLeave={(e) => { e.currentTarget.style.borderColor = "var(--muted)"; e.currentTarget.style.color = "var(--muted)"; }}
              >+</button>
            )}
            {isParticipant && (
              <button
                onClick={(e) => { e.stopPropagation(); leaveTask(task.id); }}
                title="Покинуть задачу"
                className="w-5 h-5 rounded-full text-[9px] flex items-center justify-center flex-shrink-0 transition-colors"
                style={{ backgroundColor: "rgba(240,90,26,0.2)", color: "var(--orange)", border: "1px solid var(--orange)" }}
                onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = "rgba(255,80,80,0.2)"; e.currentTarget.style.color = "#ff8080"; e.currentTarget.style.borderColor = "#ff8080"; }}
                onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = "rgba(240,90,26,0.2)"; e.currentTarget.style.color = "var(--orange)"; e.currentTarget.style.borderColor = "var(--orange)"; }}
              >✕</button>
            )}
          </div>
        </div>

        {/* Action buttons */}
        <div className="flex gap-1 mt-2 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity duration-150">
          <button onClick={() => openEdit(task)} title="Редактировать"
            className="text-[11px] w-7 h-7 flex items-center justify-center rounded-lg border"
            style={{ borderColor: "var(--border)", color: "#80b0ff", background: "transparent" }}>✎</button>
          {col !== "todo" && (
            <button onClick={() => moveDir(task, -1)} title="Назад"
              className="text-[11px] w-7 h-7 flex items-center justify-center rounded-lg border"
              style={{ borderColor: "var(--border)", color: "var(--muted)", background: "transparent" }}>←</button>
          )}
          {col !== "done" && (
            <button onClick={() => moveDir(task, 1)} title="Вперёд"
              className="text-[11px] w-7 h-7 flex items-center justify-center rounded-lg border"
              style={{ borderColor: "var(--border)", color: "var(--orange)", background: "transparent" }}>→</button>
          )}
          <button onClick={() => deleteTask(task.id)} title="Удалить"
            className="text-[11px] w-7 h-7 flex items-center justify-center rounded-lg border"
            style={{ borderColor: "var(--border)", color: "#ff8080", background: "transparent" }}>✕</button>
        </div>
      </div>
    );
  };

  /* ─── Sidebar nav item ─── */
  const NavItem = ({ icon, label, active, onClick }: { icon: string; label: string; active?: boolean; onClick?: () => void }) => (
    <button
      onClick={onClick}
      className="flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium text-left w-full transition-colors duration-150"
      style={active ? { backgroundColor: "var(--orange)", color: "#fff" } : { color: "var(--muted)", background: "transparent" }}
      onMouseEnter={(e) => { if (!active) e.currentTarget.style.backgroundColor = "var(--bg3)"; }}
      onMouseLeave={(e) => { if (!active) e.currentTarget.style.backgroundColor = "transparent"; }}
    >
      <span className="text-base w-5 text-center flex-shrink-0">{icon}</span>
      <span>{label}</span>
    </button>
  );

  /* ─── Computed lists for flat views ─── */
  const complexityOrder: Complexity[] = ["hard", "medium", "easy"];
  const allTasksSorted = [...tasks].sort((a, b) =>
    complexityOrder.indexOf(a.complexity ?? "medium") - complexityOrder.indexOf(b.complexity ?? "medium")
  );
  const deadlineTasks = tasks
    .filter((t) => t.deadline)
    .sort((a, b) => new Date(a.deadline!).getTime() - new Date(b.deadline!).getTime());

  /* ─── RENDER ─── */
  return (
    <div className="flex h-screen overflow-hidden" style={{ backgroundColor: "var(--bg)" }}>

      {/* Sidebar backdrop (mobile) */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" style={{ backgroundColor: "rgba(0,0,0,0.55)" }}
          onClick={() => setSidebarOpen(false)} />
      )}

      {/* ─── SIDEBAR ─── */}
      <aside
        className={[
          "fixed lg:sticky top-0 left-0 z-50 lg:z-auto",
          "h-screen w-64 flex-shrink-0 flex flex-col border-r",
          "transition-transform duration-300 ease-in-out",
          sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
        ].join(" ")}
        style={{ backgroundColor: "var(--bg2)", borderColor: "var(--border)" }}
      >
        <div className="flex items-center justify-between px-4 h-16 border-b flex-shrink-0" style={{ borderColor: "var(--border)" }}>
          <Link href={`/dashboard/${userId}`} className="text-xl font-black tracking-tight no-underline" style={{ color: "var(--text)" }}>
            Task<span style={{ color: "var(--orange)" }}>Flow</span>
          </Link>
          <button className="lg:hidden w-8 h-8 flex items-center justify-center rounded-lg"
            onClick={() => setSidebarOpen(false)} style={{ color: "var(--muted)" }}>✕</button>
        </div>

        <div className="flex-1 overflow-y-auto py-4 px-3 flex flex-col gap-5">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-widest px-3 mb-2" style={{ color: "var(--muted)" }}>
              Рабочее пространство
            </div>
            <div className="flex flex-col gap-0.5">
              <NavItem icon="⊞" label="Доска задач"   active={view === "board"}     onClick={() => { setView("board");     setSidebarOpen(false); }} />
              <NavItem icon="☰" label="Все задачи"    active={view === "all"}       onClick={() => { setView("all");       setSidebarOpen(false); }} />
              <NavItem icon="⏰" label="Дедлайны"     active={view === "deadlines"} onClick={() => { setView("deadlines"); setSidebarOpen(false); }} />
            </div>
          </div>

          <div>
            <div className="text-[10px] font-bold uppercase tracking-widest px-3 mb-2" style={{ color: "var(--muted)" }}>
              Проекты
            </div>
            <div className="flex flex-col gap-0.5">
              {allProjects.map((p) => {
                const isActive = p.id === project.id;
                return (
                  <Link key={p.id} href={`/dashboard/${userId}/project/${p.id}`} onClick={() => setSidebarOpen(false)}
                    className="flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium no-underline transition-colors duration-150"
                    style={{ color: isActive ? "var(--text)" : "var(--muted)", backgroundColor: isActive ? "var(--bg3)" : "transparent" }}
                    onMouseEnter={(e) => { if (!isActive) e.currentTarget.style.backgroundColor = "var(--bg3)"; }}
                    onMouseLeave={(e) => { if (!isActive) e.currentTarget.style.backgroundColor = "transparent"; }}
                  >
                    <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: p.color }} />
                    <span className="truncate">{p.name}</span>
                  </Link>
                );
              })}
              <Link href={`/dashboard/${userId}`}
                className="flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium no-underline transition-colors duration-150"
                style={{ color: "var(--orange)" }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "var(--bg3)")}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
              >
                <span className="w-2.5 text-center">+</span>
                <span>Новый проект</span>
              </Link>
            </div>
          </div>
        </div>

        <div className="border-t px-4 py-3 flex-shrink-0 flex items-center gap-3" style={{ borderColor: "var(--border)" }}>
          {userImage ? (
            <img src={userImage} alt={userName} className="w-8 h-8 rounded-full flex-shrink-0" />
          ) : (
            <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0"
              style={{ backgroundColor: "rgba(240,90,26,0.2)", color: "var(--orange)" }}>
              {initials}
            </div>
          )}
          <div className="flex-1 min-w-0">
            <div className="text-sm font-semibold truncate">{userName}</div>
            <div className="text-xs truncate" style={{ color: "var(--muted)" }}>{userEmail}</div>
          </div>
          <a href="/api/auth/logout" title="Выйти"
            className="flex-shrink-0 text-xs px-2 py-1 rounded-lg border no-underline transition-colors duration-150"
            style={{ color: "var(--muted)", borderColor: "var(--border)" }}
            onMouseEnter={(e) => { e.currentTarget.style.color = "#ff8080"; e.currentTarget.style.borderColor = "#ff8080"; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = "var(--muted)"; e.currentTarget.style.borderColor = "var(--border)"; }}
          >⎋</a>
        </div>
      </aside>

      {/* ─── MAIN AREA ─── */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top bar */}
        <header className="flex items-center justify-between px-4 lg:px-6 h-16 border-b flex-shrink-0"
          style={{ backgroundColor: "rgba(13,13,15,.92)", backdropFilter: "blur(14px)", borderColor: "var(--border)" }}>
          <div className="flex items-center gap-3 min-w-0">
            <button className="lg:hidden p-1.5 rounded-lg flex-shrink-0" onClick={() => setSidebarOpen(true)} style={{ color: "var(--text)" }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M3 12h18M3 6h18M3 18h18" />
              </svg>
            </button>
            <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: project.color }} />
            <div className="min-w-0">
              <h1 className="text-sm md:text-base font-bold truncate">{project.name}</h1>
              <p className="text-xs hidden sm:block" style={{ color: "var(--muted)" }}>
                {view === "board" ? "Канбан доска" : view === "all" ? "Все задачи" : "Дедлайны"} · {tasks.length} задач
              </p>
            </div>
          </div>
          <button onClick={openCreate}
            className="btn-primary inline-flex items-center gap-2 px-3 md:px-5 py-2 md:py-2.5 rounded-xl font-semibold text-sm flex-shrink-0">
            <span>+</span>
            <span className="hidden sm:inline">Новая задача</span>
          </button>
        </header>

        {/* ─── BOARD VIEW ─── */}
        {view === "board" && (
          <main className="flex-1 overflow-auto p-4 lg:p-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 h-full">
              {COLUMNS.map((col) => {
                const colTasks     = tasksByStatus(col.key);
                const isDropTarget = dragOverCol === col.key || touchOverCol === col.key;
                return (
                  <div key={col.key} className="flex flex-col min-h-[180px]"
                    ref={(el) => { if (el) colDropRefs.current[col.key] = el; }}
                    onDragOver={(e) => onDragOver(e, col.key)}
                    onDrop={(e) => onDrop(e, col.key)}>
                    <div className="flex items-center justify-between mb-3 px-1">
                      <span className="text-[12px] font-bold uppercase tracking-wider" style={{ color: col.color }}>
                        {col.label}
                      </span>
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full" style={{ background: "var(--border)" }}>
                        {colTasks.length}
                      </span>
                    </div>
                    <div className="flex-1 rounded-2xl p-2 flex flex-col gap-2 transition-all duration-150"
                      style={{
                        backgroundColor: isDropTarget ? "rgba(240,90,26,0.06)" : "var(--bg2)",
                        border: isDropTarget ? "2px dashed var(--orange)" : "1px solid var(--border)",
                      }}>
                      {colTasks.length === 0 && (
                        <div className="flex-1 flex items-center justify-center text-xs rounded-xl"
                          style={{ color: "var(--muted)", border: "1px dashed var(--border)", minHeight: 80 }}>
                          Пусто
                        </div>
                      )}
                      {colTasks.map((task) => renderTaskCard(task, col.key))}
                    </div>
                  </div>
                );
              })}
            </div>
          </main>
        )}

        {/* ─── ALL TASKS VIEW ─── */}
        {view === "all" && (
          <main className="flex-1 overflow-auto p-4 lg:p-6">
            <div className="max-w-2xl mx-auto flex flex-col gap-2">
              {allTasksSorted.length === 0 && (
                <div className="text-center py-16 text-sm" style={{ color: "var(--muted)" }}>Задач пока нет. Создайте первую!</div>
              )}
              {allTasksSorted.map((task) => {
                const col  = COLUMNS.find((c) => c.key === task.status)!;
                const cx   = COMPLEXITY[task.complexity ?? "medium"];
                const urg  = isUrgent(task);
                const parts = task.participants ?? [];
                return (
                  <div key={task.id} className="flex items-start gap-3 p-3 rounded-xl border"
                    style={{ backgroundColor: "var(--card)", borderColor: urg ? "rgba(255,80,80,0.4)" : "var(--border)" }}>
                    <div className="w-2 h-2 rounded-full mt-1.5 flex-shrink-0" style={{ backgroundColor: col.color }} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <div className="text-sm font-semibold">{task.title}</div>
                        {urg && <span className="text-[10px] font-bold px-1.5 py-[1px] rounded-full flex-shrink-0"
                          style={{ background: "rgba(255,80,80,.2)", color: "#ff8080" }}>Срочно</span>}
                      </div>
                      <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                        <span className="px-2 py-[2px] rounded-full text-[10px] font-bold" style={{ background: cx.bg, color: cx.color }}>{cx.label}</span>
                        <span className="text-[10px] font-medium uppercase" style={{ color: col.color }}>{col.label}</span>
                        {(task.items ?? []).length > 0 && (
                          <span className="text-[10px]" style={{ color: "var(--muted)" }}>
                            📋 {(task.items ?? []).length}
                          </span>
                        )}
                        {task.deadline && (
                          <span className="text-[11px]" style={{ color: "var(--muted)" }}>
                            📅 {new Date(task.deadline).toLocaleDateString("ru-RU", { day: "numeric", month: "short" })}
                          </span>
                        )}
                        {parts.length > 0 && (
                          <span className="text-[10px]" style={{ color: "var(--muted)" }}>👥 {parts.length}/{task.maxParticipants ?? 1}</span>
                        )}
                      </div>
                    </div>
                    <div className="flex gap-1 flex-shrink-0">
                      <button onClick={() => openEdit(task)} className="text-[11px] w-7 h-7 flex items-center justify-center rounded-lg border"
                        style={{ borderColor: "var(--border)", color: "#80b0ff", background: "transparent" }}>✎</button>
                      <button onClick={() => deleteTask(task.id)} className="text-[11px] w-7 h-7 flex items-center justify-center rounded-lg border"
                        style={{ borderColor: "var(--border)", color: "#ff8080", background: "transparent" }}>✕</button>
                    </div>
                  </div>
                );
              })}
            </div>
          </main>
        )}

        {/* ─── DEADLINES VIEW ─── */}
        {view === "deadlines" && (
          <main className="flex-1 overflow-auto p-4 lg:p-6">
            <div className="max-w-2xl mx-auto flex flex-col gap-2">
              {deadlineTasks.length === 0 && (
                <div className="text-center py-16 text-sm" style={{ color: "var(--muted)" }}>Нет задач с дедлайном</div>
              )}
              {deadlineTasks.map((task) => {
                const deadline  = new Date(task.deadline!);
                const now       = new Date();
                const daysLeft  = Math.ceil((deadline.getTime() - now.getTime()) / 86400000);
                const overdue   = daysLeft < 0;
                const urgDate   = isUrgent(task);
                const col       = COLUMNS.find((c) => c.key === task.status)!;
                const cx        = COMPLEXITY[task.complexity ?? "medium"];
                return (
                  <div key={task.id} className="flex items-start gap-3 p-3 rounded-xl border"
                    style={{ backgroundColor: "var(--card)", borderColor: overdue ? "rgba(255,80,80,0.4)" : urgDate ? "rgba(255,200,80,0.35)" : "var(--border)" }}>
                    <div className="text-center flex-shrink-0 w-10">
                      <div className="text-[11px] font-bold"
                        style={{ color: overdue ? "#ff8080" : urgDate ? "#ffd080" : "var(--muted)" }}>
                        {overdue ? "Просрочено" : `${daysLeft}д`}
                      </div>
                      <div className="text-[10px]" style={{ color: "var(--muted)" }}>
                        {deadline.toLocaleDateString("ru-RU", { day: "numeric", month: "short" })}
                      </div>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold">{task.title}</div>
                      <div className="flex items-center gap-2 mt-1 flex-wrap">
                        <span className="px-2 py-[2px] rounded-full text-[10px] font-bold" style={{ background: cx.bg, color: cx.color }}>{cx.label}</span>
                        <span className="text-[10px] font-medium uppercase" style={{ color: col.color }}>{col.label}</span>
                        {urgDate && !overdue && (
                          <span className="text-[10px] font-bold px-1.5 py-[1px] rounded-full"
                            style={{ background: "rgba(255,80,80,.2)", color: "#ff8080" }}>Срочно</span>
                        )}
                      </div>
                    </div>
                    <div className="flex gap-1 flex-shrink-0">
                      <button onClick={() => openEdit(task)} className="text-[11px] w-7 h-7 flex items-center justify-center rounded-lg border"
                        style={{ borderColor: "var(--border)", color: "#80b0ff", background: "transparent" }}>✎</button>
                      <button onClick={() => deleteTask(task.id)} className="text-[11px] w-7 h-7 flex items-center justify-center rounded-lg border"
                        style={{ borderColor: "var(--border)", color: "#ff8080", background: "transparent" }}>✕</button>
                    </div>
                  </div>
                );
              })}
            </div>
          </main>
        )}
      </div>

      {/* ─── Touch drag ghost ─── */}
      {touchActive && (
        <div ref={ghostRef} className="fixed pointer-events-none z-[200] px-3 py-2 rounded-xl text-[12px] font-bold"
          style={{ backgroundColor: "var(--orange)", color: "#fff", boxShadow: "0 8px 28px rgba(240,90,26,0.55)", transform: "rotate(2deg)", maxWidth: 160, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {tasks.find((t) => t.id === touchDragIdRef.current)?.title?.slice(0, 22) ?? "..."}
        </div>
      )}

      {/* ─── FORM MODAL (create & edit) ─── */}
      {activeForm && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          style={{ backgroundColor: "rgba(0,0,0,0.78)", backdropFilter: "blur(4px)" }}
          onClick={(e) => { if (e.target === e.currentTarget) closeForm(); }}
        >
          <div
            className="w-full sm:max-w-2xl rounded-t-2xl sm:rounded-2xl border flex flex-col"
            style={{ backgroundColor: "var(--bg2)", borderColor: "var(--border)", maxHeight: "92vh" }}
          >
            {/* Modal header */}
            <div className="flex justify-between items-center px-6 py-4 border-b flex-shrink-0" style={{ borderColor: "var(--border)" }}>
              <h2 className="text-lg font-bold">
                {activeForm.mode === "create" ? "Новая задача" : "Редактировать задачу"}
              </h2>
              <button onClick={closeForm} className="w-8 h-8 flex items-center justify-center rounded-lg transition-colors"
                style={{ color: "var(--muted)" }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "var(--bg3)")}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
              >✕</button>
            </div>

            {/* Scrollable form */}
            <form onSubmit={handleFormSubmit} className="overflow-y-auto flex-1 px-6 py-5 flex flex-col gap-6">

              {/* ── 1. Название ── */}
              <div>
                <label className="block text-sm font-semibold mb-2">Название *</label>
                <input
                  type="text"
                  value={formValues.title}
                  onChange={(e) => setFormValues((f) => ({ ...f, title: e.target.value }))}
                  placeholder="Что нужно сделать?"
                  className={inputClass} style={inputStyle}
                  onFocus={focusBorder} onBlur={blurBorder}
                  autoFocus
                />
              </div>

              {/* ── 2. Пункты ── */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-sm font-semibold">
                    Пункты <span className="font-normal text-[12px]" style={{ color: "var(--muted)" }}>({formValues.items.length}/10)</span>
                  </label>
                  {formValues.items.length < 10 && (
                    <button type="button" onClick={addItem}
                      className="text-xs px-3 py-1 rounded-lg border transition-all"
                      style={{ borderColor: "var(--orange)", color: "var(--orange)" }}
                      onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "rgba(240,90,26,0.1)")}
                      onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
                    >+ Добавить пункт</button>
                  )}
                </div>

                {formValues.items.length === 0 && (
                  <div className="text-sm text-center py-4 rounded-xl border border-dashed" style={{ color: "var(--muted)", borderColor: "var(--border)" }}>
                    Нажмите «+ Добавить пункт» чтобы разбить задачу на шаги
                  </div>
                )}

                <div className="flex flex-col gap-3">
                  {formValues.items.map((item, idx) => (
                    <div key={item._key} className="rounded-xl border p-3 flex flex-col gap-2"
                      style={{ backgroundColor: "var(--bg3)", borderColor: "var(--border)" }}>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold w-5 flex-shrink-0 text-center" style={{ color: "var(--muted)" }}>{idx + 1}</span>
                        <input
                          type="text"
                          value={item.title}
                          onChange={(e) => updateItem(item._key, "title", e.target.value)}
                          placeholder="Название пункта"
                          className="flex-1 px-3 py-1.5 rounded-lg border text-sm outline-none transition-colors"
                          style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)", color: "var(--text)" }}
                          onFocus={focusBorder} onBlur={blurBorder}
                        />
                        <button type="button" onClick={() => removeItem(item._key)}
                          className="w-6 h-6 flex items-center justify-center rounded-lg flex-shrink-0 transition-colors text-sm"
                          style={{ color: "#ff8080" }}
                          onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "rgba(255,80,80,0.1)")}
                          onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
                        >✕</button>
                      </div>
                      <div>
                        <textarea
                          value={item.description}
                          onChange={(e) => { if (e.target.value.length <= 200) updateItem(item._key, "description", e.target.value); }}
                          placeholder="Описание пункта (до 200 символов)"
                          rows={2}
                          className="w-full px-3 py-1.5 rounded-lg border text-sm outline-none resize-none transition-colors"
                          style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)", color: "var(--text)" }}
                          onFocus={focusBorder as never} onBlur={blurBorder as never}
                        />
                        <div className="text-right text-[10px] mt-0.5"
                          style={{ color: item.description.length > 180 ? "#ffd080" : "var(--muted)" }}>
                          {item.description.length}/200
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* ── 3. Сложность ── */}
              <div>
                <label className="block text-sm font-semibold mb-2">Сложность</label>
                <div className="flex gap-2">
                  {(["easy", "medium", "hard"] as Complexity[]).map((c) => {
                    const cx     = COMPLEXITY[c];
                    const active = formValues.complexity === c;
                    return (
                      <button key={c} type="button"
                        onClick={() => setFormValues((f) => ({ ...f, complexity: c }))}
                        className="flex-1 py-2.5 rounded-xl text-sm font-bold border transition-all duration-150"
                        style={{
                          backgroundColor: active ? cx.bg : "transparent",
                          borderColor:     active ? cx.color : "var(--border)",
                          color:           active ? cx.color : "var(--muted)",
                        }}
                      >{cx.label}</button>
                    );
                  })}
                </div>
              </div>

              {/* ── 4. Сроки ── */}
              <div>
                <label className="block text-sm font-semibold mb-2">Сроки</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs mb-1.5" style={{ color: "var(--muted)" }}>Дедлайн</label>
                    <input type="date"
                      value={formValues.deadline}
                      onChange={(e) => setFormValues((f) => ({ ...f, deadline: e.target.value }))}
                      className={inputClass} style={inputStyle}
                      onFocus={focusBorder} onBlur={blurBorder}
                    />
                  </div>
                  <div>
                    <label className="block text-xs mb-1.5" style={{ color: "var(--muted)" }}>
                      Отмечать «Срочно» начиная с
                    </label>
                    <input type="date"
                      value={formValues.urgentDate}
                      max={formValues.deadline || undefined}
                      onChange={(e) => setFormValues((f) => ({ ...f, urgentDate: e.target.value }))}
                      className={inputClass} style={inputStyle}
                      onFocus={focusBorder} onBlur={blurBorder}
                    />
                  </div>
                </div>
                {formValues.urgentDate && formValues.deadline && (
                  <p className="text-[11px] mt-1.5" style={{ color: "var(--muted)" }}>
                    Задача будет помечена «Срочно» с{" "}
                    {new Date(formValues.urgentDate).toLocaleDateString("ru-RU", { day: "numeric", month: "long" })}
                  </p>
                )}
              </div>

              {/* ── 5. Люди ── */}
              <div>
                <label className="block text-sm font-semibold mb-2">Люди</label>
                <div className="flex items-center gap-3 mb-3">
                  <span className="text-sm" style={{ color: "var(--muted)" }}>Максимум участников:</span>
                  <input
                    type="number" min={1} max={50}
                    value={formValues.maxParticipants}
                    onChange={(e) => setFormValues((f) => ({ ...f, maxParticipants: Math.max(1, parseInt(e.target.value) || 1) }))}
                    className="w-20 px-3 py-1.5 rounded-lg border text-sm text-center outline-none transition-colors"
                    style={{ backgroundColor: "var(--bg3)", borderColor: "var(--border)", color: "var(--text)" }}
                  />
                  {formValues.participants.length > 0 && (
                    <span className="text-xs" style={{ color: "var(--muted)" }}>
                      Выбрано: {formValues.participants.length}/{formValues.maxParticipants}
                    </span>
                  )}
                </div>

                {users.length === 0 ? (
                  <div className="text-sm py-2" style={{ color: "var(--muted)" }}>Загрузка пользователей...</div>
                ) : (
                  <div className="rounded-xl border overflow-hidden" style={{ borderColor: "var(--border)" }}>
                    {users.map((user, idx) => {
                      const isSelected = formValues.participants.includes(user.id);
                      const isDisabled = !isSelected && formValues.participants.length >= formValues.maxParticipants;
                      const uInit      = userInitials(user.name);
                      return (
                        <div key={user.id}
                          onClick={() => { if (!isDisabled) toggleParticipant(user.id); }}
                          className="flex items-center gap-3 px-4 py-2.5 transition-colors"
                          style={{
                            backgroundColor: isSelected ? "rgba(240,90,26,0.08)" : "transparent",
                            borderTop:       idx > 0 ? "1px solid var(--border)" : "none",
                            opacity:         isDisabled ? 0.4 : 1,
                            cursor:          isDisabled ? "not-allowed" : "pointer",
                          }}
                          onMouseEnter={(e) => {
                            if (!isDisabled) e.currentTarget.style.backgroundColor = isSelected ? "rgba(240,90,26,0.12)" : "var(--bg3)";
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.backgroundColor = isSelected ? "rgba(240,90,26,0.08)" : "transparent";
                          }}
                        >
                          {user.image ? (
                            <img src={user.image} alt={user.name} className="w-7 h-7 rounded-full flex-shrink-0" />
                          ) : (
                            <div className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0"
                              style={{ backgroundColor: "rgba(240,90,26,0.2)", color: "var(--orange)" }}>
                              {uInit}
                            </div>
                          )}
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-medium">{user.name}</div>
                            <div className="text-xs truncate" style={{ color: "var(--muted)" }}>{user.email}</div>
                          </div>
                          <div className="w-4 h-4 rounded flex items-center justify-center flex-shrink-0"
                            style={{ border: `2px solid ${isSelected ? "var(--orange)" : "var(--border)"}`, backgroundColor: isSelected ? "var(--orange)" : "transparent" }}>
                            {isSelected && <span className="text-[10px] text-white font-bold leading-none">✓</span>}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Error */}
              {formErr && (
                <div className="text-sm px-3 py-2 rounded-xl" style={{ backgroundColor: "rgba(255,80,80,0.1)", color: "#ff8080" }}>
                  {formErr}
                </div>
              )}

              {/* Submit buttons */}
              <div className="flex gap-3 pb-2">
                <button type="button" onClick={closeForm}
                  className="btn-outline flex-1 py-2.5 rounded-xl text-sm font-semibold">
                  Отмена
                </button>
                <button type="submit" disabled={formSaving}
                  className="btn-primary flex-1 py-2.5 rounded-xl text-sm font-semibold"
                  style={{ opacity: formSaving ? 0.7 : 1 }}>
                  {formSaving ? "Сохранение..." : activeForm.mode === "create" ? "Создать задачу" : "Сохранить"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
