// The history: every settled change, in order, with a place in it to stand

import { AUTO } from './auto.ts';
import { isTipped } from './bend.ts';
import type { Border } from './border.ts';
import { isLocked, type Frame } from './frame.ts';
import { GRADE, readyIn, REGIONS } from './grade.ts';
import { EDIT_NAMES, UNTOUCHED, type Edits, type Layer } from './layers.ts';
import { START, type Look, type Swatch } from './look.ts';
import { FACES, MONTHS, type Stamp } from './stamp.ts';
import { styleOf } from './styles.ts';

/** everything done to a photo */
export interface Edit {
    look: Look;
    frame: Frame;
}

export interface Step {
    edit: Edit;
    name: string;
    value: string;
}

export interface History {
    steps: readonly Step[];
    /** which step we are standing on */
    at: number;
    /** adds a step after this one, and forgets any that were undone; `called` names it, or else what changed does */
    add(edit: Edit, called?: [name: string, value: string]): void;
    /** the edit at a step, now stood on; null when there is no such step */
    go(to: number): Edit | null;
}

const NAMES: Record<keyof Look, string> = {
    style: 'Style',
    shift: 'Shift',
    strength: 'Strength',
    exposure: 'Exposure',
    midtones: 'Midtones',
    contrast: 'Contrast',
    clarity: 'Clarity',
    sharpen: 'Sharpen',
    dehaze: 'Dehaze',
    highlights: 'Highlights',
    shadows: 'Shadows',
    warmth: 'Temp',
    tint: 'Tint',
    saturation: 'Saturation',
    swatches: 'Colour',
    darkHue: 'Shadows hue',
    darkTint: 'Shadows tint',
    darkLight: 'Shadows brightness',
    midHue: 'Midtones hue',
    midTint: 'Midtones tint',
    midLight: 'Midtones brightness',
    brightHue: 'Highlights hue',
    brightTint: 'Highlights tint',
    brightLight: 'Highlights brightness',
    vivid: 'Grade colour',
    graded: 'Grade strength',
    balance: 'Balance',
    blend: 'Blending',
    heat: 'Heat',
    reach: 'Spread',
    hot: 'Hot',
    cold: 'Cold',
    turn: 'Turn',
    rim: 'Outline glow',
    toned: 'Solarise tint',
    streak: 'Long exposure',
    way: 'Streak direction',
    layers: 'Layer',
    subject: 'Subject',
    subjectOnly: 'Subject',
    split: 'Colour split',
    splitKind: 'Colour split',
    splitWay: 'Split direction',
    vignetteOn: 'Vignette',
    vignette: 'Vignette',
    vignetteSize: 'Vignette size',
    vignetteSoft: 'Vignette softness',
    flareOn: 'Lens flare',
    flareKind: 'Lens flare',
    flareAt: 'Flare light',
    flare: 'Flare brightness',
    flareSize: 'Flare size',
    flareHue: 'Flare hue',
    oilOn: 'Oil film',
    oil: 'Oil strength',
    oilBands: 'Oil bands',
    oilHue: 'Oil hue',
    prismOn: 'Prism',
    prismKind: 'Prism',
    prismAt: 'Prism spot',
    prismSlices: 'Prism slices',
    prismSize: 'Prism spot size',
    prismTurn: 'Prism turn',
    prismFringe: 'Prism rainbow',
    diopterOn: 'Diopter',
    diopterAt: 'Diopter point',
    diopterWay: 'Diopter turn',
    diopter: 'Diopter zoom',
    diopterBlur: 'Diopter blur',
    ribsOn: 'Ribbed',
    ribs: 'Rib strength',
    ribsWay: 'Rib angle',
    ribsWide: 'Rib width',
    leakOn: 'Light leak',
    leak: 'Light leak',
    leakWay: 'Leak side',
    leakLight: 'Leak brightness',
    leakHue: 'Leak hue',
    leakShape: 'Leak shape',
    grainOn: 'Grain',
    grain: 'Grain',
    amount: 'Amount',
    size: 'Size',
    roughness: 'Roughness',
    colour: 'Grain colour',
    format: 'Format',
    halationOn: 'Halation',
    halation: 'Halation',
    own: 'Match light source',
    hue: 'Glow colour',
    spread: 'Glow size',
    threshold: 'Threshold',
    mist: 'Mist',
};

