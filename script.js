const stamps = [
  {
    id: "verdict-true",
    name: "真的",
    src: "./assets/verdict-true.png?v=20261208-3",
  },
  {
    id: "verdict-false",
    name: "假的",
    src: "./assets/verdict-false.png?v=20261208-3",
  },
  {
    id: "verdict-misleading",
    name: "誤解",
    src: "./assets/verdict-misleading.png?v=20261208-3",
  },
  {
    id: "wrong",
    name: "Wrong",
    src: "https://ik.imagekit.io/mygopen/stamp/wrong.png?updatedAt=1780969422997",
  },
  {
    id: "thief",
    name: "Thief",
    src: "https://ik.imagekit.io/mygopen/stamp/thief.png?updatedAt=1780969422927",
  },
  {
    id: "pass",
    name: "Pass",
    src: "https://ik.imagekit.io/mygopen/stamp/pass.png?updatedAt=1780969422881",
  },
  {
    id: "careful",
    name: "Careful",
    src: "https://ik.imagekit.io/mygopen/stamp/careful.png?updatedAt=1780969422753",
  },
  {
    id: "care",
    name: "Care",
    src: "https://ik.imagekit.io/mygopen/stamp/care.png?updatedAt=1780969422657",
  },
];

const elements = {
  fileInput: document.querySelector("#fileInput"),
  addFileInput: document.querySelector("#addFileInput"),
  redFrameFileInput: document.querySelector("#redFrameFileInput"),
  addImages: document.querySelector("#addImages"),
  fileName: document.querySelector("#fileName"),
  dropZone: document.querySelector("#dropZone"),
  uploadTriggers: document.querySelectorAll("[data-upload-trigger]"),
  stampGrid: document.querySelector("#stampGrid"),
  scaleInput: document.querySelector("#scaleInput"),
  scaleValue: document.querySelector("#scaleValue"),
  opacityInput: document.querySelector("#opacityInput"),
  opacityValue: document.querySelector("#opacityValue"),
  stampPosition: document.querySelector("#stampPosition"),
  stampOffsets: document.querySelector("#stampOffsets"),
  stampOffsetX: document.querySelector("#stampOffsetX"),
  stampOffsetY: document.querySelector("#stampOffsetY"),
  stampOffsetXValue: document.querySelector("#stampOffsetXValue"),
  stampOffsetYValue: document.querySelector("#stampOffsetYValue"),
  downloadButton: document.querySelector("#downloadButton"),
  emptyState: document.querySelector("#emptyState"),
  previewEditor: document.querySelector("#previewEditor"),
  canvasFrame: document.querySelector("#canvasFrame"),
  canvas: document.querySelector("#resultCanvas"),
  statusText: document.querySelector("#statusText"),
  mergeControls: document.querySelector("#mergeControls"),
  mergeDirections: document.querySelectorAll('[name="mergeDirection"]'),
  mergeList: document.querySelector("#mergeList"),
  mergeSize: document.querySelector("#mergeSize"),
  redFrameShortcut: document.querySelector("#redFrameShortcut"),
  redFrameToggle: document.querySelector("#redFrameToggle"),
  previewUndo: document.querySelector("#previewUndo"),
  clearRedFrames: document.querySelector("#clearRedFrames"),
};

["brightnessInput", "brightnessValue", "resetBrightness", "mosaicToggle", "mosaicSize", "mosaicSizeValue", "undoEdit", "clearMosaic", "regionCount", "selectionBox", "regionSelect", "deselectRegion", "mosaicSizeLabel"].forEach((id) => {
  elements[id] = document.getElementById(id);
});
const baseCanvas = document.createElement("canvas");
const baseCtx = baseCanvas.getContext("2d");
let baseDirty = true;
let selection = null;
let fileRequestId = 0;
const history = [];
let pendingEdit = null;
const ctx = elements.canvas.getContext("2d");
const stampCache = new Map();
const stampAngle = -15;
const maxMergeSide = 4096;
const maxMergeImages = 20;
const mergeBorder = 2;
const redFrameColor = getComputedStyle(elements.canvas).getPropertyValue("--annotation-red").trim() || "#e51e2a";

