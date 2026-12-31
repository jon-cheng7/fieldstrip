// Puts the page together and keeps the picture in step with the look

import '@fontsource/departure-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-500.css';
import '@fontsource/jetbrains-mono/latin-700.css';
import './style.css';
import { AUTO, meter, type Spot } from './auto.ts';
import { grab } from './grab.ts';
import { isGrey } from './burn.ts';
import { ORIGINAL } from './styles.ts';
import { bendBy, bent, carried, FLAT, isNear, through } from './bend.ts';
import { BARE, matOf, reshaped, type Mat } from './border.ts';
import { button, clearKey, el } from './dom.ts';
import type { CompareWay } from './tools.ts';
import { mainColours } from './colours.ts';
import { buildDrop } from './drop.ts';
import {
    FINISHES,
    lastFinish,
    rgbOf,
    wearFinish,
    type FinishName,
} from './finish.ts';
import {
    flipped,
    framed,
    locked,
    MOST_TILT,
    paged,
    shaped,
    WHOLE,
    recropped,
    turned,
    type Mix,
    type Frame,
    type Size,
} from './frame.ts';
import { facesIn } from './faces.ts';
import { between, GRADE, ungraded } from './grade.ts';
import { isSlow, KINDS } from './files.ts';
import { neutral } from './light.ts';
import { subjectAt } from './finder.ts';
import { buildHand, type Into, type Lies } from './hand.ts';
import { startHistory } from './history.ts';
import { icon, type IconName } from './icons.ts';
import { carriedAlong, isIdle } from './layers.ts';
import { START, type Look, type Swatch } from './look.ts';
import { greyFrom, keepPicture, weigh } from './masks.ts';
import type { MenuName } from './model.ts';
import { buildCamera } from './camera.ts';
import { buildEngine } from './engine.ts';
import { buildRing, REACH } from './meter.ts';
import { buildPanel } from './panel.ts';
import { buildPop } from './pop.ts';
import {
    addTo,
    letGo,
    openPhoto,
    openPool,
    photoOf,
    noPhoto,
    type Photo,
} from './photo.ts';
import { buildSlots } from './slots.ts';
import {
    dayOn,
    movedTo,
    placeOf,
    stamped,
    UNDATED,
    wordsOf,
    type Place,
} from './stamp.ts';
import { paint } from './preview.ts';
import { freshSwatch } from './recolour.ts';
import { buildSave } from './save.ts';
import { buildStage } from './stage.ts';
import { buildStrip } from './strip.ts';
import { isPicked, skinIn } from './skin.ts';
import { cssOf } from './swatches.ts';
import { fitScreen, hintByTouch, narrow } from './touch.ts';
import { Mismatch, mixOnto } from './trichrome.ts';
import { printOf } from './alike.ts';
import { buildRecent } from './recent.ts';
import {
    afresh,
    forgetWork,
    idOf,
    keepWork,
    lastWork,
    lent,
    recents,
    workOf,
    type Work,
} from './work.ts';

let photo = noPhoto();
let look: Look = { ...START };
let frame: Frame = WHOLE;
let history = startHistory({ look, frame });
let back: [number, number, number] = [0, 0, 0];
/** the photo being exported, which must stay open until it's done */
let saving: Photo | null = null;
/** how the original is being compared; null when it isn't */
let comparing: CompareWay | null = null;
/** the look that was toggled off; any change to it shows the edits again */
let toggled: Look | null = null;
/** the key that's held to see the original, by its place on the keyboard; null when none is */
let peeking: string | null = null;
/** what the original beside or over the edits was last drawn from */
let drawnBefore: unknown[] = [];
/** where Auto or a ready-made grade is taking the look, and the frame it moves on next */
let gliding: { to: Look; next: number } | null = null;
/** while Auto's ring is out: the look before, and the one it is asking for */
let aiming: {
    ask: ReturnType<typeof meter>;
    from: Look;
    to: Look;
    next: number;
} | null = null;
/** while the Grab tool has hold of a spot: the look before, and what it does to the sliders */
let held: { from: Look; to: ReturnType<typeof grab> } | null = null;
/** while a colour is being picked: the photo as it looks before any swatch or grading */
let picking: ImageData | null = null;
/** while Burn's ring is out: the photo before any style, and the colour that burned before */
let heating: { image: ImageData; from: Look['heat'] } | null = null;
/** while a white balance is being picked: the photo before any, and the look to go back to */
let balancing: { image: ImageData; from: Look } | null = null;
/** the swatch whose reach is on show, with everything else greyed */
let only: Swatch | null = null;
/** where the flare's light was before it was dragged */
let sunFrom = START.flareAt;
/** and where the prism's clear spot was */
let clearFrom = START.prismAt;
/** which of those a drag on the photo moves, on phones; null for neither */
let placing: 'flareAt' | 'prismAt' | null = null;
/** where it was before the drag */
let pinFrom: Look['flareAt'] | null = null;
/** where the date was before it was dragged; null when it isn't being */
let dateFrom: Pick<Frame['stamp'], 'side' | 'spot'> | null = null;
/** the trichrome's colour whose shot is being moved */
let inHand: number | null = null;
/** the mix as it is part-way through a move */
let mixing: Mix | null = null;
/** the menu that's out; null when none is */
let menu: MenuName | null = null;
/** the layers' floating menu is wanted, while their own menu is out */
let popping = false;
/** the mask's own settings are in use, so it's shown in red */
let masking = false;
/** a photo is on show, so there's work to keep */
let awake = false;
/** what the photo on show is kept as; null until there is one */
let workId: string | null = null;
/** settles once the work has been kept, or couldn't be */
let keeping: Promise<void> = Promise.resolve();
/** the last work couldn't be kept, and we've said so */
let warned = false;
/** how long after the last change the work is kept, in ms */
const KEEPING = 700;
/** the wait for that; 0 when there's nothing to keep */
let keepsIn = 0;
let due = 0;
/** what the tone chart shows now */
let charted: { look?: Look; photo?: Photo } = {};

