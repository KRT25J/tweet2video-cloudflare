# Tweet2Video — Cloudflare Pages build

This is a separate Cloudflare Pages version. It does not change the original Node/FFmpeg project.

## Deploy
1. Create a Cloudflare account and choose **Workers & Pages → Create application → Pages → Upload assets**.
2. Upload the contents of this folder (not the outer folder) as a Pages project. The upload must include `public/` and `functions/`.
3. Important: Pages Functions are not executed by a plain static drag-and-drop deployment. Deploy through Git integration or Wrangler so the `functions/` directory is included and compiled.
4. For Git integration, place `public` contents at the project root and keep `functions/` at root, or configure the build output directory as `public` with the repository root as project root. No build command is required.
5. Cloudflare will assign a `pages.dev` address.

## Limits / testing
- The metadata endpoint uses the unofficial vxtwitter API.
- Original media is proxied by a Pages Function.
- Combined MP4 encoding runs locally in the browser with FFmpeg.wasm; Cloudflare does not encode the video.
- Large videos can exhaust Android browser memory. Test on your phone before relying on it. This is an experimental free-hosting build, not yet verified against your specific 3m50s sample.
- Do not add payment details if the Cloudflare signup/deployment flow asks for them; stop and tell us what screen it shows.
