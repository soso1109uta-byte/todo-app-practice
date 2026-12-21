const PRIORITY_ORDER = { high: 1, medium: 2, low: 3 };
const PRIORITY_LABEL = { high: "高", medium: "中", low: "低" };

const DEFAULT_MEMBERS = ["自分", "上司（佐藤）", "同僚（鈴木）", "同僚（田中）"];
const DEFAULT_TASKS = [
  {
    id: "1",
    owner: "自分",
    title: "提案資料の構成案を作成",
    priority: "high",
    working: true,
    completed: false,
    addedBy: "自分",
  },
  {
    id: "2",
    owner: "上司（佐藤）",
    title: "クライアント見積もりの承認",
    priority: "high",
    working: true,
    completed: false,
    addedBy: "上司（佐藤）",
  },
  {
    id: "3",
    owner: "同僚（鈴木）",
    title: "デザイン案の修正",
    priority: "medium",
    working: false,
    completed: false,
    addedBy: "上司（佐藤）",
  },
];

let members = [];
let tasks = [];
let calendarEvents = [];
let notifications = [];
let currentActor = "";
let activeMainTab = "my";
const expandedMembers = new Set();

const actorSelect = document.getElementById("actorSelect");
const toggleMemberMgrBtn = document.getElementById("toggleMemberMgrBtn");
const memberManager = document.getElementById("memberManager");
const newMemberInput = document.getElementById("newMemberInput");
const addMemberBtn = document.getElementById("addMemberBtn");
const memberManageList = document.getElementById("memberManageList");

const openAddModalBtn = document.getElementById("openAddModalBtn");
const addTaskModal = document.getElementById("addTaskModal");
const closeAddModalBtn = document.getElementById("closeAddModalBtn");
const cancelAddModalBtn = document.getElementById("cancelAddModalBtn");
const todoForm = document.getElementById("todoForm");
const taskInput = document.getElementById("taskInput");
const targetMemberSelect = document.getElementById("targetMemberSelect");
const prioritySelect = document.getElementById("prioritySelect");

const mainTabBtns = document.querySelectorAll(".main-tab-btn");
const panelMy = document.getElementById("panelMy");
const panelTeam = document.getElementById("panelTeam");
const panelNotify = document.getElementById("panelNotify");
const notifyBadge = document.getElementById("notifyBadge");

const syncCalendarBtn = document.getElementById("syncCalendarBtn");
const calendarStatus = document.getElementById("calendarStatus");
const calendarList = document.getElementById("calendarList");
const myTaskHeading = document.getElementById("myTaskHeading");
const myTaskCount = document.getElementById("myTaskCount");
const myTodoList = document.getElementById("myTodoList");

const teamStatusList = document.getElementById("teamStatusList");

const markAllReadBtn = document.getElementById("markAllReadBtn");
const clearNotifyBtn = document.getElementById("clearNotifyBtn");
const notifyList = document.getElementById("notifyList");

function loadData() {
  return new Promise((resolve) => {
    const keys = [
      "teamTodoMembers",
      "teamTodoTasks",
      "teamTodoActor",
      "teamTodoEvents",
      "teamTodoNotifications",
    ];
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get(keys, (result) => {
        resolve({
          members: result.teamTodoMembers || [...DEFAULT_MEMBERS],
          tasks: result.teamTodoTasks || [...DEFAULT_TASKS],
          actor: result.teamTodoActor || "",
          events: result.teamTodoEvents || [],
          notifications: result.teamTodoNotifications || [],
        });
      });
    } else {
      resolve({
        members: JSON.parse(localStorage.getItem("teamTodoMembers") || "null") || [...DEFAULT_MEMBERS],
        tasks: JSON.parse(localStorage.getItem("teamTodoTasks") || "null") || [...DEFAULT_TASKS],
        actor: localStorage.getItem("teamTodoActor") || "",
        events: JSON.parse(localStorage.getItem("teamTodoEvents") || "null") || [],
        notifications: JSON.parse(localStorage.getItem("teamTodoNotifications") || "null") || [],
      });
    }
  });
}

