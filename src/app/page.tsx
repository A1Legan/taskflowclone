"use client";

import type { ReactNode, CSSProperties } from "react";
import { useState, useRef, useEffect } from "react";
import Image from 'next/image';
import Link from 'next/link';

import Dashboard from '../../public/Dashboard.png';

/* ─── Types ─── */
type TagVariant = "red" | "yellow" | "green" | "blue";

interface KanbanCard {
  title: string;
  tag: string;
  tagVariant: TagVariant;
  avatars: { letter: string; color: string }[];
  highlight?: boolean;
  dim?: boolean;
}

interface KanbanColProps {
  title: string;
  count: number;
  cards: KanbanCard[];
}

/* ─── Scroll Reveal ─── */
function Reveal({
  children,
  className = "",
  delay = 0,
  style,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          el.classList.add("visible");
          obs.unobserve(el);
        }
      },
      { threshold: 0.1 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={`reveal ${className}`}
      style={{ transitionDelay: delay ? `${delay}ms` : undefined, ...style }}
    >
      {children}
    </div>
  );
}

/* ─── Helpers ─── */
const tagStyles: Record<TagVariant, { background: string; color: string }> = {
  red:    { background: "rgba(255,80,80,.15)",   color: "#ff8080" },
  yellow: { background: "rgba(255,200,80,.15)",  color: "#ffd080" },
  green:  { background: "rgba(60,200,120,.15)",  color: "#60c890" },
  blue:   { background: "rgba(80,140,255,.15)",  color: "#80b0ff" },
};

function Tag({ label, variant }: { label: string; variant: TagVariant }) {
  return (
    <span className="px-2 py-[2px] rounded-full text-[10px] font-bold" style={tagStyles[variant]}>
      {label}
    </span>
  );
}

function Avatar({ letter, color }: { letter: string; color: string }) {
  return (
    <div
      className="w-[22px] h-[22px] rounded-full flex items-center justify-center text-[9px] font-bold -ml-[6px] first:ml-0"
      style={{ background: color, border: "2px solid var(--bg3)" }}
    >
      {letter}
    </div>
  );
}

