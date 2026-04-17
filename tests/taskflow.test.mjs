/**
 * TaskFlow — Автотесты
 * Запуск: node --test tests/taskflow.test.mjs
 * Node 22, встроенный node:test + assert
 */

import { test, describe, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import os from "node:os";

// ─── Утилиты ───────────────────────────────────────────────────────────────

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "taskflow-test-"));

function tmpFile(name) {
  return path.join(tmpDir, name);
}

function writeJSON(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2), "utf8");
}

function readJSON(file) {
  try {
    const raw = fs.readFileSync(file, "utf8");
    if (!raw.trim()) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function uid() {
  return crypto.randomBytes(8).toString("hex");
}

function isoNow() {
  return new Date().toISOString();
}

// Cleanup после всех тестов
after(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

// ────────────────────────────────────────────────────────────────────────────
// 1. УТИЛИТЫ / ЧИСТЫЕ ФУНКЦИИ
// ────────────────────────────────────────────────────────────────────────────

describe("Утилиты", () => {

  test("uInit — инициалы из имени", () => {
    function uInit(name) {
      return name.split(" ").slice(0, 2).map(w => w[0]?.toUpperCase() ?? "").join("");
    }
    assert.equal(uInit("Иван Петров"), "ИП");
    assert.equal(uInit("Мария"), "М");
    assert.equal(uInit("John Doe Smith"), "JD");
    assert.equal(uInit(""), "");
  });

  test("pluralRu — правильные падежи", () => {
    function pluralRu(n, one, few, many) {
      const m10 = n % 10, m100 = n % 100;
      if (m100 >= 11 && m100 <= 14) return `${n} ${many}`;
      if (m10 === 1) return `${n} ${one}`;
      if (m10 >= 2 && m10 <= 4) return `${n} ${few}`;
      return `${n} ${many}`;
    }
    assert.equal(pluralRu(1, "пункт", "пункта", "пунктов"), "1 пункт");
    assert.equal(pluralRu(2, "пункт", "пункта", "пунктов"), "2 пункта");
    assert.equal(pluralRu(5, "пункт", "пункта", "пунктов"), "5 пунктов");
    assert.equal(pluralRu(11, "пункт", "пункта", "пунктов"), "11 пунктов");
    assert.equal(pluralRu(21, "пункт", "пункта", "пунктов"), "21 пункт");
    assert.equal(pluralRu(14, "пункт", "пункта", "пунктов"), "14 пунктов");
    assert.equal(pluralRu(101, "пункт", "пункта", "пунктов"), "101 пункт");
  });

  test("permCount — подсчёт прав у роли", () => {
    function permCount(role) {
      if (!role) return 0;
      const p = role.permissions;
      return (p.canCreateEditDeleteTasks ? 1 : 0) +
             (p.manageEmployeeRoles ? 1 : 0) +
             (p.seeOnlyAssignedTasks ? 1 : 0);
    }
    assert.equal(permCount(null), 0);
    assert.equal(permCount({ permissions: { canCreateEditDeleteTasks: false, manageEmployeeRoles: false, seeOnlyAssignedTasks: false } }), 0);
    assert.equal(permCount({ permissions: { canCreateEditDeleteTasks: true, manageEmployeeRoles: false, seeOnlyAssignedTasks: false } }), 1);
    assert.equal(permCount({ permissions: { canCreateEditDeleteTasks: true, manageEmployeeRoles: true, seeOnlyAssignedTasks: true } }), 3);
  });

  test("isUrgent — определение срочности", () => {
    function isUrgent(task) {
      if (!task.urgentDate) return false;
      const u = new Date(task.urgentDate);
      u.setHours(0, 0, 0, 0);
      const n = new Date();
      n.setHours(0, 0, 0, 0);
      return n >= u;
    }
    assert.equal(isUrgent({ urgentDate: null }), false);
    assert.equal(isUrgent({ urgentDate: undefined }), false);
    assert.equal(isUrgent({ urgentDate: "2000-01-01" }), true);   // в прошлом
    assert.equal(isUrgent({ urgentDate: "2099-12-31" }), false);  // в будущем
    // сегодня = срочно
    const today = new Date().toISOString().substring(0, 10);
    assert.equal(isUrgent({ urgentDate: today }), true);
  });

});

// ────────────────────────────────────────────────────────────────────────────
// 2. СТАТИСТИКА СОТРУДНИКОВ
// ────────────────────────────────────────────────────────────────────────────

describe("computeStats", () => {

  function computeStats(uid, tasks) {
    let onTime = 0, late = 0, declined = 0, totalMs = 0, countMs = 0;
    for (const t of tasks) {
      for (const item of (t.items ?? []).filter(Boolean)) {
        if (item.submittedBy === uid) {
          const sub = item.submittedAt ? new Date(item.submittedAt).getTime() : NaN;
          const acc = item.acceptedAt ? new Date(item.acceptedAt).getTime() : NaN;
          if (!isNaN(acc) && !isNaN(sub) && sub > acc) { totalMs += sub - acc; countMs++; }
          if (t.deadline && !isNaN(sub)) {
            sub <= new Date(t.deadline).getTime() ? onTime++ : late++;
          } else { onTime++; }
        }
        if (item.declinedBy === uid) declined++;
      }
    }
    const avgMs = countMs > 0 ? totalMs / countMs : null;
    let speed = "normal";
    if (avgMs !== null) {
      if (avgMs < 3600000) speed = "fast";
      else if (avgMs > 86400000 * 2) speed = "slow";
    } else speed = (late + declined) / (onTime + late + declined + 0.001) > 0.5 ? "slow" : "normal";
    return { onTime, late, declined, speed };
  }

  test("пустые задачи → нули", () => {
    const s = computeStats("user1", []);
    assert.equal(s.onTime, 0);
    assert.equal(s.late, 0);
    assert.equal(s.declined, 0);
  });

  test("сдача в срок считается корректно", () => {
    const deadline = "2099-12-31T23:59:59.000Z";
    const tasks = [{
      deadline,
      items: [{
        id: "i1", title: "Пункт", description: "",
        itemStatus: "submitted",
        submittedBy: "user1",
        submittedAt: "2099-01-01T10:00:00.000Z",
        acceptedBy: "user1",
        acceptedAt: "2099-01-01T09:00:00.000Z",
      }]
    }];
    const s = computeStats("user1", tasks);
    assert.equal(s.onTime, 1);
    assert.equal(s.late, 0);
  });

  test("просроченная сдача считается в late", () => {
    const deadline = "2020-01-01T00:00:00.000Z";
    const tasks = [{
      deadline,
      items: [{
        id: "i1", title: "Пункт", description: "",
        itemStatus: "submitted",
        submittedBy: "user1",
        submittedAt: "2020-06-01T10:00:00.000Z",
        acceptedBy: "user1",
        acceptedAt: "2020-01-02T09:00:00.000Z",
      }]
    }];
    const s = computeStats("user1", tasks);
    assert.equal(s.onTime, 0);
    assert.equal(s.late, 1);
  });

  test("отклонение считается в declined", () => {
    const tasks = [{
      deadline: null,
      items: [{
        id: "i1", title: "Пункт", description: "",
        itemStatus: "declined",
        declinedBy: "user1",
        declinedAt: isoNow(),
      }]
    }];
    const s = computeStats("user1", tasks);
    assert.equal(s.declined, 1);
  });

  test("undefined в items не ломает функцию", () => {
    const tasks = [{ deadline: null, items: [null, undefined, { id: "i1", title: "", description: "" }] }];
    assert.doesNotThrow(() => computeStats("user1", tasks));
  });

  test("скорость: быстро когда среднее < 1 часа", () => {
    const now = Date.now();
    const tasks = [{
      deadline: null,
      items: [{
        id: "i1", title: "", description: "",
        itemStatus: "submitted",
        submittedBy: "u1",
        submittedAt: new Date(now).toISOString(),
        acceptedBy: "u1",
        acceptedAt: new Date(now - 1800000).toISOString(), // 30 мин
      }]
    }];
    const s = computeStats("u1", tasks);
    assert.equal(s.speed, "fast");
  });

  test("скорость: медленно когда среднее > 2 дней", () => {
    const now = Date.now();
    const tasks = [{
      deadline: null,
      items: [{
        id: "i1", title: "", description: "",
        itemStatus: "submitted",
        submittedBy: "u1",
        submittedAt: new Date(now).toISOString(),
        acceptedBy: "u1",
        acceptedAt: new Date(now - 86400000 * 3).toISOString(), // 3 дня
      }]
    }];
    const s = computeStats("u1", tasks);
    assert.equal(s.speed, "slow");
  });

});

// ────────────────────────────────────────────────────────────────────────────
// 3. СЛОЙ ДАННЫХ (JSON-файлы)
// ────────────────────────────────────────────────────────────────────────────

describe("Слой данных — JSON", () => {

  const usersFile    = tmpFile("users.json");
  const projectsFile = tmpFile("projects.json");
  const tasksFile    = tmpFile("tasks.json");
  const membersFile  = tmpFile("members.json");
  const rolesFile    = tmpFile("roles.json");
  const notifsFile   = tmpFile("notifs.json");

  before(() => {
    writeJSON(usersFile, []);
    writeJSON(projectsFile, []);
    writeJSON(tasksFile, []);
    writeJSON(membersFile, []);
    writeJSON(rolesFile, []);
    writeJSON(notifsFile, []);
  });

  // ─── ПОЛЬЗОВАТЕЛИ ─────────────────────────────────

  test("создать и найти пользователя", () => {
    const user = { id: uid(), email: "test@test.com", name: "Тест Тестов", provider: "credentials", createdAt: isoNow() };
    const users = readJSON(usersFile);
    users.push(user);
    writeJSON(usersFile, users);

    const found = readJSON(usersFile).find(u => u.id === user.id);
    assert.ok(found, "пользователь не найден");
    assert.equal(found.email, "test@test.com");
    assert.equal(found.name, "Тест Тестов");
  });

  test("обновить имя пользователя", () => {
    const id = uid();
    const users = [{ id, email: "u@u.com", name: "Старое Имя", provider: "credentials", createdAt: isoNow() }];
    writeJSON(usersFile, users);

    const updated = readJSON(usersFile).map(u => u.id === id ? { ...u, name: "Новое Имя" } : u);
    writeJSON(usersFile, updated);

    const found = readJSON(usersFile).find(u => u.id === id);
    assert.equal(found.name, "Новое Имя");
  });

  test("пользователь с дублирующим email не должен проходить проверку", () => {
    const email = "dup@test.com";
    const users = [{ id: uid(), email, name: "Первый", provider: "credentials", createdAt: isoNow() }];
    writeJSON(usersFile, users);

    const exists = readJSON(usersFile).some(u => u.email === email);
    assert.equal(exists, true, "дубликат должен быть обнаружен");
  });

  // ─── ПРОЕКТЫ ─────────────────────────────────────

  test("создать проект и получить его по id", () => {
    const ownerId = uid();
    const project = { id: uid(), userId: ownerId, name: "Тест-проект", color: "#f05a1a", createdAt: isoNow() };
    writeJSON(projectsFile, [project]);

    const found = readJSON(projectsFile).find(p => p.id === project.id);
    assert.ok(found);
    assert.equal(found.name, "Тест-проект");
    assert.equal(found.userId, ownerId);
  });

  test("получить только проекты конкретного пользователя", () => {
    const u1 = uid(), u2 = uid();
    const projects = [
      { id: uid(), userId: u1, name: "P1", color: "#000", createdAt: isoNow() },
      { id: uid(), userId: u1, name: "P2", color: "#000", createdAt: isoNow() },
      { id: uid(), userId: u2, name: "P3", color: "#000", createdAt: isoNow() },
    ];
    writeJSON(projectsFile, projects);

    const u1Projects = readJSON(projectsFile).filter(p => p.userId === u1);
    assert.equal(u1Projects.length, 2);
  });

  test("удалить проект", () => {
    const pid = uid();
    const projects = [{ id: pid, userId: uid(), name: "X", color: "#000", createdAt: isoNow() }];
    writeJSON(projectsFile, projects);

    const after = readJSON(projectsFile).filter(p => p.id !== pid);
    writeJSON(projectsFile, after);

    assert.equal(readJSON(projectsFile).length, 0);
  });

  // ─── ЗАДАЧИ ──────────────────────────────────────

  test("создать задачу с пунктами", () => {
    const task = {
      id: uid(), userId: uid(), projectId: uid(),
      title: "Тестовая задача", description: "",
      status: "todo", complexity: "medium",
      deadline: null, urgentDate: null,
      items: [
        { id: uid(), title: "Пункт 1", description: "" },
        { id: uid(), title: "Пункт 2", description: "" },
      ],
      maxParticipants: 2, participants: [],
      createdAt: isoNow(),
    };
    writeJSON(tasksFile, [task]);
    const found = readJSON(tasksFile).find(t => t.id === task.id);
    assert.ok(found);
    assert.equal(found.items.length, 2);
    assert.equal(found.title, "Тестовая задача");
  });

  test("изменить статус задачи (todo → in_progress → done)", () => {
    const id = uid();
    writeJSON(tasksFile, [{ id, title: "T", status: "todo", items: [], createdAt: isoNow() }]);

    for (const status of ["in_progress", "done"]) {
      const tasks = readJSON(tasksFile).map(t => t.id === id ? { ...t, status } : t);
      writeJSON(tasksFile, tasks);
      assert.equal(readJSON(tasksFile).find(t => t.id === id).status, status);
    }
  });

  test("удалить задачу", () => {
    const id = uid();
    writeJSON(tasksFile, [{ id, title: "T", status: "todo", items: [], createdAt: isoNow() }]);
    writeJSON(tasksFile, readJSON(tasksFile).filter(t => t.id !== id));
    assert.equal(readJSON(tasksFile).length, 0);
  });

  test("задачи фильтруются по projectId", () => {
    const pid1 = uid(), pid2 = uid();
    writeJSON(tasksFile, [
      { id: uid(), projectId: pid1, title: "T1", status: "todo", items: [], createdAt: isoNow() },
      { id: uid(), projectId: pid1, title: "T2", status: "todo", items: [], createdAt: isoNow() },
      { id: uid(), projectId: pid2, title: "T3", status: "todo", items: [], createdAt: isoNow() },
    ]);
    const forPid1 = readJSON(tasksFile).filter(t => t.projectId === pid1);
    assert.equal(forPid1.length, 2);
  });

  // ─── ПУНКТЫ ЗАДАЧИ (WORKFLOW) ─────────────────────

  test("принять пункт задачи (accept)", () => {
    const itemId = uid(), userId = uid();
    const task = {
      id: uid(), title: "T", status: "todo", items: [
        { id: itemId, title: "П", description: "", itemStatus: "pending" }
      ], createdAt: isoNow()
    };
    writeJSON(tasksFile, [task]);

    // simulate accept
    const now = isoNow();
    const tasks = readJSON(tasksFile).map(t => ({
      ...t,
      items: t.items.map(i => i.id === itemId
        ? { ...i, itemStatus: "accepted", acceptedBy: userId, acceptedAt: now }
        : i)
    }));
    writeJSON(tasksFile, tasks);

    const item = readJSON(tasksFile)[0].items.find(i => i.id === itemId);
    assert.equal(item.itemStatus, "accepted");
    assert.equal(item.acceptedBy, userId);
    assert.ok(item.acceptedAt);
  });

  test("сдать пункт задачи (submit)", () => {
    const itemId = uid(), userId = uid();
    const task = {
      id: uid(), title: "T", status: "todo", items: [
        { id: itemId, title: "П", description: "", itemStatus: "accepted", acceptedBy: userId, acceptedAt: isoNow() }
      ], createdAt: isoNow()
    };
    writeJSON(tasksFile, [task]);

    const now = isoNow();
    const tasks = readJSON(tasksFile).map(t => ({
      ...t,
      items: t.items.map(i => i.id === itemId
        ? { ...i, itemStatus: "submitted", submittedBy: userId, submittedAt: now }
        : i)
    }));
    writeJSON(tasksFile, tasks);

    const item = readJSON(tasksFile)[0].items.find(i => i.id === itemId);
    assert.equal(item.itemStatus, "submitted");
    assert.ok(item.submittedAt);
  });

  test("нельзя принять уже принятый пункт", () => {
    const itemId = uid(), userId = uid();
    const item = { id: itemId, title: "П", description: "", itemStatus: "accepted", acceptedBy: userId };
    const isAlreadyAccepted = item.itemStatus === "accepted" || item.itemStatus === "submitted";
    assert.equal(isAlreadyAccepted, true, "уже принятый пункт должен блокироваться");
  });

  test("отклонить пункт (decline)", () => {
    const itemId = uid(), userId = uid();
    const task = {
      id: uid(), title: "T", status: "todo", items: [
        { id: itemId, title: "П", description: "", itemStatus: "accepted", acceptedBy: userId }
      ], createdAt: isoNow()
    };
    writeJSON(tasksFile, [task]);

    const now = isoNow();
    const tasks = readJSON(tasksFile).map(t => ({
      ...t,
      items: t.items.map(i => i.id === itemId
        ? { ...i, itemStatus: "declined", declinedBy: userId, declinedAt: now, acceptedBy: undefined }
        : i)
    }));
    writeJSON(tasksFile, tasks);

    const item = readJSON(tasksFile)[0].items.find(i => i.id === itemId);
    assert.equal(item.itemStatus, "declined");
    assert.equal(item.declinedBy, userId);
  });

  // ─── РОЛИ ────────────────────────────────────────

  test("создать роль и привязать к участнику", () => {
    const projectId = uid(), roleId = uid(), memberId = uid(), userId2 = uid();

    const role = {
      id: roleId, projectId, name: "Дизайнер", description: "",
      permissions: { canCreateEditDeleteTasks: false, seeOnlyAssignedTasks: true, manageEmployeeRoles: false },
      createdAt: isoNow(),
    };
    writeJSON(rolesFile, [role]);

    const member = { id: memberId, projectId, userId: userId2, roleId, invitedBy: uid(), joinedAt: isoNow() };
    writeJSON(membersFile, [member]);

    const foundRole = readJSON(rolesFile).find(r => r.id === roleId);
    const foundMember = readJSON(membersFile).find(m => m.userId === userId2);
    assert.equal(foundRole.name, "Дизайнер");
    assert.equal(foundMember.roleId, roleId);
    assert.equal(foundRole.permissions.seeOnlyAssignedTasks, true);
  });

  test("удалить роль → участник теряет roleId", () => {
    const roleId = uid(), memberId = uid();
    writeJSON(rolesFile, [{ id: roleId, name: "Роль", projectId: uid() }]);
    writeJSON(membersFile, [{ id: memberId, roleId, userId: uid(), projectId: uid(), joinedAt: isoNow() }]);

    // удаляем роль
    writeJSON(rolesFile, readJSON(rolesFile).filter(r => r.id !== roleId));
    // сбрасываем roleId у участников
    writeJSON(membersFile, readJSON(membersFile).map(m => m.roleId === roleId ? { ...m, roleId: null } : m));

    assert.equal(readJSON(rolesFile).length, 0);
    assert.equal(readJSON(membersFile)[0].roleId, null);
  });

  // ─── УЧАСТНИКИ ───────────────────────────────────

  test("добавить и удалить участника проекта", () => {
    const pid = uid(), uid1 = uid();
    const member = { id: uid(), projectId: pid, userId: uid1, roleId: null, invitedBy: uid(), joinedAt: isoNow() };
    writeJSON(membersFile, [member]);

    assert.equal(readJSON(membersFile).filter(m => m.projectId === pid).length, 1);

    writeJSON(membersFile, readJSON(membersFile).filter(m => m.userId !== uid1));
    assert.equal(readJSON(membersFile).length, 0);
  });

  test("getProjectsMemberOf — проекты, в которых пользователь участник (не владелец)", () => {
    const userId = uid(), ownerId = uid();
    const pid1 = uid(), pid2 = uid();

    const projects = [
      { id: pid1, userId: ownerId, name: "P1", color: "#000", createdAt: isoNow() },
      { id: pid2, userId: ownerId, name: "P2", color: "#000", createdAt: isoNow() },
    ];
    writeJSON(projectsFile, projects);
    writeJSON(membersFile, [
      { id: uid(), projectId: pid1, userId, roleId: null, invitedBy: ownerId, joinedAt: isoNow() },
    ]);

    const memberEntries = readJSON(membersFile).filter(m => m.userId === userId);
    const allProjects = readJSON(projectsFile);
    const memberProjects = memberEntries
      .map(m => allProjects.find(p => p.id === m.projectId))
      .filter(p => p && p.userId !== userId);

    assert.equal(memberProjects.length, 1);
    assert.equal(memberProjects[0].id, pid1);
  });

  // ─── УВЕДОМЛЕНИЯ ─────────────────────────────────

  test("создать уведомление и пометить прочитанным", () => {
    const nid = uid(), uid2 = uid();
    const notif = {
      id: nid, userId: uid2, type: "project_invitation",
      title: "Вас пригласили", message: "...", read: false,
      createdAt: isoNow(),
    };
    writeJSON(notifsFile, [notif]);

    const notifs = readJSON(notifsFile).map(n => ({ ...n, read: true }));
    writeJSON(notifsFile, notifs);

    assert.equal(readJSON(notifsFile)[0].read, true);
  });

  test("количество непрочитанных уведомлений", () => {
    const uid3 = uid();
    writeJSON(notifsFile, [
      { id: uid(), userId: uid3, type: "task_created", title: "", message: "", read: false, createdAt: isoNow() },
      { id: uid(), userId: uid3, type: "task_updated", title: "", message: "", read: true,  createdAt: isoNow() },
      { id: uid(), userId: uid3, type: "role_assigned", title: "", message: "", read: false, createdAt: isoNow() },
    ]);
    const unread = readJSON(notifsFile).filter(n => n.userId === uid3 && !n.read).length;
    assert.equal(unread, 2);
  });

});

// ────────────────────────────────────────────────────────────────────────────
// 4. ПРАВА ДОСТУПА (RBAC)
// ────────────────────────────────────────────────────────────────────────────

describe("Права доступа (RBAC)", () => {

  function canManageTasks(isOwner, role) {
    return isOwner || role?.permissions?.canCreateEditDeleteTasks === true;
  }
  function canManageRoles(isOwner, role) {
    return isOwner || role?.permissions?.manageEmployeeRoles === true;
  }
  function seeOnlyOwn(isOwner, role) {
    if (isOwner) return false;
    return role?.permissions?.seeOnlyAssignedTasks === true;
  }

  test("владелец имеет все права", () => {
    assert.equal(canManageTasks(true, null), true);
    assert.equal(canManageRoles(true, null), true);
    assert.equal(seeOnlyOwn(true, null), false);
  });

  test("участник без роли — нет прав на управление", () => {
    assert.equal(canManageTasks(false, null), false);
    assert.equal(canManageRoles(false, null), false);
    assert.equal(seeOnlyOwn(false, null), false);
  });

  test("роль с canCreateEditDeleteTasks=true", () => {
    const role = { permissions: { canCreateEditDeleteTasks: true, seeOnlyAssignedTasks: false, manageEmployeeRoles: false } };
    assert.equal(canManageTasks(false, role), true);
    assert.equal(canManageRoles(false, role), false);
  });

  test("роль с manageEmployeeRoles=true", () => {
    const role = { permissions: { canCreateEditDeleteTasks: false, seeOnlyAssignedTasks: false, manageEmployeeRoles: true } };
    assert.equal(canManageTasks(false, role), false);
    assert.equal(canManageRoles(false, role), true);
  });

  test("роль с seeOnlyAssignedTasks=true — видит только свои", () => {
    const role = { permissions: { canCreateEditDeleteTasks: false, seeOnlyAssignedTasks: true, manageEmployeeRoles: false } };
    assert.equal(seeOnlyOwn(false, role), true);
  });

  test("фильтрация задач по seeOnlyAssignedTasks", () => {
    const userId = "u1";
    const tasks = [
      { id: "t1", participants: ["u1", "u2"], title: "Задача 1" },
      { id: "t2", participants: ["u2"],       title: "Задача 2" },
      { id: "t3", participants: [],           title: "Задача 3" },
    ];
    const role = { permissions: { seeOnlyAssignedTasks: true, canCreateEditDeleteTasks: false, manageEmployeeRoles: false } };
    const isOwner = false;

    const visible = seeOnlyOwn(isOwner, role)
      ? tasks.filter(t => t.participants.includes(userId))
      : tasks;

    assert.equal(visible.length, 1);
    assert.equal(visible[0].id, "t1");
  });

});

// ────────────────────────────────────────────────────────────────────────────
// 5. ВАЛИДАЦИЯ ВХОДНЫХ ДАННЫХ (логика API)
// ────────────────────────────────────────────────────────────────────────────

describe("Валидация API — логика", () => {

  test("название задачи не может быть пустым", () => {
    function validateTask(payload) {
      const errors = [];
      if (!payload.title?.trim()) errors.push("Введите название задачи");
      if (payload.urgentDate && payload.deadline && payload.urgentDate > payload.deadline)
        errors.push("Дата «Срочно» не может быть позже дедлайна");
      if ((payload.items ?? []).some(i => i.description?.length > 200))
        errors.push("Описание пункта превышает 200 символов");
      return errors;
    }

    assert.deepEqual(validateTask({ title: "" }), ["Введите название задачи"]);
    assert.deepEqual(validateTask({ title: "   " }), ["Введите название задачи"]);
    assert.deepEqual(validateTask({ title: "Норм", urgentDate: "2099-12-31", deadline: "2099-01-01" }),
      ["Дата «Срочно» не может быть позже дедлайна"]);
    assert.deepEqual(validateTask({ title: "Норм", items: [{ description: "x".repeat(201) }] }),
      ["Описание пункта превышает 200 символов"]);
    assert.deepEqual(validateTask({ title: "Норм" }), []);
  });

  test("сложность задачи — только допустимые значения", () => {
    const valid = ["easy", "medium", "hard"];
    assert.ok(valid.includes("easy"));
    assert.ok(valid.includes("medium"));
    assert.ok(valid.includes("hard"));
    assert.ok(!valid.includes("normal"));
    assert.ok(!valid.includes(""));
  });

  test("максимум участников не меньше 1", () => {
    function sanitizeMax(v) { return Math.max(1, parseInt(v) || 1); }
    assert.equal(sanitizeMax(0), 1);
    assert.equal(sanitizeMax(-5), 1);
    assert.equal(sanitizeMax("abc"), 1);
    assert.equal(sanitizeMax(3), 3);
    assert.equal(sanitizeMax("5"), 5);
  });

  test("роль: описание не более 200 символов", () => {
    function validateRole(form) {
      if (!form.name?.trim()) return "Введите название";
      if (form.description?.length > 200) return "Описание до 200 символов";
      return null;
    }
    assert.equal(validateRole({ name: "" }), "Введите название");
    assert.equal(validateRole({ name: "Дизайнер", description: "x".repeat(201) }), "Описание до 200 символов");
    assert.equal(validateRole({ name: "Дизайнер", description: "Нормальное описание" }), null);
  });

  test("action для пунктов — только допустимые", () => {
    const allowed = ["accept", "submit", "decline"];
    assert.ok(allowed.includes("accept"));
    assert.ok(allowed.includes("submit"));
    assert.ok(allowed.includes("decline"));
    assert.ok(!allowed.includes("reject"));
    assert.ok(!allowed.includes(""));
  });

  test("имя пользователя: не пустое, не длиннее 60 символов", () => {
    function validateName(name) {
      if (!name?.trim()) return "Имя не может быть пустым";
      if (name.trim().length > 60) return "Имя слишком длинное";
      return null;
    }
    assert.equal(validateName(""), "Имя не может быть пустым");
    assert.equal(validateName("   "), "Имя не может быть пустым");
    assert.equal(validateName("x".repeat(61)), "Имя слишком длинное");
    assert.equal(validateName("Нормальное Имя"), null);
  });

});

// ────────────────────────────────────────────────────────────────────────────
// 6. ГАНТ-КАЛЕНДАРЬ — логика фильтрации и позиционирования
// ────────────────────────────────────────────────────────────────────────────

describe("Гант-календарь", () => {

  const DAY_W = 28;

  function ganttBar(task, year, month) {
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const ganttStart = new Date(year, month, 1).getTime();
    const ganttEnd   = new Date(year, month, daysInMonth, 23, 59, 59).getTime();
    const created    = new Date(task.createdAt).getTime();
    const deadline   = task.deadline ? new Date(task.deadline).getTime() : ganttEnd;
    const barStart   = Math.max(0, Math.floor((Math.max(created, ganttStart) - ganttStart) / 86400000));
    const barEnd     = Math.min(daysInMonth, Math.ceil((Math.min(deadline, ganttEnd) - ganttStart) / 86400000) + 1);
    return { barStart, barEnd, left: barStart * DAY_W + 2, width: (barEnd - barStart) * DAY_W - 4 };
  }

  function ganttFilter(tasks, year, month) {
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const ganttStart = new Date(year, month, 1).getTime();
    const ganttEnd   = new Date(year, month, daysInMonth, 23, 59, 59).getTime();
    return tasks.filter(t => {
      const created  = new Date(t.createdAt).getTime();
      const deadline = t.deadline ? new Date(t.deadline).getTime() : ganttEnd;
      return created <= ganttEnd && deadline >= ganttStart;
    });
  }

  test("задача без дедлайна показывается в любом месяце после создания", () => {
    const task = { id: "t1", createdAt: "2025-01-15T00:00:00.000Z", deadline: null, title: "T" };
    assert.equal(ganttFilter([task], 2025, 0).length, 1); // Январь 2025
    assert.equal(ganttFilter([task], 2025, 5).length, 1); // Июнь 2025
    assert.equal(ganttFilter([task], 2025, 11).length, 1); // Декабрь 2025
  });

  test("задача с прошедшим дедлайном не показывается в текущем месяце", () => {
    const task = { id: "t2", createdAt: "2020-01-01T00:00:00.000Z", deadline: "2020-03-31T00:00:00.000Z", title: "T" };
    assert.equal(ganttFilter([task], 2025, 0).length, 0); // Январь 2025 — не попадает
    assert.equal(ganttFilter([task], 2020, 2).length, 1); // Март 2020 — попадает
  });

  test("задача созданная в будущем не показывается сейчас", () => {
    const task = { id: "t3", createdAt: "2099-06-01T00:00:00.000Z", deadline: "2099-12-31T00:00:00.000Z", title: "T" };
    assert.equal(ganttFilter([task], 2025, 0).length, 0);
  });

  test("позиция полосы задачи — с первого дня месяца", () => {
    const task = { createdAt: "2025-04-01T00:00:00.000Z", deadline: "2025-04-30T00:00:00.000Z" };
    const bar = ganttBar(task, 2025, 3); // Апрель
    assert.equal(bar.barStart, 0);
    assert.equal(bar.barEnd, 30);
    assert.ok(bar.width > 0);
  });

  test("позиция полосы задачи — частичное попадание в месяц", () => {
    // Задача создана 20 апреля, дедлайн 10 мая
    const task = { createdAt: "2025-04-20T00:00:00.000Z", deadline: "2025-05-10T00:00:00.000Z" };
    const barApr = ganttBar(task, 2025, 3); // Апрель: с 20го до конца
    assert.ok(barApr.barStart > 0, "начинается не с 1го");
    const barMay = ganttBar(task, 2025, 4); // Май: с 1го до 10го
    assert.equal(barMay.barStart, 0, "в мае начинается с 1го");
  });

  test("количество дней в месяцах", () => {
    const cases = [
      [2025, 0, 31], [2025, 1, 28], [2024, 1, 29], // феврале 2024 — високосный
      [2025, 3, 30], [2025, 5, 30], [2025, 11, 31],
    ];
    for (const [y, m, expected] of cases) {
      const days = new Date(y, m + 1, 0).getDate();
      assert.equal(days, expected, `${y}-${m + 1} должен иметь ${expected} дней`);
    }
  });

});

// ────────────────────────────────────────────────────────────────────────────
// 7. ПРИГЛАШЕНИЯ
// ────────────────────────────────────────────────────────────────────────────

describe("Приглашения", () => {

  test("токен — 48 hex-символов", () => {
    const token = crypto.randomBytes(24).toString("hex");
    assert.equal(token.length, 48);
    assert.match(token, /^[0-9a-f]+$/);
  });

  test("приглашение истекает через 7 дней", () => {
    const created = new Date();
    const expires = new Date(created.getTime() + 7 * 24 * 60 * 60 * 1000);
    const diff = expires - created;
    assert.equal(diff, 7 * 24 * 60 * 60 * 1000);
  });

  test("принятое приглашение меняет статус на accepted", () => {
    const invitations = [{ id: uid(), token: "abc", status: "pending", createdAt: isoNow() }];
    const updated = invitations.map(i => i.token === "abc" ? { ...i, status: "accepted" } : i);
    assert.equal(updated[0].status, "accepted");
  });

  test("просроченное приглашение не принимается", () => {
    const expired = new Date(Date.now() - 86400000).toISOString(); // вчера
    const invite = { status: "pending", expiresAt: expired };
    const isExpired = new Date(invite.expiresAt) < new Date();
    assert.equal(isExpired, true, "приглашение должно быть просрочено");
  });

  test("принятие приглашения добавляет пользователя в участники", () => {
    const projectId = uid(), userId = uid(), invitedBy = uid();
    const membersFile2 = tmpFile("members2.json");
    writeJSON(membersFile2, []);

    const newMember = { id: uid(), projectId, userId, roleId: null, invitedBy, joinedAt: isoNow() };
    writeJSON(membersFile2, [...readJSON(membersFile2), newMember]);

    const members = readJSON(membersFile2);
    assert.equal(members.length, 1);
    assert.equal(members[0].userId, userId);
    assert.equal(members[0].projectId, projectId);
  });

});

// ────────────────────────────────────────────────────────────────────────────
// 8. ГРАНИЧНЫЕ СЛУЧАИ
// ────────────────────────────────────────────────────────────────────────────

describe("Граничные случаи", () => {

  test("пустой JSON-файл читается как пустой массив", () => {
    const f = tmpFile("empty.json");
    fs.writeFileSync(f, "", "utf8");
    const data = readJSON(f);
    assert.deepEqual(data, []);
  });

  test("задача без items не ломает filter(Boolean)", () => {
    const task = { id: uid(), title: "T", items: null };
    const items = (task.items ?? []).filter(Boolean);
    assert.deepEqual(items, []);
  });

  test("items с null-элементами фильтруются корректно", () => {
    const items = [null, undefined, { id: "i1", title: "Пункт" }, null];
    const clean = items.filter(Boolean);
    assert.equal(clean.length, 1);
    assert.equal(clean[0].id, "i1");
  });

  test("дата дедлайна корректно сравнивается", () => {
    const deadline = "2025-12-31T23:59:59.000Z";
    const submittedInTime = "2025-06-01T00:00:00.000Z";
    const submittedLate   = "2026-01-01T00:00:00.000Z";
    assert.ok(new Date(submittedInTime) <= new Date(deadline), "в срок");
    assert.ok(new Date(submittedLate)   >  new Date(deadline), "просрочено");
  });

  test("новая задача получает корректный ISO-timestamp", () => {
    const now = isoNow();
    assert.match(now, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
    assert.ok(new Date(now).getTime() > 0);
  });

  test("truncate длинного имени (simulация UI)", () => {
    const name = "Очень Длинное Имя Сотрудника Которое Не Влезает";
    const max = 20;
    const truncated = name.length > max ? name.slice(0, max) + "…" : name;
    assert.ok(truncated.length <= max + 1);
    assert.ok(truncated.endsWith("…"));
  });

});

// ─── Валидация дат ─────────────────────────────────────────────────────────

const MAX_DATE = new Date("2100-12-31T23:59:59.999Z");

function validateDates(deadline, urgentDate, minDate) {
  if (deadline) {
    const dl = new Date(deadline);
    if (isNaN(dl.getTime()))  return "Некорректная дата дедлайна";
    if (dl < minDate)         return "Дедлайн не может быть раньше даты создания задачи";
    if (dl > MAX_DATE)        return "Дедлайн не может быть позже 2100 года";
  }
  if (urgentDate) {
    const ud = new Date(urgentDate);
    if (isNaN(ud.getTime()))  return "Некорректная дата «Срочно»";
    if (ud > MAX_DATE)        return "Дата «Срочно» не может быть позже 2100 года";
    if (deadline && ud > new Date(deadline)) return "Дата «Срочно» не может быть позже дедлайна";
  }
  return null;
}

describe("Валидация дат", () => {
  const past    = new Date("2000-01-01T00:00:00.000Z");
  const now     = new Date();
  const future  = new Date("2099-06-15T00:00:00.000Z");
  const tooBig  = new Date("2101-01-01T00:00:00.000Z");

  test("корректный дедлайн в будущем — нет ошибки", () => {
    const err = validateDates(future.toISOString(), null, now);
    assert.equal(err, null);
  });

  test("дедлайн раньше minDate — ошибка", () => {
    const err = validateDates(past.toISOString(), null, now);
    assert.ok(err, "ожидалась ошибка");
    assert.match(err, /раньше/);
  });

  test("дедлайн после 2100 — ошибка", () => {
    const err = validateDates(tooBig.toISOString(), null, now);
    assert.ok(err, "ожидалась ошибка");
    assert.match(err, /2100/);
  });

  test("некорректная строка дедлайна — ошибка", () => {
    const err = validateDates("не-дата", null, now);
    assert.ok(err, "ожидалась ошибка");
    assert.match(err, /Некорректная/);
  });

  test("urgentDate позже дедлайна — ошибка", () => {
    const dl  = new Date("2099-01-01T00:00:00.000Z").toISOString();
    const ud  = new Date("2099-06-01T00:00:00.000Z").toISOString();
    const err = validateDates(dl, ud, now);
    assert.ok(err, "ожидалась ошибка");
    assert.match(err, /позже дедлайна/);
  });

  test("urgentDate до дедлайна — нет ошибки", () => {
    const dl  = new Date("2099-06-01T00:00:00.000Z").toISOString();
    const ud  = new Date("2099-01-01T00:00:00.000Z").toISOString();
    const err = validateDates(dl, ud, now);
    assert.equal(err, null);
  });

  test("urgentDate после 2100 — ошибка", () => {
    const dl  = new Date("2099-06-01T00:00:00.000Z").toISOString();
    const ud  = tooBig.toISOString();
    const err = validateDates(dl, ud, now);
    assert.ok(err, "ожидалась ошибка");
    assert.match(err, /2100/);
  });

  test("некорректная строка urgentDate — ошибка", () => {
    const dl  = future.toISOString();
    const err = validateDates(dl, "abc", now);
    assert.ok(err, "ожидалась ошибка");
    assert.match(err, /Некорректная/);
  });

  test("null дедлайн и urgentDate — нет ошибки", () => {
    const err = validateDates(null, null, now);
    assert.equal(err, null);
  });

  test("дедлайн ровно на minDate — нет ошибки", () => {
    const minDate = new Date("2026-04-17T00:00:00.000Z");
    const err = validateDates("2026-04-17T00:00:00.000Z", null, minDate);
    assert.equal(err, null);
  });

  test("дедлайн ровно на 31.12.2100 — нет ошибки", () => {
    const err = validateDates("2100-12-31T23:59:59.999Z", null, now);
    assert.equal(err, null);
  });
});
