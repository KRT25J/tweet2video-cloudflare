import { FFmpeg } from "https://unpkg.com/@ffmpeg/ffmpeg@0.12.10/dist/esm/index.js";
import { toBlobURL } from "https://unpkg.com/@ffmpeg/util@0.12.1/dist/esm/index.js";

const $ = id => document.getElementById(id);
let current = null;
let ffmpeg = null;
function message(text, ok=false) { $("status").textContent = text; $("status").className = ok ? "ok" : ""; }
function safeName(s) { return String(s).replace(/[^\w.-]+/g,"_"); }

async function fetchPost() {
  const url = $("postUrl").value.trim();
  if (!url) return message("Paste an X post URL first.");
  $("fetchBtn").disabled = true; message("Fetching post details…");
  $("preview").hidden = true; current = null;
  try {
    const r = await fetch("/api/tweet",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url})});
    const data = await r.json(); if (!r.ok) throw new Error(data.error || "Could not fetch post.");
    current = {...data,url};
    $("author").textContent = data.authorName || "X user";
    $("handle").textContent = data.handle ? "@"+data.handle.replace(/^@/,"") : "";
    $("tweetText").textContent = data.text || "(No text in this post)";
    $("mediaList").textContent = data.mediaUrls?.length ? `${data.mediaUrls.length} media item(s) found.` : "No media items detected.";
    $("originalBtn").disabled = !data.videoUrl; $("renderBtn").disabled = !data.videoUrl;
    $("preview").hidden = false;
    message(data.videoUrl ? "Post loaded. Choose a download option." : "Post loaded, but no downloadable video was detected.",true);
  } catch(e) { message(e.message); }
  finally { $("fetchBtn").disabled = false; }
}

function videoProxyUrl() {
  return "/api/video?url=" + encodeURIComponent(current.videoUrl);
}

// Read the proxied video in chunks so the user can see whether transfer is progressing.
async function readVideoWithProgress(response) {
  const total = Number(response.headers.get("Content-Length")) || 0;
  if (!response.body) throw new Error("This browser did not provide a readable video stream.");
  const reader = response.body.getReader();
  const chunks = [];
  let received = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.byteLength;
    const mb = (received / 1048576).toFixed(1);
    const totalText = total ? ` / ${(total / 1048576).toFixed(1)} MB` : " MB";
    const percent = total ? ` (${Math.min(100, Math.round(received * 100 / total))}%)` : "";
    message(`Downloading source video into browser memory… ${mb}${totalText}${percent}`);
  }
  if (!received) throw new Error("The video file was empty.");
  const bytes = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return bytes;
}
function downloadOriginal() {
  if (!current?.videoUrl) return;
  const a=document.createElement("a"); a.href=videoProxyUrl(); a.download=`x-${safeName(current.id)}.mp4`;
  document.body.appendChild(a); a.click(); a.remove();
  message("Original video download started. Keep this page open until it finishes.",true);
}

async function getFFmpeg() {
  if (ffmpeg && ffmpeg.loaded) return ffmpeg;

  message("Loading the video engine (first use may take a little while)…");

  ffmpeg = new FFmpeg();

  ffmpeg.on("log", ({ message: line }) => {
    if (/frame=|time=/.test(line)) {
      message("Creating combined MP4… " + line.trim());
    }
  });

  const base = `${window.location.origin}/vendor/core/esm`;

  const classWorkerURL = new URL(
    "/vendor/ffmpeg/esm/worker.js",
    window.location.origin
  ).href;

  try {
    await ffmpeg.load({
      classWorkerURL,
      coreURL: await toBlobURL(
        `${base}/ffmpeg-core.js`,
        "text/javascript"
      ),
      wasmURL: await toBlobURL(
        `${base}/ffmpeg-core.wasm`,
        "application/wasm"
      )
    });

    return ffmpeg;
  } catch (error) {
    ffmpeg = null;
    throw error;
  }
}


