# Sketch to Icon Composer

Copy your icon's layers from Sketch and paste them into Apple's
[Icon Composer](https://developer.apple.com/icon-composer/), already in position
and in the right order. No exporting layers one by one, and no realigning.

## Install

Requires Sketch 2026.1 or later. Layer order is matched to Icon Composer 27.

1. Download `SketchToIconComposer.sketchplugin.zip` from the
   [latest release](https://github.com/yoshi2ys/sketch-to-icon-composer/releases/latest).
2. Unzip it and double-click `SketchToIconComposer.sketchplugin`.

## Use

1. In Sketch, select your icon's frame. If your icon contains other frames,
   select the outermost one.
2. Choose **Plugins → Copy for Icon Composer**, then pick the size that matches
   your frame:

   | Your frame | Choose |
   | --- | --- |
   | 1024 × 1024 | **Copy Layers @1x** |
   | 512 × 512 (such as Sketch's iOS icon template) | **Copy Layers @2x** |

3. Paste into Icon Composer.

For Apple Watch icons, use @1x with a 1088 × 1088 frame or @2x with a
544 × 544 frame.

## Prepare your layers

- **Group what belongs together.** Each top-level layer or group in the frame
  becomes one layer in Icon Composer.
- **Hide what you don't need.** Hidden layers aren't copied.
- **Set the background in Icon Composer.** The frame's own background, border,
  effects, and rounded corners aren't copied. Icon Composer adds the icon shape
  for you.

## Use PNG for specific layers

Layers are copied as SVG, so they stay sharp at any size. If a layer doesn't
look right as SVG, add a PNG export preset to it in Sketch, and the plugin will
copy that layer as PNG. You don't need to change the preset's size.

Add the preset to a top-level layer or group. Presets on layers inside a group
have no effect.

If a layer has both PNG and SVG presets, it's copied as SVG.

---

This is an unofficial plugin and isn't affiliated with Apple or Sketch.
