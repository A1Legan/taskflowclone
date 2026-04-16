import { NextRequest, NextResponse } from "next/server";
import {
  getProjectById, getRolesByProject, createRole, getMemberByUser, getRoleById,
} from "@/server/db/database";
import { getSessionFromRequest } from "@/server/auth/session";

interface Ctx { params: Promise<{ id: string }> }

function canManage(session: { userId: string }, projectId: string, project: { userId: string }) {
  if (project.userId === session.userId) return true;
  const m = getMemberByUser(projectId, session.userId);
  if (!m?.roleId) return false;
  const r = getRoleById(m.roleId);
  return r?.permissions.manageEmployeeRoles ?? false;
}

/* GET — list project roles */
export async function GET(req: NextRequest, { params }: Ctx) {
  const session = getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Не авторизован" }, { status: 401 });
  const { id: projectId } = await params;
  return NextResponse.json({ roles: getRolesByProject(projectId) });
}

/* POST — create role */
export async function POST(req: NextRequest, { params }: Ctx) {
  const session = getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Не авторизован" }, { status: 401 });
  const { id: projectId } = await params;
  const project = getProjectById(projectId);
  if (!project) return NextResponse.json({ error: "Проект не найден" }, { status: 404 });
  if (!canManage(session, projectId, project)) return NextResponse.json({ error: "Нет прав" }, { status: 403 });

  const { name, description, permissions } = await req.json();
  if (!name?.trim()) return NextResponse.json({ error: "Название обязательно" }, { status: 400 });
  if (description && description.length > 200) return NextResponse.json({ error: "Описание до 200 символов" }, { status: 400 });

  const role = createRole({
    projectId,
    name: name.trim(),
    description: description?.trim() || "",
    permissions: {
      canCreateEditDeleteTasks: permissions?.canCreateEditDeleteTasks ?? true,
      seeOnlyAssignedTasks:     permissions?.seeOnlyAssignedTasks ?? false,
      manageEmployeeRoles:      permissions?.manageEmployeeRoles ?? false,
    },
  });
  return NextResponse.json({ role }, { status: 201 });
}
