"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface Props {
  token: string;
  project: { id: string; name: string; color: string };
  inviterName: string;
  roleName: string | null;
  userId: string;
}

export default function InviteClient({ token, project, inviterName, roleName, userId }: Props) {
  const router  = useRouter();
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState("");

  const accept = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/invitations/${token}/accept`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Ошибка"); return; }
      router.push(`/dashboard/${userId}/project/${project.id}`);
    } catch {
      setError("Ошибка сети");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4" style={{ backgroundColor: "var(--bg)" }}>
      <div className="w-full max-w-md rounded-2xl border p-8 text-center"
        style={{ backgroundColor: "var(--bg2)", borderColor: "var(--border)" }}>
        {/* Project color badge */}
        <div className="w-16 h-16 rounded-2xl mx-auto mb-5 flex items-center justify-center text-2xl font-black"
          style={{ backgroundColor: project.color + "25", border: `2px solid ${project.color}`, color: project.color }}>
          {project.name[0]?.toUpperCase()}
        </div>
        <h1 className="text-2xl font-bold mb-2">Приглашение в проект</h1>
        <p className="text-sm mb-1" style={{ color: "var(--muted)" }}>
          <strong style={{ color: "var(--text)" }}>{inviterName}</strong> приглашает вас в проект
        </p>
        <p className="text-xl font-bold mb-2" style={{ color: project.color }}>«{project.name}»</p>
        {roleName && (
          <div className="inline-block px-3 py-1 rounded-full text-sm font-semibold mb-4"
            style={{ backgroundColor: "rgba(240,90,26,0.15)", color: "var(--orange)" }}>
            Должность: {roleName}
          </div>
        )}

        {error && (
          <div className="text-sm px-3 py-2 rounded-xl mb-4" style={{ backgroundColor: "rgba(255,80,80,0.1)", color: "#ff8080" }}>
            {error}
          </div>
        )}

        <div className="flex flex-col gap-3 mt-6">
          <button onClick={accept} disabled={loading}
            className="btn-primary py-3 rounded-xl font-semibold text-sm"
            style={{ opacity: loading ? 0.7 : 1 }}>
            {loading ? "Принятие..." : "Принять приглашение"}
          </button>
          <a href={`/dashboard/${userId}`}
            className="btn-outline py-3 rounded-xl font-semibold text-sm no-underline block">
            Отклонить
          </a>
        </div>
      </div>
    </div>
  );
}