const state = {
  baseImage: null,
  sourceImages: [],
  mergeDirection: "horizontal",
  brightness: 100,
  mosaicSize: 20,
  regions: [],
  selectedRegion: -1,
  drawMode: null,
  redFrames: [],
  baseFileName: "stamped-image",
  selectedStamp: null,
  selectedStampArtwork: null,
  stampPosition: "center",
  stampOffsetX: 0,
  stampOffsetY: 0,
  scale: Number(elements.scaleInput.value),
  opacity: Number(elements.opacityInput.value),
};

let stampRequestId = 0;

function init() {
  bindBaseEdits();
  renderStampOptions();
  bindEvents();
  refreshIcons();
}

function bindEvents() {
  elements.uploadTriggers.forEach((button) => {
    button.addEventListener("click", () => elements.fileInput.click());
  });

  for (const input of [elements.fileInput, elements.addFileInput]) {
    input.addEventListener("change", () => {
      handleFiles(input.files, input === elements.addFileInput);
      input.value = "";
    });
  }
  elements.redFrameShortcut.addEventListener("click", () => {
    if (state.baseImage) openRedFrameTool();
    else elements.redFrameFileInput.click();
  });
  elements.redFrameFileInput.addEventListener("change", async () => {
    const upload = handleFiles(elements.redFrameFileInput.files);
    elements.redFrameFileInput.value = "";
    if (await upload) openRedFrameTool();
  });
  elements.addImages.addEventListener("click", () => elements.addFileInput.click());
  elements.mergeDirections.forEach((input) => {
    input.addEventListener("change", () => {
      applyImages(state.sourceImages, input.value);
      syncMergeControls();
    });
  });
  elements.mergeList.addEventListener("click", editImageOrder);
  elements.stampGrid.addEventListener("click", (event) => {
    const button = event.target.closest(".stamp-option");
    if (!button) return;
    selectStamp(button.dataset.stampId);
  });

  elements.scaleInput.addEventListener("input", () => {
    state.scale = Number(elements.scaleInput.value);
    elements.scaleValue.textContent = `${state.scale}%`;
    drawComposite();
  });

  elements.opacityInput.addEventListener("input", () => {
    state.opacity = Number(elements.opacityInput.value);
    elements.opacityValue.textContent = `${state.opacity}%`;
    drawComposite();
  });

  elements.stampPosition.addEventListener("change", () => {
    state.stampPosition = elements.stampPosition.value;
    drawComposite();
  });
  for (const axis of ["stampOffsetX", "stampOffsetY"]) {
    elements[axis].addEventListener("input", () => {
      state[axis] = Number(elements[axis].value);
      drawComposite();
    });
  }

  elements.downloadButton.addEventListener("click", downloadComposite);

  ["dragenter", "dragover"].forEach((eventName) => {
    elements.dropZone.addEventListener(eventName, (event) => {
      event.preventDefault();
      elements.dropZone.classList.add("is-dragover");
    });
  });

  ["dragleave", "drop"].forEach((eventName) => {
    elements.dropZone.addEventListener(eventName, (event) => {
      event.preventDefault();
      elements.dropZone.classList.remove("is-dragover");
    });
  });

  elements.dropZone.addEventListener("drop", (event) => {
    handleFiles(event.dataTransfer.files);
  });
}

function renderStampOptions() {
  const fragment = document.createDocumentFragment();
  elements.stampGrid.style.setProperty("--stamp-angle", `${stampAngle}deg`);

  const options = [{ id: "none", name: "無印章" }, ...stamps];
  options.forEach((stamp) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "stamp-option";
    button.dataset.stampId = stamp.id;
    button.classList.toggle("stamp-option--none", !stamp.src);
    const art = stamp.src
      ? `<img src="${stamp.src}" alt="" crossorigin="anonymous" decoding="async" />`
      : '<i data-lucide="image"></i>';
    button.innerHTML = `
      <span class="stamp-art" aria-hidden="true">${art}</span>
      <span class="stamp-name">${stamp.name}</span>
    `;
    fragment.append(button);
  });

  elements.stampGrid.replaceChildren(fragment);
  updateStampSelection();
}

