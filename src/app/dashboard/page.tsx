"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";

/* ─── Types ─── */
type Priority = "urgent" | "medium" | "hard" | "low" | "done";
type ColStatus = "todo" | "inprogress" | "done";

interface TaskCard {
  id: number;
  title: string;
  description: string;
  priority: Priority;
  avatars: { letter: string; color: string }[];
  attachments: number;
  comments: number;
  status: ColStatus;
}

interface KanbanColumn {
  id: ColStatus;
  label: string;
  color: string;
  cards: TaskCard[];
}

/* ─── Priority Badge ─── */
const priorityConfig: Record<Priority, { label: string; bg: string; color: string }> = {
  urgent: { label: "Срочно",   bg: "rgba(255,80,80,.18)",   color: "#ff7070" },
  medium: { label: "Средне",   bg: "rgba(255,170,50,.18)",  color: "#ffb830" },
  hard:   { label: "Сложно",   bg: "rgba(190,80,220,.18)",  color: "#c96fe8" },
  low:    { label: "Низкий",   bg: "rgba(80,140,255,.18)",  color: "#80aaff" },
  done:   { label: "Готово",   bg: "rgba(60,200,120,.18)",  color: "#50c882" },
};

function PriorityBadge({ priority }: { priority: Priority }) {
  const cfg = priorityConfig[priority];
  return (
    <span
      className="px-[9px] py-[3px] rounded-full text-[10px] font-bold"
      style={{ background: cfg.bg, color: cfg.color }}
    >
      {cfg.label}
    </span>
  );
}

function Avatar({ letter, color }: { letter: string; color: string }) {
  return (
    <div
      className="w-[26px] h-[26px] rounded-full flex items-center justify-center text-[10px] font-bold -ml-[8px] first:ml-0 border-2"
      style={{ background: color, borderColor: "var(--bg3)" }}
    >
      {letter}
    </div>
  );
}

/* ─── Task Card ─── */
function TaskCardItem({ card }: { card: TaskCard }) {
  return (
    <div
      className="task-card rounded-xl p-4 mb-3 last:mb-0 border cursor-pointer"
      style={{ backgroundColor: "var(--card)", borderColor: "var(--border)" }}
    >
      <PriorityBadge priority={card.priority} />
      <div className="text-[14px] font-semibold mt-3 mb-2 leading-[1.4]">{card.title}</div>
      <p className="text-[12px] leading-[1.65] mb-4" style={{ color: "var(--muted)" }}>
        {card.description}
      </p>
      <div className="flex items-center justify-between">
        <div className="flex">
          {card.avatars.map((av, i) => (
            <Avatar key={i} letter={av.letter} color={av.color} />
          ))}
        </div>
        <div className="flex items-center gap-3">
          {/* Attachments */}
          <span className="flex items-center gap-1 text-[11px]" style={{ color: "var(--muted)" }}>
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M13.5 8.5L7 15a4.243 4.243 0 01-6-6L8.5 1.5a2.828 2.828 0 014 4L5 13a1.414 1.414 0 01-2-2l6-6" strokeLinecap="round" />
            </svg>
            {card.attachments}
          </span>
          {/* Comments */}
          <span className="flex items-center gap-1 text-[11px]" style={{ color: "var(--muted)" }}>
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M14 10a2 2 0 01-2 2H5l-3 3V4a2 2 0 012-2h8a2 2 0 012 2v6z" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {card.comments}
          </span>
        </div>
      </div>
    </div>
  );
}

/* ─── Kanban Column ─── */
function KanbanCol({ column }: { column: KanbanColumn }) {
  return (
    <div className="flex flex-col min-w-[300px] flex-1">
      {/* Column header */}
      <div
        className="flex items-center justify-between px-4 py-[10px] rounded-xl mb-3"
        style={{ backgroundColor: column.color }}
      >
        <div className="flex items-center gap-2">
          <span className="text-[13px] font-bold text-white">{column.label}</span>
          <span className="bg-white/20 text-white text-[11px] font-bold px-[7px] py-[1px] rounded-full">
            {column.cards.length}
          </span>
        </div>
        <button
          className="w-6 h-6 flex items-center justify-center rounded-md hover:bg-white/20 transition-colors text-white font-bold text-[16px] leading-none"
          aria-label="Добавить задачу"
        >
          +
        </button>
      </div>

      {/* Cards */}
      <div className="flex-1">
        {column.cards.map((card) => (
          <TaskCardItem key={card.id} card={card} />
        ))}
        {/* Empty drop zone hint */}
        {column.cards.length === 0 && (
          <div
            className="border-2 border-dashed rounded-xl p-6 text-center text-[12px]"
            style={{ borderColor: "var(--border)", color: "var(--muted)" }}
          >
            Нет задач
          </div>
        )}
      </div>
    </div>
  );
}

