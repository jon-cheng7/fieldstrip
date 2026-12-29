// The menu beside the photo: the tone chart, then the dials for whichever camera part is in hand

import { button, el, pen } from './dom.ts';
import type { FinishName } from './finish.ts';
import { buildGlow } from './glow.ts';
import { buildGrip, type Pull } from './grip.ts';
import { GRADE } from './grade.ts';
import { buildGrader } from './grader.ts';
import { MOST_TILT, type Frame, type Shape } from './frame.ts';
import { icon, type IconName } from './icons.ts';
import { keyRow } from './keys.ts';
import { START, type Dial, type Look, type Swatch } from './look.ts';
import type { PartName } from './model.ts';
import type { Photo } from './photo.ts';
import { TONES, toneColour } from './preview.ts';
import { buildSlider, buildValue } from './slider.ts';
import { ORIGINAL, styleOf } from './styles.ts';
import { buildSwatches } from './swatches.ts';

/** `done` is false while a slider is still being dragged */
export type Change = (part: Partial<Look>, done: boolean) => void;

/** what the body's menu can do to the photo */
export interface Handling {
    turn(quarters: number): void;
    flip(way: 'across' | 'down'): void;
    shape(shape: Shape): void;
    /** `done` is false while the level is still being dragged */
    tilt(degrees: number, done: boolean): void;
    /** starts or stops drawing a line to level by */
    level(on: boolean): void;
    startOver(): void;
}

