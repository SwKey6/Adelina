const STORAGE_KEY = "adelina-birthday-responses-v1";
const ADMIN_LOGIN = "Adelina";
const ADMIN_PASSWORD = "Adelina123123";
const EVENT_DATE = new Date("2026-09-13T16:45:00+03:00");
const SUPABASE_URL = String(window.ADELINA_CONFIG?.supabaseUrl || "").replace(/\/$/, "");
const SUPABASE_KEY = String(window.ADELINA_CONFIG?.supabasePublishableKey || "").trim();
const HAS_SUPABASE = /^https:\/\/[a-z0-9]+\.supabase\.co$/.test(SUPABASE_URL) && SUPABASE_KEY.startsWith("sb_publishable_");
let dashboardResponses = [];

const welcome = document.querySelector("#welcome");
const invitation = document.querySelector("#invitation");
const openInvitation = document.querySelector("#openInvitation");
const guestForm = document.querySelector("#guestForm");
const formStatus = document.querySelector("#formStatus");
const attendingSections = [...document.querySelectorAll(".attending-only")];

openInvitation.addEventListener("click", () => {
  welcome.classList.add("is-open");
  invitation.classList.add("is-visible");
  invitation.setAttribute("aria-hidden", "false");
  document.body.classList.remove("is-locked");
  setTimeout(() => document.querySelector("#top").focus?.(), 900);
});

function updateCountdown() {
  const distance = EVENT_DATE.getTime() - Date.now();
  const timer = document.querySelector("#countdown");
  const done = document.querySelector("#countdownDone");

  if (distance <= 0) {
    timer.hidden = true;
    done.hidden = false;
    return;
  }

  const values = {
    days: Math.floor(distance / 86_400_000),
    hours: Math.floor((distance % 86_400_000) / 3_600_000),
    minutes: Math.floor((distance % 3_600_000) / 60_000),
    seconds: Math.floor((distance % 60_000) / 1_000),
  };

  Object.entries(values).forEach(([id, value]) => {
    document.querySelector(`#${id}`).textContent = String(value).padStart(2, "0");
  });
}

updateCountdown();
setInterval(updateCountdown, 1000);

const revealObserver = new IntersectionObserver(
  (entries) => entries.forEach((entry) => entry.isIntersecting && entry.target.classList.add("is-visible")),
  { threshold: 0.12 }
);
document.querySelectorAll(".reveal").forEach((element) => revealObserver.observe(element));

function setAttendanceState(value) {
  const isDeclining = value === "К сожалению, не смогу присутствовать";
  attendingSections.forEach((section) => {
    section.classList.toggle("is-disabled", isDeclining);
    section.querySelectorAll("input").forEach((input) => {
      input.disabled = isDeclining;
      if (isDeclining) input.checked = false;
    });
  });
}

guestForm.querySelectorAll('input[name="attendance"]').forEach((radio) => {
  radio.addEventListener("change", (event) => setAttendanceState(event.target.value));
});

const alcoholInputs = [...guestForm.querySelectorAll('input[name="alcohol"]')];
alcoholInputs.forEach((input) => {
  input.addEventListener("change", () => {
    if (input.dataset.exclusive !== undefined && input.checked) {
      alcoholInputs.filter((item) => item !== input).forEach((item) => (item.checked = false));
    } else if (input.checked) {
      alcoholInputs.find((item) => item.dataset.exclusive !== undefined).checked = false;
    }
  });
});

function readLocalResponses() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
}

function saveLocalResponses(responses) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(responses));
}

async function supabaseRequest(path, options = {}) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.message || `Ошибка Supabase: ${response.status}`);
  }

  if (response.status === 204) return null;
  return response.json().catch(() => null);
}

async function sendToSupabase(response) {
  if (!HAS_SUPABASE) return false;
  await supabaseRequest("rsvps", {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({
      id: response.id,
      created_at: response.createdAt,
      name: response.name,
      attendance: response.attendance,
      guest_count: response.guestCount,
      hot_meal: response.hotMeal,
      alcohol: response.alcohol,
      soft_drinks: response.softDrinks,
      wish: response.wish,
    }),
  });
  return true;
}