function setStampSelection(stamp) {
  stampRequestId += 1;
  state.selectedStamp = stamp;
  state.selectedStampArtwork = null;
  updateStampSelection();
}

async function selectStamp(stampId) {
  const stamp = stamps.find((item) => item.id === stampId) ?? null;
  setStampSelection(stamp);
  const requestId = stampRequestId;
  refreshStatus();
  drawComposite();
  updateDownloadState();
  if (!stamp) return;

  try {
    const artwork = await loadStamp(stamp);
    if (requestId !== stampRequestId) return;
    state.selectedStampArtwork = artwork;
    drawComposite();
    updateDownloadState();
  } catch (error) {
    if (requestId !== stampRequestId) return;
    state.selectedStampArtwork = null;
    drawComposite();
    updateDownloadState();
    setStatus("印章載入失敗，請重試或選擇無印章");
    console.error(error);
  }
}

function updateStampSelection() {
  const selectedId = state.selectedStamp?.id ?? "none";
  elements.stampGrid.querySelectorAll(".stamp-option").forEach((button) => {
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.stampId === selectedId),
    );
  });
  elements.scaleInput.disabled = !state.selectedStamp;
  elements.opacityInput.disabled = !state.selectedStamp;
  syncStampPosition();
}

function syncStampPosition(spaceX = 0, spaceY = 0) {
  const manual = state.stampPosition === "manual";
  elements.stampPosition.value = state.stampPosition;
  elements.stampPosition.disabled = !state.selectedStamp;
  elements.stampOffsets.hidden = !state.selectedStamp || !manual;
  for (const [axis, space, negative, positive] of [
    ["stampOffsetX", spaceX, "左", "右"],
    ["stampOffsetY", spaceY, "上", "下"],
  ]) {
    const input = elements[axis];
    const value = state[axis];
    input.value = value;
    input.disabled = !state.selectedStamp || !manual || space < 0.01;
    const label = input.disabled ? "置中" : value === 0
      ? "置中"
      : `${value < 0 ? negative : positive} ${Math.abs(value)}%`;
    elements[`${axis}Value`].textContent = label;
    input.setAttribute("aria-valuetext", label);
  }
}

function loadStamp(stamp) {
  if (stampCache.has(stamp.id)) {
    return Promise.resolve(stampCache.get(stamp.id));
  }

  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.decoding = "async";
    image.onload = () => {
      try {
        const artwork = prepareStampArtwork(image);
        stampCache.set(stamp.id, artwork);
        resolve(artwork);
      } catch (error) {
        reject(error);
      }
    };
    image.onerror = () => reject(new Error(`Could not load ${stamp.name}`));
    image.src = stamp.src;
  });
}

function prepareStampArtwork(image) {
  const { naturalWidth, naturalHeight } = image;
  const angle = stampAngle * Math.PI / 180;
  const cosine = Math.cos(angle);
  const sine = Math.abs(Math.sin(angle));
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(naturalWidth * cosine + naturalHeight * sine);
  canvas.height = Math.ceil(naturalWidth * sine + naturalHeight * cosine);
  const { width, height } = canvas;
  const stampCtx = canvas.getContext("2d");
  stampCtx.translate(width / 2, height / 2);
  stampCtx.rotate(angle);
  stampCtx.drawImage(image, -naturalWidth / 2, -naturalHeight / 2);
  const { data } = stampCtx.getImageData(0, 0, width, height);
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;

  // Fit the rotated artwork's visible pixels so a 100% stamp reaches the edge.
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] === 0) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  }

  if (right < 0) return { image: canvas, x: 0, y: 0, width, height };
  return { image: canvas, x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}

function readImage(file) {
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  return image.decode().then(() => ({
    image,
    name: file.name,
    width: image.naturalWidth,
    height: image.naturalHeight,
  })).finally(() => URL.revokeObjectURL(url));
}

