// The menu beside the photo: the tone chart, then the dials for whichever camera part is in hand.
// Phones have the tray instead

import { buildDater } from './dater.ts';
import { button, clearKey, el, pen } from './dom.ts';
import type { FinishName } from './finish.ts';
import { buildGlow } from './glow.ts';
import { buildGrip, type Pull } from './grip.ts';
import { GRADE } from './grade.ts';
import { buildGrader } from './grader.ts';
import { isTipped } from './bend.ts';
import {
    BARE,
    type Border,
    type BorderInk,
    type BorderShape,
} from './border.ts';
import {
    MOST_TILT,
    isLocked,
    RATIOS,
    type Frame,
    type Ratio,
    type Shape,
} from './frame.ts';
import { dialOf, type Hand } from './hand.ts';
import { icon, type IconName } from './icons.ts';
import { keyRow } from './keys.ts';
import { EDIT_NAMES, type Edits } from './layers.ts';
import { buildLeaker } from './leaker.ts';
import { START, type Dial, type Look, type Swatch } from './look.ts';
import { buildMasker } from './masker.ts';
import type { MenuName, PartName } from './model.ts';
import type { Photo } from './photo.ts';
import { TONES, toneColour } from './preview.ts';
import { buildRibber } from './ribber.ts';
import { buildShaker } from './shaker.ts';
import { buildSlider, buildValue } from './slider.ts';
import type { Slots } from './slots.ts';
import { UNDATED, type Stamp } from './stamp.ts';
import { narrow, onDouble } from './touch.ts';
import { buildTray } from './tray.ts';
import { buildSplitter } from './splitter.ts';
import { COPPER } from './solarise.ts';
import { ORIGINAL, styleOf } from './styles.ts';
import { buildSubject } from './subject.ts';
import { buildSwatches } from './swatches.ts';

/** `done` is false while a slider is still being dragged */
export type Change = (part: Partial<Look>, done: boolean) => void;

/** what the body's menu can do to the photo */
export interface Handling {
    turn(quarters: number): void;
    flip(way: 'across' | 'down'): void;
    shape(shape: Shape): void;
    /** locks the crop's proportions, or lets go of them */
    lock(): void;
    pages(pages: 1 | 2): void;
    /** `done` is false while the level is still being dragged */
    tilt(degrees: number, done: boolean): void;
    /** starts or stops drawing a line to level by */
    level(on: boolean): void;
    /** drags on the photo tip it, for perspective */
    bend(on: boolean): void;
    unbend(): void;
    border(part: Partial<Border>, done: boolean): void;
    borderShape(shape: BorderShape): void;
    stamp(part: Partial<Stamp>, done: boolean): void;
    startOver(): void;
    /** changes the framing itself, for what has no way of its own */
    set(part: Partial<Frame>, done: boolean): void;
    /** takes back every turn and flip */
    unturn(): void;
    /** drags on the photo move the flare's light or the prism's clear spot, while it's on */
    place(spot: 'flareAt' | 'prismAt' | null): void;
}

export interface Panel {
    node: HTMLElement;
    sync(look: Look): void;
    /** the same, for a change to the layer in hand that's still going on */
    touch(look: Look): void;
    frame(frame: Frame): void;
    /** the line is drawn, or given up */
    levelled(): void;
    /** a trichrome's shot is to be dragged, so nothing else is */
    moving(): void;
    /** shows a part's menu, or the layers'; null once it's shut */
    hold(part: MenuName | null): void;
    describe(photo: Photo): void;
    wear(finish: FinishName): void;
    /** `middle` is the photo's middle tone */
    chart(look: Look, tones: Uint32Array, middle: number): void;
}

interface Control {
    node: HTMLElement;
    sync(look: Look): void;
}

function slider(
    name: string,
    dial: Dial,
    low: number,
    change: Change,
): Control {
    const { node, show } = buildSlider(name, low, START[dial], (value, done) =>
        change({ [dial]: value }, done),
    );
    return { node, sync: (look) => show(look[dial]) };
}

const heading = (name: string): Control => ({
    node: el('h3', 'fs-sub', name),
    sync: () => {},
});

function choice<
    K extends 'grain' | 'format' | 'flareKind' | 'splitKind' | 'prismKind',
