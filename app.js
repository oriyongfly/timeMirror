/* ══════════════════════════════════════════════════════════════════
   DATA — all hardcoded, no backend
══════════════════════════════════════════════════════════════════ */

const DEFAULT_PLAN = [
  { time: "8:00 AM",  label: "Exercise",     durationMins: 60,  startMins: 0   },
  { time: "9:00 AM",  label: "Deep Work",     durationMins: 120, startMins: 60  },
  { time: "11:00 AM", label: "Emails",        durationMins: 60,  startMins: 180 },
  { time: "2:00 PM",  label: "Creative Work", durationMins: 120, startMins: 360 },
  { time: "4:00 PM",  label: "Admin",         durationMins: 60,  startMins: 480 },
];
const PLAN = [
  { time: "8:00 AM",  label: "Exercise",     durationMins: 60,  startMins: 0   },
  { time: "9:00 AM",  label: "Deep Work",     durationMins: 120, startMins: 60  },
  { time: "11:00 AM", label: "Emails",        durationMins: 60,  startMins: 180 },
  { time: "2:00 PM",  label: "Creative Work", durationMins: 120, startMins: 360 },
  { time: "4:00 PM",  label: "Admin",         durationMins: 60,  startMins: 480 },
];
let _plan = [...PLAN];
// startMins = minutes after 8:00 AM

let _reality = [];   // populated only by user entries from the Capture Zone
let _completions = {};


// Gantt overlay data (startMins and durationMins after 8 AM)
const VALID_TYPES = [
  // unplanned
  "friends", "notifications", "traffic", "family", "food", "bad-habit", "other",
  // planned
  "habit", "todo", "project", "meeting", "admin",
  // legacy / admin-panel types kept for backward compat
  "distraction", "drift", "break", "work"
];

/* ══════════════════════════════════════════════════════════════════
   VIEW 1: DATA STORAGE
══════════════════════════════════════════════════════════════════ */
function loadData(){
  try {
    const saved = localStorage.getItem('timeMirrorData');
    if (saved) {
      const data = JSON.parse(saved);

      _plan        = data.plan        || [...DEFAULT_PLAN];
      _completions = data.completions || {};

      // Migrate each entry to the current schema — safe on new entries too
      _reality = (data.reality || []).map(migrateRealityEntry);

      return true;
    }
  } catch (e) {
    console.warn('Failed to load data, using defaults', e);
  }
  return false;
};

function parseTimeToMinutes(timeStr){
  const match = timeStr.match(/(\d+):(\d+)\s*(AM|PM)/i);
  if (!match) throw new Error(`Invalid time format: "${timeStr}" - expected e.g. "8:00 AM"`);
  let h = parseInt(match[1], 10);
  let m = parseInt(match[2], 10);
  let ampm = match[3].toUpperCase();
  if (ampm === "PM" && h !== 12) h += 12;
  if (ampm === "PM" && h === 12) h = 0;
  return h * 60 + m;
}

function formatMinutesToTime(mins) {
  const total = mins % (24 * 60);
  const h = Math.floor(total / 60);
  const m = total % 60;
  const ampm = h < 12 ? "AM" : "PM";
  const display = h % 12 === 0 ? 12 : h % 12;
  return `${display}:${String(m).padStart(2, "0")} ${ampm}`;
}

/* ══════════════════════════════════════════════════════════════════
   plan
══════════════════════════════════════════════════════════════════ */
function getPlan() {
  return _plan;
}

function addPlanItem(item) {
  if (!item.time) throw new Error("Time is Required");
  if (!item.label) throw new Error("Label is Required");
  if (!item.durationMins || item.durationMins <= 0) throw new Error("Duration must be a positive number");
  parseTimeToMinutes (item.time);
  _plan.push({
    time: item.time,
    label: item.label,
    durationMins: item.durationMins,
    startMins: parseTimeToMinutes(item.time) - parseTimeToMinutes("8:00 AM")
  });

  _plan.sort((a, b) => parseTimeToMinutes(a.time) - parseTimeToMinutes(b.time));
  saveData();
}

function updatePlanItem(index, updates) {
  console.log("updatePlanItem called with:", { index, updates });
  if (index < 0 || index >= _plan.length) throw new Error (`plan item ${index} does not exist.`);
  const item = _plan[index];

  if (updates.time) {
    parseTimeToMinutes(updates.time);
    item.time = updates.time;
    item.startMins = parseTimeToMinutes(item.time) - parseTimeToMinutes("8:00 AM");
  }
  if (updates.label) item.label = updates.label;
  if (updates.durationMins !== undefined) {
    if (updates.durationMins < 0) throw new Error("Duration must be positive");
    item.durationMins = updates.durationMins;
  }

  _plan.sort((a,b) => parseTimeToMinutes(a.time) - parseTimeToMinutes(b.time));
  saveData();
}

function saveData() {
  try {
    const data = {
      version:     2,           // schema version — increment when structure changes
      plan:        _plan,
      reality:     _reality,
      completions: _completions
    };
    localStorage.setItem('timeMirrorData', JSON.stringify(data));
  } catch (e) {
    console.warn("Failed to save data:", e);
  }
}

/* ── Backward-compat migration for a single reality entry ───────
   Fills in any fields introduced after the original schema so
   that old localStorage entries never cause rendering errors.   */
function migrateRealityEntry(item) {
  const BASE = parseTimeToMinutes("8:00 AM");

  // startMins — derive from time string if missing
  if (item.startMins === undefined || item.startMins === null) {
    try { item.startMins = parseTimeToMinutes(item.time) - BASE; }
    catch { item.startMins = 0; }
  }

  // durationMins — default to 0 if missing
  if (item.durationMins === undefined || item.durationMins === null) {
    item.durationMins = 0;
  }

  // endMins — derive from startMins + durationMins if missing
  if (item.endMins === undefined || item.endMins === null) {
    item.endMins = item.startMins + item.durationMins;
  }

  // endTime — derive from endMins if missing
  if (!item.endTime) {
    try { item.endTime = formatMinutesToTime(BASE + item.endMins); }
    catch { item.endTime = item.time; }
  }

  // planned — infer from legacy type values if missing
  if (item.planned === undefined || item.planned === null) {
    const PLANNED_LEGACY = new Set(["work", "admin", "habit", "todo", "project", "meeting"]);
    item.planned = PLANNED_LEGACY.has(item.type);
  }

  // category — use existing type as the category if missing
  if (!item.category) {
    item.category = item.type || "other";
  }

  // type — normalise to "planned" / "unplanned" top-level value
  // keep original value in category; update type only if it's a legacy sub-type
  const TOP_LEVEL = new Set(["planned", "unplanned"]);
  if (!TOP_LEVEL.has(item.type)) {
    item.type = item.planned ? "planned" : "unplanned";
  }

  // loggedAt — use time string as a fallback if missing
  if (!item.loggedAt) {
    item.loggedAt = null;   // can't reconstruct a real timestamp; null is safe
  }

  return item;
}

function deletePlanItem(index) {
  if (index < 0 || index >= _plan.length) throw new Error(`Plan item ${index} does not exist.`);
  _plan.splice(index, 1);
  saveData();
}

function reorderPlanItem(from, to) {
  if (from < 0 || from >= _plan.length) throw new Error(`From index ${from} out of range`);
  if (to < 0 || to >= _plan.length) throw new Error(`From index ${from} out of range`);
  if (from === to) return;
  
  const item = _plan.splice(from, 1)[0];
  _plan.splice(to, 0, item);
  saveData();
}

function clearPlan(){
  _plan = [];
  saveData();
}

function resetPlan(){
  _plan = DEFAULT_PLAN.map(item => ({...item}));
  saveData();
}

function validatePlan(){
  if(_plan.length === 0) return false;
  const sorted = [..._plan].sort ((a, b) => parseTimeToMinutes(a.time) - parseTimeToMinutes(b.time));

  for (let i = 0; i < sorted.length - 1; i++) {
    const currentStart = parseTimeToMinutes(sorted[i].time);
    const currentEnd = currentStart + sorted[i].durationMins;
    const nextStart = parseTimeToMinutes(sorted[i + 1].time);

    if (currentEnd > nextStart) {
      return false;
    }
  }
  return true;
}
/* ══════════════════════════════════════════════════════════════════
   reality
══════════════════════════════════════════════════════════════════ */

function getReality() {
  return _reality;
}

function addRealityItem(item) {
  if (!item) throw new Error("Item data is required.");
  if (!item.time) throw new Error("Time is required");
  if (!item.text) throw new Error("Description is required");
  if (!item.durationMins || item.durationMins <= 0) throw new Error("Duration must be a positive number");
  parseTimeToMinutes(item.time);
  if (item.type && !VALID_TYPES.includes(item.type)) {
    throw new Error(`Invalid type. Must be one of: ${VALID_TYPES.join(", ")}`);
  }

  // Build a partial entry then run migration to fill every required field
  const BASE     = parseTimeToMinutes("8:00 AM");
  const startAbs = parseTimeToMinutes(item.time);
  const endAbs   = startAbs + item.durationMins;

  const partial = {
    time:         item.time,
    endTime:      item.endTime || formatMinutesToTime(endAbs),
    text:         item.text,
    type:         item.type   || "other",
    category:     item.category || item.type || "other",
    planned:      item.planned !== undefined ? item.planned : false,
    durationMins: item.durationMins,
    startMins:    startAbs - BASE,
    endMins:      endAbs   - BASE,
    loggedAt:     item.loggedAt || new Date().toISOString()
  };

  _reality.push(migrateRealityEntry(partial));
  _reality.sort((a, b) => parseTimeToMinutes(a.time) - parseTimeToMinutes(b.time));
  saveData();
}

function updateRealityItem(index, updates) {
  if (index < 0 || index >= _reality.length) throw new Error(`Reality Entry ${index} does not exist.`);
  const item = _reality[index];
  const BASE = parseTimeToMinutes("8:00 AM");

  if (updates.time) {
    parseTimeToMinutes(updates.time);   // validate format
    item.time      = updates.time;
    item.startMins = parseTimeToMinutes(item.time) - BASE;
  }
  if (updates.endTime) {
    parseTimeToMinutes(updates.endTime);
    item.endTime = updates.endTime;
    item.endMins = parseTimeToMinutes(item.endTime) - BASE;
  }
  if (updates.text)     item.text     = updates.text;
  if (updates.category) item.category = updates.category;
  if (updates.planned !== undefined) item.planned = updates.planned;
  if (updates.type) {
    if (!VALID_TYPES.includes(updates.type)) {
      throw new Error(`Invalid type. Must be one of: ${VALID_TYPES.join(", ")}`);
    }
    item.type = updates.type;
  }
  if (updates.durationMins !== undefined) {
    if (updates.durationMins < 0) throw new Error("Duration must be positive");
    item.durationMins = updates.durationMins;
  }

  // Re-derive endMins / endTime whenever time or duration changed but endTime wasn't explicit
  if ((updates.time || updates.durationMins !== undefined) && !updates.endTime) {
    item.endMins = item.startMins + (item.durationMins || 0);
    try { item.endTime = formatMinutesToTime(BASE + item.endMins); } catch { /* leave as-is */ }
  }

  saveData();
}

function deleteRealityItem(index) {
   if (index < 0 || index >= _reality.length) throw new Error(`Plan item ${index} does not exist.`);
  _plan.splice(index, 1);
  saveData();
}

function clearReality(){
  _reality = [];
  saveData();
}

function resetReality(){
  _reality = [];   // clear all — user must re-log from Capture Zone
  saveData();
}

