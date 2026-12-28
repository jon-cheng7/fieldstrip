// The history: every settled change, in order, with a place in it to stand

import type { Frame } from './frame.ts';
import type { Look } from './look.ts';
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
    /** adds a step after this one, and forgets any that were undone */
    add(edit: Edit): void;
    /** the edit at a step, now stood on; null when there is no such step */
    go(to: number): Edit | null;
}

const NAMES: Record<keyof Look, string> = {
    style: 'Style',
    shift: 'Shift',
    strength: 'Strength',
    exposure: 'Exposure',
    contrast: 'Contrast',
    highlights: 'Highlights',
    shadows: 'Shadows',
    warmth: 'Warmth',
    saturation: 'Saturation',
    grain: 'Grain',
    amount: 'Amount',
    size: 'Size',
    roughness: 'Roughness',
    colour: 'Grain colour',
    format: 'Format',
};

const same = (a: unknown, b: unknown): boolean =>
    JSON.stringify(a) === JSON.stringify(b);

function describe(before: Edit, after: Edit): [name: string, value: string] {
    const { frame: was } = before;
    const { frame: now } = after;
    const looks = (Object.keys(NAMES) as (keyof Look)[]).filter(
        (key) => before.look[key] !== after.look[key],
    );
    if (!same(was, now)) {
        if (looks.length) return ['Start over', ''];
        if (was.mirror !== now.mirror) return ['Flip', ''];
        if (was.turns !== now.turns) {
            const quarters = (now.turns - was.turns + 4) % 4;
            return ['Turn', ['', 'right', 'half way', 'left'][quarters]!];
        }
        if (was.tilt !== now.tilt) return ['Tilt', `${now.tilt}°`];
        return ['Crop', now.shape === 'free' ? '' : now.shape];
    }
    const [key, ...rest] = looks;
    if (!key || rest.length) return ['Reset', ''];
    const value = after.look[key];
    if (key === 'style') return [NAMES[key], styleOf(after.look.style).name];
    return [NAMES[key], String(value).replace('-', '−')];
}

export function startHistory(edit: Edit): History {
    const steps: Step[] = [{ edit, name: 'Opened', value: '' }];
    let at = 0;
    return {
        steps,
        get at() {
            return at;
        },
        add: (next) => {
            const before = steps[at]!.edit;
            if (same(before, next)) return;
            const [name, value] = describe(before, next);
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