function saveData() {
  if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
    chrome.storage.local.set({
      teamTodoMembers: members,
      teamTodoTasks: tasks,
      teamTodoActor: currentActor,
      teamTodoEvents: calendarEvents,
      teamTodoNotifications: notifications,
    });
  } else {
    localStorage.setItem("teamTodoMembers", JSON.stringify(members));
    localStorage.setItem("teamTodoTasks", JSON.stringify(tasks));
    localStorage.setItem("teamTodoActor", currentActor);
    localStorage.setItem("teamTodoEvents", JSON.stringify(calendarEvents));
    localStorage.setItem("teamTodoNotifications", JSON.stringify(notifications));
  }
}

function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatNow() {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${mm}/${dd} ${hh}:${mi}`;
}

function pushNotification(text) {
  notifications.unshift({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    text,
    time: formatNow(),
    read: false,
  });
  if (notifications.length > 50) {
    notifications = notifications.slice(0, 50);
  }
}

function openAddModal(defaultOwner) {
  renderMemberSelects();
  if (defaultOwner && members.includes(defaultOwner)) {
    targetMemberSelect.value = defaultOwner;
  } else if (members.includes(currentActor)) {
    targetMemberSelect.value = currentActor;
  }
  taskInput.value = "";
  prioritySelect.value = "medium";
  addTaskModal.classList.remove("hidden");
  setTimeout(() => taskInput.focus(), 0);
}

function closeAddModal() {
  addTaskModal.classList.add("hidden");
}

function formatEventTime(event) {
  if (event.start && event.start.dateTime) {
    const start = new Date(event.start.dateTime);
    const end = event.end && event.end.dateTime ? new Date(event.end.dateTime) : null;
    const fmt = (d) =>
      `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    return end ? `${fmt(start)}〜${fmt(end)}` : fmt(start);
  }
  return "終日";
}

function extractMeetUrl(event) {
  if (event.hangoutLink) return event.hangoutLink;
  if (event.conferenceData && Array.isArray(event.conferenceData.entryPoints)) {
    const video = event.conferenceData.entryPoints.find(
      (ep) => ep.entryPointType === "video"
    );
    if (video && video.uri) return video.uri;
  }
  return "";
}

function openExternalUrl(url) {
  if (!url) return;
  if (typeof chrome !== "undefined" && chrome.tabs && chrome.tabs.create) {
    chrome.tabs.create({ url });
  } else {
    window.open(url, "_blank");
  }
}

