// One slider, with its name and its number; on phones it's a knob

import { button, el } from './dom.ts';
import { buildKnob } from './knob.ts';
import { onDouble } from './touch.ts';

export interface Slider {
    node: HTMLElement;
    show(now: number): void;
}

/** a slider's number, which puts it back when pressed */
export function buildValue(
    name: string,
    start: string,
    reset: () => void,
): { node: HTMLButtonElement; show(text: string): void } {
    const node = button('', reset, 'fs-value');
    node.setAttribute('aria-label', `Reset ${name.toLowerCase()} to ${start}`);
    node.title = `Reset to ${start}`;
    return {
        node,
        show: (text) => {
            node.textContent = text;
            node.disabled = text === start;
        },
    };
}

/** `move` hears every step of a drag, with `done` once it's let go */
export function buildSlider(
    name: string,
    low: number,
    start: number,
    move: (value: number, done: boolean) => void,
): Slider {
    const range = el('input', 'fs-range');
    range.type = 'range';
    range.min = String(low);
    range.max = '100';
    range.setAttribute('aria-label', name);
    const value = buildValue(name, String(start), () => move(start, true));
    const knob = buildKnob(name, low, {
        now: () => range.valueAsNumber,
        turn: (value, done) => {
            show(value);
            move(value, done);
        },
        twice: () => move(start, true),
    });
    const node = el(
        'label',
        'fs-row',
        el('span', '', name),
        range,
        value.node,
        knob.node,
    );
    const show = (now: number): void => {
        const at = (v: number): number => ((v - low) / (100 - low)) * 100;
        range.value = String(now);
        const text = low < 0 && now > 0 ? `+${now}` : String(now);
        value.show(text);
        knob.show(now, text);
        node.classList.toggle('fs-lit', now !== start);
        range.style.setProperty('--fs-from', `${at(Math.min(0, now))}%`);
        range.style.setProperty('--fs-to', `${at(Math.max(0, now))}%`);
    };
    range.addEventListener('input', () => {
        show(range.valueAsNumber);
        move(range.valueAsNumber, false);
    });
    range.addEventListener('change', () => move(range.valueAsNumber, true));
    range.title = 'Double-click to reset';
    onDouble(range, () => move(start, true));
    return { node, show };
}