function toggleTaskCompletion(index) {
  if (index < 0 || index >= _plan.length) throw new Error(`Task ${index} does not exist`);

  if (_completions[index]) {
    delete _completions[index];
  } else {
    _completions[index] = true;
  }

  saveData();
}

function isTaskCompleted(index) {
 if (index < 0 || index >= _plan.length) return false;
  return !!_completions[index];

}

function validateReality(){
  if(_reality.length === 0) return false;
  const sorted = [..._plan].sort ((a, b) => parseTimeToMinutes(a.time) - parseTimeToMinutes(b.time));

  for (let i = 0; i < sorted.length - 1; i++) {
    const currentStart = parseTimeToMinutes(sorted[i].time);
    const currentEnd = currentStart + sorted[i].durationMins;
    const nextStart = parseTimeToMinutes(sorted[i + 1].time);

    if (currentEnd > nextStart) {
      return false;
    }
  }
  return true;
}

function clearAllCompletions() {
  _completions = {};
}

function getTemplateNames(){
  try {
    const saved = localStorage.getItem("timeMirrorTemplates");
    if (saved) {
      const templates = JSON.parse(saved);
      return Object.keys(templates);
    }
  } catch (e) {
    console.warn("failed to get template names:", e);
  }
  return [];
}

function saveTemplate(name) {
  if (!name || name.trim === "") throw new Error("Template name is required");

  try {
    const saved = localStorage.getItem("timeMirrorTemplates");
    const templates = saved ? JSON.parse(saved) : {};

    templates[name.trim()] = _plan.map(item => ({...item}));

    localStorage.setItem("timeMirrorTemplates", JSON.stringify(templates));
  } catch (e) {
    console.warn("Failed to save templates", e);
    throw new Error("Failed to save template: " + e.message);
  }
}


function loadTemplate(name) {
    if (!name || name.trim === "") throw new Error("Template name is required");

  try {
    const saved = localStorage.getItem("timeMirrorTemplates");
    if (!saved) throw new Error("No templates found");

    const templates = JSON.parse(saved);
    const template = templates[name.trim()];

    if(!template) throw new Error(`Template "${name.trim()}" not found`);

    _plan = template.map(item => ({...item}));
    _plan.sort((a, b) => parseTimeToMinutes(a.time) - parseTimeToMinutes(b.time));
    saveData();

  } catch (e) {
    console.warn("Failed to load templates", e);
    throw new Error("Failed to load template: " + e.message);
  }
}

function deleteTemplate(name) {
  if (!name || name.trim() === "") throw new Error("Template name is required");
  
  try {
    // Get existing templates
    const saved = localStorage.getItem('timeMirrorTemplates');
    if (!saved) throw new Error('No templates found');
    
    const templates = JSON.parse(saved);
    
    if (!templates[name.trim()]) throw new Error(`Template "${name.trim()}" not found`);
    
    // Delete the template
    delete templates[name.trim()];
    
    // Save back to localStorage (or remove the key if empty)
    if (Object.keys(templates).length === 0) {
      localStorage.removeItem('timeMirrorTemplates');
    } else {
      localStorage.setItem('timeMirrorTemplates', JSON.stringify(templates));
    }
  } catch (e) {
    console.warn('Failed to delete template:', e);
    throw new Error('Failed to delete template: ' + e.message);
  }
}

/* ══════════════════════════════════════════════════════════════════
   DATA MANAGEMENT
══════════════════════════════════════════════════════════════════ */

function initializeData() {
  _plan        = DEFAULT_PLAN.map(item => ({ ...item }));
  _reality     = [];   // start clean — user logs their own entries
  _completions = {};
  saveData();
}

function exportData() {
  return {
    plan: _plan.map(item => ({ ...item })),
    reality: _reality.map(item => ({ ...item })),
    completions: { ..._completions }
  };
}

function importData(data) {
  // Validate data
  if (!data) throw new Error("Data is required");
  if (typeof data !== "object") throw new Error("Data must be an object");
  
  // Import plan if provided
  if (data.plan) {
    if (!Array.isArray(data.plan)) throw new Error("Plan must be an array");
    _plan = data.plan.map(item => ({ ...item }));
    // Sort by time
    _plan.sort((a, b) => parseTimeToMinutes(a.time) - parseTimeToMinutes(b.time));
  }
  
  // Import reality if provided
  if (data.reality) {
    if (!Array.isArray(data.reality)) throw new Error("Reality must be an array");
    // Migrate each entry to the current schema for backward compat
    _reality = data.reality.map(item => migrateRealityEntry({ ...item }));
    _reality.sort((a, b) => parseTimeToMinutes(a.time) - parseTimeToMinutes(b.time));
  }
  
  // Import completions if provided
  if (data.completions) {
    if (typeof data.completions !== "object") throw new Error("Completions must be an object");
    _completions = { ...data.completions };
  }
  
  // Save everything
  saveData();
}

/* ══════════════════════════════════════════════════════════════════
   DAY STATS
══════════════════════════════════════════════════════════════════ */

function getDayStats() {
  // Count plan items
  const planCount = _plan.length;
  
  // Count reality entries
  const realityCount = _reality.length;
  
  // Calculate execution percentage
  let completedCount = 0;
  for (let i = 0; i < _plan.length; i++) {
    if (_completions[i]) completedCount++;
  }
  const executionPct = planCount > 0 ? Math.round((completedCount / planCount) * 100) : 0;
  
  // Sum minutes by type from reality
  let distractionMins = 0;
  let driftMins = 0;
  let workMins = 0;
  let adminMins = 0;
  
  _reality.forEach(item => {
    switch (item.type) {
      case "distraction":
        distractionMins += item.durationMins || 0;
        break;
      case "drift":
        driftMins += item.durationMins || 0;
        break;
      case "work":
        workMins += item.durationMins || 0;
        break;
      case "admin":
        adminMins += item.durationMins || 0;
        break;
    }
  });
  
  // Calculate total planned minutes
  const plannedMins = _plan.reduce((sum, item) => sum + (item.durationMins || 0), 0);
  
  // Calculate total actual minutes
  const actualMins = _reality.reduce((sum, item) => sum + (item.durationMins || 0), 0);
  
  return {
    planCount,
    realityCount,
    executionPct,
    distractionMins,
    driftMins,
    workMins,
    adminMins,
    plannedMins,
    actualMins
  };
}

/* ══════════════════════════════════════════════════════════════════
   VIEW 1: MORNING BRIEF
══════════════════════════════════════════════════════════════════ */
function renderMorning() {
  loadData();
  const now = new Date();
  document.getElementById("morning-date").textContent =
    now.toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" });

  const list = document.getElementById("schedule-list");
  list.innerHTML = "";
  _plan.forEach((item, i) => {
    const li = document.createElement("li");
    li.className = "schedule-item";
    li.id = `plan-item-${i}`;
    li.innerHTML = `
      <span class="time-chip">${item.time}</span>
      <span class="task-label">${item.label}</span>
      <label class="exec-toggle">
        <input type="checkbox" onchange="toggleDone(${i}, this)" />
        Executed?
      </label>
    `;
    list.appendChild(li);
  });
}

function toggleDone(index, el) {
  document.getElementById(`plan-item-${index}`).classList.toggle("done", el.checked);
}

/* ══════════════════════════════════════════════════════════════════
   VIEW 2: CAPTURE ZONE
══════════════════════════════════════════════════════════════════ */
function renderCaptureZone() {
  loadData();

  // Date header
  const now = new Date();
  document.getElementById("capture-date").textContent =
    now.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

  const feed = document.getElementById("timeline-feed");
  feed.innerHTML = "";

  if (!_reality.length) {
    feed.innerHTML = `<p class="feed-empty">No entries yet — log your first deed above.</p>`;
    return;
  }

  // ── Sort chronologically by startMins ──────────────────────────
  const sorted = [..._reality].sort((a, b) => (a.startMins ?? 0) - (b.startMins ?? 0));

  sorted.forEach((item, idx) => {
    // ── Colour logic ──────────────────────────────────────────────
    const isPlanned  = item.planned === true || item.type === "planned";
    const dotColor   = isPlanned ? "#34d399" : "#fb923c";
    const typeColor  = FEED_TYPE_COLORS[item.category] || FEED_TYPE_COLORS[item.type] || dotColor;

    // ── Time range ────────────────────────────────────────────────
    const startLabel = item.time    || "—";
    const endLabel   = item.endTime || (item.durationMins
      ? `+${item.durationMins}m`
      : "—");
    const timeRange  = item.endTime
      ? `${startLabel} → ${endLabel}`
      : startLabel;

    // ── Duration pill ─────────────────────────────────────────────
    const durPill = item.durationMins
      ? `<span class="feed-duration">${item.durationMins}m</span>`
      : "";

    // ── Type badge (planned / unplanned) ──────────────────────────
    const typeBadge = isPlanned
      ? `<span class="feed-planned-badge planned">planned</span>`
      : `<span class="feed-planned-badge unplanned">unplanned</span>`;

    // ── Category chip — human-readable label ──────────────────────
    const catLabel = item.category
      ? item.category.replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase())
      : null;
    const catChip = catLabel
      ? `<span class="feed-type-badge" style="background:${typeColor}22;color:${typeColor};border-color:${typeColor}55">${catLabel}</span>`
      : "";

    // ── Entry index counter ───────────────────────────────────────
    const indexBadge = `<span class="feed-index">#${idx + 1}</span>`;

    const div = document.createElement("div");
    div.className = "feed-item";
    div.innerHTML = `
      <div class="feed-line">
        <div class="feed-dot" style="background:${dotColor};border-color:${dotColor}"></div>
        <div class="feed-connector" style="background:linear-gradient(to bottom,${dotColor}55,transparent)"></div>
      </div>
      <div class="feed-content" style="border-left:3px solid ${typeColor}55">
        <div class="feed-time">
          ${timeRange}
          ${durPill}
          ${indexBadge}
        </div>
        <div class="feed-text">${item.text}</div>
        <div class="feed-meta">
          ${typeBadge}
          ${catChip}
        </div>
      </div>
    `;
    feed.appendChild(div);
  });
}

/* ── Planned / Unplanned toggle ─────────────────────────────────── */
function setCaptureMode(mode) {
  // Swap toggle button states
  document.getElementById("toggle-unplanned").classList.toggle("active", mode === "unplanned");
  document.getElementById("toggle-planned").classList.toggle("active", mode === "planned");

  // Swap sub-category panels
  document.getElementById("capture-subcats-unplanned").classList.toggle("hidden", mode === "planned");
  document.getElementById("capture-subcats-planned").classList.toggle("hidden", mode === "unplanned");
}

function selectSubcat(el) {
  // Deactivate siblings in the same group
  el.closest(".capture-subcats").querySelectorAll(".capture-subcat")
    .forEach(b => b.classList.remove("active"));
  el.classList.add("active");
}

/** Returns the data-type of the currently selected sub-category chip. */
function getSelectedType() {
  const active = document.querySelector(".capture-subcats:not(.hidden) .capture-subcat.active");
  return active ? active.dataset.type : "drift";
}

/* ── Per-type colour map (module-level, shared by logDeed + renderCaptureZone) ── */
const FEED_TYPE_COLORS = {
  // unplanned
  friends:       "#fb923c",
  notifications: "#f87171",
  traffic:       "#fbbf24",
  family:        "#f472b6",
  food:          "#4ade80",
  "bad-habit":   "#ef4444",
  other:         "#a07840",
  // planned
  habit:         "#34d399",
  todo:          "#60a5fa",
  project:       "#a78bfa",
  meeting:       "#e879f9",
  admin:         "#fb923c",
  // legacy
  distraction:   "#f87171",
  drift:         "#fbbf24",
  break:         "#c084fc",
  work:          "#34d399"
};