const hand = buildHand(
    () => look,
    (part, done) => {
        land();
        change(part, done);
        if (!done) panel.touch(look);
    },
    () => {
        panel.sync(look);
        syncPop();
        redraw();
    },
    (text) => stage.say(text),
);
const stage = buildStage({
    compare: (way) => compare(way),
    move: () => {
        if (!awake) return;
        closeKey.setAttribute('aria-pressed', String(stage.isClose()));
        const percent = `${Math.round(stage.zoom() * 100)}%`;
        zoomText.textContent = percent;
        closeKey.setAttribute('aria-label', `Zoom, ${percent}`);
        redraw();
    },
    frame: (next, done) => reframe(next, done),
    levelled: (slope) => {
        panel.levelled();
        if (slope !== null) tilt(frame.tilt - slope, true);
    },
    halved: (part, done) => {
        land();
        change(part, done);
        if (!done) panel.sync(look);
    },
    shaped: (part, done) => hand.reshape(part, done),
    picked: ({ id, at }) => hand.pick(id, at),
    peeked: (on) => peek(on ? 'finger' : null),
    dated: (to, cling) => {
        const on = dateOn();
        if (!on) return;
        const { side, spot } = frame.stamp;
        dateFrom ??= { side, spot };
        const now = movedTo(frame.stamp, ...on, to, cling);
        reframe(stamped(frame, now), false);
    },
    dateDropped: (kept) => {
        const back = kept ? {} : dateFrom;
        dateFrom = null;
        reframe(stamped(frame, back ?? {}), true);
    },
    grabbed: (spot, up, done) => pull(spot, up, done),
    pinned: (at, done) => {
        if (!placing) return;
        if (!pinFrom) {
            land();
            pinFrom = look[placing];
        }
        const to = at ?? pinFrom;
        if (done) pinFrom = null;
        change({ [placing]: to }, done);
        if (!done) panel.sync(look);
    },
    moved: (by, done) => {
        if (inHand !== null) shove(inHand, by, done);
    },
});
const engine = buildEngine(stage.canvas, () => {
    // the original may have been drawn before there was anything to draw it with
    drawnBefore = [];
    redraw();
});
const grower = new Worker(new URL('./grain.worker.ts', import.meta.url), {
    type: 'module',
});
/** settles once the film has grown, so nothing is saved without its grain */
const grown = new Promise<void>((resolve, reject) => {
    grower.addEventListener(
        'message',
        (e: MessageEvent<Uint8Array<ArrayBuffer>>) => {
            engine?.load(e.data);
            grower.terminate();
            resolve();
        },
    );
    grower.addEventListener('error', reject);
});
grown.catch(() => stage.say("The grain didn't load. Try refreshing."));
const strip = buildStrip({
    pick: (style) => {
        land();
        change({ style }, true);
    },
    wear: ({ name, look: worn }) => {
        land();
        look = { ...look, ...worn };
        settle(['Look', name]);
        redraw();
    },
    now: () => {
        land();
        return look;
    },
    refused: () => stage.say("This browser can't keep your looks."),
});
const app = document.querySelector<HTMLElement>('#app')!;
const camera = buildCamera(
    (part) => {
        panel.hold(part);
        stage.setFraming(part === 'body');
        closeKey.disabled = part === 'body' || !awake;
        menu = part;
        popping = part === 'layers';
        if (!part) masking = false;
        strip.show(part === 'filter');
        syncPop();
        redraw();
    },
    (openness) => app.style.setProperty('--fs-open', openness.toFixed(4)),
    () => {
        popping = !popping;
        syncPop();
    },
);
const slots = buildSlots({
    fill: (slot) => {
        filling = slot;
        shotPicker.click();
    },
    hold: (slot) => {
        inHand = slot;
        if (slot !== null) panel.moving();
        stage.setMoving(slot !== null);
    },
    swap: (one, other) => {
        if (!frame.mix) return;
        const mix: Mix = [...frame.mix];
        [mix[one], mix[other]] = [mix[other]!, mix[one]!];
        remix(mix, 'swapped');
    },
    empty: (slot) => {
        if (!frame.mix) return;
        const mix: Mix = [...frame.mix];
        mix[slot] = null;
        remix(mix, `${HUES[slot]} removed`);
    },
    reset: (slot) => {
        const layer = frame.mix?.[slot];
        if (!frame.mix || !layer || (!layer.x && !layer.y)) return;
        const mix: Mix = [...frame.mix];
        mix[slot] = { ...layer, x: 0, y: 0 };
        remix(mix, `${HUES[slot]} lined up`);
    },
    nudge: (slot, x, y, done) => {
        nudged = { x: nudged.x + x, y: nudged.y + y };
        shove(slot, nudged, done);
        if (done) nudged = { x: 0, y: 0 };
    },
});
const panel = buildPanel(
    camera.icons,
    camera.tabs,
    strip.node,
    (part, done) => {
        land();
        change(part, done);
    },
    camera,
    (finish) => wear(finish),
    {
        turn: (quarters) => stage.turn(quarters),
        flip: (way) => stage.flip(way),
        shape: (shape) => reframe(shaped(photo, frame, shape), true),
        lock: () => reframe(locked(frame), true),
        pages: (pages) => reframe(paged(photo, frame, pages), true),
        tilt: (degrees, done) => tilt(degrees, done),
        level: (on) => stage.setLevelling(on),
        bend: (on) => stage.setBending(on),
        unbend: () => reframe({ ...frame, tip: FLAT }, true),
        border: (part, done) =>
            reframe(bordered({ ...frame.border, ...part }), done),
        borderShape: (shape) =>
            reframe(
                bordered({ ...reshaped(frame.border, shape), on: true }),
                true,
            ),
        stamp: (part, done) => reframe(stamped(frame, part), done),
        startOver: () => {
            land();
            look = { ...START };
            frame = { ...WHOLE, mix: history.steps[0]!.edit.frame.mix };
            catchUp();
            settle();
            redraw();
        },
        set: (part, done) => reframe({ ...frame, ...part }, done),
        unturn: () => {
            const upright = frame.mirror ? flipped(frame, 'across') : frame;
            reframe(turned(photo, upright, -upright.turns), true);
        },
        place: (spot) => {
            placing = spot;
            redraw();
        },
    },
    buildRing(
        'Auto',
        'Press to suit the whole photo, or drag onto your subject',
        '',
        {
            press: () => {
                land();
                void suit();
            },
            lift: () => {
                land();
                const [as, was, now] = [straight(), frame, look];
                const ask = meter(as, was, now);
                const ours = { ask, from: now, to: now, next: 0 };
                aiming = ours;
                follow();
                void facesIn(as, was).then((faces) => {
                    if (faces.length && aiming === ours)
                        ours.ask = meter(as, was, now, faces);
                });
            },
            move: (x, y) => {
                if (!aiming) return null;
                const spot = stage.spot(x, y, REACH);
                aiming.to = spot
                    ? { ...aiming.from, ...aiming.ask(spot) }
                    : aiming.from;
                return null;
            },
            drop: (kept) => {
                if (!aiming) return;
                const { from, to, next } = aiming;
                cancelAnimationFrame(next);
                aiming = null;
                glide(kept ? to : from);
            },
        },
    ),
    pickSkin,
    buildRing(
        icon('dropper'),
        'Drag onto something grey or white',
        'fs-picker',
        {
            press: () =>
                stage.say(
                    'Drag it onto something that should be grey or white.',
                ),
            lift: () => {
                land();
                const { sample, stage: small } = straight();
                const plain = { ...START, dehaze: look.dehaze };
                const { image } = paint(sample, photo.levels, plain, small);
                balancing = { image, from: look };
            },
            move: (x, y) => {
                if (!balancing) return null;
                const spot = stage.spot(x, y, PICK);
                const at = spot && colourIn(balancing.image, spot);
                const { warmth, tint } = at ? neutral(at) : balancing.from;
                change({ warmth, tint }, false);
                panel.sync(look);
                return at && cssOf(at);
            },
            drop: (kept) => {
                if (!balancing) return;
                const { warmth, tint } = balancing.from;
                balancing = null;
                change(kept ? {} : { warmth, tint }, true);
            },
        },
    ),
    buildRing(icon('dropper'), 'Drag onto a colour', 'fs-picker', {
        press: () => stage.say('Drag it onto a colour in the photo.'),
        lift: () => {
            land();
            const { sample, stage: small } = straight();
            picking = paint(sample, photo.levels, ungraded(look), small).image;
        },
        move: (x, y) => {
            const spot = stage.spot(x, y, PICK);
            const at = spot && picking && colourIn(picking, spot);
            showOnly(at ? freshSwatch(at) : null);
            return at && cssOf(at);
        },
        drop: (kept) => {
            const picked = only;
            picking = null;
            showOnly(null);
            if (!kept || !picked) return;
            land();
            change({ swatches: [...look.swatches, picked] }, true);
        },
    }),
    showOnly,
    buildRing(icon('sun'), 'Drag onto the light', 'fs-sun', {
        press: () => stage.say('Drag it onto a light in the photo.'),
        lift: () => {
            land();
            sunFrom = look.flareAt;
        },
        move: (x, y) => {
            const at = stage.place(x, y);
            change(
                {
                    flareAt: {
                        x: at.x / photo.width,
                        y: at.y / photo.height,
                    },
                },
                false,
            );
            return null;
        },
        drop: (kept) => change(kept ? {} : { flareAt: sunFrom }, true),
    }),
    buildRing(icon('prism'), 'Drag onto your subject', 'fs-sun', {
        press: () => stage.say('Drag it onto your subject.'),
        lift: () => {
            land();
            clearFrom = look.prismAt;
        },
        move: (x, y) => {
            const at = stage.spot(x, y, 0);
            if (at)
                change(
                    {
                        prismAt: {
                            x: at.x / photo.width,
                            y: at.y / photo.height,
                        },
                    },
                    false,
                );
            return null;
        },
        drop: (kept) => change(kept ? {} : { prismAt: clearFrom }, true),
    }),
    buildRing(icon('flame'), 'Drag onto what should burn', 'fs-picker', {
        press: () => stage.say('Drag it onto what should burn.'),
        lift: () => {
            land();
            const { sample, stage: small } = straight();
            const plain = { ...ungraded(look), style: ORIGINAL.id };
            const { image } = paint(sample, photo.levels, plain, small);
            heating = { image, from: look.heat };
        },
        move: (x, y) => {
            if (!heating) return null;
            const spot = stage.spot(x, y, PICK);
            const at = spot && colourIn(heating.image, spot);
            const grey = at !== null && isGrey(at);
            stage.say(grey ? "That's too grey to burn." : '');
            change({ heat: at && !grey ? at : heating.from }, false);
            return at && cssOf(at);
        },
        drop: (kept) => {
            if (!heating) return;
            const { from } = heating;
            heating = null;
            change(kept ? {} : { heat: from }, true);
        },
    }),
    (part) => {
        land();
        glide({ ...look, ...part });
    },
    slots,
    () => {
        const as = straight();
        const plain = ungraded(look);
        const { image } = paint(as.sample, photo.levels, plain, as.stage);
        return mainColours(as, frame, image);
    },
    hand,
    () => maskPicker.click(),
    (on) => {
        masking = on;
        redraw();
    },
);

