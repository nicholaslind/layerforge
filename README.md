# LayerForge

LayerForge is a local, all-in-one generative NFT collection studio. Build layered traits, preview combinations live, and export huge multi-format collections (PNG, JPG, animated GIF, MP4, MOV) with XRPL XLS-24d, OpenSea, Metaplex, and other chain metadata — without installing FFmpeg, Python, or any other system tools.

Everything runs on your computer. The studio writes files directly to a folder you choose. It is not a hosted web app.

New to LayerForge? Read the [beginner user guide](GUIDE.md).

## Run on Windows 10/11

1. Install [Node.js 18+](https://nodejs.org) if it is not already on the machine.
2. Double-click `start.bat`.

The first launch runs `npm install`, starts the local server, and opens the studio in your browser.

You can also use a terminal:

```bat
npm install
npm start
```

Then open [http://127.0.0.1:3847](http://127.0.0.1:3847) if the browser does not open automatically.

## Run on macOS or Linux

```bash
chmod +x start.sh
./start.sh
```

Or:

```bash
npm install
npm start
```

## Five-second test drive

Click **Load Built-in Demo Pack**. LayerForge generates a tiny sample collection with the sample character GIF, overlay layers, an animated sparkle overlay, and a WAV soundtrack. Roll a preview, then generate a small collection into the output folder. The [user guide](GUIDE.md) walks through every screen, button, and metadata option.

## What you can do

- Create, rename, hide, collapse, delete, and drag-and-drop reorder layers
- Upload visual traits (`.png`, `.jpg`, `.webp`, `.gif`, `.mov`, `.mp4`) and audio traits (`.mp3`, `.wav`)
- Type locked rarity percentages for each trait, with a live layer total, optional empty-layer chance, exclusion rules, dependency rules, and 1-of-1 specials
- Roll a random preview or pick traits by hand, with DNA hash, rarity score, and live metadata
- Clear the live preview back to its empty baseline without changing layers or settings
- Export PNG, JPG, GIF (FFmpeg two-pass `palettegen` / `paletteuse`), MP4, or MOV
- Mux audio into MP4/MOV, or write paired audio files beside silent formats
- Write metadata to `metadata/` as XLS-24d (default), OpenSea / ERC-721, Metaplex, Hedera HIP-412, Cardano CIP-25, Tezos TZIP-21, Algorand ARC-3 / ARC-69, ERC-1155, or Stellar SEP-39
- Update every metadata base URI after an IPFS upload without re-rendering
- Save and load `project.layerforge.json`
- Generate with a live progress bar, items/sec, ETA, pause, and cancel

## Output layout

```
Your Output Folder/
  media/           1.gif, 2.gif, ...
  thumbnails/      optional 1.png stills for animated exports
  audio/           optional paired WAV files for silent formats
  metadata/        1.json, 2.json, _collection.json, _rarity_report.json, _rarity_report.csv
  project.layerforge.json
```

## Bundled tools

`npm install` pulls platform binaries for:

- `sharp` — image compositing
- `ffmpeg-static` — GIF/video/audio encoding
- `ffprobe-static` — media inspection

No separate FFmpeg or Python install is required.

## Tests

```bash
npm test
```

## License

MIT
