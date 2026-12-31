# Fieldstrip

A photo editor in the browser, built around strong styles, quick edits and grain. Photos never leave the device.

The photo you're on, its edits and its history are kept in the browser, so a refresh or a closed tab brings them back. **Recent** holds the last 20 photos you worked on: press one to go back to it, with its edits and history just as you left them, or its × to remove it. They live in this browser alone, and clearing its site data clears them, so keep your originals. If the browser runs short of room, it keeps fewer.

## Photos it opens

With nothing to bring back, it asks for a photo: drop one anywhere, or click to choose a file.

- **Everyday photos:** JPEG, PNG, WebP, AVIF, GIF and BMP, as far as the browser can
- **HEIC**, as iPhones shoot, and **TIFF**
- **RAW**, from most cameras: Sony ARW, Canon CR2 and CR3, Nikon NEF, Fujifilm RAF, Panasonic RW2, Olympus ORF, Pentax PEF, DNG and more

A RAW takes a few seconds to develop. It starts out with much the same brightness and colours as the picture the camera made of it, and keeps more light than a screen can show, so **Exposure** and **Highlights** can bring back a sky that a JPEG would have lost. Merged into a trichrome, it's treated as an ordinary photo.

RAWs are read by [LibRaw](https://www.libraw.org), through [LibRaw-Wasm](https://github.com/ybouane/LibRaw-Wasm), under the LGPL 2.1; HEICs by [libheif](https://github.com/strukturag/libheif), through [libheif-js](https://github.com/catdad-experiments/libheif-js), under the LGPL 3.0; and TIFFs by [UTIF](https://github.com/photopea/UTIF.js), under the MIT licence. Each only loads when it's needed.

## Trichrome

Open or drop three shots of the same scene together, and they merge into one photo: red from the first, green from the second and blue from the third, in the order of their file names. Whatever stayed still keeps its own colours, and whatever moved, such as waves, clouds or people, comes apart into bright ones. It's how some of the first colour photos were made, and what a Harris shutter does.

The **Trichrome** slots in the camera's Body menu hold the red, green and blue shots.

- **Fill:** press an empty slot to choose its photo. On an ordinary photo, the other two colours come from the photo itself. Choose three together to start afresh
- **Move:** press a full slot, then drag on the photo. The arrow keys nudge it by a pixel, or by ten with Shift. Double-click the slot to line it up again
- **Swap:** drag one slot onto another
- **Remove:** press its ×. That colour stays dark until you fill the slot again

Shots taken by hand are lined up first, for sliding, turning and a little zoom, and the edges they don't share are trimmed. If one came out a little brighter than the others, it's dimmed to match. A tripod or a quick burst still works best. The merged photo is edited like any other, and all its shots are kept with it.

## The grain

Film grain isn't laid over the picture; the picture is made of it. When the page opens, it scatters thousands of lumpy crystals until a patch of film is full. Brighter tones develop more of those same crystals, so the grain is strongest in the middle tones and leaves pure black and white clean. The graphics card then develops the photo through that patch, once for brightness and once for each colour.

- **Amount, Size:** size is a share of the photo, so small and large copies of it match
- **Roughness:** from fine, even crystals to clumps
- **Colour:** how far each colour's grain strays from the others; black and white styles have none
- **Format:** 16mm is coarser than 35mm, and 120 is finer
- **Speckle** adds the grain before the style's colours, so it bursts into flecks, or plain ones where the style keeps the photo's own colours; **Dither** is a printed dot pattern

Shrinking a photo averages its grain away. Click the photo, or pinch it, to see the grain at its true size.

## Zoom

- **Scroll on the photo:** up to zoom in, down to zoom out, towards the pointer. It stops off at true size on the way past
- **Compare**, in its own bar above the tools, shows the original. Click it to start, and again to stop. Point at it, or tap it, to pick how. Hold `\` for a quick look at the original at any time
    - **Toggle:** the original in place of your edits, until you change something
    - **Side by side:** the original on the left and your edits on the right, zooming and moving together
    - **Slide:** drag the line across the photo, with the original to its left

    All three carry on while you crop, turn or straighten in Body

- **Pan**, on the tool bar, is the tool to start with: up close, drag to move the photo about. Hold Space to borrow it
- **Zoom**, below it, works two ways. Point at it, or tap it, to open them beside it. Hold Z to borrow it
    - **Scrub:** drag right to zoom in and left to zoom out, about the spot you grabbed
    - **Box:** drag a box round something to fill the stage with it
- **Grab**, below that, changes the light where you point. Drag up on the photo to lighten tones like the one you're on, or down to darken them. Dark ones move Shadows, light ones Highlights and those between Midtones. Hold G to borrow it
- **By touch:** two fingers zoom and move the photo, stopping off at true size, and a finger resting on it shows the original. Once zoomed, one finger moves it too
- **On phones** there's no Pan, Zoom or Side by side. Press Grab again to put it down
- **The zoom button:** shows the size now. Phones go without it. Click it, or click the photo with a mouse, for true size and back

While the camera's body is in hand, the photo stays fitted for cropping.

## Framing

- **Turn:** drag from anywhere outside the photo, round it. Let go and it snaps to the nearest quarter turn
- **Flip:** drag from one side of the photo across to the other, or from top to bottom. Past half way it goes over; short of that it falls back
- **Crop:** pick up the camera's body, then drag the edges and corners, or slide the crop about. Press a shape twice to stand it on its side. **Free** goes back to the crop you had before you picked a shape. The **lock** beside its name keeps whatever proportions the crop has as you drag it. A shape is always locked; unlock it to carry on from there by hand
- **Instagram:** Crop and Border both have its shapes: 1:1, 4:5, 3:4 and 1.91:1 for posts, and 9:16 for stories and reels
- **Two pages:** tick it under Crop to run one photo across two slides of a carousel. The shape is each page's, a dashed line marks the join, and Export saves two files, numbered in order. A border goes round the pair, with none at the join
- **Level:** slide the bubble, or press the sun beside its name and draw along anything that should be flat or upright
- **Perspective:** press **Tilt**, then drag anywhere on the photo, as if tipping a card. Up or down straightens a leaning building, and left or right a sign shot from the side. The photo is enlarged just enough to leave no blank edges
- **Border:** tick it to put one round the picture, in white or black. **Even** is the same on every side; a shape, such as 4:5, adds whatever it takes to fit the picture in without cropping. Press a shape twice to stand it on its side. **Size** is the least there is on any side, so 0 with a shape only fills it out

Turning and flipping by drag need the Pan tool, with the whole photo showing. The crop always stays inside the photo, so tilting never leaves blank corners. Grain is sized by the cropped picture.

## History and export

Every finished change goes on the pile on the History button, with undone ones left hollow. Open it to jump to any of them. Ctrl+Z undoes, Ctrl+Shift+Z or Ctrl+Y redoes. Opening another photo starts it fresh, with no edits and a new pile. If it's one of your recent photos, its old edits are on the pile too, and an undo brings them back. A photo is known by what's in its file, so it can be renamed or moved, but a resized, edited or re-saved copy counts as a new one. A new photo that looks like a recent one, such as the next shot in a burst or a smaller copy, starts fresh too, with that one's edits an undo away. To carry your settings over, save them as a look first.

Export saves a JPEG or PNG, at full size or 2048 pixels long for sharing. With two pages, that's the size of each. On an iPhone or iPad, press **Save photo** once it's ready, then Save Image in the share sheet to put it in Photos. If a photo is too big for one of them to save whole, the panel shows the most that fits.

**Wide colour** labels the file as Display P3, so phones and other wide-colour screens show it as rich as a wide-gamut monitor does while you edit. **Standard** labels it as sRGB, for printing, or if you edit on a standard or calibrated screen. The numbers in the file are the same either way.

## The camera

The controls live in a 3D camera that floats over the foot of the photo. Rest the pointer on it, or tap it, and it comes apart. Click a part and its menu comes out at the side. Drag the camera to turn it.

Move off it, or turn to something else, and it folds up again but leaves the menu out. Pull the grip on the menu's edge, click it, or press Escape to put the menu away too.

Phones have two rows of icons under the photo instead. **Camera** and **Layers** are at the foot. The row above has the camera's parts, or once you pick one, its tools, which you swipe along:

- **Pick a tool** and its settings open above the row. Press it again to shut them. Picking an effect switches it on, and a small mark stays over any tool that's doing something. Tools with more than one setting list them by name
- **Drag anywhere along a slider** to move it. A tap changes nothing, and two taps put it back
- **×** clears that tool, or switches the effect off
- **Light, Colour and Effects**, in the Lens menu, each open all their sliders at once. **Colours** and **Grading** open from Colour; press Colour again to go back
- **Colours** starts with the main colours it finds in the photo. None of them counts as an edit until you change it
- **Flare and Prism:** drag on the photo to move the light or the clear spot
- **Vertical and Horizontal**, under Level, put the perspective right. Dragging on the photo does too

The arrow, or **Camera**, goes back to the parts. The photo stays put, and a taller tool such as Grading goes over its foot. **Auto** comes first in the Lens row there, and the tone chart is left out.

Added to the home screen, it opens without the browser round it and fills the screen, clear of the status bar, the notch and the home bar.

Grain and Halation, in the Film menu, are grey until you tick them. Halation has a glow pad: a lamp in the dark. Drag round it for the glow's colour, and in or out for its size.

- The glow starts as film's own: orange in colour, grey in black and white
- **Match light source** gives every light a glow in its own colour instead. The pad goes grey, and only sets the size
- **Strength** is how much it glows
- **Threshold** is how bright something must be to glow at all
- **Mist** softens the lights themselves and hazes what's round them, with or without the glow

Smaller film formats glow wider.

**Date**, below them in the Film menu, stamps its corner with the day the photo was taken. It comes from the photo's own details; when there are none, a calendar opens to pick one from. Drag its big numbers up or down to get about quickly, or press a day. There are six looks:

- **Quartz**, **Dots** and **Video:** a date camera's orange numbers, red ones made of dots, and a camcorder's white ones
- **Margin** and **Ink:** a lab's small print, and a rubber stamp, on a white border
- **Edge:** the writing along the edge of a film, on a black border

The last three bring their border with them, and take it away again. While the Film menu is open, drag the date anywhere on the photo; it clings a little to the corners and the middle. Those last three can go on their border too. **Size** makes it smaller or larger, up to what fits the photo or the border. It goes by the crop, so a narrow or shallow one gets a smaller date. It lies under the grain, and the style thumbnails don't show it.

The parts are also icons along the top of the menu, for swapping between menus without opening the camera. Press a slider's number, or double-click the slider, to put it back.

- **Filter:** your photo in every style, and the style's shift and strength. **Save look** keeps all your settings as a card of your own, but not the framing, the layers or the subject. Double-click it to change its name, or by touch, tap it again once you're wearing it
- **Lens:** every tweak to the photo, in three groups. **Light** has exposure, contrast, midtones, highlights and shadows; **Colour** has temp, tint and saturation, with colour grading and selective colour; **Effects** has clarity, sharpen and dehaze. Tint takes a green cast off indoor light, or a pink one. Sharpen works on the finest detail at the size you're looking at, so click the photo for true size to judge a full-size export. Clarity brings out shapes and texture without changing the photo's overall light; turned down, it softens them. Dehaze clears mist from far-off things, or adds it. Colour grading and selective colour are explained below
- **Shutter:** effects: long exposure, colour split, lens flare, oil film, prism, diopter, ribbed glass, light leaks and vignette, as below. They always come after the style and everything in Lens
- **Film:** grain, and halation: the glow film gives bright lights
- **Body:** crop, level, perspective, turn and flip, border, the photo's details, the finish, and starting over

**Finish**, in the Body menu, changes the page's colours and the camera itself: Khaki and Silver are a reflex, Black a rangefinder, Walnut a wooden bellows camera, Instant one that prints its own pictures, with stripes in the colours of your style, and Toy is all plastic. They all come apart into the same five parts.

**Long exposure**, in the Shutter menu, streaks the photo as if the camera moved while the shutter was open. Drag on the pad for the direction and how far; lights leave bright trails, as they do on film. Grain stays crisp, as it's on the film.

**Colour split** pulls the photo's red, green and blue apart, in one of three ways. **Shift** slides them, as if each was shot a moment after the last: drag the red or blue light on the pad away from green. **Twist** keeps the middle sharp and breaks up the edges: drag across to turn red and blue against each other, and up or down to make one bigger than the other. **Warp** lets red and blue drift by themselves, like a badly tuned TV: drag out for more, and round to change the pattern. It splits the finished colours, so the fringes stay bright in every style.

**Subject** keeps something out of both. Press **+ Subject** and the layers' floating menu opens: pick a layer there, or add a mask, and it becomes the subject. **Sharp** leaves it alone, and **Moving** streaks and splits only what's inside it. The two share one subject. It's an ordinary layer, so it can have edits of its own; hiding it turns those off, but it stays the subject.

Lens flare, Oil film, Prism, Diopter, Ribbed, Light leak and Vignette fold away until you tick them. Unticked, each keeps its settings for next time.

**Lens flare** is a bright light bouncing about inside the lens. Drag the little sun onto a light in your photo, or past its edge for one just out of shot; it stays there however you crop or turn it, or straighten its perspective. **Ghosts** throws a line of reflections through the middle of the picture, **Streak** is the long blue line of a cinema lens, and **Star** gives the light sharp rays. The style thumbnails don't show it.

**Oil film** is the rainbow sheen of petrol on water. Its colours follow the photo's own light and shapes, so they bend round things. **Bands** is how many times the rainbow repeats, and **Hue** makes the film thinner or thicker, which moves the colours along. The style thumbnails don't show it.

**Prism** keeps one spot clear and cuts the rest into slices. Drag the little prism onto your subject, and it stays there however you crop. **Repeat** shows the subject again in every slice, and **Mirror** makes a kaleidoscope; with **Clear** at 0 it fills the picture. **Swirl** picks out the lights in a dark photo, such as fairy lights or street lamps, and repeats them in streaking rings round your subject, adding their light to the photo. The number keys set how many rings, and **Turn** which way they wander. **Rainbow** spreads the colours, as thick glass does.

**Diopter** is half a close-up lens over one side of the picture, which it enlarges and softens. Drag its point on the photo to place the edge, and the handle beside it to turn it. The point stays on the same part of the photo however you crop. Real ones focus on something near; a photo is already focused, so this one can't sharpen what was blurred. The style thumbnails show neither the prism nor the diopter.

**Ribbed** puts fluted glass in front of the picture, which slices it into strips. Drag the knob round to turn the ribs, and out to widen them. The style thumbnails don't show it.

**Light leak**, below it, fogs the film as if the camera's back had been opened. Drag the knob in from any side of the pad to let light in there. It has its own brightness and hue, and **New shape** gives you a different leak. The side is the picture's, so cropping or turning the photo leaves the leak at the edge. The style thumbnails don't show it, or the vignette.

**Vignette**, last, darkens the picture's edges with **Amount** below 0, and pales them above it. **Size** is how far in it comes. It follows the crop.

Colours keep their hue however far you push **Exposure** and **Contrast**: a bright orange pales towards white, as it does on film, where it would otherwise turn yellow. **Saturation** brings up dull colours more than strong ones, goes easy on skin, and makes strong colours deeper, not brighter.

The dropper beside **Colour**, in the Lens menu, sets the white balance. Drag it onto something that should be grey or white, and Temp and Tint move to make it so.

**Colour grading**, in the Lens menu, tints the shadows, midtones and highlights apart. Each has a dot on the colour wheel: drag it towards a colour, further out for a stronger tint, or double-click to put it back. A tint doesn't change how bright anything looks, and pure black and white stay clean.

Four ready-made grades move the dots for you: Naturalistic, Teal and orange, Pastel and Bleach bypass. Change them from there, or press one again to clear it. They're listed in `src/grade.ts`, to edit by hand.

- **Brightness** lifts or darkens the tones in hand; lifted shadows look faded
- **Strength** eases the whole grade in or out, a ready-made one too
- **Balance** decides how many tones count as highlights, and how many as shadows
- **Blending** is how softly the three run together

It comes after the style and any selective colour, so it works with both.

**Selective colour**, in the Lens menu, changes one colour and leaves the rest. Drag the dropper across from its name onto a colour in the photo: everything it won't touch goes grey, so you can see what you'd get. Let go to keep it as a swatch, with its own hue, saturation, lightness and range. There's room for eight. They work on the colours you see, after the style, so a colour picked in one style may not be there in another.

**Skin**, beside the dropper, finds the skin in the photo and adds it as a swatch, a little lighter and less orange, and more gently on deeper skin. The sliders are there to change it. It goes by colour alone, inside the crop, so sand or wood can fool it: use the dropper then, or for a second person with other skin.

**Auto**, beside the tone chart, moves the sliders to suit your photo and its style, then leaves them to you: exposure, midtones, highlights, shadows, contrast, saturation, shift, temp and tint. One undo puts them all back. It goes by what's inside the crop. A flat, hazy photo gets its deep blacks back, and a RAW more so than a finished JPEG, which may be faded on purpose.

It looks for faces first, and lights the photo for them. Only faces too dark or too bright for anyone's skin move far, so deep skin stays deep and pale skin stays pale. Then it takes out some of any colour cast, judging by skin and by whatever is grey, but leaves candlelight and sunsets warm. A photo that's fine already hardly changes.

Faces are found on your device by [face-api](https://github.com/vladmandic/face-api), under the MIT licence. It loads the first time you use Auto. A face turned away, or very small, may be missed: drag the ring onto it instead.

Press it to go by the whole picture, or drag its ring onto your subject. The photo follows as you move; let go to keep it, or let go off the photo, or press Escape, to change nothing. Zoom in first for a small subject.

- Thermal, Koi and Heron go for the balance of light and dark in the picture each came from, such as Koi's mostly black water
- Every other style goes for well-lit faces, or a well-exposed photo when there are none
- Highlights only ever come down and shadows only go up, as they do on most finished photos, unless a hazy photo's blacks need deepening
- A subject goes to a good middle brightness. In Koi and Heron it goes bright, like the fish and the bird; in Thermal, black if it's dark and red if it's bright

## Layers

The film stack beside the camera opens the layers, which change one part of the photo and leave the rest. Every layer is made from a mask. They have two menus: a floating one over the photo for the layers themselves, and the usual one for the edits of whichever layer is in hand. That one stays grey until there is a layer.

In the floating menu:

- **New layer** offers four kinds of mask. Drag one onto the photo, or press it and it lands in the middle
    - **Subject** finds whatever you drop it on, such as a person or a dog, and masks its outline. It takes a few seconds
    - **Linear** fades from one line to another, for skies
    - **Radial** is an ellipse with a soft edge
    - **Alpha** uses a picture: white is in and black is out, or if it has see-through parts, those are out. It starts as the photo's own light, so bright things are in
- Press a layer to pick it up, or its dot on the photo. Drag it up or down to reorder it (by touch, hold it first; Alt and the arrow keys do the same), or press the eye to hide it
- The layer in hand lists its masks under it, and the arrow folds them away. **Add** and **Subtract** there put another in, and pressing a mask's **+** or **−** swaps which it does. **×** deletes a mask, and the last one takes its layer with it
- Drag the menu by its top. On phones, **Layers** at the foot puts it away and brings it back

**Mask** has the feather of the mask in hand, and **Invert** for the whole layer. On the photo, drag the dot in the middle to move a mask, and the squares to size it; a radial's side square turns it too. A layer that does nothing yet shows in red, and so does any layer while its mask's settings are in use.

Subjects are found on your device by Google's [MagicTouch](https://huggingface.co/litert-community/MediaPipe-InteractiveSegmenter-MagicTouch), through [MediaPipe](https://github.com/google-ai-edge/mediapipe), both under the Apache 2.0 licence. It's a 30 MB download the first time you use it. If it misses a part or takes too much, drop another Subject on that with **Add** or **Subtract**. **Feather** softens the outline.

Where layers overlap, their light and colour add up. **Filter** is how much of the photo's style is left inside the layer, and there the top layer decides. A layer whose first mask subtracts starts from the whole photo. There can be eight layers, with five masks in each.

Layers stay put on the photo however you crop it. Saved looks leave them out.

## Burn

Burn sets one colour on fire and turns everything grey or pale cold. It starts on skin and reds. Other strong colours, such as green leaves, stay themselves but go deeper.

- **Heat:** drag the flame onto whatever should burn. It goes by colour, so anything else that colour burns too
- **Spread:** how far from that colour still burns. Turn it down to burn only the strongest
- **Hot, Cold:** turn the burning colours or the cold ones round the wheel, such as red to magenta, or violet to teal

## Solarise

Solarise is after prints that were flashed with light while they developed. The lightest parts fall to black, the middle tones glow, and so do the outlines. Leaves are kept quiet, going by their colour, or they'd be all outlines. Anything else that green is quieter too.

- **Turn:** which tone glows. It starts from the photo's own middle one. Turn it down for more black, or up to keep more as it was
- **Glow:** how bright the outlines are
- **Tint:** a colour for whatever glows; black stays black

## Films

Flamingo is after infrared film, which turned leaves pink. A photo has no infrared in it, so it's guessed from how leafy a colour looks, and anything else that green turns pink too.

Turquoise is after LomoChrome Turquoise, which turned blue skies orange and warm colours blue, fair skin included. It's matched by eye to photos taken on it.

Portra, Kodachrome, Phoenix and Lomo Purple are real films, by their colours; grain and halation are yours to add. Shift works as exposure on them.

Their colour tables are adapted from the [Fotufilm](https://fotufilm.com) film profiles, copyright 2026 MUAStudio Inc., and shared under the same licence, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). `src/films/LICENCE.txt` says what was changed. Photos made with them need no credit.

## Running it

```
pnpm install
pnpm dev
```

`pnpm phone` does the same but lets a phone in: open the Network address it prints, on the same Wi-Fi. Saving there downloads the photo, as an iPhone only offers its share sheet on a secure (https) page.

`pnpm build` typechecks and builds.

## Files

- `public/`: the logo as an icon for tabs, bookmarks and home screens, and what the browser needs to add the site as an app
- `src/main.ts`: puts the page together; the top bar, compare, opening photos
- `src/trichrome.ts`: merges three shots into one photo
- `src/slots.ts`: the trichrome's three slots
- `src/align.ts`: lines up shots taken by hand
- `src/stage.ts`: the photo, and everything done by dragging it
- `src/tools.ts`: the tool bar, and the options beside each tool
- `src/frame.ts`: the sums behind turning, flipping, tilting and cropping
- `src/border.ts`: the border's size and colours
- `src/stamp.ts`: the date stamp's looks, and where it goes
- `src/letters.ts`: the letters it's written in, to edit by hand
- `src/dater.ts`: its controls
- `src/calendar.ts`: the calendar for picking a day
- `src/taken.ts`: finds the day a photo was taken
- `src/history.ts`: every change, in order, and its name
- `src/save.ts`: the export panel
- `src/room.ts`: how big a canvas the browser can hold
- `src/touch.ts`: double taps, hints for fingers, and the screen's real height
- `src/recent.ts`: the Recent list
- `src/alike.ts`: tells when two photos look alike
- `src/label.ts`: labels a saved file with what its colours mean
- `src/drop.ts`: a panel that drops from the top bar
- `src/keys.ts`: a row of keys to choose from
- `src/strip.ts`: the photo in every style and saved look
- `src/saved.ts`: keeps your saved looks
- `src/camera.ts`: the camera and the film stack at the foot of the photo: opening, folding away, turning and picking up its parts
- `src/model.ts`: the shapes of the cameras and the film stack, and where each part slides to
- `src/finish.ts`: each finish: its camera, and the colours of that and the page
- `src/raster.ts`: draws the camera in dithered pixels
- `src/panel.ts`: the tone chart, and the menu for each camera part and for the layers
- `src/tray.ts`: the tray that phones have for a menu: its tools, and the settings of each
- `src/slide.ts`: the tray's slider
- `src/colours.ts`: finds the photo's main colours, for the tray
- `src/grip.ts`: the grip that pulls the menu shut
- `src/look.ts`: every setting, and where each one starts
- `src/solarise.ts`: Solarise's tones, and where its outlines glow
- `src/burn.ts`: Burn's two lists of colours, to edit by hand, and what decides between them
- `src/styles.ts`: the styles, as lists of tones and colours to edit by hand
- `src/engine.ts`: develops the photo on the graphics card
- `src/develop.glsl`: what the graphics card does to each pixel. It's built twice: a quick version for the page to start on, then the whole one in the background, for halation, Solarise and every effect but the vignette
- `src/glow.ts`: the glow pad
- `src/auto.ts`: finds where Auto should move the sliders
- `src/grab.ts`: which sliders the Grab tool moves
- `src/meter.ts`: the button with a ring that drags off it, for Auto and for picking colours
- `src/swatches.ts`: the colours picked off the photo, and their sliders
- `src/skin.ts`: finds the skin in a photo
- `src/recolour.ts`: changes one colour and leaves the rest
- `src/streak.ts`: the long exposure, and its small copy for the thumbnails
- `src/shaker.ts`: the long exposure pad
- `src/layers.ts`: the layers: their masks and edits, and how many there can be
- `src/hand.ts`: the layer in hand, and everything that can be done to it
- `src/pop.ts`: the layers' floating menu
- `src/masker.ts`: the settings of the mask in hand
- `src/finder.ts`: asks for the subject under a point, and `src/finder.worker.ts` finds it. MediaPipe reports its use to Google, so the worker can only reach this site
- `src/trim.ts`: fits a found subject's outline to the edges in the photo
- `src/models/`: the model that finds subjects
- `src/shapes.ts`: a mask's outline and handles on the photo
- `src/masks.ts`: works out where a layer reaches, for the thumbnails; it matches `src/mask.glsl`, which does it on the graphics card
- `src/subject.ts`: picks the subject for the long exposure and the colour split
- `src/infrared.ts`: Flamingo's colours
- `src/turquoise.ts`: Turquoise's colours
- `src/split.ts`: the colour split, and its small copy for the thumbnails
- `src/splitter.ts`: the colour split pad
- `src/flare.ts`: the lens flare
- `src/leak.ts`: the light leak
- `src/leaker.ts`: the light leak pad
- `src/glass.ts`: the prism, the diopter and ribbed glass
- `src/ribber.ts`: the ribbed glass pad
- `src/grade.ts`: tints the shadows, midtones and highlights
- `src/grader.ts`: the grading pad, and its sliders
- `src/slider.ts`: one slider
- `src/films.ts`: looks colours up in the films' tables, in `src/films/`
- `src/light.ts`: exposure, white balance, contrast, saturation and midtones, for the thumbnails; it matches the shader
- `src/clarity.ts`: finds the shapes in a photo, for Clarity and the oil film
- `src/haze.ts`: finds how thick the haze is across a photo, for Dehaze
- `src/halation.ts`: gathers the bright light in a photo, for the glow
- `src/grain.ts`: grows the film grain, in `src/grain.worker.ts` so the page stays smooth
- `src/preview.ts`: the same colours without the grain, for the thumbnails and the tone chart
- `src/bend.ts`: perspective, by tipping the photo
- `src/work.ts`: keeps the last 20 photos and their histories between visits
- `src/files.ts`: opens a photo file of any kind
- `src/raw.ts`: develops RAW files
- `src/heic.worker.ts`: opens HEICs, for browsers that can't
- `src/faces.ts`, `src/face.worker.ts`: find the faces in a photo
- `src/cast.ts`: judges the colour of the light, for Auto
- `src/photo.ts`: opens a photo and makes its smaller copies
- `src/icons.ts`: pixel icons, one character per pixel