/** how big a layer's mask is drawn in the list */
const MASK = 30;

const pop = buildPop(hand, {
    close: () => {
        if (hand.choosing()) return hand.choose(false);
        popping = false;
        syncPop();
    },
    lies: (kind, x, y) => stage.lies(kind, x, y),
    middling: (kind) => stage.middling(kind),
    find: (lies, into) => void find(lies, into),
    small: (layer) => {
        const as = straight();
        const long = Math.max(photo.width, photo.height);
        const width = Math.max(1, Math.round((photo.width / long) * MASK));
        const height = Math.max(1, Math.round((photo.height / long) * MASK));
        return {
            on: weigh(layer, { width, height }, photo, as),
            width,
            height,
        };
    },
});

/** a subject is being looked for */
let finding = false;

/** masks whatever is at a place, in the layer that was in hand when it was asked for */
async function find(lies: Lies, into: Into): Promise<void> {
    if (finding) return stage.say('Still finding the last one.');
    finding = true;
    const [from, id, to] = [photo, hand.layer()?.id, bendBy(straight().stage)];
    // it looks at the photo as it was, before it was straightened
    const [x, y] = to ? through(to.to, [lies.x, lies.y]) : [lies.x, lies.y];
    stage.say('Finding the subject…', true);
    try {
        const mask = await subjectAt(from, { x, y }, (got) =>
            stage.say(
                got < 1
                    ? `Fetching the subject finder, ${Math.round(got * 100)}%`
                    : 'Finding the subject…',
                true,
            ),
        );
        if (photo !== from) return stage.say('');
        if (!mask) return stage.say('Nothing to pick out there.');
        stage.say('');
        if (into !== 'new') {
            // its layer may be gone, or another picked up meanwhile
            if (!hand.layers().some((layer) => layer.id === id))
                return stage.say('That layer is gone.');
            if (hand.layer()?.id !== id) hand.pick(id!);
        }
        hand.lay('subject', lies, into, true, keepPicture(mask));
    } catch {
        stage.say("The subject finder wouldn't start. Check you're online.");
    } finally {
        finding = false;
    }
}

