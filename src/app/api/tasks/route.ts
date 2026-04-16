import { NextRequest, NextResponse } from "next/server";
import {
  getTasksByProject, createTask, updateTask, deleteTask,
  getUserById, getTaskById, notifyProjectMembers,
} from "@/server/db/database";
import { getSessionFromRequest } from "@/server/auth/session";

/* GET — list tasks for a project */
export async function GET(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Не авторизован" }, { status: 401 });
  const projectId = req.nextUrl.searchParams.get("projectId");
  if (!projectId) return NextResponse.json({ error: "projectId обязателен" }, { status: 400 });
  return NextResponse.json({ tasks: getTasksByProject(projectId) });
}

/* POST — create task */
export async function POST(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Не авторизован" }, { status: 401 });

  const body = await req.json();
  const { title, description, complexity, deadline, urgentDate,
          projectId, items, maxParticipants, participants } = body;

  if (!title?.trim()) return NextResponse.json({ error: "Название задачи обязательно" }, { status: 400 });
  if (!projectId)     return NextResponse.json({ error: "projectId обязателен" }, { status: 400 });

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

  const actor = getUserById(session.userId);
  notifyProjectMembers(projectId, session.userId, {
    type: "task_created",
    title: "Новая задача",
    message: `${actor?.name ?? "Пользователь"} создал задачу «${task.title}»`,
    taskId: task.id,
  });

  return NextResponse.json({ task }, { status: 201 });
}

/* PATCH — update task */
export async function PATCH(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Не авторизован" }, { status: 401 });

  const { id, ...updates } = await req.json();
  if (!id) return NextResponse.json({ error: "ID задачи обязателен" }, { status: 400 });

  const before = getTaskById(id);
  const task = updateTask(id, session.userId, updates);
  if (!task) return NextResponse.json({ error: "Задача не найдена" }, { status: 404 });

  // Only notify for meaningful edits (not just status moves)
  const isStatusOnly = Object.keys(updates).length === 1 && "status" in updates;
  if (!isStatusOnly && before) {
    const actor = getUserById(session.userId);
    notifyProjectMembers(task.projectId, session.userId, {
      type: "task_updated",
      title: "Задача обновлена",
      message: `${actor?.name ?? "Пользователь"} изменил задачу «${task.title}»`,
      taskId: task.id,
    });
  }

  return NextResponse.json({ task });
}

/* DELETE — delete task */
export async function DELETE(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Не авторизован" }, { status: 401 });

  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "ID задачи обязателен" }, { status: 400 });

  const task = getTaskById(id);
  const success = deleteTask(id, session.userId);
  if (!success) return NextResponse.json({ error: "Задача не найдена" }, { status: 404 });

  if (task) {
    const actor = getUserById(session.userId);
    notifyProjectMembers(task.projectId, session.userId, {
      type: "task_deleted",
      title: "Задача удалена",
      message: `${actor?.name ?? "Пользователь"} удалил задачу «${task.title}»`,
    });
  }

  return NextResponse.json({ success: true });
}
