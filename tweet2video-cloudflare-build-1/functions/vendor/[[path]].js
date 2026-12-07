export async function onRequest({ params }) {
  const path = Array.isArray(params.path)
    ? params.path.join("/")
    : String(params.path || "");

  const parts = path.split("/");
  let base;

  if (parts[0] === "ffmpeg" && parts[1] === "esm") {
  base = "https://unpkg.com/@ffmpeg/ffmpeg@0.12.10/dist/esm/";
  parts.splice(0, 2);
} else if (parts[0] === "util" && parts[1] === "esm") {
  base = "https://unpkg.com/@ffmpeg/util@0.12.1/dist/esm/";
  parts.splice(0, 2);
} else if (parts[0] === "core" && parts[1] === "esm") {
  base = "https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm/";
  parts.splice(0, 2);
} else if (parts[0] === "core" && parts[1] === "umd") {
  base = "https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd/";
  parts.splice(0, 2);
} else {
  return new Response("Not found", { status: 404 });
}

  const filename = parts.join("/");
  if (
    !filename ||
    filename.includes("..") ||
    !/\.(js|wasm)$/.test(filename)
  ) {
    return new Response("Not found", { status: 404 });
  }

  const upstream = await fetch(base + filename);

  if (!upstream.ok) {
    return new Response("Upstream file not found", {
      status: upstream.status
    });
  }

  const contentType = filename.endsWith(".wasm")
    ? "application/wasm"
    : "text/javascript; charset=utf-8";

  return new Response(upstream.body, {
    status: upstream.status,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=3600"
    }
  });
}
