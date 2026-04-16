import { NextRequest, NextResponse } from "next/server";
import { getTaskById, updateTask, getUserById, createNotification } from "@/server/db/database";
import { getSessionFromRequest } from "@/server/auth/session";

interface Ctx { params: Promise<{ id: string }> }

/* PATCH — accept / submit / decline a task item */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const session = getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Не авторизован" }, { status: 401 });

  const { id: taskId } = await params;
  const { itemId, action } = await req.json();

  if (!itemId || !action) return NextResponse.json({ error: "itemId и action обязательны" }, { status: 400 });
  if (!["accept", "submit", "decline"].includes(action)) return NextResponse.json({ error: "Неверный action" }, { status: 400 });

  const task = getTaskById(taskId);
  if (!task) return NextResponse.json({ error: "Задача не найдена" }, { status: 404 });

  const itemIdx = task.items.findIndex((i) => i.id === itemId);
  if (itemIdx === -1) return NextResponse.json({ error: "Пункт не найден" }, { status: 404 });

  const item = task.items[itemIdx];
  const now = new Date().toISOString();
  const actor = getUserById(session.userId);
  const actorName = actor?.name ?? "Сотрудник";

  let updatedItem = { ...item };
  let notifMessage = "";

  if (action === "accept") {
    if (item.itemStatus === "accepted" || item.itemStatus === "submitted") {
      return NextResponse.json({ error: "Пункт уже принят" }, { status: 409 });
    }
    updatedItem = { ...item, itemStatus: "accepted", acceptedBy: session.userId, acceptedAt: now };
    notifMessage = `${actorName} взял пункт «${item.title || "без названия"}» из задачи «${task.title}»`;
  } else if (action === "submit") {
    if (item.itemStatus !== "accepted" || item.acceptedBy !== session.userId) {
      return NextResponse.json({ error: "Нельзя сдать этот пункт" }, { status: 403 });
    }
    updatedItem = { ...item, itemStatus: "submitted", submittedBy: session.userId, submittedAt: now };
    notifMessage = `${actorName} сдал пункт «${item.title || "без названия"}» из задачи «${task.title}»`;
  } else if (action === "decline") {
    if (item.itemStatus !== "accepted" || item.acceptedBy !== session.userId) {
      return NextResponse.json({ error: "Нельзя отказаться от этого пункта" }, { status: 403 });
    }
    updatedItem = { ...item, itemStatus: "declined", declinedBy: session.userId, declinedAt: now, acceptedBy: undefined, acceptedAt: undefined };
    notifMessage = `${actorName} отказался от пункта «${item.title || "без названия"}» из задачи «${task.title}»`;
  }

  const updatedItems = task.items.map((it, i) => i === itemIdx ? updatedItem : it);
  const updated = updateTask(taskId, session.userId, { items: updatedItems });
  if (!updated) return NextResponse.json({ error: "Ошибка обновления" }, { status: 500 });

  // Notify task creator (if different from actor)
  if (task.userId !== session.userId) {
    createNotification({
      userId: task.userId,
      type: "task_updated",
      title: "Активность по пункту",
      message: notifMessage,
      read: false,
      taskId,
      projectId: task.projectId,
    });
  }

  return NextResponse.json({ item: updatedItem, task: updated });
}
