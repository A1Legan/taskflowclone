import { NextRequest, NextResponse } from "next/server";
import {
  getTasksByProject,
  createTask,
  updateTask,
  deleteTask,
} from "@/server/db/database";
import { getSessionFromRequest } from "@/server/auth/session";

/* ─── GET — list tasks for a project ─── */
export async function GET(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Не авторизован" }, { status: 401 });

  const projectId = req.nextUrl.searchParams.get("projectId");
  if (!projectId) return NextResponse.json({ error: "projectId обязателен" }, { status: 400 });

  const tasks = getTasksByProject(projectId);
  return NextResponse.json({ tasks });
}

/* ─── POST — create task ─── */
export async function POST(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Не авторизован" }, { status: 401 });

  const body = await req.json();
  const {
    title, description, complexity, deadline, urgentDate,
    projectId, items, maxParticipants, participants,
  } = body;

  if (!title?.trim()) {
    return NextResponse.json({ error: "Название задачи обязательно" }, { status: 400 });
  }
  if (!projectId) {
    return NextResponse.json({ error: "projectId обязателен" }, { status: 400 });
  }

  const task = createTask({
    userId: session.userId,
    projectId,
    title: title.trim(),
    description: description?.trim() || "",
    complexity: complexity || "medium",
    status: "todo",
    deadline: deadline || null,
    urgentDate: urgentDate || null,
    items: Array.isArray(items) ? items : [],
    maxParticipants: typeof maxParticipants === "number" ? maxParticipants : 1,
    participants: Array.isArray(participants) ? participants : [],
  });

  return NextResponse.json({ task }, { status: 201 });
}

/* ─── PATCH — update task ─── */
export async function PATCH(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Не авторизован" }, { status: 401 });

  const { id, ...updates } = await req.json();
  if (!id) return NextResponse.json({ error: "ID задачи обязателен" }, { status: 400 });

  const task = updateTask(id, session.userId, updates);
  if (!task) return NextResponse.json({ error: "Задача не найдена" }, { status: 404 });

  return NextResponse.json({ task });
}

/* ─── DELETE — delete task ─── */
export async function DELETE(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Не авторизован" }, { status: 401 });

  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "ID задачи обязателен" }, { status: 400 });

  const success = deleteTask(id, session.userId);
  if (!success) return NextResponse.json({ error: "Задача не найдена" }, { status: 404 });

  return NextResponse.json({ success: true });
}