>(name: string, key: K, options: [Look[K], string][], change: Change): Control {
    const row = keyRow(name, options, (value) =>
        change({ [key]: value }, true),
    );
    return { node: row.node, sync: (look) => row.press(look[key]) };
}

/** an effect to switch on by its name; off, it folds away, or stays and goes grey */
function effect(
    name: string,
    key:
        | 'vignetteOn'
        | 'leakOn'
        | 'flareOn'
        | 'oilOn'
        | 'ribsOn'
        | 'prismOn'
        | 'diopterOn'
        | 'halationOn'
        | 'grainOn',
    off: 'folds' | 'greys',
    change: Change,
    ...inside: Control[]
): Control {
    const tick = el('input', 'fs-tick');
    tick.type = 'checkbox';
    tick.addEventListener('change', () =>
        change({ [key]: tick.checked }, true),
    );
    const body = el('fieldset', 'fs-set', ...inside.map((c) => c.node));
    const node = el(
        'div',
        '',
        el('label', 'fs-sub fs-switch', name, tick),
        body,
    );
    node.dataset.effect = key;
    return {
        node,
        sync: (look) => {
            tick.checked = look[key];
            if (off === 'folds') body.hidden = !look[key];
            // the glow pad isn't a form's, so being disabled wouldn't stop it
            else body.disabled = body.inert = !look[key];
            for (const c of inside) c.sync(look);
        },
    };
}

function section(
    name: string,
    dials: (keyof Look)[],
    change: Change,
    ...inside: Node[]
): HTMLElement {
    const reset = button(
        'Reset',
        () =>
            change(
                Object.fromEntries(dials.map((dial) => [dial, START[dial]])),
                true,
            ),
        'fs-reset',
    );
    reset.hidden = dials.length === 0;
    reset.setAttribute('aria-label', `Reset ${name.toLowerCase()}`);
    return el(
        'section',
        'fs-section',
        el('header', 'fs-head', el('h2', '', name), reset),
        el('div', 'fs-body', ...inside),
    );
}

/** a file's name on one line; a long one loses its end but keeps its type */
function fileName(name: string): HTMLElement {
    const dot = name.lastIndexOf('.');
    const at = dot > 0 ? dot : name.length;
    const node = el(
        'span',
        'fs-name',
        el('span', '', name.slice(0, at)),
        name.slice(at),
    );
    node.title = name;
    return node;
}

/** the tray's usual height, which the photo makes room for; it must match --fs-rest */
const TRAY = 210;

