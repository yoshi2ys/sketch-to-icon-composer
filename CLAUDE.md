# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A raw Sketch plugin (`.sketchplugin` bundle, no skpm, no build step) that exports each top-level layer of a selected icon frame as a **full-frame** SVG (or PNG, per layer) and copies the files to the clipboard, ready to paste into Apple's [Icon Composer](https://developer.apple.com/icon-composer/) as individual layers.

Under `SketchToIconComposer.sketchplugin/Contents/Sketch/`:
- `manifest.json`: commands and the *Copy for Icon Composer* submenu.
- `command.js`: all logic. Entry points are `onRun` (*Copy Layers @1x*) and `onRun2x` (*Copy Layers @2x*).

Command `identifier`s stay fixed even when the menu names change.

## Verifying changes

There is no compiler or test suite.

```sh
node --check SketchToIconComposer.sketchplugin/Contents/Sketch/command.js
python3 -m json.tool SketchToIconComposer.sketchplugin/Contents/Sketch/manifest.json
```

- **Export behavior** can be checked through the Sketch MCP server (`run_code`): build layers without adding them to a document, call `sketch.export` into a temporary directory, and inspect the files.
- **The full command** (menu, clipboard, import into Icon Composer) needs a person. Ask Yoshi to run it, and don't claim it is verified from the checks above.
- **Sketch runs its installed copy**, in `~/Library/Application Support/com.bohemiancoding.sketch3/Plugins/`. Double-clicking the bundle installs a copy that does not follow edits in this repository, so compare it with `diff -r` before asking for a test, and reinstall if it differs.

## Constraints

**Runtime is CocoaScript, not Node.** `command.js` mixes the Sketch JS API with bridged Objective-C calls (`NSFileManager`, `NSPasteboard`, `NSString`, `nil`). Node APIs such as `fs` are unavailable, and `disableCocoaScriptPreprocessor: true` rules out `@import` and macros. Match the existing `var`/`function` style.

**Full-frame export** (`exportChildrenAtFullFrame`): put one duplicate of the frame on an export canvas, hide all children, then reveal one child at a time and export **the canvas**, not the child. Every file covers the same bounds, so layers keep their positions in Icon Composer. Filter the children *before* hiding them, because `isExportableChild` reads `layer.hidden`. Keep the `finally` that removes the duplicate and the canvas.

**Export canvas** (`placeOnExportCanvas`): Sketch exports a rect larger than the frame when the frame's position is fractional, unclipped content overflows, or the frame has a shadow. The canvas is an unstyled frame at whole coordinates that clips to a plain rectangle, and the duplicate's own fills, borders, and effects are cleared. Don't reset the duplicate's corner radii: layers with concentric corners derive theirs from it.

**@2x**: `sketch.export` ignores `scales` for SVG, so `scaleSVGFile` multiplies the root `width` and `height` and leaves the `viewBox` alone. PNG uses `scales`.

**Filenames**: pass `filename` with its extension. Sketch strips whatever follows the last dot, which would cut a layer name such as `v1.5`.

**Format per layer** (`exportFormatFor`): SVG by default; PNG when the layer's export presets include PNG and not SVG. Preset sizes are ignored so that every file has the same output size.

**Filename order is a contract with Icon Composer.** Files are named `<n>_<LayerName>` with a zero-padded prefix where **0 = backmost**, matching `dup.layers` and the clipboard order. Icon Composer 27 puts the first file at the bottom of the stack. Don't change the scheme without checking its import order again.

**Frame detection** (`isFrameLike`): the Sketch JS API has no `Frame` type. A top-level Frame is an `Artboard`, a nested Frame is a `Group` with `isFrame === true`, and a Graphic is a `Group` with `isGraphicFrame === true` (content, not a target).

## Releasing

1. Bump `version` and `bundleVersion` in `manifest.json`.
2. Push a `v<version>` tag. It must equal the manifest `version`, or the Release workflow fails.

The workflow zips the plugin and publishes a GitHub Release with the `appcast.json` that Sketch uses for updates.
