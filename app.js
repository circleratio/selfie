const video = document.getElementById("preview");
const canvas = document.getElementById("capture-canvas");
const statusEl = document.getElementById("status");
const shutterBtn = document.getElementById("shutter-btn");
const cameraSelect = document.getElementById("camera-select");
const resultEl = document.getElementById("result");
const resultImg = document.getElementById("result-img");
const downloadLink = document.getElementById("download-link");
const retakeBtn = document.getElementById("retake-btn");
const stylePicker = document.getElementById("style-picker");

let currentStream = null;
let lastObjectUrl = null;
let capturedCanvas = null;
let currentStyle = "none";

// Heavy filters (oil painting, cubism) run a per-pixel neighborhood scan,
// so the working image is capped well below typical camera resolution.
const STYLE_MAX_DIM = 480;

function buildStylePicker() {
  stylePicker.innerHTML = "";
  PHOTO_STYLES.forEach((style) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "style-btn";
    btn.dataset.styleId = style.id;
    btn.textContent = style.label;
    btn.addEventListener("click", () => {
      currentStyle = style.id;
      updateActiveStyleButton();
      renderStyledPhoto();
    });
    stylePicker.appendChild(btn);
  });
  updateActiveStyleButton();
}

function updateActiveStyleButton() {
  stylePicker.querySelectorAll(".style-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.styleId === currentStyle);
  });
}

function renderStyledPhoto() {
  if (!capturedCanvas) return;

  const scale = Math.min(
    1,
    STYLE_MAX_DIM / Math.max(capturedCanvas.width, capturedCanvas.height)
  );
  const workW = Math.round(capturedCanvas.width * scale);
  const workH = Math.round(capturedCanvas.height * scale);

  const workCanvas = document.createElement("canvas");
  workCanvas.width = workW;
  workCanvas.height = workH;
  const workCtx = workCanvas.getContext("2d");
  workCtx.drawImage(capturedCanvas, 0, 0, workW, workH);

  applyPhotoStyle(workCtx, workW, workH, currentStyle);

  workCanvas.toBlob(
    (blob) => {
      if (!blob) {
        setStatus("スタイル適用に失敗しました", true);
        return;
      }
      if (lastObjectUrl) URL.revokeObjectURL(lastObjectUrl);
      lastObjectUrl = URL.createObjectURL(blob);

      resultImg.src = lastObjectUrl;
      downloadLink.href = lastObjectUrl;
      downloadLink.download = `photo-${Date.now()}-${currentStyle}.jpg`;
    },
    "image/jpeg",
    0.92
  );
}

function setStatus(message, isError = false) {
  statusEl.textContent = message;
  statusEl.classList.toggle("error", isError);
}

function stopCurrentStream() {
  if (currentStream) {
    currentStream.getTracks().forEach((track) => track.stop());
    currentStream = null;
  }
}

async function startCamera(deviceId) {
  stopCurrentStream();
  setStatus("カメラを起動しています...");

  const constraints = {
    video: deviceId
      ? { deviceId: { exact: deviceId } }
      : { facingMode: "environment" },
    audio: false,
  };

  try {
    currentStream = await navigator.mediaDevices.getUserMedia(constraints);
    video.srcObject = currentStream;
    shutterBtn.disabled = false;
    setStatus("");
    // Populate the device list only after permission is granted,
    // since device labels are empty until then.
    await populateCameraList();
  } catch (err) {
    shutterBtn.disabled = true;
    setStatus(`カメラを起動できませんでした: ${err.message}`, true);
  }
}

async function populateCameraList() {
  const devices = await navigator.mediaDevices.enumerateDevices();
  const cameras = devices.filter((d) => d.kind === "videoinput");

  const currentDeviceId = currentStream?.getVideoTracks()[0]?.getSettings().deviceId;

  cameraSelect.innerHTML = "";
  if (cameras.length <= 1) {
    cameraSelect.hidden = true;
    return;
  }
  cameraSelect.hidden = false;
  cameras.forEach((cam, i) => {
    const option = document.createElement("option");
    option.value = cam.deviceId;
    option.textContent = cam.label || `カメラ ${i + 1}`;
    option.selected = cam.deviceId === currentDeviceId;
    cameraSelect.appendChild(option);
  });
}

function capturePhoto() {
  const width = video.videoWidth;
  const height = video.videoHeight;
  if (!width || !height) return;

  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(video, 0, 0, width, height);

  capturedCanvas = document.createElement("canvas");
  capturedCanvas.width = width;
  capturedCanvas.height = height;
  capturedCanvas.getContext("2d").drawImage(canvas, 0, 0);

  currentStyle = "none";
  updateActiveStyleButton();
  renderStyledPhoto();

  resultEl.hidden = false;
  shutterBtn.hidden = true;
  cameraSelect.hidden = true;
}

function retake() {
  resultEl.hidden = true;
  shutterBtn.hidden = false;
  if (!cameraSelect.hidden || cameraSelect.options.length > 1) {
    cameraSelect.hidden = false;
  }
}

shutterBtn.addEventListener("click", capturePhoto);
retakeBtn.addEventListener("click", retake);
cameraSelect.addEventListener("change", () => startCamera(cameraSelect.value));

buildStylePicker();

if (navigator.mediaDevices?.getUserMedia) {
  startCamera();
} else {
  shutterBtn.disabled = true;
  setStatus("このブラウザはカメラ操作に対応していません", true);
}