async function renderVideo() {
  if (!current?.videoUrl) return;

  $("renderBtn").disabled = true;

  const inputName = "source.mp4";
  let engine = null;

  try {
    engine = await getFFmpeg();

    message("Downloading source video into browser memory…");

    const response = await fetch(videoProxyUrl());

    if (!response.ok) {
      throw new Error(`Video download failed (${response.status}).`);
    }

    const bytes = await readVideoWithProgress(response);
    await engine.writeFile(inputName, bytes);

    const text = (current.text || "Shared from X")
      .replace(/\s+/g, " ")
      .trim();

    const cardSvg = makeCardSvg(
      text,
      current.authorName || "X user",
      current.handle || ""
    );

    const cardPng = await svgToPngBytes(cardSvg);
    await engine.writeFile("card.png", cardPng);

    message("Creating combined MP4. Please keep the screen awake…");

    


await engine.exec([
  "-i", inputName,
  "-loop", "1",
  "-framerate", "24",
  "-i", "card.png",

  "-filter_complex",
  "[0:v]scale=640:720:force_original_aspect_ratio=decrease,pad=640:720:(ow-iw)/2:(oh-ih)/2:color=black[vid];[1:v]scale=640:355[card];[vid]pad=640:1075:0:355:color=0x111111[bg];[bg][card]overlay=0:0,format=yuv420p[v]",

  "-map", "[v]",
  "-t", "10",
  "-c:v", "libx264",
  "-preset", "ultrafast",
  "-crf", "28",
  "-an",
  "-shortest",
  "combined.mp4"
]);


    message("Preparing combined MP4 download…");

    const out = await engine.readFile("combined.mp4");

    const blob = new Blob([out], {
      type: "video/mp4"
    });

    const objectUrl = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = objectUrl;
    a.download = `tweet2video-${safeName(current.id)}.mp4`;

    document.body.appendChild(a);
    a.click();
    a.remove();

    setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);

    message("Combined MP4 is ready and the download has started.", true);

  } catch (e) {
    message(
      "Could not create the combined MP4: " +
      (e.message || String(e))
    );

  } finally {
    if (engine) {
      for (const file of ["source.mp4", "card.png", "combined.mp4"]) {
        try {
          await engine.deleteFile(file);
        } catch (_) {}
      }
    }

    $("renderBtn").disabled = false;
  }
}


function esc(s) { return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
async function svgToPngBytes(svg) {
  const blob = new Blob([svg], {type:"image/svg+xml;charset=utf-8"});
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const canvas = document.createElement("canvas"); canvas.width=960; canvas.height=533;
    const ctx=canvas.getContext("2d"); ctx.fillStyle="#fff"; ctx.fillRect(0,0,960,533); ctx.drawImage(img,0,0);
    const png=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
    if(!png) throw new Error("Could not create the tweet text image.");
    return new Uint8Array(await png.arrayBuffer());
  } finally { URL.revokeObjectURL(url); }
}


function makeCardSvg(text, author, handle) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = "";

  const maxChars = 76;
  const maxLines = 12;

  for (const word of words) {
    const candidate = line ? line + " " + word : word;

    if (candidate.length > maxChars && line) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }

    if (lines.length >= maxLines) break;
  }

  if (line && lines.length < maxLines) {
    lines.push(line);
  }

  // Indicate if the tweet exceeds the available card space.
  const shownText = lines.join(" ");
  const truncated = shownText.length < String(text).trim().length;

  if (truncated && lines.length) {
    lines[lines.length - 1] =
      lines[lines.length - 1].replace(/[.,;:]?$/, "") + "…";
  }

  const fontSize = 22;
  const lineHeight = 24;

  const rows = lines.map((x, i) =>
    `<text x="62" y="${190 + i * lineHeight}"
      font-family="Arial,sans-serif"
      font-size="${fontSize}"
      fill="#171717">${esc(x)}</text>`
  ).join("");

  return `<svg xmlns="http://www.w3.org/2000/svg"
    width="960" height="533">
    <rect width="100%" height="100%" rx="24" fill="#fff"/>

    <circle cx="95" cy="95" r="43" fill="#111"/>

    <text x="95" y="109" text-anchor="middle"
      font-family="Arial" font-size="39" fill="#fff">𝕏</text>

    <text x="165" y="88"
      font-family="Arial" font-size="34"
      font-weight="bold" fill="#111">${esc(author)}</text>

    <text x="165" y="128"
      font-family="Arial" font-size="25"
      fill="#666">${esc(handle ? "@" + handle.replace(/^@/, "") : "on X")}</text>

    ${rows}

    <text x="62" y="510"
      font-family="Arial" font-size="20"
      fill="#777">Tweet2Video • Source: X</text>
  </svg>`;
}


$("fetchBtn").addEventListener("click",fetchPost);
$("postUrl").addEventListener("keydown",e=>{if(e.key==="Enter")fetchPost()});
$("originalBtn").addEventListener("click",downloadOriginal);
$("renderBtn").addEventListener("click",renderVideo);
