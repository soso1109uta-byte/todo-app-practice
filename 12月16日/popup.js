const MEMBERS = ["自分", "上司（佐藤）", "同僚（鈴木）", "同僚（田中）"];
const PRIORITY_ORDER = { high: 1, medium: 2, low: 3 };
const PRIORITY_LABEL = { high: "高", medium: "中", low: "低" };

let selectedMember = "自分";
let tasks = [];

const actorSelect = document.getElementById("actorSelect");
const memberTabs = document.getElementById("memberTabs");
const nowWorkingList = document.getElementById("nowWorkingList");
const todoForm = document.getElementById("todoForm");
const taskInput = document.getElementById("taskInput");
const prioritySelect = document.getElementById("prioritySelect");
const todoList = document.getElementById("todoList");

// 初期サンプルデータ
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

// ストレージ読み込み（拡張機能 / 通常ブラウザ両対応）
function loadTasks() {
  return new Promise((resolve) => {
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get(["teamTodoTasks"], (result) => {
        resolve(result.teamTodoTasks || DEFAULT_TASKS);
      });
    } else {
      const saved = localStorage.getItem("teamTodoTasks");
      resolve(saved ? JSON.parse(saved) : DEFAULT_TASKS);
    }
  });
}

function saveTasks() {
  if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
    chrome.storage.local.set({ teamTodoTasks: tasks });
  } else {
    localStorage.setItem("teamTodoTasks", JSON.stringify(tasks));
  }
}

function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderTabs() {
  memberTabs.innerHTML = "";
  MEMBERS.forEach((member) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `tab-btn ${member === selectedMember ? "active" : ""}`;
    btn.textContent = member;
    btn.addEventListener("click", () => {
      selectedMember = member;
      render();
    });
    memberTabs.appendChild(btn);
  });
}

function renderNowWorking() {
  const workingTasks = tasks.filter((t) => t.working && !t.completed);
  if (workingTasks.length === 0) {
    nowWorkingList.innerHTML = `<div class="now-empty">現在作業中のタスクはありません</div>`;
    return;
  }

  nowWorkingList.innerHTML = workingTasks
    .map(
      (t) => `
      <div class="now-item">
        <span class="now-owner">${escapeHtml(t.owner)}</span>
        <span>▶ ${escapeHtml(t.title)}</span>
      </div>
    `
    )
    .join("");
}

function renderTodoList() {
  const filtered = tasks
    .filter((t) => t.owner === selectedMember)
    .sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      if (a.working !== b.working) return a.working ? -1 : 1;
      return PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
    });

  if (filtered.length === 0) {
    todoList.innerHTML = `<li class="now-empty">タスクはまだありません</li>`;
    return;
  }

  todoList.innerHTML = "";
  filtered.forEach((task) => {
    const li = document.createElement("li");
    li.className = `todo-item ${task.completed ? "completed" : ""} ${
      task.working && !task.completed ? "working-row" : ""
    }`;

    li.innerHTML = `
      <div class="todo-left">
        <input type="checkbox" class="todo-checkbox" ${task.completed ? "checked" : ""} />
        <div class="todo-content">
          <span class="todo-title">${escapeHtml(task.title)}</span>
          <div class="todo-meta">
            <span class="priority-badge ${
              task.priority === "high" ? "priority-high" : ""
            }">優先:${PRIORITY_LABEL[task.priority]}</span>
            <span>追加: ${escapeHtml(task.addedBy)}</span>
          </div>
        </div>
      </div>
      <div class="todo-actions">
        <button type="button" class="btn btn-work ${task.working ? "is-working" : ""}">
          ${task.working ? "作業中" : "開始"}
        </button>
        <button type="button" class="btn btn-delete">削除</button>
      </div>
    `;

    // 完了切り替え
    li.querySelector(".todo-checkbox").addEventListener("change", () => {
      task.completed = !task.completed;
      if (task.completed) task.working = false;
      saveTasks();
      render();
    });

    // 作業中切り替え（同じ人の他の作業中タスクは自動でオフにする）
    li.querySelector(".btn-work").addEventListener("click", () => {
      if (task.completed) return;
      const nextState = !task.working;
      tasks.forEach((t) => {
        if (t.owner === task.owner) t.working = false;
      });
      task.working = nextState;
      saveTasks();
      render();
    });

    // 削除
    li.querySelector(".btn-delete").addEventListener("click", () => {
      tasks = tasks.filter((t) => t.id !== task.id);
      saveTasks();
      render();
    });

    todoList.appendChild(li);
  });
}

function render() {
  renderTabs();
  renderNowWorking();
  renderTodoList();
}

todoForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const title = taskInput.value.trim();
  if (!title) return;

  tasks.push({
    id: Date.now().toString(),
    owner: selectedMember,
    title,
    priority: prioritySelect.value,
    working: false,
    completed: false,
    addedBy: actorSelect.value,
  });

  taskInput.value = "";
  saveTasks();
  render();
});

loadTasks().then((loaded) => {
  tasks = loaded;
  render();
});