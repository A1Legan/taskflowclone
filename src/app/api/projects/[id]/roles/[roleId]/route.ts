import { NextRequest, NextResponse } from "next/server";
import {
  getProjectById, updateRole, deleteRole, getMemberByUser, getRoleById,
} from "@/server/db/database";
import { getSessionFromRequest } from "@/server/auth/session";

interface Ctx { params: Promise<{ id: string; roleId: string }> }

function canManage(session: { userId: string }, projectId: string, project: { userId: string }) {
  if (project.userId === session.userId) return true;
  const m = getMemberByUser(projectId, session.userId);
  if (!m?.roleId) return false;
  const r = getRoleById(m.roleId);
  return r?.permissions.manageEmployeeRoles ?? false;
}

/* PATCH — update role */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const session = getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Не авторизован" }, { status: 401 });
  const { id: projectId, roleId } = await params;
  const project = getProjectById(projectId);
  if (!project) return NextResponse.json({ error: "Проект не найден" }, { status: 404 });
  if (!canManage(session, projectId, project)) return NextResponse.json({ error: "Нет прав" }, { status: 403 });

  const { name, description, permissions } = await req.json();
  if (description && description.length > 200) return NextResponse.json({ error: "Описание до 200 символов" }, { status: 400 });

  const role = updateRole(roleId, projectId, {
    ...(name ? { name: name.trim() } : {}),
    ...(description !== undefined ? { description: description.trim() } : {}),
    ...(permissions ? { permissions } : {}),
  });
  if (!role) return NextResponse.json({ error: "Роль не найдена" }, { status: 404 });
  return NextResponse.json({ role });
}

/* DELETE — delete role */
export async function DELETE(req: NextRequest, { params }: Ctx) {
  const session = getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Не авторизован" }, { status: 401 });
  const { id: projectId, roleId } = await params;
  const project = getProjectById(projectId);
  if (!project) return NextResponse.json({ error: "Проект не найден" }, { status: 404 });
  if (!canManage(session, projectId, project)) return NextResponse.json({ error: "Нет прав" }, { status: 403 });

  const success = deleteRole(roleId, projectId);
  if (!success) return NextResponse.json({ error: "Роль не найдена" }, { status: 404 });
  return NextResponse.json({ success: true });
}