/** the floating menu is for the layers, and for choosing a subject from them */
function syncPop(): void {
    const on = hand.choosing() || (menu === 'layers' && popping);
    pop.show(on);
    pop.sync();
    camera.popped(on);
}

/** the masks on the photo, and which of them shows in red: one that does nothing yet, or whose own settings are in use */
function markLayers(plain: boolean): number | null {
    const layer = hand.layer();
    const open = menu === 'layers' || hand.choosing();
    const seen = layer && (!layer.hidden || hand.choosing());
    if (!open || plain || !seen) {
        stage.outline([], null);
        return null;
    }
    stage.outline(look.layers, { id: layer.id, at: hand.at() });
    if (hand.choosing()) return null;
    const moves = look.streak > 0 || look.split > 0;
    const used = !isIdle(layer) || (look.subject === layer.id && moves);
    return masking || !used ? layer.id : null;
}

/** Auto for the whole picture, and the faces in it */
async function suit(): Promise<void> {
    const [as, was, now] = [straight(), frame, look];
    // the first look takes a moment
    const slow = setTimeout(() => stage.say('Looking for faces…'), 400);
    const faces = await facesIn(as, was);
    clearTimeout(slow);
    // whatever was done meanwhile matters more
    const busy = aiming || gliding || balancing || heating;
    if (busy || look !== now || frame !== was || straight() !== as) return;
    const to = { ...now, ...meter(as, was, now, faces)() };
    const still = AUTO.every((dial) => to[dial] === now[dial]);
    stage.say(still ? 'Auto has nothing to change.' : '');
    if (!still) glide(to);
}

/** picks the skin's colour, already a little lighter */
function pickSkin(): void {
    land();
    const as = straight();
    const { image } = paint(as.sample, photo.levels, ungraded(look), as.stage);
    const picked = skinIn(as, frame, image);
    if (!picked) {
        stage.say('No skin found. Drag the dropper onto it.');
        return;
    }
    if (isPicked(picked, look.swatches)) {
        stage.say('That skin is picked already.');
        return;
    }
    change({ swatches: [...look.swatches, picked] }, true);
}

/** how much of the photo a picked colour is averaged over, in css pixels */
const PICK = 5;

function colourIn(image: ImageData, { x, y, reach }: Spot): Swatch['at'] {
    const shrunk = image.width / photo.width;
    const place = (v: number, of: number): number =>
        Math.min(of - 1, Math.max(0, Math.floor(v * shrunk)));
    const sum: [number, number, number] = [0, 0, 0];
    let count = 0;
    for (
        let j = place(y - reach, image.height);
        j <= place(y + reach, image.height);
        j++
    )
        for (
            let i = place(x - reach, image.width);
            i <= place(x + reach, image.width);
            i++
        ) {
            for (const c of [0, 1, 2] as const)
                sum[c] += image.data[(j * image.width + i) * 4 + c]!;
            count++;
        }
    const [r, g, b] = sum;
    return [
        Math.round(r / count),
        Math.round(g / count),
        Math.round(b / count),
    ];
}

function showOnly(swatch: Swatch | null): void {
    if (only === swatch) return;
    only = swatch;
    redraw();
}

function wear(finish: FinishName): void {
    wearFinish(finish);
    back = rgbOf(FINISHES[finish].stage).map((v) => v / 255) as typeof back;
    panel.wear(finish);
    camera.wear(finish);
    redraw();
}

/** the original, for comparing beside or over the edits. The engine only has one canvas, so it's drawn there first */
function drawBefore(): void {
    const paper = stage.before();
    if (!paper || !engine) {
        drawnBefore = [];
        return;
    }
    const view = stage.view();
    const from = [photo, frame, back, ...Object.values(view)];
    // a shot in hand is redrawn as it moves
    const same = from.every((v, i) => v === drawnBefore[i]);
    if (same && !photo.live) return;
    drawnBefore = photo.live ? [] : from;
    engine.draw(photo, frame, view, null, back, null, null);
    paper.width = view.width;
    paper.height = view.height;
    paper.getContext('2d')?.drawImage(stage.canvas, 0, 0);
}

/** the settings the tone chart leaves out */
const UNCHARTED = new Set<keyof Look>(['layers', 'subject', 'subjectOnly']);

/** true once we've said the effects aren't ready */
let waiting = false;

function redraw(): void {
    due ||= requestAnimationFrame(() => {
        due = 0;
        if (comparing === 'toggle' && toggled !== look) comparing = null;
        stage.setComparing(comparing);
        const plain = peeking !== null || comparing === 'toggle';
        drawMixing();
        drawBefore();
        const red = markLayers(plain);
        engine?.draw(
            photo,
            frame,
            stage.view(),
            plain ? null : look,
            back,
            only,
            red,
        );
        const waits = awake && !plain && !!engine?.waitsFor(look);
        if (waits !== waiting) {
            waiting = waits;
            stage.say(waits ? 'Getting the effects ready…' : '');
        }
        const marking = menu === 'shutter' && !plain;
        const pinned = placing === 'flareAt' ? look.flareOn : look.prismOn;
        stage.pin(marking && placing && pinned ? look[placing] : null);
        stage.date(menu === 'film' && !plain ? dateNow() : null);
        stage.halve(marking && look.diopterOn ? look : null);
        // the view can change without the tones, as when the camera opens
        // phones leave it out, and it doesn't count the layers
        if (narrow.matches) return;
        const { look: was } = charted;
        const same = (Object.keys(look) as (keyof Look)[]).every(
            (key) => UNCHARTED.has(key) || was?.[key] === look[key],
        );
        if (same && charted.photo === photo) return;
        charted = { look, photo };
        // the tones are counted before these
        const { tones } = paint(
            photo.sample,
            photo.levels,
            ungraded(look),
            photo.stage,
        );
        panel.chart(look, tones, photo.levels.middle);
    });
}

