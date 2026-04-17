"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import Link from "next/link";
import type { Task, Project, TaskItem, Role, ProjectMember, Notification } from "@/server/db/database";

type Status     = Task["status"];
type Complexity = Task["complexity"];

const COLUMNS: { key: Status; label: string; color: string }[] = [
  { key: "todo",        label: "К выполнению", color: "var(--muted)"  },
  { key: "in_progress", label: "В процессе",   color: "var(--orange)" },
  { key: "done",        label: "Выполнено",     color: "#60c890"       },
];
const COMPLEXITY: Record<Complexity, { bg: string; color: string; label: string }> = {
  easy:   { bg: "rgba(80,140,255,.15)", color: "#80b0ff", label: "Лёгкая"  },
  medium: { bg: "rgba(255,200,80,.15)", color: "#ffd080", label: "Средняя" },
  hard:   { bg: "rgba(255,80,80,.15)",  color: "#ff8080", label: "Сложная" },
};
const MONTH_NAMES = ["Январь","Февраль","Март","Апрель","Май","Июнь","Июль","Август","Сентябрь","Октябрь","Ноябрь","Декабрь"];

interface UserInfo { id: string; name: string; email: string; image?: string; }
interface EnrichedMember extends ProjectMember { user: UserInfo; role: Role | null; }
interface FormItem extends TaskItem { _key: string; }
interface TaskForm {
  title: string; items: FormItem[]; complexity: Complexity;
  deadline: string; urgentDate: string; maxParticipants: number; participants: string[];
}
interface RoleForm {
  name: string; description: string;
  permissions: { canCreateEditDeleteTasks: boolean; seeOnlyAssignedTasks: boolean; manageEmployeeRoles: boolean };
}

const defaultForm = (): TaskForm => ({ title:"", items:[], complexity:"medium", deadline:"", urgentDate:"", maxParticipants:1, participants:[] });
const defaultRoleForm = (): RoleForm => ({ name:"", description:"", permissions:{ canCreateEditDeleteTasks:false, seeOnlyAssignedTasks:false, manageEmployeeRoles:false } });
const taskToForm = (t: Task): TaskForm => ({
  title: t.title, items: (t.items??[]).filter(Boolean).map(i=>({...i, _key:i.id})),
  complexity: t.complexity??"medium", deadline: t.deadline?t.deadline.substring(0,10):"",
  urgentDate: t.urgentDate?t.urgentDate.substring(0,10):"",
  maxParticipants: t.maxParticipants??1, participants: t.participants??[],
});

type View = "board"|"all"|"deadlines"|"employees";
type NotifType = Notification["type"];

interface Props {
  initialTasks: Task[]; project: Project; allProjects: Project[];
  userId: string; userName: string; userEmail: string; userImage?: string;
  isOwner: boolean; currentRole: Role | null;
  initialMembers: EnrichedMember[]; initialRoles: Role[]; initialNotifications: Notification[];
}

const iC = "w-full px-4 py-2.5 rounded-xl border text-sm outline-none transition-colors duration-150";
const iS = { backgroundColor:"var(--bg3)", borderColor:"var(--border)", color:"var(--text)" };
const fB = (e:React.FocusEvent<HTMLInputElement|HTMLTextAreaElement>) => (e.currentTarget.style.borderColor="var(--orange)");
const bB = (e:React.FocusEvent<HTMLInputElement|HTMLTextAreaElement>) => (e.currentTarget.style.borderColor="var(--border)");

function uInit(name:string){ return name.split(" ").slice(0,2).map(w=>w[0]?.toUpperCase()??"").join(""); }
function pluralRu(n:number,one:string,few:string,many:string){ const m10=n%10,m100=n%100; if(m100>=11&&m100<=14)return`${n} ${many}`; if(m10===1)return`${n} ${one}`; if(m10>=2&&m10<=4)return`${n} ${few}`; return`${n} ${many}`; }
function permCount(role:Role|null){ if(!role)return 0; const p=role.permissions; return(p.canCreateEditDeleteTasks?1:0)+(p.manageEmployeeRoles?1:0)+(p.seeOnlyAssignedTasks?1:0); }

function computeStats(uid:string, tasks:Task[]){
  let onTime=0, late=0, declined=0, totalMs=0, countMs=0;
  for(const t of tasks){
    for(const item of (t.items??[]).filter(Boolean)){
      if(item.submittedBy===uid){
        const sub=item.submittedAt?new Date(item.submittedAt).getTime():NaN;
        const acc=item.acceptedAt?new Date(item.acceptedAt).getTime():NaN;
        if(!isNaN(acc)&&!isNaN(sub)&&sub>acc){ totalMs+=sub-acc; countMs++; }
        if(t.deadline&&!isNaN(sub)){ sub<=new Date(t.deadline).getTime()?onTime++:late++; }
        else { onTime++; }
      }
      if(item.declinedBy===uid) declined++;
    }
  }
  const avgMs=countMs>0?totalMs/countMs:null;
  let speed:"fast"|"normal"|"slow"="normal";
  if(avgMs!==null){ if(avgMs<3600000)speed="fast"; else if(avgMs>86400000*2)speed="slow"; }
  else if(onTime+late+declined===0) speed="normal";
  else speed=(late+declined)/(onTime+late+declined+0.001)>0.5?"slow":"normal";
  return{onTime,late,declined,speed};
}

const NOTIF_ICON: Record<NotifType,string> = {
  task_created:"✅", task_updated:"✏️", task_deleted:"🗑️",
  project_invitation:"📨", role_assigned:"🎖️",
};

