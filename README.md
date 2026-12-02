# Blade Frame Extractor

Turn wind turbine blade inspection videos into a clean, labelled image dataset.

Load a drone video, tag it with the turbine, blade (1–3) and side (LE, TE, PS, SS),
pull out frames, and download everything as a zip of folders that are ready to use.
Everything runs in your browser. Videos are never uploaded anywhere.

![Extract page with a video loaded](docs/screenshots/03-extract.png)

**What it does**

- **Reads the tag from the file name.** `WTG-07_B1_PS.mp4` is tagged turbine WTG-07, Blade 1, pressure side.
- **Trimming** button: cut away the take-off, landing or any part in the middle. Frames only come from what you keep.
- **Reverse** button for blades flown tip to root: frames are extracted as normal, then numbered from the last one.
- **Capture** single frames, or **batch extract** every N seconds or N evenly spaced frames.
- **Skips duplicate frames** while the drone hovers.
- **Change video / Remove video** at any time. Frames you already saved are kept.
- **Download** one side, one blade or a whole turbine as a zip, with an inspection log (CSV).
- **Load videos straight from a Google Drive link.**

---

## Quick start

### 1. What you need

- **Python 3.7 or newer.** Nothing else to install: the server uses only the Python standard library.
  Check with `python --version`. Download it from [python.org](https://www.python.org/downloads/).
  On Windows, tick **"Add python.exe to PATH"** during setup.
- **Google Chrome or Microsoft Edge** (Firefox works too).

### 2. Get the code

```bash
git clone https://github.com/Chan-dev12/Video_extractor.git
cd Video_extractor
```

No Git? On the GitHub page press **Code → Download ZIP**, unzip it, and open the folder.

### 3. Start the app

**Windows:** double-click `start.bat`, or run it from a terminal in the folder:

```bat
start.bat
```

**macOS / Linux:**

```bash
sh start.sh
```

**Or start the server yourself (any system):**

```bash
python server.py          # Windows
python3 server.py         # macOS / Linux
```

The app opens at **http://localhost:8080**. Keep the terminal window open while you
work. To stop the app, close the window or press `Ctrl + C`.

| Command | What it does |
| --- | --- |
| `python server.py` | Start on port 8080 and open the browser |
| `python server.py 9000` | Use port 9000 instead |
| `python server.py --no-browser` | Start without opening a browser tab |

If port 8080 is already in use, the app picks the next free port (8081, 8082 …)
and prints the address in the window.

**No Python?** Double-click `index.html` to open it in Chrome or Edge. Everything
works except loading from Google Drive. Frames saved this way are kept separately
from frames saved via `http://localhost:8080` (see [Where your data is kept](#where-your-data-is-kept)).

---

## How to use it

### 1. Add a video

Drop a video on the page, click to choose a file, or paste a Google Drive link.

![Home screen](docs/screenshots/01-home.png)

### 2. Check the tag (filled in from the file name)

When a video opens, the app reads the **turbine, blade and side** from its file
name and fills them in. Check them and press **Save and continue** (or `Enter`).

![Tag read from the file name](docs/screenshots/02-auto-detect.png)

If the file name doesn't say which side it is (for example `DJI_0042.MP4`), the app
**suggests** the next blade side of that turbine that has no frames yet. It continues
from the side you tagged last, and marks the choice as *Suggested*.

![Suggested side for a file name without a side](docs/screenshots/06-suggest.png)

What the app recognises in a file name:

| Part | Recognised | Examples |
| --- | --- | --- |
| Side | `LE` `TE` `PS` `SS`, `leading edge`, `trailing edge`, `pressure side`, `suction side`. Also `WW` / `windward` / `upwind` = **PS** and `LW` / `leeward` / `downwind` = **SS** | `…_PS.mp4`, `blade 2 suction side.mov` |
| Blade | `B1`, `BL2`, `Bld3`, `Blade 1`, `Blade_02`, `Blade A/B/C` (= 1/2/3) | `…_B1_…`, `Blade_C` |
| Turbine | A turbine you already have, matched without case, dashes or leading zeros (`wtg7` finds `WTG-07`). Otherwise `WTG-07`, `WTG07`, `WT12`, `T12`, `Turbine 4` | `WTG-07_…`, `T12-…` |

File names that are read completely:

```
WTG-07_B1_PS.mp4
WTG07_Blade2_SS.mov
T12-BL3-LE.mp4
2024-05-12_WTG_12_B3_TE.mp4
```

> The tag comes from the **file name only**; the app does not look at the picture to
> work out the side. Name your videos with the side in them for the best results,
> and always glance at the tag before saving.

### 3. Trimming (optional)

Trimming stays hidden until you need it. Press **Trimming** under the player to
show the options; press it again (or **Done**) to hide them.

![Trimming options](docs/screenshots/04-trimming.png)

- Drag the blue handles, type a time, or use **Set to current** to drop the start and end.
- To remove a part in the middle: go to where it starts and press **Cut from here** (`I`),
  then go to where it ends and press **…to here** (`O`). ✕ on a cut keeps that part again.
- **Preview** plays the video and skips the removed parts.
- The **Trimming** button shows how much you kept, for example `0:09 of 0:12`.
- Trimming never changes the video file. It is remembered per video, so loading the
  same video again restores it.

### 4. Extract frames

- **Capture frame** (`C`) saves the frame you are looking at. Use `←` `→` to step one frame.
- **Batch extract** takes a frame every N seconds, or N evenly spaced frames, from the kept parts.
- **Skip duplicate frames** leaves out frames that look the same as the last one kept
  (*Almost identical / Very similar / Similar*). **Remove duplicates** cleans up a side afterwards.
- Choose PNG, JPG or WebP and the size under **Image output**. JPG files are much smaller.

### 5. Reverse: blades flown tip to root

Frames are normally numbered `1, 2, 3 …` in video order, which assumes the drone flew
**root to tip**. When the pilot flew a blade **tip to root**, press **Reverse** above the frames.

![Reverse numbering](docs/screenshots/05-reverse.png)

Frames are still extracted in the normal way; only the numbering is reversed:

| Frame in the video | Normal name | Reversed name |
| --- | --- | --- |
| 1st | `WTG-07_Blade_1_SS_1.png` | `WTG-07_Blade_1_SS_20.png` |
| 2nd | `WTG-07_Blade_1_SS_2.png` | `WTG-07_Blade_1_SS_19.png` |
| … | … | … |
| 20th | `WTG-07_Blade_1_SS_20.png` | `WTG-07_Blade_1_SS_1.png` |

- Reverse is set **per blade side**, so it only affects the blades you choose.
- You can switch it on before or after extracting, and switch it off again with **Reversed**.
- It is also on each side in the **Turbines** page, and the log and CSV show which sides are reversed.

### 6. Change or remove the video

- **Change video** opens another video file. **From Drive** loads one from a Google Drive link.
- **Remove video** closes the video and goes back to the start screen. The video file on
  your computer is not touched, and the frames you saved are kept.
- **Edit tag** changes where new frames are saved. Frames already saved stay where they are.

### 7. Download

The **Turbines** page shows every turbine as 3 blades × 4 sides. Download the whole
turbine, one blade or one side as a zip.

![Turbine page](docs/screenshots/07-turbine.png)

The **Log** page has one row per video and blade side. The bin icon deletes an entry
together with its frames. **Export log as CSV** saves it as a spreadsheet.

![Inspection log](docs/screenshots/08-log.png)

---

## Output

A turbine zip looks like this:

```
WTG-07/
  Blade_1/
    LE/  WTG-07_Blade_1_LE_1.png  WTG-07_Blade_1_LE_2.png …
    TE/  …
    PS/  …
    SS/  …
  Blade_2/ …
  Blade_3/ …
  WTG-07_log.csv
```

Files are named `<Turbine>_Blade_<n>_<Side>_<number>.<png|jpg|webp>`, numbered from 1
within each blade side.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| `Space` | Play / pause |
| `←` `→` | Back / forward one frame |
| `Shift` + `←` `→` | Back / forward one second |
| `C` | Capture frame (`Shift + C` saves even a duplicate or a trimmed-away frame) |
| `I` / `O` | Start / end a cut (opens Trimming) |
| `Enter` | Save the tag in the tag dialog |
| `Esc` | Close the image viewer or the Drive dialog |

## Loading from Google Drive

Paste a Drive link into **Or load it from Google Drive** on the start screen, or press
**From Drive** while a video is open. The download starts straight away and the video
opens when it finishes.

- The file must be shared as **Anyone with the link** (Drive → right-click → **Share** →
  **Copy link**). Files limited to certain people or your organisation can't be fetched.
- Use the link of a single video (`drive.google.com/file/d/…`, `…/open?id=…`, `…/uc?id=…`),
  not a folder.
- This needs the app started with `start.bat`, `start.sh` or `python server.py`.
- The Drive file name is used for the automatic tag, the same as with a local file.

## Where your data is kept

Frames and the log are saved in the browser's own storage (IndexedDB) on this computer
only, and stay after you close the browser.

- Storage belongs to the address you open the app from. `http://localhost:8080`,
  `http://localhost:8081` and opening `index.html` directly are three separate stores,
  so use the same one each time.
- Clearing the browser's site data deletes the frames. Download each turbine's zip when it is finished.
- A PNG at 1080p is about 3 MB. Choose JPG under **Image output** for much smaller files.
  The Turbines page shows how much storage is used.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `python` is not recognised | Install Python 3 from python.org and tick "Add python.exe to PATH", or try `py server.py` on Windows. |
| The video doesn't play | Use MP4 (H.264) or WebM. Convert drone MOV/HEVC files with `ffmpeg -i input.mov -c:v libx264 -crf 18 output.mp4` |
| Saved frames are gone | You probably opened the app from a different address or port. Open it the same way as before. |
| The tag wasn't filled in | The file name has no side, blade or turbine in it. Rename the file (see the table above) or choose the tag by hand. |
| Google Drive link fails | Check that the file is shared as "Anyone with the link" and that the start window is still open. |

## Project files

```
index.html          page layout; links the stylesheet and scripts below
css/styles.css      all styles (light and dark theme)
js/core.js          shared constants, icons, app state, helpers, reverse numbering, browser storage
js/tag.js           tabs and the tag dialog, incl. reading turbine / blade / side from the file name
js/video.js         open, change and remove a video; load from Google Drive
js/trim.js          trimming: start / end, cuts, preview, filmstrip
js/capture.js       player, keyboard shortcuts, capture, duplicate detection, batch extract
js/pages.js         Extract, Turbines and Log pages
js/files.js         deleting, downloads and zips, image viewer
js/main.js          starts the app (loaded last)
server.py           small local server: serves the app and fetches videos from Google Drive links
start.bat, start.sh start server.py and open the app
vendor/jszip.min.js JSZip 3.10.1, builds the zip downloads (MIT licence)
docs/screenshots/   images used in this README (made with a generated demo video)
```

The scripts are plain `<script>` files (not ES modules), loaded in the order above,
so the app also works when `index.html` is opened directly from disk. No build step
is needed: edit a file and reload the page.

The fonts (IBM Plex) load from Google Fonts when you're online. Offline, the app uses
your system font and works the same.