function KanbanCol({ title, count, cards }: KanbanColProps) {
  return (
    <div
      className="rounded-[10px] p-[14px] border"
      style={{ backgroundColor: "var(--bg2)", borderColor: "var(--border)" }}
    >
      <div className="flex justify-between items-center mb-3">
        <span className="text-[12px] font-bold uppercase tracking-[0.5px]" style={{ color: "var(--muted)" }}>
          {title}
        </span>
        <span className="rounded-full px-[7px] py-[1px] text-[11px] font-bold" style={{ background: "var(--border)" }}>
          {count}
        </span>
      </div>
      {cards.map((card, i) => (
        <div
          key={i}
          className="rounded-lg p-3 mb-[10px] last:mb-0 border"
          style={{
            backgroundColor: "var(--card)",
            borderColor: "var(--border)",
            borderLeft: card.highlight ? "3px solid var(--orange)" : undefined,
            opacity: card.dim ? 0.6 : 1,
          }}
        >
          <div className="text-[13px] font-semibold mb-[6px]">{card.title}</div>
          <div className="flex items-center gap-[6px]">
            <Tag label={card.tag} variant={card.tagVariant} />
            <div className="flex ml-auto">
              {card.avatars.map((av, j) => (
                <Avatar key={j} letter={av.letter} color={av.color} />
              ))}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <div
      className="inline-flex items-center gap-2 text-[12px] font-bold uppercase tracking-[1px] mb-4"
      style={{ color: "var(--orange)" }}
    >
      <span className="w-5 h-[2px] rounded-sm" style={{ background: "var(--orange)" }} />
      {children}
    </div>
  );
}

/* ─── Footer Contacts (copy to clipboard) ─── */
const CONTACTS = [
  { label: "@ailegan",    value: "@ailegan" },
  { label: "@Sirax_67",  value: "@Sirax_67" },
  { label: "@Miumiumyaa", value: "@Miumiumyaa" },
];

function FooterContacts() {
  const [copied, setCopied] = useState<string | null>(null);

  const copy = (value: string) => {
    navigator.clipboard.writeText(value).then(() => {
      setCopied(value);
      setTimeout(() => setCopied(null), 1500);
    });
  };

  return (
    <div>
      <div className="text-[12px] font-bold uppercase tracking-[0.5px] mb-4" style={{ color: "var(--muted)" }}>
        Контакты (Telegram)
      </div>
      {CONTACTS.map(({ label, value }) => (
        <button
          key={value}
          onClick={() => copy(value)}
          className="footer-link flex items-center gap-2 text-[13px] w-full text-left mb-[10px] bg-transparent border-none p-0 cursor-pointer"
          title="Нажмите, чтобы скопировать"
        >
          {copied === value ? (
            <span style={{ color: "var(--orange)" }}>✓ Скопировано</span>
          ) : (
            <>
              {label}
              <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" opacity="0.4">
                <rect x="5" y="5" width="9" height="9" rx="1.5" />
                <path d="M11 5V3.5A1.5 1.5 0 009.5 2h-6A1.5 1.5 0 002 3.5v6A1.5 1.5 0 003.5 11H5" />
              </svg>
            </>
          )}
        </button>
      ))}
    </div>
  );
}

/* ─── Main Page ─── */
export default function Home() {
  const [menuOpen, setMenuOpen] = useState(false);

  const features = [
    { icon: "📋", title: "Постановка задач",         desc: "Создавайте задачи с описанием, приоритетом и дедлайном за секунды. Шаблоны для повторяющихся процессов." },
    { icon: "👤", title: "Назначение ответственных",  desc: "Распределяйте задачи между сотрудниками. Каждый знает свою зону ответственности." },
    { icon: "📊", title: "Статусы и прогресс",        desc: "Отслеживайте статус каждой задачи в реальном времени. Канбан-доска или список — на ваш выбор." },
    { icon: "⏰", title: "Контроль дедлайнов",        desc: "Автоматические уведомления о приближении срока. Ни одна задача не пропадёт." },
    { icon: "🔔", title: "Уведомления",               desc: "Мгновенные оповещения при изменении статуса, назначении задачи или приближении дедлайна." },
    { icon: "📈", title: "Аналитика команды",         desc: "Видите кто загружен, у кого просроченные задачи. Принимайте решения на основе данных." },
  ];

  const steps = [
    { num: "01", title: "Создайте пространство", desc: "Зарегистрируйтесь и настройте рабочее пространство для вашей компании за 2 минуты." },
    { num: "02", title: "Добавьте команду",       desc: "Пригласите сотрудников по email, назначьте роли и отделы." },
    { num: "03", title: "Ставьте задачи",          desc: "Создавайте задачи, назначайте исполнителей, ставьте дедлайны и приоритеты." },
    { num: "04", title: "Контролируйте",           desc: "Следите за прогрессом на дашборде. Команда работает, вы видите всё." },
  ];

  const team = [
    { emoji: "👩‍🎨", bg: "rgba(80,140,255,.1)",  name: "Абрамова Екатерина", role: "Дизайнер",              bio: "Умеет подбирать приятные глазу цвета, создавать удобный интерфейс и придумывать интересные структуры." },
    { emoji: "👨‍💼", bg: "rgba(240,90,26,.15)",   name: "Ларчева Ксения",    role: "Frontend-Разработчик",  bio: "Быстрый и гибкий интерфейс сайта с ней общается на ты. Всегда знает, что пользователю будет нужно." },
    { emoji: "👨‍💻", bg: "rgba(60,200,120,.1)",   name: "Боронин Владислав", role: "Backend-Разработчик",   bio: "Бесконечная фантазия на самые интересные и полезные решения во взаимодействии пользователя с сайтом." },
  ];

  const testimonials = [
    { text: "Наконец-то перестали терять задачи. Раньше всё вели в чате — теперь каждый сотрудник знает свои задачи и дедлайны. Рекомендую любому бизнесу.", author: "Иван Петров",    company: "Директор, MediaHub",    avColor: "#e05", letter: "И" },
    { text: "За первый месяц использования продуктивность команды выросла заметно. Теперь на планёрках не тратим время на «кто что делает» — всё видно в системе.", author: "Светлана Орлова", company: "HR-директор, FinGroup", avColor: "#50a", letter: "С" },
  ];

  const kanbanCols: KanbanColProps[] = [
    {
      title: "К выполнению", count: 3,
      cards: [
        { title: "Редизайн онбординга",    tag: "Срочно",  tagVariant: "red",    avatars: [{ letter: "А", color: "#e05" }] },
        { title: "KPI отдела продаж",      tag: "Средний", tagVariant: "yellow", avatars: [{ letter: "М", color: "#50a" }, { letter: "Н", color: "#08a" }] },
        { title: "Отчёт за март",          tag: "Низкий",  tagVariant: "blue",   avatars: [{ letter: "К", color: "#08a" }] },
      ],
    },
    {
      title: "В процессе", count: 2,
      cards: [
        { title: "Запуск рекламной кампании", tag: "Срочно",  tagVariant: "red",    avatars: [{ letter: "И", color: "#e05" }, { letter: "С", color: "#50a" }], highlight: true },
        { title: "Регламент найма",           tag: "Средний", tagVariant: "yellow", avatars: [{ letter: "Д", color: "#08a" }] },
      ],
    },
    {
      title: "Выполнено", count: 4,
      cards: [
        { title: "Встреча с инвесторами", tag: "Готово", tagVariant: "green", avatars: [{ letter: "А", color: "#50a" }], dim: true },
        { title: "Финансовый план Q1",    tag: "Готово", tagVariant: "green", avatars: [{ letter: "В", color: "#e05" }, { letter: "Е", color: "#08a" }], dim: true },
      ],
    },
  ];

  return (
    <div>
      {/* ─── NAV ─── */}
      <nav
        className="sticky top-0 z-[100] flex items-center justify-between h-16 border-b px-5 lg:px-[60px]"
        style={{
          backgroundColor: "rgba(13,13,15,.85)",
          backdropFilter: "blur(14px)",
          borderColor: "var(--border)",
        }}
      >
        <div className="text-xl font-black tracking-tight">
          Task<span style={{ color: "var(--orange)" }}>Flow</span>
        </div>

        {/* Desktop nav links */}
        <div className="hidden lg:flex gap-8">
          <a href="#features"     className="nav-link text-sm font-medium no-underline">Возможности</a>
          <a href="#how-it-works" className="nav-link text-sm font-medium no-underline">Как работает</a>
          <a href="#team"         className="nav-link text-sm font-medium no-underline">Команда</a>
          <a href="#reviews"      className="nav-link text-sm font-medium no-underline">Отзывы</a>
        </div>

        {/* Desktop buttons */}
        <div className="hidden lg:flex gap-3">
          <Link href="login"    className="btn-outline inline-flex items-center gap-2 px-[22px] py-[10px] rounded-lg text-sm font-semibold no-underline">Войти</Link>
          <Link href="register" className="btn-primary  inline-flex items-center gap-2 px-[22px] py-[10px] rounded-lg text-sm font-semibold no-underline">Регистрация</Link>
        </div>

        {/* Hamburger button (mobile) */}
        <button
          className="lg:hidden p-2 rounded-lg"
          onClick={() => setMenuOpen(!menuOpen)}
          style={{ color: "var(--text)" }}
          aria-label="Меню"
        >
          {menuOpen ? (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          ) : (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M3 12h18M3 6h18M3 18h18" />
            </svg>
          )}
        </button>
      </nav>

      {/* Mobile dropdown menu */}
      {menuOpen && (
        <div
          className="lg:hidden sticky top-16 z-[99] border-b px-5 py-4"
          style={{ backgroundColor: "rgba(13,13,15,.97)", borderColor: "var(--border)" }}
        >
          <div className="flex flex-col gap-4">
            <a href="#features"     onClick={() => setMenuOpen(false)} className="nav-link text-sm font-medium no-underline">Возможности</a>
            <a href="#how-it-works" onClick={() => setMenuOpen(false)} className="nav-link text-sm font-medium no-underline">Как работает</a>
            <a href="#team"         onClick={() => setMenuOpen(false)} className="nav-link text-sm font-medium no-underline">Команда</a>
            <a href="#reviews"      onClick={() => setMenuOpen(false)} className="nav-link text-sm font-medium no-underline">Отзывы</a>
            <div className="flex gap-3 pt-3 border-t" style={{ borderColor: "var(--border)" }}>
              <Link href="login"    className="btn-outline flex-1 text-center py-[10px] rounded-lg text-sm font-semibold no-underline">Войти</Link>
              <Link href="register" className="btn-primary  flex-1 text-center py-[10px] rounded-lg text-sm font-semibold no-underline">Регистрация</Link>
            </div>
          </div>
        </div>
      )}

      {/* ─── HERO ─── */}
      <section
        className="flex flex-col items-center justify-center text-center relative overflow-hidden px-5 md:px-10"
        style={{ minHeight: "92vh", paddingTop: 80, paddingBottom: 60 }}
      >
        {/* Radial glow */}
        <div
          className="absolute -top-[200px] left-1/2 -translate-x-1/2 w-[900px] h-[600px] pointer-events-none"
          style={{ background: "radial-gradient(ellipse, rgba(240,90,26,.18) 0%, transparent 70%)" }}
        />

        <Reveal>
          <div
            className="inline-flex items-center gap-2 px-[14px] py-[6px] rounded-full border text-[12px] font-bold uppercase tracking-[0.5px] mb-7"
            style={{ borderColor: "rgba(240,90,26,.35)", backgroundColor: "rgba(240,90,26,.08)", color: "var(--orange)" }}
          >
            <span className="blink text-[8px]">●</span>
            Продукт для автоматизации бизнеса
          </div>
        </Reveal>

        <Reveal delay={100}>
          <h1
            className="font-black leading-[1.05] tracking-[-2px] max-w-[900px] mb-6"
            style={{ fontSize: "clamp(36px, 6vw, 72px)" }}
          >
            Контроль задач —<br />без хаоса и{" "}
            <em className="not-italic" style={{ color: "var(--orange)" }}>потерь</em>
          </h1>
        </Reveal>

        <Reveal delay={200}>
          <p className="text-lg max-w-[560px] mb-11 leading-[1.7]" style={{ color: "var(--muted)" }}>
            Ставьте, распределяйте и контролируйте внутренние задачи команды в едином пространстве.
            Прозрачность, ответственность, результат.
          </p>
        </Reveal>

        <Reveal delay={300}>
          <div className="flex gap-[14px] mb-[72px]">
            <Link
              href="/register"
              className="w-60 justify-center btn-primary inline-flex items-center gap-2 rounded-lg font-semibold no-underline"
              style={{ fontSize: 15, padding: "13px 28px" }}
            >
              Регистрация →
            </Link>
          </div>
        </Reveal>

        <Reveal delay={400} className="w-full flex justify-center">
          <Image src={Dashboard} width={900} alt="Dashboard" className="max-w-full h-auto" />
        </Reveal>
      </section>

      {/* ─── PARTNERS ─── */}
      <Reveal>
        <div className="text-center py-[60px] px-5 md:px-[60px]">
          <p className="text-[13px] mb-8" style={{ color: "var(--muted)" }}>Нам доверяют компании</p>
          <div className="flex items-center justify-center gap-4 md:gap-12 flex-wrap">
            {["РосМедиа Альянс", "LunarWeb", "Artifica", "ГБПОУ 26 КАДР", "Алексей Александрович"].map((name) => (
              <div
                key={name}
                className="px-4 md:px-7 py-[14px] rounded-[10px] border text-[13px] font-bold tracking-[0.5px]"
                style={{ backgroundColor: "var(--card)", borderColor: "var(--border)", color: "var(--muted)" }}
              >
                {name}
              </div>
            ))}
          </div>
        </div>
      </Reveal>

      {/* Divider */}
      <div className="h-px mx-5 md:mx-[60px]" style={{ backgroundColor: "var(--border)" }} />

      {/* ─── STATS ─── */}
      <section className="px-5 md:px-[60px] py-[60px] md:py-[80px]">
        <Reveal>
          <div
            className="grid grid-cols-2 lg:grid-cols-4 gap-[1px] rounded-2xl overflow-hidden"
            style={{ background: "var(--border)" }}
          >
            {[
              { num: "500+", label: "Активных пользователей" },
              { num: "12k+", label: "Задач закрыто" },
              { num: "40%",  label: "Рост эффективности команды" },
              { num: "3+",   label: "Дней на рынке" },
            ].map(({ num, label }) => (
              <div key={label} className="px-6 md:px-8 py-8 md:py-9" style={{ backgroundColor: "var(--bg2)" }}>
                <div
                  className="text-[36px] md:text-[48px] font-black leading-[1] mb-[6px] tracking-[-2px]"
                  style={{ color: "var(--orange)" }}
                >
                  {num}
                </div>
                <div className="text-sm" style={{ color: "var(--muted)" }}>{label}</div>
              </div>
            ))}
          </div>
        </Reveal>
      </section>

      {/* ─── FEATURES ─── */}
      <section id="features" className="px-5 md:px-[60px] py-[80px] md:py-[100px]" style={{ backgroundColor: "var(--bg2)" }}>
        <Reveal>
          <SectionLabel>Возможности</SectionLabel>
          <h2 className="font-extrabold leading-[1.1] tracking-[-1.5px] mb-4" style={{ fontSize: "clamp(28px, 4vw, 48px)" }}>
            Всё что нужно команде —<br />
            <em className="not-italic" style={{ color: "var(--orange)" }}>в одном месте</em>
          </h2>
          <p className="text-base max-w-[520px]" style={{ color: "var(--muted)" }}>
            Не теряйте задачи, не путайте ответственных. Работайте системно с первого дня.
          </p>
        </Reveal>

        <div
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 mt-[60px] rounded-2xl overflow-hidden"
          style={{ gap: 1, background: "var(--border)" }}
        >
          {features.map(({ icon, title, desc }, i) => (
            <Reveal key={title} delay={i * 80}>
              <div className="feature-card p-[40px_36px] h-full">
                <div
                  className="w-12 h-12 rounded-xl flex items-center justify-center text-[22px] mb-5 border"
                  style={{ backgroundColor: "rgba(240,90,26,.12)", borderColor: "rgba(240,90,26,.25)" }}
                >
                  {icon}
                </div>
                <div className="text-[17px] font-bold mb-[10px]">{title}</div>
                <div className="text-sm leading-[1.7]" style={{ color: "var(--muted)" }}>{desc}</div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ─── HOW IT WORKS ─── */}
      <section id="how-it-works" className="px-5 md:px-[60px] py-[80px] md:py-[100px]">
        <Reveal>
          <SectionLabel>Как работает</SectionLabel>
          <h2 className="font-extrabold leading-[1.1] tracking-[-1.5px] mb-4" style={{ fontSize: "clamp(28px, 4vw, 48px)" }}>
            Старт за <em className="not-italic" style={{ color: "var(--orange)" }}>4 шага</em>
          </h2>
        </Reveal>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mt-[60px]">
          {steps.map(({ num, title, desc }, i) => (
            <Reveal key={num} delay={i * 100}>
              <div
                className="step-card border rounded-[14px] p-[32px_28px] h-full"
                style={{ backgroundColor: "var(--card)", borderColor: "var(--border)" }}
              >
                <div
                  className="text-[48px] font-black leading-[1] mb-4 tracking-[-2px]"
                  style={{ color: "rgb(240,90,26)" }}
                >
                  {num}
                </div>
                <div className="text-base font-bold mb-2">{title}</div>
                <div className="text-[13px]" style={{ color: "var(--muted)" }}>{desc}</div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Divider */}
      <div className="h-px mx-5 md:mx-[60px]" style={{ backgroundColor: "var(--border)" }} />

      {/* ─── TEAM ─── */}
      <section id="team" className="px-5 md:px-[60px] py-[80px] md:py-[100px]">
        <Reveal>
          <SectionLabel>Кто мы</SectionLabel>
          <h2 className="font-extrabold leading-[1.1] tracking-[-1.5px] mb-4" style={{ fontSize: "clamp(28px, 4vw, 48px)" }}>
            Команда, которая <em className="not-italic" style={{ color: "var(--orange)" }}>понимает</em><br />боль бизнеса
          </h2>
          <p className="text-base max-w-[520px]" style={{ color: "var(--muted)" }}>
            Мы понимаем головную боль компаний, поэтому создали удобный интерфейс для управления проектами.
          </p>
        </Reveal>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-12">
          {team.map(({ emoji, bg, name, role, bio }, i) => (
            <Reveal key={name} delay={i * 100}>
              <div
                className="team-card border rounded-[14px] p-8 h-full"
                style={{ backgroundColor: "var(--card)", borderColor: "var(--border)" }}
              >
                <div
                  className="w-14 h-14 rounded-full flex items-center justify-center text-[22px] mb-5 border-2"
                  style={{ background: bg, borderColor: "var(--border)" }}
                >
                  {emoji}
                </div>
                <div className="text-lg font-bold mb-[6px]">{name}</div>
                <div className="text-[13px] font-semibold mb-[14px]" style={{ color: "var(--orange)" }}>{role}</div>
                <div className="text-[13px] leading-[1.7]" style={{ color: "var(--muted)" }}>{bio}</div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ─── TESTIMONIALS ─── */}
      <section id="reviews" className="px-5 md:px-[60px] py-[80px] md:py-[100px]" style={{ backgroundColor: "var(--bg2)" }}>
        <Reveal>
          <SectionLabel>Отзывы</SectionLabel>
          <h2 className="font-extrabold leading-[1.1] tracking-[-1.5px] mb-4" style={{ fontSize: "clamp(28px, 4vw, 48px)" }}>
            Что говорят <em className="not-italic" style={{ color: "var(--orange)" }}>клиенты</em>
          </h2>
        </Reveal>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-12">
          {testimonials.map(({ text, author, company, avColor, letter }, i) => (
            <Reveal key={author} delay={i * 120}>
              <div
                className="border rounded-[14px] p-8 h-full"
                style={{ backgroundColor: "var(--card)", borderColor: "var(--border)" }}
              >
                <div className="text-[32px] leading-[0.8] mb-2" style={{ color: "var(--orange)" }}>&ldquo;</div>
                <p className="text-[15px] leading-[1.75] mb-6">{text}</p>
                <div className="flex items-center gap-3">
                  <div
                    className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold shrink-0"
                    style={{ background: avColor }}
                  >
                    {letter}
                  </div>
                  <div>
                    <div className="text-sm font-bold">{author}</div>
                    <div className="text-xs" style={{ color: "var(--muted)" }}>{company}</div>
                  </div>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ─── CTA ─── */}
      <section
        className="grid grid-cols-1 lg:grid-cols-2 gap-[60px] items-center border-t border-b px-5 md:px-[60px] py-[80px] md:py-[100px]"
        style={{
          background: "linear-gradient(135deg, rgba(240,90,26,.12) 0%, rgba(240,90,26,.04) 100%)",
          borderColor: "var(--border)",
        }}
      >
        <Reveal>
          <div>
            <SectionLabel>Готовы начать?</SectionLabel>
            <h2 className="font-extrabold leading-[1.1] tracking-[-1.5px] mb-4" style={{ fontSize: "clamp(28px, 4vw, 48px)" }}>
              Наведите порядок в задачах{" "}
              <em className="not-italic" style={{ color: "var(--orange)" }}>уже сегодня</em>
            </h2>
            <p className="text-base leading-[1.7] mb-9" style={{ color: "var(--muted)" }}>
              Создайте аккаунт и начните управлять задачами команды уже сегодня. Запуск за 2 минуты.
            </p>
            <div className="flex gap-[14px] flex-wrap">
              <Link
                href="/register"
                className="btn-primary inline-flex items-center gap-2 rounded-lg font-semibold no-underline"
                style={{ fontSize: 15, padding: "14px 30px" }}
              >
                Зарегистрироваться →
              </Link>
            </div>
          </div>
        </Reveal>

        {/* Analytics mockup */}
        <Reveal delay={150}>
          <div
            className="flex items-center justify-center border rounded-[14px] relative overflow-hidden"
            style={{ minHeight: 320, backgroundColor: "var(--bg3)", borderColor: "var(--border)" }}
          >
            <div className="w-[90%] p-6">
              <div className="text-[12px] font-bold uppercase tracking-[1px] mb-4" style={{ color: "var(--muted)" }}>
                Аналитика — Апрель 2026
              </div>
              <div className="grid grid-cols-2 gap-3 mb-4">
                {[
                  { value: "87%", label: "Задач в срок",      color: "var(--orange)" },
                  { value: "42",  label: "Закрыто за неделю", color: "#60c890" },
                ].map(({ value, label, color }) => (
                  <div key={label} className="border rounded-lg p-4" style={{ backgroundColor: "var(--card)", borderColor: "var(--border)" }}>
                    <div className="text-[24px] font-black" style={{ color }}>{value}</div>
                    <div className="text-[11px]" style={{ color: "var(--muted)" }}>{label}</div>
                  </div>
                ))}
              </div>
              <div className="border rounded-lg p-4" style={{ backgroundColor: "var(--card)", borderColor: "var(--border)" }}>
                <div className="text-[11px] mb-[10px]" style={{ color: "var(--muted)" }}>Выполнение по отделам</div>
                {[
                  { dept: "Маркетинг",  pct: 92, color: "var(--orange)" },
                  { dept: "Разработка", pct: 78, color: "#80b0ff" },
                  { dept: "HR",         pct: 95, color: "#60c890" },
                ].map(({ dept, pct, color }) => (
                  <div key={dept} className="mb-2 last:mb-0">
                    <div className="flex justify-between text-[11px] mb-1" style={{ color: "var(--muted)" }}>
                      <span>{dept}</span><span>{pct}%</span>
                    </div>
                    <div className="h-[6px] rounded-full overflow-hidden" style={{ backgroundColor: "var(--border)" }}>
                      <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: color }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      {/* ─── FOOTER ─── */}
      <footer
        className="border-t px-5 md:px-[60px] pt-[60px] pb-10"
        style={{ backgroundColor: "var(--bg2)", borderColor: "var(--border)" }}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr] gap-8 lg:gap-12 mb-12">
          <div>
            <div className="text-[22px] font-black tracking-tight">
              Task<span style={{ color: "var(--orange)" }}>Flow</span>
            </div>
            <p className="text-[13px] leading-[1.7] mt-3 max-w-[260px]" style={{ color: "var(--muted)" }}>
              Платформа для управления внутренними задачами сотрудников. Прозрачность, ответственность, результат.
            </p>
          </div>

          {/* ── Компания ── */}
          <div>
            <div className="text-[12px] font-bold uppercase tracking-[0.5px] mb-4" style={{ color: "var(--muted)" }}>Компания</div>
            <a href="#features"     className="footer-link block text-[13px] no-underline mb-[10px]">Возможности</a>
            <a href="#how-it-works" className="footer-link block text-[13px] no-underline mb-[10px]">Как работает</a>
            <a href="#team"         className="footer-link block text-[13px] no-underline mb-[10px]">Команда</a>
            <a href="#reviews"      className="footer-link block text-[13px] no-underline mb-[10px]">Отзывы</a>
          </div>

          {/* ── Контакты ── */}
          <FooterContacts />
        </div>

        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-t pt-6" style={{ borderColor: "var(--border)" }}>
          <span className="text-[12px]" style={{ color: "var(--muted)" }}>
            © 2026 TaskFlow. Все права защищены. ·{" "}
            <a href="#" className="no-underline" style={{ color: "var(--muted)" }}>Политика конфиденциальности</a>
          </span>
        </div>
      </footer>
    </div>
  );
}