async function handleFiles(files, append = false) {
  const batch = Array.from(files);
  if (!batch.length) return;
  const requestId = ++fileRequestId;
  if (batch.length + (append ? state.sourceImages.length : 0) > maxMergeImages) {
    setStatus(`最多可合併 ${maxMergeImages} 張圖片`);
    return;
  }
  if (batch.some((file) => file.type && !file.type.startsWith("image/"))) {
    setStatus("請選擇圖片檔");
    return;
  }

  try {
    const images = await Promise.all(batch.map(readImage));
    if (requestId !== fileRequestId) return;
    const previous = append ? state.sourceImages : [];
    const replacing = !append && Boolean(state.baseImage);
    if (applyImages([...previous, ...images], state.mergeDirection, replacing)) {
      syncMergeControls();
      return true;
    }
  } catch {
    if (requestId === fileRequestId) setStatus("有圖片無法開啟，請選擇可讀取的圖片檔");
  }
}

function joinImages(images, direction) {
  const horizontal = direction === "horizontal";
  const cross = horizontal ? "height" : "width";
  const along = horizontal ? "width" : "height";
  const shared = Math.min(...images.map((image) => image[cross]));
  const lengths = images.map((image) => shared * image[along] / image[cross]);
  let sizes = lengths.map((length) => Math.max(1, Math.floor(length)));
  const alongBorders = mergeBorder * (images.length + 1);
  const total = sizes.reduce((sum, size) => sum + size, 0);
  const alongLimit = maxMergeSide - alongBorders;
  // Allow one extra pixel per image when rounding very narrow images up to one pixel.
  const alongScale = total > alongLimit ? (alongLimit - images.length) / total : 1;
  const scale = Math.min(alongScale, (maxMergeSide - 2 * mergeBorder) / shared);
  const crossSize = Math.max(1, Math.floor(shared * scale));
  if (scale < 1) sizes = sizes.map((size) => Math.max(1, Math.floor(size * scale)));
  const canvas = document.createElement("canvas");
  canvas[cross] = crossSize + 2 * mergeBorder;
  canvas[along] = sizes.reduce((sum, size) => sum + size, alongBorders);
  const mergeCtx = canvas.getContext("2d");
  const separators = [];
  let offset = mergeBorder;
  images.forEach(({ image }, index) => {
    const size = sizes[index];
    if (horizontal) mergeCtx.drawImage(image, offset, mergeBorder, size, crossSize);
    else mergeCtx.drawImage(image, mergeBorder, offset, crossSize, size);
    offset += size;
    if (index < images.length - 1) separators.push(offset);
    offset += mergeBorder;
  });
  return { image: canvas, width: canvas.width, height: canvas.height, reduced: scale < 1, horizontal, separators };
}

function applyImages(images, direction, resetStamp = false) {
  const merged = images.length > 1;
  let base;
  try {
    base = merged ? joinImages(images, direction) : images[0];
  } catch {
    setStatus("無法合併這些圖片，請試用尺寸較小的圖片");
    return false;
  }

  cancelSelection();
  history.length = 0;
  pendingEdit = null;
  state.brightness = 100;
  state.regions = [];
  state.selectedRegion = -1;
  state.redFrames = [];
  state.sourceImages = images;
  state.mergeDirection = direction;
  if (resetStamp) {
    state.stampPosition = "center";
    state.stampOffsetX = 0;
    state.stampOffsetY = 0;
    setStampSelection(null);
  }
  state.baseImage = base;
  state.baseFileName = merged ? "merged-images" : getBaseFileName(base.name);
  elements.fileName.textContent = merged ? `${images.length} 張圖片` : base.name;
  elements.emptyState.hidden = true;
  elements.previewEditor.hidden = false;
  baseDirty = true;
  refreshStatus();
  drawComposite();
  updateDownloadState();
  return true;
}

