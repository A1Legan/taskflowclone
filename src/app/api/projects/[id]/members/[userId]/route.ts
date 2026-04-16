import { NextRequest, NextResponse } from "next/server";
import {
  getProjectById, getMemberByUser, removeProjectMember, updateMemberRole,
  getUserById, getRoleById, createNotification,
} from "@/server/db/database";
import { getSessionFromRequest } from "@/server/auth/session";

interface Ctx { params: Promise<{ id: string; userId: string }> }

function canManage(session: { userId: string }, projectId: string, project: { userId: string }) {
  if (project.userId === session.userId) return true;
  const actorMember = getMemberByUser(projectId, session.userId);
  if (!actorMember?.roleId) return false;
  const role = getRoleById(actorMember.roleId);
  return role?.permissions.manageEmployeeRoles ?? false;
}

/* PATCH — change member's role */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const session = getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Не авторизован" }, { status: 401 });
  const { id: projectId, userId } = await params;
  const project = getProjectById(projectId);
  if (!project) return NextResponse.json({ error: "Проект не найден" }, { status: 404 });
  if (!canManage(session, projectId, project)) return NextResponse.json({ error: "Нет прав" }, { status: 403 });

  const { roleId } = await req.json();
  const member = updateMemberRole(projectId, userId, roleId ?? null);
  if (!member) return NextResponse.json({ error: "Сотрудник не найден" }, { status: 404 });

  const actor = getUserById(session.userId);
  const role  = member.roleId ? getRoleById(member.roleId) : null;
  if (role) {
    createNotification({
      userId,
      type: "role_assigned",
      title: "Вам назначена роль",
      message: `${actor?.name ?? "Пользователь"} назначил вам роль «${role.name}» в проекте «${project.name}»`,
      read: false,
      projectId,
    });
  }
  return NextResponse.json({ member });
}

/* DELETE — remove member from project */
export async function DELETE(req: NextRequest, { params }: Ctx) {
  const session = getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Не авторизован" }, { status: 401 });
  const { id: projectId, userId } = await params;
  const project = getProjectById(projectId);
  if (!project) return NextResponse.json({ error: "Проект не найден" }, { status: 404 });
  if (!canManage(session, projectId, project)) return NextResponse.json({ error: "Нет прав" }, { status: 403 });

  const success = removeProjectMember(projectId, userId);
  if (!success) return NextResponse.json({ error: "Сотрудник не найден" }, { status: 404 });
  return NextResponse.json({ success: true });
}
