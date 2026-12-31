// The colours picked off the photo, and the sliders that change each one

import { button, clearKey, el } from './dom.ts';
import type { Look, Swatch } from './look.ts';
import { freshSwatch, MOST, recolouring } from './recolour.ts';
import { buildSlider } from './slider.ts';

type Tweak = Exclude<keyof Swatch, 'at'>;

const TWEAKS: [Tweak, string, number][] = [
    ['hue', 'Hue', -100],
    ['saturation', 'Saturation', -100],
    ['lightness', 'Lightness', -100],
    ['range', 'Range', 0],
];

const START = freshSwatch([0, 0, 0]);

export const cssOf = (at: readonly number[]): string =>
    `rgb(${at.map(Math.round).join(' ')})`;

/** the colour a swatch turns into */
function becomes(swatch: Swatch): string {
    const rgb = swatch.at.map((v) => v / 255);
    recolouring([swatch])?.(rgb);
    return cssOf(rgb.map((v) => v * 255));
}

/** a chip is the colour before, then after */
export function paintChip(
    chip: HTMLElement,
    swatch: Swatch,
    held: boolean,
): void {
    chip.style.setProperty('--fs-was', cssOf(swatch.at));
    chip.style.setProperty('--fs-now', becomes(swatch));
    chip.setAttribute('aria-pressed', String(held));
}

/** `skin` finds the skin and adds it; `dropper` drags onto the photo to add one; `only` shows just the part a swatch reaches */
export function buildSwatches(
    skin: () => void,
    dropper: HTMLButtonElement,
    change: (part: Partial<Look>, done: boolean) => void,
    only: (swatch: Swatch | null) => void,
): { node: HTMLElement; sync(look: Look): void } {
    let swatches: readonly Swatch[] = [];
    /** which one the sliders are for */
    let held = 0;

    const chips = el('div', 'fs-chips');
    const sliders = TWEAKS.map(([tweak, name, low]) => ({
        tweak,
        ...buildSlider(name, low, START[tweak], (value, done) => {
            swatches = swatches.map((swatch, i) =>
                i === held ? { ...swatch, [tweak]: value } : swatch,
            );
            paintChips();
            if (tweak === 'range') only(done ? null : swatches[held]!);
            change({ swatches }, done);
        }),
    }));
    const range = sliders.at(-1)!.node;
    // a drag that ends where it began changes nothing, so it's let go here
    for (const end of ['pointerup', 'pointercancel', 'focusout'])
        range.addEventListener(end, () => only(null));
    const skinKey = button('Skin', skin, 'fs-btn fs-skin');
    skinKey.title = 'Lighten the skin';
    const remove = clearKey('Remove colour', () =>
        change({ swatches: swatches.filter((_, i) => i !== held) }, true),
    );
    const tray = el('div', '', chips, ...sliders.map((slider) => slider.node));

    function paintChips(): void {
        swatches.forEach((swatch, i) =>
            paintChip(chips.children[i] as HTMLElement, swatch, i === held),
        );
    }

    function show(): void {
        tray.hidden = !swatches.length;
        remove.hidden = !swatches.length;
        skinKey.disabled = dropper.disabled = swatches.length >= MOST;
        while (chips.children.length > swatches.length)
            chips.lastElementChild!.remove();
        while (chips.children.length < swatches.length) {
            const i = chips.children.length;
            const chip = button(
                '',
                () => {
                    held = i;
                    show();
                },
                'fs-chip',
            );
            chip.setAttribute('aria-label', `Colour ${i + 1}`);
            chips.append(chip);
        }
        paintChips();
        const swatch = swatches[held];
        if (swatch) for (const s of sliders) s.show(swatch[s.tweak]);
    }
    show();

    return {
        node: el(
            'div',
            '',
            el(
                'div',
                'fs-title-row',
                el('h3', 'fs-sub', 'Selective colour'),
                skinKey,
                dropper,
                remove,
            ),
            tray,
        ),
        sync: (look) => {
            // a new one is what you want to change next
            held =
                look.swatches.length > swatches.length
                    ? look.swatches.length - 1
                    : Math.max(0, Math.min(held, look.swatches.length - 1));
            swatches = look.swatches;
            show();
        },
    };
}
