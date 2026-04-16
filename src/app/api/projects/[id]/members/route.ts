import { NextRequest, NextResponse } from "next/server";
import {
  getProjectById, getProjectMembers, addProjectMember,
  getUserById, getRoleById, createNotification, getAllUsers,
} from "@/server/db/database";
import { getSessionFromRequest } from "@/server/auth/session";

interface Ctx { params: Promise<{ id: string }> }

/* GET — list members with user info and role */
export async function GET(req: NextRequest, { params }: Ctx) {
  const session = getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Не авторизован" }, { status: 401 });
  const { id: projectId } = await params;
  const project = getProjectById(projectId);
  if (!project) return NextResponse.json({ error: "Проект не найден" }, { status: 404 });

  const members  = getProjectMembers(projectId);
  const allUsers = getAllUsers();
  const enriched = members.map((m) => ({
    ...m,
    user: allUsers.find((u) => u.id === m.userId) ?? { id: m.userId, name: "Неизвестно", email: "" },
    role: m.roleId ? getRoleById(m.roleId) ?? null : null,
  }));
  return NextResponse.json({ members: enriched, owner: getUserById(project.userId) ?? null });
}

/* POST — add member directly (by userId) and notify them */
export async function POST(req: NextRequest, { params }: Ctx) {
  const session = getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Не авторизован" }, { status: 401 });
  const { id: projectId } = await params;
  const project = getProjectById(projectId);
  if (!project) return NextResponse.json({ error: "Проект не найден" }, { status: 404 });

  // Only owner or member with manageEmployeeRoles can add
  const isOwner = project.userId === session.userId;
  if (!isOwner) return NextResponse.json({ error: "Нет прав" }, { status: 403 });

  const { userId, roleId } = await req.json();
  if (!userId) return NextResponse.json({ error: "userId обязателен" }, { status: 400 });

  const target = getUserById(userId);
  if (!target) return NextResponse.json({ error: "Пользователь не найден" }, { status: 404 });

  const result = addProjectMember({ projectId, userId, roleId: roleId || null, invitedBy: session.userId });
  if (result === "already_member") return NextResponse.json({ error: "Уже участник" }, { status: 409 });

  const inviter = getUserById(session.userId);
  const role    = roleId ? getRoleById(roleId) : null;
  createNotification({
    userId,
    type: "project_invitation",
    title: "Вас добавили в проект",
    message: `${inviter?.name ?? "Пользователь"} добавил вас в проект «${project.name}»${role ? ` с ролью «${role.name}»` : ""}`,
    read: false,
    projectId,
  });

  return NextResponse.json({ member: result }, { status: 201 });
}