export interface Panel {
    node: HTMLElement;
    sync(look: Look): void;
    frame(frame: Frame): void;
    /** the line is drawn, or given up */
    levelled(): void;
    /** shows a part's menu; null once the camera is shut */
    hold(part: PartName | null): void;
    describe(photo: Photo): void;
    wear(finish: FinishName): void;
    chart(look: Look, tones: Uint32Array): void;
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

function choice<K extends 'grain' | 'format'>(
    name: string,
    key: K,
    options: [Look[K], string][],
    change: Change,
): Control {
    const row = keyRow(name, options, (value) =>
        change({ [key]: value }, true),
    );
    return { node: row.node, sync: (look) => row.press(look[key]) };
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

/** `parts` swaps between the menus; `cards` holds the styles, for the filter's; `auto` goes by the tone chart, and `dropper` picks colours, which `only` shows */
export function buildPanel(
    parts: HTMLElement,
    cards: HTMLElement,
    change: Change,
    pull: Pull,
    wear: (finish: FinishName) => void,
    handling: Handling,
    auto: HTMLElement,
    dropper: HTMLButtonElement,
    only: (swatch: Swatch | null) => void,
): Panel {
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
    const controls: Record<Exclude<PartName, 'body'>, Control[]> = {
        filter: [
            slider('Shift', 'shift', -100, change),
            slider('Strength', 'strength', 0, change),
        ],
        lens: [
            slider('Contrast', 'contrast', -100, change),
            slider('Clarity', 'clarity', -100, change),
            slider('Dehaze', 'dehaze', -100, change),
            slider('Temp', 'warmth', -100, change),
            slider('Saturation', 'saturation', -100, change),
            { node: el('h3', 'fs-sub', 'Colour grading'), sync: () => {} },
            buildGrader(change),
            { node: el('h3', 'fs-sub', 'Selective colour'), sync: () => {} },
            buildSwatches(dropper, change, only),
        ],
        shutter: [
            slider('Exposure', 'exposure', -100, change),
            slider('Midtones', 'midtones', -100, change),
            slider('Highlights', 'highlights', -100, change),
            slider('Shadows', 'shadows', -100, change),
        ],
        film: [
            kind,
            slider('Amount', 'amount', 0, change),
            slider('Size', 'size', 0, change),
            ...filmOnly,
            ...glows,
        ],
    };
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
    const shape = keyRow<Shape>(
        'Crop shape',
        [
            ['free', 'Free'],
            ['1:1', '1:1'],
            ['4:5', '4:5'],
            ['3:2', '3:2'],
            ['16:9', '16:9'],
        ],
        handling.shape,
    );
    shape.node.title = 'Press a shape again to stand it on its side';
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
    tilt.addEventListener('dblclick', () => handling.tilt(0, true));
    const setLevelling = (on: boolean): void => {
        levelKey.setAttribute('aria-pressed', String(on));
        handling.level(on);
    };
    const levelKey = button(
        'Draw along the horizon',
        () => setLevelling(levelKey.getAttribute('aria-pressed') !== 'true'),
        'fs-btn fs-key fs-wide',
    );
    const finish = keyRow<FinishName>(
        'Finish',
        [
            ['khaki', 'Khaki'],
            ['silver', 'Silver'],
        ],
        wear,
    );

    const menus: Record<PartName, HTMLElement> = {
        filter: section(
            'Filter',
            ['shift', 'strength'],
            change,
            cards,
            styleBody,
        ),
        lens: section(
            'Lens',
            [
                'contrast',
                'clarity',
                'dehaze',
                'warmth',
                'saturation',
                'swatches',
                ...GRADE,
            ],
            change,
            ...nodes('lens'),
        ),
        shutter: section(
            'Shutter',
            ['exposure', 'midtones', 'highlights', 'shadows'],
            change,
            ...nodes('shutter'),
        ),
        film: section(
            'Film',
            [
                'amount',
                'size',
                'roughness',
                'colour',
                'halation',
                'own',
                'hue',
                'spread',
                'threshold',
                'mist',
            ],
            change,
            ...nodes('film').slice(0, -glows.length),
            el('h3', 'fs-sub', 'Halation'),
            ...glows.map((c) => c.node),
        ),
        body: section(
            'Body',
            [],
            change,
            el('h3', 'fs-sub', 'Crop'),
            shape.node,
            el('h3', 'fs-sub', 'Level'),
            el('label', 'fs-row', el('span', '', 'Tilt'), tilt, tiltValue.node),
            levelKey,
            el('h3', 'fs-sub', 'Turn and flip'),
            moves,
            facts,
            el('h3', 'fs-sub', 'Finish'),
            finish.node,
            button('Start over', handling.startOver, 'fs-btn fs-over'),
        ),
    };

    // below the part that scrolls, so it stays at the foot
    menus.filter.append(credit);

    const inner = el(
        'div',
        'fs-inner',
        parts,
        el('div', 'fs-tones', canvas, auto),
        el('div', 'fs-menus', ...Object.values(menus)),
    );
    const node = el('aside', 'fs-panel', buildGrip(inner, pull), inner);
    node.setAttribute('aria-label', 'Controls');

    return {
        node,
        sync: (look) => {
            for (const c of Object.values(controls).flat()) c.sync(look);
            styleBody.disabled = styleOf(look.style) === ORIGINAL;
            for (const c of filmOnly) c.node.hidden = look.grain !== 'film';
        },
        hold: (part) => {
            node.inert = !part;
            if (part !== 'body') setLevelling(false);
            if (!part) return;
            for (const [name, menu] of Object.entries(menus))
                menu.hidden = name !== part;
        },
        frame: (frame) => {
            shape.press(frame.shape);
            tilt.value = String(frame.tilt);
            tiltValue.show(`${frame.tilt.toFixed(1).replace('-', '−')}°`);
        },
        levelled: () => setLevelling(false),
        wear: finish.press,
        describe: (photo) => {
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
        chart: (look, tones) => {
            // one huge tone shouldn't flatten all the others
            const tallest = [...tones].sort((a, b) => b - a)[2] || 1;
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            tones.forEach((count, i) => {
                const tall = Math.round(Math.min(1, count / tallest) * 27) * 2;
                ctx.fillStyle = toneColour(look, i / (TONES - 1));
                ctx.fillRect(i * 4, 58 - tall, 3, tall);
                ctx.fillRect(i * 4, 62, 4, 10);
            });
        },
    };
}