async function loadFromSupabase() {
  if (!HAS_SUPABASE) return readLocalResponses();
  const rows = await supabaseRequest("rpc/get_rsvps", {
    method: "POST",
    body: JSON.stringify({ p_password: ADMIN_PASSWORD }),
  });
  return (rows || []).map((row) => ({
    id: row.id,
    createdAt: row.created_at,
    name: row.name,
    attendance: row.attendance,
    guestCount: row.guest_count,
    hotMeal: row.hot_meal,
    alcohol: row.alcohol || [],
    softDrinks: row.soft_drinks || [],
    wish: row.wish || "",
  }));
}

function getCheckedValues(form, name) {
  return [...form.querySelectorAll(`input[name="${name}"]:checked`)].map((input) => input.value);
}

guestForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  formStatus.className = "form-status";

  const data = new FormData(guestForm);
  const attendance = data.get("attendance");
  const isAttending = attendance === "Конечно!";

  if (isAttending && !data.get("guestCount")) {
    formStatus.textContent = "Пожалуйста, укажите количество гостей.";
    formStatus.classList.add("is-error");
    guestForm.querySelector('input[name="guestCount"]').focus();
    return;
  }

  if (isAttending && !data.get("hotMeal")) {
    formStatus.textContent = "Пожалуйста, выберите горячее блюдо.";
    formStatus.classList.add("is-error");
    guestForm.querySelector('input[name="hotMeal"]').focus();
    return;
  }

  const response = {
    id: crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`,
    createdAt: new Date().toISOString(),
    name: String(data.get("name") || "").trim(),
    attendance,
    guestCount: isAttending ? Number(data.get("guestCount")) : 0,
    hotMeal: isAttending ? data.get("hotMeal") || "—" : "—",
    alcohol: isAttending ? getCheckedValues(guestForm, "alcohol") : [],
    softDrinks: isAttending ? getCheckedValues(guestForm, "softDrink") : [],
    wish: String(data.get("wish") || "").trim(),
  };

  const submitButton = guestForm.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  formStatus.textContent = "Отправляю ответ...";

  const responses = readLocalResponses();
  responses.push(response);
  saveLocalResponses(responses);

  try {
    const sentToSupabase = await sendToSupabase(response);
    guestForm.reset();
    setAttendanceState("");
    formStatus.textContent = sentToSupabase
      ? "Спасибо! Ваш ответ отправлен ♡"
      : "Спасибо! Ответ сохранён на этом устройстве ♡";
  } catch (error) {
    console.error("Supabase submission failed:", error);
    formStatus.textContent = `Не удалось отправить ответ. Он сохранён на этом устройстве. Причина: ${error.message || "неизвестная ошибка"}.`;
    formStatus.classList.add("is-error");
  } finally {
    submitButton.disabled = false;
  }
});

const adminModal = document.querySelector("#adminModal");
const loginView = document.querySelector("#loginView");
const dashboardView = document.querySelector("#dashboardView");
const loginForm = document.querySelector("#loginForm");
const loginStatus = document.querySelector("#loginStatus");

document.querySelector("#openAdmin").addEventListener("click", () => {
  adminModal.showModal();
  if (sessionStorage.getItem("adelina-admin") === "yes") showDashboard();
});
document.querySelector("#closeAdmin").addEventListener("click", () => adminModal.close());
adminModal.addEventListener("click", (event) => {
  if (event.target === adminModal) adminModal.close();
});

loginForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(loginForm);
  if (data.get("login") === ADMIN_LOGIN && data.get("password") === ADMIN_PASSWORD) {
    sessionStorage.setItem("adelina-admin", "yes");
    loginForm.reset();
    loginStatus.textContent = "";
    showDashboard();
  } else {
    loginStatus.textContent = "Неверный логин или пароль";
    loginStatus.className = "form-status is-error";
  }
});

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function showDashboard() {
  loginView.hidden = true;
  dashboardView.hidden = false;
  renderDashboard();
}

async function renderDashboard() {
  const list = document.querySelector("#responsesList");
  list.innerHTML = '<div class="empty-state">Загружаю ответы...</div>';

  try {
    dashboardResponses = await loadFromSupabase();
  } catch (error) {
    dashboardResponses = readLocalResponses();
    list.innerHTML = `<div class="empty-state">${escapeHtml(error.message)}. Показаны ответы с этого устройства.</div>`;
  }

  const responses = dashboardResponses.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const attending = responses.filter((item) => item.attendance === "Конечно!");
  const guestTotal = attending.reduce((sum, item) => sum + Number(item.guestCount || 0), 0);
  const declining = responses.length - attending.length;

  document.querySelector("#stats").innerHTML = `
    <div class="stat"><strong>${responses.length}</strong><span>всего ответов</span></div>
    <div class="stat"><strong>${guestTotal}</strong><span>гостей придёт</span></div>
    <div class="stat"><strong>${declining}</strong><span>не смогут прийти</span></div>
  `;

  if (!responses.length) {
    list.innerHTML = '<div class="empty-state">Ответов пока нет. Они появятся здесь после заполнения анкеты.</div>';
    return;
  }

  list.innerHTML = responses.map((item) => {
    const attends = item.attendance === "Конечно!";
    const date = new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium", timeStyle: "short" }).format(new Date(item.createdAt));
    return `
      <article class="response-card">
        <div class="response-card__head">
          <div><h3>${escapeHtml(item.name)}</h3><time>${escapeHtml(date)}</time></div>
          <span class="response-card__badge ${attends ? "" : "response-card__badge--no"}">${attends ? "Придёт" : "Не придёт"}</span>
        </div>
        <dl>
          <dt>Количество гостей</dt><dd>${attends ? escapeHtml(item.guestCount) : "—"}</dd>
          <dt>Горячее</dt><dd>${escapeHtml(item.hotMeal || "—")}</dd>
          <dt>Алкоголь</dt><dd>${escapeHtml(item.alcohol?.join(", ") || "—")}</dd>
          <dt>Безалкогольное</dt><dd>${escapeHtml(item.softDrinks?.join(", ") || "—")}</dd>
          <dt>Пожелание</dt><dd>${escapeHtml(item.wish || "—")}</dd>
        </dl>
        <div class="response-card__actions">
          <button class="small-button small-button--danger" type="button" data-delete-response="${escapeHtml(item.id)}">Удалить заявку</button>
        </div>
      </article>`;
  }).join("");
}

document.querySelector("#responsesList").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-delete-response]");
  if (!button) return;

  const id = button.dataset.deleteResponse;
  const response = dashboardResponses.find((item) => item.id === id);
  const name = response?.name || "эту заявку";
  if (!confirm(`Удалить заявку «${name}»? Это действие нельзя отменить.`)) return;

  button.disabled = true;
  button.textContent = "Удаляю…";

  try {
    if (HAS_SUPABASE) {
      await supabaseRequest("rpc/delete_rsvp", {
        method: "POST",
        body: JSON.stringify({ p_id: id, p_password: ADMIN_PASSWORD }),
      });
    }

    saveLocalResponses(readLocalResponses().filter((item) => item.id !== id));
    await renderDashboard();
  } catch (error) {
    alert(`Не удалось удалить заявку: ${error.message || "неизвестная ошибка"}.`);
    button.disabled = false;
    button.textContent = "Удалить заявку";
  }
});

document.querySelector("#exportCsv").addEventListener("click", () => {
  const responses = dashboardResponses;
  const columns = ["Дата", "Имя", "Присутствие", "Количество гостей", "Горячее", "Алкоголь", "Безалкогольное", "Пожелание"];
  const quote = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;
  const rows = responses.map((item) => [
    new Date(item.createdAt).toLocaleString("ru-RU"), item.name, item.attendance, item.guestCount || "",
    item.hotMeal, item.alcohol?.join(", "), item.softDrinks?.join(", "), item.wish,
  ]);
  const csv = "\uFEFF" + [columns, ...rows].map((row) => row.map(quote).join(";")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "adelina-guests.csv";
  link.click();
  URL.revokeObjectURL(url);
});

document.querySelector("#clearResponses").addEventListener("click", async () => {
  if (confirm("Удалить все сохранённые ответы? Это действие нельзя отменить.")) {
    localStorage.removeItem(STORAGE_KEY);
    if (HAS_SUPABASE) {
      try {
        await supabaseRequest("rpc/clear_rsvps", {
          method: "POST",
          body: JSON.stringify({ p_password: ADMIN_PASSWORD }),
        });
      } catch {
        alert("Не удалось очистить базу ответов.");
      }
    }
    await renderDashboard();
  }
});