function change(part: Partial<Look>, done: boolean): void {
    look = { ...look, ...part };
    if (!done) camera.sync(look);
    if (done) settle();
    redraw();
}

/** how long the sliders take to move by themselves, in ms */
const GLIDE = 700;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/** the sliders that can move by themselves */
const GLIDERS = [...AUTO, ...GRADE] as const;

/** moves those sliders part of the way between two looks, 0-1 */
function slide(from: Look, to: Look, gone: number): void {
    const part = between(from, to, gone);
    for (const dial of AUTO)
        part[dial] = Math.round(from[dial] + (to[dial] - from[dial]) * gone);
    change(part, false);
    panel.sync(look);
}

/** moves the sliders to a look, then lets go of them */
function glide(to: Look): void {
    const from = look;
    if (GLIDERS.every((dial) => from[dial] === to[dial]))
        return change(to, true);
    let began: number | null = null;
    const move = (now: number): void => {
        began ??= now;
        const gone = calm.matches ? 1 : (now - began) / GLIDE;
        if (gone >= 1) return land();
        slide(from, to, 1 - (1 - gone) ** 3);
        gliding = { to, next: requestAnimationFrame(move) };
    };
    gliding = { to, next: requestAnimationFrame(move) };
}

/** how much of the way to go each frame, so the photo doesn't flicker as the ring moves */
const CHASE = 0.3;

/** keeps the look close behind whatever the ring is over */
function follow(): void {
    if (!aiming) return;
    const { to } = aiming;
    if (AUTO.some((dial) => look[dial] !== to[dial])) {
        // near the end a share rounds to nothing, so finish it
        const close = AUTO.every((dial) => Math.abs(look[dial] - to[dial]) < 3);
        slide(look, to, close || calm.matches ? 1 : CHASE);
    }
    aiming.next = requestAnimationFrame(follow);
}

/** finishes any move at once, or gives up its ring, so nothing else happens halfway */
function land(): void {
    if (aiming) {
        const { from, next } = aiming;
        cancelAnimationFrame(next);
        aiming = null;
        change(from, true);
    }
    if (!gliding) return;
    cancelAnimationFrame(gliding.next);
    const { to } = gliding;
    gliding = null;
    change(to, true);
}

/** the photo's small copies with its perspective put right */
const straight = (): Photo => bent(photo, frame.tip);

/** once the border is changed by hand it's no longer the date's */
const bordered = (border: Frame['border']): Frame => ({
    ...frame,
    border,
    stamp: { ...frame.stamp, lent: false },
});

/** the date's words, and the picture and border they go on; null when there's none */
function dateOn(): [string, Size, Mat] | null {
    const { stamp, border, pages } = frame;
    const day = dayOn(stamp, photo.day);
    if (!day) return null;
    const picture = framed(photo, frame);
    const words = wordsOf(stamp.face, stamp.order, day);
    return [words, picture, matOf(picture, border, pages)];
}

/** where it is in the picture */
function dateNow(): Place | null {
    const on = dateOn();
    return on && placeOf(frame.stamp, ...on);
}

function reframe(next: Frame, done: boolean): void {
    land();
    if (next.tip !== frame.tip) {
        const was = look;
        const along = <T extends { x: number; y: number }>(spot: T): T =>
            carried(spot, photo, frame.tip, next.tip);
        look = {
            ...look,
            layers: carriedAlong(look.layers, along),
            flareAt:
                look.flareOn && isNear(look.flareAt)
                    ? along(look.flareAt)
                    : look.flareAt,
            prismAt: look.prismOn ? along(look.prismAt) : look.prismAt,
            diopterAt: look.diopterOn ? along(look.diopterAt) : look.diopterAt,
        };
        // the photo moved, but the look didn't change
        if (toggled === was) toggled = look;
    }
    frame = next;
    stage.reframe(frame);
    panel.frame(frame);
    if (done) settle();
}

function tilt(degrees: number, done: boolean): void {
    const held = Math.min(MOST_TILT, Math.max(-MOST_TILT, degrees));
    reframe({ ...frame, tilt: Math.round(held * 10) / 10 }, done);
}

/** a change is finished, so it joins the history */
function settle(called?: [name: string, value: string]): void {
    history.add({ look, frame }, called);
    sync();
}

/** the frame as the thumbnails have it, without a border or a date */
const plainly = (): Frame => ({ ...frame, border: BARE, stamp: UNDATED });

function sync(): void {
    hand.sync();
    panel.sync(look);
    syncPop();
    panel.frame(frame);
    slots.sync(frame.mix, photo.pool.shots);
    camera.sync(look);
    strip.sync(look);
    strip.draw(straight(), look, plainly());
    save.sync();
    syncHistory();
    if (!awake || !workId) return;
    // it's a lot to do after every change, so it waits for a pause
    clearTimeout(keepsIn);
    keepsIn = window.setTimeout(keepNow, KEEPING);
}

/** keeps whatever hasn't been yet */
function keepNow(): Promise<void> {
    clearTimeout(keepsIn);
    if (keepsIn && workId) keeping = keep(workId);
    keepsIn = 0;
    return keeping;
}

/** keeps the work for the next visit */
async function keep(id: string): Promise<void> {
    const files = photo.pool.files.flatMap(({ file }) => file ?? []);
    try {
        await keepWork(
            { id, files, steps: history.steps, at: history.at },
            {
                name: photo.name,
                picture: strip.picture(straight(), look, plainly()),
                print: frame.mix
                    ? null
                    : printOf(photo.thumb, photo.width / photo.height),
            },
        );
        warned = false;
        recentKey.disabled = false;
    } catch {
        if (warned) return;
        warned = true;
        stage.say(
            "This browser can't keep your work. Export it before you leave.",
        );
    }
}

/** brings back the last visit's work, unless something was opened first */
async function wake(): Promise<void> {
    try {
        const work = await lastWork();
        if (!work) return greet();
        const next = await photoIn(work);
        if (awake) return letGo(next.pool);
        show(next, work.id, work);
    } catch {
        greet();
    }
}

