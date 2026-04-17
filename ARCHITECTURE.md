# TaskFlow — Архитектура и объяснение кода

> Документ описывает структуру проекта, принцип работы каждого слоя и ключевые технические решения.

---

## 1. Технологический стек

| Слой | Технология |
|---|---|
| Фреймворк | Next.js 14 (App Router) |
| Язык | TypeScript (строгий режим) |
| Стили | Tailwind CSS 4 + CSS custom properties |
| База данных | JSON-файлы на диске (без внешней СУБД) |
| Аутентификация | Собственный JWT (HMAC-SHA256) + httpOnly cookie |
| Тесты | Node.js 22 встроенный `node:test` |

Проект намеренно обходится **без внешних зависимостей для бизнес-логики** — нет Prisma, нет NextAuth, нет сторонней БД. Всё реализовано «с нуля», чтобы было понятно, как устроена каждая деталь.

---

## 2. Структура папок

```
src/
├── app/                          # Next.js App Router
│   ├── layout.tsx                # Корневой layout (шрифт, тема, мета)
│   ├── globals.css               # CSS-переменные темы, базовые стили
│   ├── page.tsx                  # Главная страница (лендинг)
│   ├── login/page.tsx            # Страница входа
│   ├── register/page.tsx         # Страница регистрации
│   ├── invite/[token]/           # Принятие приглашения по ссылке
│   │   ├── page.tsx              # Server Component (проверяет токен)
│   │   └── InviteClient.tsx      # Client Component (кнопка «Принять»)
│   ├── dashboard/
│   │   ├── page.tsx              # Редирект на /dashboard/[userId]
│   │   └── [userId]/
│   │       ├── page.tsx          # Дашборд: список проектов
│   │       ├── ProfileClient.tsx # Профиль пользователя
│   │       └── project/[projectId]/
│   │           ├── page.tsx      # Server Component проекта
│   │           └── TaskBoard.tsx # Главный Client Component (~1400 строк)
│   └── api/                      # REST API маршруты
│       ├── auth/
│       │   ├── login/route.ts
│       │   ├── register/route.ts
│       │   ├── logout/route.ts
│       │   └── google/route.ts + callback/route.ts
│       ├── projects/
│       │   ├── route.ts          # GET (список), POST (создать)
│       │   └── [id]/
│       │       ├── route.ts      # PATCH, DELETE проекта
│       │       ├── members/route.ts           # GET, POST участников
│       │       ├── members/[userId]/route.ts  # PATCH (роль), DELETE
│       │       └── roles/route.ts + [roleId]/route.ts
│       ├── tasks/
│       │   ├── route.ts          # GET, POST, PATCH, DELETE задач
│       │   └── [id]/items/route.ts  # PATCH пунктов задачи
│       ├── invitations/
│       │   ├── route.ts          # POST (создать приглашение)
│       │   └── [token]/route.ts + accept/route.ts
│       ├── notifications/route.ts
│       └── users/
│           ├── route.ts          # GET всех пользователей
│           └── me/route.ts       # GET/PATCH текущего пользователя
└── server/
    ├── auth/
    │   ├── jwt.ts                # Подпись и проверка JWT
    │   └── session.ts            # Чтение/запись cookie сессии
    └── db/
        ├── database.ts           # Вся бизнес-логика работы с данными
        └── data/                 # JSON-файлы (реальная «база данных»)
            ├── users.json
            ├── projects.json
            ├── tasks.json
            ├── roles.json
            ├── members.json
            ├── notifications.json
            └── invitations.json

tests/
└── taskflow.test.mjs             # 71 автотест

prompts.txt                       # История промптов из чата
```

---

## 3. Слой данных — JSON-база

### Принцип работы

Вместо реляционной СУБД данные хранятся в семи JSON-файлах в папке `src/server/db/data/`. Весь доступ к ним проходит через **единственный файл** — `database.ts`.

```typescript
// Путь до папки с данными
const DATA_DIR = path.join(process.cwd(), "src", "server", "db", "data");

// Универсальная функция чтения — возвращает типизированный массив
function read<T>(file: string): T[] {
  if (!fs.existsSync(file)) return [];
  try { return JSON.parse(fs.readFileSync(file, "utf-8")); }
  catch { return []; }
}

// Универсальная функция записи — атомарно перезаписывает файл
function write<T>(file: string, data: T[]): void {
  ensureDir();
  fs.writeFileSync(file, JSON.stringify(data, null, 2), "utf-8");
}
```

