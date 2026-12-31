// The menus on phones, as two rows of icons: the camera and the layers at the foot, and above them the camera's
// parts, or the tools of the one you pick. A tool's settings open above those, and press it again to shut them

import { FLAT, isTipped, MOST_TIP, type Tip } from './bend.ts';
import { BARE, type BorderInk, type BorderShape } from './border.ts';
import { buildCalendar } from './calendar.ts';
import { button, clearKey, el } from './dom.ts';
import type { FinishName } from './finish.ts';
import {
    isLocked,
    MOST_TILT,
    RATIOS,
    WHOLE,
    type Frame,
    type Shape,
} from './frame.ts';
import { GRADE, PLAIN, READY, readyIn, REGIONS } from './grade.ts';
import { buildWheel, graded } from './grader.ts';
import { dialOf, type Hand } from './hand.ts';
import { icon, type IconName } from './icons.ts';
import { keyRow } from './keys.ts';
import { EDIT_NAMES, featherOf, UNTOUCHED, type Edits } from './layers.ts';
import { START, type Dial, type Look, type Swatch } from './look.ts';
import { SHAPES } from './leaker.ts';
import { buildMasker } from './masker.ts';
import type { MenuName } from './model.ts';
import type { Change, Handling } from './panel.ts';
import type { Photo } from './photo.ts';
import { freshSwatch, MOST } from './recolour.ts';
import { buildSlide, type Bit, type Range } from './slide.ts';
import {
    dayOn,
    FACES,
    MONTHS,
    pickedFor,
    UNDATED,
    wordsOf,
    type Face,
    type Order,
} from './stamp.ts';
import { COPPER } from './solarise.ts';
import { ORIGINAL, styleOf } from './styles.ts';
import { buildSubject, SUBJECT } from './subject.ts';
import { cssOf, paintChip } from './swatches.ts';

/** what it borrows from the desktop's menus while the page is narrow */
export interface Lent {
    parts: HTMLElement;
    tabs: HTMLElement;
    /** the styles and saved looks, and the films' credit */
    cards: HTMLElement;
    credit: HTMLElement;
    slots: HTMLElement;
    auto: HTMLElement;
    balance: HTMLButtonElement;
    dropper: HTMLButtonElement;
    flame: HTMLButtonElement;
}

export interface TrayHears {
    change: Change;
    handling: Handling;
    /** moves the sliders to a look, instead of jumping */
    glide(part: Partial<Look>): void;
    wear(finish: FinishName): void;
    /** finds the skin and adds it to the colours */
    skin(): void;
    /** shows just the part of the photo a colour reaches; null for all of it */
    only(swatch: Swatch | null): void;
    /** the photo's main colours */
    colours(): Swatch['at'][];
    /** lets go of the trichrome's shot */
    release(): void;
    hand: Hand;
    /** asks for a picture to mask with */
    picture(): void;
    /** the mask's own settings are on show, or no longer are */
    masking(on: boolean): void;
    /** back to the camera's parts */
    back(): void;
}

export interface Tray {
    node: HTMLElement;
    /** takes what it borrows */
    fill(): void;
    /** shows a part's tools, or the layers'; null for the parts themselves */
    open(part: MenuName | null): void;
    sync(look: Look): void;
    frame(frame: Frame): void;
    describe(photo: Photo): void;
    wear(finish: FinishName): void;
    /** the horizon's line is drawn, or given up */
    levelled(): void;
}

/** one setting of a tool, by name when there are several */
interface Setting extends Bit {
    name: string;
    /** a tool opens on the first of these */
    opens?: boolean;
    when?(): boolean;
    /** it's the one on show now, or no longer is */
    held?(on: boolean): void;
}

interface Tool extends Bit {
    name: string;
    /** it's doing something, so it's marked and there's something to clear */
    lit(): boolean;
    /** an effect comes on as it's picked */
    pick?(): void;
    held?(on: boolean): void;
    /** tools that open from this one; pressing its name in the row goes back to it */
    inside?: Tool[];
    /** the first of a group in the row */
    starts?: boolean;
}

type Switch = {
    [K in keyof Look]: Look[K] extends boolean ? K : never;
}[keyof Look];

const same = (a: unknown, b: unknown): boolean =>
    JSON.stringify(a) === JSON.stringify(b);
const title = (name: string): string => name[0]!.toUpperCase() + name.slice(1);
const ratios = RATIOS.map((r): [(typeof RATIOS)[number], string] => [r, r]);

/** what stands for each tool in its row */
const PICTURES: Record<string, IconName> = {
    Light: 'sun',
    Colour: 'drop',
    Effects: 'sparkle',
    Long: 'streaks',
    Split: 'split',
    Flare: 'flare',
    'Oil film': 'oil',
    Prism: 'prism',
    Diopter: 'halves',
    Ribbed: 'ribs',
    Leak: 'leak',
    Vignette: 'vignette',
    Crop: 'crop',
    Level: 'horizon',
    Turn: 'right',
    Border: 'border',
    Trichrome: 'three',
    Finish: 'brush',
    Photo: 'picture',
    'Start over': 'again',
    Grain: 'grain',
    Halation: 'glow',
    Date: 'date',
    Mask: 'mask',
    Exposure: 'plusminus',
    Contrast: 'contrast',
    Midtones: 'mids',
    Highlights: 'highs',
    Shadows: 'shadows',
    Temp: 'temp',
    Tint: 'tint',
    Saturation: 'rings',
    Clarity: 'clear',
    Filter: 'filter',
};

