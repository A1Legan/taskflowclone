import { NextRequest, NextResponse } from "next/server";
import { getProjectsByUser, createProject } from "@/server/db/database";
import { getSessionFromRequest } from "@/server/auth/session";

/* ─── GET — list user's projects ─── */
export async function GET(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) return NextResponse.json({ error: "Не авторизован" }, { status: 401 });

    const projects = getProjectsByUser(session.userId);
    return NextResponse.json({ projects });
  } catch (err) {
    console.error("[GET /api/projects]", err);
    return NextResponse.json({ error: "Внутренняя ошибка сервера: " + String(err) }, { status: 500 });
  }
}

/* ─── POST — create project ─── */
export async function POST(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) return NextResponse.json({ error: "Не авторизован" }, { status: 401 });

    let body: { name?: string; color?: string };
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Неверный формат запроса" }, { status: 400 });
    }

    const { name, color } = body;

    if (!name?.trim()) {
      return NextResponse.json({ error: "Название проекта обязательно" }, { status: 400 });
    }

    const project = createProject({
      userId: session.userId,
      name: name.trim(),
      color: color || "#4285F4",
    });

    return NextResponse.json({ project }, { status: 201 });
  } catch (err) {
    console.error("[POST /api/projects]", err);
    return NextResponse.json({ error: "Внутренняя ошибка сервера: " + String(err) }, { status: 500 });
  }
}
