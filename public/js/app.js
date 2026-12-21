const state = {
  project: null,
  selection: {},
  preview: null,
  muted: false,
  playing: true,
  folderPath: "",
  machine: null,
  pendingLayerId: null,
};

const $ = (id) => document.getElementById(id);

async function api(url, options = {}) {
  const res = await fetch(url, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed: ${res.status}`);
  return data;
}

function uid() {
  return Math.random().toString(16).slice(2) + Date.now().toString(16);
}

function icons() {
  if (window.lucide) window.lucide.createIcons();
}

function toast(message) {
  $("progress-label").textContent = message;
}

function layerWeightTotal(layer) {
  const traitWeight = (layer.traits || [])
    .filter((t) => t.enabled !== false)
    .reduce((sum, t) => sum + Math.max(0, Number(t.weight) || 0), 0);
  return traitWeight + (layer.allowNone ? Math.max(0, Number(layer.noneWeight) || 0) : 0);
}

function percent(layer, weight) {
  const total = layerWeightTotal(layer);
  if (!total) return "0.0%";
  return `${((Math.max(0, Number(weight) || 0) / total) * 100).toFixed(1)}%`;
}

async function persist() {
  state.project = await api("/api/project", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(state.project),
  });
}

function readSettingsFromForm() {
  const s = state.project.settings;
  s.collectionName = $("set-collection").value;
  s.itemNamePattern = $("set-pattern").value;
  s.description = $("set-description").value;
  s.supply = Number($("set-supply").value) || 1;
  s.startIndex = Number($("set-start").value);
  s.seed = $("set-seed").value || "layerforge";
  s.guaranteeUnique = $("set-unique").checked;
  s.symbol = $("set-symbol").value;
  s.collectionFamily = $("set-family").value;
  s.format = $("set-format").value;
  s.jpgQuality = Number($("set-jpg").value) || 90;
  s.movCodec = $("set-mov").value;
  s.gifDither = $("set-dither").value;
  s.width = Number($("set-width").value) || 512;
  s.height = Number($("set-height").value) || 512;
  s.fps = Number($("set-fps").value) || 12;
  s.durationMode = $("set-duration-mode").value;
  s.duration = Number($("set-duration").value) || 1;
  s.exportThumbnails = $("set-thumbs").checked;
  s.exportPairedAudio = $("set-paired-audio").checked;
  s.concurrency = Number($("set-concurrency").value) || 2;
  s.outputDir = $("set-output").value;
  s.metadataStandard = $("set-standard").value;
  s.baseUri = $("set-baseuri").value;
  state.project.name = s.collectionName;
}

function writeSettingsToForm() {
  const s = state.project.settings;
  $("set-collection").value = s.collectionName || "";
  $("set-pattern").value = s.itemNamePattern || "";
  $("set-description").value = s.description || "";
  $("set-supply").value = s.supply ?? 10;
  $("set-start").value = String(s.startIndex ?? 1);
  $("set-seed").value = s.seed || "layerforge";
  $("set-unique").checked = s.guaranteeUnique !== false;
  $("set-symbol").value = s.symbol || "";
  $("set-family").value = s.collectionFamily || "";
  $("set-format").value = s.format || "png";
  $("set-jpg").value = s.jpgQuality ?? 90;
  $("set-mov").value = s.movCodec || "h264";
  $("set-dither").value = s.gifDither || "bayer";
  $("set-width").value = s.width ?? 1024;
  $("set-height").value = s.height ?? 1024;
  const fpsValue = String(s.fps ?? 12);
  if (![...$("set-fps").options].some((opt) => opt.value === fpsValue)) {
    const extra = document.createElement("option");
    extra.value = fpsValue;
    extra.textContent = fpsValue;
    $("set-fps").appendChild(extra);
  }
  $("set-fps").value = fpsValue;
  $("set-duration-mode").value = s.durationMode || "auto";
  $("set-duration").value = s.duration ?? 2;
  $("set-thumbs").checked = s.exportThumbnails !== false;
  $("set-paired-audio").checked = s.exportPairedAudio !== false;
  $("set-concurrency").value = s.concurrency ?? 2;
  $("set-output").value = s.outputDir || "";
  $("set-standard").value = s.metadataStandard || "xls24d";
  $("set-baseuri").value = s.baseUri || "";
  $("ipfs-old").value = s.baseUri || "";
  const key = `${s.width}x${s.height}`;
  $("set-res").value = ["512x512", "1024x1024", "1080x1080"].includes(key) ? key : "custom";
  updateStandardLabel();
  updateAudioGuidance();
}

function updateStandardLabel() {
  const map = { xls24d: "XRPL XLS-24d", opensea: "OpenSea / ERC-721", metaplex: "Solana / Metaplex" };
  $("meta-standard-label").textContent = map[state.project.settings.metadataStandard] || "Metadata";
}

function hasAudioLayers() {
  return (state.project.layers || []).some((l) => l.kind === "audio" && (l.traits || []).length);
}

function updateAudioGuidance() {
  const format = state.project.settings.format;
  const silent = format === "png" || format === "jpg" || format === "gif";
  const box = $("audio-guidance");
  if (silent && hasAudioLayers()) {
    box.classList.remove("hidden");
    box.innerHTML = `Audio layers are present while exporting a silent <strong>${format.toUpperCase()}</strong> format. Switch to MP4/MOV to mux sound into the video, or keep paired <code>audio/</code> files plus <code>animation_url</code> / <code>audio</code> metadata references.`;
  } else {
    box.classList.add("hidden");
  }
}

async function refreshComboWarning() {
  const stats = await api("/api/stats", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ project: state.project }),
  });
  const supply = Number(state.project.settings.supply) || 0;
  const box = $("combo-warning");
  if (!stats.maxUnique) {
    box.textContent = "Add at least one visible layer with traits to estimate unique combinations.";
    return;
  }
  const max = stats.overflow ? "more than 1e15" : Math.floor(stats.maxUnique).toLocaleString();
  if (supply > stats.maxUnique && !stats.overflow) {
    box.textContent = `Warning: supply ${supply} exceeds the estimated ${max} unique combinations. ${stats.note || ""}`;
  } else {
    box.textContent = `Estimated unique combinations: ${max}. ${stats.note || ""}`;
  }
}

function renderLayers() {
  const root = $("layer-list");
  root.innerHTML = "";
  (state.project.layers || []).forEach((layer, index) => {
    const card = document.createElement("article");
    card.className = "layer-card";
    card.draggable = true;
    card.dataset.index = String(index);
    card.innerHTML = `
      <div class="layer-top">
        <button class="icon-btn vis" title="Toggle visibility"><i data-lucide="${layer.visible === false ? "eye-off" : "eye"}"></i></button>
        <input type="text" value="${escapeAttr(layer.name)}" />
        <button class="icon-btn del" title="Delete layer"><i data-lucide="trash-2"></i></button>
      </div>
      <label class="check"><input type="checkbox" class="none-toggle" ${layer.allowNone ? "checked" : ""}/> Allow None / Empty</label>
      <label>None weight <input type="range" min="0" max="100" class="none-weight" value="${layer.noneWeight || 0}" ${layer.allowNone ? "" : "disabled"} /></label>
      <div class="row muted">None chance <span class="pct">${percent(layer, layer.allowNone ? layer.noneWeight : 0)}</span></div>
      ${layer.kind === "audio" ? `
        <label>Layer volume <input type="range" min="0" max="1.5" step="0.05" class="layer-vol" value="${layer.volume ?? 1}" /></label>
        <div class="grid-2">
          <label>Fade in <input type="number" min="0" step="0.05" class="fade-in" value="${layer.fadeIn || 0}" /></label>
          <label>Fade out <input type="number" min="0" step="0.05" class="fade-out" value="${layer.fadeOut || 0}" /></label>
        </div>` : ""}
      <div class="dropzone">Drop ${layer.kind === "audio" ? "MP3 / WAV" : "PNG, JPG, WEBP, GIF, MOV, MP4"} here or click to browse</div>
      <div class="traits"></div>
    `;
    const traitsRoot = card.querySelector(".traits");
    (layer.traits || []).forEach((trait) => {
      const t = document.createElement("div");
      t.className = "trait-card";
      t.innerHTML = `
        <img src="${trait.thumb || ""}" alt="${escapeAttr(trait.name)}" />
        <div class="trait-meta">
          <input type="text" class="trait-name" value="${escapeAttr(trait.name)}" />
          <div class="row">
            <input type="range" min="0" max="100" class="trait-weight" value="${trait.weight ?? 10}" />
            <span class="pct">${percent(layer, trait.weight)}</span>
            <button class="icon-btn trait-del" title="Remove trait"><i data-lucide="x"></i></button>
          </div>
        </div>
      `;
      t.querySelector(".trait-name").addEventListener("change", async (e) => {
        trait.name = e.target.value;
        await persist();
        renderPicker();
      });
      t.querySelector(".trait-weight").addEventListener("input", async (e) => {
        trait.weight = Number(e.target.value);
        t.querySelector(".pct").textContent = percent(layer, trait.weight);
        await persist();
      });
      t.querySelector(".trait-del").addEventListener("click", async () => {
        layer.traits = layer.traits.filter((x) => x.id !== trait.id);
        await persist();
        renderAll();
      });
      traitsRoot.appendChild(t);
    });

    card.querySelector(".layer-top input").addEventListener("change", async (e) => {
      layer.name = e.target.value;
      await persist();
      renderPicker();
    });
    card.querySelector(".vis").addEventListener("click", async () => {
      layer.visible = layer.visible === false;
      await persist();
      renderAll();
    });
    card.querySelector(".del").addEventListener("click", async () => {
      state.project.layers = state.project.layers.filter((l) => l.id !== layer.id);
      await persist();
      renderAll();
    });
    card.querySelector(".none-toggle").addEventListener("change", async (e) => {
      layer.allowNone = e.target.checked;
      await persist();
      renderAll();
    });
    card.querySelector(".none-weight").addEventListener("input", async (e) => {
      layer.noneWeight = Number(e.target.value);
      await persist();
      renderLayers();
    });
    const vol = card.querySelector(".layer-vol");
    if (vol) {
      vol.addEventListener("input", async (e) => {
        layer.volume = Number(e.target.value);
        (layer.traits || []).forEach((tr) => {
          tr.volume = layer.volume;
        });
        await persist();
      });
    }
    const fadeIn = card.querySelector(".fade-in");
    const fadeOut = card.querySelector(".fade-out");
    if (fadeIn) fadeIn.addEventListener("change", async (e) => { layer.fadeIn = Number(e.target.value); await persist(); });
    if (fadeOut) fadeOut.addEventListener("change", async (e) => { layer.fadeOut = Number(e.target.value); await persist(); });

    const dz = card.querySelector(".dropzone");
    dz.addEventListener("click", () => {
      state.pendingLayerId = layer.id;
      const input = $("trait-file");
      input.accept = layer.kind === "audio" ? ".mp3,.wav,audio/*" : ".png,.jpg,.jpeg,.webp,.gif,.mov,.mp4,.webm,image/*,video/*";
      input.click();
    });
    dz.addEventListener("dragover", (e) => {
      e.preventDefault();
      dz.classList.add("active");
    });
    dz.addEventListener("dragleave", () => dz.classList.remove("active"));
    dz.addEventListener("drop", async (e) => {
      e.preventDefault();
      dz.classList.remove("active");
      await uploadFiles(layer, e.dataTransfer.files);
    });

    card.addEventListener("dragstart", (e) => {
      e.dataTransfer.setData("text/plain", String(index));
    });
    card.addEventListener("dragover", (e) => {
      e.preventDefault();
      card.classList.add("drag-over");
    });
    card.addEventListener("dragleave", () => card.classList.remove("drag-over"));
    card.addEventListener("drop", async (e) => {
      e.preventDefault();
      card.classList.remove("drag-over");
      const from = Number(e.dataTransfer.getData("text/plain"));
      const to = index;
      if (Number.isNaN(from) || from === to) return;
      const [moved] = state.project.layers.splice(from, 1);
      state.project.layers.splice(to, 0, moved);
      await persist();
      renderAll();
    });

    root.appendChild(card);
  });
  icons();
}

function renderRules() {
  const root = $("rule-list");
  root.innerHTML = "";
  const lookup = traitLookup();
  (state.project.rules || []).forEach((rule) => {
    const a = lookup.get(rule.traitA);
    const b = lookup.get(rule.traitB);
    const card = document.createElement("div");
    card.className = "rule-card";
    card.innerHTML = `<div>${rule.type === "require" ? "Only pair" : "Never pair"} <strong>${escapeHtml(a?.label || rule.traitA)}</strong> with <strong>${escapeHtml(b?.label || rule.traitB)}</strong></div>
      <button class="text-btn">Remove</button>`;
    card.querySelector("button").addEventListener("click", async () => {
      state.project.rules = state.project.rules.filter((r) => r.id !== rule.id);
      await persist();
      renderRules();
    });
    root.appendChild(card);
  });
}

function renderOnes() {
  const root = $("one-list");
  root.innerHTML = "";
  (state.project.oneOfOnes || []).forEach((item) => {
    const card = document.createElement("div");
    card.className = "one-card trait-card";
    card.innerHTML = `
      <img src="${item.thumb || ""}" alt="" />
      <div class="trait-meta">
        <input type="text" value="${escapeAttr(item.name)}" />
        <label>Pinned token ID (optional)<input type="number" class="pin" value="${item.pinnedId ?? ""}" placeholder="Random" /></label>
        <button class="text-btn">Remove</button>
      </div>
    `;
    card.querySelector("input[type=text]").addEventListener("change", async (e) => {
      item.name = e.target.value;
      await persist();
    });
    card.querySelector(".pin").addEventListener("change", async (e) => {
      item.pinnedId = e.target.value === "" ? null : Number(e.target.value);
      await persist();
    });
    card.querySelector(".text-btn").addEventListener("click", async () => {
      state.project.oneOfOnes = state.project.oneOfOnes.filter((x) => x.id !== item.id);
      await persist();
      renderOnes();
    });
    root.appendChild(card);
  });
}

function traitLookup() {
  const map = new Map();
  for (const layer of state.project.layers || []) {
    for (const trait of layer.traits || []) {
      map.set(trait.id, { label: `${layer.name} / ${trait.name}`, trait, layer });
    }
  }
  return map;
}

function renderPicker() {
  const root = $("trait-picker");
  root.innerHTML = "";
  for (const layer of state.project.layers || []) {
    const wrap = document.createElement("label");
    wrap.textContent = layer.name;
    const select = document.createElement("select");
    if (layer.allowNone) {
      const opt = document.createElement("option");
      opt.value = "none";
      opt.textContent = "None";
      select.appendChild(opt);
    }
    for (const trait of layer.traits || []) {
      const opt = document.createElement("option");
      opt.value = trait.id;
      opt.textContent = trait.name;
      select.appendChild(opt);
    }
    select.value = state.selection[layer.id] || (layer.allowNone ? "none" : layer.traits?.[0]?.id || "");
    select.addEventListener("change", async () => {
      state.selection[layer.id] = select.value;
      await renderPreview();
    });
    wrap.appendChild(select);
    root.appendChild(wrap);
  }
}

function renderAll() {
  renderLayers();
  renderRules();
  renderOnes();
  renderPicker();
  writeSettingsToForm();
  refreshComboWarning();
  updateAudioGuidance();
  icons();
}

async function uploadFiles(layer, fileList) {
  const files = [...fileList];
  if (!files.length) return;
  const body = new FormData();
  body.append("kind", layer.kind === "audio" ? "audio" : "visual");
  files.forEach((file) => body.append("files", file));
  const result = await api("/api/upload", { method: "POST", body });
  layer.traits = [...(layer.traits || []), ...result.assets];
  await persist();
  renderAll();
}

async function renderPreview() {
  if (!(state.project.layers || []).some((l) => (l.traits || []).length)) return;
  toast("Rendering preview…");
  const rolled = await api("/api/preview", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ project: state.project, selection: state.selection }),
  });
  state.preview = rolled;
  const img = $("preview-image");
  img.src = `${rolled.imageUrl}?t=${Date.now()}`;
  img.classList.add("show");
  $("preview-empty").classList.add("hidden");
  $("dna-hash").textContent = rolled.shortDna || "preview";
  $("rarity-score").textContent = rolled.rarity?.score ? rolled.rarity.score.toFixed(2) : "—";
  $("metadata-preview").textContent = JSON.stringify(rolled.metadata, null, 2);
  const audio = $("preview-audio");
  if (rolled.audioUrl) {
    audio.src = rolled.audioUrl;
    audio.muted = state.muted;
    if (state.playing) audio.play().catch(() => {});
  } else {
    audio.removeAttribute("src");
  }
  toast("Preview ready");
}

async function rollPreview() {
  const rolled = await api("/api/roll", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ project: state.project }),
  });
  state.selection = rolled.selection;
  renderPicker();
  await renderPreview();
  $("dna-hash").textContent = (rolled.dnaHash || "").slice(0, 16);
}

function addLayer(kind) {
  state.project.layers.push({
    id: `layer_${uid()}`,
    name: kind === "audio" ? "Audio" : `Layer ${state.project.layers.length + 1}`,
    kind,
    visible: true,
    allowNone: kind === "audio",
    noneWeight: kind === "audio" ? 10 : 0,
    volume: 1,
    fadeIn: 0,
    fadeOut: 0,
    traits: [],
  });
}

async function openFolderBrowser(startPath) {
  $("folder-modal").classList.remove("hidden");
  try {
    await loadFolder(startPath || state.project.settings.outputDir || state.machine?.defaultOutput);
  } catch (err) {
    await loadFolder(state.machine?.presets?.home || "");
    toast(err.message);
  }
}

async function loadFolder(target) {
  const data = await api(`/api/fs/list?path=${encodeURIComponent(target || "")}`);
  state.folderPath = data.path;
  $("folder-path").value = data.path;
  const presets = $("folder-presets");
  presets.innerHTML = "";
  const items = [
    ["Home", data.presets.home],
    ["Desktop", data.presets.desktop],
    ["Documents", data.presets.documents],
    ["Downloads", data.presets.downloads],
    ...(data.roots || []).map((r) => [r.name, r.path]),
  ];
  items.forEach(([label, p]) => {
    const btn = document.createElement("button");
    btn.className = "chip";
    btn.textContent = label;
    btn.addEventListener("click", () => loadFolder(p));
    presets.appendChild(btn);
  });
  const list = $("folder-list");
  list.innerHTML = "";
  data.folders.forEach((folder) => {
    const row = document.createElement("div");
    row.className = "folder-item";
    row.innerHTML = `<i data-lucide="folder"></i><span>${escapeHtml(folder.name)}</span>`;
    row.addEventListener("click", () => loadFolder(folder.path));
    list.appendChild(row);
  });
  icons();
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
function escapeAttr(value) {
  return escapeHtml(value).replaceAll('"', "&quot;");
}

function bindSettings() {
  const ids = [
    "set-collection", "set-pattern", "set-description", "set-supply", "set-start", "set-seed",
    "set-unique", "set-symbol", "set-family", "set-format", "set-jpg", "set-mov", "set-dither",
    "set-width", "set-height", "set-fps", "set-duration-mode", "set-duration", "set-thumbs",
    "set-paired-audio", "set-concurrency", "set-output", "set-standard", "set-baseuri",
  ];
  ids.forEach((id) => {
    $(id).addEventListener("change", async () => {
      readSettingsFromForm();
      await persist();
      updateStandardLabel();
      updateAudioGuidance();
      refreshComboWarning();
      if (["set-standard", "set-baseuri", "set-format", "set-thumbs"].includes(id) && Object.keys(state.selection).length) {
        renderPreview();
      }
    });
  });
  $("set-res").addEventListener("change", async () => {
    const value = $("set-res").value;
    if (value !== "custom") {
      const [w, h] = value.split("x").map(Number);
      $("set-width").value = w;
      $("set-height").value = h;
    }
    readSettingsFromForm();
    await persist();
  });
  document.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
      document.querySelectorAll(".tab-page").forEach((p) => p.classList.remove("active"));
      tab.classList.add("active");
      $(`tab-${tab.dataset.tab}`).classList.add("active");
    });
  });
  document.querySelectorAll("[data-preset]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const key = btn.dataset.preset;
      const presets = state.machine?.presets || {};
      $("set-output").value = presets[key] || "";
      readSettingsFromForm();
      await persist();
    });
  });
}

function connectEvents() {
  const source = new EventSource("/api/generate/events");
  source.onmessage = (event) => {
    const job = JSON.parse(event.data);
    const pct = job.total ? Math.round((job.completed / job.total) * 100) : 0;
    $("progress-fill").style.width = `${pct}%`;
    $("progress-speed").textContent = `${(job.itemsPerSec || 0).toFixed(2)} items/sec`;
    $("progress-eta").textContent = job.etaSec != null ? `ETA ${Math.ceil(job.etaSec)}s` : "ETA —";
    const running = job.status === "running";
    $("btn-pause").disabled = !running;
    $("btn-cancel").disabled = !running;
    $("btn-pause").textContent = job.paused ? "Resume" : "Pause";
    if (running) {
      $("progress-label").textContent = job.paused
        ? `Paused at ${job.completed}/${job.total}`
        : `Rendering ${job.completed}/${job.total}${job.currentId != null ? ` · #${job.currentId}` : ""}`;
    } else if (job.status === "done") {
      $("progress-label").textContent = `Done · ${job.completed} items`;
    } else if (job.status === "cancelled") {
      $("progress-label").textContent = "Cancelled";
    } else if (job.status === "error") {
      $("progress-label").textContent = job.error || "Generation failed";
    } else if (job.status === "idle") {
      $("progress-speed").textContent = "0.00 items/sec";
      $("progress-eta").textContent = "ETA —";
    }
    if (job.currentPreview) {
      const img = $("job-preview");
      img.src = job.currentPreview.includes("?")
        ? `${job.currentPreview}&t=${Date.now()}`
        : `${job.currentPreview}?t=${Date.now()}`;
      img.classList.add("show");
    }
  };
}

async function init() {
  icons();
  state.machine = await api("/api/fs/machine");
  state.project = await api("/api/project");
  if (!state.project.settings.outputDir) state.project.settings.outputDir = state.machine.defaultOutput;
  writeSettingsToForm();
  renderAll();
  bindSettings();
  connectEvents();

  $("btn-demo").addEventListener("click", async () => {
    toast("Loading demo pack…");
    state.project = await api("/api/demo", { method: "POST" });
    state.selection = {};
    renderAll();
    await rollPreview();
  });
  $("btn-add-visual").addEventListener("click", async () => {
    addLayer("visual");
    await persist();
    renderAll();
  });
  $("btn-add-audio").addEventListener("click", async () => {
    addLayer("audio");
    await persist();
    renderAll();
  });
  $("btn-roll").addEventListener("click", rollPreview);
  $("btn-play").addEventListener("click", () => {
    state.playing = !state.playing;
    const audio = $("preview-audio");
    if (state.playing) audio.play().catch(() => {});
    else audio.pause();
  });
  $("btn-mute").addEventListener("click", () => {
    state.muted = !state.muted;
    $("preview-audio").muted = state.muted;
  });
  $("trait-file").addEventListener("change", async (e) => {
    const layer = state.project.layers.find((l) => l.id === state.pendingLayerId);
    if (layer) await uploadFiles(layer, e.target.files);
    e.target.value = "";
  });
  $("btn-add-rule").addEventListener("click", () => {
    const lookup = [...traitLookup().entries()];
    const fill = (id) => {
      const sel = $(id);
      sel.innerHTML = lookup.map(([tid, info]) => `<option value="${tid}">${escapeHtml(info.label)}</option>`).join("");
    };
    fill("rule-a");
    fill("rule-b");
    $("rule-modal").classList.remove("hidden");
  });
  $("rule-close").addEventListener("click", () => $("rule-modal").classList.add("hidden"));
  $("rule-save").addEventListener("click", async () => {
    state.project.rules.push({
      id: `rule_${uid()}`,
      type: $("rule-type").value,
      traitA: $("rule-a").value,
      traitB: $("rule-b").value,
    });
    $("rule-modal").classList.add("hidden");
    await persist();
    renderRules();
    refreshComboWarning();
  });
  $("btn-add-one").addEventListener("click", () => $("one-file").click());
  $("one-file").addEventListener("change", async (e) => {
    const body = new FormData();
    body.append("kind", "visual");
    [...e.target.files].forEach((file) => body.append("files", file));
    const result = await api("/api/upload", { method: "POST", body });
    for (const asset of result.assets) {
      state.project.oneOfOnes.push({
        id: asset.id,
        name: asset.name,
        path: asset.path,
        url: asset.url,
        thumb: asset.thumb,
        pinnedId: null,
      });
    }
    await persist();
    renderOnes();
    e.target.value = "";
  });
  $("btn-browse").addEventListener("click", () => openFolderBrowser());
  $("folder-close").addEventListener("click", () => $("folder-modal").classList.add("hidden"));
  $("folder-up").addEventListener("click", async () => {
    const data = await api(`/api/fs/list?path=${encodeURIComponent(state.folderPath)}`);
    if (data.parent) loadFolder(data.parent);
  });
  $("folder-choose").addEventListener("click", async () => {
    $("set-output").value = $("folder-path").value;
    readSettingsFromForm();
    await persist();
    $("folder-modal").classList.add("hidden");
  });
  $("folder-new").addEventListener("click", async () => {
    const name = prompt("New folder name");
    if (!name) return;
    const created = await api("/api/fs/mkdir", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: `${state.folderPath}/${name}` }),
    });
    loadFolder(created.path);
  });
  $("btn-open-output").addEventListener("click", async () => {
    await api("/api/fs/open", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: state.project.settings.outputDir }),
    });
  });
  $("btn-save").addEventListener("click", async () => {
    readSettingsFromForm();
    const result = await api("/api/project/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ project: state.project, path: `${state.project.settings.outputDir}/project.layerforge.json` }),
    });
    toast(`Saved ${result.path}`);
  });
  $("btn-load").addEventListener("click", () => $("project-file").click());
  $("project-file").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const text = await file.text();
    const json = JSON.parse(text);
    state.project = await api("/api/project", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(json),
    });
    renderAll();
    e.target.value = "";
  });
  $("btn-ipfs").addEventListener("click", async () => {
    const result = await api("/api/ipfs/update", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        outputDir: state.project.settings.outputDir,
        oldBase: $("ipfs-old").value,
        newBase: $("ipfs-new").value,
      }),
    });
    toast(`Updated ${result.updated} metadata files`);
  });
  $("btn-generate").addEventListener("click", async () => {
    readSettingsFromForm();
    await persist();
    await api("/api/generate/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ project: state.project }),
    });
  });
  $("btn-pause").addEventListener("click", async () => {
    const status = await api("/api/generate/status");
    await api(status.paused ? "/api/generate/resume" : "/api/generate/pause", { method: "POST" });
  });
  $("btn-cancel").addEventListener("click", async () => {
    await api("/api/generate/cancel", { method: "POST" });
  });
}

init().catch((err) => {
  console.error(err);
  toast(err.message);
});