/* ─── Sidebar Item ─── */
function SidebarItem({
  icon,
  label,
  active = false,
}: {
  icon: ReactNode;
  label: string;
  active?: boolean;
}) {
  return (
    <div
      className="flex items-center gap-[10px] px-[10px] py-[9px] rounded-[8px] mb-[2px] text-[13px] cursor-pointer transition-all"
      style={
        active
          ? { backgroundColor: "rgba(240,90,26,.15)", color: "var(--orange)" }
          : { color: "var(--muted)" }
      }
    >
      <span className="flex-shrink-0">{icon}</span>
      {label}
    </div>
  );
}

/* ─── Main Dashboard Page ─── */
export default function DashboardPage() {
  const [search, setSearch] = useState("");

  /* ── Data ── */
  const allCards: TaskCard[] = [
    {
      id: 1,
      title: "Редизайн страницы онбординга",
      description:
        "Пересмотреть UX первого входа: упростить шаги, добавить прогресс-бар и обновить иллюстрации.",
      priority: "medium",
      avatars: [{ letter: "А", color: "#e05" }, { letter: "М", color: "#50a" }],
      attachments: 5,
      comments: 8,
      status: "todo",
    },
    {
      id: 2,
      title: "KPI отдела продаж Q2",
      description:
        "Собрать метрики за Q1, согласовать цели с командой и загрузить итоговый документ в систему.",
      priority: "hard",
      avatars: [{ letter: "К", color: "#08a" }],
      attachments: 12,
      comments: 3,
      status: "todo",
    },
    {
      id: 3,
      title: "Запуск email-рассылки",
      description:
        "Подготовить письмо для сегмента «новые клиенты», протестировать шаблон и запустить кампанию.",
      priority: "urgent",
      avatars: [{ letter: "С", color: "#c80" }, { letter: "Д", color: "#08c" }],
      attachments: 3,
      comments: 14,
      status: "inprogress",
    },
    {
      id: 4,
      title: "Регламент найма сотрудников",
      description:
        "Описать все этапы: скрининг, интервью, оффер и адаптация. Согласовать с юристом.",
      priority: "medium",
      avatars: [{ letter: "Д", color: "#08c" }],
      attachments: 7,
      comments: 5,
      status: "inprogress",
    },
    {
      id: 5,
      title: "Интеграция с Slack",
      description:
        "Настроить webhook-уведомления о задачах в корпоративный Slack-канал #задачи-команды.",
      priority: "medium",
      avatars: [{ letter: "Н", color: "#50a" }, { letter: "А", color: "#e05" }],
      attachments: 9,
      comments: 11,
      status: "inprogress",
    },
    {
      id: 6,
      title: "Встреча с инвесторами",
      description:
        "Провести демонстрацию продукта, ответить на вопросы по метрикам и договориться о следующем шаге.",
      priority: "done",
      avatars: [{ letter: "А", color: "#e05" }],
      attachments: 14,
      comments: 14,
      status: "done",
    },
    {
      id: 7,
      title: "Финансовый план Q1",
      description:
        "Свести доходы и расходы за квартал, подготовить отчёт для совета директоров.",
      priority: "done",
      avatars: [{ letter: "В", color: "#50a" }, { letter: "Е", color: "#08a" }],
      attachments: 6,
      comments: 2,
      status: "done",
    },
  ];

  const filtered = search.trim()
    ? allCards.filter(
        (c) =>
          c.title.toLowerCase().includes(search.toLowerCase()) ||
          c.description.toLowerCase().includes(search.toLowerCase())
      )
    : allCards;

  const columns: KanbanColumn[] = [
    {
      id: "todo",
      label: "К выполнению",
      color: "var(--orange)",
      cards: filtered.filter((c) => c.status === "todo"),
    },
    {
      id: "inprogress",
      label: "В процессе",
      color: "#2563eb",
      cards: filtered.filter((c) => c.status === "inprogress"),
    },
    {
      id: "done",
      label: "Выполнено",
      color: "#16a34a",
      cards: filtered.filter((c) => c.status === "done"),
    },
  ];

  const projects = [
    { dot: "#3b82f6", name: "Маркетинг Q2" },
    { dot: "var(--orange)", name: "Запуск продукта" },
    { dot: "#22c55e", name: "HR процессы" },
  ];

  return (
    <div className="flex h-screen overflow-hidden" style={{ backgroundColor: "var(--bg)", color: "var(--text)" }}>
      {/* ─── SIDEBAR ─── */}
      <aside
        className="flex flex-col w-[240px] flex-shrink-0 border-r"
        style={{ backgroundColor: "var(--bg2)", borderColor: "var(--border)" }}
      >
        {/* Logo */}
        <Link href='/'
          className="flex items-center h-14 px-4 border-b flex-shrink-0"
          style={{ borderColor: "var(--border)" }}
        >
          <span className="text-lg font-black tracking-tight">
            Task<span style={{ color: "var(--orange)" }}>Flow</span>
          </span>
        </Link>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto p-3">
          <SidebarItem
            label="Все задачи"
            active={false}
            icon={
              <svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor">
                <rect x="1" y="3" width="14" height="2" rx="1" />
                <rect x="1" y="7" width="14" height="2" rx="1" />
                <rect x="1" y="11" width="10" height="2" rx="1" />
              </svg>
            }
          />
          <SidebarItem
            label="Доска задач"
            active={true}
            icon={
              <svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor">
                <rect x="1" y="1" width="6" height="6" rx="1" />
                <rect x="9" y="1" width="6" height="6" rx="1" />
                <rect x="1" y="9" width="6" height="6" rx="1" />
                <rect x="9" y="9" width="6" height="6" rx="1" />
              </svg>
            }
          />
          <SidebarItem
            label="Дедлайны"
            icon={
              <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
                <circle cx="8" cy="8" r="6.5" />
                <path d="M8 4.5V8l2.5 1.5" strokeLinecap="round" />
              </svg>
            }
          />
          <SidebarItem
            label="Сотрудники"
            icon={
              <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
                <circle cx="5" cy="5" r="3" />
                <circle cx="11" cy="5" r="3" />
                <circle cx="8" cy="12" r="3" />
              </svg>
            }
          />

          {/* Projects */}
          <div
            className="text-[10px] font-bold uppercase tracking-[1px] mt-6 mb-2 px-[10px]"
            style={{ color: "var(--muted)" }}
          >
            Проекты
          </div>
          {projects.map((p) => (
            <div
              key={p.name}
              className="flex items-center gap-[10px] px-[10px] py-[9px] rounded-[8px] mb-[2px] text-[13px] cursor-pointer transition-all"
              style={{ color: "var(--muted)" }}
            >
              <span
                className="w-[8px] h-[8px] rounded-full flex-shrink-0"
                style={{ background: p.dot }}
              />
              {p.name}
            </div>
          ))}
        </nav>

        {/* User block */}
        <div
          className="border-t p-3 flex-shrink-0"
          style={{ borderColor: "var(--border)" }}
        >
          <div className="flex items-center gap-3 px-[6px] py-2 rounded-lg mb-1">
            <div
              className="w-8 h-8 rounded-full flex items-center justify-center text-[13px] font-bold border flex-shrink-0"
              style={{ background: "rgba(240,90,26,.15)", borderColor: "rgba(240,90,26,.3)", color: "var(--orange)" }}
            >
              А
            </div>
            <div className="min-w-0">
              <div className="text-[12px] font-semibold truncate">Анна Капуста</div>
              <div className="text-[10px]" style={{ color: "var(--muted)" }}>
                Менеджер проекта
              </div>
            </div>
          </div>
          <button
            className="w-full flex items-center gap-2 px-[10px] py-[8px] rounded-[8px] text-[12px] transition-all"
            style={{ color: "var(--muted)" }}
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M10 8H2m0 0l3-3M2 8l3 3" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M6 4V3a1 1 0 011-1h6a1 1 0 011 1v10a1 1 0 01-1 1H7a1 1 0 01-1-1v-1" strokeLinecap="round" />
            </svg>
            Выйти
          </button>
        </div>
      </aside>

      {/* ─── MAIN ─── */}
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Top bar */}
        <header
          className="flex items-center justify-between h-14 px-6 border-b flex-shrink-0"
          style={{ backgroundColor: "var(--bg2)", borderColor: "var(--border)" }}
        >
          <h1 className="text-[15px] font-bold">Доска задач — Апрель 2026</h1>

          <div className="flex items-center gap-3">
            {/* Search */}
            <div className="relative">
              <svg
                className="absolute left-3 top-1/2 -translate-y-1/2 opacity-40"
                width="14"
                height="14"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
              >
                <circle cx="7" cy="7" r="5" />
                <path d="M11 11l3 3" strokeLinecap="round" />
              </svg>
              <input
                type="text"
                placeholder="Поиск задач..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 pr-4 py-[7px] rounded-lg text-[13px] border outline-none w-[200px] transition-all focus:w-[260px]"
                style={{
                  backgroundColor: "var(--bg3)",
                  borderColor: "var(--border)",
                  color: "var(--text)",
                }}
              />
            </div>

            {/* New task button */}
            <button
              className="btn-primary flex items-center gap-2 px-4 py-[7px] rounded-lg text-[13px] font-semibold border-none cursor-pointer"
            >
              + Новая задача
            </button>
          </div>
        </header>

        {/* Kanban board */}
        <div className="flex-1 overflow-x-auto overflow-y-auto p-6">
          <div className="flex gap-5 min-w-max">
            {columns.map((col) => (
              <KanbanCol key={col.id} column={col} />
            ))}
          </div>
        </div>
      </main>

      {/* ─── CSS in JSX ─── */}
      <style>{`
        .task-card {
          transition: border-color 0.2s, transform 0.2s, box-shadow 0.2s;
        }
        .task-card:hover {
          border-color: rgba(240,90,26,.4) !important;
          transform: translateY(-2px);
          box-shadow: 0 8px 24px rgba(0,0,0,.3);
        }
        input::placeholder {
          color: var(--muted);
        }
        ::-webkit-scrollbar { width: 6px; height: 6px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: var(--border); border-radius: 3px; }
        ::-webkit-scrollbar-thumb:hover { background: var(--muted); }
      `}</style>
    </div>
  );
}