function logDeed() {
  // ── 1. Read all form fields ──────────────────────────────────
  const text     = document.getElementById("deed-input").value.trim();
  const startVal = document.getElementById("deed-start").value.trim();
  const endVal   = document.getElementById("deed-end").value.trim();
  const isPlanned  = document.getElementById("toggle-planned").classList.contains("active");
  const category   = getSelectedType();   // data-type of the active chip

  // ── 2. Validate – inline field highlights, no alert() ───────
  let hasError = false;

  const inputEl = document.getElementById("deed-input");
  const startEl = document.getElementById("deed-start");
  const endEl   = document.getElementById("deed-end");

  // Clear previous error state
  [inputEl, startEl, endEl].forEach(el => el.style.borderColor = "");

  if (!text) {
    inputEl.style.borderColor = "#ef4444";
    inputEl.focus();
    hasError = true;
  }
  if (!startVal) {
    startEl.style.borderColor = "#ef4444";
    if (!hasError) startEl.focus();
    hasError = true;
  }
  if (!endVal) {
    endEl.style.borderColor = "#ef4444";
    if (!hasError) endEl.focus();
    hasError = true;
  }
  if (hasError) return;

  // ── 3. Parse & calculate duration ───────────────────────────
  let startMinsAbs, endMinsAbs, durationMins;
  try {
    startMinsAbs = parseTimeToMinutes(startVal);
  } catch (e) {
    startEl.style.borderColor = "#ef4444";
    startEl.title = e.message;
    startEl.focus();
    return;
  }
  try {
    endMinsAbs = parseTimeToMinutes(endVal);
  } catch (e) {
    endEl.style.borderColor = "#ef4444";
    endEl.title = e.message;
    endEl.focus();
    return;
  }

  durationMins = endMinsAbs - startMinsAbs;

  // ── 4. Validate end > start ──────────────────────────────────
  if (durationMins <= 0) {
    endEl.style.borderColor = "#ef4444";
    endEl.title = "End time must be after start time";
    endEl.focus();
    return;
  }

  // ── 5. Build the rich entry object ──────────────────────────
  const BASE_MINS      = parseTimeToMinutes("8:00 AM");
  const startMinsOffset = startMinsAbs - BASE_MINS;
  const loggedAt       = new Date().toISOString();   // UTC timestamp of when the deed was logged

  const newEntry = {
    // time / duration
    time:         startVal,          // display start time  "9:15 AM"
    endTime:      endVal,            // display end time    "9:45 AM"
    startMins:    startMinsOffset,   // mins after 8:00 AM (used by charts)
    endMins:      endMinsAbs - BASE_MINS,  // mins after 8:00 AM
    durationMins: durationMins,      // calculated duration in minutes
    // classification
    planned:      isPlanned,         // true = planned, false = unplanned
    category:     category,          // selected sub-category chip value
    type:         isPlanned ? "planned" : "unplanned",  // top-level type
    // content
    text:         text,              // activity description
    // metadata
    loggedAt:     loggedAt           // ISO timestamp
  };

  _reality.push(newEntry);
  saveData();

  // ── 6. Render the new feed card ──────────────────────────────
  const typeColor  = FEED_TYPE_COLORS[category] || "#f5a623";
  const plannedTag = isPlanned
    ? `<span style="color:#34d399;font-size:0.62rem;margin-left:4px;font-weight:700">PLANNED</span>`
    : `<span style="color:#f87171;font-size:0.62rem;margin-left:4px;font-weight:700">UNPLANNED</span>`;

  const feed = document.getElementById("timeline-feed");
  const div  = document.createElement("div");
  div.className = "feed-item";
  div.innerHTML = `
    <div class="feed-line">
      <div class="feed-dot" style="background:${typeColor};border-color:${typeColor}"></div>
      <div class="feed-connector"></div>
    </div>
    <div class="feed-content" style="border-color:#3d2e00;background:#1e1600">
      <div class="feed-time">
        ${startVal} → ${endVal}
        <span class="feed-duration">${durationMins} mins</span>
        <span class="feed-type-badge" style="background:${typeColor}22;color:${typeColor};border-color:${typeColor}66">${category}</span>
        ${plannedTag}
      </div>
      <div class="feed-text">${text}</div>
    </div>
  `;
  feed.insertBefore(div, feed.firstChild);

  // ── 7. Reset the form ────────────────────────────────────────
  inputEl.value = "";
  startEl.value = "";
  endEl.value   = "";
  [inputEl, startEl, endEl].forEach(el => { el.style.borderColor = ""; el.title = ""; });

  const badge = document.getElementById("deed-duration-badge");
  badge.textContent = "— mins";
  badge.classList.remove("valid");

  setCaptureMode("unplanned");
  document.querySelectorAll("#capture-subcats-unplanned .capture-subcat").forEach((b, i) => b.classList.toggle("active", i === 0));
  document.querySelectorAll("#capture-subcats-planned   .capture-subcat").forEach((b, i) => b.classList.toggle("active", i === 0));

  inputEl.focus();
}
function updateCaptureDuration() {
  const badge = document.getElementById("deed-duration-badge");
  const startVal = document.getElementById("deed-start").value.trim();
  const endVal   = document.getElementById("deed-end").value.trim();
  if (!startVal || !endVal) { badge.textContent = "— mins"; badge.classList.remove("valid"); return; }
  try {
    const startM = parseTimeToMinutes(startVal);
    const endM   = parseTimeToMinutes(endVal);
    const diff   = endM - startM;
    if (diff <= 0) { badge.textContent = "invalid range"; badge.classList.remove("valid"); return; }
    badge.textContent = diff + " mins";
    badge.classList.add("valid");
  } catch {
    badge.textContent = "— mins";
    badge.classList.remove("valid");
  }
}

/* ══════════════════════════════════════════════════════════════════
   VIEW 3: NIGHT REVIEW
══════════════════════════════════════════════════════════════════ */

/* ─── Build dynamic chart data from _reality ───────────────────── */

/**
 * generateWaterfallData()
 *
 * Constructs the waterfall bar array from live _reality entries.
 *
 * Bar structure:
 *   [0] START  — total planned time scheduled in _plan
 *   [1..N] LOSS — one bar per unplanned category (top 4 named, rest merged)
 *   [N+1] RESULT — planned time actually logged (planned entries in _reality)
 *
 * Each bar: { label: string, value: number, type: "start"|"loss"|"result" }
 * Loss values are negative so the waterfall steps downward.
 */
function generateWaterfallData() {
  // ── Totals ────────────────────────────────────────────────────
  const totalScheduledMins = _plan.reduce((s, p) => s + (p.durationMins || 0), 0);

  let plannedLoggedMins = 0;
  let unplannedMins     = 0;
  _reality.forEach(r => {
    const d = r.durationMins || 0;
    if (r.planned) plannedLoggedMins += d;
    else           unplannedMins     += d;
  });

  // ── Unplanned time grouped by category ───────────────────────
  const unplannedCatMap = {};
  _reality.forEach(r => {
    if (r.planned) return;
    const cat = r.category || r.type || "other";
    unplannedCatMap[cat] = (unplannedCatMap[cat] || 0) + (r.durationMins || 0);
  });

  // Sort categories by time lost, descending
  const unplannedCats = Object.entries(unplannedCatMap)
    .map(([cat, mins]) => ({ cat, mins }))
    .sort((a, b) => b.mins - a.mins);

  // ── Assemble bars ─────────────────────────────────────────────
  const bars = [];

  // START — total time scheduled
  bars.push({
    label: "Scheduled",
    value: totalScheduledMins,
    type:  "start"
  });

  // LOSS bars — top 4 unplanned categories individually, rest merged
  const TOP = 4;
  unplannedCats.slice(0, TOP).forEach(({ cat, mins }) => {
    if (mins <= 0) return;
    const label = cat.charAt(0).toUpperCase() + cat.slice(1).replace("-", " ");
    bars.push({ label, value: -mins, type: "loss" });
  });

  if (unplannedCats.length > TOP) {
    const rest = unplannedCats.slice(TOP).reduce((s, c) => s + c.mins, 0);
    if (rest > 0) bars.push({ label: "Other unplanned", value: -rest, type: "loss" });
  }

  // If no unplanned entries exist, show a placeholder zero-loss bar
  if (!unplannedCats.length) {
    bars.push({ label: "No interruptions", value: 0, type: "loss" });
  }

  // RESULT — planned time actually logged
  bars.push({
    label: "Planned done",
    value: plannedLoggedMins,
    type:  "result"
  });

  return bars;
}

function buildNightData() {
  const totalPlannedMins = _plan.reduce((s, p) => s + (p.durationMins || 0), 0);

  // ── Planned vs Unplanned split ─────────────────────────────────
  let plannedMins   = 0;
  let unplannedMins = 0;
  _reality.forEach(r => {
    const d = r.durationMins || 0;
    if (r.planned) plannedMins += d;
    else           unplannedMins += d;
  });

  // ── Category breakdown — delegate to named function ──────────
  const breakdown    = getCategoryBreakdown();
  const categories   = breakdown.rows.map(r => ({ cat: r.cat, mins: r.mins }));

  // ── Waterfall — delegate to named function ─────────────────────
  const waterfallData = generateWaterfallData();

  // ── Summary pills ──────────────────────────────────────────────
  const totalLogged = _reality.reduce((s, r) => s + (r.durationMins || 0), 0);
  const execPct     = totalPlannedMins > 0
    ? Math.round((plannedMins / totalPlannedMins) * 100)
    : 0;

  return {
    totalPlannedMins,
    plannedMins,
    unplannedMins,
    totalLogged,
    execPct,
    categories,
    breakdown,
    waterfallData,
    ganttBars: generateGanttData(),
  };
}
/* ─── Waterfall Chart (Canvas) ──────────────────────────────────── */
function drawWaterfall(nightData) {
  const data = (nightData && nightData.waterfallData) || generateWaterfallData();
  const canvas = document.getElementById("waterfallCanvas");
  const dpr    = window.devicePixelRatio || 1;
  const rect   = canvas.getBoundingClientRect();
  canvas.width  = rect.width  * dpr;
  canvas.height = rect.height * dpr;
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);

  const W = rect.width;
  const padL = 52, padR = 16, padT = 16, padB = 36;
  const chartW = W - padL - padR;
  const chartH = rect.height - padT - padB;

  // Dynamic scale — fit to the tallest bar (start bar value)
  const startBar = data.find(d => d.type === "start");
  const maxVal   = startBar ? Math.max(startBar.value, 10) : 300;
  const scale    = chartH / (maxVal * 1.12);   // 12 % headroom
  const barW     = Math.min(chartW / data.length * 0.55, 60);
  const gap      = chartW / data.length;
  const yBase    = padT + chartH;

  // Grid lines — 5 evenly spaced ticks
  ctx.strokeStyle = "#1e1e2e";
  ctx.lineWidth   = 1;
  const tickCount = 5;
  for (let t = 0; t <= tickCount; t++) {
    const val = Math.round((maxVal / tickCount) * t);
    const y   = yBase - val * scale;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(padL + chartW, y);
    ctx.stroke();
    ctx.fillStyle  = "#44475a";
    ctx.font       = `10px var(--font, sans-serif)`;
    ctx.textAlign  = "right";
    ctx.fillText(`${val}m`, padL - 6, y + 4);
  }

  // Bars
  let baseline = 0;
  data.forEach((d, i) => {
    const x = padL + i * gap + (gap - barW) / 2;
    let barH, yTop, color;

    if (d.type === "start") {
      barH     = d.value * scale;
      yTop     = yBase - d.value * scale;
      color    = "#3a7bd5";
      baseline = d.value;
    } else if (d.type === "loss") {
      barH      = Math.abs(d.value) * scale;
      yTop      = yBase - baseline * scale;
      color     = "#ff2d78";
      baseline += d.value;
    } else {
      barH  = d.value * scale;
      yTop  = yBase - d.value * scale;
      color = "#00ffe0";
    }

    // Clamp to avoid negative bar heights on zero-value entries
    barH = Math.max(barH, 0);

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, yTop, barW, barH, [4, 4, 0, 0]);
    ctx.fill();

    if (d.type === "result") {
      ctx.shadowColor = "#00ffe0";
      ctx.shadowBlur  = 12;
      ctx.fillStyle   = color;
      ctx.beginPath();
      ctx.roundRect(x, yTop, barW, barH, [4, 4, 0, 0]);
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    // Value label — skip zero
    if (d.value !== 0) {
      ctx.fillStyle  = color;
      ctx.font       = `bold 11px var(--font, sans-serif)`;
      ctx.textAlign  = "center";
      ctx.fillText(`${d.value}m`, x + barW / 2, yTop - 5);
    }

    // Rotated category label
    ctx.save();
    ctx.translate(x + barW / 2, yBase + 4);
    ctx.rotate(-Math.PI / 5);
    ctx.fillStyle = "#44475a";
    ctx.font      = `10px var(--font, sans-serif)`;
    ctx.textAlign = "right";
    ctx.fillText(d.label, 0, 0);
    ctx.restore();

    // Connector to next bar
    if (i < data.length - 1 && d.type !== "result") {
      const nextX = padL + (i + 1) * gap + (gap - barW) / 2;
      const connY = d.type === "start" ? yTop : yTop + barH;
      ctx.strokeStyle = "#2a2a3f";
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + barW, connY);
      ctx.lineTo(nextX, connY);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  });
}

