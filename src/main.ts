// Puts the page together and keeps the picture in step with the look

import '@fontsource/departure-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-500.css';
import '@fontsource/jetbrains-mono/latin-700.css';
import './style.css';
import { AUTO, meter, type Spot } from './auto.ts';
import { bent, carried, FLAT, isNear } from './bend.ts';
import { BARE, matOf, reshaped } from './border.ts';
import { button, el } from './dom.ts';
import { buildDrop } from './drop.ts';
import {
    FINISHES,
    lastFinish,
    rgbOf,
    wearFinish,
    type FinishName,
} from './finish.ts';
import {
    framed,
    MOST_TILT,
    paged,
    shaped,
    WHOLE,
    type Frame,
} from './frame.ts';
import { between, GRADE, ungraded } from './grade.ts';
import { startHistory } from './history.ts';
import { icon, type IconName } from './icons.ts';
import { START, type Look, type Swatch } from './look.ts';
import { buildCamera } from './camera.ts';
import { buildEngine } from './engine.ts';
import { buildRing, REACH } from './meter.ts';
import { buildPanel } from './panel.ts';
import { openPhoto, testCard, type Photo } from './photo.ts';
import { paint } from './preview.ts';
import { freshSwatch } from './recolour.ts';
import { buildSave } from './save.ts';
import { buildStage } from './stage.ts';
import { buildStrip } from './strip.ts';
import { cssOf } from './swatches.ts';
import { merge, Mismatch } from './trichrome.ts';
import { keepWork, lastWork, type Work } from './work.ts';

let photo = testCard();
let look: Look = { ...START };
let frame: Frame = WHOLE;
let history = startHistory({ look, frame });
let back: [number, number, number] = [0, 0, 0];
/** the photo being exported, which must stay open until it's done */
let saving: Photo | null = null;
let comparing = false;
/** where Auto or a ready-made grade is taking the look, and the frame it moves on next */
let gliding: { to: Look; next: number } | null = null;
/** while Auto's ring is out: the look before, and the one it is asking for */
let aiming: {
    ask: ReturnType<typeof meter>;
    from: Look;
    to: Look;
    next: number;
} | null = null;
/** while a colour is being picked: the photo as it looks before any swatch or grading */
let picking: ImageData | null = null;
/** the swatch whose reach is on show, with everything else greyed */
let only: Swatch | null = null;
/** where the flare's light was before it was dragged */
let sunFrom = START.flareAt;
/** the subject's ellipse is only marked while it is */
let shutterOpen = false;
/** a photo is on show, so there's work to keep */
let awake = false;
/** the last work couldn't be kept, and we've said so */
let warned = false;
let due = 0;
/** what the tone chart shows now */
let charted: { look?: Look; photo?: Photo } = {};