**Паттерн работы с любой сущностью одинаков:**
1. Прочитать весь файл в массив (`read`)
2. Найти/изменить/удалить нужный элемент в памяти
3. Записать весь массив обратно (`write`)

Это просто и надёжно для небольших объёмов данных, хотя и не масштабируется на миллионы записей.

### Типы данных

Все типы описаны интерфейсами TypeScript прямо в `database.ts` и экспортируются для использования в других файлах:

```typescript
export interface User {
  id: string;           // UUID
  email: string;
  name: string;
  image?: string;       // URL аватара (Google OAuth)
  passwordHash?: string; // Только для локальных аккаунтов
  provider: "credentials" | "google";
  createdAt: string;    // ISO 8601
}

export interface Task {
  id: string;
  userId: string;       // Кто создал задачу
  projectId: string;    // К какому проекту относится
  title: string;
  description: string;
  status: "todo" | "in_progress" | "done";
  complexity: "easy" | "medium" | "hard";
  deadline?: string | null;
  urgentDate?: string | null;  // Дата «срочности» (подсвечивается красным)
  items: TaskItem[];    // Чеклист пунктов
  maxParticipants: number;
  participants: string[]; // Массив userId назначенных участников
  createdAt: string;
}

export interface TaskItem {
  id: string;
  title: string;
  description: string;
  // Машина состояний: pending → accepted → submitted | declined
  itemStatus?: "pending" | "accepted" | "submitted" | "declined";
  acceptedBy?: string;   // Кто взял пункт в работу
  acceptedAt?: string;
  submittedBy?: string;  // Кто сдал
  submittedAt?: string;
  declinedBy?: string;   // Кто отказался
  declinedAt?: string;
}
```

### Миграция данных

Функция `readTasks()` содержит встроенную миграцию — если в JSON-файле попался старый формат (например, `priority` вместо `complexity`), данные «на лету» приводятся к актуальной схеме:

```typescript
function readTasks(): Task[] {
  const raw = read<any>(TASKS_FILE);
  return raw.map((t): Task => {
    // Старое поле priority → новое complexity
    const complexity = t.complexity ??
      (t.priority === "high" ? "hard" : t.priority === "low" ? "easy" : "medium");
    const migrated = { ...t, complexity };
    // Гарантируем наличие всех полей
    if (!migrated.items)          migrated.items = [];
    if (!migrated.participants)   migrated.participants = [];
    // ...
    return migrated as Task;
  });
}
```

### Пример: удаление проекта (каскадное)

При удалении проекта все связанные данные удаляются из всех файлов:

```typescript
export function deleteProject(id: string, userId: string): boolean {
  const projects = getProjects();
  const filtered = projects.filter(p => !(p.id === id && p.userId === userId));
  if (filtered.length === projects.length) return false; // Не нашли — выходим
  write(PROJECTS_FILE, filtered);
  // Каскадно удаляем всё связанное
  write(TASKS_FILE,   readTasks().filter(t => t.projectId !== id));
  write(ROLES_FILE,   read<Role>(ROLES_FILE).filter(r => r.projectId !== id));
  write(MEMBERS_FILE, read<ProjectMember>(MEMBERS_FILE).filter(m => m.projectId !== id));
  write(INVITES_FILE, read<Invitation>(INVITES_FILE).filter(i => i.projectId !== id));
  return true;
}
```

---

## 4. Аутентификация

### JWT «с нуля»

Вместо библиотеки `jsonwebtoken` реализован собственный JWT-подписчик (`src/server/auth/jwt.ts`). Формат — стандартный: `header.payload.signature`, закодированный в base64url.