function fetchGoogleCalendarToday() {
  if (typeof chrome === "undefined" || !chrome.identity || !chrome.identity.getAuthToken) {
    calendarStatus.textContent = "Chrome拡張機能として読み込むとカレンダー連携できます。";
    return;
  }

  calendarStatus.textContent = "Googleカレンダーを取得中...";
  chrome.identity.getAuthToken({ interactive: true }, async (token) => {
    if (chrome.runtime.lastError || !token) {
      calendarStatus.textContent =
        "認証に失敗しました（manifest.json の client_id を確認してください）。";
      return;
    }

    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
    const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);

    const params = new URLSearchParams({
      timeMin: startOfDay.toISOString(),
      timeMax: endOfDay.toISOString(),
      singleEvents: "true",
      orderBy: "startTime",
    });

    try {
      const res = await fetch(
        `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      calendarEvents = (data.items || []).map((ev) => ({
        id: ev.id,
        title: ev.summary || "(タイトルなし)",
        time: formatEventTime(ev),
        meetUrl: extractMeetUrl(ev),
        htmlLink: ev.htmlLink || "",
      }));

      calendarStatus.textContent =
        calendarEvents.length === 0 ? "今日の予定はありません" : "";
      saveData();
      renderCalendar();
    } catch (err) {
      calendarStatus.textContent = "予定の取得に失敗しました。再試行してください。";
      console.error(err);
    }
  });
}

function renderCalendar() {
  calendarList.innerHTML = "";
  calendarEvents.forEach((ev) => {
    const li = document.createElement("li");
    li.className = "calendar-item";

    const targetUrl = ev.meetUrl || ev.htmlLink;
    const btnLabel = ev.meetUrl ? "Meetを開く" : "予定を開く";

    li.innerHTML = `
      <div class="calendar-info">
        <span class="calendar-time">${escapeHtml(ev.time)}</span>
        <span class="calendar-title">${escapeHtml(ev.title)}</span>
      </div>
      ${
        targetUrl
          ? `<button type="button" class="btn btn-meet btn-xs">${btnLabel}</button>`
          : ""
      }
    `;

    const openBtn = li.querySelector(".btn-meet");
    if (openBtn) {
      openBtn.addEventListener("click", () => openExternalUrl(targetUrl));
    }

    calendarList.appendChild(li);
  });
}

function renderMemberSelects() {
  if (!members.includes(currentActor)) {
    currentActor = members[0] || "";
  }

  const prevTarget = targetMemberSelect.value;
  actorSelect.innerHTML = "";
  targetMemberSelect.innerHTML = "";

  members.forEach((m) => {
    const opt1 = document.createElement("option");
    opt1.value = m;
    opt1.textContent = m;
    if (m === currentActor) opt1.selected = true;
    actorSelect.appendChild(opt1);

    const opt2 = document.createElement("option");
    opt2.value = m;
    opt2.textContent = `担当: ${m}`;
    if (prevTarget === m) opt2.selected = true;
    targetMemberSelect.appendChild(opt2);
  });
}

function renderMemberManager() {
  memberManageList.innerHTML = "";
  members.forEach((member, index) => {
    const li = document.createElement("li");
    li.className = "member-manage-item";

    const input = document.createElement("input");
    input.type = "text";
    input.value = member;

    const renameBtn = document.createElement("button");
    renameBtn.type = "button";
    renameBtn.className = "btn btn-add btn-xs";
    renameBtn.textContent = "変更";
    renameBtn.addEventListener("click", () => {
      const newName = input.value.trim();
      if (!newName || newName === member) return;
      if (members.includes(newName)) {
        alert("同じ名前のメンバーがすでにいます。");
        return;
      }

      members[index] = newName;
      tasks.forEach((t) => {
        if (t.owner === member) t.owner = newName;
        if (t.addedBy === member) t.addedBy = newName;
      });
      if (expandedMembers.has(member)) {
        expandedMembers.delete(member);
        expandedMembers.add(newName);
      }
      if (currentActor === member) currentActor = newName;

      saveData();
      render();
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn btn-delete btn-xs";
    delBtn.textContent = "削除";
    delBtn.disabled = members.length <= 1;
    delBtn.addEventListener("click", () => {
      if (members.length <= 1) return;
      if (!confirm(`「${member}」と、その人のタスクを削除しますか？`)) return;

      members = members.filter((m) => m !== member);
      tasks = tasks.filter((t) => t.owner !== member);
      expandedMembers.delete(member);
      if (currentActor === member) currentActor = members[0];

      saveData();
      render();
    });

    li.appendChild(input);
    li.appendChild(renameBtn);
    li.appendChild(delBtn);
    memberManageList.appendChild(li);
  });
}

function createTaskElement(task) {
  const li = document.createElement("li");
  li.className = `todo-item ${task.completed ? "completed" : ""} ${
    task.working && !task.completed ? "working-row" : ""
  }`;

  li.innerHTML = `
    <span class="todo-title">${escapeHtml(task.title)}</span>
    <div class="todo-bottom">
      <div class="todo-meta">
        <span class="priority-badge ${
          task.priority === "high" ? "priority-high" : ""
        }">優先:${PRIORITY_LABEL[task.priority]}</span>
        ${
          task.working && !task.completed
            ? `<span class="working-badge">作業中</span>`
            : ""
        }
        <span>追加: ${escapeHtml(task.addedBy)}</span>
      </div>
      <div class="todo-actions">
        <button type="button" class="btn btn-work ${
          task.working ? "is-working" : ""
        }" ${task.completed ? "disabled" : ""}>
          ${task.working ? "戻る" : "いまやる"}
        </button>
        <button type="button" class="btn btn-done ${
          task.completed ? "is-completed" : ""
        }">
          ${task.completed ? "戻す" : "作業完了"}
        </button>
        <button type="button" class="btn btn-delete">削除</button>
      </div>
    </div>
  `;

  li.querySelector(".btn-work").addEventListener("click", () => {
    if (task.completed) return;
    const nextState = !task.working;
    tasks.forEach((t) => {
      if (t.owner === task.owner) t.working = false;
    });
    task.working = nextState;
    if (nextState) {
      pushNotification(`${currentActor} が「${task.title}」（担当: ${task.owner}）を開始しました`);
    }
    saveData();
    render();
  });

  li.querySelector(".btn-done").addEventListener("click", () => {
    task.completed = !task.completed;
    if (task.completed) {
      task.working = false;
      pushNotification(`${currentActor} が「${task.title}」（担当: ${task.owner}）を完了しました`);
    } else {
      pushNotification(`${currentActor} が「${task.title}」（担当: ${task.owner}）を未完了に戻しました`);
    }
    saveData();
    render();
  });

  li.querySelector(".btn-delete").addEventListener("click", () => {
    tasks = tasks.filter((t) => t.id !== task.id);
    pushNotification(`${currentActor} が ${task.owner} のタスク「${task.title}」を削除しました`);
    saveData();
    render();
  });

  return li;
}

function getSortedTasksForMember(member) {
  return tasks
    .filter((t) => t.owner === member)
    .sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      if (a.working !== b.working) return a.working ? -1 : 1;
      return PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
    });
}

function renderMyTasks() {
  myTaskHeading.textContent = `${currentActor} のタスク`;
  const myTasks = getSortedTasksForMember(currentActor);
  const openCount = myTasks.filter((t) => !t.completed).length;
  myTaskCount.textContent = `未完了 ${openCount}件 / 全 ${myTasks.length}件`;

  myTodoList.innerHTML = "";
  if (myTasks.length === 0) {
    myTodoList.innerHTML = `<li class="empty-msg">タスクはまだありません</li>`;
    return;
  }
  myTasks.forEach((t) => myTodoList.appendChild(createTaskElement(t)));
}

function renderTeamStatus() {
  teamStatusList.innerHTML = "";

  members.forEach((member) => {
    const memberTasks = getSortedTasksForMember(member);
    const activeTask = memberTasks.find((t) => t.working && !t.completed);
    const openTasks = memberTasks.filter((t) => !t.completed);
    const highCount = openTasks.filter((t) => t.priority === "high").length;
    const isExpanded = expandedMembers.has(member);

    const card = document.createElement("div");
    card.className = `member-card ${activeTask ? "has-working" : ""}`;

    card.innerHTML = `
      <div class="member-card-header">
        <div class="member-card-top">
          <div class="member-name-wrap">
            <span class="member-name">${escapeHtml(member)}</span>
            <span class="status-pill ${activeTask ? "status-working" : "status-idle"}">
              ${activeTask ? "作業中" : "待機中"}
            </span>
          </div>
          <span class="member-counts">未完了 ${openTasks.length}件（高 ${highCount}）</span>
        </div>
        <div class="member-card-summary">
          ${
            activeTask
              ? `<span class="member-current-task">▶ ${escapeHtml(activeTask.title)}</span>`
              : `<span class="member-idle-text">現在取り組んでいるタスクはありません</span>`
          }
        </div>
        <div class="member-card-actions">
          <button type="button" class="btn btn-add btn-xs btn-add-for">＋ タスク追加</button>
          <button type="button" class="btn btn-slate btn-xs btn-toggle-tasks">
            ${isExpanded ? "タスクを閉じる" : `タスク一覧 (${memberTasks.length})`}
          </button>
        </div>
      </div>
    `;

    card.querySelector(".btn-add-for").addEventListener("click", () => {
      openAddModal(member);
    });

    card.querySelector(".btn-toggle-tasks").addEventListener("click", () => {
      if (expandedMembers.has(member)) {
        expandedMembers.delete(member);
      } else {
        expandedMembers.add(member);
      }
      renderTeamStatus();
    });

    if (isExpanded) {
      const taskBox = document.createElement("div");
      taskBox.className = "member-card-tasks";
      const ul = document.createElement("ul");
      ul.className = "todo-list";

      if (memberTasks.length === 0) {
        ul.innerHTML = `<li class="empty-msg">タスクはまだありません</li>`;
      } else {
        memberTasks.forEach((t) => ul.appendChild(createTaskElement(t)));
      }
      taskBox.appendChild(ul);
      card.appendChild(taskBox);
    }

    teamStatusList.appendChild(card);
  });
}

function renderNotifications() {
  const unreadCount = notifications.filter((n) => !n.read).length;
  if (unreadCount > 0) {
    notifyBadge.textContent = unreadCount > 99 ? "99+" : String(unreadCount);
    notifyBadge.classList.remove("hidden");
  } else {
    notifyBadge.classList.add("hidden");
  }

  notifyList.innerHTML = "";
  if (notifications.length === 0) {
    notifyList.innerHTML = `<li class="empty-msg">通知はまだありません</li>`;
    return;
  }

  notifications.forEach((n) => {
    const li = document.createElement("li");
    li.className = `notify-item ${n.read ? "" : "unread"}`;
    li.innerHTML = `
      <span class="notify-text">${escapeHtml(n.text)}</span>
      <span class="notify-time">${escapeHtml(n.time)}</span>
    `;
    notifyList.appendChild(li);
  });
}

function renderTabs() {
  mainTabBtns.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === activeMainTab);
  });
  panelMy.classList.toggle("hidden", activeMainTab !== "my");
  panelTeam.classList.toggle("hidden", activeMainTab !== "team");
  panelNotify.classList.toggle("hidden", activeMainTab !== "notify");
}

function render() {
  renderMemberSelects();
  renderMemberManager();
  renderCalendar();
  renderMyTasks();
  renderTeamStatus();
  renderNotifications();
  renderTabs();
}

mainTabBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    activeMainTab = btn.dataset.tab;
    renderTabs();
  });
});

openAddModalBtn.addEventListener("click", () => openAddModal());
closeAddModalBtn.addEventListener("click", closeAddModal);
cancelAddModalBtn.addEventListener("click", closeAddModal);
addTaskModal.addEventListener("click", (e) => {
  if (e.target === addTaskModal) closeAddModal();
});

syncCalendarBtn.addEventListener("click", fetchGoogleCalendarToday);

actorSelect.addEventListener("change", () => {
  currentActor = actorSelect.value;
  saveData();
  renderMyTasks();
});

toggleMemberMgrBtn.addEventListener("click", () => {
  memberManager.classList.toggle("hidden");
  toggleMemberMgrBtn.textContent = memberManager.classList.contains("hidden")
    ? "メンバー"
    : "閉じる";
});

addMemberBtn.addEventListener("click", () => {
  const name = newMemberInput.value.trim();
  if (!name) return;
  if (members.includes(name)) {
    alert("同じ名前のメンバーがすでにいます。");
    return;
  }
  members.push(name);
  newMemberInput.value = "";
  saveData();
  render();
});

todoForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const title = taskInput.value.trim();
  if (!title) return;

  const owner = targetMemberSelect.value;
  const actor = currentActor || members[0];
  tasks.push({
    id: Date.now().toString(),
    owner,
    title,
    priority: prioritySelect.value,
    working: false,
    completed: false,
    addedBy: actor,
  });

  pushNotification(`${actor} が ${owner} にタスク「${title}」を追加しました`);
  closeAddModal();
  saveData();
  render();
});

markAllReadBtn.addEventListener("click", () => {
  notifications.forEach((n) => {
    n.read = true;
  });
  saveData();
  renderNotifications();
});

clearNotifyBtn.addEventListener("click", () => {
  notifications = [];
  saveData();
  renderNotifications();
});

loadData().then((loaded) => {
  members = loaded.members;
  tasks = loaded.tasks;
  calendarEvents = loaded.events;
  notifications = loaded.notifications;
  currentActor = members.includes(loaded.actor) ? loaded.actor : (members[0] || "");
  render();
});