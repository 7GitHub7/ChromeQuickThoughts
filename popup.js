let token = null;

// Log in
function authenticate(callback) {
  if (token) return callback();
  chrome.identity.getAuthToken({ interactive: true }, (t) => {
    if (chrome.runtime.lastError || !t) {
      showStatus("Login error" + chrome.runtime.lastError.message);
      return;
    }
    token = t;
    callback();
  });
}

// =====================
// Local tasks
// =====================

function loadLocalTasks() {
  const tasks = JSON.parse(localStorage.getItem("localTasks") || "[]");
  const list = document.getElementById("localTasks");
  list.innerHTML = "";

  tasks.forEach((task, index) => {
    const li = document.createElement("li");
    li.textContent = task.title;

    const btnContainer = document.createElement("div");
    btnContainer.style.display = "flex";
    btnContainer.style.gap = "5px";
    btnContainer.style.marginLeft = "auto";

    const syncBtn = document.createElement("button");
    syncBtn.textContent = "Sync";
    syncBtn.onclick = () => syncSingleTask(task, index);

    const deleteBtn = document.createElement("button");
    deleteBtn.textContent = "Usuń";
    deleteBtn.style.backgroundColor = "#e74c3c";
    deleteBtn.onclick = () => {
      removeLocalTask(index);
      showStatus("Deleted");
    };

    btnContainer.appendChild(syncBtn);
    btnContainer.appendChild(deleteBtn);

    li.appendChild(btnContainer);
    list.appendChild(li);
  });
}

function addLocalTask(title) {
  const tasks = JSON.parse(localStorage.getItem("localTasks") || "[]");
  tasks.push({ title });
  localStorage.setItem("localTasks", JSON.stringify(tasks));
  loadLocalTasks();
}

function removeLocalTask(index) {
  const tasks = JSON.parse(localStorage.getItem("localTasks") || "[]");
  tasks.splice(index, 1);
  localStorage.setItem("localTasks", JSON.stringify(tasks));
  loadLocalTasks();
}

// =====================
// Google Tasks API
// =====================

async function getOrCreateQuickThoughtsList() {
  const res = await fetch(
    "https://tasks.googleapis.com/tasks/v1/users/@me/lists",
    {
      headers: { Authorization: "Bearer " + token },
    }
  );
  const data = await res.json();
  let list = data.items?.find((l) => l.title === "QuickThoughts");
  if (!list) {
    const create = await fetch(
      "https://tasks.googleapis.com/tasks/v1/users/@me/lists",
      {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ title: "QuickThoughts" }),
      }
    );
    list = await create.json();
  }
  return list.id;
}

function syncSingleTask(task, index) {
  authenticate(async () => {
    try {
      const listId = await getOrCreateQuickThoughtsList();
      const res = await fetch(
        `https://tasks.googleapis.com/tasks/v1/lists/${listId}/tasks`,
        {
          method: "POST",
          headers: {
            Authorization: "Bearer " + token,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ title: task.title }),
        }
      );

      if (res.ok) {
        showStatus("Synced: " + task.title);
        removeLocalTask(index);
      } else {
        const err = await res.json();
        showStatus("Error: " + err.error.message);
      }
    } catch (e) {
      showStatus("Sync error: " + e.message);
    }
  });
}

function loadRemoteTasks() {
  authenticate(async () => {
    try {
      const listId = await getOrCreateQuickThoughtsList();
      const res = await fetch(
        `https://tasks.googleapis.com/tasks/v1/lists/${listId}/tasks`,
        {
          headers: { Authorization: "Bearer " + token },
        }
      );
      const data = await res.json();
      const list = document.getElementById("remoteTasks");
      list.innerHTML = "";

      if (!data.items || data.items.length === 0) {
        list.innerHTML = "<li>No tasks in Google Tasks.</li>";
        return;
      }

      data.items.forEach((task) => {
        const li = document.createElement("li");
        li.textContent = task.title;
        list.appendChild(li);
      });
    } catch (e) {
      showStatus("Fetching error: " + e.message);
    }
  });
}

// =====================
//  UI
// =====================

function showStatus(msg) {
  document.getElementById("status").textContent = msg;
}

document.getElementById("addLocalBtn").addEventListener("click", () => {
  const input = document.getElementById("thoughtInput");
  const text = input.value.trim();
  if (text) {
    addLocalTask(text);
    input.value = "";
    showStatus("Added");
  }
});

document
  .getElementById("loadRemoteBtn")
  .addEventListener("click", loadRemoteTasks);

// =====================
// Start
// =====================

document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const message = chrome.i18n.getMessage(el.getAttribute("data-i18n"));
    if (message) el.textContent = message;
  });

  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    const message = chrome.i18n.getMessage(
      el.getAttribute("data-i18n-placeholder")
    );
    if (message) el.placeholder = message;
  });
  loadLocalTasks();
});
