# Changelog

## December 28, 2026

I retired Voxel Sprites and closed the hosted demo. Version 0.2.0 is the final
release. Existing installs still work. You can [run the demo locally](README.md#the-demo)
to make and download sprite sheets.

## 0.2.0

- Read one animation frame at a time. `readVox(bytes)` opens frame 0. Use `readVox(bytes, { frame: 3 })` for frame 3.
- Skip hidden objects and hidden layers when importing a scene.
- Report missing data and broken references instead of returning an incomplete model.

## 0.1.2

Export large models to MagicaVoxel faster. On a Mac, the writer exported
[a million blocks 9.7 times faster](README.md#export-time).

## 0.1.1

Bake a model again after you edit it to see updated blocks, colors, and shadows.
Sparse models now skip empty space. See [mesh build times](README.md#mesh-build-time).