const stage = buildStage({
    move: () => {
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
    subject: (part, done) => {
        land();
        change(part, done);
        if (!done) panel.sync(look);
    },
    drawn: () => panel.drawn(),
});
const engine = buildEngine(stage.canvas, () => redraw());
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
        closeKey.disabled = part === 'body';
        shutterOpen = part === 'shutter';
        redraw();
    },
    (openness) => app.style.setProperty('--fs-open', openness.toFixed(4)),
);
const panel = buildPanel(
    camera.icons,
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
        pages: (pages) => reframe(paged(photo, frame, pages), true),
        tilt: (degrees, done) => tilt(degrees, done),
        level: (on) => stage.setLevelling(on),
        draw: (on) => stage.setDrawing(on),
        bend: (on) => stage.setBending(on),
        unbend: () => reframe({ ...frame, tip: FLAT }, true),
        border: (part, done) =>
            reframe({ ...frame, border: { ...frame.border, ...part } }, done),
        borderShape: (shape) =>
            reframe({ ...frame, border: reshaped(frame.border, shape) }, true),
        startOver: () => {
            land();
            look = { ...START };
            reframe(WHOLE, true);
        },
    },
    buildRing(
        'Auto',
        'Press to suit the whole photo, or drag onto your subject',
        '',
        {
            press: () => {
                land();
                glide({ ...look, ...meter(straight(), frame, look)() });
            },
            lift: () => {
                land();
                const ask = meter(straight(), frame, look);
                aiming = { ask, from: look, to: look, next: 0 };
                follow();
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
    (part) => {
        land();
        glide({ ...look, ...part });
    },
);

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

function redraw(): void {
    due ||= requestAnimationFrame(() => {
        due = 0;
        engine?.draw(
            photo,
            frame,
            stage.view(),
            comparing ? null : look,
            back,
            only,
        );
        const moves = look.streak || look.split;
        stage.outline(shutterOpen && moves && !comparing ? look : null);
        // the view can change without the tones, as when the camera opens
        if (charted.look === look && charted.photo === photo) return;
        charted = { look, photo };
        // the tones are counted before these
        const plain = ungraded(look);
        const { tones } = paint(photo.sample, photo.levels, plain, photo.stage);
        panel.chart(look, tones);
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

function reframe(next: Frame, done: boolean): void {
    land();
    if (next.tip !== frame.tip) {
        const along = <T extends { x: number; y: number }>(spot: T): T =>
            carried(spot, photo, frame.tip, next.tip);
        look = {
            ...look,
            still: look.still && along(look.still),
            flareAt:
                look.flareOn && isNear(look.flareAt)
                    ? along(look.flareAt)
                    : look.flareAt,
        };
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

function sync(): void {
    panel.sync(look);
    panel.frame(frame);
    camera.sync(look);
    strip.sync(look);
    // the thumbnails go without a border
    strip.draw(straight(), look, { ...frame, border: BARE });
    save.sync();
    syncHistory();
    if (awake) void keep();
}

/** keeps the work for the next visit */
async function keep(): Promise<void> {
    try {
        await keepWork({
            file: photo.file,
            steps: history.steps,
            at: history.at,
        });
        warned = false;
    } catch {
        if (warned || !photo.file) return;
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
        const last = work?.file ? await openPhoto(work.file) : photo;
        if (!awake) show(last, work);
        else if (last !== photo) letGo(last);
    } catch {
        if (!awake) show(photo);
    }
}

/** undo, redo, or any step in the list */
function go(to: number): void {
    land();
    const edit = history.go(to);
    if (!edit) return;
    ({ look, frame } = edit);
    stage.reframe(frame);
    sync();
}

function stepBy(steps: number): void {
    land();
    go(history.at + steps);
}

/** gives a photo's memory back at once */
function letGo({ full }: Photo): void {
    if (full instanceof ImageBitmap) full.close();
}

/** the picture as it is now, even if the page moves on to another */
async function print(
    long: number,
    onPart: (done: number) => void,
): Promise<HTMLCanvasElement[]> {
    if (!engine) throw new Error('no engine');
    land();
    const [ours, framing, looks] = [photo, frame, look];
    saving = ours;
    try {
        await grown;
        return await engine.print(ours, framing, looks, long, onPart);
    } finally {
        saving = null;
        if (photo !== ours) letGo(ours);
        redraw();
    }
}

/** `work` is what was done to it on an earlier visit */
function show(next: Photo, work: Work | null = null): void {
    land();
    awake = true;
    app.classList.remove('fs-waking');
    if (photo !== next) {
        if (photo !== saving) letGo(photo);
        frame = WHOLE;
        look = { ...START };
    }
    photo = next;
    history = startHistory({ look, frame }, work);
    ({ look, frame } = history.steps[history.at]!.edit);
    stage.show(photo.name, photo, frame);
    panel.describe(photo);
    const millions = (photo.width * photo.height) / 1e6;
    title.textContent = photo.name;
    size.textContent = `${millions.toFixed(1)} MP`;
    sync();
    redraw();
}

/** goes up with every photo asked for, so a slow one can't replace a later one */
let asked = 0;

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
        if (files.length === 3) {
            stage.say('Merging three shots…');
            // long enough for the words to show
            await new Promise((next) => setTimeout(next, 50));
        }
        const next = await openPhoto(
            files.length === 3 ? await merge(files) : file,
        );
        if (ours !== asked) return letGo(next);
        show(next);
        if (files.length === 3) stage.say('');
    } catch (error) {
        if (ours !== asked) return;
        stage.say(
            error instanceof Mismatch
                ? 'The three shots need to be the same shape.'
                : files.length === 3
                  ? "Those three won't merge here. Try JPEG, PNG or WebP."
                  : "That file won't open here. Try a JPEG, PNG or WebP.",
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
picker.accept = 'image/*';
picker.multiple = true;
picker.addEventListener('change', () => {
    // a copy, as clearing the picker empties its list
    void open([...(picker.files ?? [])]);
    picker.value = '';
});

const openKey = key('open', 'Open', () => picker.click());
openKey.title = 'One photo, or three shots to merge';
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
const compareKey = key('compare', 'Compare', () => {});
compareKey.title = 'Hold to see the original';
const save = buildSave(() => {
    const { pages, border } = frame;
    const { width, height } = matOf(framed(photo, frame), border, pages);
    return { width: width / pages, height, pages, name: photo.name };
}, print);
const exportDrop = buildDrop(
    key('save', 'Export', () => exportDrop.toggle(), 'fs-main'),
    'Export',
    save.nodes,
    save.sync,
);

const compare = (on: boolean): void => {
    if (comparing === on) return;
    comparing = on;
    redraw();
};
compareKey.addEventListener('pointerdown', () => compare(true));
for (const end of ['pointerup', 'pointerleave', 'pointercancel', 'blur'])
    compareKey.addEventListener(end, () => compare(false));
compareKey.addEventListener('keydown', (e) => {
    if (e.key === ' ' || e.key === 'Enter') compare(true);
});
compareKey.addEventListener('keyup', () => compare(false));
compareKey.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        const dropped = [historyDrop, exportDrop].map((drop) => drop.close());
        if (!dropped.includes(true)) camera.close();
    }
    if (!e.ctrlKey && !e.metaKey) return;
    const letter = e.key.toLowerCase();
    const back = letter === 'z' && !e.shiftKey;
    const on = letter === 'y' || (letter === 'z' && e.shiftKey);
    if (!back && !on) return;
    e.preventDefault();
    stepBy(back ? -1 : 1);
});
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

wear(lastFinish());
app.append(
    el(
        'header',
        'fs-bar',
        el('h1', 'fs-logo', icon('logo', 2), el('span', '', 'Fieldstrip')),
        openKey,
        el('div', 'fs-file', title, size),
        undoKey,
        redoKey,
        historyDrop.node,
        closeKey,
        compareKey,
        exportDrop.node,
    ),
    stage.node,
    camera.node,
    panel.node,
);
panel.hold(null);
app.classList.add('fs-waking');
void wake();
if (!engine)
    stage.say('This browser is missing WebGL 2, which draws the photo.');
