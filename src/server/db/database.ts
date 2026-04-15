import fs from "fs";
import path from "path";
import crypto from "crypto";

/* ─── Paths ─── */
const DATA_DIR = path.join(process.cwd(), "src", "server", "db", "data");
const USERS_FILE    = path.join(DATA_DIR, "users.json");
const TASKS_FILE    = path.join(DATA_DIR, "tasks.json");
const PROJECTS_FILE = path.join(DATA_DIR, "projects.json");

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
  userId: string;
  name: string;
  color: string;
  createdAt: string;
}

export interface TaskItem {
  id: string;
  title: string;
  description: string;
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

/* ─── Task migration (handles old schema with priority field) ─── */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function readTasks(): Task[] {
  const raw = read<any>(TASKS_FILE);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return raw.map((t: any): Task => {
    const complexity: Task["complexity"] = t.complexity ??
      (t.priority === "high" ? "hard" : t.priority === "low" ? "easy" : "medium");
    const migrated = { ...t, complexity };
    if (!migrated.items)           migrated.items = [];
    if (migrated.urgentDate === undefined) migrated.urgentDate = null;
    if (!migrated.maxParticipants) migrated.maxParticipants = 1;
    if (!migrated.participants)    migrated.participants = [];
    if (!migrated.description)     migrated.description = "";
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
export function getUsers(): User[] {
  return read<User>(USERS_FILE);
}

export function getUserById(id: string): User | undefined {
  return getUsers().find((u) => u.id === id);
}

export function getUserByEmail(email: string): User | undefined {
  return getUsers().find((u) => u.email === email);
}

export function getAllUsers(): Array<Pick<User, "id" | "name" | "email"> & { image?: string }> {
  return getUsers().map(({ id, name, email, image }) => ({ id, name, email, image }));
}

export function createUser(data: Omit<User, "id" | "createdAt">): User {
  const users = getUsers();
  const user: User = {
    ...data,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  };
  users.push(user);
  write(USERS_FILE, users);
  return user;
}

export function upsertGoogleUser(data: {
  email: string;
  name: string;
  image?: string;
}): User {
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

/* ─── Projects ─── */
export function getProjects(): Project[] {
  return read<Project>(PROJECTS_FILE);
}

export function getProjectsByUser(userId: string): Project[] {
  return getProjects().filter((p) => p.userId === userId);
}

export function getProjectById(id: string): Project | undefined {
  return getProjects().find((p) => p.id === id);
}

export function createProject(data: Omit<Project, "id" | "createdAt">): Project {
  const projects = getProjects();
  const project: Project = {
    ...data,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  };
  projects.push(project);
  write(PROJECTS_FILE, projects);
  return project;
}

export function deleteProject(id: string, userId: string): boolean {
  const projects = getProjects();
  const filtered = projects.filter((p) => !(p.id === id && p.userId === userId));
  if (filtered.length === projects.length) return false;
  write(PROJECTS_FILE, filtered);
  // Delete all tasks belonging to this project
  const tasks = readTasks().filter((t) => t.projectId !== id);
  write(TASKS_FILE, tasks);
  return true;
}

/* ─── Tasks ─── */
export function getTasksByUser(userId: string): Task[] {
  return readTasks().filter((t) => t.userId === userId);
}

export function getTasksByProject(projectId: string): Task[] {
  return readTasks().filter((t) => t.projectId === projectId);
}

export function getTaskById(id: string): Task | undefined {
  return readTasks().find((t) => t.id === id);
}

export function createTask(data: Omit<Task, "id" | "createdAt">): Task {
  const tasks = readTasks();
  const task: Task = {
    ...data,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  };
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

/* ─── Task participants (any auth user can join/leave) ─── */
export function joinTask(taskId: string, userId: string): Task | "full" | null {
  const tasks = readTasks();
  const idx = tasks.findIndex((t) => t.id === taskId);
  if (idx === -1) return null;
  const task = tasks[idx];
  const participants = task.participants ?? [];
  if (participants.includes(userId)) return task; // already in
  if (participants.length >= (task.maxParticipants ?? 1)) return "full";
  tasks[idx] = { ...task, participants: [...participants, userId] };
  write(TASKS_FILE, tasks);
  return tasks[idx];
}

export function leaveTask(taskId: string, userId: string): Task | null {
  const tasks = readTasks();
  const idx = tasks.findIndex((t) => t.id === taskId);
  if (idx === -1) return null;
  const task = tasks[idx];
  tasks[idx] = { ...task, participants: (task.participants ?? []).filter((id) => id !== userId) };
  write(TASKS_FILE, tasks);
  return tasks[idx];
}
