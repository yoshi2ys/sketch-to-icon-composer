var sketch = require('sketch')
var UI = require('sketch/ui')

// Icon Composer canvas sizes: 1024 for iPhone/iPad/Mac, 1088 for Apple Watch.
var ICON_COMPOSER_CANVAS_SIZES = [1024, 1088]

function onRun() {
  copyLayers(1)
}

function onRun2x() {
  copyLayers(2)
}

function copyLayers(scale) {
  var document = sketch.getSelectedDocument()
  if (!document) {
    UI.message('⚠️ No document open')
    return
  }

  var iconFrame = resolveTargetFrame(document.selectedLayers.layers)
  if (!iconFrame) {
    UI.message('⚠️ Select an icon frame (or a layer inside one) first')
    return
  }

  if (iconFrame.layers.filter(isExportableChild).length === 0) {
    UI.message('⚠️ The selected frame has no visible layers to export')
    return
  }

  var exportDir = makeExportDirectory(iconFrame.name)
  if (!exportDir) {
    UI.message('⚠️ Could not create the export folder')
    return
  }

  var exported = exportChildrenAtFullFrame(iconFrame, exportDir, scale)

  var fileManager = NSFileManager.defaultManager()
  var missing = exported.filter(function (item) {
    return !fileManager.fileExistsAtPath(item.path)
  })
  if (missing.length > 0) {
    UI.message('⚠️ Export failed for ' + missing.length + ' layer(s) — see ' + exportDir)
    return
  }

  if (scale !== 1) {
    var unscaled = exported.filter(function (item) {
      return item.format === 'svg' && !scaleSVGFile(item.path, scale)
    })
    if (unscaled.length > 0) {
      UI.message('⚠️ Could not scale ' + unscaled.length + ' SVG file(s) — see ' + exportDir)
      return
    }
  }

  var paths = exported.map(function (item) {
    return item.path
  })
  if (!copyFilesToClipboard(paths)) {
    UI.message('⚠️ Could not copy to clipboard — files are in ' + exportDir)
    return
  }

  UI.message(
    '✓ ' + exported.length + ' layer(s) copied at @' + scale + 'x' + outputSizeNote(iconFrame, scale) +
    ' (' + formatSummary(exported) + ')'
  )
}

// The selected frame itself, or the nearest frame containing the selection.
// In the JS API (as of Sketch 2026.1) a top-level Frame is `Artboard` and a
// nested Frame is a `Group` with `isFrame === true` — there is no `Frame`
// type. Graphics (`isGraphicFrame`) are content, not a target frame.
function resolveTargetFrame(selectedLayers) {
  for (var i = 0; i < selectedLayers.length; i++) {
    var layer = selectedLayers[i]
    while (layer) {
      if (isFrameLike(layer)) return layer
      layer = layer.parent
    }
  }
  return undefined
}

function isFrameLike(layer) {
  if (layer.type === 'Artboard') return true
  return layer.type === 'Group' && layer.isFrame === true && layer.isGraphicFrame !== true
}

// Slices and hotspots are export metadata, not artwork; hidden layers would
// only produce empty SVGs.
function isExportableChild(layer) {
  return !layer.hidden && layer.type !== 'Slice' && layer.type !== 'HotSpot'
}

// SVG unless the layer's export presets ask for PNG and not for SVG. Preset
// sizes are ignored: every file has to share the frame's output size.
function exportFormatFor(layer) {
  var presets = layer.exportFormats.map(function (preset) {
    return preset.fileFormat
  })
  return presets.includes('png') && !presets.includes('svg') ? 'png' : 'svg'
}

// Exports each child at full frame size: put one duplicate of the frame on an
// export canvas, then for each exportable child reveal only that child and
// export the canvas, so every file covers the frame bounds and the child keeps
// its position (hidden layers are excluded from exports). Filenames get a
// zero-padded z-order prefix (0 = backmost): Icon Composer 27 puts the
// first file at the bottom of the stack, so back-to-front here matches
// Sketch's stacking order there.
function exportChildrenAtFullFrame(iconFrame, exportDir, scale) {
  var canvas = new sketch.Group.Frame({ name: iconFrame.name, parent: iconFrame.getParentPage() })
  var dup
  try {
    dup = iconFrame.duplicate()
    placeOnExportCanvas(dup, canvas)

    // Pick the children before hiding everything — the filter reads `hidden`.
    // `dup.layers` is back-to-front, so prefix 0 is the backmost.
    var children = dup.layers.filter(isExportableChild)
    var padWidth = String(children.length - 1).length
    dup.layers.forEach(function (layer) {
      layer.hidden = true
    })

    return children.map(function (child, position) {
      var format = exportFormatFor(child)
      var fileName = String(position).padStart(padWidth, '0') + '_' + sanitizeName(child.name) + '.' + format
      child.hidden = false
      sketch.export(canvas, {
        output: exportDir,
        filename: fileName,
        formats: format,
        scales: String(scale),
        trimmed: false,
        overwriting: true
      })
      child.hidden = true
      return { path: exportDir + '/' + fileName, format: format, layerName: child.name }
    })
  } finally {
    if (dup) dup.remove()
    canvas.remove()
  }
}