/** asks for a photo, when there's none to bring back */
function greet(): void {
    if (awake) return;
    camera.sync(look);
    syncHistory();
    ask.hidden = false;
}

/** nothing works on a photo until there is one */
function setIdle(idle: boolean): void {
    app.classList.toggle('fs-idle', idle);
    for (const node of [camera.node, panel.node, pop.node]) node.inert = idle;
    for (const key of [closeKey, historyKey, exportKey]) key.disabled = idle;
}

/** opens a work's photo, as its history has it */
async function photoIn({ files, steps, at }: Work): Promise<Photo> {
    const slow = files.some(isSlow);
    if (slow) await tell('Developing…');
    const next = photoOf(await openPool(files), steps[at]!.edit.frame.mix);
    if (slow) stage.say('');
    return next;
}

/** goes back to a photo in the Recent list, just as it was left */
async function recall(id: string): Promise<void> {
    recentDrop.close();
    if (id === workId) return;
    const ours = ++asked;
    try {
        await keepNow();
        const work = await workOf(id);
        if (!work) throw new Error('not kept');
        const next = await photoIn(work);
        if (ours !== asked) return letGo(next.pool);
        show(next, id, work);
    } catch {
        if (ours === asked)
            stage.say("That photo won't open. Find its file instead.");
    }
}

async function listRecents(): Promise<void> {
    await keepNow();
    const list = await recents().catch(() => []);
    recentKey.disabled = !list.length;
    recentList.show(list, workId);
}

/** undo, redo, or any step in the list */
function go(to: number): void {
    land();
    const edit = history.go(to);
    if (!edit) return;
    ({ look, frame } = edit);
    catchUp();
    sync();
}

function stepBy(steps: number): void {
    land();
    go(history.at + steps);
}

/** makes the photo and the stage match the frame, which may ask for other shots than it has */
function catchUp(): void {
    mixing = null;
    photo.live = null;
    if (JSON.stringify(photo.mix) !== JSON.stringify(frame.mix)) {
        photo = photoOf(photo.pool, frame.mix);
        describe();
    }
    stage.resize(photo, frame);
}

const HUES = ['red', 'green', 'blue'];

/** merges the shots another way; the crop and whatever was placed on the photo stay where they are in it */
function remix(mix: Mix, value: string): void {
    land();
    mixing = null;
    const { trim } = photo;
    photo = photoOf(photo.pool, mix);
    const now = photo.trim;
    const right = now.left + now.width / 2 - trim.left - trim.width / 2;
    const down = now.top + now.height / 2 - trim.top - trim.height / 2;
    const along = <T extends { x: number; y: number }>(spot: T): T => ({
        ...spot,
        x: (spot.x * trim.width + trim.left - now.left) / now.width,
        y: (spot.y * trim.height + trim.top - now.top) / now.height,
    });
    const size =
        Math.max(trim.width, trim.height) / Math.max(now.width, now.height);
    look = {
        ...look,
        layers: carriedAlong(look.layers, along, size),
        flareAt: look.flareOn ? along(look.flareAt) : look.flareAt,
        prismAt: look.prismOn ? along(look.prismAt) : look.prismAt,
        diopterAt: look.diopterOn ? along(look.diopterAt) : look.diopterAt,
    };
    frame = { ...recropped(frame, trim, now, right, down), mix };
    describe();
    stage.resize(photo, frame);
    settle(['Trichrome', value]);
    redraw();
}

/** the most a shot can be moved, in long sides */
const FURTHEST = 0.25;
/** the long side of the copy that's drawn while a shot moves */
const LIVE = 1600;
/** how far the arrow keys have moved a shot since they were last let go */
let nudged = { x: 0, y: 0 };

/** moves a shot from where it last settled, in photo pixels; null puts it back */
function shove(
    slot: number,
    by: { x: number; y: number } | null,
    done: boolean,
): void {
    const layer = frame.mix?.[slot];
    if (!frame.mix || !layer) return;
    if (by && (by.x || by.y)) {
        const first = photo.pool.files[0]!.image;
        const long = Math.max(first.width, first.height);
        const within = (v: number): number =>
            Math.min(FURTHEST, Math.max(-FURTHEST, v));
        mixing = [...frame.mix];
        mixing[slot] = {
            ...layer,
            x: within(layer.x + by.x / long),
            y: within(layer.y + by.y / long),
        };
    } else mixing = null;
    if (done) {
        photo.live = null;
        if (mixing) remix(mixing, `${HUES[slot]} moved`);
        else redraw();
        return;
    }
    redraw();
}

/** draws the shot in hand where it has got to */
function drawMixing(): void {
    if (!mixing) {
        photo.live = null;
        return;
    }
    if (!photo.live) {
        const size = Math.min(1, LIVE / Math.max(photo.width, photo.height));
        photo.live = el('canvas');
        photo.live.width = Math.max(1, Math.round(photo.width * size));
        photo.live.height = Math.max(1, Math.round(photo.height * size));
    }
    mixOnto(photo.live, photo.pool.shots, mixing, photo.trim, true);
}

/** the picture as it is now, even if the page moves on to another */
async function print(
    long: number,
    onPart: (done: number) => void,
): Promise<HTMLCanvasElement[]> {
    if (!engine) throw new Error('no engine');
    land();
    // without a move that's still in hand
    const ours = { ...photo, live: null };
    const [framing, looks] = [frame, look];
    saving = ours;
    try {
        await grown;
        return await engine.print(ours, framing, looks, long, onPart);
    } finally {
        saving = null;
        if (photo.pool !== ours.pool) letGo(ours.pool);
        redraw();
    }
}

/** `work` is what was done to it on an earlier visit */
function show(next: Photo, id: string, work: Work | null = null): void {
    land();
    // while it's still the one on show
    void keepNow();
    comparing = null;
    slots.release();
    dropOffer();
    mixing = null;
    if (!awake) {
        awake = true;
        ask.hidden = true;
        setIdle(false);
    }
    if (photo.pool !== saving?.pool) letGo(photo.pool);
    frame = { ...WHOLE, mix: next.mix };
    look = { ...START };
    photo = next;
    workId = id;
    history = startHistory({ look, frame }, work);
    ({ look, frame } = history.steps[history.at]!.edit);
    stage.show(photo.name, photo, frame);
    describe();
    sync();
    redraw();
}

