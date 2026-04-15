import { NextRequest, NextResponse } from "next/server";
import { joinTask, leaveTask } from "@/server/db/database";
import { getSessionFromRequest } from "@/server/auth/session";

/* ─── POST — join a task (add current user to participants) ─── */
export async function POST(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) return NextResponse.json({ error: "Не авторизован" }, { status: 401 });

    const { taskId } = await req.json();
    if (!taskId) return NextResponse.json({ error: "taskId обязателен" }, { status: 400 });

    const result = joinTask(taskId, session.userId);
    if (result === null) return NextResponse.json({ error: "Задача не найдена" }, { status: 404 });
    if (result === "full") return NextResponse.json({ error: "Задача уже заполнена" }, { status: 409 });

    return NextResponse.json({ task: result });
  } catch (err) {
    console.error("[POST /api/tasks/join]", err);
    return NextResponse.json({ error: "Внутренняя ошибка сервера" }, { status: 500 });
  }
}

/* ─── DELETE — leave a task (remove current user from participants) ─── */
export async function DELETE(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) return NextResponse.json({ error: "Не авторизован" }, { status: 401 });

    const { taskId } = await req.json();
    if (!taskId) return NextResponse.json({ error: "taskId обязателен" }, { status: 400 });

    const task = leaveTask(taskId, session.userId);
    if (!task) return NextResponse.json({ error: "Задача не найдена" }, { status: 404 });

    return NextResponse.json({ task });
  } catch (err) {
    console.error("[DELETE /api/tasks/join]", err);
    return NextResponse.json({ error: "Внутренняя ошибка сервера" }, { status: 500 });
  }
}