function syncMergeControls() {
  const merged = state.sourceImages.length > 1;
  elements.addImages.hidden = !state.sourceImages.length;
  elements.mergeControls.hidden = !merged;
  elements.mergeDirections.forEach((input) => {
    input.checked = input.value === state.mergeDirection;
  });
  elements.mergeList.replaceChildren();
  if (!merged) return;

  const { width, height, reduced } = state.baseImage;
  elements.mergeSize.textContent = `${width} × ${height} px${reduced ? "（已縮小以便匯出）" : ""}`;
  state.sourceImages.forEach(({ name }, index) => {
    const row = document.createElement("li");
    row.dataset.index = index;
    const title = document.createElement("span");
    title.textContent = `${index + 1}. ${name}`;
    title.title = name;
    const actions = document.createElement("div");
    actions.className = "merge-order-actions";
    for (const [action, label, disabled] of [
      ["earlier", "往前", index === 0],
      ["later", "往後", index === state.sourceImages.length - 1],
      ["remove", "移除", false],
    ]) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.action = action;
      button.textContent = label;
      button.setAttribute("aria-label", `${label}：${name}（第 ${index + 1} 張）`);
      button.disabled = disabled;
      actions.append(button);
    }
    row.append(title, actions);
    elements.mergeList.append(row);
  });
}

function editImageOrder(event) {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const { action } = button.dataset;
  const index = Number(button.closest("li").dataset.index);
  const images = [...state.sourceImages];
  const [image] = images.splice(index, 1);
  let nextIndex = Math.min(index, images.length - 1);
  if (action !== "remove") {
    nextIndex = index + (action === "earlier" ? -1 : 1);
    images.splice(nextIndex, 0, image);
  }
  // If an add request is decoding, reflect the new order when it completes.
  if (!applyImages(images, state.mergeDirection)) return;
  syncMergeControls();
  const row = elements.mergeList.children[nextIndex];
  const replacement = row?.querySelector(`[data-action="${action}"]:enabled`);
  (replacement || row?.querySelector("button:enabled") || elements.addImages).focus();
}

function drawComposite() {
  if (!state.baseImage) return;
  const { width: baseWidth, height: baseHeight } = state.baseImage;
  if (baseDirty) renderBase();
  if (elements.canvas.width !== baseWidth || elements.canvas.height !== baseHeight) {
    elements.canvas.width = baseWidth;
    elements.canvas.height = baseHeight;
  }
  ctx.clearRect(0, 0, baseWidth, baseHeight);
  ctx.drawImage(baseCanvas, 0, 0);
  drawMergeBorders(state.baseImage);
  drawStamp(baseWidth, baseHeight);
  ctx.fillStyle = redFrameColor;
  const defaultThickness = Math.max(2, Math.round(Math.min(baseWidth, baseHeight) * 0.009));
  for (const { x, y, width, height } of state.redFrames) {
    const thickness = Math.min(defaultThickness, Math.floor(Math.min(width, height) / 2));
    ctx.fillRect(x, y, width, thickness);
    ctx.fillRect(x, y + height - thickness, width, thickness);
    ctx.fillRect(x, y + thickness, thickness, height - 2 * thickness);
    ctx.fillRect(x + width - thickness, y + thickness, thickness, height - 2 * thickness);
  }
}

function drawMergeBorders({ width, height, horizontal, separators }) {
  if (!separators) return;
  ctx.fillStyle = "#CCCCCC";
  ctx.fillRect(0, 0, width, mergeBorder);
  ctx.fillRect(0, height - mergeBorder, width, mergeBorder);
  ctx.fillRect(0, 0, mergeBorder, height);
  ctx.fillRect(width - mergeBorder, 0, mergeBorder, height);
  for (const offset of separators) {
    if (horizontal) ctx.fillRect(offset, 0, mergeBorder, height);
    else ctx.fillRect(0, offset, width, mergeBorder);
  }
}

function drawStamp(baseWidth, baseHeight) {
  const artwork = state.selectedStampArtwork;
  if (!artwork) {
    syncStampPosition();
    return;
  }

  const fit = Math.min(baseWidth / artwork.width, baseHeight / artwork.height);
  const scale = fit * (state.scale / 100);
  const width = artwork.width * scale;
  const height = artwork.height * scale;
  const spaceX = Math.max(0, baseWidth - width);
  const spaceY = Math.max(0, baseHeight - height);
  const manual = state.stampPosition === "manual";
  const x = spaceX * (manual ? (state.stampOffsetX + 100) / 200 : 0.5);
  const y = spaceY * (manual ? (state.stampOffsetY + 100) / 200 : 0.5);
  syncStampPosition(spaceX, spaceY);
  ctx.save();
  ctx.globalAlpha = state.opacity / 100;
  ctx.drawImage(
    artwork.image,
    artwork.x,
    artwork.y,
    artwork.width,
    artwork.height,
    x,
    y,
    width,
    height,
  );
  ctx.restore();
}

