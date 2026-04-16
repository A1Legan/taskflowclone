import fs from "fs";
import path from "path";
import crypto from "crypto";

/* ─── Paths ─── */
const DATA_DIR        = path.join(process.cwd(), "src", "server", "db", "data");
const USERS_FILE      = path.join(DATA_DIR, "users.json");
const TASKS_FILE      = path.join(DATA_DIR, "tasks.json");
const PROJECTS_FILE   = path.join(DATA_DIR, "projects.json");
const ROLES_FILE      = path.join(DATA_DIR, "roles.json");
const MEMBERS_FILE    = path.join(DATA_DIR, "members.json");
const NOTIFS_FILE     = path.join(DATA_DIR, "notifications.json");
const INVITES_FILE    = path.join(DATA_DIR, "invitations.json");

/* ─── Types ─── */
export interface User {
  id: string;
  email: string;
  name: string;
  image?: string;
  passwordHash?: string;
  provider: "credentials" | "google";
  createdAt: string;
}

export interface Project {
  id: string;
  userId: string;   // owner
  name: string;
  color: string;
  createdAt: string;
}

export interface Role {
  id: string;
  projectId: string;
  name: string;
  description: string;  // up to 200 chars
  permissions: {
    canCreateEditDeleteTasks: boolean;
    seeOnlyAssignedTasks: boolean;
    manageEmployeeRoles: boolean;
  };
  createdAt: string;
}

export interface ProjectMember {
  id: string;
  projectId: string;
  userId: string;
  roleId: string | null;
  invitedBy: string;   // userId
  joinedAt: string;
}

export interface Notification {
  id: string;
  userId: string;
  type: "task_created" | "task_updated" | "task_deleted" | "project_invitation" | "role_assigned";
  title: string;
  message: string;
  read: boolean;
  projectId?: string;
  taskId?: string;
  invitationToken?: string;
  createdAt: string;
}

export interface Invitation {
  id: string;
  token: string;
  projectId: string;
  invitedBy: string;
  targetUserId?: string;
  roleId?: string;
  status: "pending" | "accepted" | "expired";
  createdAt: string;
  expiresAt: string;
}

export interface TaskItem {
  id: string;
  title: string;
  description: string;
  itemStatus?: "pending" | "accepted" | "submitted" | "declined";
  acceptedBy?: string;   // userId
  acceptedAt?: string;
  submittedBy?: string;  // userId
  submittedAt?: string;
  declinedBy?: string;   // userId
  declinedAt?: string;
}

export interface Task {
  id: string;
  userId: string;
  projectId: string;
  title: string;
  description: string;
  status: "todo" | "in_progress" | "done";
  complexity: "easy" | "medium" | "hard";
  deadline?: string | null;
  urgentDate?: string | null;
  items: TaskItem[];
  maxParticipants: number;
  participants: string[];
  createdAt: string;
}

/* ─── File helpers ─── */
function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function read<T>(file: string): T[] {
  if (!fs.existsSync(file)) return [];
  try { return JSON.parse(fs.readFileSync(file, "utf-8")); }
  catch { return []; }
}

function write<T>(file: string, data: T[]): void {
  ensureDir();
  fs.writeFileSync(file, JSON.stringify(data, null, 2), "utf-8");
}

/* ─── Task migration ─── */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function readTasks(): Task[] {
  const raw = read<any>(TASKS_FILE);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return raw.map((t: any): Task => {
    const complexity: Task["complexity"] = t.complexity ??
      (t.priority === "high" ? "hard" : t.priority === "low" ? "easy" : "medium");
    const migrated = { ...t, complexity };
    if (!migrated.items)                   migrated.items = [];
    if (migrated.urgentDate === undefined) migrated.urgentDate = null;
    if (!migrated.maxParticipants)         migrated.maxParticipants = 1;
    if (!migrated.participants)            migrated.participants = [];
    if (!migrated.description)             migrated.description = "";
    return migrated as Task;
  });
}

/* ─── Password helpers ─── */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const input = crypto.scryptSync(password, salt, 64).toString("hex");
  return crypto.timingSafeEqual(Buffer.from(input), Buffer.from(hash));
}

/* ─── Users ─── */
export function getUsers(): User[] { return read<User>(USERS_FILE); }
export function getUserById(id: string): User | undefined { return getUsers().find((u) => u.id === id); }
export function getUserByEmail(email: string): User | undefined { return getUsers().find((u) => u.email === email); }
export function getAllUsers(): Array<Pick<User, "id" | "name" | "email"> & { image?: string }> {
  return getUsers().map(({ id, name, email, image }) => ({ id, name, email, image }));
}

