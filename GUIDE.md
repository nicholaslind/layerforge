# LayerForge user guide

This guide walks you through LayerForge from the first launch to a finished NFT collection. It is written for people who are new to generative art and NFTs. You do not need to install FFmpeg, Python, or any other extra tools.

LayerForge runs on your own computer. It is a local studio, not a website that stores your files in the cloud.

## What LayerForge does

A generative NFT collection is a set of unique pictures (or animations) built by stacking image layers. One layer might be a background, the next a body, the next eyes, and so on. LayerForge:

1. Lets you upload those layer images.
2. Lets you choose how often each image appears.
3. Shows a live preview.
4. Writes the finished collection, plus a metadata file for every item, into a folder you choose.

Metadata is the small JSON file that tells a marketplace the item’s name, description, image link, and traits.

## 1. Install and start the studio

### Windows

1. Install [Node.js 18 or newer](https://nodejs.org) if it is not already on the computer.
2. Double-click `start.bat`.

The first launch installs the app’s packages, starts the local server, and opens the studio in your browser.

### macOS or Linux

```bash
chmod +x start.sh
./start.sh
```

Or:

```bash
npm install
npm start
```

Then open [http://127.0.0.1:3847](http://127.0.0.1:3847) if the browser does not open by itself.

![Empty LayerForge studio on first launch](docs/images/01-studio-empty.png)

The empty studio has three columns:

- **Left:** layers, trait rules, and 1-of-1 specials
- **Middle:** live preview, trait picker, and metadata
- **Right:** collection, export, and metadata settings

## 2. Try the built-in demo first

If you want to see the whole flow before using your own art, click **Load Built-in Demo Pack**. LayerForge creates a tiny sample collection with the sample character, overlay traits, an animated sparkle overlay, and a soundtrack. It also rolls a preview automatically.

![Demo pack loaded with a live sample character preview](docs/images/02-demo-preview.png)

Use the demo to learn the buttons. When you are ready for your own collection, add your own layers instead.

## 3. Build your layers

### Add a layer

- Click the **image-plus** button to add a visual layer (backgrounds, bodies, hats, and so on).
- Click the **audio** button to add a soundtrack layer.

Give each layer a clear name, such as `Background` or `Eyes`.

### Add trait files

On each layer, click the drop zone or drag files onto it.

Supported visual files: `.png`, `.jpg`, `.webp`, `.gif`, `.mov`, `.mp4`  
Supported audio files: `.mp3`, `.wav`

Each uploaded file becomes a **trait**. The file name becomes the trait name. For example, `night.png` becomes **Night**. You can rename the trait later. The original file stays on your computer; LayerForge copies what it needs into its working folder.

A simple folder of source art might look like this:

```
My Collection/
  Character/
    sample-character.gif
    sample-character.png
  Overlay/
    halo.png
    spark.png
  Soundtrack/
    soft-chime.wav
```

LayerForge does not require that folder layout. It is only a tidy way to keep your source files. Upload each folder’s files into the matching layer.

### Layer order and stacking

The **bottom of the layer list is painted first**. Layers above it are painted on top.

Example:

1. Background (bottom of the list, painted first)
2. Body
3. Eyes
4. Accessory (top of the list, painted last)

Drag the grip handle on the left of a layer card to reorder it.

Transparent PNG files work best for anything that sits on top of another layer. A background can be fully opaque.

### Other layer controls

| Control | What it does |
| --- | --- |
| Collapse / expand chevron | Hides or shows that layer’s traits |
| Collapse all | Collapses or expands every layer |
| Eye icon | Hides the layer from previews and exports without deleting it |
| Layer name | Renames the layer |
| Trait count | Shows how many traits the layer has |
| Percent badge | Shows whether the layer’s chances add up to 100% |
| Trash icon | Deletes the layer |
| Allow None / Empty | Lets the generator sometimes skip this layer |
| None % | How often the layer is skipped, if None is allowed |
| Drop zone | Upload more trait files |
| Trait thumbnail, name, percent, X | Preview, rename, set rarity, or remove one trait |

For audio layers you also get volume, fade in, and fade out.

## 4. Set rarity (weights)

Each trait has a percentage. Those percentages are **locked**: typing `25` means that trait should appear about 25% of the time. LayerForge does not silently rescale the other traits for you.

Every visible layer should total **100%**. The badge turns mint when the total is exact, gold when it is under 100%, and rose when it is over 100%.

Example for a Background layer:

- Night: 40%
- Dawn: 35%
- Mint: 25%
- Total: 100%

If a layer allows **None**, include that chance in the 100%. The demo Overlay layer is 45% Halo + 25% Spark + 30% None = 100%.

![Overlay layer expanded so rarity percentages are visible](docs/images/03-layers-and-rarity.png)

You cannot generate a collection until every visible layer totals 100%. The studio will show a warning and name the layers that still need fixing.

## 5. Trait rules

Rules stop combinations that should never appear, or force combinations that must appear together.

Click **Add rule**, choose the rule type, pick Trait A and Trait B, then click **Save rule**.

![Add trait rule dialog](docs/images/04-trait-rule-modal.png)

### Never pair Trait A with Trait B

Use this when two traits clash.

Example: **Never pair Overlay / Spark with Overlay / Halo**. A sample character will not wear both at once.

### Only pair Trait A with Trait B

Use this when one trait only makes sense with another.

Example: **Only pair Overlay / Halo with Sparkles / Orbit Sparkles**. The halo overlay appears only when the sparkle overlay is also selected.

The demo pack already includes both of those rules. You can remove a rule with **Remove**.

## 6. 1-of-1 specials

A 1-of-1 is a finished artwork that should appear once in the collection, instead of being built from layers. Click **Add piece**, choose the image, and optionally pin it to a token ID. Leave the pin blank if LayerForge should place it automatically.

## 7. Preview combinations

The middle of the studio is the preview area.

| Control | What it does |
| --- | --- |
| **Roll Random Preview** | Picks a random valid combination and draws it |
| **Clear** | Clears only the preview image, DNA, rarity score, soundtrack playback, and live metadata. Layers, rarity percentages, rules, and settings stay as they are |
| **Play** | Starts or pauses preview audio |
| **Mute** | Mutes or unmutes preview audio |
| DNA | A short fingerprint of the current combination |
| Rarity | A live rarity score for the current combination |
| Manual Trait Picker | Lets you choose each layer by hand and refresh the preview |
| Live Metadata Preview | Shows the JSON that would be written for this preview |

![Preview after Clear: image and metadata are empty, layers stay in place](docs/images/09-preview-cleared.png)

After **Clear**, click **Roll Random Preview** again whenever you want a new combination.

![A new preview after rolling again](docs/images/10-preview-rerolled.png)

## 8. Collection settings

Open the **Collection** tab on the right.

![Collection settings tab](docs/images/08-collection-settings.png)

| Control | What it does |
| --- | --- |
| Collection name | The collection’s public name |
| Item name pattern | How each item is named. `#{id}` becomes `#1`, `#2`, and so on. You can also use `{collection}` |
| Description | The description written into metadata |
| Supply | How many items to generate |
| Start index | Whether numbering starts at 1 or 0 |
| Deterministic seed | A text seed. The same seed and settings recreate the same combinations |
| Duplicate-free DNA guarantee | Avoids repeating the same combination |
| Symbol (Metaplex) | Short ticker used by Solana / Metaplex metadata |
| Collection family | Optional family name used by XRPL XLS-24d metadata |

The callout under the duplicate-free checkbox estimates how many unique combinations your layers can make. If supply is higher than that number, lower the supply or add more traits.

## 9. Export settings

Open the **Export** tab.

![Export settings tab](docs/images/05-export-settings.png)

| Control | What it does |
| --- | --- |
| Output format | PNG, JPG, GIF, MP4, or MOV |
| JPG quality | Used only for JPG |
| MOV codec | H.264 or ProRes 4444 with alpha |
| GIF dithering | How GIF colors are reduced |
| Canvas resolution | 512, 1024, 1080, or custom width and height |
| FPS | Frames per second for animated exports |
| Duration | Match the longest layer, or use a fixed number of seconds |
| Seconds | Used when duration is fixed |
| Export static thumbnails | Writes a PNG still for animated items |
| Export paired audio files | Writes WAV files next to silent formats such as PNG or GIF |
| Worker concurrency | How many items to render at once. Keep this modest on a laptop |
| Output folder | Where the finished collection is written |
| Browse | Opens the folder picker |
| Desktop / Documents / Downloads | Quick folder shortcuts |
| Open Output Folder | Opens the chosen folder on your computer |

![Folder picker for the output folder](docs/images/11-folder-browser.png)

If you have audio layers and choose a silent format such as GIF, LayerForge reminds you that the soundtrack can be saved as paired `audio/` files, or you can switch to MP4/MOV to put sound in the video.

## 10. Generate the collection

1. Check that every visible layer totals 100%.
2. Choose the output folder.
3. Click **Generate Collection**.

The bar at the bottom shows progress, speed, and ETA. **Pause** holds the job. **Cancel** stops it. A small thumbnail of the current item appears in the dock.

When the job finishes, open the output folder. You should see:

```
Your Output Folder/
  media/           1.gif, 2.gif, ...
  thumbnails/      optional stills for animated exports
  audio/           optional paired audio
  metadata/        one JSON file per item, plus collection and rarity reports
  project.layerforge.json
```

ERC-1155 is the exception for metadata file names: those files use a 64-character hexadecimal ID, such as `000...001.json`, because that is how ERC-1155 token URIs are numbered.

## 11. Save and load your project

- **Save Project** writes `project.layerforge.json` into the output folder. That file stores layers, rarity, rules, and settings. It does not replace your exported images.
- **Load Project** opens a saved `.json` project so you can continue later.

## 12. Every top-bar button

| Button | What it does |
| --- | --- |
| Load Built-in Demo Pack | Loads the sample character collection and rolls a preview |
| Save Project | Saves the current project JSON |
| Load Project | Loads a saved project JSON |
| Generate Collection | Renders the full collection into the output folder |

## 13. Metadata standards

Open the **Metadata** tab and choose a standard. The live preview updates to match. XRP / XRPL XLS-24d is the default.

![Metadata tab with XRPL XLS-24d selected](docs/images/06-metadata-xls24d.png)

Pick the standard that matches the chain or marketplace you will mint on.

| Option | What it is | When to pick it |
| --- | --- | --- |
| **XRPL XLS-24d (default)** | The XRP Ledger art metadata format. This is the XRP default. | You are minting on XRPL, including launchpads such as SentX |
| **OpenSea / ERC-721** | The common Ethereum-style JSON used by OpenSea and many ERC-721 collections | You are minting ERC-721 tokens for OpenSea or a similar marketplace |
| **Solana / Metaplex** | Metaplex JSON with `symbol`, `attributes`, and `properties.files` | You are minting on Solana |
| **Hedera HIP-412 (v2.0.0)** | Hedera’s NFT schema. Includes `name`, `creator`, `description`, `image`, MIME `type`, `format: "HIP412@2.0.0"`, `properties`, `attributes`, and a `files` array | You are minting on Hedera |
| **Cardano CIP-25** | Cardano’s `721 → policy_id → asset_name` metadata. Includes name, image, mediaType, description, files, and attributes | You are minting native Cardano NFTs. Set **Cardano policy ID** to your real policy ID before minting |
| **Tezos TZIP-21** | Tezos rich metadata with `artifactUri`, `displayUri`, `thumbnailUri`, `decimals: 0`, `isBooleanAmount`, `creators`, `formats`, and name/value attributes | You are minting on Tezos |
| **Algorand ARC-3** | Algorand’s off-chain JSON with `image_mimetype` and trait `properties` | You are minting Algorand NFTs that point at a JSON metadata file |
| **Algorand ARC-69** | Algorand’s compact on-chain style JSON with `standard: "arc69"`, `mime_type`, and `properties` | You need ARC-69 note metadata for Algorand |
| **ERC-1155** | OpenSea-style fields, with metadata files named by a 64-character hex token ID | You are minting ERC-1155 tokens |
| **Stellar SEP-39** | Stellar NFT JSON with name, description, `url` / `image`, and attributes | You are minting classic Stellar NFTs and want SEP-39 style metadata |

Other Metadata tab controls:

| Control | What it does |
| --- | --- |
| Creator | Artist or studio name used by HIP-412 and TZIP-21 |
| Cardano policy ID | Placeholder policy ID for CIP-25. Replace it with your real policy ID |
| Base IPFS CID / URI | The folder address used to build image links in metadata |
| Current base URI / New base URI | After files are pinned, rewrite every metadata file without re-rendering images |
| Update Metadata Base URI | Runs that rewrite |

![CIP-25 selected, showing the Cardano policy ID field](docs/images/07-metadata-cip25.png)

## 14. IPFS in plain language

NFTs usually do not store the picture itself on the blockchain. They store a link. **IPFS** is a common way to host those pictures and JSON files.

A **CID** is a content ID: a fingerprint-like address for a file or folder on IPFS. If the files change, the CID changes. That is useful because buyers can tell the files were not swapped later.

LayerForge builds image links like this:

```
ipfs://YOUR_CID/media/1.png
```

or, if you paste a full base URI:

```
ipfs://YOUR_CID/media/1.gif
ipfs://YOUR_CID/thumbnails/1.png
ipfs://YOUR_CID/metadata/1.json
```

The default value, `ipfs://REPLACE_WITH_MEDIA_CID`, is only a placeholder.

### If a marketplace or launchpad pins files for you

You can leave the placeholder as it is, or leave the field blank, when you upload through a marketplace or launchpad that pins to IPFS for you. One example is **SentX’s XRPL On-Demand launch**. Those tools take your exported folder, upload it, and write the real links themselves.

### If you pin the files yourself

If you use a pinning service such as **Pinata** or **Filebase**:

1. Generate the collection.
2. Upload the `media/` folder, and `thumbnails/` or `audio/` if you exported those.
3. Copy the CID or `ipfs://...` folder URI you get back.
4. Paste it into **Base IPFS CID / URI** before generating, **or** generate first and then use **Update Metadata Base URI**:
   - Current base URI: the old placeholder, such as `ipfs://REPLACE_WITH_MEDIA_CID`
   - New base URI: your real CID, such as `ipfs://bafy...`
5. Click **Update Metadata Base URI**. LayerForge rewrites the JSON files. It does not re-render the images.

## 15. A simple start-to-finish checklist

1. Start LayerForge and open the studio.
2. Add layers, or load the demo pack.
3. Upload traits and set each layer to 100%.
4. Add any trait rules or 1-of-1 pieces.
5. Roll a preview. Use **Clear** if you want the preview area empty again.
6. Fill in collection name, supply, and description.
7. Choose format, size, and output folder.
8. Choose the metadata standard for your chain.
9. Decide whether you will pin to IPFS yourself or let a launchpad do it.
10. Click **Generate Collection**.
11. Check `media/` and `metadata/` in the output folder.
12. Save the project if you want to come back later.

If something looks wrong, roll another preview, confirm the stacking order, and confirm every layer totals 100%. Those three checks solve most first-collection problems.