function downloadComposite() {
  if (elements.downloadButton.disabled) return;
  const fileName = state.selectedStamp ? `${state.baseFileName}-stamped.png` : `${state.baseFileName}.png`;

  cancelSelection();
  drawComposite();
  try {
    elements.canvas.toBlob((blob) => {
      if (!blob) {
        setStatus("下載失敗");
        return;
      }

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, "image/png");
  } catch (error) {
    setStatus("下載失敗");
    console.error(error);
  }
}

function updateDownloadState() {
  syncBaseControls();
  elements.downloadButton.disabled = !state.baseImage || Boolean(state.selectedStamp && !state.selectedStampArtwork);
}

function setStatus(message) {
  elements.statusText.textContent = message;
}

function refreshStatus() {
  if (!state.baseImage) {
    setStatus("尚未上傳圖片");
    return;
  }

  const stamp = state.selectedStamp ? ` · ${state.selectedStamp.name}` : "";
  setStatus(`${elements.fileName.textContent}${stamp}`);
}

function getBaseFileName(fileName) {
  const cleanName = fileName.trim().replace(/\.[^/.]+$/, "");
  return cleanName || "stamped-image";
}

function refreshIcons() {
  if (window.lucide) {
    window.lucide.createIcons();
  }
}

function snapshot() {
  return {
    selectedRegion: state.selectedRegion,
    brightness: state.brightness,
    mosaicSize: state.mosaicSize,
    regions: state.regions.map((r) => ({ ...r })),
    redFrames: state.redFrames,
  };
}
function remember(before = snapshot()) {
  history.push(before);
  if (history.length > 50) history.shift();
}
function changedBase() {
  baseDirty = true;
  syncBaseControls();
  drawComposite();
}
function syncBaseControls() {
  const disabled = !state.baseImage;
  ["brightnessInput", "resetBrightness", "mosaicToggle", "mosaicSize"].forEach((id) => { elements[id].disabled = disabled; });
  elements.undoEdit.disabled = disabled || history.length === 0;
  elements.previewUndo.disabled = elements.undoEdit.disabled;
  elements.clearMosaic.disabled = disabled || state.regions.length === 0;
  elements.clearRedFrames.disabled = disabled || state.redFrames.length === 0;
  elements.brightnessInput.value = state.brightness;
  elements.brightnessValue.textContent = `${state.brightness}%`;
  const current = state.regions[state.selectedRegion];
  const size = current ? current.size : state.mosaicSize;
  elements.mosaicSize.value = size;
  elements.mosaicSizeValue.textContent = `${size} px`;
  elements.mosaicSizeLabel.textContent = current ? `區域 ${state.selectedRegion + 1} 格子大小（原圖像素）` : "新區域格子大小（原圖像素）";
  elements.regionSelect.replaceChildren(new Option("未選取區域", "-1"), ...state.regions.map((r, i) => new Option(`區域 ${i + 1}（${r.size} px）`, String(i))));
  elements.regionSelect.value = String(state.selectedRegion);
  elements.regionSelect.disabled = disabled || !state.regions.length;
  elements.deselectRegion.disabled = disabled || (!current && !selection);
  updateSelectionBox();
  elements.regionCount.textContent = state.regions.length ? `已框選 ${state.regions.length} 個區域` : "尚未框選區域";
  elements.mosaicToggle.setAttribute("aria-pressed", String(state.drawMode === "mosaic"));
  elements.redFrameToggle.setAttribute("aria-pressed", String(state.drawMode === "red-frame"));
  elements.canvas.classList.toggle("draw-mode", Boolean(state.drawMode));
  elements.canvas.setAttribute("aria-describedby", state.drawMode === "red-frame" ? "redFrameHelp" : "mosaicHelp");
}
function renderBase() {
  const { width: w, height: h, image } = state.baseImage;
  baseCanvas.width = w;
  baseCanvas.height = h;
  baseCtx.drawImage(image, 0, 0);
  // Explicit pixel math also works on mobile browsers without Canvas filter support.
  if (state.brightness !== 100) {
    const pixels = baseCtx.getImageData(0, 0, w, h);
    const factor = state.brightness / 100;
    for (let i = 0; i < pixels.data.length; i += 4) {
      pixels.data[i] *= factor;
      pixels.data[i + 1] *= factor;
      pixels.data[i + 2] *= factor;
    }
    baseCtx.putImageData(pixels, 0, 0);
  }
  if (state.regions.length) {
    const source = document.createElement("canvas");
    source.width = w; source.height = h;
    source.getContext("2d").drawImage(baseCanvas, 0, 0);
    const sizes = new Map();
    // Every region samples the same brightened original, including overlaps.
    state.regions.forEach((r) => {
      let small = sizes.get(r.size);
      if (!small) {
        small = document.createElement("canvas");
        small.width = Math.ceil(w / r.size); small.height = Math.ceil(h / r.size);
        small.getContext("2d").drawImage(source, 0, 0, small.width, small.height);
        sizes.set(r.size, small);
      }
      baseCtx.save(); baseCtx.beginPath();
      baseCtx.rect(r.x, r.y, r.width, r.height); baseCtx.clip();
      baseCtx.clearRect(r.x, r.y, r.width, r.height);
      baseCtx.imageSmoothingEnabled = false;
      baseCtx.drawImage(small, 0, 0, w, h);
      baseCtx.restore();
    });
  }
  baseDirty = false;
}
function imagePoint(event) {
  const rect = elements.canvas.getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(elements.canvas.width, (event.clientX - rect.left) * elements.canvas.width / rect.width)),
    y: Math.max(0, Math.min(elements.canvas.height, (event.clientY - rect.top) * elements.canvas.height / rect.height)),
  };
}
function selectionRect(a, b) {
  const x = Math.floor(Math.min(a.x, b.x)), y = Math.floor(Math.min(a.y, b.y));
  return { x, y, width: Math.ceil(Math.max(a.x, b.x)) - x, height: Math.ceil(Math.max(a.y, b.y)) - y };
}
function updateSelectionBox() {
  const drawingRedFrame = state.drawMode === "red-frame";
  const rect = selection?.rect || (!drawingRedFrame && state.regions[state.selectedRegion]);
  if (!rect || !state.baseImage) { elements.selectionBox.hidden = true; return; }
  const canvasRect = elements.canvas.getBoundingClientRect();
  const frameRect = elements.canvasFrame.getBoundingClientRect();
  Object.assign(elements.selectionBox.style, {
    left: `${canvasRect.left - frameRect.left - elements.canvasFrame.clientLeft + elements.canvasFrame.scrollLeft + rect.x * canvasRect.width / elements.canvas.width}px`,
    top: `${canvasRect.top - frameRect.top - elements.canvasFrame.clientTop + elements.canvasFrame.scrollTop + rect.y * canvasRect.height / elements.canvas.height}px`,
    width: `${rect.width * canvasRect.width / elements.canvas.width}px`,
    height: `${rect.height * canvasRect.height / elements.canvas.height}px`,
  });
  elements.selectionBox.classList.toggle("red-frame-draft", drawingRedFrame);
  elements.selectionBox.hidden = false;
}
// Cancel only the unfinished gesture; a committed selection remains visible.
function cancelSelection() {
  const previous = selection;
  selection = null;
  if (previous && elements.canvas.hasPointerCapture(previous.id)) elements.canvas.releasePointerCapture(previous.id);
  updateSelectionBox();
}
function deselectRegion() {
  cancelSelection(); state.selectedRegion = -1; syncBaseControls();
}
function undoEdit() {
  cancelSelection();
  const previous = history.pop();
  if (!previous) return;
  Object.assign(state, previous);
  changedBase();
}