/* ─── Sequence Snitch (HTML) ────────────────────────────────────── */

/**
 * generateFlowChains()
 *
 * Walks _reality sorted by startMins and identifies runs of consecutive
 * entries that share the same polarity (planned / unplanned).
 *
 * A chain is reported when:
 *   • 2+ consecutive same-polarity entries exist, AND
 *   • the time gap between them is ≤ GAP_THRESHOLD minutes
 *     (i.e. one activity plausibly caused or enabled the next)
 *
 * Returns an array of chain objects compatible with renderFlowDiagram():
 *   { label, type ("red"|"green"), nodes[], nodeTypes[] }
 */
function generateFlowChains() {
  const GAP_THRESHOLD = 45;   // mins — entries further apart aren't considered causal
  const MAX_NODES     = 4;    // cap chain length for readability
  const TRUNC         = 22;   // max chars per node label

  const trunc = str => str.length > TRUNC ? str.slice(0, TRUNC - 1) + "…" : str;

  // Sort a copy by startMins ascending
  const sorted = [..._reality].sort((a, b) => (a.startMins ?? 0) - (b.startMins ?? 0));

  if (sorted.length < 2) return [];

  const chains = [];
  let run = [sorted[0]];  // current chain candidate

  for (let i = 1; i < sorted.length; i++) {
    const prev = run[run.length - 1];
    const curr = sorted[i];

    const samePolarity = (prev.planned === curr.planned);
    const gap = (curr.startMins ?? 0) - ((prev.startMins ?? 0) + (prev.durationMins || 0));
    const closeEnough  = gap <= GAP_THRESHOLD;

    if (samePolarity && closeEnough) {
      // Extend the current run
      run.push(curr);
    } else {
      // Flush: if run has ≥ 2 entries it qualifies as a chain
      if (run.length >= 2) {
        chains.push(buildChain(run, MAX_NODES, trunc));
      }
      // Start a new run — include transition boundary entry
      run = [curr];
    }
  }
  // Flush final run
  if (run.length >= 2) {
    chains.push(buildChain(run, MAX_NODES, trunc));
  }

  // If no chains found, return a neutral "no pattern" placeholder
  if (!chains.length) {
    chains.push({
      label: "No clear patterns yet",
      type: "green",
      nodes: ["Log more entries to see chains"],
      nodeTypes: ["yellow"],
    });
  }

  return chains;
}

/** Converts a run of same-polarity entries into a chain descriptor. */
function buildChain(run, maxNodes, trunc) {
  const isPlanned = run[0].planned;

  // Trim to maxNodes, keeping first and last for context
  let sample = run;
  if (run.length > maxNodes) {
    const mid = run.slice(1, maxNodes - 1);
    sample = [run[0], ...mid, run[run.length - 1]];
  }

  const nodes     = sample.map(e => trunc(e.text));
  const nodeTypes = sample.map(() => isPlanned ? "green" : "red");

  // Mark the last node yellow if the run was cut short (transition boundary)
  if (run.length > maxNodes) {
    nodeTypes[nodeTypes.length - 1] = "yellow";
  }

  const totalMins = run.reduce((s, e) => s + (e.durationMins || 0), 0);
  const typeLabel = isPlanned ? "Flow state" : "Distraction cascade";
  const label     = `${typeLabel} · ${run.length} events · ${totalMins}m`;

  return {
    label,
    type:      isPlanned ? "green" : "red",
    nodes,
    nodeTypes,
  };
}

function renderFlowDiagram() {
  const container = document.getElementById("flow-diagram");
  container.innerHTML = "";

  const chains = generateFlowChains();

  if (!chains.length) {
    container.innerHTML = `<p style="color:var(--n-subtle,#555);font-size:0.85rem;padding:12px 0">Log entries in the Capture Zone to see cause-and-effect patterns here.</p>`;
    return;
  }

  chains.forEach((chain, ci) => {
    const chainLabel = document.createElement("div");
    chainLabel.className = "flow-chain-label";
    chainLabel.textContent = chain.label;
    container.appendChild(chainLabel);

    const row = document.createElement("div");
    row.className = "flow-chain";

    chain.nodes.forEach((nodeText, ni) => {
      const node = document.createElement("div");
      node.className = `flow-node ${chain.nodeTypes[ni]}`;
      node.textContent = nodeText;
      row.appendChild(node);

      if (ni < chain.nodes.length - 1) {
        const arrow = document.createElement("div");
        arrow.className = `flow-arrow ${chain.type === "red" ? "red-arr" : "green-arr"}`;
        row.appendChild(arrow);
      }
    });

    container.appendChild(row);

    if (ci < chains.length - 1) {
      const spacer = document.createElement("div");
      spacer.style.height = "18px";
      container.appendChild(spacer);
    }
  });
}

/* ─── Overlay Gantt (Canvas) ────────────────────────────────────── */

/**
 * generateGanttData()
 *
 * Converts _reality entries into a flat array of Gantt bars, sorted by
 * startMins. Gaps between consecutive entries that exceed GAP_MIN minutes
 * are filled with a "gap" bar labelled "Unaccounted".
 *
 * Each bar:
 *   {
 *     label:       string,          // activity text or "Unaccounted"
 *     category:    string,          // category/type for colour lookup
 *     startMins:   number,          // mins after 8 AM
 *     durationMins:number,
 *     planned:     boolean,
 *     isGap:       boolean          // true = unaccounted time bar
 *   }
 */
function generateGanttData() {
  const GAP_MIN = 10;   // ignore gaps shorter than this (likely back-to-back entries)
  const BASE    = parseTimeToMinutes("8:00 AM");

  // Sort a copy by startMins
  const sorted = [..._reality].sort((a, b) => (a.startMins ?? 0) - (b.startMins ?? 0));

  const bars = [];

  sorted.forEach((entry, i) => {
    // ── Gap bar before this entry ────────────────────────────────
    if (i > 0) {
      const prev      = sorted[i - 1];
      const prevEnd   = (prev.startMins  ?? 0) + (prev.durationMins  || 0);
      const thisStart = entry.startMins ?? 0;
      const gap       = thisStart - prevEnd;

      if (gap >= GAP_MIN) {
        // Derive display times
        const gapStartTime = formatMinutesToTime(BASE + prevEnd);
        const gapEndTime   = formatMinutesToTime(BASE + thisStart);
        bars.push({
          label:        `Unaccounted (${gap}m)`,
          sublabel:     `${gapStartTime} → ${gapEndTime}`,
          category:     "gap",
          startMins:    prevEnd,
          durationMins: gap,
          planned:      false,
          isGap:        true,
        });
      }
    }

    // ── Activity bar ─────────────────────────────────────────────
    const endTime   = entry.endTime   || formatMinutesToTime(BASE + (entry.startMins ?? 0) + (entry.durationMins || 0));
    const startTime = entry.time      || formatMinutesToTime(BASE + (entry.startMins ?? 0));
    bars.push({
      label:        entry.text,
      sublabel:     `${startTime} → ${endTime} · ${entry.durationMins || 0}m`,
      category:     entry.category || entry.type || "other",
      startMins:    entry.startMins    ?? 0,
      durationMins: entry.durationMins || 0,
      planned:      entry.planned,
      isGap:        false,
    });
  });

  return bars;
}