export default function TaskBoard({
  initialTasks, project, allProjects, userId, userName, userEmail, userImage,
  isOwner, currentRole, initialMembers, initialRoles, initialNotifications,
}: Props) {

  /* ─── toasts ─── */
  const [toasts, setToasts] = useState<{id:string;msg:string;type:"success"|"error"|"info"}[]>([]);
  const addToast = useCallback((msg:string, type:"success"|"error"|"info"="info")=>{
    const id = Math.random().toString(36).slice(2);
    setToasts(p=>[...p,{id,msg,type}]);
    setTimeout(()=>setToasts(p=>p.filter(t=>t.id!==id)),3500);
  },[]);

  /* ─── confirm modal ─── */
  const [confirmModal, setConfirmModal] = useState<{msg:string;onOk:()=>void}|null>(null);
  const showConfirm = useCallback((msg:string, onOk:()=>void)=>setConfirmModal({msg,onOk}),[]);

  /* ─── core state ─── */
  const [tasks, setTasks]       = useState<Task[]>(initialTasks);
  const [members, setMembers]   = useState<EnrichedMember[]>(initialMembers);
  const [roles, setRoles]       = useState<Role[]>(initialRoles);
  const [notifs, setNotifs]     = useState<Notification[]>(initialNotifications);
  const [allUsers, setAllUsers] = useState<UserInfo[]>([]);
  const [view, setView]         = useState<View>("board");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  /* ─── theme / settings ─── */
  const [theme, setTheme]               = useState<"dark"|"light">("dark");
  const [mounted, setMounted]           = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsName, setSettingsName] = useState(userName);
  const [settingsNameSaving, setSettingsNameSaving] = useState(false);

  useEffect(()=>{
    setMounted(true);
    const saved = localStorage.getItem("tf-theme") as "dark"|"light"|null;
    if(saved){ setTheme(saved); document.documentElement.setAttribute("data-theme",saved); }
  },[]);

  const toggleTheme=()=>{
    const next=theme==="dark"?"light":"dark";
    setTheme(next);
    localStorage.setItem("tf-theme",next);
    document.documentElement.setAttribute("data-theme",next);
  };

  const saveName=async()=>{
    if(!settingsName.trim()||settingsName.trim()===userName) return;
    setSettingsNameSaving(true);
    try{
      const res=await fetch("/api/users/me",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:settingsName.trim()})});
      const d=await res.json();
      if(res.ok) addToast("Имя обновлено","success");
      else addToast(d.error||"Ошибка","error");
    }catch{ addToast("Ошибка сети","error"); }
    finally{ setSettingsNameSaving(false); }
  };

  /* ─── notifications panel ─── */
  const [showNotifs, setShowNotifs] = useState(false);

  /* ─── task detail modal ─── */
  const [detailTask, setDetailTask] = useState<Task|null>(null);

  /* ─── employee stats modal ─── */
  const [statsTarget, setStatsTarget] = useState<{user:UserInfo;member:EnrichedMember|null}|null>(null);

  /* ─── gantt ─── */
  const [ganttMonth, setGanttMonth] = useState(new Date().getMonth());
  const [ganttYear,  setGanttYear]  = useState(new Date().getFullYear());

  /* ─── add employees modal ─── */
  const [showAddEmp, setShowAddEmp] = useState(false);
  const [empSearch, setEmpSearch]   = useState("");
  const [empResults, setEmpResults] = useState<UserInfo[]>([]);
  const [empSelectedUser, setEmpSelectedUser] = useState<UserInfo|null>(null);
  const [empSelectedRole, setEmpSelectedRole] = useState("");
  const [empLinkCopied, setEmpLinkCopied]     = useState(false);
  const [empSending, setEmpSending]           = useState(false);
  const [empErr, setEmpErr]                   = useState("");

  /* ─── role modal ─── */
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [editingRole, setEditingRole]     = useState<Role|null>(null);
  const [roleForm, setRoleForm]           = useState<RoleForm>(defaultRoleForm());
  const [roleErr, setRoleErr]             = useState("");
  const [roleSaving, setRoleSaving]       = useState(false);

  /* ─── task form ─── */
  const [activeForm, setActiveForm] = useState<{mode:"create"|"edit"; taskId?:string}|null>(null);
  const [formValues, setFormValues] = useState<TaskForm>(defaultForm());
  const [formErr, setFormErr]       = useState("");
  const [formSaving, setFormSaving] = useState(false);

  /* ─── drag ─── */
  const [dragId, setDragId]             = useState<string|null>(null);
  const [dragOverCol, setDragOverCol]   = useState<Status|null>(null);
  const touchDragIdRef  = useRef<string|null>(null);
  const touchOverColRef = useRef<Status|null>(null);
  const [touchActive, setTouchActive]       = useState(false);
  const [touchOverCol, setTouchOverColState]= useState<Status|null>(null);
  const ghostRef    = useRef<HTMLDivElement>(null);
  const colDropRefs = useRef<Partial<Record<Status,HTMLDivElement>>>({});

  /* ─── derived permissions ─── */
  const canManageTasks = isOwner || currentRole?.permissions.canCreateEditDeleteTasks === true;
  const canManageRoles = isOwner || currentRole?.permissions.manageEmployeeRoles === true;

  /* ─── load all users ─── */
  useEffect(() => {
    fetch("/api/users").then(r=>r.json()).then(d=>{ if(d.users) setAllUsers(d.users); }).catch(()=>{});
  }, []);

  /* ─── search users for invite ─── */
  useEffect(() => {
    if (!empSearch.trim()) { setEmpResults([]); return; }
    const memberIds = new Set([...members.map(m=>m.userId), project.userId]);
    const q = empSearch.toLowerCase();
    const found = allUsers.filter(u =>
      !memberIds.has(u.id) && (u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q))
    );
    setEmpResults(found);
  }, [empSearch, allUsers, members, project.userId]);

  /* ─── touch DnD ─── */
  const moveTaskById = useCallback(async (taskId:string, status:Status) => {
    const task = tasks.find(t=>t.id===taskId);
    if (!task || task.status===status) return;
    const res = await fetch("/api/tasks",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:taskId,status})});
    if (res.ok) setTasks(prev=>prev.map(t=>t.id===taskId?{...t,status}:t));
  }, [tasks]);
  const moveTaskRef = useRef(moveTaskById);
  useEffect(()=>{moveTaskRef.current=moveTaskById;},[moveTaskById]);

  useEffect(()=>{
    const onMove=(e:TouchEvent)=>{ if(!touchDragIdRef.current)return; e.preventDefault();
      const t=e.touches[0];
      if(ghostRef.current){ghostRef.current.style.left=`${t.clientX-80}px`;ghostRef.current.style.top=`${t.clientY-25}px`;}
      let found:Status|null=null;
      for(const col of ["todo","in_progress","done"] as Status[]){const el=colDropRefs.current[col];if(!el)continue;const r=el.getBoundingClientRect();if(t.clientX>=r.left&&t.clientX<=r.right&&t.clientY>=r.top&&t.clientY<=r.bottom){found=col;break;}}
      touchOverColRef.current=found; setTouchOverColState(found);
    };
    const onEnd=async()=>{ const tid=touchDragIdRef.current; const col=touchOverColRef.current;
      touchDragIdRef.current=null; touchOverColRef.current=null; setTouchActive(false); setTouchOverColState(null);
      if(tid&&col) await moveTaskRef.current(tid,col);
    };
    document.addEventListener("touchmove",onMove,{passive:false});
    document.addEventListener("touchend",onEnd);
    return()=>{document.removeEventListener("touchmove",onMove);document.removeEventListener("touchend",onEnd);};
  },[]);

  const startTouchDrag=(taskId:string,x:number,y:number)=>{
    touchDragIdRef.current=taskId; setTouchActive(true);
    if(ghostRef.current){ghostRef.current.style.left=`${x-80}px`;ghostRef.current.style.top=`${y-25}px`;}
  };
  const onDragStart=(e:React.DragEvent,id:string)=>{setDragId(id);e.dataTransfer.effectAllowed="move";};
  const onDragEnd=()=>{setDragId(null);setDragOverCol(null);};
  const onDragOver=(e:React.DragEvent,col:Status)=>{e.preventDefault();setDragOverCol(col);};
  const onDrop=async(e:React.DragEvent,col:Status)=>{e.preventDefault();if(dragId)await moveTaskById(dragId,col);setDragId(null);setDragOverCol(null);};
  const moveDir=async(task:Task,dir:1|-1)=>{const o:Status[]=["todo","in_progress","done"];const n=o[o.indexOf(task.status)+dir];if(n)await moveTaskById(task.id,n);};

  const deleteTask=async(id:string)=>{const res=await fetch(`/api/tasks?id=${id}`,{method:"DELETE"});if(res.ok)setTasks(p=>p.filter(t=>t.id!==id));};
  const isUrgent=(task:Task)=>{if(!task.urgentDate)return false;const u=new Date(task.urgentDate);u.setHours(0,0,0,0);const n=new Date();n.setHours(0,0,0,0);return n>=u;};

  /* ─── item workflow ─── */
  const doItemAction=async(taskId:string,itemId:string,action:"accept"|"submit"|"decline")=>{
    try{
      const res=await fetch(`/api/tasks/${taskId}/items`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({itemId,action,userId})});
      const d=await res.json();
      if(!res.ok){addToast(d.error||"Ошибка","error");return;}
      const updItem:TaskItem=d.item;
      const patchTasks=(prev:Task[])=>prev.map(t=>t.id===taskId?{...t,items:(t.items??[]).filter(Boolean).map(i=>i.id===itemId?updItem:i)}:t);
      setTasks(patchTasks);
      setDetailTask(prev=>prev?.id===taskId?{...prev,items:(prev.items??[]).map(i=>i.id===itemId?updItem:i)}:prev);
      addToast(action==="accept"?"Пункт принят":action==="submit"?"Пункт сдан":"Пункт отклонён","success");
    }catch{addToast("Ошибка сети","error");}
  };

  /* ─── notifications ─── */
  const unreadCount = notifs.filter(n=>!n.read).length;
  const openNotifs  = async()=>{
    setShowNotifs(true);
    if(unreadCount>0){
      await fetch("/api/notifications",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({markAllRead:true})});
      setNotifs(p=>p.map(n=>({...n,read:true})));
    }
  };

  /* ─── invite ─── */
  const sendInvite=async()=>{
    if(!empSelectedUser){setEmpErr("Выберите пользователя");return;}
    setEmpSending(true); setEmpErr("");
    try{
      const res=await fetch("/api/invitations",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({projectId:project.id,targetUserId:empSelectedUser.id,roleId:empSelectedRole||undefined})});
      if(!res.ok){const d=await res.json();setEmpErr(d.error||"Ошибка");return;}
      setEmpSelectedUser(null); setEmpSearch(""); setEmpSelectedRole(""); setEmpErr("");
      addToast(`Приглашение отправлено ${empSelectedUser.name}`,"success");
    }catch{setEmpErr("Ошибка сети");}
    finally{setEmpSending(false);}
  };

  const generateLink=async()=>{
    try{
      const res=await fetch("/api/invitations",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({projectId:project.id,roleId:empSelectedRole||undefined})});
      const data=await res.json();
      if(!res.ok){setEmpErr(data.error||"Ошибка");return;}
      const link=`${window.location.origin}/invite/${data.token}`;
      await navigator.clipboard.writeText(link);
      setEmpLinkCopied(true); setTimeout(()=>setEmpLinkCopied(false),3000);
    }catch{setEmpErr("Ошибка генерации ссылки");}
  };

  /* ─── roles CRUD ─── */
  const openCreateRole=()=>{setEditingRole(null);setRoleForm(defaultRoleForm());setRoleErr("");setShowRoleModal(true);};
  const openEditRole=(role:Role)=>{setEditingRole(role);setRoleForm({name:role.name,description:role.description,permissions:{...role.permissions}});setRoleErr("");setShowRoleModal(true);};
  const saveRole=async(e:React.FormEvent)=>{
    e.preventDefault(); setRoleErr("");
    if(!roleForm.name.trim()){setRoleErr("Введите название");return;}
    if(roleForm.description.length>200){setRoleErr("Описание до 200 символов");return;}
    setRoleSaving(true);
    try{
      const isEdit=!!editingRole;
      const url=isEdit?`/api/projects/${project.id}/roles/${editingRole!.id}`:`/api/projects/${project.id}/roles`;
      const res=await fetch(url,{method:isEdit?"PATCH":"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({name:roleForm.name.trim(),description:roleForm.description,permissions:roleForm.permissions})});
      const data=await res.json();
      if(!res.ok){setRoleErr(data.error||"Ошибка");return;}
      setRoles(p=>isEdit?p.map(r=>r.id===editingRole!.id?data.role:r):[...p,data.role]);
      setShowRoleModal(false);
    }catch{setRoleErr("Ошибка сети");}
    finally{setRoleSaving(false);}
  };
  const deleteRole=(roleId:string)=>{
    showConfirm("Удалить эту роль? Все участники с этой ролью потеряют её.",async()=>{
      const res=await fetch(`/api/projects/${project.id}/roles/${roleId}`,{method:"DELETE"});
      if(res.ok){setRoles(p=>p.filter(r=>r.id!==roleId)); setMembers(p=>p.map(m=>m.roleId===roleId?{...m,roleId:null,role:null}:m));}
    });
  };
  const changeMemberRole=async(memberUserId:string,roleId:string)=>{
    const res=await fetch(`/api/projects/${project.id}/members/${memberUserId}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({roleId:roleId||null})});
    if(res.ok){const role=roles.find(r=>r.id===roleId)??null; setMembers(p=>p.map(m=>m.userId===memberUserId?{...m,roleId:roleId||null,role}:m));}
  };
  const removeMember=(memberUserId:string)=>{
    showConfirm("Удалить сотрудника из проекта?",async()=>{
      const res=await fetch(`/api/projects/${project.id}/members/${memberUserId}`,{method:"DELETE"});
      if(res.ok) setMembers(p=>p.filter(m=>m.userId!==memberUserId));
    });
  };

  /* ─── task form ─── */
  const openCreate=()=>{if(!canManageTasks)return;setFormValues(defaultForm());setFormErr("");setActiveForm({mode:"create"});};
  const openEdit=(task:Task)=>{if(!canManageTasks)return;setFormValues(taskToForm(task));setFormErr("");setActiveForm({mode:"edit",taskId:task.id});};
  const closeForm=()=>setActiveForm(null);
  const addItem=()=>{if(formValues.items.length>=10)return;const id=crypto.randomUUID?crypto.randomUUID():`i${Date.now()}`;setFormValues(f=>({...f,items:[...f.items,{id,_key:id,title:"",description:""}]}));};
  const removeItem=(key:string)=>setFormValues(f=>({...f,items:f.items.filter(i=>i._key!==key)}));
  const updateItem=(key:string,field:"title"|"description",val:string)=>setFormValues(f=>({...f,items:f.items.map(i=>i._key===key?{...i,[field]:val}:i)}));
  const togglePart=(uid:string)=>setFormValues(f=>({...f,participants:f.participants.includes(uid)?f.participants.filter(id=>id!==uid):[...f.participants,uid]}));

  const handleFormSubmit=async(e:React.FormEvent)=>{
    e.preventDefault(); setFormErr("");
    if(!formValues.title.trim()){setFormErr("Введите название задачи");return;}

    /* ── date validation ── */
    const today = new Date(); today.setHours(0,0,0,0);
    const MAX_DATE_STR = "2100-12-31";
    if(formValues.deadline){
      const dl=new Date(formValues.deadline);
      const isEditing = activeForm?.mode==="edit" && activeForm.taskId;
      const editTask = isEditing ? tasks.find(t=>t.id===activeForm.taskId) : null;
      const minDate = editTask ? new Date(editTask.createdAt) : today;
      minDate.setHours(0,0,0,0);
      if(dl<minDate){
        setFormErr(isEditing?"Дедлайн не может быть раньше даты создания задачи":"Дедлайн не может быть раньше сегодняшней даты");
        return;
      }
      if(formValues.deadline>MAX_DATE_STR){setFormErr("Дедлайн не может быть позже 2100 года");return;}
    }
    if(formValues.urgentDate){
      if(formValues.urgentDate>MAX_DATE_STR){setFormErr("Дата «Срочно» не может быть позже 2100 года");return;}
      if(formValues.deadline&&formValues.urgentDate>formValues.deadline){setFormErr("Дата «Срочно» не может быть позже дедлайна");return;}
    }

    const big=formValues.items.find(i=>i.description.length>200);
    if(big){setFormErr(`Описание пункта "${big.title||"без названия"}" превышает 200 символов`);return;}
    setFormSaving(true);
    try{
      const payload={title:formValues.title.trim(),items:formValues.items.map(({id,title,description})=>({id,title,description})),
        complexity:formValues.complexity,deadline:formValues.deadline||null,urgentDate:formValues.urgentDate||null,
        maxParticipants:formValues.maxParticipants,participants:formValues.participants,projectId:project.id};
      if(activeForm?.mode==="create"){
        const res=await fetch("/api/tasks",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
        const data=await res.json(); if(!res.ok){setFormErr(data.error||"Ошибка");return;}
        setTasks(p=>[...p,data.task]); closeForm();
      }else if(activeForm?.mode==="edit"&&activeForm.taskId){
        const res=await fetch("/api/tasks",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:activeForm.taskId,...payload})});
        const data=await res.json(); if(!res.ok){setFormErr(data.error||"Ошибка");return;}
        setTasks(p=>p.map(t=>t.id===activeForm.taskId?data.task:t)); closeForm();
      }
    }catch(err){setFormErr("Ошибка сети: "+String(err));}
    finally{setFormSaving(false);}
  };

  /* ─── computed ─── */
  const ownerUser=allUsers.find(u=>u.id===project.userId)??{id:project.userId,name:isOwner?userName:"Владелец",email:isOwner?userEmail:"",image:isOwner?userImage:undefined};
  const eligibleParticipants:UserInfo[]=[ownerUser,...members.map(m=>m.user)].filter((u,i,a)=>a.findIndex(x=>x.id===u.id)===i);
  const sortedMembers=[...members].sort((a,b)=>{ const pa=permCount(a.role),pb=permCount(b.role); if(pa!==pb)return pb-pa; return a.user.name.localeCompare(b.user.name,"ru"); });
  const deadlineTasks=tasks.filter(t=>t.deadline).sort((a,b)=>new Date(a.deadline!).getTime()-new Date(b.deadline!).getTime());

  /* ─── Gantt helpers ─── */
  const ganttDays = new Date(ganttYear, ganttMonth+1, 0).getDate();
  const ganttStart = new Date(ganttYear, ganttMonth, 1).getTime();
  const ganttEnd   = new Date(ganttYear, ganttMonth, ganttDays, 23, 59, 59).getTime();
  const ganttTasks = tasks.filter(t=>{
    const created = new Date(t.createdAt).getTime();
    const deadline = t.deadline ? new Date(t.deadline).getTime() : ganttEnd;
    return created <= ganttEnd && deadline >= ganttStart;
  });
  const prevGantt=()=>{ if(ganttMonth===0){setGanttMonth(11);setGanttYear(y=>y-1);}else setGanttMonth(m=>m-1); };
  const nextGantt=()=>{ if(ganttMonth===11){setGanttMonth(0);setGanttYear(y=>y+1);}else setGanttMonth(m=>m+1); };
  const DAY_W=28; // px per day column

  /* ─── NavItem ─── */
  const NavItem=({icon,label,active,badge,onClick}:{icon:string;label:string;active?:boolean;badge?:number;onClick?:()=>void})=>(
    <button onClick={onClick}
      className="flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium text-left w-full transition-colors duration-150 relative"
      style={active?{backgroundColor:"var(--orange)",color:"#fff"}:{color:"var(--muted)",background:"transparent"}}
      onMouseEnter={e=>{if(!active)e.currentTarget.style.backgroundColor="var(--bg3)";}}
      onMouseLeave={e=>{if(!active)e.currentTarget.style.backgroundColor="transparent";}}>
      <span className="text-base w-5 text-center flex-shrink-0">{icon}</span>
      <span className="flex-1">{label}</span>
      {badge!==undefined&&badge>0&&<span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full flex-shrink-0" style={{backgroundColor:active?"rgba(255,255,255,0.3)":"rgba(255,80,80,0.2)",color:active?"#fff":"#ff8080"}}>{badge}</span>}
    </button>
  );

  /* ─── renderTaskCard ─── */
  const renderTaskCard=(task:Task,col:Status)=>{
    const cx=COMPLEXITY[task.complexity??"medium"];
    const isDragging=dragId===task.id||(touchActive&&touchDragIdRef.current===task.id);
    const urgent=isUrgent(task);
    const items=(task.items??[]).filter(Boolean);
    return(
      <div key={task.id} draggable
        onDragStart={e=>onDragStart(e,task.id)} onDragEnd={onDragEnd}
        onTouchStart={e=>{const t=e.touches[0];startTouchDrag(task.id,t.clientX,t.clientY);}}
        onClick={()=>setDetailTask(task)}
        className="rounded-xl p-3 border group cursor-pointer select-none"
        style={{backgroundColor:"var(--card)",borderColor:urgent?"rgba(255,80,80,0.5)":"var(--border)",
          borderLeft:col==="in_progress"?"3px solid var(--orange)":undefined,
          opacity:isDragging?0.35:col==="done"?0.72:1,touchAction:"none",transition:"opacity 0.15s,border-color 0.15s"}}>
        <div className="flex items-start gap-2 mb-2">
          <div className="text-[13px] font-semibold leading-snug flex-1">{task.title}</div>
          {urgent&&<span className="text-[10px] font-bold px-1.5 py-[2px] rounded-full flex-shrink-0" style={{background:"rgba(255,80,80,.2)",color:"#ff8080"}}>Срочно</span>}
        </div>
        {items.length>0&&<div className="text-[11px] mb-2 flex items-center gap-1" style={{color:"var(--muted)"}}><span>📋</span><span>{pluralRu(items.length,"пункт","пункта","пунктов")}</span></div>}
        {task.deadline&&<div className="text-[11px] mb-2 flex items-center gap-1" style={{color:"var(--muted)"}}><span>📅</span><span>{new Date(task.deadline).toLocaleDateString("ru-RU",{day:"numeric",month:"short"})}</span></div>}
        <div className="flex items-center justify-between gap-2 mt-1">
          <span className="px-2 py-[2px] rounded-full text-[10px] font-bold flex-shrink-0" style={{background:cx.bg,color:cx.color}}>{cx.label}</span>
          {(task.participants??[]).length>0&&<span className="text-[10px]" style={{color:"var(--muted)"}}>👥 {(task.participants??[]).length}/{task.maxParticipants??1}</span>}
        </div>
        {canManageTasks&&(
          <div className="flex gap-1 mt-2 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity duration-150"
            onClick={e=>e.stopPropagation()}>
            <button onClick={e=>{e.stopPropagation();openEdit(task);}} title="Редактировать" className="text-[11px] w-7 h-7 flex items-center justify-center rounded-lg border" style={{borderColor:"var(--border)",color:"#80b0ff",background:"transparent"}}>✎</button>
            {col!=="todo"&&<button onClick={e=>{e.stopPropagation();moveDir(task,-1);}} title="Назад" className="text-[11px] w-7 h-7 flex items-center justify-center rounded-lg border" style={{borderColor:"var(--border)",color:"var(--muted)",background:"transparent"}}>←</button>}
            {col!=="done"&&<button onClick={e=>{e.stopPropagation();moveDir(task,1);}} title="Вперёд" className="text-[11px] w-7 h-7 flex items-center justify-center rounded-lg border" style={{borderColor:"var(--border)",color:"var(--orange)",background:"transparent"}}>→</button>}
            <button onClick={e=>{e.stopPropagation();showConfirm("Удалить задачу?",()=>deleteTask(task.id));}} title="Удалить" className="text-[11px] w-7 h-7 flex items-center justify-center rounded-lg border" style={{borderColor:"var(--border)",color:"#ff8080",background:"transparent"}}>✕</button>
          </div>
        )}
      </div>
    );
  };

  /* ─── render item in detail modal ─── */
  const renderDetailItem=(item:TaskItem|null|undefined, taskId:string, idx:number)=>{
    if(!item) return null;
    const st=item.itemStatus??"pending";
    const myAccept=st==="accepted"&&item.acceptedBy===userId;
    const submitted=st==="submitted";
    const declined=st==="declined";
    const isParticipant=(detailTask?.participants??[]).includes(userId)||isOwner;
    return(
      <div key={item.id} className="p-3 rounded-xl border flex flex-col gap-2"
        style={{backgroundColor:"var(--bg3)",borderColor:submitted?"rgba(96,200,144,.3)":declined?"rgba(255,80,80,.2)":"var(--border)",
          opacity:submitted||declined?0.85:1}}>
        <div className="flex items-start gap-2">
          <span className="text-xs font-bold w-5 flex-shrink-0 text-center pt-0.5" style={{color:"var(--muted)"}}>{idx+1}</span>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-semibold" style={{textDecoration:submitted?"line-through":"none",color:submitted?"var(--muted)":declined?"var(--muted)":"var(--text)"}}>
              {item.title||"Без названия"}
            </div>
            {item.description&&<div className="text-xs mt-0.5 leading-relaxed" style={{color:"var(--muted)"}}>{item.description}</div>}
          </div>
          {submitted&&<span className="text-[10px] font-bold px-2 py-0.5 rounded-full flex-shrink-0" style={{backgroundColor:"rgba(96,200,144,.15)",color:"#60c890"}}>Сдано</span>}
          {declined&&<span className="text-[10px] font-bold px-2 py-0.5 rounded-full flex-shrink-0" style={{backgroundColor:"rgba(255,80,80,.15)",color:"#ff8080"}}>Отклонено</span>}
          {st==="accepted"&&<span className="text-[10px] font-bold px-2 py-0.5 rounded-full flex-shrink-0" style={{backgroundColor:"rgba(240,90,26,.15)",color:"var(--orange)"}}>Принято</span>}
        </div>
        {isParticipant&&!submitted&&!declined&&(
          <div className="flex gap-2 mt-1">
            {st==="pending"&&(
              <button onClick={()=>doItemAction(taskId,item.id,"accept")}
                className="text-xs px-3 py-1 rounded-lg font-semibold transition-all"
                style={{backgroundColor:"rgba(240,90,26,.15)",color:"var(--orange)",border:"1px solid rgba(240,90,26,.3)"}}>
                Принять
              </button>
            )}
            {myAccept&&(
              <>
                <button onClick={()=>doItemAction(taskId,item.id,"submit")}
                  className="text-xs px-3 py-1 rounded-lg font-semibold transition-all"
                  style={{backgroundColor:"rgba(96,200,144,.15)",color:"#60c890",border:"1px solid rgba(96,200,144,.3)"}}>
                  Сдать
                </button>
                <button onClick={()=>doItemAction(taskId,item.id,"decline")}
                  className="text-xs px-3 py-1 rounded-lg font-semibold transition-all"
                  style={{backgroundColor:"rgba(255,80,80,.1)",color:"#ff8080",border:"1px solid rgba(255,80,80,.25)"}}>
                  Отклонить
                </button>
              </>
            )}
          </div>
        )}
        {submitted&&item.submittedAt&&<div className="text-[10px]" style={{color:"var(--muted)"}}>Сдано: {new Date(item.submittedAt).toLocaleDateString("ru-RU",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})}</div>}
        {declined&&item.declinedAt&&<div className="text-[10px]" style={{color:"var(--muted)"}}>Отклонено: {new Date(item.declinedAt).toLocaleDateString("ru-RU",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})}</div>}
      </div>
    );
  };

  /* ─── JSX ─── */
  return(
    <div className="flex h-screen overflow-hidden" style={{backgroundColor:"var(--bg)"}}>

      {/* Sidebar backdrop */}
      {sidebarOpen&&<div className="fixed inset-0 z-40 lg:hidden" style={{backgroundColor:"rgba(0,0,0,0.55)"}} onClick={()=>setSidebarOpen(false)}/>}

      {/* ─── SIDEBAR ─── */}
      <aside className={["fixed lg:sticky top-0 left-0 z-50 lg:z-auto","h-screen w-64 flex-shrink-0 flex flex-col border-r","transition-transform duration-300 ease-in-out",sidebarOpen?"translate-x-0":"-translate-x-full lg:translate-x-0"].join(" ")}
        style={{backgroundColor:"var(--bg2)",borderColor:"var(--border)"}}>
        <div className="flex items-center justify-between px-4 h-16 border-b flex-shrink-0" style={{borderColor:"var(--border)"}}>
          <Link href={`/dashboard/${userId}`} className="text-xl font-black tracking-tight no-underline" style={{color:"var(--text)"}}>Task<span style={{color:"var(--orange)"}}>Flow</span></Link>
          <button className="lg:hidden w-8 h-8 flex items-center justify-center rounded-lg" onClick={()=>setSidebarOpen(false)} style={{color:"var(--muted)"}}>✕</button>
        </div>
        <div className="flex-1 overflow-y-auto py-4 px-3 flex flex-col gap-5">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-widest px-3 mb-2" style={{color:"var(--muted)"}}>Рабочее пространство</div>
            <div className="flex flex-col gap-0.5">
              <NavItem icon="⊞" label="Доска задач"   active={view==="board"}     onClick={()=>{setView("board");setSidebarOpen(false);}}/>
              <NavItem icon="📅" label="Все задачи"    active={view==="all"}       onClick={()=>{setView("all");setSidebarOpen(false);}}/>
              <NavItem icon="⏰" label="Дедлайны"      active={view==="deadlines"} onClick={()=>{setView("deadlines");setSidebarOpen(false);}}/>
              <NavItem icon="👥" label="Сотрудники"    active={view==="employees"} badge={members.length} onClick={()=>{setView("employees");setSidebarOpen(false);}}/>
            </div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-widest px-3 mb-2" style={{color:"var(--muted)"}}>Проекты</div>
            <div className="flex flex-col gap-0.5">
              {allProjects.map(p=>{const isA=p.id===project.id;return(
                <Link key={p.id} href={`/dashboard/${userId}/project/${p.id}`} onClick={()=>setSidebarOpen(false)}
                  className="flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium no-underline transition-colors duration-150"
                  style={{color:isA?"var(--text)":"var(--muted)",backgroundColor:isA?"var(--bg3)":"transparent"}}
                  onMouseEnter={e=>{if(!isA)e.currentTarget.style.backgroundColor="var(--bg3)";}}
                  onMouseLeave={e=>{if(!isA)e.currentTarget.style.backgroundColor="transparent";}}>
                  <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{backgroundColor:p.color}}/><span className="truncate">{p.name}</span>
                </Link>);})}
              <Link href={`/dashboard/${userId}`} className="flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium no-underline transition-colors duration-150" style={{color:"var(--orange)"}}
                onMouseEnter={e=>(e.currentTarget.style.backgroundColor="var(--bg3)")} onMouseLeave={e=>(e.currentTarget.style.backgroundColor="transparent")}>
                <span className="w-2.5 text-center">+</span><span>Новый проект</span>
              </Link>
            </div>
          </div>
        </div>

        {/* ─── BOTTOM: settings + account (never overflows sidebar) ─── */}
        <div className="flex-shrink-0 flex flex-col border-t" style={{borderColor:"var(--border)"}}>
          {/* Settings panel */}
          {settingsOpen&&(
            <div className="px-4 py-4 flex flex-col gap-3 border-b overflow-y-auto" style={{borderColor:"var(--border)",backgroundColor:"var(--bg2)",maxHeight:220}}>
              {/* Theme toggle */}
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold" style={{color:"var(--muted)"}}>Тема</span>
                <button onClick={toggleTheme}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all"
                  style={{borderColor:"var(--border)",color:"var(--text)",backgroundColor:"var(--bg3)"}}>
                  {mounted ? (
                    <>
                      <span>{theme==="dark"?"🌙":"☀️"}</span>
                      <span>{theme==="dark"?"Тёмная":"Светлая"}</span>
                    </>
                  ) : (
                    <span>Тема</span>
                  )}
                </button>
              </div>
              {/* Name change */}
              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{color:"var(--muted)"}}>Отображаемое имя</label>
                <div className="flex gap-2 items-center">
                  <input type="text" value={settingsName} onChange={e=>setSettingsName(e.target.value)}
                    className="flex-1 min-w-0 px-3 py-1.5 rounded-xl border text-xs outline-none"
                    style={{backgroundColor:"var(--bg3)",borderColor:"var(--border)",color:"var(--text)"}}
                    onFocus={e=>(e.currentTarget.style.borderColor="var(--orange)")}
                    onBlur={e=>(e.currentTarget.style.borderColor="var(--border)")}
                    onKeyDown={e=>e.key==="Enter"&&saveName()}/>
                  <button onClick={saveName} disabled={settingsNameSaving||!settingsName.trim()}
                    className="flex-shrink-0 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all"
                    style={{backgroundColor:"var(--orange)",color:"#fff",opacity:settingsNameSaving?0.6:1,whiteSpace:"nowrap"}}>
                    {settingsNameSaving?"...":"OK"}
                  </button>
                </div>
              </div>
              {/* Logout */}
              <a href="/api/auth/logout"
                className="flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-semibold border no-underline transition-all"
                style={{borderColor:"rgba(255,80,80,.3)",color:"#ff8080",backgroundColor:"rgba(255,80,80,.06)"}}>
                <span>⎋</span><span>Выйти из аккаунта</span>
              </a>
            </div>
          )}
          {/* Account row */}
          <div className="px-3 py-3 flex items-center gap-2" style={{backgroundColor:"var(--bg2)"}}>
            {userImage?<img src={userImage} alt={userName} className="w-8 h-8 rounded-full flex-shrink-0"/>:
              <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0" style={{backgroundColor:"rgba(240,90,26,0.2)",color:"var(--orange)"}}>{uInit(userName)}</div>}
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold truncate">{userName}</div>
              <div className="text-xs truncate" style={{color:"var(--muted)"}}>{userEmail}</div>
            </div>
            <button onClick={()=>setSettingsOpen(o=>!o)} title="Настройки"
              className="flex-shrink-0 w-8 h-8 flex items-center justify-center rounded-xl border transition-all"
              style={{borderColor:settingsOpen?"var(--orange)":"var(--border)",color:settingsOpen?"var(--orange)":"var(--muted)",backgroundColor:settingsOpen?"rgba(240,90,26,.1)":"transparent"}}>
              ⚙
            </button>
          </div>
        </div>
      </aside>

      {/* ─── MAIN AREA ─── */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top bar */}
        <header className="flex items-center justify-between px-4 lg:px-6 h-16 border-b flex-shrink-0"
          style={{backgroundColor:"var(--header-bg)",backdropFilter:"blur(14px)",borderColor:"var(--border)"}}>
          <div className="flex items-center gap-3 min-w-0">
            <button className="lg:hidden p-1.5 rounded-lg flex-shrink-0" onClick={()=>setSidebarOpen(true)} style={{color:"var(--text)"}}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 12h18M3 6h18M3 18h18"/></svg>
            </button>
            <div className="w-3 h-3 rounded-full flex-shrink-0" style={{backgroundColor:project.color}}/>
            <div className="min-w-0">
              <h1 className="text-sm md:text-base font-bold truncate">{project.name}</h1>
              <p className="text-xs hidden sm:block" style={{color:"var(--muted)"}}>
                {view==="board"?"Канбан доска":view==="all"?"Гант-календарь":view==="deadlines"?"Дедлайны":"Сотрудники"} · {tasks.length} задач
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <button onClick={openNotifs} className="relative w-9 h-9 flex items-center justify-center rounded-xl border transition-colors"
              style={{borderColor:"var(--border)",color:"var(--muted)"}}
              onMouseEnter={e=>{e.currentTarget.style.borderColor="var(--muted)";e.currentTarget.style.color="var(--text)";}}
              onMouseLeave={e=>{e.currentTarget.style.borderColor="var(--border)";e.currentTarget.style.color="var(--muted)";}}>
              🔔
              {unreadCount>0&&<span className="absolute -top-1 -right-1 text-[9px] font-bold w-4 h-4 flex items-center justify-center rounded-full" style={{backgroundColor:"#ff4040",color:"#fff"}}>{unreadCount>9?"9+":unreadCount}</span>}
            </button>
            {canManageRoles&&(
              <>
                {/* Мобайл: иконка-кнопка */}
                <button onClick={()=>setShowAddEmp(true)}
                  className="sm:hidden w-9 h-9 flex items-center justify-center rounded-xl border transition-all"
                  style={{borderColor:"var(--border)",color:"var(--muted)"}}
                  title="Добавить сотрудника">
                  👤
                </button>
                {/* Десктоп: кнопка с текстом */}
                <button onClick={()=>setShowAddEmp(true)}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-sm font-semibold transition-all"
                  style={{borderColor:"var(--border)",color:"var(--muted)"}}
                  onMouseEnter={e=>{e.currentTarget.style.borderColor="var(--orange)";e.currentTarget.style.color="var(--orange)";}}
                  onMouseLeave={e=>{e.currentTarget.style.borderColor="var(--border)";e.currentTarget.style.color="var(--muted)";}}>
                  👤+ <span>Сотрудники</span>
                </button>
              </>
            )}
            {canManageTasks&&(
              <button onClick={openCreate} className="btn-primary inline-flex items-center gap-2 px-3 md:px-5 py-2 md:py-2.5 rounded-xl font-semibold text-sm">
                <span>+</span><span className="hidden sm:inline">Новая задача</span>
              </button>
            )}
          </div>
        </header>

        {/* ─── BOARD VIEW ─── */}
        {view==="board"&&(
          <main className="flex-1 overflow-auto p-4 lg:p-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 h-full">
              {COLUMNS.map(col=>{const colTasks=tasks.filter(t=>t.status===col.key);const isDrop=dragOverCol===col.key||touchOverCol===col.key;return(
                <div key={col.key} className="flex flex-col min-h-[180px]"
                  ref={el=>{if(el)colDropRefs.current[col.key]=el;}} onDragOver={e=>onDragOver(e,col.key)} onDrop={e=>onDrop(e,col.key)}>
                  <div className="flex items-center justify-between mb-3 px-1">
                    <span className="text-[12px] font-bold uppercase tracking-wider" style={{color:col.color}}>{col.label}</span>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full" style={{background:"var(--border)"}}>{colTasks.length}</span>
                  </div>
                  <div className="flex-1 rounded-2xl p-2 flex flex-col gap-2 transition-all duration-150"
                    style={{backgroundColor:isDrop?"rgba(240,90,26,0.06)":"var(--bg2)",border:isDrop?"2px dashed var(--orange)":"1px solid var(--border)"}}>
                    {colTasks.length===0&&<div className="flex-1 flex items-center justify-center text-xs rounded-xl" style={{color:"var(--muted)",border:"1px dashed var(--border)",minHeight:80}}>Пусто</div>}
                    {colTasks.map(task=>renderTaskCard(task,col.key))}
                  </div>
                </div>);})}
            </div>
          </main>
        )}

        {/* ─── GANTT / ALL VIEW ─── */}
        {view==="all"&&(
          <main className="flex-1 flex flex-col overflow-hidden p-4 lg:p-6 gap-4">
            {/* Month nav */}
            <div className="flex items-center gap-3 flex-shrink-0">
              <button onClick={prevGantt} className="w-8 h-8 flex items-center justify-center rounded-xl border transition-all"
                style={{borderColor:"var(--border)",color:"var(--muted)"}}
                onMouseEnter={e=>{e.currentTarget.style.borderColor="var(--orange)";e.currentTarget.style.color="var(--orange)";}}
                onMouseLeave={e=>{e.currentTarget.style.borderColor="var(--border)";e.currentTarget.style.color="var(--muted)";}}>&lt;</button>
              <span className="text-base font-bold" style={{minWidth:170,textAlign:"center"}}>{MONTH_NAMES[ganttMonth]} {ganttYear}</span>
              <button onClick={nextGantt} className="w-8 h-8 flex items-center justify-center rounded-xl border transition-all"
                style={{borderColor:"var(--border)",color:"var(--muted)"}}
                onMouseEnter={e=>{e.currentTarget.style.borderColor="var(--orange)";e.currentTarget.style.color="var(--orange)";}}
                onMouseLeave={e=>{e.currentTarget.style.borderColor="var(--border)";e.currentTarget.style.color="var(--muted)";}}>&gt;</button>
              <button onClick={()=>{setGanttMonth(new Date().getMonth());setGanttYear(new Date().getFullYear());}}
                className="text-xs px-3 py-1.5 rounded-xl border transition-all"
                style={{borderColor:"var(--border)",color:"var(--muted)"}}>Сегодня</button>
            </div>

            {ganttTasks.length===0&&(
              <div className="flex-1 flex items-center justify-center text-sm" style={{color:"var(--muted)"}}>Задач в этом месяце нет</div>
            )}

            {ganttTasks.length>0&&(
              /* Single scroll container — header + rows scroll together horizontally */
              <div className="flex-1 rounded-2xl border overflow-auto" style={{borderColor:"var(--border)",backgroundColor:"var(--bg2)"}}>
                {/* Sticky header */}
                <div className="sticky top-0 z-10 flex border-b" style={{borderColor:"var(--border)",backgroundColor:"var(--bg2)",minWidth:200+ganttDays*DAY_W}}>
                  <div className="sticky left-0 z-20 flex-shrink-0 border-r px-3 flex items-center" style={{width:200,borderColor:"var(--border)",minHeight:36,backgroundColor:"var(--bg2)"}}>
                    <span className="text-[11px] font-bold uppercase tracking-wider" style={{color:"var(--muted)"}}>Задача</span>
                  </div>
                  {Array.from({length:ganttDays},(_,i)=>{
                    const d=new Date(ganttYear,ganttMonth,i+1);
                    const isToday=d.toDateString()===new Date().toDateString();
                    const isWeekend=d.getDay()===0||d.getDay()===6;
                    return(
                      <div key={i} style={{width:DAY_W,flexShrink:0,height:36,backgroundColor:isToday?"rgba(240,90,26,0.15)":isWeekend?"rgba(127,127,127,0.05)":"transparent",borderRight:"1px solid var(--border)"}}
                        className="flex items-center justify-center">
                        <span className="text-[9px] font-bold" style={{color:isToday?"var(--orange)":"var(--muted)"}}>{i+1}</span>
                      </div>);
                  })}
                </div>

                {/* Task rows */}
                {ganttTasks.map((task,ri)=>{
                  const col=COLUMNS.find(c=>c.key===task.status)!;
                  const cx=COMPLEXITY[task.complexity??"medium"];
                  const created=new Date(task.createdAt).getTime();
                  const deadline=task.deadline?new Date(task.deadline).getTime():ganttEnd;
                  const urgent=task.urgentDate?new Date(task.urgentDate).getTime():null;

                  const barStart=Math.max(0,Math.floor((Math.max(created,ganttStart)-ganttStart)/86400000));
                  const barEnd=Math.min(ganttDays,Math.ceil((Math.min(deadline,ganttEnd)-ganttStart)/86400000)+1);
                  const urgentStart=urgent?Math.max(barStart,Math.floor((Math.max(urgent,ganttStart)-ganttStart)/86400000)):null;

                  // Item action dots by day
                  const dotsByDay: Record<number,{color:string}[]>={};
                  for(const item of (task.items??[]).filter(Boolean)){
                    const addDot=(dateStr:string|undefined,color:string)=>{
                      if(!dateStr) return;
                      const t2=new Date(dateStr).getTime();
                      const dayIdx=Math.floor((t2-ganttStart)/86400000);
                      if(dayIdx>=0&&dayIdx<ganttDays){ if(!dotsByDay[dayIdx])dotsByDay[dayIdx]=[]; dotsByDay[dayIdx].push({color}); }
                    };
                    addDot(item.acceptedAt,"var(--orange)");
                    addDot(item.submittedAt,"#60c890");
                    addDot(item.declinedAt,"#ff8080");
                  }

                  return(
                    <div key={task.id} className="flex border-b" style={{borderColor:"var(--border)",minWidth:200+ganttDays*DAY_W,backgroundColor:ri%2===0?"transparent":"rgba(127,127,127,0.025)"}}>
                      {/* Sticky task name */}
                      <div className="sticky left-0 z-10 flex-shrink-0 border-r px-3 py-2 flex flex-col justify-center gap-0.5 cursor-pointer"
                        style={{width:200,borderColor:"var(--border)",backgroundColor:ri%2===0?"var(--bg2)":"var(--bg2)"}}
                        onClick={()=>setDetailTask(task)}>
                        <div className="text-xs font-semibold" style={{overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{task.title}</div>
                        <div className="flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{backgroundColor:col.color}}/>
                          <span className="text-[10px]" style={{color:cx.color}}>{cx.label}</span>
                        </div>
                      </div>
                      {/* Day cells + bar */}
                      <div className="relative" style={{height:48,width:ganttDays*DAY_W,flexShrink:0}}>
                        {/* Day bg grid */}
                        <div className="absolute inset-0 flex">
                          {Array.from({length:ganttDays},(_,i)=>{
                            const d=new Date(ganttYear,ganttMonth,i+1);
                            const isToday=d.toDateString()===new Date().toDateString();
                            const isWeekend=d.getDay()===0||d.getDay()===6;
                            return(
                              <div key={i} style={{width:DAY_W,flexShrink:0,height:"100%",
                                backgroundColor:isToday?"rgba(240,90,26,0.06)":isWeekend?"rgba(127,127,127,0.04)":"transparent",
                                borderRight:"1px solid var(--border)"}}/>);
                          })}
                        </div>
                        {/* Bar */}
                        {barEnd>barStart&&(
                          <div className="absolute rounded-full"
                            style={{left:barStart*DAY_W+2,top:"50%",transform:"translateY(-50%)",
                              width:(barEnd-barStart)*DAY_W-4,height:16,
                              backgroundColor:task.status==="done"?"rgba(96,200,144,.3)":"rgba(240,90,26,.22)",
                              border:`1px solid ${task.status==="done"?"rgba(96,200,144,.5)":"rgba(240,90,26,.4)"}`,
                              overflow:"hidden",minWidth:4}}>
                            {urgentStart!==null&&urgentStart<barEnd&&(
                              <div className="absolute top-0 bottom-0" style={{left:Math.max(0,(urgentStart-barStart)*DAY_W),right:0,backgroundColor:"rgba(255,80,80,.38)"}}/>
                            )}
                          </div>
                        )}
                        {/* Action dots */}
                        {Object.entries(dotsByDay).map(([dayStr,dots])=>(
                          <div key={dayStr} className="absolute flex gap-0.5"
                            style={{left:parseInt(dayStr)*DAY_W+3,bottom:5}}>
                            {dots.slice(0,3).map((dot,di)=>(
                              <div key={di} style={{width:5,height:5,borderRadius:"50%",backgroundColor:dot.color,flexShrink:0}}/>
                            ))}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </main>
        )}

        {/* ─── DEADLINES VIEW ─── */}
        {view==="deadlines"&&(
          <main className="flex-1 overflow-auto p-4 lg:p-6">
            <div className="max-w-2xl mx-auto flex flex-col gap-2">
              {deadlineTasks.length===0&&<div className="text-center py-16 text-sm" style={{color:"var(--muted)"}}>Нет задач с дедлайном</div>}
              {deadlineTasks.map(task=>{const deadline=new Date(task.deadline!);const now=new Date();const daysLeft=Math.ceil((deadline.getTime()-now.getTime())/86400000);const overdue=daysLeft<0;const urg=isUrgent(task);const col=COLUMNS.find(c=>c.key===task.status)!;const cx=COMPLEXITY[task.complexity??"medium"];return(
                <div key={task.id} className="flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all"
                  style={{backgroundColor:"var(--card)",borderColor:overdue?"rgba(255,80,80,0.4)":urg?"rgba(255,200,80,0.35)":"var(--border)"}}
                  onClick={()=>setDetailTask(task)}>
                  <div className="text-center flex-shrink-0 w-12">
                    <div className="text-[11px] font-bold" style={{color:overdue?"#ff8080":urg?"#ffd080":"var(--muted)"}}>{overdue?"Просроч.":daysLeft===0?"Сегодня":`${daysLeft}д`}</div>
                    <div className="text-[10px]" style={{color:"var(--muted)"}}>{deadline.toLocaleDateString("ru-RU",{day:"numeric",month:"short"})}</div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold">{task.title}</div>
                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                      <span className="px-2 py-[2px] rounded-full text-[10px] font-bold" style={{background:cx.bg,color:cx.color}}>{cx.label}</span>
                      <span className="text-[10px] font-medium uppercase" style={{color:col.color}}>{col.label}</span>
                      {urg&&!overdue&&<span className="text-[10px] font-bold px-1.5 py-[1px] rounded-full" style={{background:"rgba(255,80,80,.2)",color:"#ff8080"}}>Срочно</span>}
                    </div>
                  </div>
                  {canManageTasks&&<div className="flex gap-1 flex-shrink-0" onClick={e=>e.stopPropagation()}>
                    <button onClick={()=>openEdit(task)} className="text-[11px] w-7 h-7 flex items-center justify-center rounded-lg border" style={{borderColor:"var(--border)",color:"#80b0ff",background:"transparent"}}>✎</button>
                    <button onClick={()=>showConfirm("Удалить задачу?",()=>deleteTask(task.id))} className="text-[11px] w-7 h-7 flex items-center justify-center rounded-lg border" style={{borderColor:"var(--border)",color:"#ff8080",background:"transparent"}}>✕</button>
                  </div>}
                </div>);})}
            </div>
          </main>
        )}

        {/* ─── EMPLOYEES VIEW ─── */}
        {view==="employees"&&(
          <main className="flex-1 overflow-auto p-4 lg:p-6">
            <div className="max-w-5xl mx-auto">
              {canManageRoles&&(
                <div className="mb-6 p-4 rounded-2xl border" style={{backgroundColor:"var(--bg2)",borderColor:"var(--border)"}}>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-sm font-bold">Роли проекта</span>
                    <button onClick={openCreateRole} className="text-xs px-3 py-1 rounded-lg border transition-all" style={{borderColor:"var(--orange)",color:"var(--orange)"}}
                      onMouseEnter={e=>(e.currentTarget.style.backgroundColor="rgba(240,90,26,0.1)")} onMouseLeave={e=>(e.currentTarget.style.backgroundColor="transparent")}>
                      + Создать роль
                    </button>
                  </div>
                  {roles.length===0?<p className="text-xs" style={{color:"var(--muted)"}}>Роли ещё не созданы</p>:(
                    <div className="flex flex-wrap gap-2">
                      {roles.map(role=>(
                        <div key={role.id} className="flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs" style={{borderColor:"var(--border)",backgroundColor:"var(--bg3)"}}>
                          <span className="font-semibold">{role.name}</span>
                          <div className="flex gap-1">
                            {role.permissions.canCreateEditDeleteTasks&&<span title="Задачи" style={{color:"#60c890"}}>✎</span>}
                            {role.permissions.manageEmployeeRoles&&<span title="Управление" style={{color:"var(--orange)"}}>👤</span>}
                            {role.permissions.seeOnlyAssignedTasks&&<span title="Только свои задачи" style={{color:"#80b0ff"}}>👁</span>}
                          </div>
                          <button onClick={()=>openEditRole(role)} className="text-[10px]" style={{color:"#80b0ff"}}>✎</button>
                          <button onClick={()=>deleteRole(role.id)} className="text-[10px]" style={{color:"#ff8080"}}>✕</button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Employee cards grid */}
              <div className="grid gap-4" style={{gridTemplateColumns:"repeat(auto-fill,minmax(150px,1fr))"}}>
                {/* Owner card */}
                <div className="rounded-2xl border overflow-hidden cursor-pointer group transition-all"
                  style={{backgroundColor:"var(--card)",borderColor:"var(--orange)"}}
                  onClick={()=>setStatsTarget({user:ownerUser,member:null})}>
                  {/* Square avatar area */}
                  <div className="relative w-full" style={{paddingBottom:"100%",backgroundColor:"rgba(240,90,26,0.1)"}}>
                    <div className="absolute inset-0 flex items-center justify-center">
                      {ownerUser.image
                        ?<img src={ownerUser.image} alt={ownerUser.name} className="w-full h-full object-cover"/>
                        :<span className="text-3xl font-black" style={{color:"var(--orange)"}}>{uInit(ownerUser.name)}</span>}
                    </div>
                    <div className="absolute top-2 right-2 px-2 py-0.5 rounded-full text-[9px] font-bold" style={{backgroundColor:"rgba(240,90,26,.8)",color:"#fff"}}>Владелец</div>
                  </div>
                  <div className="p-3 text-center">
                    <div className="text-sm font-bold truncate">{ownerUser.name}</div>
                    <div className="text-[10px] truncate mt-0.5" style={{color:"var(--muted)"}}>{ownerUser.email}</div>
                  </div>
                </div>

                {/* Member cards */}
                {sortedMembers.map(m=>(
                  <div key={m.id} className="rounded-2xl border overflow-hidden cursor-pointer group transition-all"
                    style={{backgroundColor:"var(--card)",borderColor:"var(--border)"}}
                    onMouseEnter={e=>(e.currentTarget.style.borderColor="var(--orange)")}
                    onMouseLeave={e=>(e.currentTarget.style.borderColor="var(--border)")}
                    onClick={()=>setStatsTarget({user:m.user,member:m})}>
                    <div className="relative w-full" style={{paddingBottom:"100%",backgroundColor:"var(--bg3)"}}>
                      <div className="absolute inset-0 flex items-center justify-center">
                        {m.user.image
                          ?<img src={m.user.image} alt={m.user.name} className="w-full h-full object-cover"/>
                          :<span className="text-3xl font-black" style={{color:"var(--orange)"}}>{uInit(m.user.name)}</span>}
                      </div>
                      {m.role&&<div className="absolute bottom-2 left-0 right-0 flex justify-center">
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-bold" style={{backgroundColor:"rgba(0,0,0,.55)",color:"#fff",backdropFilter:"blur(4px)"}}>{m.role.name}</span>
                      </div>}
                    </div>
                    <div className="p-3 text-center">
                      <div className="text-sm font-bold truncate">{m.user.name}</div>
                      <div className="text-[10px] truncate mt-0.5" style={{color:"var(--muted)"}}>{m.user.email}</div>
                    </div>
                  </div>
                ))}

                {sortedMembers.length===0&&(
                  <div className="col-span-full text-sm text-center py-8" style={{color:"var(--muted)"}}>
                    Сотрудников пока нет. Пригласите их кнопкой «Сотрудники» выше.
                  </div>
                )}
              </div>
            </div>
          </main>
        )}
      </div>

      {/* ─── Touch ghost ─── */}
      {touchActive&&<div ref={ghostRef} className="fixed pointer-events-none z-[200] px-3 py-2 rounded-xl text-[12px] font-bold"
        style={{backgroundColor:"var(--orange)",color:"#fff",boxShadow:"0 8px 28px rgba(240,90,26,0.55)",transform:"rotate(2deg)",maxWidth:160,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>
        {tasks.find(t=>t.id===touchDragIdRef.current)?.title?.slice(0,22)??"..."}
      </div>}

      {/* ─── NOTIFICATIONS PANEL ─── */}
      {showNotifs&&(
        <div className="fixed inset-0 z-50 flex justify-end" style={{backgroundColor:"rgba(0,0,0,0.5)"}} onClick={e=>{if(e.target===e.currentTarget)setShowNotifs(false);}}>
          <div className="w-full max-w-sm h-full flex flex-col border-l" style={{backgroundColor:"var(--bg2)",borderColor:"var(--border)"}}>
            <div className="flex items-center justify-between px-5 py-4 border-b flex-shrink-0" style={{borderColor:"var(--border)"}}>
              <h2 className="text-base font-bold">Уведомления</h2>
              <button onClick={()=>setShowNotifs(false)} className="w-8 h-8 flex items-center justify-center rounded-lg" style={{color:"var(--muted)"}}>✕</button>
            </div>
            <div className="flex-1 overflow-y-auto">
              {notifs.length===0&&<div className="text-center py-16 text-sm" style={{color:"var(--muted)"}}>Уведомлений нет</div>}
              {notifs.map(n=>(
                <div key={n.id} className="px-5 py-3 border-b" style={{borderColor:"var(--border)",backgroundColor:n.read?"transparent":"rgba(240,90,26,0.04)"}}>
                  <div className="flex items-start gap-3">
                    <span className="text-lg flex-shrink-0 mt-0.5">{NOTIF_ICON[n.type]}</span>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold">{n.title}</div>
                      <div className="text-xs mt-0.5 leading-relaxed" style={{color:"var(--muted)"}}>{n.message}</div>
                      <div className="text-[10px] mt-1" style={{color:"var(--muted)"}}>{new Date(n.createdAt).toLocaleDateString("ru-RU",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})}</div>
                    </div>
                    {!n.read&&<div className="w-2 h-2 rounded-full flex-shrink-0 mt-1.5" style={{backgroundColor:"var(--orange)"}}/>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ─── ADD EMPLOYEES MODAL ─── */}
      {showAddEmp&&(
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" style={{backgroundColor:"rgba(0,0,0,0.75)",backdropFilter:"blur(4px)"}}
          onClick={e=>{if(e.target===e.currentTarget)setShowAddEmp(false);}}>
          <div className="w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl border flex flex-col" style={{backgroundColor:"var(--bg2)",borderColor:"var(--border)",maxHeight:"85vh"}}>
            <div className="flex items-center justify-between px-6 py-4 border-b flex-shrink-0" style={{borderColor:"var(--border)"}}>
              <h2 className="text-base font-bold">Добавить сотрудников</h2>
              <button onClick={()=>setShowAddEmp(false)} className="w-8 h-8 flex items-center justify-center rounded-lg" style={{color:"var(--muted)"}}>✕</button>
            </div>
            <div className="overflow-y-auto flex-1 px-6 py-5 flex flex-col gap-5">
              <div>
                <label className="block text-sm font-semibold mb-2">Найти пользователя</label>
                <input type="text" value={empSearch} onChange={e=>setEmpSearch(e.target.value)} placeholder="Имя или email..." className={iC} style={iS} onFocus={fB} onBlur={bB}/>
                {empResults.length>0&&(
                  <div className="mt-2 rounded-xl border overflow-hidden" style={{borderColor:"var(--border)"}}>
                    {empResults.slice(0,6).map((u,i)=>{const sel=empSelectedUser?.id===u.id;return(
                      <div key={u.id} onClick={()=>setEmpSelectedUser(sel?null:u)}
                        className="flex items-center gap-3 px-4 py-2.5 cursor-pointer transition-colors"
                        style={{backgroundColor:sel?"rgba(240,90,26,0.1)":"transparent",borderTop:i>0?"1px solid var(--border)":"none"}}
                        onMouseEnter={e=>(e.currentTarget.style.backgroundColor=sel?"rgba(240,90,26,0.12)":"var(--bg3)")}
                        onMouseLeave={e=>(e.currentTarget.style.backgroundColor=sel?"rgba(240,90,26,0.1)":"transparent")}>
                        {u.image?<img src={u.image} alt={u.name} className="w-7 h-7 rounded-full flex-shrink-0"/>:
                          <div className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0" style={{backgroundColor:"rgba(240,90,26,0.2)",color:"var(--orange)"}}>{uInit(u.name)}</div>}
                        <div className="flex-1 min-w-0"><div className="text-sm font-medium">{u.name}</div><div className="text-xs truncate" style={{color:"var(--muted)"}}>{u.email}</div></div>
                        {sel&&<span className="text-xs font-bold" style={{color:"var(--orange)"}}>✓</span>}
                      </div>);})}
                  </div>
                )}
                {empSearch&&empResults.length===0&&<p className="text-xs mt-2" style={{color:"var(--muted)"}}>Не найдено (или уже в проекте)</p>}
              </div>
              {roles.length>0&&(
                <div>
                  <label className="block text-sm font-semibold mb-2">Должность (необязательно)</label>
                  <select value={empSelectedRole} onChange={e=>setEmpSelectedRole(e.target.value)} className={iC} style={iS}>
                    <option value="">— Без должности —</option>
                    {roles.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}
                  </select>
                </div>
              )}
              {empErr&&<div className="text-sm px-3 py-2 rounded-xl" style={{backgroundColor:"rgba(255,80,80,0.1)",color:"#ff8080"}}>{empErr}</div>}
              <button onClick={sendInvite} disabled={!empSelectedUser||empSending}
                className="btn-primary py-2.5 rounded-xl text-sm font-semibold"
                style={{opacity:(!empSelectedUser||empSending)?0.5:1}}>
                {empSending?"Отправка...":"📨 Отправить приглашение"}{empSelectedUser?` (${empSelectedUser.name})`:""}
              </button>
              <div className="flex items-center gap-3"><div className="flex-1 h-px" style={{backgroundColor:"var(--border)"}}/><span className="text-xs" style={{color:"var(--muted)"}}>или</span><div className="flex-1 h-px" style={{backgroundColor:"var(--border)"}}/></div>
              <div>
                <label className="block text-sm font-semibold mb-2">Пригласительная ссылка</label>
                <p className="text-xs mb-3" style={{color:"var(--muted)"}}>Любой, у кого есть ссылка, сможет вступить (действует 7 дней)</p>
                <button onClick={generateLink} className="w-full py-2.5 rounded-xl border text-sm font-semibold transition-all"
                  style={{borderColor:empLinkCopied?"#60c890":"var(--border)",color:empLinkCopied?"#60c890":"var(--muted)"}}>
                  {empLinkCopied?"✓ Ссылка скопирована!":"🔗 Скопировать ссылку-приглашение"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── ROLE MODAL ─── */}
      {showRoleModal&&(
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4" style={{backgroundColor:"rgba(0,0,0,0.78)",backdropFilter:"blur(4px)"}}
          onClick={e=>{if(e.target===e.currentTarget)setShowRoleModal(false);}}>
          <div className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border" style={{backgroundColor:"var(--bg2)",borderColor:"var(--border)"}}>
            <div className="flex items-center justify-between px-6 py-4 border-b" style={{borderColor:"var(--border)"}}>
              <h2 className="text-base font-bold">{editingRole?"Редактировать роль":"Новая роль"}</h2>
              <button onClick={()=>setShowRoleModal(false)} className="w-8 h-8 flex items-center justify-center rounded-lg" style={{color:"var(--muted)"}}>✕</button>
            </div>
            <form onSubmit={saveRole} className="px-6 py-5 flex flex-col gap-4">
              <div>
                <label className="block text-sm font-semibold mb-1.5">Название *</label>
                <input type="text" value={roleForm.name} onChange={e=>setRoleForm(f=>({...f,name:e.target.value}))} placeholder="Например: Дизайнер" className={iC} style={iS} onFocus={fB} onBlur={bB} autoFocus/>
              </div>
              <div>
                <label className="block text-sm font-semibold mb-1.5">Описание <span className="font-normal text-[11px]" style={{color:"var(--muted)"}}>(до 200 символов)</span></label>
                <textarea value={roleForm.description} onChange={e=>{if(e.target.value.length<=200)setRoleForm(f=>({...f,description:e.target.value}));}}
                  placeholder="Чем занимается этот сотрудник..." rows={2} className="w-full px-4 py-2.5 rounded-xl border text-sm outline-none resize-none transition-colors" style={iS}
                  onFocus={fB as never} onBlur={bB as never}/>
                <div className="text-right text-[10px] mt-0.5" style={{color:roleForm.description.length>180?"#ffd080":"var(--muted)"}}>{roleForm.description.length}/200</div>
              </div>
              <div>
                <label className="block text-sm font-semibold mb-2">Права доступа</label>
                <div className="flex flex-col gap-2">
                  {([
                    {key:"none",                       label:"Без особых прав",                           desc:"Может просматривать задачи"},
                    {key:"canCreateEditDeleteTasks",    label:"Создавать, редактировать и удалять задачи", desc:"Полное управление задачами"},
                    {key:"seeOnlyAssignedTasks",        label:"Видеть только назначенные задачи",          desc:"Ограниченный просмотр"},
                    {key:"manageEmployeeRoles",         label:"Управлять сотрудниками и ролями",           desc:"Добавлять, удалять, менять роли"},
                  ] as {key:string;label:string;desc:string}[]).map(({key,label,desc})=>{
                    const isSel=key==="none"
                      ?(!roleForm.permissions.canCreateEditDeleteTasks&&!roleForm.permissions.seeOnlyAssignedTasks&&!roleForm.permissions.manageEmployeeRoles)
                      :roleForm.permissions[key as keyof typeof roleForm.permissions];
                    return(
                      <label key={key} className="flex items-start gap-3 cursor-pointer p-3 rounded-xl border transition-all"
                        style={{borderColor:isSel?"var(--orange)":"var(--border)",backgroundColor:isSel?"rgba(240,90,26,0.06)":"transparent"}}
                        onClick={()=>setRoleForm(f=>({...f,permissions:{canCreateEditDeleteTasks:key==="canCreateEditDeleteTasks",seeOnlyAssignedTasks:key==="seeOnlyAssignedTasks",manageEmployeeRoles:key==="manageEmployeeRoles"}}))}>
                        <div className="mt-0.5 w-4 h-4 rounded-full border-2 flex items-center justify-center flex-shrink-0" style={{borderColor:isSel?"var(--orange)":"var(--border)"}}>
                          {isSel&&<div className="w-2 h-2 rounded-full" style={{backgroundColor:"var(--orange)"}}/>}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium">{label}</div>
                          <div className="text-[11px] mt-0.5" style={{color:"var(--muted)"}}>{desc}</div>
                        </div>
                      </label>);
                  })}
                </div>
              </div>
              {roleErr&&<div className="text-sm px-3 py-2 rounded-xl" style={{backgroundColor:"rgba(255,80,80,0.1)",color:"#ff8080"}}>{roleErr}</div>}
              <div className="flex gap-3">
                <button type="button" onClick={()=>setShowRoleModal(false)} className="btn-outline flex-1 py-2.5 rounded-xl text-sm font-semibold">Отмена</button>
                <button type="submit" disabled={roleSaving} className="btn-primary flex-1 py-2.5 rounded-xl text-sm font-semibold" style={{opacity:roleSaving?0.7:1}}>{roleSaving?"Сохранение...":editingRole?"Сохранить":"Создать"}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── TASK FORM MODAL ─── */}
      {activeForm&&(
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" style={{backgroundColor:"rgba(0,0,0,0.78)",backdropFilter:"blur(4px)"}}
          onClick={e=>{if(e.target===e.currentTarget)closeForm();}}>
          <div className="w-full sm:max-w-2xl rounded-t-2xl sm:rounded-2xl border flex flex-col" style={{backgroundColor:"var(--bg2)",borderColor:"var(--border)",maxHeight:"92vh"}}>
            <div className="flex justify-between items-center px-6 py-4 border-b flex-shrink-0" style={{borderColor:"var(--border)"}}>
              <h2 className="text-lg font-bold">{activeForm.mode==="create"?"Новая задача":"Редактировать задачу"}</h2>
              <button onClick={closeForm} className="w-8 h-8 flex items-center justify-center rounded-lg" style={{color:"var(--muted)"}} onMouseEnter={e=>(e.currentTarget.style.backgroundColor="var(--bg3)")} onMouseLeave={e=>(e.currentTarget.style.backgroundColor="transparent")}>✕</button>
            </div>
            <form onSubmit={handleFormSubmit} className="overflow-y-auto flex-1 px-6 py-5 flex flex-col gap-6">
              <div>
                <label className="block text-sm font-semibold mb-2">Название *</label>
                <input type="text" value={formValues.title} onChange={e=>setFormValues(f=>({...f,title:e.target.value}))} placeholder="Что нужно сделать?" className={iC} style={iS} onFocus={fB} onBlur={bB} autoFocus/>
              </div>
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-sm font-semibold">Пункты <span className="font-normal text-[12px]" style={{color:"var(--muted)"}}>({formValues.items.length}/10)</span></label>
                  {formValues.items.length<10&&<button type="button" onClick={addItem} className="text-xs px-3 py-1 rounded-lg border" style={{borderColor:"var(--orange)",color:"var(--orange)"}} onMouseEnter={e=>(e.currentTarget.style.backgroundColor="rgba(240,90,26,0.1)")} onMouseLeave={e=>(e.currentTarget.style.backgroundColor="transparent")}>+ Добавить пункт</button>}
                </div>
                {formValues.items.length===0&&<div className="text-sm text-center py-4 rounded-xl border border-dashed" style={{color:"var(--muted)",borderColor:"var(--border)"}}>Нажмите «+ Добавить пункт»</div>}
                <div className="flex flex-col gap-3">
                  {formValues.items.map((item,idx)=>(
                    <div key={item._key} className="rounded-xl border p-3 flex flex-col gap-2" style={{backgroundColor:"var(--bg3)",borderColor:"var(--border)"}}>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold w-5 flex-shrink-0 text-center" style={{color:"var(--muted)"}}>{idx+1}</span>
                        <input type="text" value={item.title} onChange={e=>updateItem(item._key,"title",e.target.value)} placeholder="Название пункта" className="flex-1 px-3 py-1.5 rounded-lg border text-sm outline-none" style={{backgroundColor:"var(--bg)",borderColor:"var(--border)",color:"var(--text)"}} onFocus={fB} onBlur={bB}/>
                        <button type="button" onClick={()=>removeItem(item._key)} className="w-6 h-6 flex items-center justify-center rounded-lg text-sm" style={{color:"#ff8080"}} onMouseEnter={e=>(e.currentTarget.style.backgroundColor="rgba(255,80,80,0.1)")} onMouseLeave={e=>(e.currentTarget.style.backgroundColor="transparent")}>✕</button>
                      </div>
                      <div>
                        <textarea value={item.description} onChange={e=>{if(e.target.value.length<=200)updateItem(item._key,"description",e.target.value);}} placeholder="Описание (до 200 символов)" rows={2} className="w-full px-3 py-1.5 rounded-lg border text-sm outline-none resize-none" style={{backgroundColor:"var(--bg)",borderColor:"var(--border)",color:"var(--text)"}} onFocus={fB as never} onBlur={bB as never}/>
                        <div className="text-right text-[10px] mt-0.5" style={{color:item.description.length>180?"#ffd080":"var(--muted)"}}>{item.description.length}/200</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-sm font-semibold mb-2">Сложность</label>
                <div className="flex gap-2">
                  {(["easy","medium","hard"] as Complexity[]).map(c=>{const cx=COMPLEXITY[c];const active=formValues.complexity===c;return(
                    <button key={c} type="button" onClick={()=>setFormValues(f=>({...f,complexity:c}))} className="flex-1 py-2.5 rounded-xl text-sm font-bold border transition-all"
                      style={{backgroundColor:active?cx.bg:"transparent",borderColor:active?cx.color:"var(--border)",color:active?cx.color:"var(--muted)"}}>
                      {cx.label}</button>);})}
                </div>
              </div>
              <div>
                <label className="block text-sm font-semibold mb-2">Сроки</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div><label className="block text-xs mb-1.5" style={{color:"var(--muted)"}}>Дедлайн</label><input type="date" value={formValues.deadline}
                    min={activeForm?.mode==="edit"&&activeForm.taskId?(()=>{const t=tasks.find(x=>x.id===activeForm.taskId);return t?new Date(t.createdAt).toISOString().substring(0,10):new Date().toISOString().substring(0,10);})():new Date().toISOString().substring(0,10)}
                    max="2100-12-31"
                    onChange={e=>setFormValues(f=>({...f,deadline:e.target.value}))} className={iC} style={iS} onFocus={fB} onBlur={bB}/></div>
                  <div><label className="block text-xs mb-1.5" style={{color:"var(--muted)"}}>«Срочно» начиная с</label><input type="date" value={formValues.urgentDate}
                    max={formValues.deadline||"2100-12-31"}
                    onChange={e=>setFormValues(f=>({...f,urgentDate:e.target.value}))} className={iC} style={iS} onFocus={fB} onBlur={bB}/></div>
                </div>
              </div>
              <div>
                <label className="block text-sm font-semibold mb-2">Люди</label>
                <div className="flex items-center gap-3 mb-3">
                  <span className="text-sm" style={{color:"var(--muted)"}}>Максимум участников:</span>
                  <input type="number" min={1} max={50} value={formValues.maxParticipants} onChange={e=>setFormValues(f=>({...f,maxParticipants:Math.max(1,parseInt(e.target.value)||1)}))} className="w-20 px-3 py-1.5 rounded-lg border text-sm text-center outline-none" style={{backgroundColor:"var(--bg3)",borderColor:"var(--border)",color:"var(--text)"}}/>
                  {formValues.participants.length>0&&<span className="text-xs" style={{color:"var(--muted)"}}>Выбрано: {formValues.participants.length}/{formValues.maxParticipants}</span>}
                </div>
                {eligibleParticipants.length===0
                  ?<div className="text-sm py-3 text-center rounded-xl border border-dashed" style={{color:"var(--muted)",borderColor:"var(--border)"}}>Нет участников проекта</div>
                  :<div className="rounded-xl border overflow-hidden" style={{borderColor:"var(--border)"}}>
                    {eligibleParticipants.map((user,idx)=>{const isSel=formValues.participants.includes(user.id);const isDis=!isSel&&formValues.participants.length>=formValues.maxParticipants;return(
                      <div key={user.id} onClick={()=>{if(!isDis)togglePart(user.id);}} className="flex items-center gap-3 px-4 py-2.5 transition-colors"
                        style={{backgroundColor:isSel?"rgba(240,90,26,0.08)":"transparent",borderTop:idx>0?"1px solid var(--border)":"none",opacity:isDis?0.4:1,cursor:isDis?"not-allowed":"pointer"}}
                        onMouseEnter={e=>{if(!isDis)e.currentTarget.style.backgroundColor=isSel?"rgba(240,90,26,0.12)":"var(--bg3)";}}
                        onMouseLeave={e=>{e.currentTarget.style.backgroundColor=isSel?"rgba(240,90,26,0.08)":"transparent";}}>
                        {user.image?<img src={user.image} alt={user.name} className="w-7 h-7 rounded-full flex-shrink-0"/>:
                          <div className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0" style={{backgroundColor:"rgba(240,90,26,0.2)",color:"var(--orange)"}}>{uInit(user.name)}</div>}
                        <div className="flex-1 min-w-0"><div className="text-sm font-medium">{user.name}</div><div className="text-xs truncate" style={{color:"var(--muted)"}}>{user.email}</div></div>
                        <div className="w-4 h-4 rounded flex items-center justify-center flex-shrink-0" style={{border:`2px solid ${isSel?"var(--orange)":"var(--border)"}`,backgroundColor:isSel?"var(--orange)":"transparent"}}>
                          {isSel&&<span className="text-[10px] text-white font-bold leading-none">✓</span>}
                        </div>
                      </div>);})}
                  </div>}
              </div>
              {formErr&&<div className="text-sm px-3 py-2 rounded-xl" style={{backgroundColor:"rgba(255,80,80,0.1)",color:"#ff8080"}}>{formErr}</div>}
              <div className="flex gap-3 pb-2">
                <button type="button" onClick={closeForm} className="btn-outline flex-1 py-2.5 rounded-xl text-sm font-semibold">Отмена</button>
                <button type="submit" disabled={formSaving} className="btn-primary flex-1 py-2.5 rounded-xl text-sm font-semibold" style={{opacity:formSaving?0.7:1}}>{formSaving?"Сохранение...":activeForm.mode==="create"?"Создать задачу":"Сохранить"}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── TASK DETAIL MODAL ─── */}
      {detailTask&&(
        <div className="fixed inset-0 z-[55] flex items-end sm:items-center justify-center p-0 sm:p-4" style={{backgroundColor:"rgba(0,0,0,0.78)",backdropFilter:"blur(4px)"}}
          onClick={e=>{if(e.target===e.currentTarget)setDetailTask(null);}}>
          <div className="w-full sm:max-w-xl rounded-t-2xl sm:rounded-2xl border flex flex-col" style={{backgroundColor:"var(--bg2)",borderColor:"var(--border)",maxHeight:"90vh"}}>
            <div className="flex items-center justify-between px-6 py-4 border-b flex-shrink-0" style={{borderColor:"var(--border)"}}>
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{backgroundColor:COLUMNS.find(c=>c.key===detailTask.status)?.color}}/>
                <h2 className="text-base font-bold truncate">{detailTask.title}</h2>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                {canManageTasks&&(
                  <button onClick={()=>{setDetailTask(null);openEdit(detailTask);}} className="text-xs px-3 py-1.5 rounded-xl border font-semibold transition-all"
                    style={{borderColor:"var(--border)",color:"#80b0ff"}}
                    onMouseEnter={e=>{e.currentTarget.style.borderColor="#80b0ff";}} onMouseLeave={e=>{e.currentTarget.style.borderColor="var(--border)";}}>✎ Редактировать</button>
                )}
                <button onClick={()=>setDetailTask(null)} className="w-8 h-8 flex items-center justify-center rounded-lg" style={{color:"var(--muted)"}}>✕</button>
              </div>
            </div>
            <div className="overflow-y-auto flex-1 px-6 py-5 flex flex-col gap-5">
              {/* Meta row */}
              <div className="flex flex-wrap gap-2">
                {(()=>{const cx=COMPLEXITY[detailTask.complexity??"medium"];return(
                  <span className="px-2.5 py-1 rounded-full text-xs font-bold" style={{background:cx.bg,color:cx.color}}>{cx.label}</span>);}
                )()}
                <span className="px-2.5 py-1 rounded-full text-xs font-bold" style={{backgroundColor:"var(--bg3)",color:COLUMNS.find(c=>c.key===detailTask.status)?.color}}>
                  {COLUMNS.find(c=>c.key===detailTask.status)?.label}
                </span>
                {detailTask.deadline&&<span className="px-2.5 py-1 rounded-full text-xs font-semibold" style={{backgroundColor:"var(--bg3)",color:"var(--muted)"}}>📅 {new Date(detailTask.deadline).toLocaleDateString("ru-RU",{day:"numeric",month:"long"})}</span>}
                {isUrgent(detailTask)&&<span className="px-2.5 py-1 rounded-full text-xs font-bold" style={{background:"rgba(255,80,80,.15)",color:"#ff8080"}}>Срочно</span>}
              </div>

              {/* Participants */}
              {(detailTask.participants??[]).length>0&&(
                <div>
                  <div className="text-xs font-semibold mb-2" style={{color:"var(--muted)"}}>Участники ({(detailTask.participants??[]).length}/{detailTask.maxParticipants??1})</div>
                  <div className="flex gap-2 flex-wrap">
                    {(detailTask.participants??[]).map(pid=>{const u=eligibleParticipants.find(x=>x.id===pid);if(!u)return null;return(
                      <div key={pid} className="flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs" style={{borderColor:"var(--border)",backgroundColor:"var(--bg3)"}}>
                        {u.image?<img src={u.image} alt={u.name} className="w-4 h-4 rounded-full"/>:
                          <div className="w-4 h-4 rounded-full flex items-center justify-center text-[8px] font-bold" style={{backgroundColor:"rgba(240,90,26,.2)",color:"var(--orange)"}}>{uInit(u.name)}</div>}
                        <span>{u.name}</span>
                      </div>);})}
                  </div>
                </div>
              )}

              {/* Items */}
              {(detailTask.items??[]).filter(Boolean).length>0?(
                <div>
                  <div className="text-xs font-semibold mb-2" style={{color:"var(--muted)"}}>Пункты ({(detailTask.items??[]).filter(Boolean).length})</div>
                  <div className="flex flex-col gap-2">
                    {(detailTask.items??[]).filter(Boolean).map((item,idx)=>renderDetailItem(item,detailTask.id,idx))}
                  </div>
                </div>
              ):(
                <div className="text-sm text-center py-6 rounded-xl border border-dashed" style={{color:"var(--muted)",borderColor:"var(--border)"}}>Нет пунктов</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ─── STATS MODAL ─── */}
      {statsTarget&&(()=>{
        const {user,member}=statsTarget;
        const st=computeStats(user.id,tasks);
        const total=st.onTime+st.late+st.declined;
        const speedLabel=st.speed==="fast"?"⚡ Быстро":st.speed==="slow"?"🐢 Медленно":"🏃 Нормально";
        const speedColor=st.speed==="fast"?"#60c890":st.speed==="slow"?"#ff8080":"#ffd080";

        // Build dots for chart
        const dots:{color:string;title:string}[]=[];
        for(const t of tasks){
          for(const item of (t.items??[]).filter(Boolean)){
            if(item.submittedBy===user.id){
              const late2=t.deadline&&new Date(item.submittedAt!).getTime()>new Date(t.deadline).getTime();
              dots.push({color:late2?"#ffd080":"#60c890",title:item.title||"Пункт"});
            }
            if(item.declinedBy===user.id) dots.push({color:"#ff8080",title:item.title||"Пункт"});
            if((item.itemStatus==="accepted"||item.itemStatus==="pending")&&item.acceptedBy===user.id) dots.push({color:"rgba(240,90,26,.6)",title:item.title||"Пункт"});
          }
        }

        return(
          <div className="fixed inset-0 z-[65] flex items-center justify-center p-4" style={{backgroundColor:"rgba(0,0,0,0.8)",backdropFilter:"blur(4px)"}}
            onClick={e=>{if(e.target===e.currentTarget)setStatsTarget(null);}}>
            <div className="w-full max-w-sm rounded-2xl border flex flex-col overflow-hidden" style={{backgroundColor:"var(--bg2)",borderColor:"var(--border)"}}>
              {/* Header */}
              <div className="flex items-center justify-between px-5 py-4 border-b" style={{borderColor:"var(--border)"}}>
                <span className="text-sm font-bold">Статистика</span>
                <button onClick={()=>setStatsTarget(null)} className="w-8 h-8 flex items-center justify-center rounded-lg" style={{color:"var(--muted)"}}>✕</button>
              </div>
              <div className="px-5 py-5 flex flex-col gap-5">
                {/* User info */}
                <div className="flex items-center gap-4">
                  {user.image?<img src={user.image} alt={user.name} className="w-14 h-14 rounded-2xl flex-shrink-0 object-cover"/>:
                    <div className="w-14 h-14 rounded-2xl flex items-center justify-center text-xl font-black flex-shrink-0" style={{backgroundColor:"rgba(240,90,26,.15)",color:"var(--orange)"}}>{uInit(user.name)}</div>}
                  <div className="flex-1 min-w-0">
                    <div className="font-bold truncate">{user.name}</div>
                    <div className="text-xs truncate mt-0.5" style={{color:"var(--muted)"}}>{user.email}</div>
                    <div className="mt-1.5">
                      {member?.role
                        ?<span className="text-[10px] px-2 py-0.5 rounded-full font-semibold" style={{backgroundColor:"rgba(240,90,26,.15)",color:"var(--orange)"}}>{member.role.name}</span>
                        :!member?<span className="text-[10px] px-2 py-0.5 rounded-full font-semibold" style={{backgroundColor:"rgba(240,90,26,.15)",color:"var(--orange)"}}>Владелец</span>
                        :<span className="text-[10px]" style={{color:"var(--muted)"}}>Без роли</span>}
                    </div>
                  </div>
                </div>

                {/* Stats counters */}
                <div className="grid grid-cols-3 gap-2">
                  {[
                    {label:"В срок",value:st.onTime,color:"#60c890",bg:"rgba(96,200,144,.1)"},
                    {label:"Просрочено",value:st.late,color:"#ffd080",bg:"rgba(255,200,80,.1)"},
                    {label:"Отклонено",value:st.declined,color:"#ff8080",bg:"rgba(255,80,80,.1)"},
                  ].map(s=>(
                    <div key={s.label} className="flex flex-col items-center py-3 rounded-xl" style={{backgroundColor:s.bg}}>
                      <span className="text-2xl font-black" style={{color:s.color}}>{s.value}</span>
                      <span className="text-[9px] font-semibold mt-0.5 text-center" style={{color:s.color}}>{s.label}</span>
                    </div>
                  ))}
                </div>

                {/* Speed badge */}
                <div className="flex items-center justify-center gap-2 py-2.5 rounded-xl" style={{backgroundColor:"var(--bg3)"}}>
                  <span className="text-sm font-bold" style={{color:speedColor}}>{speedLabel}</span>
                  <span className="text-xs" style={{color:"var(--muted)"}}>выполняет задачи</span>
                </div>

                {/* Dot chart */}
                {dots.length>0&&(
                  <div>
                    <div className="text-[10px] font-semibold mb-2" style={{color:"var(--muted)"}}>Активность по пунктам</div>
                    <div className="flex flex-wrap gap-1.5">
                      {dots.map((dot,i)=>(
                        <div key={i} title={dot.title} className="w-3 h-3 rounded-sm" style={{backgroundColor:dot.color}}/>
                      ))}
                    </div>
                    <div className="flex gap-3 mt-2">
                      {[{color:"#60c890",label:"В срок"},{color:"#ffd080",label:"Поздно"},{color:"#ff8080",label:"Отклонено"},{color:"rgba(240,90,26,.6)",label:"В работе"}].map(l=>(
                        <div key={l.label} className="flex items-center gap-1">
                          <div className="w-2.5 h-2.5 rounded-sm" style={{backgroundColor:l.color}}/>
                          <span className="text-[9px]" style={{color:"var(--muted)"}}>{l.label}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {dots.length===0&&total===0&&(
                  <div className="text-center text-xs py-2" style={{color:"var(--muted)"}}>Активности пока нет</div>
                )}

                {/* Role management in stats */}
                {canManageRoles&&member&&(
                  <div className="border-t pt-4" style={{borderColor:"var(--border)"}}>
                    <label className="block text-xs font-semibold mb-2" style={{color:"var(--muted)"}}>Роль</label>
                    <div className="flex gap-2">
                      <select value={member.roleId??""} onChange={e=>changeMemberRole(member.userId,e.target.value)}
                        className="flex-1 px-3 py-1.5 rounded-xl border text-xs outline-none" style={{backgroundColor:"var(--bg3)",borderColor:"var(--border)",color:"var(--text)"}}>
                        <option value="">— Без роли —</option>
                        {roles.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}
                      </select>
                      <button onClick={()=>removeMember(member.userId)} className="px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all"
                        style={{borderColor:"rgba(255,80,80,.3)",color:"#ff8080",backgroundColor:"rgba(255,80,80,.08)"}}>
                        Удалить
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* ─── TOAST STACK ─── */}
      <div className="fixed bottom-5 right-5 z-[200] flex flex-col gap-2 pointer-events-none">
        {toasts.map(t=>{
          const styles={
            success:{bg:"rgba(30,60,40,.97)",border:"rgba(96,200,144,.4)",icon:"✓",color:"#60c890"},
            error:  {bg:"rgba(60,20,20,.97)",border:"rgba(255,80,80,.4)", icon:"✕",color:"#ff8080"},
            info:   {bg:"rgba(40,28,14,.97)",border:"rgba(240,90,26,.4)", icon:"ℹ",color:"var(--orange)"},
          }[t.type];
          return(
            <div key={t.id} className="pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-2xl border text-sm font-medium shadow-xl"
              style={{backgroundColor:styles.bg,borderColor:styles.border,color:"var(--text)",minWidth:240,maxWidth:340,backdropFilter:"blur(8px)"}}>
              <span className="text-base flex-shrink-0 font-bold" style={{color:styles.color}}>{styles.icon}</span>
              <span className="flex-1 leading-snug">{t.msg}</span>
            </div>
          );
        })}
      </div>

      {/* ─── CONFIRM MODAL ─── */}
      {confirmModal&&(
        <div className="fixed inset-0 z-[300] flex items-center justify-center p-4" style={{backgroundColor:"rgba(0,0,0,0.7)",backdropFilter:"blur(4px)"}}>
          <div className="w-full max-w-sm rounded-2xl border p-6" style={{backgroundColor:"var(--bg2)",borderColor:"var(--border)"}}>
            <p className="text-sm leading-relaxed mb-5">{confirmModal.msg}</p>
            <div className="flex gap-3">
              <button onClick={()=>setConfirmModal(null)} className="btn-outline flex-1 py-2.5 rounded-xl text-sm font-semibold">Отмена</button>
              <button onClick={()=>{confirmModal.onOk();setConfirmModal(null);}} className="flex-1 py-2.5 rounded-xl text-sm font-semibold"
                style={{backgroundColor:"rgba(255,80,80,0.15)",color:"#ff8080",border:"1px solid rgba(255,80,80,0.3)"}}>Удалить</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