/** places in the photo, which go along with its perspective */
const PLACED: (keyof Look)[] = ['layers', 'flareAt', 'prismAt', 'diopterAt'];
/** a layer can take the subject with it, or become it */
const LAYERED: (keyof Look)[] = ['layers', 'subject', 'subjectOnly'];
/** what one drag on the glow pad can change */
const PAD: (keyof Look)[] = ['halation', 'hue', 'spread'];

const same = (a: unknown, b: unknown): boolean =>
    JSON.stringify(a) === JSON.stringify(b);

function describeSwatches(
    was: readonly Swatch[],
    now: readonly Swatch[],
): [name: string, value: string] {
    if (was.length !== now.length)
        return ['Colour', now.length > was.length ? 'picked' : 'removed'];
    for (const [i, swatch] of now.entries())
        for (const key of ['hue', 'saturation', 'lightness', 'range'] as const)
            if (swatch[key] !== was[i]![key])
                return [`Colour ${key}`, String(swatch[key]).replace('-', '−')];
    return ['Colour', ''];
}

function describeLayers(
    was: readonly Layer[],
    now: readonly Layer[],
): [name: string, value: string] {
    const added = now.find(({ id }) => !was.some((l) => l.id === id));
    if (added) return ['New layer', added.name];
    const gone = was.filter(({ id }) => !now.some((l) => l.id === id));
    if (gone.length > 1) return ['Reset', ''];
    if (gone[0]) return ['Delete layer', gone[0].name];
    if (now.some(({ id }, i) => was[i]!.id !== id)) return ['Layer order', ''];
    const i = now.findIndex((layer, i) => !same(layer, was[i]));
    const [before, after] = [was[i], now[i]];
    if (!before || !after) return ['Layer', ''];
    const { name } = after;
    if (before.hidden !== after.hidden)
        return [after.hidden ? 'Hide layer' : 'Show layer', name];
    if (before.invert !== after.invert)
        return [`${name} invert`, after.invert ? 'on' : 'off'];
    if (!same(before.shapes, after.shapes)) return [`${name} mask`, ''];
    const dials = (Object.keys(UNTOUCHED) as (keyof Edits)[]).filter(
        (key) => before.edits[key] !== after.edits[key],
    );
    const [dial] = dials;
    return dial && dials.length === 1
        ? [
              `${name} ${EDIT_NAMES[dial].toLowerCase()}`,
              String(after.edits[dial]).replace('-', '−'),
          ]
        : [`${name} reset`, ''];
}

function describeBorder(was: Border, now: Border): string {
    if (was.on !== now.on) return now.on ? 'on' : 'off';
    if (was.ink !== now.ink) return now.ink;
    if (was.size !== now.size) return String(now.size);
    if (now.shape === 'even') return now.shape;
    const sides = now.shape.split(':');
    return (now.aside ? sides.reverse() : sides).join(':');
}

/** null when nothing about the date itself changed */
function describeStamp(was: Stamp, now: Stamp): string | null {
    if (was.on !== now.on) return now.on ? 'on' : 'off';
    if (was.face !== now.face) return FACES[now.face].name;
    if (was.size !== now.size) return `size ${now.size}`;
    if (was.order !== now.order) return 'order';
    if (!same([was.side, was.spot], [now.side, now.spot])) return 'moved';
    if (same(was.day, now.day)) return null;
    const { day } = now;
    return day ? `${day.d} ${MONTHS[day.m - 1]} ${day.y}` : 'from photo';
}