function drawGantt(ganttBars) {
  const bars   = ganttBars || generateGanttData();
  const canvas = document.getElementById("ganttCanvas");
  const dpr    = window.devicePixelRatio || 1;
  const rect   = canvas.getBoundingClientRect();

  // Empty state
  if (!bars.length) {
    canvas.width  = (rect.width  || 400) * dpr;
    canvas.height = 80 * dpr;
    canvas.style.height = "80px";
    const ctx0 = canvas.getContext("2d");
    ctx0.scale(dpr, dpr);
    ctx0.fillStyle = "#44475a";
    ctx0.font = "13px var(--font, sans-serif)";
    ctx0.textAlign = "center";
    ctx0.fillText("No entries logged yet.", (rect.width || 400) / 2, 44);
    return;
  }

  // Canvas sizing — one row per bar
  const ROW_H   = 32;
  const BAR_H   = 14;
  const PAD_L   = 44;
  const PAD_R   = 12;
  const PAD_T   = 24;
  const PAD_B   = 28;
  const totalH  = PAD_T + bars.length * ROW_H + PAD_B;

  canvas.width        = rect.width * dpr;
  canvas.height       = totalH     * dpr;
  canvas.style.height = totalH + "px";

  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);

  const TOTAL_MINS = 720;   // 8 AM – 8 PM
  const chartW     = rect.width - PAD_L - PAD_R;
  const toX        = m => PAD_L + (Math.max(m, 0) / TOTAL_MINS) * chartW;
  const toW        = m => (Math.max(m, 0) / TOTAL_MINS) * chartW;

  // Hour tick lines
  ctx.strokeStyle = "#1a1a28";
  ctx.lineWidth   = 1;
  for (let h = 0; h <= 12; h++) {
    const x     = PAD_L + (h / 12) * chartW;
    const hr    = 8 + h;
    const label = hr === 12 ? "12 PM" : hr < 12 ? `${hr} AM` : `${hr - 12} PM`;
    ctx.beginPath();
    ctx.moveTo(x, PAD_T);
    ctx.lineTo(x, PAD_T + bars.length * ROW_H);
    ctx.stroke();
    ctx.fillStyle  = "#44475a";
    ctx.font       = `9px var(--font, sans-serif)`;
    ctx.textAlign  = "center";
    ctx.fillText(label, x, PAD_T + bars.length * ROW_H + 16);
  }

  bars.forEach((bar, i) => {
    const rowY = PAD_T + i * ROW_H;
    const barY = rowY + (ROW_H - BAR_H) / 2;
    const bx   = toX(bar.startMins);
    const bw   = Math.max(toW(bar.durationMins), 2);

    // Colour logic
    let fillColor, strokeColor;
    if (bar.isGap) {
      fillColor   = "rgba(255,255,255,0.03)";
      strokeColor = "#2a2a3f";
    } else if (bar.planned) {
      const base  = FEED_TYPE_COLORS[bar.category] || "#34d399";
      fillColor   = base + "33";
      strokeColor = base;
    } else {
      const base  = FEED_TYPE_COLORS[bar.category] || "#fb923c";
      fillColor   = base + "33";
      strokeColor = base;
    }

    // Zebra row background
    if (i % 2 === 0) {
      ctx.fillStyle = "rgba(255,255,255,0.015)";
      ctx.fillRect(0, rowY, rect.width, ROW_H);
    }

    // Bar fill
    ctx.fillStyle = fillColor;
    ctx.beginPath();
    ctx.roundRect(bx, barY, bw, BAR_H, 3);
    ctx.fill();

    // Bar stroke (skip for gap bars)
    if (!bar.isGap) {
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth   = 1.2;
      ctx.beginPath();
      ctx.roundRect(bx, barY, bw, BAR_H, 3);
      ctx.stroke();
    } else {
      // Gap: dashed outline
      ctx.strokeStyle = "#2a2a3f";
      ctx.lineWidth   = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.roundRect(bx, barY, bw, BAR_H, 3);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Row label (left of chart)
    ctx.fillStyle    = bar.isGap ? "#333355" : "#44475a";
    ctx.font         = `bold 8px var(--font, sans-serif)`;
    ctx.textAlign    = "right";
    ctx.textBaseline = "middle";
    const rowLabel   = bar.isGap ? "gap" : (bar.planned ? "plan" : "unplan");
    ctx.fillText(rowLabel, PAD_L - 4, barY + BAR_H / 2);

    // Bar inline label
    if (bw > 30) {
      ctx.fillStyle    = bar.isGap ? "#333355" : strokeColor;
      ctx.font         = `9px var(--font, sans-serif)`;
      ctx.textAlign    = "left";
      ctx.textBaseline = "middle";
      const maxChars   = Math.floor(bw / 6);
      const text       = bar.label.length > maxChars
        ? bar.label.slice(0, maxChars - 1) + "…"
        : bar.label;
      ctx.fillText(text, bx + 5, barY + BAR_H / 2);
    }

    // Row divider
    ctx.strokeStyle = "#1a1a28";
    ctx.lineWidth   = 0.5;
    ctx.setLineDash([2, 4]);
    ctx.beginPath();
    ctx.moveTo(PAD_L, rowY + ROW_H);
    ctx.lineTo(PAD_L + chartW, rowY + ROW_H);
    ctx.stroke();
    ctx.setLineDash([]);
  });
}

/* ─── Category Breakdown Chart (Canvas) ─────────────────────────
   Horizontal bar chart — one row per category, sorted by total
   time descending. Planned = green, Unplanned = orange/red.     */

/**
 * getCategoryBreakdown()
 *
 * Pure data function — no DOM/canvas access.
 * Groups _reality entries by category, computes per-category totals,
 * percentages, and identifies the top 3 by time spent.
 *
 * Returns:
 * {
 *   rows: [{
 *     cat:       string,   // raw category key
 *     label:     string,   // humanised label  "Bad Habit"
 *     mins:      number,   // total minutes
 *     count:     number,   // entry count
 *     pct:       number,   // % of total logged time (0–100)
 *     planned:   boolean,  // majority polarity for this category
 *     color:     string,   // hex colour from FEED_TYPE_COLORS
 *   }],
 *   top3:      [{cat, label, mins, pct}],   // top 3 rows by mins
 *   totalMins: number,
 * }
 */
function getCategoryBreakdown() {
  const catMap = {};

  _reality.forEach(r => {
    const cat = r.category || r.type || "other";
    if (!catMap[cat]) catMap[cat] = { mins: 0, count: 0, plannedVotes: 0 };
    catMap[cat].mins         += r.durationMins || 0;
    catMap[cat].count        += 1;
    catMap[cat].plannedVotes += r.planned ? 1 : 0;
  });

  const totalMins = Object.values(catMap).reduce((s, v) => s + v.mins, 0) || 1;

  const rows = Object.entries(catMap)
    .map(([cat, { mins, count, plannedVotes }]) => {
      const planned = plannedVotes >= count / 2;   // majority vote
      return {
        cat,
        label:   cat.replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase()),
        mins,
        count,
        pct:     Math.round((mins / totalMins) * 100),
        planned,
        color:   FEED_TYPE_COLORS[cat] || (planned ? "#34d399" : "#fb923c"),
      };
    })
    .sort((a, b) => b.mins - a.mins);

  return {
    rows,
    top3:      rows.slice(0, 3),
    totalMins: totalMins === 1 ? 0 : totalMins,   // un-coerce the guard value
  };
}

function drawCategoryBreakdown(nightData) {
  const canvas = document.getElementById("categoryCanvas");
  if (!canvas) return;

  // Use pre-computed breakdown from nightData, or compute fresh
  const breakdown = (nightData && nightData.breakdown) || getCategoryBreakdown();
  const { rows, top3, totalMins } = breakdown;

  if (!rows.length || totalMins === 0) {
    const ctx2 = canvas.getContext("2d");
    canvas.width  = canvas.offsetWidth || 400;
    canvas.height = 60;
    canvas.style.height = "60px";
    ctx2.scale(window.devicePixelRatio || 1, window.devicePixelRatio || 1);
    ctx2.fillStyle = "#44475a";
    ctx2.font      = "13px var(--font, sans-serif)";
    ctx2.textAlign = "center";
    ctx2.textBaseline = "middle";
    ctx2.fillText("No entries logged yet.", (canvas.offsetWidth || 400) / 2, 30);
    return;
  }

  const dpr    = window.devicePixelRatio || 1;
  const rect   = canvas.getBoundingClientRect();

  // Layout constants
  const TOP3_H  = 52;    // top-3 summary strip height
  const ROW_H   = 38;
  const PAD_T   = 8;
  const PAD_B   = 16;
  const PAD_L   = 120;
  const PAD_R   = 64;    // room for "Xm (X%)" label
  const totalH  = TOP3_H + PAD_T + rows.length * ROW_H + PAD_B;

  canvas.width        = rect.width * dpr;
  canvas.height       = totalH     * dpr;
  canvas.style.height = totalH + "px";

  const ctx    = canvas.getContext("2d");
  ctx.scale(dpr, dpr);

  const chartW = rect.width - PAD_L - PAD_R;
  const maxVal = rows[0].mins || 1;

  // ── Top 3 summary strip ────────────────────────────────────────
  ctx.fillStyle = "rgba(255,255,255,0.025)";
  ctx.roundRect(0, 0, rect.width, TOP3_H, 8);
  ctx.fill();

  ctx.fillStyle    = "#a0a0b8";
  ctx.font         = `700 9px var(--font, sans-serif)`;
  ctx.textAlign    = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("TOP 3 BY TIME", 14, 14);

  const colW  = (rect.width - 28) / Math.min(top3.length, 3);
  top3.forEach((row, i) => {
    const cx = 14 + i * colW;
    const cy = TOP3_H / 2 + 6;

    // Coloured dot
    ctx.fillStyle = row.color;
    ctx.beginPath();
    ctx.arc(cx + 6, cy, 5, 0, Math.PI * 2);
    ctx.fill();

    // Label
    ctx.fillStyle    = "#d0d0e8";
    ctx.font         = `600 11px var(--font, sans-serif)`;
    ctx.textAlign    = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(row.label, cx + 16, cy - 1);

    // Mins + pct
    ctx.fillStyle = row.color;
    ctx.font      = `bold 10px var(--font, sans-serif)`;
    ctx.fillText(`${row.mins}m · ${row.pct}%`, cx + 16, cy + 13);
  });

  // Divider
  ctx.strokeStyle = "rgba(255,255,255,0.06)";
  ctx.lineWidth   = 1;
  ctx.beginPath();
  ctx.moveTo(0, TOP3_H);
  ctx.lineTo(rect.width, TOP3_H);
  ctx.stroke();

  // ── Bar rows ───────────────────────────────────────────────────
  rows.forEach((row, i) => {
    const y     = TOP3_H + PAD_T + i * ROW_H;
    const barY  = y + (ROW_H - 16) / 2;
    const barH  = 16;
    const barW  = Math.max((row.mins / maxVal) * chartW, 2);

    const fillColor   = row.color + "2a";
    const strokeColor = row.color;

    // Zebra
    if (i % 2 === 0) {
      ctx.fillStyle = "rgba(255,255,255,0.018)";
      ctx.fillRect(0, y, rect.width, ROW_H);
    }

    // Planned/unplanned dot indicator
    ctx.fillStyle = row.planned ? "#34d399" : "#fb923c";
    ctx.beginPath();
    ctx.arc(PAD_L - 10, barY + barH / 2, 3, 0, Math.PI * 2);
    ctx.fill();

    // Category label
    ctx.fillStyle    = "#a0a0b8";
    ctx.font         = `600 11px var(--font, sans-serif)`;
    ctx.textAlign    = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(row.label, PAD_L - 16, barY + barH / 2);

    // Bar fill
    ctx.fillStyle = fillColor;
    ctx.beginPath();
    ctx.roundRect(PAD_L, barY, barW, barH, 3);
    ctx.fill();

    // Bar stroke
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth   = 1.5;
    ctx.beginPath();
    ctx.roundRect(PAD_L, barY, barW, barH, 3);
    ctx.stroke();

    // Inline rank medal for top 3
    if (i < 3 && barW > 20) {
      const medal = ["🥇", "🥈", "🥉"][i];
      ctx.font      = `10px var(--font, sans-serif)`;
      ctx.textAlign = "left";
      ctx.fillText(medal, PAD_L + 4, barY + barH / 2 + 1);
    }

    // "Xm (X%)" label after bar
    ctx.fillStyle    = strokeColor;
    ctx.font         = `bold 10px var(--font, sans-serif)`;
    ctx.textAlign    = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(`${row.mins}m (${row.pct}%)`, PAD_L + barW + 7, barY + barH / 2);
  });
}

/* ─── Night summary stat pills ──────────────────────────────────── */
function renderNightStats(nightData) {
  const el = document.getElementById("night-stats-row");
  if (!el) return;
  const { execPct, plannedMins, unplannedMins, totalLogged, breakdown } = nightData;
  const top3 = breakdown ? breakdown.top3 : [];

  const top3Pills = top3.map(r =>
    `<span class="score-pill" style="background:${r.color}22;color:${r.color};border:1px solid ${r.color}55">` +
    `${r.label}: ${r.mins}m (${r.pct}%)</span>`
  ).join("");

  el.innerHTML = `
    <span class="score-pill cyan">Planned: ${plannedMins}m</span>
    <span class="score-pill magenta">Unplanned: ${unplannedMins}m</span>
    <span class="score-pill cyan">Total: ${totalLogged}m</span>
    <span class="score-pill ${execPct >= 70 ? "cyan" : "magenta"}">Execution: ${execPct}%</span>
    ${top3Pills}
  `;
}

/* ─── AI Verdict ────────────────────────────────────────────────── */

