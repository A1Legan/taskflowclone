import { NextRequest, NextResponse } from "next/server";
import { updateUser } from "@/server/db/database";
import { getSessionFromRequest } from "@/server/auth/session";

/* PATCH — update current user's name */
export async function PATCH(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Не авторизован" }, { status: 401 });

  const { name } = await req.json();
  if (!name?.trim()) return NextResponse.json({ error: "Имя обязательно" }, { status: 400 });
  if (name.trim().length > 60) return NextResponse.json({ error: "Имя слишком длинное" }, { status: 400 });

  const updated = updateUser(session.userId, { name: name.trim() });
  if (!updated) return NextResponse.json({ error: "Пользователь не найден" }, { status: 404 });

  return NextResponse.json({ user: { id: updated.id, name: updated.name, email: updated.email } });
}
