# MAKMAN© PUBLICATIONS

An independent, minimal PDF publication library. This repository has no dependency on the artist website or its Studio.

Public site: https://amirreu44.github.io/MAKMAN-publications/

Initial portfolio: https://amirreu44.github.io/MAKMAN-publications/portfolio-2026/

## Upload → Preview → Publish → Share

The **protected manager runs on your own computer**, not on GitHub Pages. Start it, open its private one-time sign-in link, drop one or several PDFs, then preview and publish selected documents. The public site is a static viewer; it has no upload or modification API.

```sh
npm ci
npm run build
npm start
```

Open the link in `.local/admin-link.txt` within ten minutes of starting the manager. Sign-in uses an eight-hour, HttpOnly, SameSite=Strict cookie. Restarting the manager revokes existing sessions and issues a fresh one-time link. Keep that local file private. GitHub authentication stays in the operating system's Git Credential Manager; no GitHub credential is sent to the browser.

The local manager is at http://127.0.0.1:4181/MAKMAN-publications/admin/ after sign-in. The same path on the public website explains that management is local; it cannot administer documents.

On Windows, double-click **Start Publications.cmd** to start the manager and open its private sign-in link automatically. Keep the manager window open while uploading or publishing. If it is already running, continue in its existing browser tab.

On the current Windows machine, npm is available as a portable CLI:

```powershell
node 'D:\websitechat\.runtime\npm-standalone\package\bin\npm-cli.js' ci
node scripts/build.mjs
node server/index.mjs
```

The portable npm path is only a convenience for this machine; install standard Node/npm to run this repository elsewhere. No original website files are read during normal operation.

## Manager

- Multi-file drag and drop, individual upload progress and automatic titles/URL names.
- Rename, reorder by dragging or the up arrow, replace PDF, preview, publish selected/all and copy links.
- Published URLs are locked. Replacing a PDF keeps its title and permanent URL and preserves previous originals locally.
- Unpublish removes the publication from the current export. Delete requires confirmation and an unpublished document; local recovery snapshots and original bytes are retained.
- Defaults apply across the library; each publication can override animation, speed, background and download visibility. Advanced settings include unlisted links, control color, wide-screen spreads, continuous reading and optional autoplay.
- Failed or pending deployment is never reported as success. The manager waits for the exact GitHub Actions revision and verifies all live exported hashes, including the original PDFs.

## Viewer

The sidebar starts closed. Open it to switch between published documents; unlisted documents appear only when opened directly. The selected document alone is loaded. Keyboard arrows, Home/End, mobile swipes, direct page selection, fit-to-page/width, zoom and native fullscreen are available. Optional thumbnails load progressively. Continuous mode renders nearby pages and releases distant canvases. Wide-screen two-page mode falls back to single pages on smaller screens.

Fade, Slide and Page Flip are presentation transitions; None disables animation. Reduced-motion settings override animation and autoplay. The original PDF is rendered without changing, compressing or generating artwork.

## Privacy and recovery

`.local/` is excluded from Git and static exports. It contains immutable original files, draft state, verified-publication snapshots, revision backups and local session files. Back up this folder separately. Do not upload it to the public repository.

**Unlisted is public, not private.** The public catalog and repository may reveal unlisted documents. Hiding the download button does not prevent saving a PDF. Unpublishing cannot recall browser caches, shared copies or the public Git history of previously published documents. This is a public art-publication platform, not storage for confidential documents.

To recover a draft, stop the manager, preserve the current `.local/state.json`, and copy a selected `.local/backups/*.json` snapshot to `.local/state.json`. Restore into a separate copy first when unsure. Original blobs are never overwritten.

## Hosting and limits

The independent free GitHub Pages workflow builds this repository and deploys only `dist/`. Direct publication URLs are generated as real static directories. The manager admits PDFs up to 95 MiB and limits the active library to 850 MiB, below GitHub's ordinary per-file and published-site limits. Artwork is never silently compressed. Files above 25 MiB display a Cloudflare compatibility notice.

Cloudflare Pages is an optional future host: build command `npm run build`, output `dist`, and `PUBLIC_BASE=/` for a root-domain deployment. Update `base` and `url` in `config.json` together when changing hosts. A Cloudflare account/project connection is not configured here. Cloudflare Pages currently limits each asset to 25 MiB; using larger PDFs there would require separate storage/configuration. No paid service, subscription, new account or domain is required for the present deployment.

References: [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits), [Cloudflare Pages limits](https://developers.cloudflare.com/pages/platform/limits/).

## Development checks

```sh
npm test
npm run typecheck
npm run build
```

The service tests cover local authentication, one-time sign-in, origin checks, invalid URLs/settings, immutable replacements, stale-revision protection and recovery snapshots. `tests/browser-qa.mjs` exercises the running local manager with explicitly labeled local fixture documents; it is a development check, not a public demo. Test documents are never published automatically.