/** the photo's name and size, wherever they're written */
function describe(): void {
    panel.describe(photo);
    const millions = (photo.width * photo.height) / 1e6;
    title.textContent = photo.name;
    size.textContent = `${millions.toFixed(1)} MP`;
}

/** goes up with every photo asked for, so a slow one can't replace a later one */
let asked = 0;

/** says something, and waits long enough for it to show */
async function tell(words: string): Promise<void> {
    stage.say(words);
    await new Promise((next) => setTimeout(next, 50));
}

/** one photo, or three shots to merge */
async function open(files: File[]): Promise<void> {
    const [file] = files;
    if (!file) return;
    if (files.length !== 1 && files.length !== 3) {
        stage.say('Open one photo, or three shots to merge.');
        return;
    }
    const ours = ++asked;
    try {
        if (files.length === 3) await tell('Merging three shots…');
        else if (isSlow(file)) await tell('Developing…');
        await keepNow();
        const id = await idOf(files);
        const work = await workOf(id).catch(() => null);
        const again = work && afresh(work);
        const next = again ? await photoIn(again) : await openPhoto(files);
        const like =
            again || next.mix
                ? null
                : await lent(
                      id,
                      printOf(next.thumb, next.width / next.height),
                  ).catch(() => null);
        if (ours !== asked) return letGo(next.pool);
        show(next, id, again ?? like);
        // the browser may clear what it keeps when the disk fills up, unless it's asked not to
        void navigator.storage?.persist?.().catch(() => false);
        if (again !== work)
            stage.say("You've edited this one before. Undo brings it back.");
        else if (like)
            stage.say("You've edited one like this. Undo tries its edits.");
        else if (files.length === 3 || isSlow(file)) stage.say('');
    } catch (error) {
        if (ours !== asked) return;
        stage.say(
            error instanceof Mismatch
                ? 'The three shots need to be the same shape.'
                : files.length === 3
                  ? "Those three won't merge here. Try saving them as JPEGs."
                  : "That file won't open here. Try saving it as a JPEG.",
        );
    }
}

function key(
    name: IconName,
    text: string,
    onClick: () => void,
    className = '',
): HTMLButtonElement {
    const node = button('', onClick, `fs-btn ${className}`);
    node.append(icon(name), el('span', '', text));
    node.setAttribute('aria-label', text);
    return node;
}

const picker = el('input');
picker.type = 'file';
picker.accept = KINDS;
picker.multiple = true;
picker.addEventListener('change', () => {
    // a copy, as clearing the picker empties its list
    void open([...(picker.files ?? [])]);
    picker.value = '';
});

/** the empty slot a photo is being chosen for */
let filling = 0;

/** puts a photo in a slot. An ordinary photo gives the other two colours itself */
async function fill(slot: number, file: File): Promise<void> {
    const { pool } = photo;
    const ours = ++asked;
    await tell('Lining it up…');
    try {
        const shot = await addTo(pool, file);
        if (ours !== asked || photo.pool !== pool) return;
        const own = { shot: 0, x: 0, y: 0 };
        const mix: Mix = frame.mix ? [...frame.mix] : [own, own, own];
        mix[slot] = { shot, x: 0, y: 0 };
        remix(mix, `${HUES[slot]} added`);
        stage.say('');
    } catch (error) {
        if (ours !== asked) return;
        stage.say(
            error instanceof Mismatch
                ? 'It needs to be the same shape as the others.'
                : "That file won't open here. Try saving it as a JPEG.",
        );
    }
}

const shotPicker = el('input');
shotPicker.type = 'file';
shotPicker.accept = KINDS;
shotPicker.multiple = true;
shotPicker.addEventListener('change', () => {
    const files = [...(shotPicker.files ?? [])];
    shotPicker.value = '';
    if (files.length === 1) void fill(filling, files[0]!);
    else void open(files);
});

/** the picture for an alpha mask */
const maskPicker = el('input');
maskPicker.type = 'file';
maskPicker.accept = 'image/*';
maskPicker.addEventListener('change', () => {
    const file = maskPicker.files?.[0];
    maskPicker.value = '';
    if (file) void maskWith(file);
});

async function maskWith(file: File): Promise<void> {
    const was = hand.shape();
    try {
        const image = await createImageBitmap(file);
        const map = keepPicture(greyFrom(image));
        image.close();
        // another shape may have been picked up meanwhile
        if (hand.shape() === was) hand.reshape({ map }, true);
    } catch {
        stage.say("That picture won't open. Try saving it as a PNG.");
    }
}

const openKey = key('open', 'Open', () => picker.click());
openKey.title = 'One photo, or three shots to merge';
const touch = matchMedia('(hover: none)').matches;
/** fills the stage until there's a photo */
const ask = button('', () => picker.click(), 'fs-ask');
ask.hidden = true;
ask.append(
    icon('open', 4),
    el('b', '', touch ? 'Open a photo' : 'Drop a photo here'),
    ...(touch ? [] : [el('span', '', 'or click to open one')]),
);
const recentKey = key('recent', 'Recent', () => recentDrop.toggle());
recentKey.disabled = true;
const recentList = buildRecent(
    (id) => void recall(id),
    (id) => void forgetWork(id).then(listRecents, listRecents),
);
const recentDrop = buildDrop(
    recentKey,
    'Recent',
    [recentList.node],
    () => void listRecents(),
);
recentDrop.node.classList.add('fs-recent-drop');
const title = el('span', 'fs-title');
const size = el('span', 'fs-size');
const undoKey = key('undo', 'Undo', () => stepBy(-1));
const redoKey = key('redo', 'Redo', () => stepBy(1));

/** the button carries the pile itself: a plate for each change, hollow once undone */
const pile = el('i', 'fs-pile');
const historyKey = button('', () => historyDrop.toggle());
historyKey.append(pile, el('span', '', 'History'));
const list = el('ol', 'fs-steps');
const historyDrop = buildDrop(historyKey, 'History', [list], () =>
    // it has no size until it shows
    requestAnimationFrame(() =>
        list
            .querySelector('[aria-current]')
            ?.scrollIntoView({ block: 'nearest' }),
    ),
);

const PLATES = 5;