/**
 * generateVerdict(nightData)
 *
 * Derives all metrics from _reality (via the pre-computed nightData object)
 * and returns { text: string (HTML), pills: [{label, style}] }.
 *
 * Metrics computed:
 *   1. % planned vs unplanned time
 *   2. Most common category (by entry count)
 *   3. Biggest time sink (category with most total minutes)
 *   4. Most productive hour block (hour with most planned minutes)
 *   5. Distraction events count and total cost
 */
function generateVerdict(nightData) {
  // ── No data guard ──────────────────────────────────────────────
  if (!_reality.length) {
    return {
      text:  "No entries logged yet. Head to the <strong>Capture Zone</strong> and start logging your day.",
      pills: [{ label: "No data", style: "magenta" }],
    };
  }

  const {
    totalPlannedMins, plannedMins, unplannedMins, totalLogged, execPct, categories
  } = nightData;

  // ── 1. Planned % of total logged time ─────────────────────────
  const plannedPct    = totalLogged > 0 ? Math.round((plannedMins / totalLogged) * 100) : 0;
  const unplannedPct  = 100 - plannedPct;

  // ── 2. Most common category (by entry count) ──────────────────
  const catCountMap = {};
  _reality.forEach(r => {
    const c = r.category || r.type || "other";
    catCountMap[c] = (catCountMap[c] || 0) + 1;
  });
  const mostCommonCat = Object.entries(catCountMap)
    .sort((a, b) => b[1] - a[1])[0];
  const commonCatName  = mostCommonCat
    ? mostCommonCat[0].replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase())
    : null;
  const commonCatCount = mostCommonCat ? mostCommonCat[1] : 0;

  // ── 3. Biggest time sink (category with most total minutes) ────
  const biggestSink = categories[0];   // already sorted desc in buildNightData
  const sinkName = biggestSink
    ? biggestSink.cat.replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase())
    : null;

  // Is the biggest sink planned or unplanned?
  const sinkEntry  = biggestSink
    ? _reality.find(r => (r.category || r.type) === biggestSink.cat)
    : null;
  const sinkIsPlanned = sinkEntry ? sinkEntry.planned : false;

  // ── 4. Most productive hour block ─────────────────────────────
  // Bucket planned minutes into 1-hour slots (0 = 8 AM, 60 = 9 AM, …)
  const hourBuckets = {};   // key = hour offset (0–11)
  _reality.filter(r => r.planned).forEach(r => {
    const startHour = Math.floor((r.startMins ?? 0) / 60);
    const endHour   = Math.ceil(((r.startMins ?? 0) + (r.durationMins || 0)) / 60);
    for (let h = startHour; h < endHour; h++) {
      hourBuckets[h] = (hourBuckets[h] || 0) + Math.min(
        r.durationMins || 0,
        ((h + 1) * 60) - (r.startMins ?? 0)   // capped at hour boundary
      );
    }
  });
  const bestHourEntry = Object.entries(hourBuckets).sort((a, b) => b[1] - a[1])[0];
  let bestHourLabel = null;
  if (bestHourEntry) {
    const h  = parseInt(bestHourEntry[0], 10);
    const hr = 8 + h;
    bestHourLabel = hr === 12 ? "12 PM" : hr < 12 ? `${hr} AM` : `${hr - 12} PM`;
  }

  // ── 5. Distraction events + cost ──────────────────────────────
  const distractionEntries = _reality.filter(r => !r.planned);
  const distractionCount   = distractionEntries.length;
  const distractionCost    = unplannedMins;

  // ── Build the narrative text ───────────────────────────────────
  const sentences = [];

  // Opening: planned % line
  if (plannedPct >= 70) {
    sentences.push(`You spent <strong>${plannedPct}% of your logged time on planned activities</strong> — a solid, focused day.`);
  } else if (plannedPct >= 40) {
    sentences.push(`You spent <strong>${plannedPct}% of your logged time on planned activities</strong> and ${unplannedPct}% on unplanned ones — a mixed day.`);
  } else {
    sentences.push(`Only <strong>${plannedPct}% of your logged time went to planned activities</strong>. Unplanned events dominated at ${unplannedPct}%.`);
  }

  // Biggest time sink
  if (sinkName && biggestSink.mins >= 10) {
    if (sinkIsPlanned) {
      sentences.push(`Your biggest time block was <strong>${sinkName}</strong> at ${biggestSink.mins} mins — that's where your energy went.`);
    } else {
      sentences.push(`Your biggest time sink was <strong>${sinkName}</strong> at ${biggestSink.mins} mins of unplanned time.`);
    }
  }

  // Most common category
  if (commonCatName && commonCatCount >= 2) {
    sentences.push(`<strong>${commonCatName}</strong> appeared most often — ${commonCatCount} ${commonCatCount === 1 ? "entry" : "entries"} logged.`);
  }

  // Most productive hour
  if (bestHourLabel) {
    sentences.push(`Your most productive hour was <strong>${bestHourLabel}</strong>, where you concentrated planned work.`);
  }

  // Distraction summary
  if (distractionCount === 0) {
    sentences.push(`No unplanned interruptions recorded — excellent focus.`);
  } else if (distractionCost >= 60) {
    sentences.push(`Unplanned events cost you <strong>${distractionCost} mins</strong> across ${distractionCount} ${distractionCount === 1 ? "interruption" : "interruptions"} — consider blocking those windows tomorrow.`);
  } else {
    sentences.push(`${distractionCount} unplanned ${distractionCount === 1 ? "event" : "events"} totalling <strong>${distractionCost} mins</strong> — manageable, but worth tracking.`);
  }

  const text = sentences.join(" ");

  // ── Build score pills ──────────────────────────────────────────
  const pills = [
    {
      label: `Planned: ${plannedPct}%`,
      style: plannedPct >= 70 ? "cyan" : "magenta"
    },
    {
      label: `Unplanned cost: ${distractionCost}m`,
      style: distractionCost > 60 ? "magenta" : "cyan"
    },
    {
      label: `Execution: ${execPct}%`,
      style: execPct >= 70 ? "cyan" : "magenta"
    },
    ...(bestHourLabel
      ? [{ label: `Peak hour: ${bestHourLabel}`, style: "cyan" }]
      : []),
    ...(sinkName
      ? [{ label: `Top sink: ${sinkName} (${biggestSink.mins}m)`, style: sinkIsPlanned ? "cyan" : "magenta" }]
      : []),
  ];

  return { text, pills };
}

function renderVerdict(nightData) {
  const verdict = generateVerdict(nightData);
  document.getElementById("verdict-text").innerHTML = verdict.text;
  const row = document.getElementById("score-row");
  row.innerHTML = "";
  verdict.pills.forEach(p => {
    const span = document.createElement("span");
    span.className = `score-pill ${p.style}`;
    span.textContent = p.label;
    row.appendChild(span);
  });
}

function renderNight() {
  // Always load fresh from localStorage before rendering
  loadData();

  const emptyEl  = document.getElementById("night-empty");
  const chartsEl = document.getElementById("night-charts");

  // ── Empty state guard ─────────────────────────────────────────
  if (!_reality.length) {
    if (emptyEl)  emptyEl.style.display  = "flex";
    if (chartsEl) chartsEl.style.display = "none";
    return;
  }

  // ── Data exists — show charts, hide empty state ───────────────
  if (emptyEl)  emptyEl.style.display  = "none";
  if (chartsEl) chartsEl.style.display = "block";

  // Build all derived data in one pass
  const nightData = buildNightData();

  // Render non-canvas views synchronously
  renderNightStats(nightData);
  renderFlowDiagram();
  renderVerdict(nightData);

  // Render canvas charts after layout settles
  requestAnimationFrame(() => {
    drawWaterfall(nightData);
    drawGantt(nightData.ganttBars);
    drawCategoryBreakdown(nightData);
  });
}

/* ══════════════════════════════════════════════════════════════════
   VIEW SWITCHING
══════════════════════════════════════════════════════════════════ */
function switchView(name) {
  document.body.className = name;
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  document.getElementById(`view-${name}`).classList.add("active");
  document.querySelectorAll("nav button").forEach(b => b.classList.remove("active"));
  document.getElementById(`btn-${name}`).classList.add("active");

  if (name === "night") renderNight();
  if (name === "day")   renderCaptureZone();
  if (name === "admin") renderAdminPanel();
}

/* ══════════════════════════════════════════════════════════════════
   ADMIN — UI HELPERS
══════════════════════════════════════════════════════════════════ */

function adminToast(msg, type = "info") {
  const toast = document.getElementById("admin-toast");
  const colors = { info: "#a78bfa", success: "#34d399", danger: "#f87171", warn: "#fbbf24" };
  toast.textContent = msg;
  toast.style.borderColor = colors[type] || colors.info;
  toast.style.color       = colors[type] || colors.info;
  toast.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => toast.classList.remove("show"), 2800);
}

function toggleAdminSection(id) {
  document.getElementById(id).classList.toggle("open");
}

function renderAdminPanel() {
  renderAdminPlanList();
  renderAdminRealityList();
  renderAdminStats();
  renderAdminTemplateSelect();
}

function renderAdminStats() {
  // ── 1. Total activities logged ───────────────────────────────
  const total = _reality.length;

  // ── 2. Planned / Unplanned breakdown ────────────────────────
  let plannedCount   = 0, unplannedCount = 0;
  let plannedMins    = 0, unplannedMins  = 0;
  let totalMins      = 0;

  _reality.forEach(r => {
    const d = r.durationMins || 0;
    totalMins += d;
    if (r.planned) { plannedCount++;   plannedMins   += d; }
    else            { unplannedCount++; unplannedMins += d; }
  });

  const plannedPct = total > 0 ? Math.round((plannedCount / total) * 100) : 0;

  // ── 3. Execution % (planned done vs scheduled in _plan) ──────
  const scheduledMins = _plan.reduce((s, p) => s + (p.durationMins || 0), 0);
  const execPct = scheduledMins > 0
    ? Math.round((plannedMins / scheduledMins) * 100)
    : (total > 0 ? plannedPct : 0);

  // ── 4. Average duration per activity ────────────────────────
  const avgDur = total > 0 ? Math.round(totalMins / total) : 0;

  // ── 5. Category distribution ────────────────────────────────
  const catMap = {};
  _reality.forEach(r => {
    const c = r.category || r.type || "other";
    if (!catMap[c]) catMap[c] = { count: 0, mins: 0 };
    catMap[c].count++;
    catMap[c].mins += r.durationMins || 0;
  });

  // Sort by minutes descending
  const catsSorted = Object.entries(catMap)
    .sort((a, b) => b[1].mins - a[1].mins);

  const topCat = catsSorted[0]
    ? catsSorted[0][0].replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase())
    : "—";

  // Build distribution string  e.g.  "Project 45m · Notifications 30m · Food 20m"
  const distrib = catsSorted
    .map(([cat, { mins }]) => {
      const label = cat.replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase());
      const pct   = totalMins > 0 ? Math.round((mins / totalMins) * 100) : 0;
      return `${label} ${mins}m (${pct}%)`;
    })
    .join("  ·  ") || "—";

  // ── Write to DOM ─────────────────────────────────────────────
  const set = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  set("stat-reality-count",  total);
  set("stat-planned-count",  plannedCount);
  set("stat-unplanned-count", unplannedCount);
  set("stat-planned-pct",    total > 0 ? plannedPct + "%" : "—");
  set("stat-exec-pct",       scheduledMins > 0 ? execPct + "%" : "—");
  set("stat-distraction-mins", unplannedMins > 0 ? unplannedMins + "m" : "0m");
  set("stat-avg-duration",   total > 0 ? avgDur + "m" : "—");
  set("stat-top-category",   topCat);
  set("stat-cat-breakdown",  distrib);
  set("stat-plan-count",     _plan.length);   // legacy compat
}

