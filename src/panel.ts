// The menu beside the photo: the tone chart, then the dials for whichever camera part is in hand

import { button, el, pen } from './dom.ts';
import type { FinishName } from './finish.ts';
import { START, type Dial, type Look } from './look.ts';
import type { PartName } from './model.ts';
import type { Photo } from './photo.ts';
import { TONES, toneColour } from './preview.ts';
import { ORIGINAL, styleOf } from './styles.ts';

/** `done` is false while a slider is still being dragged */
export type Change = (part: Partial<Look>, done: boolean) => void;

export interface Panel {
    node: HTMLElement;
    sync(look: Look): void;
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
    const range = el('input', 'fs-range');
    range.type = 'range';
    range.min = String(low);
    range.max = '100';
    const value = el('output', 'fs-value');
    const node = el('label', 'fs-row', el('span', '', name), range, value);
    const show = (now: number): void => {
        const at = (v: number): number => ((v - low) / (100 - low)) * 100;
        range.value = String(now);
        value.textContent = low < 0 && now > 0 ? `+${now}` : String(now);
        range.style.setProperty('--fs-from', `${at(Math.min(0, now))}%`);
        range.style.setProperty('--fs-to', `${at(Math.max(0, now))}%`);
    };
    range.addEventListener('input', () => {
        show(range.valueAsNumber);
        change({ [dial]: range.valueAsNumber }, false);
    });
    range.addEventListener('change', () =>
        change({ [dial]: range.valueAsNumber }, true),
    );
    node.title = 'Double-click to reset';
    range.addEventListener('dblclick', () =>
        change({ [dial]: START[dial] }, true),
    );
    return { node, sync: (look) => show(look[dial]) };
}

/** a row of keys where one is always pressed in */
function keyRow<T>(
    name: string,
    options: [T, string][],
    pick: (value: T) => void,
): { node: HTMLElement; press(value: T): void } {
    const keys = options.map(([value, text]) => ({
        value,
        node: button(text, () => pick(value), 'fs-btn fs-key'),
    }));
    const node = el('div', 'fs-keys', ...keys.map((k) => k.node));
    node.setAttribute('role', 'group');
    node.setAttribute('aria-label', name);
    return {
        node,
        press: (value) => {
            for (const k of keys)
                k.node.setAttribute('aria-pressed', String(k.value === value));
        },
    };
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
    dials: Dial[],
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

/** `strip` holds the styles, for the filter's menu */
export function buildPanel(
    strip: HTMLElement,
    change: Change,
    close: () => void,
    wear: (finish: FinishName) => void,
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
    const controls: Record<Exclude<PartName, 'body'>, Control[]> = {
        filter: [
            slider('Shift', 'shift', -100, change),
            slider('Strength', 'strength', 0, change),
        ],
        lens: [
            slider('Contrast', 'contrast', -100, change),
            slider('Warmth', 'warmth', -100, change),
            slider('Saturation', 'saturation', -100, change),
        ],
        shutter: [
            slider('Exposure', 'exposure', -100, change),
            slider('Highlights', 'highlights', -100, change),
            slider('Shadows', 'shadows', -100, change),
        ],
        film: [
            kind,
            slider('Amount', 'amount', 0, change),
            slider('Size', 'size', 0, change),
            ...filmOnly,
        ],
    };
    const nodes = (part: keyof typeof controls): Node[] =>
        controls[part].map((c) => c.node);
    const styleBody = el('fieldset', 'fs-set', ...nodes('filter'));
    const facts = el('dl', 'fs-facts');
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
            strip,
            styleBody,
        ),
        lens: section(
            'Lens',
            ['contrast', 'warmth', 'saturation'],
            change,
            ...nodes('lens'),
        ),
        shutter: section(
            'Shutter',
            ['exposure', 'highlights', 'shadows'],
            change,
            ...nodes('shutter'),
        ),
        film: section(
            'Film',
            ['amount', 'size', 'roughness', 'colour'],
            change,
            ...nodes('film'),
        ),
        body: section(
            'Body',
            [],
            change,
            facts,
            el('h3', 'fs-sub', 'Finish'),
            finish.node,
            button('Start over', () => change(START, true), 'fs-btn fs-over'),
        ),
    };

    const node = el(
        'aside',
        'fs-panel',
        el(
            'div',
            'fs-inner',
            canvas,
            ...Object.values(menus),
            button('Close the camera', close, 'fs-btn fs-shut'),
        ),
    );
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
            if (!part) return;
            for (const [name, menu] of Object.entries(menus))
                menu.hidden = name !== part;
        },
        wear: finish.press,
        describe: (photo) => {
            const rows = [
                ['File', photo.name],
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
