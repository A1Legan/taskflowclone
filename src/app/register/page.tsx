"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Suspense } from "react";

/* ─── Left decorative panel ─── */
function AuthDecoration() {
  return (
    <div
      className="hidden lg:flex flex-1 relative overflow-hidden items-center justify-center"
      style={{ backgroundColor: "var(--bg2)" }}
    >
      <div
        className="absolute inset-0 pointer-events-none"
        style={{ background: "radial-gradient(ellipse at 45% 45%, rgba(240,90,26,0.28) 0%, transparent 65%)" }}
      />
      <svg className="absolute inset-0 w-full h-full" viewBox="0 0 560 800" preserveAspectRatio="xMidYMid slice" aria-hidden>
        <circle cx="260" cy="260" r="200" fill="none" stroke="rgba(240,90,26,0.12)" strokeWidth="1" />
        <circle cx="260" cy="260" r="160" fill="rgba(240,90,26,0.06)" />
        {[200, 220, 240, 260, 280, 300, 320].map((y) => (
          <line key={y} x1="60" y1={y} x2="460" y2={y} stroke="rgba(240,90,26,0.07)" strokeWidth="1" />
        ))}
        <rect x="390" y="80" width="80" height="80" rx="14" fill="rgba(240,90,26,0.1)" stroke="rgba(240,90,26,0.3)" strokeWidth="1" />
        <circle cx="90"  cy="600" r="55" fill="rgba(80,140,255,0.07)"  stroke="rgba(80,140,255,0.18)"  strokeWidth="1" />
        <circle cx="320" cy="680" r="40" fill="rgba(60,200,120,0.06)"  stroke="rgba(60,200,120,0.14)"  strokeWidth="1" />
        <circle cx="490" cy="430" r="30" fill="rgba(255,200,80,0.08)"  stroke="rgba(255,200,80,0.2)"   strokeWidth="1" />
        <circle cx="420" cy="190" r="7"  fill="rgba(240,90,26,0.35)" />
        <circle cx="140" cy="440" r="5"  fill="rgba(255,200,80,0.4)" />
        <circle cx="460" cy="340" r="4"  fill="rgba(80,140,255,0.4)" />
        <circle cx="80"  cy="200" r="6"  fill="rgba(60,200,120,0.3)" />
        <rect x="60" y="340" width="30" height="30" rx="6" fill="none" stroke="rgba(240,90,26,0.25)" strokeWidth="1.5" />
      </svg>
      <div className="relative z-10 text-center px-12">
        <div className="text-5xl font-black mb-3 tracking-tight">
          Task<span style={{ color: "var(--orange)" }}>Flow</span>
        </div>
        <h2 className="text-2xl font-bold mb-4 leading-tight">Контроль задач —<br />без хаоса</h2>
        <p className="text-base leading-relaxed max-w-xs mx-auto" style={{ color: "var(--muted)" }}>
          Ставьте, распределяйте и контролируйте задачи команды в едином пространстве
        </p>
        <div className="flex gap-10 mt-12 justify-center">
          {[{ n: "500+", l: "Пользователей" }, { n: "12k+", l: "Задач" }, { n: "40%", l: "Эффективнее" }].map(({ n, l }) => (
            <div key={l} className="text-center">
              <div className="text-2xl font-black" style={{ color: "var(--orange)" }}>{n}</div>
              <div className="text-xs" style={{ color: "var(--muted)" }}>{l}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05" />
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
    </svg>
  );
}

function AuthInput({ label, type = "text", value, onChange, placeholder, required }: {
  label: string; type?: string; value: string;
  onChange: (v: string) => void; placeholder?: string; required?: boolean;
}) {
  return (
    <div>
      <label className="block text-sm font-medium mb-[6px]" style={{ color: "var(--muted)" }}>{label}</label>
      <input
        type={type} value={value} onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder} required={required}
        className="w-full px-4 py-3 rounded-lg border text-sm outline-none transition-colors duration-200"
        style={{ backgroundColor: "var(--bg3)", borderColor: "var(--border)", color: "var(--text)" }}
        onFocus={(e) => (e.currentTarget.style.borderColor = "var(--orange)")}
        onBlur={(e)  => (e.currentTarget.style.borderColor = "var(--border)")}
      />
    </div>
  );
}

/* ─── Error messages ─── */
const urlErrorMap: Record<string, string> = {
  google_not_configured:
    "Вход через Google ещё не настроен. Используйте email и пароль.",
  google_denied:   "Вход через Google был отменён.",
  token_exchange:  "Ошибка Google авторизации. Попробуйте снова.",
  server:          "Произошла ошибка. Попробуйте позже.",
};

/* ─── Form (needs useSearchParams → Suspense) ─── */
function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlErr = searchParams.get("error");

  const [form, setForm] = useState({ name: "", email: "", password: "", confirm: "" });
  const [error, setError] = useState(urlErr ? (urlErrorMap[urlErr] ?? "Ошибка.") : "");
  const [loading, setLoading] = useState(false);

  const set = (field: string) => (v: string) => setForm((f) => ({ ...f, [field]: v }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (form.password !== form.confirm) { setError("Пароли не совпадают"); return; }
    if (form.password.length < 6)       { setError("Пароль — минимум 6 символов"); return; }

    setLoading(true);
    try {
      const res  = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: form.name, email: form.email, password: form.password }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Ошибка регистрации"); return; }
      router.push(`/dashboard/${data.userId}`);
    } catch {
      setError("Ошибка сети. Проверьте подключение.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-[400px]">
      {/* Logo */}
      <Link href="/" className="text-xl font-black tracking-tight mb-8">
        Task<span style={{ color: "var(--orange)" }}>Flow</span>
      </Link>

      <h1 className="text-3xl font-bold mb-1">Добро пожаловать!</h1>
      <p className="mb-8 text-sm" style={{ color: "var(--muted)" }}>Введите данные для создания аккаунта</p>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <AuthInput label="Имя" value={form.name} onChange={set("name")} placeholder="Иван Иванов" />
        <AuthInput label="Email" type="email" value={form.email} onChange={set("email")} placeholder="ivan@example.com" required />
        <AuthInput label="Пароль" type="password" value={form.password} onChange={set("password")} placeholder="••••••••" required />
        <AuthInput label="Подтвердите пароль" type="password" value={form.confirm} onChange={set("confirm")} placeholder="••••••••" required />

        {error && (
          <div className="text-sm px-4 py-3 rounded-lg" style={{ backgroundColor: "rgba(255,80,80,0.1)", color: "#ff8080" }}>
            {error}
          </div>
        )}

        <button type="submit" disabled={loading}
          className="btn-primary w-full py-3 rounded-lg font-semibold text-sm mt-1"
          style={{ opacity: loading ? 0.7 : 1 }}>
          {loading ? "Создание аккаунта..." : "Зарегистрироваться"}
        </button>
      </form>

      {/* Divider */}
      <div className="flex items-center gap-4 my-5">
        <div className="flex-1 h-px" style={{ backgroundColor: "var(--border)" }} />
        <span className="text-xs" style={{ color: "var(--muted)" }}>или</span>
        <div className="flex-1 h-px" style={{ backgroundColor: "var(--border)" }} />
      </div>

      {/* Google button */}
      <a href="/api/auth/google"
        className="btn-outline w-full py-3 rounded-lg font-semibold text-sm flex items-center justify-center gap-3 no-underline">
        <GoogleIcon />
        Продолжить с Google
      </a>

      <p className="text-center mt-6 text-sm" style={{ color: "var(--muted)" }}>
        Уже есть аккаунт?{" "}
        <Link href="/login" className="font-semibold no-underline" style={{ color: "var(--orange)" }}>
          Войти
        </Link>
      </p>
    </div>
  );
}

/* ─── Page ─── */
export default function RegisterPage() {
  return (
    <div className="flex h-screen overflow-hidden" style={{ backgroundColor: "var(--bg)" }}>
      <AuthDecoration />
      <div className="flex flex-1 flex-col items-center justify-center px-8 py-10 overflow-y-auto">
        <Suspense fallback={<div style={{ color: "var(--muted)" }}>Загрузка...</div>}>
          <RegisterForm />
        </Suspense>
      </div>
    </div>
  );
}