function renderAdminPlanList() {
  const data = typeof getPlan === "function" ? getPlan() : DEFAULT_PLAN;
  const container = document.getElementById("admin-plan-list-items");
  container.innerHTML = "";
  if (!data || !data.length) {
    container.innerHTML = `<div class="admin-list-item" style="color:var(--a-subtle)">No plan items.</div>`;
    return;
  }
  data.forEach((item, i) => {
    const div = document.createElement("div");
    div.className = "admin-list-item";
    div.innerHTML = `
      <div class="admin-list-item-info">
        <div class="admin-list-item-time">${i}: ${item.time || "—"}</div>
        <div class="admin-list-item-text">${item.label || item.text || "—"} · ${item.durationMins ?? "?"}m</div>
      </div>
      <div class="admin-list-item-actions">
        <button class="admin-icon-btn up"   title="Move up"   onclick="adminQuickReorder(${i}, ${i - 1})">↑</button>
        <button class="admin-icon-btn down" title="Move down" onclick="adminQuickReorder(${i}, ${i + 1})">↓</button>
        <button class="admin-icon-btn"      title="Edit"      onclick="adminPrefillPlanEdit(${i})">✎</button>
        <button class="admin-icon-btn del"  title="Delete"    onclick="adminQuickDeletePlan(${i})">✕</button>
      </div>
    `;
    container.appendChild(div);
  });
}

function renderAdminRealityList() {
  const data = typeof getReality === "function" ? getReality() : _reality;
  const container = document.getElementById("admin-reality-list-items");
  container.innerHTML = "";
  if (!data || !data.length) {
    container.innerHTML = `<div class="admin-list-item" style="color:var(--a-subtle)">No reality entries.</div>`;
    return;
  }
  const badgeColor = { distraction: "#f87171", drift: "#fbbf24", work: "#34d399", admin: "#a78bfa" };
  data.forEach((item, i) => {
    const div = document.createElement("div");
    div.className = "admin-list-item";
    const badge = badgeColor[item.type] || "#a78bfa";
    div.innerHTML = `
      <div class="admin-list-item-info">
        <div class="admin-list-item-time">${i}: ${item.time || "—"} · <span style="color:${badge}">${item.type || "—"}</span></div>
        <div class="admin-list-item-text">${item.text || "—"} · ${item.durationMins ?? "?"}m</div>
      </div>
      <div class="admin-list-item-actions">
        <button class="admin-icon-btn"     title="Edit"   onclick="adminPrefillRealityEdit(${i})">✎</button>
        <button class="admin-icon-btn del" title="Delete" onclick="adminQuickDeleteReality(${i})">✕</button>
      </div>
    `;
    container.appendChild(div);
  });
}

function renderAdminTemplateSelect() {
  const sel = document.getElementById("template-select");
  sel.innerHTML = `<option value="">— choose a template —</option>`;
  if (typeof getTemplateNames !== "function") return;
  try {
    getTemplateNames().forEach(name => {
      const opt = document.createElement("option");
      opt.value = opt.textContent = name;
      sel.appendChild(opt);
    });
  } catch (e) { /* no templates yet */ }
}

/* ══════════════════════════════════════════════════════════════════
   ADMIN — PLAN ACTIONS
══════════════════════════════════════════════════════════════════ */
function adminAddPlanItem() {
  const time     = document.getElementById("plan-add-time").value.trim();
  const label    = document.getElementById("plan-add-label").value.trim();
  const duration = parseInt(document.getElementById("plan-add-duration").value, 10);
  if (!time || !label) { adminToast("Time and label are required.", "warn"); return; }
  if (typeof addPlanItem === "function") {
    try { addPlanItem({ time, label, durationMins: duration || 60 }); adminToast("Plan item added.", "success"); }
    catch (e) { adminToast("addPlanItem: " + e.message, "danger"); return; }
  } else {
    adminToast("addPlanItem() not yet connected.", "warn");
  }
  document.getElementById("plan-add-time").value     = "";
  document.getElementById("plan-add-label").value    = "";
  document.getElementById("plan-add-duration").value = "";
  renderAdminPlanList();
  renderAdminStats();
}

function adminUpdatePlanItem() {
  const index    = parseInt(document.getElementById("plan-mod-index").value, 10);
  const time     = document.getElementById("plan-mod-time").value.trim();
  const label    = document.getElementById("plan-mod-label").value.trim();
  const duration = parseInt(document.getElementById("plan-mod-duration").value, 10);
  if (isNaN(index)) { adminToast("Enter a valid index.", "warn"); return; }
  const updates = {};
  if (time)             updates.time         = time;
  if (label)            updates.label        = label;
  if (!isNaN(duration)) updates.durationMins = duration;
  if (typeof updatePlanItem === "function") {
    try { updatePlanItem(index, updates); adminToast(`Plan item ${index} updated.`, "success"); }
    catch (e) { adminToast("updatePlanItem: " + e.message, "danger"); return; }
  } else {
    adminToast("updatePlanItem() not yet connected.", "warn");
  }
  renderAdminPlanList();
}

function adminDeletePlanItem() {
  const index = parseInt(document.getElementById("plan-mod-index").value, 10);
  if (isNaN(index)) { adminToast("Enter a valid index.", "warn"); return; }
  if (typeof deletePlanItem === "function") {
    try { deletePlanItem(index); adminToast(`Plan item ${index} deleted.`, "success"); }
    catch (e) { adminToast("deletePlanItem: " + e.message, "danger"); return; }
  } else {
    adminToast("deletePlanItem() not yet connected.", "warn");
  }
  renderAdminPlanList();
  renderAdminStats();
}

function adminReorderPlanItem() {
  const from = parseInt(document.getElementById("plan-reorder-from").value, 10);
  const to   = parseInt(document.getElementById("plan-reorder-to").value,   10);
  if (isNaN(from) || isNaN(to)) { adminToast("Enter valid from/to indexes.", "warn"); return; }
  if (typeof reorderPlanItem === "function") {
    try { reorderPlanItem(from, to); adminToast(`Moved item ${from} → ${to}.`, "success"); }
    catch (e) { adminToast("reorderPlanItem: " + e.message, "danger"); return; }
  } else {
    adminToast("reorderPlanItem() not yet connected.", "warn");
  }
  renderAdminPlanList();
}

function adminQuickReorder(from, to) {
  if (typeof reorderPlanItem === "function") {
    try { reorderPlanItem(from, to); }
    catch (e) { adminToast(e.message, "danger"); return; }
  } else {
    adminToast("reorderPlanItem() not yet connected.", "warn");
  }
  renderAdminPlanList();
}

function adminQuickDeletePlan(index) {
  if (typeof deletePlanItem === "function") {
    try { deletePlanItem(index); adminToast(`Deleted plan item ${index}.`, "success"); }
    catch (e) { adminToast(e.message, "danger"); return; }
  } else {
    adminToast("deletePlanItem() not yet connected.", "warn");
  }
  renderAdminPlanList();
  renderAdminStats();
}

function adminPrefillPlanEdit(i) {
  const data = typeof getPlan === "function" ? getPlan() : DEFAULT_PLAN;
  const item = data[i];
  if (!item) return;
  document.getElementById("plan-mod-index").value    = i;
  document.getElementById("plan-mod-time").value     = item.time         || "";
  document.getElementById("plan-mod-label").value    = item.label        || "";
  document.getElementById("plan-mod-duration").value = item.durationMins || "";
  document.getElementById("admin-sec-plan").classList.add("open");
  document.getElementById("plan-mod-index").scrollIntoView({ behavior: "smooth", block: "center" });
}

function adminClearPlan() {
  if (!confirm("Clear the entire plan?")) return;
  if (typeof clearPlan === "function") {
    try { clearPlan(); adminToast("Plan cleared.", "warn"); }
    catch (e) { adminToast("clearPlan: " + e.message, "danger"); return; }
  } else {
    adminToast("clearPlan() not yet connected.", "warn");
  }
  renderAdminPlanList();
  renderAdminStats();
}

function adminResetPlan() {
  if (!confirm("Reset plan to defaults?")) return;
  if (typeof resetPlan === "function") {
    try { resetPlan(); adminToast("Plan reset to defaults.", "success"); }
    catch (e) { adminToast("resetPlan: " + e.message, "danger"); return; }
  } else {
    adminToast("resetPlan() not yet connected.", "warn");
  }
  renderAdminPlanList();
  renderAdminStats();
}

function adminValidatePlan() {
  if (typeof validatePlan === "function") {
    try {
      const result = validatePlan();
      adminToast(result ? "Plan is valid ✔" : "Plan has issues ✕", result ? "success" : "danger");
    } catch (e) { adminToast("validatePlan: " + e.message, "danger"); }
  } else {
    adminToast("validatePlan() not yet connected.", "warn");
  }
}

/* ══════════════════════════════════════════════════════════════════
   ADMIN — REALITY ACTIONS
══════════════════════════════════════════════════════════════════ */
function adminAddRealityItem() {
  const time     = document.getElementById("reality-add-time").value.trim();
  const text     = document.getElementById("reality-add-text").value.trim();
  const type     = document.getElementById("reality-add-type").value;
  const duration = parseInt(document.getElementById("reality-add-duration").value, 10);
  if (!time || !text) { adminToast("Time and description are required.", "warn"); return; }
  if (typeof addRealityItem === "function") {
    try { addRealityItem({ time, text, type, durationMins: duration || 30 }); adminToast("Reality entry added.", "success"); }
    catch (e) { adminToast("addRealityItem: " + e.message, "danger"); return; }
  } else {
    adminToast("addRealityItem() not yet connected.", "warn");
  }
  document.getElementById("reality-add-time").value     = "";
  document.getElementById("reality-add-text").value     = "";
  document.getElementById("reality-add-duration").value = "";
  renderAdminRealityList();
  renderAdminStats();
}

function adminUpdateRealityItem() {
  const index = parseInt(document.getElementById("reality-mod-index").value, 10);
  const time  = document.getElementById("reality-mod-time").value.trim();
  const text  = document.getElementById("reality-mod-text").value.trim();
  const type  = document.getElementById("reality-mod-type").value;
  if (isNaN(index)) { adminToast("Enter a valid index.", "warn"); return; }
  const updates = {};
  if (time) updates.time = time;
  if (text) updates.text = text;
  if (type) updates.type = type;
  if (typeof updateRealityItem === "function") {
    try { updateRealityItem(index, updates); adminToast(`Reality entry ${index} updated.`, "success"); }
    catch (e) { adminToast("updateRealityItem: " + e.message, "danger"); return; }
  } else {
    adminToast("updateRealityItem() not yet connected.", "warn");
  }
  renderAdminRealityList();
}

function adminDeleteRealityItem() {
  const index = parseInt(document.getElementById("reality-mod-index").value, 10);
  if (isNaN(index)) { adminToast("Enter a valid index.", "warn"); return; }
  if (typeof deleteRealityItem === "function") {
    try { deleteRealityItem(index); adminToast(`Reality entry ${index} deleted.`, "success"); }
    catch (e) { adminToast("deleteRealityItem: " + e.message, "danger"); return; }
  } else {
    adminToast("deleteRealityItem() not yet connected.", "warn");
  }
  renderAdminRealityList();
  renderAdminStats();
}

function adminQuickDeleteReality(index) {
  if (typeof deleteRealityItem === "function") {
    try { deleteRealityItem(index); adminToast(`Deleted reality entry ${index}.`, "success"); }
    catch (e) { adminToast(e.message, "danger"); return; }
  } else {
    adminToast("deleteRealityItem() not yet connected.", "warn");
  }
  renderAdminRealityList();
  renderAdminStats();
}