// Sketch grows an export past the frame for a fractional position, unclipped
// overflow, or the frame's own shadow, which would shift layers in Icon
// Composer. The canvas is an unstyled frame at whole coordinates that clips to
// a plain rectangle. The duplicate keeps its corner radii because layers with
// concentric corners derive theirs from it, so it must not clip.
function placeOnExportCanvas(frameLayer, canvas) {
  var bounds = { x: 0, y: 0, width: frameLayer.frame.width, height: frameLayer.frame.height }
  canvas.frame = bounds
  canvas.style.fills = []
  canvas.clipsContents = true

  frameLayer.parent = canvas
  frameLayer.frame = bounds
  frameLayer.clipsContents = false
  frameLayer.style.fills = []
  frameLayer.style.borders = []
  frameLayer.style.shadows = []
  frameLayer.style.innerShadows = []
  frameLayer.style.blurs = []
}

// Sketch ignores `scales` for SVG exports, so enlarge the root element's width
// and height instead. The viewBox stays at the frame bounds, which scales
// strokes, radii, and gradients along with the geometry.
function scaleSVGFile(path, scale) {
  var contents = NSString.stringWithContentsOfFile_encoding_error(path, NSUTF8StringEncoding, nil)
  if (!contents) return false
  var scaled = scaleSVGRootSize(String(contents), scale)
  if (!scaled) return false
  return !!NSString.stringWithString(scaled).writeToFile_atomically_encoding_error(
    path,
    true,
    NSUTF8StringEncoding,
    nil
  )
}

// Returns null unless the root has a viewBox and both dimensions.
function scaleSVGRootSize(svg, scale) {
  var root = svg.match(/<svg\b[^>]*>/)
  if (!root || !/\sviewBox="/.test(root[0])) return null
  var replacements = 0
  var scaledRoot = root[0].replace(/(\s(?:width|height)=")([\d.]+)/g, function (match, prefix, value) {
    replacements += 1
    return prefix + Number(value) * scale
  })
  if (replacements !== 2) return null
  return svg.slice(0, root.index) + scaledRoot + svg.slice(root.index + root[0].length)
}

function makeExportDirectory(frameName) {
  var dir =
    String(NSTemporaryDirectory()) + 'SketchToIconComposer/' + sanitizeName(frameName) + '-' + Date.now()
  var created = NSFileManager.defaultManager().createDirectoryAtPath_withIntermediateDirectories_attributes_error(
    dir,
    true,
    nil,
    nil
  )
  return created ? dir : null
}

// "/" would create subfolders on export and ":" is unsafe in filenames.
function sanitizeName(name) {
  var safe = String(name).replace(/[/:]/g, '-').trim()
  return safe.length > 0 ? safe : 'Layer'
}

function copyFilesToClipboard(paths) {
  // A raw JS array does not reliably bridge to NSArray — wrap it explicitly.
  var urls = paths.map(function (path) {
    return NSURL.fileURLWithPath(path)
  })
  var pasteboard = NSPasteboard.generalPasteboard()
  pasteboard.clearContents()
  return !!pasteboard.writeObjects(NSArray.arrayWithArray(urls))
}

// PNG layers are named so that a leftover export preset is easy to spot.
function formatSummary(exported) {
  var pngNames = exported
    .filter(function (item) {
      return item.format === 'png'
    })
    .map(function (item) {
      return item.layerName
    })
  var svgCount = exported.length - pngNames.length
  var parts = []
  if (svgCount > 0) parts.push(svgCount + ' SVG')
  if (pngNames.length > 0) parts.push(pngNames.length + ' PNG: ' + pngNames.join(', '))
  return parts.join(', ')
}

function outputSizeNote(iconFrame, scale) {
  var width = iconFrame.frame.width
  var height = iconFrame.frame.height
  if (isCanvasSize(width * scale, height * scale)) return ''

  var otherScale = scale === 1 ? 2 : 1
  var advice = isCanvasSize(width * otherScale, height * otherScale)
    ? 'use @' + otherScale + 'x for this frame'
    : 'Icon Composer expects ' + ICON_COMPOSER_CANVAS_SIZES.join(' or ') + ' square'
  return ' (output is ' + width * scale + '×' + height * scale + ' — ' + advice + ')'
}

function isCanvasSize(width, height) {
  return width === height && ICON_COMPOSER_CANVAS_SIZES.includes(width)
}