function syncHistory(): void {
    const { steps, at } = history;
    undoKey.disabled = at === 0;
    redoKey.disabled = at === steps.length - 1;
    historyKey.setAttribute(
        'aria-label',
        `History, ${at} of ${steps.length - 1} changes`,
    );
    // the plates nearest to where we stand, newest on top
    const from = Math.max(1, Math.min(at - PLATES + 2, steps.length - PLATES));
    pile.replaceChildren(
        ...Array.from({ length: PLATES }, (_, i) => {
            const step = from + PLATES - 1 - i;
            return el(
                'i',
                step >= steps.length
                    ? 'fs-none'
                    : step > at
                      ? 'fs-undone'
                      : step === at
                        ? 'fs-now'
                        : '',
            );
        }),
    );
    list.replaceChildren(
        ...steps
            .map((step, i) => {
                const node = button(
                    '',
                    () => go(i),
                    i > at ? 'fs-step fs-undone' : 'fs-step',
                );
                node.append(el('b', '', step.name), el('em', '', step.value));
                if (i === at) node.setAttribute('aria-current', 'step');
                return el('li', '', node);
            })
            .reverse(),
    );
}

const closeKey = key('loupe', '100%', () => stage.toggleClose(), 'fs-zoom');
closeKey.title = 'Click for true size, scroll on the photo to zoom';
const zoomText = closeKey.querySelector('span')!;
const save = buildSave(
    () => {
        const { pages, border } = frame;
        const { width, height } = matOf(framed(photo, frame), border, pages);
        return { width: width / pages, height, pages, name: photo.name };
    },
    print,
    () => {
        exportDrop.close();
        dropOffer();
    },
    (text) => stage.say(text),
    (files, share) => {
        offerKey.textContent = files > 1 ? 'Save photos' : 'Save photo';
        sharing = share;
        offer.hidden = false;
    },
);
/** shows the phone's share sheet for the last export */
let sharing: (() => Promise<boolean>) | null = null;
const offerKey = button(
    '',
    () => void sharing?.().then((used) => used && dropOffer()),
    'fs-btn fs-main',
);
const offer = el(
    'div',
    'fs-offer',
    offerKey,
    clearKey('Put away', () => dropOffer()),
);
offer.hidden = true;
function dropOffer(): void {
    offer.hidden = true;
    sharing = null;
}
const exportKey = key('save', 'Export', () => exportDrop.toggle(), 'fs-main');
const exportDrop = buildDrop(exportKey, 'Export', save.nodes, save.sync);

/** the Grab tool's drag */
function pull(spot: Spot, up: number | null, done: boolean): void {
    if (!held) {
        land();
        held = { from: look, to: grab(straight(), look, spot) };
    }
    const { from, to } = held;
    if (done) held = null;
    if (up === null) {
        stage.say('');
        look = from;
        sync();
        redraw();
        return;
    }
    const now = to(up);
    const words = (
        [
            ['Shadows', 'shadows'],
            ['Midtones', 'midtones'],
            ['Highlights', 'highlights'],
        ] as const
    )
        .filter(([, dial]) => now[dial] !== from[dial])
        .map(([name, dial]) => `${name} ${now[dial]}`.replace('-', '−'));
    stage.say(words.join(', '));
    look = { ...from, ...now };
    if (done && words.length) settle(['Grab', up > 0 ? 'lighter' : 'darker']);
    else {
        panel.sync(look);
        camera.sync(look);
    }
    redraw();
}

function compare(way: CompareWay | null): void {
    land();
    comparing = way;
    toggled = look;
    redraw();
}

function peek(held: string | null): void {
    if (peeking === held) return;
    peeking = held;
    redraw();
}

const isTyping = (at: EventTarget | null): boolean =>
    at instanceof HTMLInputElement && at.type === 'text';

window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        const dropped = [recentDrop, historyDrop, exportDrop].map((drop) =>
            drop.close(),
        );
        if (!dropped.includes(true)) camera.close();
    }
    if (e.key === '\\' && !isTyping(e.target)) peek(e.code);
    if (!e.ctrlKey && !e.metaKey) return;
    const letter = e.key.toLowerCase();
    const back = letter === 'z' && !e.shiftKey;
    const on = letter === 'y' || (letter === 'z' && e.shiftKey);
    if (!back && !on) return;
    e.preventDefault();
    stepBy(back ? -1 : 1);
});
window.addEventListener('keyup', (e) => {
    if (e.code === peeking) peek(null);
});
window.addEventListener('blur', () => peek(null));
// the page may not come back
document.addEventListener('visibilitychange', () => {
    if (document.hidden) void keepNow();
});
window.addEventListener('pagehide', () => void keepNow());
window.addEventListener('dragover', (e) => {
    e.preventDefault();
    document.body.classList.add('fs-dropping');
});
window.addEventListener('dragleave', (e) => {
    if (!e.relatedTarget) document.body.classList.remove('fs-dropping');
});
window.addEventListener('drop', (e) => {
    e.preventDefault();
    document.body.classList.remove('fs-dropping');
    void open([...(e.dataTransfer?.files ?? [])]);
});

const logo = el('h1', 'fs-logo', icon('logo', 2), icon('wordmark', 2));
logo.setAttribute('aria-label', 'Fieldstrip');

wear(lastFinish());
app.append(
    el(
        'header',
        'fs-bar',
        logo,
        openKey,
        recentDrop.node,
        el('div', 'fs-file', title, size),
        undoKey,
        redoKey,
        historyDrop.node,
        closeKey,
        exportDrop.node,
    ),
    stage.node,
    ask,
    offer,
    camera.node,
    panel.node,
    pop.node,
);
// the marks would hide what a slider is doing
panel.node.addEventListener('pointerdown', (e) => {
    const slides = (e.target as Element).closest('.fs-track, .fs-range');
    if (slides && !slides.closest('.fs-masker')) app.classList.add('fs-quiet');
});
for (const name of ['pointerup', 'pointercancel'] as const)
    window.addEventListener(name, () => app.classList.remove('fs-quiet'));
fitScreen(app);
hintByTouch((text) => stage.say(text));
panel.hold(null);
setIdle(true);
void wake().then(listRecents);
if (!engine)
    stage.say('This browser is missing WebGL 2, which draws the photo.');
