import { redirect } from "next/navigation";
import { getSession } from "@/server/auth/session";
import {
  getUserById,
  getProjectById,
  getProjectsByUser,
  getTasksByProject,
} from "@/server/db/database";
import TaskBoard from "./TaskBoard";

interface Props {
  params: Promise<{ userId: string; projectId: string }>;
}

export default async function ProjectPage({ params }: Props) {
  const { userId, projectId } = await params;

  /* ─── Auth guard ─── */
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.userId !== userId) redirect(`/dashboard/${session.userId}`);

  /* ─── Data ─── */
  const user = getUserById(userId);
  if (!user) redirect("/login");

  const project = getProjectById(projectId);
  if (!project || project.userId !== userId) redirect(`/dashboard/${userId}`);

  const tasks      = getTasksByProject(projectId);
  const allProjects = getProjectsByUser(userId);

  return (
    <TaskBoard
      initialTasks={tasks}
      project={project}
      allProjects={allProjects}
      userId={userId}
      userName={user.name}
      userEmail={user.email}
      userImage={user.image}
    />
  );
}
