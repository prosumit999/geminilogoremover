# Gemini Logo Remover Desktop

An open-source desktop app for removing the **visible Gemini sparkle** from images on your own computer. Add one image or a batch, choose a destination folder, and process the files locally. The app uses the website’s high-effort AI-assisted engine.

The website address is not configured yet. Once the public domain is available, add its link here before publishing this README.

## Features

- Process one image or a batch; images are handled sequentially with no fixed batch count limit.
- Drag and drop files or use the file picker. Supported inputs are PNG, JPEG and WebP, up to 20 MB and 8192 pixels per side.
- Save to a folder you choose. Existing files are never overwritten; duplicate names receive a numbered suffix.
- Preview each saved image beside its original with the eye button and comparison slider.
- View per-image status, batch progress and an estimated remaining time based on completed images; retry failed files and review successful conversions in Settings.
- Open the destination folder from Settings, or permanently empty it after confirming a warning. Emptying removes all files and subfolders, including files created elsewhere.
- Remember the destination and up to 1,000 successful conversions locally. No account or image upload is required.
- Process MP4, MOV, WebM, and GIF files locally. Frames stream directly from the decoder to the encoder, with up to two frames processed concurrently. Choose automatic detection or select a fixed logo area for cleanup. Output is a constant-frame-rate MP4 with the first audio track or an animated GIF. Processing can be slow and needs temporary disk space; variable timing, extra audio tracks, subtitles, and metadata are not preserved. Review results: detection is heuristic and can miss a logo or alter unmarked areas.

If the engine finds no watermark or cannot remove it, the app saves an unchanged copy with an `-original` suffix and reports the result. Only successful removals appear in conversion history. JPEG and WebP re-encoding can change image quality or metadata. Always keep the original and review the result. The app targets the visible logo; it does not claim to remove or detect invisible SynthID watermarks.

## Requirements

- Node.js 22.12 or newer and pnpm 11.
- A supported Electron desktop environment. Initial dependency installation may require an internet connection to download Electron.

From the `desktop` directory:

```sh
pnpm install --frozen-lockfile
pnpm start
```

Choose or drop images, select **Remove watermarks**, and choose an output folder when prompted. You can change the folder under **Settings**. The app processes images on the device and does not upload them for removal.

## Build and test

```sh
pnpm test       # unit tests
pnpm build      # build the renderer and image worker
pnpm package    # create an unpacked application in out/
pnpm make       # create a ZIP distributable in out/make/
```

Electron Forge builds a ZIP for the host operating system and architecture by default. Build and test releases on each target platform. Installers, automatic updates, code signing and macOS notarization are not configured. Unsigned applications may be blocked or require additional steps on users' computers. Test the archive and its image workflow on a clean machine before distributing it.

If Electron prints Node.js option errors instead of opening a window, check that `ELECTRON_RUN_AS_NODE` is not set in your shell.

## Privacy and storage

Processing runs in a local worker and images are not uploaded. The approximately 28 MB MI-GAN model and FFmpeg tools are bundled with the application, so image and video processing do not require an internet connection. Intermediate video frames are streamed in memory; the encoded output is temporarily stored in the system temporary directory during processing and normally removed afterwards. Files are written only to the selected output folder. The destination path, filenames, and conversion dates are stored in `settings.json` under Electron's per-user application-data directory. Removing the app does not necessarily remove these per-user settings or your saved outputs.

## Renderer structure

The desktop renderer starts at `src/renderer/index.js`. Its modules separate navigation and settings (`settings.js`), image processing and comparison (`images.js` and `image-preview.js`), and video input, detection, selection and processing (`video.js` and the `video-*` modules). `dom.js` contains the shared element lookup helper. The image and video workers and the Electron main process remain in `src/`.

## Contributing

Issues and pull requests are welcome. Run `pnpm test` and `pnpm build`, describe the change and how you verified it, and avoid sharing private images in public reports. This project is independent and is not affiliated with or endorsed by Google.

## License and attribution

The desktop project is available under the [MIT License](LICENSE). Watermark detection uses the PlayerYK implementation adapted from [`gemini-watermark-remover`](https://github.com/GargantuaX/gemini-watermark-remover); see [the third-party notice](public/THIRD_PARTY_LICENSE.txt). Image processing uses the bundled [MI-GAN ONNX model](https://huggingface.co/andraniksargsyan/migan), whose model card identifies an MIT license, and the ONNX Runtime Web library, whose license is included in [the ONNX Runtime notice](public/ONNX_RUNTIME_LICENSE.txt). The locally bundled Inter font is covered by [its license](public/INTER_LICENSE.txt).

Bundled FFmpeg binaries are distributed under the [GNU GPL version 3 or later](public/FFMPEG_GPL_LICENSE.txt), separately from the application code. The ffmpeg-static binary and its corresponding source information are available from [ffmpeg-static](https://github.com/eugeneware/ffmpeg-static) and [its binary releases](https://github.com/eugeneware/ffmpeg-static/releases). The bundled ffprobe-static binary and its source information are available from [ffprobe-static](https://github.com/derhuerst/ffprobe-static). Check binary availability and licensing for each target before publishing a release.
