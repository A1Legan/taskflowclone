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

const MAX_DATE = new Date("2100-12-31T23:59:59.999Z");

function validateDates(
  deadline: string | null | undefined,
  urgentDate: string | null | undefined,
  minDate: Date
): string | null {
  if (deadline) {
    const dl = new Date(deadline);
    if (isNaN(dl.getTime()))   return "Некорректная дата дедлайна";
    if (dl < minDate)          return "Дедлайн не может быть раньше даты создания задачи";
    if (dl > MAX_DATE)         return "Дедлайн не может быть позже 2100 года";
  }
  if (urgentDate) {
    const ud = new Date(urgentDate);
    if (isNaN(ud.getTime()))   return "Некорректная дата «Срочно»";
    if (ud > MAX_DATE)         return "Дата «Срочно» не может быть позже 2100 года";
    if (deadline && ud > new Date(deadline)) return "Дата «Срочно» не может быть позже дедлайна";
  }
  return null;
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

  const dateErr = validateDates(deadline, urgentDate, new Date());
  if (dateErr) return NextResponse.json({ error: dateErr }, { status: 400 });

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
  if (!before) return NextResponse.json({ error: "Задача не найдена" }, { status: 404 });

  if (updates.deadline !== undefined || updates.urgentDate !== undefined) {
    const minDate = new Date(before.createdAt);
    const dateErr = validateDates(
      updates.deadline ?? before.deadline,
      updates.urgentDate ?? before.urgentDate,
      minDate
    );
    if (dateErr) return NextResponse.json({ error: dateErr }, { status: 400 });
  }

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