function toggleDrawMode(mode) {
  cancelSelection();
  state.drawMode = state.drawMode === mode ? null : mode;
  syncBaseControls();
}

function openRedFrameTool() {
  if (state.drawMode !== "red-frame") toggleDrawMode("red-frame");
  elements.redFrameToggle.focus({ preventScroll: true });
  elements.previewEditor.scrollIntoView({ block: "nearest" });
}

function bindBaseEdits() {
  [["brightnessInput", "brightness"], ["mosaicSize", "mosaicSize"]].forEach(([id, key]) => {
    elements[id].addEventListener("input", () => {
      if (!state.baseImage) return;
      if (!pendingEdit) pendingEdit = snapshot();
      const value = Number(elements[id].value);
      if (key === "mosaicSize" && state.regions[state.selectedRegion]) state.regions[state.selectedRegion].size = value;
      else state[key] = value;
      changedBase();
    });
    elements[id].addEventListener("change", () => {
      if (pendingEdit && JSON.stringify(pendingEdit) !== JSON.stringify(snapshot())) remember(pendingEdit);
      pendingEdit = null;
      syncBaseControls();
    });
  });
  elements.resetBrightness.addEventListener("click", () => {
    if (state.brightness === 100) return;
    remember(); state.brightness = 100; changedBase();
  });
  elements.clearMosaic.addEventListener("click", () => {
    cancelSelection(); remember(); state.regions = []; state.selectedRegion = -1; changedBase();
  });
  elements.clearRedFrames.addEventListener("click", () => {
    cancelSelection();
    remember();
    state.redFrames = [];
    syncBaseControls();
    drawComposite();
  });
  elements.undoEdit.addEventListener("click", undoEdit);
  elements.previewUndo.addEventListener("click", undoEdit);
  elements.mosaicToggle.addEventListener("click", () => toggleDrawMode("mosaic"));
  elements.redFrameToggle.addEventListener("click", () => toggleDrawMode("red-frame"));
  elements.canvas.addEventListener("pointerdown", (event) => {
    if (!state.baseImage || !state.drawMode || selection || !event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    selection = { id: event.pointerId, start: imagePoint(event) };
    elements.canvas.setPointerCapture(event.pointerId);
  });
  elements.canvas.addEventListener("pointermove", (event) => {
    if (!selection || event.pointerId !== selection.id) return;
    selection.rect = selectionRect(selection.start, imagePoint(event));
    updateSelectionBox();
  });
  elements.canvas.addEventListener("pointerup", (event) => {
    if (!selection || event.pointerId !== selection.id) return;
    const end = imagePoint(event), start = selection.start;
    const r = selectionRect(start, end);
    cancelSelection();
    if (state.drawMode === "red-frame") {
      if (Math.abs(end.x - start.x) < 4 || Math.abs(end.y - start.y) < 4) return;
      remember();
      state.redFrames = [...state.redFrames, r];
      syncBaseControls();
      drawComposite();
      return;
    }
    if (Math.abs(end.x - start.x) < 1 || Math.abs(end.y - start.y) < 1) {
      state.selectedRegion = state.regions.findLastIndex((region) => end.x >= region.x && end.x <= region.x + region.width && end.y >= region.y && end.y <= region.y + region.height);
      syncBaseControls(); return;
    }
    remember(); state.regions.push({ ...r, size: state.mosaicSize });
    state.selectedRegion = state.regions.length - 1; changedBase();
  });
  ["pointercancel", "lostpointercapture"].forEach((name) => {
    elements.canvas.addEventListener(name, (event) => {
      if (selection?.id === event.pointerId) cancelSelection();
    });
  });
  window.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (state.drawMode === "red-frame") toggleDrawMode("red-frame");
    else deselectRegion();
  });
  elements.deselectRegion.addEventListener("click", deselectRegion);
  elements.regionSelect.addEventListener("change", () => {
    cancelSelection(); state.selectedRegion = Number(elements.regionSelect.value); syncBaseControls();
  });
  new ResizeObserver(() => updateSelectionBox()).observe(elements.canvas);
  elements.canvasFrame.addEventListener("scroll", () => updateSelectionBox());
  window.addEventListener("resize", cancelSelection);
}

init();
