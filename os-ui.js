const $ = id => document.getElementById(id);

async function api(path, options) {
  const res = await fetch(path, options);
  return res.json();
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/* ---------- Designer bot: local canvas + Playwright render ---------- */

const BLOCKS = {
  hero: `<header class="block"><span class="pill">NEW</span><h1>A sneaker built for motion</h1><p>Light. Fast. Yours.</p></header>`,
  card: `<main><div class="block"><h2>Product card</h2><p>Editable block.</p></div></main>`,
  pill: `<main><span class="pill">Design system</span></main>`
};

const designBlocks = [];
let currentBuildId = null;
let selectedEl = null;

function paintCanvas() {
  const canvas = $("designer-canvas");
  if (!canvas) return;
  canvas.innerHTML = designBlocks.length
    ? designBlocks.map((_, i) => `<div class="mb-1 rounded bg-white/10 px-2 py-1">Block ${i + 1}</div>`).join("")
    : "Empty canvas — add blocks.";
}

document.querySelectorAll("[data-block]").forEach(button => {
  button.addEventListener("click", () => {
    designBlocks.push(BLOCKS[button.dataset.block]);
    paintCanvas();
    $("designer-status").textContent = `${designBlocks.length} block${designBlocks.length === 1 ? "" : "s"}`;
  });
});

$("designer-render")?.addEventListener("click", async () => {
  if (!designBlocks.length) {
    $("designer-status").textContent = "Add a block first.";
    return;
  }
  $("designer-status").textContent = "Rendering with Playwright...";
  try {
    const result = await api("/api/render", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "designer-build", html: designBlocks.join("") })
    });
    currentBuildId = result.id;
    $("build-frame").src = result.url;
    $("open-build").href = result.url;
    $("build-preview").classList.remove("hidden");
    $("designer-status").textContent = `Rendered ${result.id}`;
  } catch (e) {
    $("designer-status").textContent = `Render failed: ${e.message}`;
  }
});

$("close-build-preview")?.addEventListener("click", () => $("build-preview").classList.add("hidden"));

$("build-frame")?.addEventListener("load", () => {
  const doc = $("build-frame").contentDocument;
  if (!doc) return;
  doc.addEventListener("click", event => {
    event.preventDefault();
    event.stopPropagation();
    selectedEl = event.target;
    $("element-info").textContent = `<${selectedEl.tagName.toLowerCase()}> .${selectedEl.className || ""} — "${selectedEl.textContent.trim().slice(0, 48)}"`;
    $("element-text").value = selectedEl.textContent.trim().slice(0, 120);
    $("element-class").value = selectedEl.className || "";
  }, true);
});

$("apply-text")?.addEventListener("click", () => {
  if (!selectedEl) return;
  selectedEl.textContent = $("element-text").value;
  $("element-info").textContent = "Text updated — save to persist.";
});

$("apply-class")?.addEventListener("click", () => {
  if (!selectedEl) return;
  selectedEl.className = $("element-class").value;
  $("element-info").textContent = "Classes updated — save to persist.";
});

$("save-build")?.addEventListener("click", async () => {
  if (!currentBuildId) return;
  const html = $("build-frame").contentDocument?.body?.innerHTML || "";
  const result = await api("/api/save-build", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id: currentBuildId, html })
  });
  $("element-info").textContent = result.ok ? "Build saved." : "Save failed.";
});

/* ---------- Bot Builder app ---------- */

const flow = [];

function renderFlow() {
  const list = $("flow-list");
  if (!list) return;
  list.innerHTML = flow.length
    ? flow.map((step, i) => `<li class="flex items-center justify-between gap-2 rounded bg-white/5 px-2 py-1"><span>${i + 1}. ${esc(step)}</span><button type="button" data-del-flow="${i}" class="text-white/35 hover:text-white">✕</button></li>`).join("")
    : `<li class="text-white/35">Empty flow.</li>`;
  list.querySelectorAll("[data-del-flow]").forEach(button => {
    button.addEventListener("click", () => {
      flow.splice(Number(button.dataset.delFlow), 1);
      renderFlow();
    });
  });
}

async function loadBots() {
  const bots = await api("/api/bots");
  $("bot-count").textContent = bots.length;
  const list = $("bot-list");
  list.innerHTML = bots.length
    ? bots.map(bot => `
        <div class="flex items-start justify-between gap-2 rounded-lg border border-white/10 bg-white/5 px-2 py-1.5">
          <div class="min-w-0">
            <div><span style="color:${esc(bot.color)}">●</span> <span class="font-medium">${esc(bot.name)}</span><span class="text-white/40"> · ${esc(bot.role)}</span></div>
            <div class="truncate text-[10px] text-white/35">${esc(bot.prompt)}</div>
          </div>
          <div class="flex shrink-0 gap-1">
            <button type="button" data-flow-bot="${esc(bot.name)}" class="rounded-full border border-white/20 px-2 py-0.5 text-[10px] hover:bg-white/15">Flow</button>
            <button type="button" data-del-bot="${esc(bot.id)}" class="text-white/35 hover:text-white">✕</button>
          </div>
        </div>`).join("")
    : `<p class="text-white/35">No bots yet.</p>`;

  list.querySelectorAll("[data-flow-bot]").forEach(button => {
    button.addEventListener("click", () => {
      flow.push(button.dataset.flowBot);
      renderFlow();
    });
  });
  list.querySelectorAll("[data-del-bot]").forEach(button => {
    button.addEventListener("click", async () => {
      await api(`/api/bots?id=${encodeURIComponent(button.dataset.delBot)}`, { method: "DELETE" });
      await loadBots();
    });
  });
}

$("open-bot-builder")?.addEventListener("click", async () => {
  $("bot-builder").classList.remove("hidden");
  await loadBots();
  const steps = await api("/api/flow");
  flow.splice(0, flow.length, ...steps);
  renderFlow();
});

$("close-bot-builder")?.addEventListener("click", () => $("bot-builder").classList.add("hidden"));

$("create-bot")?.addEventListener("click", async () => {
  const name = $("bot-name").value.trim();
  if (!name) {
    $("bot-status").textContent = "Give the bot a name.";
    return;
  }
  const bot = await api("/api/bots", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name,
      role: $("bot-role").value.trim(),
      prompt: $("bot-prompt").value.trim(),
      color: $("bot-color").value
    })
  });
  $("bot-status").textContent = `Created ${bot.name}.`;
  $("bot-name").value = "";
  $("bot-role").value = "";
  $("bot-prompt").value = "";
  await loadBots();
});

$("add-flow-step")?.addEventListener("click", () => {
  const value = $("flow-step").value.trim();
  if (!value) return;
  flow.push(value);
  $("flow-step").value = "";
  renderFlow();
});

$("save-flow")?.addEventListener("click", async () => {
  const result = await api("/api/flow", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ steps: flow })
  });
  $("bot-status").textContent = `Flow saved with ${result.steps.length} step(s).`;
});

paintCanvas();
renderFlow();