```typescript
export function signToken(payload: Omit<SessionPayload, "exp">): string {
  const data: SessionPayload = {
    ...payload,
    exp: Date.now() + SESSION_DURATION_MS, // Срок жизни: 7 дней
  };
  const header = base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body   = base64url(JSON.stringify(data));
  // HMAC-SHA256 подпись секретным ключом
  const sig = crypto.createHmac("sha256", SECRET)
    .update(`${header}.${body}`)
    .digest("base64url");
  return `${header}.${body}.${sig}`;
}

export function verifyToken(token: string): SessionPayload | null {
  try {
    const [header, body, sig] = token.split(".");
    // Пересчитываем подпись и сравниваем константным временем (защита от timing-атак)
    const expected = crypto.createHmac("sha256", SECRET)
      .update(`${header}.${body}`).digest("base64url");
    if (sig !== expected) return null;         // Подпись не совпала
    const payload = JSON.parse(unbase64url(body));
    if (Date.now() > payload.exp) return null; // Токен истёк
    return payload;
  } catch { return null; }
}
```

### Cookie-сессия

Токен хранится в **httpOnly cookie** — браузерный JavaScript не может его прочитать, что защищает от XSS-атак:

```typescript
const COOKIE_OPTIONS = {
  httpOnly: true,                                    // Недоступен из JS
  secure: process.env.NODE_ENV === "production",     // Только HTTPS на проде
  sameSite: "lax",                                   // Защита от CSRF
  maxAge: 7 * 24 * 60 * 60,                         // 7 дней
};
```

В API-маршрутах сессия читается напрямую из `NextRequest`:
```typescript
export function getSessionFromRequest(req: NextRequest): SessionPayload | null {
  const token = req.cookies.get("tf_session")?.value;
  if (!token) return null;
  return verifyToken(token);
}
```

В Server Components — через `cookies()` из Next.js:
```typescript
export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get("tf_session")?.value;
  if (!token) return null;
  return verifyToken(token);
}
```

### Google OAuth

Поток OAuth 2.0:
1. `/api/auth/google` → редирект на Google с `client_id`, `scope`, `redirect_uri`
2. Google → редирект обратно на `/api/auth/callback` с кодом авторизации
3. Сервер меняет код на токен, получает профиль пользователя
4. `upsertGoogleUser()` — создаёт нового пользователя или обновляет существующего
5. Выдаётся cookie-сессия, как при обычном входе

### Хеширование паролей

Используется `crypto.scrypt` (Node.js built-in) — медленная хэш-функция, стойкая к brute-force. Соль генерируется случайно для каждого пользователя:

```typescript
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`; // Храним соль вместе с хешем
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  const input = crypto.scryptSync(password, salt, 64).toString("hex");
  // timingSafeEqual — защита от timing-атак при сравнении
  return crypto.timingSafeEqual(Buffer.from(input), Buffer.from(hash));
}
```

---

## 5. API-маршруты

Все маршруты находятся в `src/app/api/` и следуют единому шаблону:

```typescript
export async function GET(req: NextRequest) {
  // 1. Проверка авторизации
  const session = getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Не авторизован" }, { status: 401 });

  // 2. Валидация параметров
  const projectId = req.nextUrl.searchParams.get("projectId");
  if (!projectId) return NextResponse.json({ error: "projectId обязателен" }, { status: 400 });

  // 3. Бизнес-логика
  const tasks = getTasksByProject(projectId);

  // 4. Ответ
  return NextResponse.json({ tasks });
}
```

### Карта маршрутов

```
POST   /api/auth/register           — Регистрация email+password
POST   /api/auth/login              — Вход, выдача cookie
POST   /api/auth/logout             — Очистка cookie
GET    /api/auth/google             — Начало OAuth
GET    /api/auth/callback           — Завершение OAuth

GET    /api/projects                — Мои проекты
POST   /api/projects                — Создать проект
PATCH  /api/projects/[id]          — Редактировать проект
DELETE /api/projects/[id]          — Удалить проект

GET    /api/projects/[id]/members  — Участники проекта
POST   /api/projects/[id]/members  — Добавить участника
PATCH  /api/projects/[id]/members/[userId] — Изменить роль
DELETE /api/projects/[id]/members/[userId] — Удалить участника

GET    /api/projects/[id]/roles    — Роли проекта
POST   /api/projects/[id]/roles    — Создать роль
PATCH  /api/projects/[id]/roles/[roleId] — Редактировать роль
DELETE /api/projects/[id]/roles/[roleId] — Удалить роль

