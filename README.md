# Fieldstrip

A photo editor in the browser, built around strong styles, quick edits and grain. Photos never leave the device.

This is a draft of the interface. The picture is painted by a simple stand-in, on a screen-sized copy of the photo. Export isn't built yet.

## The camera

The controls live in a 3D camera at the bottom of the page. Click it and it comes apart, with a menu for each part. Close it, or press Escape, and it packs away so the photo gets the room back.

- **Filter:** the style, its shift and its strength
- **Lens:** contrast, warmth and saturation
- **Shutter:** exposure, highlights and shadows
- **Film:** grain
- **Body:** the photo's details, the finish (Khaki or Silver), and starting over

Drag the open camera to turn it.

## Running it

```
pnpm install
pnpm dev
```

`pnpm build` typechecks and builds.

## Files

- `src/main.ts`: puts the page together; the top bar, undo, compare, opening photos
- `src/stage.ts`: the photo and its measurements
- `src/strip.ts`: the photo in every style
- `src/camera.ts`: the camera in the dock: opening, shutting, turning and picking up its parts
- `src/model.ts`: the camera's shape, and where each part slides to
- `src/finish.ts`: the colours of each finish, for the camera and the page
- `src/raster.ts`: draws the camera in dithered pixels
- `src/panel.ts`: the tone chart and the menu for each camera part
- `src/look.ts`: every setting, and where each one starts
- `src/styles.ts`: the styles, as lists of tones and colours to edit by hand
- `src/preview.ts`: the stand-in that paints a look
- `src/photo.ts`: opens a photo and shrinks it; also draws the test card
- `src/icons.ts`: pixel icons, one character per pixel