/** `parts` swaps between the menus; `cards` holds the styles, for the filter's; `auto` goes by the tone chart, and `skin` picks the skin, `balance` finds the white balance, `dropper` picks colours, which `only` shows; `sun` puts the flare on a light; `flame` picks what Burn burns; `glide` moves the sliders to a look; `colours` finds the photo's main ones; `picture` asks for one to mask with, and `masking` hears when the mask's own settings are in use */
export function buildPanel(
    parts: HTMLElement,
    cards: HTMLElement,
    change: Change,
    pull: Pull,
    wear: (finish: FinishName) => void,
    handling: Handling,
    auto: HTMLElement,
    skin: () => void,
    balance: HTMLButtonElement,
    dropper: HTMLButtonElement,
    only: (swatch: Swatch | null) => void,
    sun: HTMLButtonElement,
    prism: HTMLButtonElement,
    flame: HTMLButtonElement,
    glide: (part: Partial<Look>) => void,
    slots: Slots,
    colours: () => Swatch['at'][],
    hand: Hand,
    picture: () => void,
    masking: (on: boolean) => void,
): Panel {
    /** the look on show */
    let shownLook = START;
    const canvas = el('canvas', 'fs-chart');
    canvas.width = TONES * 4;
    canvas.height = 72;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute(
        'aria-label',
        "The photo's tones, dark to light, in the colours they become",
    );
    const ctx = pen(canvas);

    const kind = choice(
        'Kind of grain',
        'grain',
        [
            ['film', 'Film'],
            ['speckle', 'Speckle'],
            ['dither', 'Dither'],
        ],
        change,
    );
    const filmOnly = [
        slider('Roughness', 'roughness', 0, change),
        slider('Colour', 'colour', 0, change),
        choice(
            'Film format',
            'format',
            [
                ['16mm', '16mm'],
                ['35mm', '35mm'],
                ['120', '120'],
            ],
            change,
        ),
    ];
    const glow = buildGlow(change);
    // the lamp keeps up with the dials under it
    const shine: Change = (part, done) => {
        glow.show(part);
        change(part, done);
    };
    const match = el('input', 'fs-tick');
    match.type = 'checkbox';
    match.addEventListener('change', () => shine({ own: match.checked }, true));
    const matchRow = el('label', 'fs-check', match, 'Match light source');
    const glows = [
        glow,
        { node: matchRow, sync: (look: Look) => (match.checked = look.own) },
        slider('Strength', 'halation', 0, shine),
        slider('Threshold', 'threshold', 0, shine),
        slider('Mist', 'mist', 0, shine),
    ];
    const edges = [
        slider('Size', 'vignetteSize', 0, change),
        slider('Softness', 'vignetteSoft', 0, change),
    ];
    // these do nothing without a vignette
    const edgeBody = el('fieldset', 'fs-set', ...edges.map((c) => c.node));
    const whose = buildSubject(hand, () => shownLook, change);
    // there's nothing to keep sharp until something moves
    const subject = el(
        'fieldset',
        'fs-set',
        el('h3', 'fs-sub', 'Subject'),
        whose.node,
    );
    const flareKind = choice(
        'Kind of flare',
        'flareKind',
        [
            ['ghosts', 'Ghosts'],
            ['streak', 'Streak'],
            ['star', 'Star'],
        ],
        change,
    );
    const prismKind = choice(
        'Kind of prism',
        'prismKind',
        [
            ['repeat', 'Repeat'],
            ['mirror', 'Mirror'],
            ['swirl', 'Swirl'],
        ],
        change,
    );
    const prismSlices = keyRow<number>(
        'Slices',
        [3, 4, 5, 6, 8, 12].map((n) => [n, String(n)]),
        (value) => change({ prismSlices: value }, true),
    );
    const burning = [
        slider('Spread', 'reach', 0, change),
        slider('Hot', 'hot', -100, change),
        slider('Cold', 'cold', -100, change),
    ];
    const burn = el(
        'div',
        '',
        el('div', 'fs-title-row', el('h3', 'fs-sub', 'Heat'), flame),
        ...burning.map((c) => c.node),
    );
    const toned = el('input', 'fs-btn fs-ink');
    toned.type = 'color';
    toned.title = 'Tint';
    toned.setAttribute('aria-label', toned.title);
    // the picker opens on the colour it has, and white would tint nothing
    toned.addEventListener('click', () => {
        if (untone.disabled) change({ toned: COPPER }, true);
    });
    toned.addEventListener('input', () =>
        change({ toned: toned.value }, false),
    );
    toned.addEventListener('change', () =>
        change({ toned: toned.value }, true),
    );
    const untone = clearKey('Clear tint', () => change({ toned: null }, true));
    const turning = [
        slider('Turn', 'turn', -100, change),
        slider('Glow', 'rim', 0, change),
    ];
    const solar = el(
        'div',
        '',
        ...turning.map((c) => c.node),
        el('div', 'fs-title-row', el('h3', 'fs-sub', 'Tint'), toned, untone),
    );
    const controls: Record<Exclude<PartName, 'body'>, Control[]> = {
        filter: [
            slider('Shift', 'shift', -100, change),
            slider('Strength', 'strength', 0, change),
            {
                node: burn,
                sync: (look) => {
                    burn.hidden = look.style !== 'burn';
                    for (const c of burning) c.sync(look);
                },
            },
            {
                node: solar,
                sync: (look) => {
                    solar.hidden = look.style !== 'solarise';
                    for (const c of turning) c.sync(look);
                    toned.value = look.toned ?? '#ffffff';
                    untone.disabled = look.toned === null;
                },
            },
        ],
        lens: [
            heading('Light'),
            slider('Exposure', 'exposure', -100, change),
            slider('Contrast', 'contrast', -100, change),
            slider('Midtones', 'midtones', -100, change),
            slider('Highlights', 'highlights', -100, change),
            slider('Shadows', 'shadows', -100, change),
            heading('Detail'),
            slider('Clarity', 'clarity', -100, change),
            slider('Sharpen', 'sharpen', 0, change),
            slider('Dehaze', 'dehaze', -100, change),
            {
                node: el(
                    'div',
                    'fs-title-row fs-balance',
                    el('h3', 'fs-sub', 'Colour'),
                    balance,
                ),
                sync: () => {},
            },
            slider('Temp', 'warmth', -100, change),
            slider('Tint', 'tint', -100, change),
            slider('Saturation', 'saturation', -100, change),
            heading('Colour grading'),
            buildGrader(change, glide),
            buildSwatches(skin, dropper, change, only),
        ],
        shutter: [
            heading('Long exposure'),
            buildShaker(change),
            heading('Colour split'),
            choice(
                'Kind of split',
                'splitKind',
                [
                    ['shift', 'Shift'],
                    ['twist', 'Twist'],
                    ['warp', 'Warp'],
                ],
                change,
            ),
            buildSplitter(change),
            {
                node: subject,
                sync: (look) => {
                    subject.disabled = !look.streak && !look.split;
                    // on phones the tray sees to this
                    if (subject.disabled && !narrow.matches) hand.choose(false);
                    whose.sync();
                },
            },
            effect(
                'Lens flare',
                'flareOn',
                'folds',
                change,
                {
                    node: el('div', 'fs-pair', flareKind.node, sun),
                    sync: flareKind.sync,
                },
                slider('Brightness', 'flare', 0, change),
                slider('Size', 'flareSize', 0, change),
                slider('Hue', 'flareHue', -100, change),
            ),
            effect(
                'Oil film',
                'oilOn',
                'folds',
                change,
                slider('Strength', 'oil', 0, change),
                slider('Bands', 'oilBands', 0, change),
                slider('Hue', 'oilHue', -100, change),
            ),
            effect(
                'Prism',
                'prismOn',
                'folds',
                change,
                {
                    node: el('div', 'fs-pair', prismKind.node, prism),
                    sync: prismKind.sync,
                },
                {
                    node: prismSlices.node,
                    sync: (look) => prismSlices.press(look.prismSlices),
                },
                slider('Clear', 'prismSize', 0, change),
                slider('Turn', 'prismTurn', -100, change),
                slider('Rainbow', 'prismFringe', 0, change),
            ),
            effect(
                'Diopter',
                'diopterOn',
                'folds',
                change,
                slider('Zoom', 'diopter', 0, change),
                slider('Blur', 'diopterBlur', 0, change),
            ),
            effect(
                'Ribbed',
                'ribsOn',
                'folds',
                change,
                buildRibber(change),
                slider('Strength', 'ribs', 0, change),
            ),
            effect(
                'Light leak',
                'leakOn',
                'folds',
                change,
                buildLeaker(change),
            ),
            effect(
                'Vignette',
                'vignetteOn',
                'folds',
                change,
                slider('Amount', 'vignette', -100, change),
                {
                    node: edgeBody,
                    sync: (look) => {
                        edgeBody.disabled = !look.vignette;
                        for (const c of edges) c.sync(look);
                    },
                },
            ),
        ],
        film: [
            effect(
                'Grain',
                'grainOn',
                'greys',
                change,
                kind,
                slider('Amount', 'amount', 0, change),
                slider('Size', 'size', 0, change),
                ...filmOnly,
            ),
            effect('Halation', 'halationOn', 'greys', change, ...glows),
        ],
    };
    const dater = buildDater(handling.stamp);
    /** the photo's own, for the date stamp */
    let day: Photo['day'] = null;
    const nodes = (part: keyof typeof controls): Node[] =>
        controls[part].map((c) => c.node);
    const styleBody = el('fieldset', 'fs-set', ...nodes('filter'));
    const link = (text: string, href: string): HTMLAnchorElement => {
        const node = el('a', '', text);
        node.href = href;
        node.target = '_blank';
        node.rel = 'noopener';
        return node;
    };
    // the films' licence asks for this
    const credit = el(
        'p',
        'fs-credit',
        'Film colours adapted from ',
        link('Fotufilm', 'https://fotufilm.com'),
        ', ',
        link('CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/'),
    );
    const facts = el('dl', 'fs-facts');
    const ratios = RATIOS.map((ratio): [Ratio, string] => [ratio, ratio]);
    const shape = keyRow<Shape>(
        'Crop shape',
        [['free', 'Free'], ...ratios],
        handling.shape,
    );
    shape.node.classList.add('fs-shapes');
    const lockKey = button('', handling.lock, 'fs-btn fs-key');
    lockKey.title = 'Lock proportions';
    lockKey.setAttribute('aria-label', lockKey.title);
    shape.node.title = 'Press a shape again to stand it on its side';
    const paired = el('input', 'fs-tick');
    paired.type = 'checkbox';
    paired.addEventListener('change', () =>
        handling.pages(paired.checked ? 2 : 1),
    );
    const pairedRow = el('label', 'fs-check', paired, 'Two pages');
    pairedRow.title = 'Saves two files that join up, for a carousel';
    const moves = el(
        'div',
        'fs-keys',
        ...(
            [
                ['left', 'Turn left', () => handling.turn(-1)],
                ['right', 'Turn right', () => handling.turn(1)],
                ['across', 'Flip left to right', () => handling.flip('across')],
                ['down', 'Flip top to bottom', () => handling.flip('down')],
            ] satisfies [IconName, string, () => void][]
        ).map(([name, text, act]) => {
            const node = button('', act, 'fs-btn fs-key');
            node.append(icon(name));
            node.setAttribute('aria-label', text);
            node.title = text;
            return node;
        }),
    );
    const tilt = el('input', 'fs-level');
    tilt.type = 'range';
    tilt.min = String(-MOST_TILT);
    tilt.max = String(MOST_TILT);
    tilt.step = '0.1';
    tilt.title = 'Double-click to reset';
    tilt.setAttribute('aria-label', 'Tilt');
    const tiltValue = buildValue('Tilt', '0.0°', () => handling.tilt(0, true));
    tilt.addEventListener('input', () =>
        handling.tilt(tilt.valueAsNumber, false),
    );
    tilt.addEventListener('change', () =>
        handling.tilt(tilt.valueAsNumber, true),
    );
    onDouble(tilt, () => handling.tilt(0, true));
    const setLevelling = (on: boolean): void => {
        if (on) {
            setBending(false);
            slots.release();
        }
        levelKey.setAttribute('aria-pressed', String(on));
        handling.level(on);
    };
    const levelKey = button(
        '',
        () => setLevelling(levelKey.getAttribute('aria-pressed') !== 'true'),
        'fs-btn fs-key',
    );
    levelKey.append(icon('horizon'));
    levelKey.title = 'Draw along the horizon';
    levelKey.setAttribute('aria-label', levelKey.title);
    const setBending = (on: boolean): void => {
        if (on) {
            setLevelling(false);
            slots.release();
        }
        bendKey.setAttribute('aria-pressed', String(on));
        handling.bend(on);
    };
    const bendKey = button(
        'Tilt',
        () => setBending(bendKey.getAttribute('aria-pressed') !== 'true'),
        'fs-btn fs-key fs-wide',
    );
    const unbend = clearKey('Clear perspective', handling.unbend);
    const bordered = el('input', 'fs-tick');
    bordered.type = 'checkbox';
    bordered.addEventListener('change', () =>
        handling.border({ on: bordered.checked }, true),
    );
    const borderShape = keyRow<BorderShape>(
        'Border shape',
        [['even', 'Even'], ...ratios],
        handling.borderShape,
    );
    borderShape.node.classList.add('fs-shapes');
    borderShape.node.title = 'Press a shape again to stand it on its side';
    const borderSize = buildSlider('Size', 0, BARE.size, (size, done) =>
        handling.border({ size }, done),
    );
    const borderInk = keyRow<BorderInk>(
        'Border colour',
        [
            ['white', 'White'],
            ['black', 'Black'],
        ],
        (ink) => handling.border({ ink }, true),
    );
    const borderBody = el(
        'div',
        '',
        borderShape.node,
        borderSize.node,
        borderInk.node,
    );
    const finish = keyRow<FinishName>(
        'Finish',
        [
            ['khaki', 'Khaki'],
            ['silver', 'Silver'],
            ['black', 'Black'],
            ['walnut', 'Walnut'],
            ['instant', 'Instant'],
            ['toy', 'Toy'],
        ],
        wear,
    );
    finish.node.classList.add('fs-shapes', 'fs-thirds');

    const layerEdit = (key: keyof Edits): Control => {
        const { low, start, now, move } = dialOf(hand, key);
        const dial = buildSlider(EDIT_NAMES[key], low, start, move);
        return { node: dial.node, sync: () => dial.show(now()) };
    };
    const soft = buildSlider('Feather', 0, 50, (value, done) =>
        hand.reshape({ feather: value }, done),
    );
    const masker = buildMasker(
        hand,
        { node: soft.node, sync: () => soft.show(hand.shape()?.feather ?? 50) },
        picture,
    );
    for (const [name, on] of [
        ['pointerenter', true],
        ['pointerleave', false],
    ] as const)
        masker.node.addEventListener(name, () => masking(on));
    const styled = layerEdit('filter');
    const layerControls: Control[] = [
        heading('Mask'),
        masker,
        heading('Light'),
        layerEdit('exposure'),
        layerEdit('contrast'),
        layerEdit('midtones'),
        layerEdit('highlights'),
        layerEdit('shadows'),
        heading('Detail'),
        layerEdit('clarity'),
        heading('Colour'),
        layerEdit('warmth'),
        layerEdit('tint'),
        layerEdit('saturation'),
        styled,
    ];
    const layerBody = el('div', '', ...layerControls.map((c) => c.node));

    const menus: Record<MenuName, HTMLElement> = {
        layers: section('Layers', [], change, layerBody),
        filter: section(
            'Filter',
            [
                'shift',
                'strength',
                'heat',
                'reach',
                'hot',
                'cold',
                'turn',
                'rim',
                'toned',
            ],
            change,
            cards,
            styleBody,
        ),
        lens: section(
            'Lens',
            [
                'exposure',
                'midtones',
                'highlights',
                'shadows',
                'contrast',
                'clarity',
                'sharpen',
                'dehaze',
                'warmth',
                'tint',
                'saturation',
                'swatches',
                ...GRADE,
            ],
            change,
            ...nodes('lens'),
        ),
        shutter: section(
            'Shutter',
            [
                'split',
                'splitWay',
                'splitKind',
                'vignetteOn',
                'vignette',
                'vignetteSize',
                'vignetteSoft',
                'streak',
                'way',
                'subject',
                'subjectOnly',
                'flareOn',
                'flareKind',
                'flareAt',
                'flare',
                'flareSize',
                'flareHue',
                'oilOn',
                'oil',
                'oilBands',
                'oilHue',
                'prismOn',
                'prismKind',
                'prismAt',
                'prismSlices',
                'prismSize',
                'prismTurn',
                'prismFringe',
                'diopterOn',
                'diopterAt',
                'diopterWay',
                'diopter',
                'diopterBlur',
                'ribsOn',
                'ribs',
                'ribsWay',
                'ribsWide',
                'leakOn',
                'leak',
                'leakWay',
                'leakLight',
                'leakHue',
                'leakShape',
            ],
            change,
            ...nodes('shutter'),
        ),
        film: section(
            'Film',
            [
                'grainOn',
                'grain',
                'amount',
                'size',
                'roughness',
                'colour',
                'halationOn',
                'halation',
                'own',
                'hue',
                'spread',
                'threshold',
                'mist',
            ],
            (part, done) => {
                handling.stamp(UNDATED, false);
                change(part, done);
            },
            ...nodes('film'),
            dater.node,
        ),
        body: section(
            'Body',
            [],
            change,
            el('div', 'fs-title-row', el('h3', 'fs-sub', 'Crop'), lockKey),
            shape.node,
            pairedRow,
            el('div', 'fs-title-row', el('h3', 'fs-sub', 'Level'), levelKey),
            el(
                'label',
                'fs-row fs-tilt',
                el('span', '', 'Tilt'),
                tilt,
                tiltValue.node,
            ),
            el('h3', 'fs-sub', 'Perspective'),
            el('div', 'fs-pair', bendKey, unbend),
            el('h3', 'fs-sub', 'Turn and flip'),
            moves,
            el('label', 'fs-sub fs-switch', 'Border', bordered),
            borderBody,
            el('h3', 'fs-sub', 'Trichrome'),
            slots.node,
            facts,
            el('h3', 'fs-sub', 'Finish'),
            finish.node,
        ),
    };

    // below the part that scrolls, so they stay at the foot
    menus.filter.append(credit);
    menus.body.append(
        button('Start over', handling.startOver, 'fs-btn fs-over'),
    );

    const tones = el('div', 'fs-tones', canvas, auto);
    const inner = el(
        'div',
        'fs-inner',
        parts,
        tones,
        el('div', 'fs-menus', ...Object.values(menus)),
    );
    const tray = buildTray(
        {
            parts,
            cards,
            credit,
            slots: slots.node,
            auto,
            balance,
            dropper,
            flame,
        },
        {
            change,
            handling,
            glide,
            wear,
            skin,
            only,
            colours,
            release: slots.release,
            hand,
            picture,
            masking,
        },
    );
    const grip = buildGrip(
        () => (narrow.matches ? tray.node.offsetHeight : inner.offsetWidth),
        pull,
    );
    const node = el('aside', 'fs-panel', grip, inner, tray.node);
    node.setAttribute('aria-label', 'Controls');

    /** the part whose menu is out */
    let held: MenuName | null = null;
    /** where everything the tray borrows goes back to */
    const homes = [
        parts,
        cards,
        credit,
        slots.node,
        auto,
        balance,
        dropper,
        flame,
    ].map((lent) => {
        const mark = document.createComment('');
        lent.before(mark);
        return () => mark.after(lent);
    });
    const seat = (): void => {
        if (narrow.matches) {
            tray.fill();
            tray.open(held);
            return;
        }
        tray.open(null);
        for (const goHome of homes) goHome();
    };
    narrow.addEventListener('change', seat);
    seat();
    // notes and tools over the photo keep clear of the tray, however tall it is
    new ResizeObserver(() =>
        node.parentElement?.style.setProperty(
            '--fs-over',
            `${Math.max(0, node.offsetHeight - TRAY)}px`,
        ),
    ).observe(tray.node);

    return {
        node,
        sync: (look) => {
            shownLook = look;
            for (const c of [
                ...Object.values(controls).flat(),
                ...layerControls,
            ])
                c.sync(look);
            layerBody.inert = !hand.layer();
            layerBody.classList.toggle('fs-none-yet', layerBody.inert);
            styled.node.hidden = styleOf(look.style) === ORIGINAL;
            tray.sync(look);
            styleBody.disabled = styleOf(look.style) === ORIGINAL;
            for (const c of filmOnly) c.node.hidden = look.grain !== 'film';
        },
        hold: (part) => {
            node.inert = !part;
            if (part !== 'body') {
                setLevelling(false);
                setBending(false);
                slots.release();
            }
            if (part !== 'shutter') hand.choose(false);
            held = part;
            if (narrow.matches) tray.open(part);
            if (!part) return;
            for (const [name, menu] of Object.entries(menus))
                menu.hidden = name !== part;
        },
        touch: (look) => {
            if (narrow.matches) return tray.sync(look);
            for (const c of layerControls) c.sync(look);
        },
        frame: (frame) => {
            shape.press(frame.shape);
            const held = isLocked(frame);
            lockKey.setAttribute('aria-pressed', String(held));
            lockKey.replaceChildren(icon(held ? 'lock' : 'unlock'));
            paired.checked = frame.pages === 2;
            const { border } = frame;
            bordered.checked = border.on;
            borderBody.hidden = !border.on;
            borderShape.press(border.shape);
            borderSize.show(border.size);
            borderInk.press(border.ink);
            unbend.hidden = !isTipped(frame.tip);
            tilt.value = String(frame.tilt);
            tiltValue.show(`${frame.tilt.toFixed(1).replace('-', '−')}°`);
            dater.sync(frame.stamp, day);
            tray.frame(frame);
        },
        levelled: () => {
            setLevelling(false);
            tray.levelled();
        },
        moving: () => {
            setLevelling(false);
            setBending(false);
        },
        wear: (name) => {
            finish.press(name);
            tray.wear(name);
        },
        describe: (photo) => {
            day = photo.day;
            dater.close();
            tray.describe(photo);
            const rows = [
                ['File', fileName(photo.name)],
                ['Width', `${photo.width} px`],
                ['Height', `${photo.height} px`],
            ] as const;
            facts.replaceChildren(
                ...rows.flatMap(([name, value]) => [
                    el('dt', '', name),
                    el('dd', '', value),
                ]),
            );
        },
        chart: (look, tones, middle) => {
            // one huge tone shouldn't flatten all the others
            const tallest = [...tones].sort((a, b) => b - a)[2] || 1;
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            tones.forEach((count, i) => {
                const tall = Math.round(Math.min(1, count / tallest) * 27) * 2;
                ctx.fillStyle = toneColour(look, i / (TONES - 1), middle);
                ctx.fillRect(i * 4, 58 - tall, 3, tall);
                ctx.fillRect(i * 4, 62, 4, 10);
            });
        },
    };
}