/** colours no further apart than this, in any channel, are the same one */
const NEAR = 24;
/** names that don't fit in a row */
const SHORT: Record<string, string> = {
    Naturalistic: 'Natural',
    'Teal and orange': 'Teal',
    'Bleach bypass': 'Bleach',
};
const ORDERS: Order[] = ['ymd', 'mdy', 'dmy'];

function iconKey(name: IconName, text: string, act: () => void) {
    const node = button('', act, 'fs-btn fs-key');
    node.append(icon(name));
    node.setAttribute('aria-label', text);
    node.title = text;
    return node;
}

/** out of sight, but its room is kept */
const veil = (node: HTMLElement, on: boolean): void => {
    node.classList.toggle('fs-gone', on);
};

const press = (node: HTMLElement, on: boolean): void =>
    node.setAttribute('aria-pressed', String(on));

export function buildTray(lent: Lent, hears: TrayHears): Tray {
    const { change, handling, hand } = hears;
    let look = START;
    let frame = WHOLE;
    let own: Photo['day'] = null;
    let finish: FinishName = 'khaki';

    const set = (part: Partial<Look>, done: boolean): void => {
        look = { ...look, ...part };
        sync();
        change(part, done);
    };

    // settings

    const slide = (range: Range): Setting => ({
        ...buildSlide(range),
        name: range.name,
        opens: true,
    });

    /** `on` is the effect it switches on when it's off */
    const dial = (
        name: string,
        key: Dial,
        low = 0,
        on: Switch | null = null,
        top = 100,
        unit = '',
    ): Setting =>
        slide({
            name,
            low,
            top,
            unit,
            start: START[key],
            now: () => look[key],
            move: (value, done) =>
                set({ [key]: value, ...(on && { [on]: true }) }, done),
        });
    const angle = (key: Dial, on: Switch | null = null): Setting =>
        dial('Angle', key, 0, on, 359, '°');

    const choice = <T>(
        name: string,
        options: [T, string][],
        now: () => T,
        pick: (value: T) => void,
    ): Setting => {
        const row = keyRow(name, options, pick);
        return { name, node: row.node, sync: () => row.press(now()) };
    };
    const pick = <K extends keyof Look>(
        name: string,
        key: K,
        options: [Look[K], string][],
        on: Switch | null = null,
    ): Setting =>
        choice(
            name,
            options,
            () => look[key],
            (value) => set({ [key]: value, ...(on && { [on]: true }) }, true),
        );

    // tools

    interface Making {
        lit(): boolean;
        clear?(): void;
        /** whether � has anything to clear, when that's not whether it's lit */
        clears?(): boolean;
        /** there's nothing for it to work on */
        idle?(): boolean;
        /** goes over its names */
        above?: Bit;
        /** false while it's an effect that's off */
        on?(): boolean;
        pick?(): void;
        beside?: Bit[];
        held?(on: boolean): void;
    }

    /** a heading or the settings' names, whatever goes beside them, × at the far end, and the chosen setting under it all */
    function toolOf(
        name: string,
        settings: Setting[],
        {
            lit,
            clear,
            clears = lit,
            on,
            idle,
            above,
            beside = [],
            ...rest
        }: Making,
    ): Tool & { choose(setting: Setting): void } {
        let chosen = settings.find((s) => s.opens) ?? settings[0]!;
        /** the setting on show, while the tool is */
        let shown: Setting | null = null;
        let open = false;
        const names = settings.map((setting) =>
            button(setting.name, () => choose(setting), 'fs-named-key'),
        );
        const wipe = clearKey(`Clear ${name.toLowerCase()}`, () => clear?.());
        const node = el(
            'div',
            'fs-tool-box',
            ...(above ? [above.node] : []),
            el(
                'div',
                'fs-tool-head',
                settings.length > 1
                    ? el('div', 'fs-names', ...names)
                    : el('h3', '', name),
                ...beside.map((bit) => bit.node),
                ...(clear ? [wipe] : []),
            ),
            ...settings.map((setting) => setting.node),
        );

        const show = (next: Setting | null): void => {
            if (next === shown) return;
            shown?.held?.(false);
            shown = next;
            next?.held?.(true);
        };
        function choose(setting: Setting): void {
            chosen = setting;
            sync();
        }
        function sync(): void {
            above?.sync();
            const can = (s: Setting): boolean => s.when?.() ?? true;
            const now = can(chosen)
                ? chosen
                : (settings.find((s) => s.opens && can(s)) ?? settings[0]!);
            settings.forEach((setting, i) => {
                names[i]!.hidden = !can(setting);
                press(names[i]!, setting === now);
                setting.node.hidden = setting !== now;
                setting.sync();
            });
            for (const bit of beside) bit.sync();
            veil(wipe, !clears());
            node.inert = !!idle?.();
            node.classList.toggle('fs-off', node.inert || (!!on && !on()));
            if (open) show(now);
        }
        return {
            name,
            node,
            lit,
            sync,
            choose,
            ...(rest.pick && { pick: rest.pick }),
            held: (now) => {
                open = now;
                rest.held?.(now);
                if (now) sync();
                else show(null);
            },
        };
    }

    /** a tool whose settings are the look's; `keys` are all it can change, and `on` its switch */
    function lookTool(
        name: string,
        keys: (keyof Look)[],
        settings: Setting[],
        on: Switch | null = null,
        rest: Partial<Making> = {},
    ): Tool {
        return toolOf(name, settings, {
            lit: () =>
                on ? look[on] : keys.some((k) => !same(look[k], START[k])),
            clear: () =>
                set(
                    {
                        ...Object.fromEntries(keys.map((k) => [k, START[k]])),
                        ...(on && { [on]: false }),
                    },
                    true,
                ),
            ...(on && {
                on: () => look[on],
                pick: () => {
                    if (!look[on]) set({ [on]: true }, true);
                },
            }),
            ...rest,
        });
    }

    const first = (tool: Tool): Tool => ({ ...tool, starts: true });

    /** somewhere for a borrowed key to sit while its tool is on show */
    const perch = (when: () => boolean = () => true) => {
        const node = el('span', 'fs-perch');
        return { node, sync: () => (node.hidden = !when()) };
    };

    /** a tool that's a heading and whatever is under it */
    const plain = (
        name: string,
        inside: HTMLElement,
        rest: Partial<Making> = {},
    ): Tool =>
        toolOf(name, [{ name, node: inside, sync: () => {} }], {
            lit: () => false,
            ...rest,
        });

    // filter

    const burns = (): boolean => look.style === 'burn';
    const solar = (): boolean => look.style === 'solarise';
    const only = (when: () => boolean, setting: Setting): Setting => ({
        ...setting,
        when,
    });
    const tint = el('input', 'fs-btn fs-ink');
    tint.type = 'color';
    tint.setAttribute('aria-label', 'Tint');
    // the picker opens on the colour it has, and white would tint nothing
    tint.addEventListener('click', () => {
        if (!look.toned) set({ toned: COPPER }, true);
    });
    tint.addEventListener('input', () => set({ toned: tint.value }, false));
    tint.addEventListener('change', () => set({ toned: tint.value }, true));
    const untinted = button(
        'None',
        () => set({ toned: null }, true),
        'fs-btn fs-key',
    );
    const flameAt = perch(burns);
    const styled = lookTool(
        'Look',
        [
            'strength',
            'shift',
            'heat',
            'reach',
            'hot',
            'cold',
            'turn',
            'rim',
            'toned',
        ],
        [
            dial('Strength', 'strength'),
            dial('Shift', 'shift', -100),
            only(burns, dial('Spread', 'reach')),
            only(burns, dial('Hot', 'hot', -100)),
            only(burns, dial('Cold', 'cold', -100)),
            only(solar, dial('Turn', 'turn', -100)),
            only(solar, dial('Glow', 'rim')),
            {
                name: 'Tint',
                node: el('div', 'fs-keys', untinted, tint),
                when: solar,
                sync: () => {
                    press(untinted, !look.toned);
                    tint.value = look.toned ?? COPPER;
                    tint.classList.toggle('fs-unset', !look.toned);
                },
            },
        ],
        null,
        {
            beside: [flameAt],
            // there's nothing to turn up until there's a style
            idle: () => styleOf(look.style) === ORIGINAL,
            held: (on) => {
                if (on) flameAt.node.append(lent.flame);
            },
        },
    );

    // lens

    /** a few sliders on show together; `below` goes under them */
    function group(
        name: string,
        dials: [name: string, key: Dial, low: number][],
        rest: Partial<Making> = {},
        below: Bit[] = [],
    ): Tool {
        const bits = [
            ...dials.map(([text, key, low]) =>
                buildSlide(
                    {
                        name: text,
                        low,
                        top: 100,
                        start: START[key],
                        now: () => look[key],
                        move: (value, done) => set({ [key]: value }, done),
                    },
                    true,
                ),
            ),
            ...below,
        ];
        const inside = el('div', 'fs-group', ...bits.map((bit) => bit.node));
        return lookTool(
            name,
            dials.map(([, key]) => key),
            [
                {
                    name,
                    node: inside,
                    sync: () => bits.forEach((bit) => bit.sync()),
                },
            ],
            null,
            rest,
        );
    }

    const balanceAt = perch();
    const deeper = [coloursTool(), gradingTool()].map((tool) => ({
        tool,
        node: button(tool.name, () => hold(tool), 'fs-btn fs-key'),
    }));
    const deeperRow = el('div', 'fs-keys', ...deeper.map((d) => d.node));
    const colour: Tool = {
        ...group(
            'Colour',
            [
                ['Temp', 'warmth', -100],
                ['Tint', 'tint', -100],
                ['Saturation', 'saturation', -100],
            ],
            {
                beside: [balanceAt],
                held: (on) => {
                    if (on) balanceAt.node.append(lent.balance);
                },
            },
            [
                {
                    node: deeperRow,
                    sync: () => {
                        for (const { tool, node } of deeper)
                            node.classList.toggle('fs-lit', tool.lit());
                    },
                },
            ],
        ),
        inside: deeper.map(({ tool }) => tool),
    };

    // body

    const paired = el('input', 'fs-tick');
    paired.type = 'checkbox';
    paired.addEventListener('change', () =>
        handling.pages(paired.checked ? 2 : 1),
    );
    const pairedRow = el('label', 'fs-check', paired, 'Two pages');
    pairedRow.title = 'Saves two files that join up, for a carousel';
    const lock = iconKey('unlock', 'Lock proportions', handling.lock);
    const shapes = choice<Shape>(
        'Crop',
        [['free', 'Free'], ...ratios],
        () => frame.shape,
        handling.shape,
    );
    shapes.node.title = 'Press a shape again to stand it on its side';
    shapes.node.classList.add('fs-snug');
    const crop = toolOf('Crop', [shapes], {
        lit: () =>
            isLocked(frame) ||
            frame.pages === 2 ||
            !same(frame.crop, WHOLE.crop),
        clear: () => {
            const { shape, locked, pages, crop, loose } = WHOLE;
            handling.set({ shape, locked, pages, crop, loose }, true);
        },
        beside: [
            {
                node: pairedRow,
                sync: () => (paired.checked = frame.pages === 2),
            },
            {
                node: lock,
                sync: () => {
                    const held = isLocked(frame);
                    press(lock, held);
                    lock.replaceChildren(icon(held ? 'lock' : 'unlock'));
                },
            },
        ],
    });

    const setLevelling = (on: boolean): void => {
        press(horizon, on);
        handling.level(on);
    };
    const horizon = iconKey('horizon', 'Draw along the horizon', () => {
        const on = horizon.getAttribute('aria-pressed') !== 'true';
        if (on) level.choose(tilt);
        setLevelling(on);
    });
    press(horizon, false);
    const tilt: Setting = {
        ...slide({
            name: 'Tilt',
            low: -MOST_TILT,
            top: MOST_TILT,
            start: 0,
            step: 0.1,
            unit: '°',
            now: () => frame.tilt,
            move: handling.tilt,
        }),
        held: (on) => {
            if (!on) setLevelling(false);
        },
    };
    /** drags on the photo tip it too, while it's on show */
    const tipping = (name: string, way: keyof Tip): Setting => ({
        ...slide({
            name,
            low: -MOST_TIP,
            top: MOST_TIP,
            start: 0,
            step: 0.1,
            unit: '°',
            now: () => frame.tip[way],
            move: (value, done) =>
                handling.set({ tip: { ...frame.tip, [way]: value } }, done),
        }),
        held: handling.bend,
    });
    const level = toolOf(
        'Level',
        [tilt, tipping('Vertical', 'y'), tipping('Horizontal', 'x')],
        {
            lit: () => frame.tilt !== 0 || isTipped(frame.tip),
            clear: () => handling.set({ tilt: 0, tip: FLAT }, true),
            beside: [{ node: horizon, sync: () => {} }],
        },
    );

    const turns = el(
        'div',
        'fs-keys',
        iconKey('left', 'Turn left', () => handling.turn(-1)),
        iconKey('right', 'Turn right', () => handling.turn(1)),
        iconKey('across', 'Flip left to right', () => handling.flip('across')),
        iconKey('down', 'Flip top to bottom', () => handling.flip('down')),
    );

    const borderShape = choice<BorderShape>(
        'Shape',
        [['even', 'Even'], ...ratios],
        () => frame.border.shape,
        handling.borderShape,
    );
    borderShape.node.title = 'Press a shape again to stand it on its side';
    borderShape.node.classList.add('fs-snug');
    const border = toolOf(
        'Border',
        [
            slide({
                name: 'Size',
                low: 0,
                top: 100,
                start: BARE.size,
                now: () => frame.border.size,
                move: (size, done) => handling.border({ size, on: true }, done),
            }),
            borderShape,
            choice<BorderInk>(
                'Colour',
                [
                    ['white', 'White'],
                    ['black', 'Black'],
                ],
                () => frame.border.ink,
                (ink) => handling.border({ ink, on: true }, true),
            ),
        ],
        {
            lit: () => frame.border.on,
            on: () => frame.border.on,
            pick: () => {
                if (!frame.border.on) handling.border({ on: true }, true);
            },
            clear: () => handling.border(BARE, true),
        },
    );

    const finishes = choice<FinishName>(
        'Finish',
        (['khaki', 'silver', 'black', 'walnut', 'instant', 'toy'] as const).map(
            (name) => [name, title(name)],
        ),
        () => finish,
        hears.wear,
    );
    finishes.node.classList.add('fs-snug');
    const facts = el('p', 'fs-file-facts');
    const slotsAt = el('div', 'fs-slots-at');

    // film

    const film = (setting: Setting): Setting =>
        only(() => look.grain === 'film', setting);
    const glowHue = only(
        () => !look.own,
        dial('Hue', 'hue', 0, 'halationOn', 359, '°'),
    );
    glowHue.node.classList.add('fs-rainbow');

    const TOOLS: Record<MenuName, Tool[]> = {
        layers: layerTools(),
        filter: [styled],
        lens: [
            group('Light', [
                ['Exposure', 'exposure', -100],
                ['Contrast', 'contrast', -100],
                ['Midtones', 'midtones', -100],
                ['Highlights', 'highlights', -100],
                ['Shadows', 'shadows', -100],
            ]),
            colour,
            group('Effects', [
                ['Clarity', 'clarity', -100],
                ['Sharpen', 'sharpen', 0],
                ['Dehaze', 'dehaze', -100],
            ]),
        ],
        shutter: [
            moverTool('Long', 'streak', ['way'], [], angle('way')),
            moverTool(
                'Split',
                'split',
                ['splitWay', 'splitKind'],
                [
                    pick('Kind', 'splitKind', [
                        ['shift', 'Shift'],
                        ['twist', 'Twist'],
                        ['warp', 'Warp'],
                    ]),
                ],
                angle('splitWay'),
            ),
            lookTool(
                'Flare',
                ['flareKind', 'flareAt', 'flare', 'flareSize', 'flareHue'],
                [
                    pick(
                        'Kind',
                        'flareKind',
                        [
                            ['ghosts', 'Ghosts'],
                            ['streak', 'Streak'],
                            ['star', 'Star'],
                        ],
                        'flareOn',
                    ),
                    dial('Amount', 'flare', 0, 'flareOn'),
                    dial('Size', 'flareSize', 0, 'flareOn'),
                    dial('Hue', 'flareHue', -100, 'flareOn'),
                ],
                'flareOn',
                { held: (on) => handling.place(on ? 'flareAt' : null) },
            ),
            lookTool(
                'Oil film',
                ['oil', 'oilBands', 'oilHue'],
                [
                    dial('Amount', 'oil', 0, 'oilOn'),
                    dial('Bands', 'oilBands', 0, 'oilOn'),
                    dial('Hue', 'oilHue', -100, 'oilOn'),
                ],
                'oilOn',
            ),
            lookTool(
                'Prism',
                [
                    'prismKind',
                    'prismAt',
                    'prismSlices',
                    'prismSize',
                    'prismTurn',
                    'prismFringe',
                ],
                [
                    pick(
                        'Kind',
                        'prismKind',
                        [
                            ['repeat', 'Repeat'],
                            ['mirror', 'Mirror'],
                            ['swirl', 'Swirl'],
                        ],
                        'prismOn',
                    ),
                    pick(
                        'Slices',
                        'prismSlices',
                        [3, 4, 5, 6, 8, 12].map((n) => [n, String(n)]),
                        'prismOn',
                    ),
                    dial('Clear', 'prismSize', 0, 'prismOn'),
                    dial('Turn', 'prismTurn', -100, 'prismOn'),
                    dial('Rainbow', 'prismFringe', 0, 'prismOn'),
                ],
                'prismOn',
                { held: (on) => handling.place(on ? 'prismAt' : null) },
            ),
            lookTool(
                'Diopter',
                ['diopterAt', 'diopterWay', 'diopter', 'diopterBlur'],
                [
                    dial('Amount', 'diopter', 0, 'diopterOn'),
                    dial('Blur', 'diopterBlur', 0, 'diopterOn'),
                ],
                'diopterOn',
            ),
            lookTool(
                'Ribbed',
                ['ribs', 'ribsWide', 'ribsWay'],
                [
                    dial('Amount', 'ribs', 0, 'ribsOn'),
                    dial('Width', 'ribsWide', 0, 'ribsOn'),
                    angle('ribsWay', 'ribsOn'),
                ],
                'ribsOn',
            ),
            lookTool(
                'Leak',
                ['leak', 'leakWay', 'leakLight', 'leakHue', 'leakShape'],
                [
                    dial('Amount', 'leak', 0, 'leakOn'),
                    angle('leakWay', 'leakOn'),
                    dial('Light', 'leakLight', 0, 'leakOn'),
                    dial('Hue', 'leakHue', -100, 'leakOn'),
                    {
                        name: 'Shape',
                        node: button(
                            'New shape',
                            () => {
                                const leakShape = (look.leakShape + 1) % SHAPES;
                                set({ leakShape, leakOn: true }, true);
                            },
                            'fs-btn fs-wide',
                        ),
                        sync: () => {},
                    },
                ],
                'leakOn',
            ),
            lookTool(
                'Vignette',
                ['vignette', 'vignetteSize', 'vignetteSoft'],
                [
                    dial('Amount', 'vignette', -100, 'vignetteOn'),
                    dial('Size', 'vignetteSize', 0, 'vignetteOn'),
                    dial('Softness', 'vignetteSoft', 0, 'vignetteOn'),
                ],
                'vignetteOn',
            ),
        ],
        body: [
            crop,
            level,
            plain('Turn', turns, {
                lit: () => frame.turns !== 0 || frame.mirror,
                clear: handling.unturn,
            }),
            border,
            plain('Trichrome', slotsAt, {
                lit: () => frame.mix !== null,
                held: (on) => {
                    if (!on) hears.release();
                },
            }),
            first(toolOf('Finish', [finishes], { lit: () => false })),
            plain('Photo', facts),
            plain(
                'Start over',
                button(
                    'Clear every edit',
                    handling.startOver,
                    'fs-btn fs-wide',
                ),
            ),
        ],
        film: [
            lookTool(
                'Grain',
                ['grain', 'amount', 'size', 'roughness', 'colour', 'format'],
                [
                    pick(
                        'Kind',
                        'grain',
                        [
                            ['film', 'Film'],
                            ['speckle', 'Speckle'],
                            ['dither', 'Dither'],
                        ],
                        'grainOn',
                    ),
                    dial('Amount', 'amount', 0, 'grainOn'),
                    dial('Size', 'size', 0, 'grainOn'),
                    film(dial('Rough', 'roughness', 0, 'grainOn')),
                    film(dial('Colour', 'colour', 0, 'grainOn')),
                    film(
                        pick(
                            'Format',
                            'format',
                            [
                                ['16mm', '16mm'],
                                ['35mm', '35mm'],
                                ['120', '120'],
                            ],
                            'grainOn',
                        ),
                    ),
                ],
                'grainOn',
            ),
            lookTool(
                'Halation',
                ['halation', 'own', 'hue', 'spread', 'threshold', 'mist'],
                [
                    dial('Amount', 'halation', 0, 'halationOn'),
                    pick(
                        'Glow',
                        'own',
                        [
                            [false, 'Picked colour'],
                            [true, 'Match the light'],
                        ],
                        'halationOn',
                    ),
                    glowHue,
                    dial('Spread', 'spread', 0, 'halationOn'),
                    dial('Limit', 'threshold', 0, 'halationOn'),
                    dial('Mist', 'mist', 0, 'halationOn'),
                ],
                'halationOn',
            ),
            dateTool(),
        ],
    };

    /** a long exposure or a split, which can both leave the subject alone */
    function moverTool(
        name: string,
        much: 'streak' | 'split',
        keys: (keyof Look)[],
        before: Setting[],
        way: Setting,
    ): Tool {
        const other = much === 'streak' ? 'split' : 'streak';
        const subject: Setting = {
            ...buildSubject(hand, () => look, set),
            name: 'Subject',
            held: (on) => {
                if (!on) hand.choose(false);
            },
        };
        return lookTool(
            name,
            [much, ...keys],
            [
                ...before,
                dial('Amount', much),
                way,
                // there's nothing to leave alone until something moves
                only(() => look[much] > 0, subject),
            ],
            null,
            {
                lit: () => look[much] > 0,
                clear: () => {
                    // the subject goes with whichever of them is last
                    const all = [much, ...keys].map((k) => [k, START[k]]);
                    set(
                        {
                            ...Object.fromEntries(all),
                            ...(!look[other] && SUBJECT),
                        },
                        true,
                    );
                },
            },
        );
    }

    /** the layer in hand: its mask, then its edits */
    function layerTools(): Tool[] {
        const feather = buildSlide({
            name: 'Feather',
            low: 0,
            top: 100,
            get start() {
                return featherOf(hand.shape()?.kind ?? 'radial');
            },
            now: () => hand.shape()?.feather ?? 50,
            move: (value, done) => hand.reshape({ feather: value }, done),
        });
        const mask: Tool = {
            ...buildMasker(hand, feather, hears.picture),
            name: 'Mask',
            lit: () => false,
            held: hears.masking,
        };
        const edit = (key: keyof Edits): Tool => {
            const name = EDIT_NAMES[key];
            const range = { ...dialOf(hand, key), name, top: 100 };
            return toolOf(name, [slide(range)], {
                lit: () => range.now() !== range.start,
                clear: () => range.move(range.start, true),
                // there may be no filter to turn down
                idle: () =>
                    key === 'filter' && styleOf(look.style) === ORIGINAL,
            });
        };
        const starts: (keyof Edits)[] = ['exposure', 'warmth', 'clarity'];
        const edits = (Object.keys(UNTOUCHED) as (keyof Edits)[]).map((key) =>
            starts.includes(key) ? first(edit(key)) : edit(key),
        );
        const filter = edits.pop()!;
        const title = filter.node.querySelector('h3')!;
        const named: Tool = {
            ...first(filter),
            sync: () => {
                filter.sync();
                const style = styleOf(look.style);
                title.textContent =
                    style === ORIGINAL ? 'No filter' : style.name;
            },
        };
        return [mask, ...edits, named];
    }

    /** the photo's main colours and any picked by hand, each with its own changes */
    function coloursTool(): Tool {
        const TWEAKS = [
            ['hue', 'Hue', -100],
            ['saturation', 'Saturation', -100],
            ['lightness', 'Lightness', -100],
            ['range', 'Range', 0],
        ] as const;
        const plainly = freshSwatch([0, 0, 0]);
        let found: Swatch['at'][] = [];
        let held = 0;
        /** how many had been changed or picked, to tell when there's another */
        let count = 0;
        const at = perch();

        /** what's shown: a colour that's only been found isn't an edit until it's changed */
        function all(): Swatch[] {
            const kept = look.swatches;
            if (kept.length >= MOST) return [...kept];
            const used = new Set<Swatch>();
            const shown = found.map((colour) => {
                const free = kept.filter((s) => !used.has(s));
                const mine =
                    free.find((s) => same(s.at, colour)) ??
                    free.find((s) =>
                        s.at.every((v, c) => Math.abs(v - colour[c]!) < NEAR),
                    );
                if (mine) used.add(mine);
                return mine ?? freshSwatch(colour);
            });
            return [...shown, ...kept.filter((s) => !used.has(s))];
        }
        const now = (): Swatch | undefined => all()[held];

        function tweak(part: Partial<Swatch>, done: boolean): void {
            const was = now();
            if (!was) return;
            const next = { ...was, ...part };
            const kept = look.swatches;
            const swatches = kept.includes(was)
                ? kept.map((s) => (s === was ? next : s))
                : [...kept, next];
            count = swatches.length;
            set({ swatches }, done);
        }

        const chips = el('div', 'fs-chips');
        const skin = button('Skin', hears.skin, 'fs-btn fs-skin');
        skin.title = 'Lighten the skin';
        const settings = TWEAKS.map(([key, name, low]): Setting =>
            slide({
                name,
                low,
                top: 100,
                start: plainly[key],
                now: () => now()?.[key] ?? plainly[key],
                move: (value, done) => {
                    tweak({ [key]: value }, done);
                    if (key === 'range')
                        hears.only(done ? null : (now() ?? null));
                },
            }),
        );
        const line = el('div', 'fs-tool-head', chips, skin, at.node);
        return toolOf('Colours', settings, {
            lit: () => look.swatches.length > 0,
            clears: () => look.swatches.includes(now()!),
            above: { node: line, sync: syncChips },
            clear: () => {
                const was = now();
                set({ swatches: look.swatches.filter((s) => s !== was) }, true);
            },
            held: (on) => {
                if (on) {
                    at.node.append(lent.dropper);
                    found = hears.colours();
                } else hears.only(null);
            },
        });
        function syncChips(): void {
            const list = all();
            const { swatches } = look;
            // a new one is what you want to change next
            if (swatches.length > count) held = list.indexOf(swatches.at(-1)!);
            count = swatches.length;
            held = Math.max(0, Math.min(held, list.length - 1));
            chips.replaceChildren(
                ...list.map((swatch, i) => {
                    const chip = button(
                        '',
                        () => {
                            held = i;
                            sync();
                        },
                        'fs-chip',
                    );
                    chip.setAttribute(
                        'aria-label',
                        `Colour ${i + 1}, ${cssOf(swatch.at)}`,
                    );
                    paintChip(chip, swatch, i === held);
                    return chip;
                }),
            );
            skin.disabled = lent.dropper.disabled = swatches.length >= MOST;
        }
    }

    /** ready-made grades, then a wheel with the settings of whichever tones are in hand beside it */
    function gradingTool(): Tool {
        const ALL = REGIONS.length;
        let region = 0;
        const ready = READY.map(({ name }) => ({
            name,
            node: button(
                SHORT[name] ?? name,
                () => hears.glide(graded(look, name)),
                'fs-btn fs-key',
            ),
        }));
        const wipe = clearKey('Clear grading', () => set(PLAIN, true));
        const wheel = buildWheel(set, (i) => hold(i));
        const names = keyRow<number>(
            'Tones to tint',
            ['Shadows', 'Mids', 'Highs', 'All'].map((name, i) => [i, name]),
            (i) => hold(i),
        );
        const named = (name: string, key: Dial, low = 0): Bit =>
            buildSlide(
                {
                    name,
                    low,
                    top: 100,
                    start: START[key],
                    now: () => look[key],
                    move: (value, done) => set({ [key]: value }, done),
                },
                true,
            );
        const lights = REGIONS.map(({ light }) => named('Light', light, -100));
        const vivid = named('Vivid', 'vivid', -100);
        const whole = [
            named('Strength', 'graded'),
            named('Balance', 'balance', -100),
            named('Blending', 'blend'),
        ];
        const node = el(
            'div',
            'fs-tool-box',
            el(
                'div',
                'fs-tool-head',
                el('div', 'fs-keys', ...ready.map((r) => r.node)),
                wipe,
            ),
            el(
                'div',
                'fs-wheel',
                wheel.node,
                el(
                    'div',
                    '',
                    names.node,
                    ...[...lights, vivid, ...whole].map((bit) => bit.node),
                ),
            ),
        );
        function hold(i: number): void {
            region = i;
            if (i < ALL) wheel.hold(i);
            sync();
        }
        const lit = (): boolean => GRADE.some((k) => look[k] !== START[k]);
        function sync(): void {
            const worn = readyIn(look);
            for (const r of ready) press(r.node, r.name === worn);
            veil(wipe, !lit());
            names.press(region);
            lights.forEach((bit, i) => (bit.node.hidden = i !== region));
            vivid.node.hidden = region === ALL;
            for (const bit of whole) bit.node.hidden = region !== ALL;
            for (const bit of [...lights, vivid, ...whole]) bit.sync();
            wheel.sync(look);
        }
        return { name: 'Grading', node, lit, sync };
    }

    function dateTool(): Tool {
        const day = () => dayOn(frame.stamp, own);
        const stamp = (part: Partial<typeof UNDATED>, done: boolean): void =>
            handling.stamp({ ...part, on: true }, done);
        const reads = el('span');
        const whose = el('em');
        const read = button('', () => turn(!!calendar.node.hidden), 'fs-btn');
        read.classList.add('fs-read');
        read.append(reads, whose);
        const calendar = buildCalendar((picked, done, closes) => {
            stamp({ day: pickedFor(picked, own) }, done);
            if (closes) turn(false);
        });
        const turn = (on: boolean): void => {
            calendar.node.hidden = !on;
            read.setAttribute('aria-expanded', String(on));
            if (on) calendar.show(day(), own);
        };
        turn(false);
        const which: Setting = {
            name: 'Day',
            node: el('div', '', read, calendar.node),
            sync: () => {
                const now = day();
                reads.textContent = now
                    ? `${now.d} ${MONTHS[now.m - 1]} ${now.y}`
                    : 'Pick a date';
                whose.textContent = now && !frame.stamp.day ? 'From photo' : '';
                if (!calendar.node.hidden) calendar.show(now, own);
            },
            held: (on) => {
                if (!on) turn(false);
            },
        };
        const orders = keyRow<Order>(
            'Order of the date',
            ORDERS.map((order) => [order, '']),
            (order) => stamp({ order }, true),
        );
        const faces = choice<Face>(
            'Look',
            (Object.keys(FACES) as Face[]).map((face) => [
                face,
                FACES[face].name,
            ]),
            () => frame.stamp.face,
            (face) => stamp({ face }, true),
        );
        faces.node.classList.add('fs-snug');
        const tool = toolOf(
            'Date',
            [
                { ...faces, opens: true },
                slide({
                    name: 'Size',
                    low: 0,
                    top: 100,
                    start: UNDATED.size,
                    now: () => frame.stamp.size,
                    move: (size, done) => stamp({ size }, done),
                }),
                which,
                {
                    name: 'Order',
                    node: orders.node,
                    // a lab only wrote the month, and that has one order
                    when: () => !!day() && frame.stamp.face !== 'margin',
                    sync: () => {
                        orders.press(frame.stamp.order);
                        const now = day();
                        if (!now) return;
                        ORDERS.forEach((order, i) => {
                            orders.node.children[i]!.textContent = wordsOf(
                                'quartz',
                                order,
                                now,
                            );
                        });
                    },
                },
            ],
            {
                lit: () => frame.stamp.on,
                on: () => frame.stamp.on,
                clear: () => {
                    turn(false);
                    handling.stamp(UNDATED, true);
                },
                pick: () => {
                    if (!frame.stamp.on) handling.stamp({ on: true }, true);
                    if (day()) return;
                    tool.choose(which);
                    turn(true);
                },
            },
        );
        return tool;
    }

    // the row

    let part: MenuName = 'filter';
    /** the tool on show, if one is */
    let shown: Tool | null = null;

    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    const rows = Object.entries(TOOLS).map(([name, tools]) => {
        const keys = tools.map((tool) => ({
            tool,
            node: button(
                tool.name,
                () => {
                    if (shown === tool) return hold(null);
                    tool.pick?.();
                    hold(tool);
                },
                tool.starts ? 'fs-pick fs-starts' : 'fs-pick',
            ),
        }));
        const node = el('div', 'fs-shelf');
        node.setAttribute('role', 'group');
        node.setAttribute('aria-label', `${title(name)} tools`);
        node.hidden = true;
        // the styles are the filter's tools
        if (name !== 'filter')
            for (const { tool, node: key } of keys) {
                key.prepend(icon(PICTURES[tool.name]!, 2));
                node.append(key);
            }
        /** fades at whichever end there's more */
        const fade = (): void => {
            const end = node.scrollWidth - node.clientWidth;
            node.classList.toggle('fs-left', node.scrollLeft > 4);
            node.classList.toggle('fs-right', node.scrollLeft < end - 4);
        };
        node.addEventListener('scroll', fade, { passive: true });
        return { name, node, keys, fade };
    });
    const rowOf = (name: MenuName) => rows.find((row) => row.name === name)!;

    /** brings what's chosen to the middle of its row */
    function centre(smoothly: boolean): void {
        const { node, fade } = rowOf(part);
        const key = node.querySelector('[aria-pressed="true"]');
        if (key) {
            const at = key.getBoundingClientRect();
            const all = node.getBoundingClientRect();
            const off = at.left - all.left - (all.width - at.width) / 2;
            node.scrollTo({
                left: node.scrollLeft + off,
                behavior: smoothly && !calm.matches ? 'smooth' : 'auto',
            });
        }
        fade();
    }
    // once the style that was pressed has been put on
    lent.cards.addEventListener('click', () => {
        if (lent.cards.parentElement === rowOf('filter').node) centre(true);
    });

    const controls = el('div', 'fs-controls');
    const back = button('', hears.back, 'fs-out');
    back.append(icon('fold', 2));
    back.setAttribute('aria-label', "Back to the camera's parts");
    const line = el('div', 'fs-upper', back, ...rows.map((row) => row.node));
    const node = el('div', 'fs-tray', controls, line);
    new ResizeObserver(() => rowOf(part).fade()).observe(node);

    function hold(tool: Tool | null): void {
        if (shown !== tool) {
            shown?.held?.(false);
            shown = tool;
            controls.replaceChildren(...(tool ? [tool.node] : []));
            tool?.held?.(true);
        }
        sync();
        if (tool) centre(true);
    }

    function sync(): void {
        // the layers' menu waits for a layer
        const none = part === 'layers' && !hand.layer();
        for (const bit of [controls, rowOf('layers').node]) {
            bit.inert = none;
            bit.classList.toggle('fs-none-yet', none);
        }
        // the original has no strength to turn
        controls.hidden =
            !shown || (shown === styled && styleOf(look.style) === ORIGINAL);
        for (const { tool, node } of rowOf(part).keys) {
            const all = [tool, ...(tool.inside ?? [])];
            press(
                node,
                all.some((t) => t === shown),
            );
            node.classList.toggle(
                'fs-lit',
                all.some((t) => t.lit()),
            );
        }
        shown?.sync();
    }

    return {
        node,
        fill: () => {
            line.append(lent.parts);
            node.append(lent.tabs);
            rowOf('filter').node.append(lent.cards, lent.credit);
            rowOf('lens').node.prepend(lent.auto);
            slotsAt.append(lent.slots);
        },
        open: (next) => {
            lent.parts.hidden = !!next;
            back.hidden = !next || next === 'layers';
            for (const row of rows) row.node.hidden = row.name !== next;
            hold(null);
            if (!next) return;
            part = next;
            // the styles are all it has, so their settings are always out
            hold(next === 'filter' ? styled : null);
            centre(false);
        },
        sync: (next) => {
            look = next;
            sync();
        },
        frame: (next) => {
            frame = next;
            sync();
        },
        describe: (photo) => {
            own = photo.day;
            const name = el('span', '', photo.name);
            facts.replaceChildren(
                name,
                el('b', '', `${photo.width} × ${photo.height} px`),
            );
        },
        wear: (next) => {
            finish = next;
            sync();
        },
        levelled: () => setLevelling(false),
    };
}
