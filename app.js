
"use strict";

const $ = (id) => document.getElementById(id);
const video = $("sourceVideo");
const canvas = $("preview");
const ctx = canvas ? canvas.getContext("2d") : null;

let mediaURL = null;
let image = null;
let overlay = null;
let selectedSticker = "🔥";
let animationId = null;
let recorder = null;
let recordingChunks = [];
let exporting = false;

const stickers = ["🔥","❤️","😍","😎","✨","🌟","⚡","💯","🎵","🎧","🚩","🙏","🌹","😂","🥰","⭐","💥","🎬","👑","🌈"];

function status(message) {
  const el = $("status");
  if (el) el.textContent = message;
}

function fitCanvas() {
  if (!canvas) return;
  canvas.width = 1280;
  canvas.height = 720;
}
fitCanvas();

function loadStickerButtons() {
  const area = $("stickers");
  if (!area) return;
  area.innerHTML = "";
  stickers.forEach((emoji) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = emoji;
    button.style.fontSize = "24px";
    button.style.margin = "4px";
    button.onclick = () => {
      selectedSticker = emoji;
      drawFrame();
    };
    area.appendChild(button);
  });
}
loadStickerButtons();

function numberValue(id, fallback) {
  const value = $(id) ? Number($(id).value) : fallback;
  return Number.isFinite(value) ? value : fallback;
}

function drawFrame() {
  if (!canvas || !ctx) return;
  const w = canvas.width;
  const h = canvas.height;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#111";
  ctx.fillRect(0, 0, w, h);

  ctx.filter =
    `brightness(${numberValue("brightness",100)}%) ` +
    `contrast(${numberValue("contrast",100)}%) ` +
    `saturate(${numberValue("saturation",100)}%)`;

  const zoom = Math.max(1, numberValue("zoom",100) / 100);

  if (image && image.complete) {
    const scale = Math.max(w / image.width, h / image.height) * zoom;
    const dw = image.width * scale;
    const dh = image.height * scale;
    ctx.drawImage(image, (w-dw)/2, (h-dh)/2, dw, dh);
  } else if (video && video.readyState >= 2) {
    const scale = Math.max(w/video.videoWidth, h/video.videoHeight) * zoom;
    const dw = video.videoWidth * scale;
    const dh = video.videoHeight * scale;
    ctx.drawImage(video, (w-dw)/2, (h-dh)/2, dw, dh);
  }

  ctx.filter = "none";

  if (overlay && overlay.complete) {
    const ow = w * numberValue("overlaySize",25) / 100;
    const oh = ow * overlay.height / overlay.width;
    ctx.drawImage(overlay, (w-ow)/2, (h-oh)/2, ow, oh);
  }

  drawSticker();
  drawTitle();
  drawWatermark();
}

function drawSticker() {
  if (!ctx) return;
  ctx.save();
  ctx.font = `${numberValue("stickerSize",65)}px sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText(selectedSticker, canvas.width/2, canvas.height*0.28);
  ctx.restore();
}

function drawTitle() {
  if (!ctx) return;
  const text = $("titleText")?.value || "";
  if (!text.trim()) return;

  const font = $("font")?.value || "Arial";
  const color = $("textColor")?.value || "#ffffff";
  const size = numberValue("textSize",55);
  const depth = numberValue("depth",3);
  const zoom = numberValue("textZoom",100)/100;

  ctx.save();
  ctx.textAlign = "center";
  ctx.font = `bold ${size*zoom}px "${font}"`;
  ctx.lineJoin = "round";
  ctx.fillStyle = "#000";
  for (let i=depth; i>0; i--) {
    ctx.fillText(text, canvas.width/2+i*3, canvas.height*0.82+i*3);
  }
  ctx.strokeStyle = "#000";
  ctx.lineWidth = 5;
  ctx.strokeText(text, canvas.width/2, canvas.height*0.82);
  ctx.fillStyle = color;
  ctx.fillText(text, canvas.width/2, canvas.height*0.82);
  ctx.restore();
}

function drawWatermark() {
  if (!ctx || !$("watermark")?.checked) return;
  ctx.save();
  ctx.font = "bold 25px Arial";
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.textAlign = "right";
  ctx.fillText("AASU VIDEO EDITOR PRO", canvas.width-25, canvas.height-25);
  ctx.restore();
}

function startPreview() {
  if (animationId) cancelAnimationFrame(animationId);
  function loop() {
    drawFrame();
    if (video && !video.paused && !video.ended) {
      animationId = requestAnimationFrame(loop);
    }
  }
  loop();
}

$("mediaFile")?.addEventListener("change", (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  if (mediaURL) URL.revokeObjectURL(mediaURL);
  mediaURL = URL.createObjectURL(file);
  image = null;

  if (file.type.startsWith("video/")) {
    if (!video) return;
    video.src = mediaURL;
    video.style.display = "block";
    video.onloadeddata = () => {
      drawFrame();
      status("वीडियो तैयार है!");
    };
    video.onplay = startPreview;
    video.onpause = drawFrame;
  } else if (file.type.startsWith("image/")) {
    image = new Image();
    image.onload = () => {
      drawFrame();
      status("फोटो तैयार है!");
    };
    image.src = mediaURL;
    if (video) video.pause();
  } else {
    status("फोटो या वीडियो चुनें।");
  }
});

$("overlayFile")?.addEventListener("change", (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  overlay = new Image();
  overlay.onload = drawFrame;
  overlay.src = URL.createObjectURL(file);
});

[
  "titleText","font","textColor","textSize","depth","textZoom",
  "stickerSize","overlaySize","brightness","contrast",
  "saturation","zoom","effect","watermark"
].forEach((id) => {
  $(id)?.addEventListener("input", drawFrame);
  $(id)?.addEventListener("change", drawFrame);
});

$("exportBtn")?.addEventListener("click", async () => {
  if (!canvas || exporting) return;
  if (!canvas.captureStream || !window.MediaRecorder) {
    status("इस ब्राउज़र में वीडियो एक्सपोर्ट उपलब्ध नहीं है।");
    return;
  }
  if (!image && (!video || !video.src)) {
    status("पहले फोटो या वीडियो चुनें।");
    return;
  }

  exporting = true;
  recordingChunks = [];

  try {
    const stream = canvas.captureStream(30);
    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9" : "video/webm";

    recorder = new MediaRecorder(stream, {mimeType});
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) recordingChunks.push(event.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(recordingChunks, {type:"video/webm"});
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "AASU-VIDEO-EDITOR-PRO.webm";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      status("वीडियो डाउनलोड हो गया!");
      exporting = false;
    };

    recorder.start();
    status("वीडियो एक्सपोर्ट हो रहा है...");

    if (image) {
      drawFrame();
      setTimeout(() => {
        if (recorder?.state === "recording") recorder.stop();
      }, 5000);
    } else {
      video.currentTime = 0;
      await video.play();
      video.onended = () => {
        if (recorder?.state === "recording") recorder.stop();
      };
      startPreview();
    }
  } catch (error) {
    exporting = false;
    status("एक्सपोर्ट में समस्या: " + error.message);
  }
});

drawFrame();
status("AASU VIDEO EDITOR PRO तैयार है!");

