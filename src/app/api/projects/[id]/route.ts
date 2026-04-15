import { NextRequest, NextResponse } from "next/server";
import { deleteProject } from "@/server/db/database";
import { getSessionFromRequest } from "@/server/auth/session";

/* ─── DELETE — remove project and its tasks ─── */
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Не авторизован" }, { status: 401 });

  const { id } = await params;
  const success = deleteProject(id, session.userId);

  if (!success) {
    return NextResponse.json({ error: "Проект не найден" }, { status: 404 });
  }

  return NextResponse.json({ success: true });
}