export function createUser(data: Omit<User, "id" | "createdAt">): User {
  const users = getUsers();
  const user: User = { ...data, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
  users.push(user);
  write(USERS_FILE, users);
  return user;
}

export function upsertGoogleUser(data: { email: string; name: string; image?: string }): User {
  const existing = getUserByEmail(data.email);
  if (existing) {
    const users = getUsers();
    const idx = users.findIndex((u) => u.id === existing.id);
    users[idx] = { ...users[idx], name: data.name, image: data.image };
    write(USERS_FILE, users);
    return users[idx];
  }
  return createUser({ ...data, provider: "google" });
}

export function updateUser(id: string, data: Partial<Pick<User, "name">>): User | null {
  const users = getUsers();
  const idx = users.findIndex((u) => u.id === id);
  if (idx === -1) return null;
  users[idx] = { ...users[idx], ...data };
  write(USERS_FILE, users);
  return users[idx];
}

/* ─── Projects ─── */
export function getProjects(): Project[] { return read<Project>(PROJECTS_FILE); }
export function getProjectsByUser(userId: string): Project[] { return getProjects().filter((p) => p.userId === userId); }
export function getProjectById(id: string): Project | undefined { return getProjects().find((p) => p.id === id); }
/** Projects where userId is a member (not the owner) */
export function getProjectsMemberOf(userId: string): Project[] {
  const memberEntries = read<ProjectMember>(MEMBERS_FILE).filter((m) => m.userId === userId);
  const allProjects   = getProjects();
  return memberEntries
    .map((m) => allProjects.find((p) => p.id === m.projectId))
    .filter((p): p is Project => !!p && p.userId !== userId);
}

export function createProject(data: Omit<Project, "id" | "createdAt">): Project {
  const projects = getProjects();
  const project: Project = { ...data, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
  projects.push(project);
  write(PROJECTS_FILE, projects);
  return project;
}

export function deleteProject(id: string, userId: string): boolean {
  const projects = getProjects();
  const filtered = projects.filter((p) => !(p.id === id && p.userId === userId));
  if (filtered.length === projects.length) return false;
  write(PROJECTS_FILE, filtered);
  write(TASKS_FILE, readTasks().filter((t) => t.projectId !== id));
  write(ROLES_FILE, read<Role>(ROLES_FILE).filter((r) => r.projectId !== id));
  write(MEMBERS_FILE, read<ProjectMember>(MEMBERS_FILE).filter((m) => m.projectId !== id));
  write(INVITES_FILE, read<Invitation>(INVITES_FILE).filter((i) => i.projectId !== id));
  return true;
}

/* ─── Roles ─── */
export function getRolesByProject(projectId: string): Role[] {
  return read<Role>(ROLES_FILE).filter((r) => r.projectId === projectId);
}
export function getRoleById(id: string): Role | undefined {
  return read<Role>(ROLES_FILE).find((r) => r.id === id);
}
export function createRole(data: Omit<Role, "id" | "createdAt">): Role {
  const roles = read<Role>(ROLES_FILE);
  const role: Role = { ...data, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
  roles.push(role);
  write(ROLES_FILE, roles);
  return role;
}
export function updateRole(id: string, projectId: string, data: Partial<Omit<Role, "id" | "projectId" | "createdAt">>): Role | null {
  const roles = read<Role>(ROLES_FILE);
  const idx = roles.findIndex((r) => r.id === id && r.projectId === projectId);
  if (idx === -1) return null;
  roles[idx] = { ...roles[idx], ...data };
  write(ROLES_FILE, roles);
  return roles[idx];
}
export function deleteRole(id: string, projectId: string): boolean {
  const roles = read<Role>(ROLES_FILE);
  const filtered = roles.filter((r) => !(r.id === id && r.projectId === projectId));
  if (filtered.length === roles.length) return false;
  write(ROLES_FILE, filtered);
  // Clear this role from all members
  const members = read<ProjectMember>(MEMBERS_FILE).map((m) =>
    m.roleId === id ? { ...m, roleId: null } : m
  );
  write(MEMBERS_FILE, members);
  return true;
}

/* ─── Project Members ─── */
export function getProjectMembers(projectId: string): ProjectMember[] {
  return read<ProjectMember>(MEMBERS_FILE).filter((m) => m.projectId === projectId);
}
export function getMemberByUser(projectId: string, userId: string): ProjectMember | undefined {
  return read<ProjectMember>(MEMBERS_FILE).find((m) => m.projectId === projectId && m.userId === userId);
}
export function addProjectMember(data: Omit<ProjectMember, "id" | "joinedAt">): ProjectMember | "already_member" {
  const members = read<ProjectMember>(MEMBERS_FILE);
  if (members.find((m) => m.projectId === data.projectId && m.userId === data.userId)) return "already_member";
  const member: ProjectMember = { ...data, id: crypto.randomUUID(), joinedAt: new Date().toISOString() };
  members.push(member);
  write(MEMBERS_FILE, members);
  return member;
}
export function removeProjectMember(projectId: string, userId: string): boolean {
  const members = read<ProjectMember>(MEMBERS_FILE);
  const filtered = members.filter((m) => !(m.projectId === projectId && m.userId === userId));
  if (filtered.length === members.length) return false;
  write(MEMBERS_FILE, filtered);
  return true;
}
export function updateMemberRole(projectId: string, userId: string, roleId: string | null): ProjectMember | null {
  const members = read<ProjectMember>(MEMBERS_FILE);
  const idx = members.findIndex((m) => m.projectId === projectId && m.userId === userId);
  if (idx === -1) return null;
  members[idx] = { ...members[idx], roleId };
  write(MEMBERS_FILE, members);
  return members[idx];
}

/* ─── Notifications ─── */
export function getUserNotifications(userId: string): Notification[] {
  return read<Notification>(NOTIFS_FILE)
    .filter((n) => n.userId === userId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}
export function createNotification(data: Omit<Notification, "id" | "createdAt">): Notification {
  const notifs = read<Notification>(NOTIFS_FILE);
  const notif: Notification = { ...data, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
  notifs.push(notif);
  write(NOTIFS_FILE, notifs);
  return notif;
}
export function markNotificationRead(id: string, userId: string): boolean {
  const notifs = read<Notification>(NOTIFS_FILE);
  const idx = notifs.findIndex((n) => n.id === id && n.userId === userId);
  if (idx === -1) return false;
  notifs[idx] = { ...notifs[idx], read: true };
  write(NOTIFS_FILE, notifs);
  return true;
}
export function markAllNotificationsRead(userId: string): void {
  const notifs = read<Notification>(NOTIFS_FILE).map((n) =>
    n.userId === userId ? { ...n, read: true } : n
  );
  write(NOTIFS_FILE, notifs);
}

/* ─── Invitations ─── */
export function getInvitationByToken(token: string): Invitation | undefined {
  return read<Invitation>(INVITES_FILE).find((i) => i.token === token);
}
export function createInvitation(data: Omit<Invitation, "id" | "token" | "createdAt">): Invitation {
  const invites = read<Invitation>(INVITES_FILE);
  const invitation: Invitation = {
    ...data,
    id: crypto.randomUUID(),
    token: crypto.randomBytes(24).toString("hex"),
    createdAt: new Date().toISOString(),
  };
  invites.push(invitation);
  write(INVITES_FILE, invites);
  return invitation;
}
export function updateInvitationStatus(id: string, status: Invitation["status"]): Invitation | null {
  const invites = read<Invitation>(INVITES_FILE);
  const idx = invites.findIndex((i) => i.id === id);
  if (idx === -1) return null;
  invites[idx] = { ...invites[idx], status };
  write(INVITES_FILE, invites);
  return invites[idx];
}

/* ─── Tasks ─── */
export function getTasksByUser(userId: string): Task[] { return readTasks().filter((t) => t.userId === userId); }
export function getTasksByProject(projectId: string): Task[] { return readTasks().filter((t) => t.projectId === projectId); }
export function getTaskById(id: string): Task | undefined { return readTasks().find((t) => t.id === id); }

export function createTask(data: Omit<Task, "id" | "createdAt">): Task {
  const tasks = readTasks();
  const task: Task = { ...data, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
  tasks.push(task);
  write(TASKS_FILE, tasks);
  return task;
}

export function updateTask(
  id: string,
  userId: string,
  data: Partial<Omit<Task, "id" | "userId" | "createdAt">>
): Task | null {
  const tasks = readTasks();
  const idx = tasks.findIndex((t) => t.id === id && t.userId === userId);
  if (idx === -1) return null;
  tasks[idx] = { ...tasks[idx], ...data };
  write(TASKS_FILE, tasks);
  return tasks[idx];
}

export function deleteTask(id: string, userId: string): boolean {
  const tasks = readTasks();
  const filtered = tasks.filter((t) => !(t.id === id && t.userId === userId));
  if (filtered.length === tasks.length) return false;
  write(TASKS_FILE, filtered);
  return true;
}

/* ─── Helper: notify all project members ─── */
export function notifyProjectMembers(
  projectId: string,
  excludeUserId: string,
  notification: Omit<Notification, "id" | "createdAt" | "userId" | "read">
): void {
  const project = getProjectById(projectId);
  if (!project) return;
  // Notify owner (if not the actor)
  const recipients = new Set<string>();
  if (project.userId !== excludeUserId) recipients.add(project.userId);
  // Notify all members (if not the actor)
  for (const member of getProjectMembers(projectId)) {
    if (member.userId !== excludeUserId) recipients.add(member.userId);
  }
  for (const userId of recipients) {
    createNotification({ ...notification, userId, read: false, projectId });
  }
}
