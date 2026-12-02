# Blade Frame Extractor

Extract frames from wind turbine blade inspection videos, tag them by
turbine, blade (1–3) and side (LE, TE, PS, SS), keep a log, and download
everything as a zip of folders:

```
WTG-07/
  Blade_1/LE/WTG-07_Blade_1_LE_1.png …
  Blade_1/TE/…
  Blade_2/PS/…
  WTG-07_log.csv
```

Everything runs in your browser. Videos are never uploaded anywhere.

## Run it

**Windows:** double-click `start.bat`. It opens the app at
http://localhost:8080 — keep the black window open while you work.
If another program already uses port 8080, it picks the next free port
(8081, 8082 …) and says so in the window.

**macOS / Linux:** run `sh start.sh` in this folder.

**No Python?** Double-click `index.html` to open it in Chrome or Edge.
This works too, but loading from Google Drive links needs the server,
and see the note on storage below.

`start.bat` / `start.sh` need Python 3 (python.org) and run `server.py`.
Any other static file server (e.g. `npx serve .`) runs the app too, but
without loading from Google Drive.

## Folder contents

| File | What it is |
| --- | --- |
| `index.html` | The whole app: HTML, CSS and JavaScript in one file |
| `server.py` | Small local server: serves the app and fetches videos from Google Drive links |
| `vendor/jszip.min.js` | JSZip 3.10.1, builds the zip downloads (MIT licence) |
| `start.bat`, `start.sh` | Start `server.py` and open the app |

The fonts (IBM Plex) load from Google Fonts when you're online; offline
the app falls back to your system font and works the same.

## Where your data is kept

Frames and the log are saved in the browser's own storage (IndexedDB),
on this computer only. They stay after you close the browser.

- Storage belongs to the address you open the app from. Opening it via
  `http://localhost:8080` and via the `index.html` file directly are two
  separate stores, so stick to one way. Changing the port in
  `start.bat` also starts a fresh, empty store.
- Clearing your browser's site data deletes the frames. Download each
  turbine's zip when it's finished.
- Each PNG is roughly 3 MB at 1080p+. Choose JPG under *Image output*
  for much smaller files. The Turbines page shows how much storage is used.

## Using it

1. **Extract** — drop in a video or paste a Google Drive link, then pick
   the turbine, blade and side, and trim away anything you don't want
   frames from.
2. Capture single frames (`C`, arrow keys step one frame) or use
   **Batch extract** (every N seconds, or N evenly spaced frames).
3. **Turbines** — click a turbine to see all 3 blades × 4 sides, then
   download the whole turbine, one blade or one side.
4. **Log** — one row per video. The bin icon deletes an entry together
   with the frames it saved. Export the log as CSV.

Frames are numbered 1, 2, 3… in video order within each blade side.

## Loading from Google Drive

Instead of downloading a video and dropping it in, paste its Google
Drive link into **Or load it from Google Drive** on the Extract page
(or press **From Drive** next to *Next video*). Pasting a link starts
the download straight away. When it finishes, the video opens and you
tag it as usual.

- In Drive, right-click the video → **Share** → **Copy link**. The file
  must be shared as **Anyone with the link**. Files restricted to
  certain people or to your organisation can't be fetched, because the
  app doesn't sign in to Google.
- Links to a single video work (`drive.google.com/file/d/…`,
  `…/open?id=…`, `…/uc?id=…`). Folder links don't. Open the folder and
  copy the link of each video.
- The whole video downloads before it opens; the progress bar shows
  how long is left. The download goes from Drive to this computer only.
- It needs the app opened with `start.bat` / `start.sh`. Opening
  `index.html` directly can't reach Drive.
- Trims are remembered per Drive file, so loading the same link again
  restores them. The log's *Video* column shows the Drive file name.

## Trimming and cutting

After you tag a video, the **Trim video** panel opens under the player.
Trimming never changes the video file: it marks which parts frames may
come from.

- Drag the blue handles (or type a time, or use *Set to current*) to
  drop the start and end.
- To remove a part in the middle: go to where it starts and press
  **Cut from here** (`I`), then to where it ends and press **…to here**
  (`O`). Add as many cuts as you need; ✕ on a cut keeps that part again.
- **Preview** plays the video skipping removed parts. **Done** (or
  *Use whole video*) closes the panel; *Edit trim* reopens it.
- Batch extract only takes frames from kept parts, playback and frame
  stepping jump over removed parts, and capturing inside a removed part
  is blocked (Shift+C saves anyway).
- Trims are remembered per video file. The log and CSV record what was
  kept (length, number of cuts, kept time ranges).

## Duplicate frames

With **Skip duplicate frames** on (Batch extract), each frame is compared
with the last frame kept and skipped if it looks the same — hovering,
slow passes and repeated batches no longer fill a side with copies.

- *Almost identical / Very similar / Similar* sets how different a frame
  must be to be kept. Start with *Very similar*.
- Combine it with a short interval (e.g. 0.5 s) to keep a frame each
  time the view has actually moved.
- Single captures that match an existing frame aren't saved;
  Shift-click Capture (or Shift+C) saves one anyway.
- **Remove duplicates** (above the frames, and on each side in the
  Turbines page) cleans up sides you extracted earlier.

## Browser support

Chrome or Edge recommended. Firefox works. The video must be a format
the browser can play: MP4 (H.264) or WebM are safest; some MOV/HEVC
files from drones need converting first, e.g.
`ffmpeg -i input.mov -c:v libx264 -crf 18 output.mp4`.