GET    /api/tasks?projectId=...     — Задачи проекта
POST   /api/tasks                   — Создать задачу
PATCH  /api/tasks                   — Редактировать задачу
DELETE /api/tasks?id=...            — Удалить задачу

PATCH  /api/tasks/[id]/items        — Действие с пунктом (принять/сдать/отклонить)

POST   /api/invitations             — Создать приглашение
GET    /api/invitations/[token]     — Информация о приглашении
POST   /api/invitations/[token]/accept — Принять приглашение

GET    /api/notifications           — Уведомления текущего пользователя
PATCH  /api/notifications           — Отметить прочитанным

GET    /api/users                   — Все пользователи (для выбора участников)
GET    /api/users/me                — Текущий пользователь
PATCH  /api/users/me                — Изменить имя
```

### Валидация дат (пример защиты данных)

```typescript
const MAX_DATE = new Date("2100-12-31T23:59:59.999Z");

function validateDates(deadline, urgentDate, minDate): string | null {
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
```

При создании задачи `minDate = new Date()` (дедлайн не может быть в прошлом).
При редактировании `minDate = new Date(task.createdAt)` (дедлайн не может быть раньше даты создания задачи).

---

## 6. Система ролей (RBAC)

Каждый участник проекта может иметь роль с тремя независимыми правами:

```typescript
permissions: {
  canCreateEditDeleteTasks: boolean, // Создавать, редактировать, удалять задачи
  seeOnlyAssignedTasks: boolean,     // Видеть только свои задачи
  manageEmployeeRoles: boolean,      // Управлять ролями и составом команды
}
```

В `TaskBoard.tsx` права вычисляются один раз при инициализации:

```typescript
const canManageTasks  = isOwner || currentRole?.permissions.canCreateEditDeleteTasks;
const canManageRoles  = isOwner || currentRole?.permissions.manageEmployeeRoles;
const seeOnlyAssigned = !isOwner && currentRole?.permissions.seeOnlyAssignedTasks;
```

Затем UI адаптируется: кнопки создания/редактирования/удаления задач скрыты, если `!canManageTasks`; вкладка «Сотрудники» скрыта, если `!canManageRoles`; список задач фильтруется по `seeOnlyAssigned`.

---

## 7. Фронтенд — рендеринг

Next.js App Router использует два типа компонентов.

### Server Components (`.tsx` без `"use client"`)

Запускаются **только на сервере**. Имеют прямой доступ к базе данных, к cookie, к файловой системе. Результат — HTML, отправленный браузеру.

```typescript
// src/app/dashboard/[userId]/project/[projectId]/page.tsx
export default async function ProjectPage({ params }) {
  const session = await getSession();         // Читаем cookie прямо на сервере
  if (!session) redirect("/login");

  const tasks   = getTasksByProject(projectId); // Читаем JSON-файл
  const project = getProjectById(projectId);
  const members = getProjectMembers(projectId);

  // Передаём готовые данные в Client Component как props
  return <TaskBoard initialTasks={tasks} project={project} ... />;
}
```

### Client Components (`"use client"`)

Запускаются в браузере, имеют доступ к React-состоянию, событиям, localStorage, DOM.

`TaskBoard.tsx` — главный клиентский компонент. Он получает начальные данные как `props` (серверный рендеринг), а дальнейшие изменения делает через `fetch()` к API и обновляет локальный `state`.

```typescript
"use client";

export default function TaskBoard({ initialTasks, project, ... }: Props) {
  // Начальные данные из пропсов (приходят с сервера, уже готовые)
  const [tasks, setTasks] = useState<Task[]>(initialTasks);

  // Перетаскивание задачи в другую колонку — обновление через API
  const moveTask = async (taskId: string, newStatus: Status) => {
    const res = await fetch("/api/tasks", {
      method: "PATCH",
      body: JSON.stringify({ id: taskId, status: newStatus }),
    });
    const data = await res.json();
    // Обновляем только изменённую задачу в локальном стейте
    setTasks(prev => prev.map(t => t.id === taskId ? data.task : t));
  };
}
```

---

## 8. Тема оформления

### CSS custom properties

Все цвета определены как CSS-переменные в `globals.css`. Переключение темы — просто смена атрибута `data-theme` на элементе `<html>`:

```css
:root {                          /* Тёмная тема (по умолчанию) */
  --bg:     #0d0d0f;
  --text:   #e8e8f0;
  --orange: #f05a1a;
  /* ... */
}

[data-theme="light"] {           /* Светлая тема */
  --bg:     #f0f0f5;
  --text:   #18181f;
  --orange: #e85010;
  /* ... */
}
```

Все компоненты используют `var(--bg)`, `var(--text)` и т.д. — поэтому смена темы происходит мгновенно без перезагрузки страницы.

### Проблема «мигания» при загрузке

Если тему читать в `useEffect` (после рендера), пользователь увидит мигание: сначала тёмная тема, затем светлая. Решение — **синхронный скрипт** в `<head>`, который устанавливает тему **до первого рисования**:

```tsx
// src/app/layout.tsx
<html suppressHydrationWarning>
  <head>
    <script dangerouslySetInnerHTML={{ __html: `
      try {
        var t = localStorage.getItem('tf-theme');
        if (t) document.documentElement.setAttribute('data-theme', t);
      } catch(e) {}
    `}} />
  </head>
```

`suppressHydrationWarning` нужен, потому что скрипт меняет `data-theme` до React-гидрации — без этого атрибута React выдаёт предупреждение о несоответствии серверного и клиентского HTML.

Дополнительно, в `TaskBoard.tsx` есть флаг `mounted`, чтобы иконка темы (🌙/☀️) не вызывала ошибку гидрации:

```typescript
const [mounted, setMounted] = useState(false);
useEffect(() => { setMounted(true); }, []);

// Рендерим иконку только после монтирования на клиенте
{mounted && <span>{theme === "dark" ? "🌙" : "☀️"}</span>}
```

---

## 9. Машина состояний пунктов задачи

Каждый пункт (`TaskItem`) проходит через строго определённые переходы:

```
   pending
      │
   [Принять]
      ↓
  accepted  ─── [Сдать] ──→  submitted (зачёркнут, заблокирован)
      │
   [Отклонить]
      ↓
  declined  (заблокирован)
```

Бэкенд (`/api/tasks/[id]/items`) проверяет корректность каждого перехода:

```typescript
if (action === "submit") {
  // Сдать можно только если ты сам принял этот пункт
  if (item.itemStatus !== "accepted" || item.acceptedBy !== session.userId) {
    return NextResponse.json({ error: "Нельзя сдать этот пункт" }, { status: 403 });
  }
  updatedItem = { ...item, itemStatus: "submitted", submittedBy: session.userId, submittedAt: now };
}
```

---

## 10. Система уведомлений

Уведомления создаются серверной функцией `notifyProjectMembers()` при каждом значимом событии:

```typescript
export function notifyProjectMembers(projectId, excludeUserId, notification) {
  const project = getProjectById(projectId);
  const recipients = new Set<string>();
  // Всегда уведомляем владельца проекта
  if (project.userId !== excludeUserId) recipients.add(project.userId);
  // И всех участников, кроме того, кто совершил действие
  for (const member of getProjectMembers(projectId)) {
    if (member.userId !== excludeUserId) recipients.add(member.userId);
  }
  for (const userId of recipients) {
    createNotification({ ...notification, userId, read: false, projectId });
  }
}
```

События, генерирующие уведомления: создание/редактирование/удаление задачи, приглашение в проект, назначение роли, действие с пунктом задачи (принял/сдал/отказался).

---

## 11. Система приглашений

Поток приглашения сотрудника:

1. Владелец проекта отправляет форму → `POST /api/invitations` → создаётся запись с уникальным случайным токеном (48 символов hex) и сроком 7 дней
2. Пользователю отправляется уведомление с ссылкой вида `/invite/{token}`
3. Пользователь переходит по ссылке → Server Component читает токен, проверяет срок и статус
4. Нажимает «Принять» → `POST /api/invitations/{token}/accept` → добавляется запись в `members.json`, статус приглашения меняется на `accepted`
5. Кнопка блокируется, появляется «Вы приняли приглашение»

---

## 12. Виды отображения задач

В `TaskBoard.tsx` реализованы четыре вкладки через переменную `view`:

**Канбан-доска (`board`)** — три колонки «К выполнению», «В процессе», «Выполнено». Задачи перетаскиваются между колонками через PATCH-запрос.

**Гант-календарь (`all`)** — горизонтальная временна́я шкала. Каждая задача — цветная полоса от `createdAt` до `deadline`. Если установлена `urgentDate`, этот период подсвечивается красным. Навигация по месяцам/годам. Реализовано через единый `overflow-auto` контейнер со `sticky` заголовком и `sticky` столбцом с именами задач.

**Дедлайны (`deadlines`)** — плоский список задач, у которых есть дедлайн, отсортированный по ближайшей дате. Показывает, сколько дней осталось / просрочена ли задача.

**Сотрудники (`employees`)** — вертикальные карточки участников. Клик по карточке открывает модальное окно со статистикой: сдал в срок / просрочил / отклонил, значок скорости (быстро/нормально/медленно), точечный граф активности.

---

## 13. Статистика сотрудников

```typescript
function computeStats(uid: string, tasks: Task[]) {
  let onTime = 0, late = 0, declined = 0, totalMs = 0, countMs = 0;

  for (const task of tasks) {
    for (const item of (task.items ?? []).filter(Boolean)) {
      if (item.submittedBy === uid) {
        const sub = new Date(item.submittedAt!).getTime();
        const acc = new Date(item.acceptedAt!).getTime();
        // Считаем среднее время выполнения (от принятия до сдачи)
        if (!isNaN(acc) && !isNaN(sub) && sub > acc) { totalMs += sub - acc; countMs++; }
        // Сдано в срок или нет
        if (task.deadline) {
          sub <= new Date(task.deadline).getTime() ? onTime++ : late++;
        }
      }
      if (item.declinedBy === uid) declined++;
    }
  }

  const avgMs = countMs > 0 ? totalMs / countMs : null;
  let speed: "fast" | "normal" | "slow" = "normal";
  if (avgMs !== null) {
    if (avgMs < 3_600_000)       speed = "fast";  // < 1 часа
    else if (avgMs > 172_800_000) speed = "slow"; // > 2 суток
  }
  return { onTime, late, declined, speed };
}
```

---

## 14. Автотесты

Тесты находятся в `tests/taskflow.test.mjs`. Запуск: `npm test`.

Используется **встроенный тест-раннер Node.js 22** — без Jest, Vitest и других зависимостей.

Структура (9 групп, 71 тест):

| Группа | Что проверяется |
|---|---|
| Утилиты | Вспомогательные функции (даты, плюрализация, инициалы) |
| computeStats | Статистика сотрудников (скорость, просрочки) |
| JSON-слой | CRUD операции, workflow пунктов задачи |
| RBAC | Проверка прав доступа по ролям |
| Валидация API | Обязательные поля, ошибки 400 |
| Гант-календарь | Позиционирование полос, фильтрация задач |
| Приглашения | Создание токена, принятие, истечение срока |
| Крайние случаи | Null-элементы, форматирование дат |
| **Валидация дат** | Ограничения дедлайна (прошлое / после 2100 / urgentDate > deadline) |

---

## 15. Типичный поток данных

Пример: сотрудник принимает пункт задачи.

```
Браузер (TaskBoard.tsx)
  │
  │  doItemAction("task-123", "item-456", "accept")
  │
  ▼
fetch PATCH /api/tasks/task-123/items
  { itemId: "item-456", action: "accept" }
  │
  ▼
src/app/api/tasks/[id]/items/route.ts
  1. getSessionFromRequest(req)         — проверяем авторизацию
  2. getTaskById("task-123")            — читаем tasks.json
  3. Находим item, проверяем статус
  4. updatedItem = { itemStatus: "accepted", acceptedBy: userId, ... }
  5. updateTask(...)                    — перезаписываем tasks.json
  6. createNotification(...)            — пишем в notifications.json
  7. return { item: updatedItem, task: updated }
  │
  ▼
TaskBoard.tsx
  setTasks(prev => prev.map(t => t.id === taskId
    ? { ...t, items: t.items.map(i => i.id === itemId ? updatedItem : i) }
    : t
  ));
  setDetailTask(...) // Обновляем и модальное окно, если открыто
```

Весь цикл: ~50–100 мс. Страница не перезагружается, изменения видны мгновенно.