function describe(before: Edit, after: Edit): [name: string, value: string] {
    const { frame: was } = before;
    const { frame: now } = after;
    const looks = (Object.keys(NAMES) as (keyof Look)[]).filter(
        (key) => before.look[key] !== after.look[key],
    );
    if (!same(was, now)) {
        // these go along with the perspective
        if (looks.some((key) => !PLACED.includes(key)))
            return [
                same({ ...was, stamp: now.stamp, border: now.border }, now)
                    ? 'Reset'
                    : 'Start over',
                '',
            ];
        if (!same(was.mix, now.mix)) return ['Trichrome', ''];
        if (!same(was.tip, now.tip))
            return ['Perspective', isTipped(now.tip) ? '' : 'removed'];
        if (was.mirror !== now.mirror) return ['Flip', ''];
        if (was.turns !== now.turns) {
            const quarters = (now.turns - was.turns + 4) % 4;
            return ['Turn', ['', 'right', 'half way', 'left'][quarters]!];
        }
        if (was.pages !== now.pages) return ['Pages', String(now.pages)];
        const dated = describeStamp(was.stamp, now.stamp);
        if (dated !== null) return ['Date', dated];
        if (!same(was.border, now.border))
            return ['Border', describeBorder(was.border, now.border)];
        if (was.tilt !== now.tilt) return ['Tilt', `${now.tilt}°`];
        const held = isLocked(now);
        if (
            now.shape === 'free' &&
            held !== isLocked(was) &&
            same(was.crop, now.crop)
        )
            return ['Crop lock', held ? 'on' : 'off'];
        return ['Crop', now.shape === 'free' ? '' : now.shape];
    }
    const [key, ...rest] = looks;
    const within = (keys: readonly (keyof Look)[]): boolean =>
        looks.every((k) => keys.includes(k)) &&
        looks.some((k) => after.look[k] !== START[k]);
    const ready = readyIn(after.look);
    if (rest.length && ready && within(GRADE)) return ['Grade', ready];
    if (rest.length && looks.every((k) => k === 'warmth' || k === 'tint'))
        return ['White balance', ''];
    const tinted = REGIONS.find(({ hue, tint }) => within([hue, tint]));
    if (rest.length && tinted)
        return [NAMES[tinted.tint], String(after.look[tinted.tint])];
    if (rest.length && within(['streak', 'way']))
        return [NAMES.streak, String(after.look.streak)];
    if (rest.length && within(['leak', 'leakWay']))
        return [NAMES.leak, String(after.look.leak)];
    if (rest.length && within(['ribsWide', 'ribsWay']))
        return [NAMES.ribsWide, String(after.look.ribsWide)];
    if (rest.length && within(['split', 'splitWay']))
        return [NAMES.split, String(after.look.split)];
    if (rest.length && within(PAD)) return ['Glow', ''];
    if (rest.length && within(AUTO)) return ['Auto', ''];
    if (key === 'layers' && looks.every((k) => LAYERED.includes(k)))
        return describeLayers(before.look.layers, after.look.layers);
    if (!key || rest.length) return ['Reset', ''];
    const value = after.look[key];
    if (key === 'style') return [NAMES[key], styleOf(after.look.style).name];
    if (key === 'swatches')
        return describeSwatches(before.look.swatches, after.look.swatches);
    if (
        key === 'heat' ||
        key === 'leakShape' ||
        key === 'flareAt' ||
        key === 'prismAt' ||
        key === 'diopterAt' ||
        key === 'diopterWay'
    )
        return [NAMES[key], ''];
    if (key === 'toned') return [NAMES[key], value ? '' : 'removed'];
    if (key === 'subject') {
        const layer = after.look.layers.find(({ id }) => id === value);
        return [NAMES[key], layer?.name ?? 'removed'];
    }
    if (key === 'subjectOnly') return [NAMES[key], value ? 'moving' : 'sharp'];
    if (typeof value === 'boolean') return [NAMES[key], value ? 'on' : 'off'];
    return [NAMES[key], String(value).replace('-', '−')];
}

/** `kept` carries on from where an earlier one was left */
export function startHistory(
    edit: Edit,
    kept: Pick<History, 'steps' | 'at'> | null = null,
): History {
    const steps: Step[] = kept
        ? [...kept.steps]
        : [{ edit, name: 'Opened', value: '' }];
    let at = kept?.at ?? 0;
    return {
        steps,
        get at() {
            return at;
        },
        add: (next, called) => {
            const before = steps[at]!.edit;
            if (same(before, next)) return;
            const [name, value] = called ?? describe(before, next);
            steps.splice(++at, Infinity, { edit: next, name, value });
        },
        go: (to) => {
            const step = steps[to];
            if (!step) return null;
            at = to;
            return step.edit;
        },
    };
}