function adminPrefillRealityEdit(i) {
  const data = typeof getReality === "function" ? getReality() : _reality;
  const item = data[i];
  if (!item) return;
  document.getElementById("reality-mod-index").value = i;
  document.getElementById("reality-mod-time").value  = item.time || "";
  document.getElementById("reality-mod-text").value  = item.text || "";
  document.getElementById("reality-mod-type").value  = item.type || "distraction";
  document.getElementById("admin-sec-reality").classList.add("open");
  document.getElementById("reality-mod-index").scrollIntoView({ behavior: "smooth", block: "center" });
}

function adminClearReality() {
  if (!confirm("Clear all reality entries?")) return;
  if (typeof clearReality === "function") {
    try { clearReality(); adminToast("Reality cleared.", "warn"); }
    catch (e) { adminToast("clearReality: " + e.message, "danger"); return; }
  } else {
    adminToast("clearReality() not yet connected.", "warn");
  }
  renderAdminRealityList();
  renderAdminStats();
}

function adminResetReality() {
  if (!confirm("Reset reality to mock defaults?")) return;
  if (typeof resetReality === "function") {
    try { resetReality(); adminToast("Reality reset to defaults.", "success"); }
    catch (e) { adminToast("resetReality: " + e.message, "danger"); return; }
  } else {
    adminToast("resetReality() not yet connected.", "warn");
  }
  renderAdminRealityList();
  renderAdminStats();
}

/* ══════════════════════════════════════════════════════════════════
   ADMIN — COMPLETION ACTIONS
══════════════════════════════════════════════════════════════════ */
function adminToggleCompletion() {
  const index = parseInt(document.getElementById("completion-index").value, 10);
  if (isNaN(index)) { adminToast("Enter a valid task index.", "warn"); return; }
  if (typeof toggleTaskCompletion === "function") {
    try { toggleTaskCompletion(index); adminToast(`Toggled completion for task ${index}.`, "success"); }
    catch (e) { adminToast("toggleTaskCompletion: " + e.message, "danger"); }
  } else {
    adminToast("toggleTaskCompletion() not yet connected.", "warn");
  }
}

function adminCheckCompletion() {
  const index  = parseInt(document.getElementById("completion-check-index").value, 10);
  const result = document.getElementById("admin-completion-result");
  if (isNaN(index)) { adminToast("Enter a valid task index.", "warn"); return; }
  if (typeof isTaskCompleted === "function") {
    try {
      const done = isTaskCompleted(index);
      result.textContent = `Task ${index}: ${done ? "✅ Completed" : "⬜ Not completed"}`;
      result.style.color = done ? "var(--a-success)" : "var(--a-subtle)";
    } catch (e) { adminToast("isTaskCompleted: " + e.message, "danger"); }
  } else {
    result.textContent = "isTaskCompleted() not yet connected.";
    result.style.color = "var(--a-warn)";
  }
}

function adminClearCompletions() {
  if (!confirm("Clear all task completions?")) return;
  if (typeof clearAllCompletions === "function") {
    try { clearAllCompletions(); adminToast("All completions cleared.", "warn"); }
    catch (e) { adminToast("clearAllCompletions: " + e.message, "danger"); }
  } else {
    adminToast("clearAllCompletions() not yet connected.", "warn");
  }
  document.getElementById("admin-completion-result").textContent = "";
}

/* ══════════════════════════════════════════════════════════════════
   ADMIN — TEMPLATE ACTIONS
══════════════════════════════════════════════════════════════════ */
function adminSaveTemplate() {
  const name = document.getElementById("template-save-name").value.trim();
  if (!name) { adminToast("Enter a template name.", "warn"); return; }
  if (typeof saveTemplate === "function") {
    try { saveTemplate(name); adminToast(`Template "${name}" saved.`, "success"); }
    catch (e) { adminToast("saveTemplate: " + e.message, "danger"); return; }
  } else {
    adminToast("saveTemplate() not yet connected.", "warn");
  }
  document.getElementById("template-save-name").value = "";
  renderAdminTemplateSelect();
}

function adminLoadTemplate() {
  const name = document.getElementById("template-select").value;
  if (!name) { adminToast("Select a template first.", "warn"); return; }
  if (typeof loadTemplate === "function") {
    try { loadTemplate(name); adminToast(`Template "${name}" loaded.`, "success"); }
    catch (e) { adminToast("loadTemplate: " + e.message, "danger"); return; }
  } else {
    adminToast("loadTemplate() not yet connected.", "warn");
  }
  renderAdminPlanList();
  renderAdminStats();
}

function adminDeleteTemplate() {
  const name = document.getElementById("template-select").value;
  if (!name) { adminToast("Select a template first.", "warn"); return; }
  if (!confirm(`Delete template "${name}"?`)) return;
  if (typeof deleteTemplate === "function") {
    try { deleteTemplate(name); adminToast(`Template "${name}" deleted.`, "warn"); }
    catch (e) { adminToast("deleteTemplate: " + e.message, "danger"); return; }
  } else {
    adminToast("deleteTemplate() not yet connected.", "warn");
  }
  renderAdminTemplateSelect();
}

function adminRefreshTemplates() {
  renderAdminTemplateSelect();
  adminToast("Template list refreshed.", "info");
}

/* ══════════════════════════════════════════════════════════════════
   ADMIN — DATA ACTIONS
══════════════════════════════════════════════════════════════════ */
function adminSaveData() {
  if (typeof saveData === "function") {
    try { saveData(); adminToast("Data saved.", "success"); }
    catch (e) { adminToast("saveData: " + e.message, "danger"); }
  } else {
    adminToast("saveData() not yet connected.", "warn");
  }
}

function adminLoadData() {
  if (typeof loadData === "function") {
    try { loadData(); adminToast("Data loaded.", "success"); }
    catch (e) { adminToast("loadData: " + e.message, "danger"); return; }
  } else {
    adminToast("loadData() not yet connected.", "warn");
  }
  renderAdminPlanList();
  renderAdminRealityList();
  renderAdminStats();
}

function adminInitData() {
  if (!confirm("Re-initialize data? This may overwrite unsaved changes.")) return;
  if (typeof initializeData === "function") {
    try { initializeData(); adminToast("Data re-initialized.", "warn"); }
    catch (e) { adminToast("initializeData: " + e.message, "danger"); return; }
  } else {
    adminToast("initializeData() not yet connected.", "warn");
  }
  renderAdminPlanList();
  renderAdminRealityList();
  renderAdminStats();
}

function adminExportData() {
  let payload;
  if (typeof exportData === "function") {
    try { payload = exportData(); }
    catch (e) { adminToast("exportData: " + e.message, "danger"); return; }
  } else {
    payload = { plan: _plan, reality: _reality };
    adminToast("exportData() not connected — exporting live data.", "warn");
  }
  const json = typeof payload === "string" ? payload : JSON.stringify(payload, null, 2);
  document.getElementById("admin-export-textarea").value = json;
  document.getElementById("admin-export-output").style.display = "block";
}

function adminCopyExport() {
  const ta = document.getElementById("admin-export-textarea");
  navigator.clipboard.writeText(ta.value)
    .then(() => adminToast("Copied to clipboard.", "success"))
    .catch(() => { ta.select(); document.execCommand("copy"); adminToast("Copied.", "success"); });
}

function adminImportData() {
  const raw = document.getElementById("admin-import-textarea").value.trim();
  if (!raw) { adminToast("Paste JSON first.", "warn"); return; }
  let parsed;
  try { parsed = JSON.parse(raw); }
  catch (e) { adminToast("Invalid JSON: " + e.message, "danger"); return; }
  if (typeof importData === "function") {
    try { importData(parsed); adminToast("Data imported.", "success"); }
    catch (e) { adminToast("importData: " + e.message, "danger"); return; }
  } else {
    adminToast("importData() not yet connected.", "warn");
  }
  document.getElementById("admin-import-textarea").value = "";
  renderAdminPlanList();
  renderAdminRealityList();
  renderAdminStats();
}

/* ══════════════════════════════════════════════════════════════════
   ADMIN — UTILITY ACTIONS
══════════════════════════════════════════════════════════════════ */
function adminParseTime() {
  const str = document.getElementById("util-time-str").value.trim();
  const res = document.getElementById("util-parse-result");
  if (!str) { adminToast("Enter a time string.", "warn"); return; }
  if (typeof parseTimeToMinutes === "function") {
    try { res.textContent = `"${str}" → ${parseTimeToMinutes(str)} minutes`; }
    catch (e) { res.textContent = "Error: " + e.message; }
  } else {
    const match = str.match(/(\d+):(\d+)\s*(AM|PM)/i);
    if (match) {
      let h = parseInt(match[1], 10);
      const m = parseInt(match[2], 10);
      const ampm = match[3].toUpperCase();
      if (ampm === "PM" && h !== 12) h += 12;
      if (ampm === "AM" && h === 12) h = 0;
      res.textContent = `"${str}" → ${h * 60 + m} mins (local — parseTimeToMinutes not connected)`;
    } else {
      res.textContent = "parseTimeToMinutes() not connected and could not parse locally.";
    }
  }
}

function adminFormatMins() {
  const mins = parseInt(document.getElementById("util-mins").value, 10);
  const res  = document.getElementById("util-format-result");
  if (isNaN(mins)) { adminToast("Enter a number of minutes.", "warn"); return; }
  if (typeof formatMinutesToTime === "function") {
    try { res.textContent = `${mins} minutes → "${formatMinutesToTime(mins)}"`; }
    catch (e) { res.textContent = "Error: " + e.message; }
  } else {
    const total   = mins % (24 * 60);
    const h       = Math.floor(total / 60);
    const m       = total % 60;
    const ampm    = h < 12 ? "AM" : "PM";
    const display = h % 12 === 0 ? 12 : h % 12;
    res.textContent = `${mins} mins → "${display}:${String(m).padStart(2, "0")} ${ampm}" (local — formatMinutesToTime not connected)`;
  }
}

function adminShowDayStats() {
  const pre = document.getElementById("admin-daystats-output");
  if (typeof getDayStats === "function") {
    try { pre.textContent = JSON.stringify(getDayStats(), null, 2); }
    catch (e) { pre.textContent = "getDayStats error: " + e.message; }
  } else {
    const distractionMins = _reality.filter(r => r.type === "unplanned" || r.category === "notifications" || r.category === "bad-habit").reduce((s, r) => s + (r.durationMins || 0), 0);
    pre.textContent = JSON.stringify({
      note: "getDayStats() not connected — computed from local data",
      planCount:       DEFAULT_PLAN.length,
      realityCount:    REALITY.length,
      distractionMins,
      driftMins: REALITY.filter(r => r.type === "drift").reduce((s, r) => s + (r.durationMins || 0), 0),
      workMins:  REALITY.filter(r => r.type === "work").reduce((s,  r) => s + (r.durationMins || 0), 0),
    }, null, 2);
  }
  pre.style.display = "block";
  pre.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

/* ══════════════════════════════════════════════════════════════════
   INIT
══════════════════════════════════════════════════════════════════ */
(function init() {
  loadData();
  renderMorning();
  renderCaptureZone();

  let resizeTimer;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (document.body.classList.contains("night") && _reality.length) {
        const nightData = buildNightData();
        drawWaterfall(nightData);
        drawGantt(nightData.ganttBars);
        drawCategoryBreakdown(nightData);
      }
    }, 120);
  });
})();
