// The layer in hand, and everything that can be done to it. The floating menu, the tray, the panel and the marks on the photo all share it

import {
    KINDS,
    layerOf,
    MOST_LAYERS,
    MOST_SHAPES,
    shapeOf,
    UNTOUCHED,
    type Edits,
    type Layer,
    type MaskKind,
    type Shape,
} from './layers.ts';
import type { Look } from './look.ts';

/** where a new mask goes: a layer of its own, or added to the one in hand, or taken from it */
export type Into = 'new' | 'add' | 'cut';

/** where a shape lies on the photo */
export type Lies = Pick<Shape, 'x' | 'y' | 'bx' | 'by'>;

export interface Hand {
    layers(): readonly Layer[];
    /** the one in hand; while a subject is being chosen, that's the subject */
    layer(): Layer | null;
    shape(): Shape | null;
    /** which of the layer's shapes that is */
    at(): number;
    pick(id: number, at?: number): void;
    edit(part: Partial<Edits>, done: boolean): void;
    reshape(part: Partial<Shape>, done: boolean): void;
    invert(): void;
    /** puts a new mask down, `map` being its picture; false when there's no room for it */
    lay(
        kind: MaskKind,
        lies: Lies,
        into: Into,
        done: boolean,
        map?: string,
    ): boolean;
    /** the last shape takes its layer with it */
    dropShape(): void;
    drop(id: number): void;
    hide(id: number): void;
    /** moves a layer to another place in the list, lowest first */
    move(id: number, to: number): void;
    subject(): Layer | null;
    /** null for no subject */
    setSubject(id: number | null): void;
    choosing(): boolean;
    /** whether picking a layer makes it the subject */
    choose(on: boolean): void;
    /** the look was changed some other way */
    sync(): void;
}

/** `change` hears what becomes of the look, and `seen` when only what's in hand does */
export function buildHand(
    now: () => Look,
    change: (part: Partial<Look>, done: boolean) => void,
    seen: () => void,
    say: (text: string) => void,
): Hand {
    let held: number | null = null;
    let nth = 0;
    let choosing = false;

    const layers = (): readonly Layer[] => now().layers;
    const find = (id: number | null): Layer | null =>
        layers().find((layer) => layer.id === id) ?? null;
    const subject = (): Layer | null => find(now().subject);
    const layer = (): Layer | null => (choosing ? subject() : find(held));
    const shape = (): Shape | null => layer()?.shapes[nth] ?? null;

    /** changes one layer, the one in hand unless it says */
    function alter(
        part: Partial<Layer>,
        done: boolean,
        id = layer()?.id,
    ): void {
        change(
            {
                layers: layers().map((l) =>
                    l.id === id ? { ...l, ...part } : l,
                ),
            },
            done,
        );
    }

    function pick(id: number, at = 0): void {
        const same = held === id && nth === at;
        held = id;
        nth = at;
        if (choosing && now().subject !== id) change({ subject: id }, true);
        else if (!same) seen();
    }

    function drop(id: number): void {
        const all = layers();
        const at = all.findIndex((l) => l.id === id);
        if (at < 0) return;
        if (held === id) {
            held = (all[at - 1] ?? all[at + 1])?.id ?? null;
            nth = 0;
        }
        change(
            {
                layers: all.filter((l) => l.id !== id),
                ...(now().subject === id && { subject: null }),
            },
            true,
        );
    }

    return {
        layers,
        layer,
        shape,
        at: () => nth,
        pick,
        edit: (part, done) => {
            const was = layer();
            if (was) alter({ edits: { ...was.edits, ...part } }, done);
        },
        reshape: (part, done) => {
            const was = layer();
            if (!was) return;
            const shapes = was.shapes.map((s, i) =>
                i === nth ? { ...s, ...part } : s,
            );
            alter({ shapes }, done);
        },
        invert: () => {
            const was = layer();
            if (was) alter({ invert: !was.invert }, true);
        },
        lay: (kind, lies, into, done, map) => {
            const on = layer();
            const made = shapeOf(kind, lies, into === 'cut' && !!on, map);
            if (into !== 'new' && on) {
                if (on.shapes.length >= MOST_SHAPES) {
                    say(`${MOST_SHAPES} masks to a layer is the most.`);
                    return false;
                }
                nth = on.shapes.length;
                alter({ shapes: [...on.shapes, made] }, done);
                return true;
            }
            const all = layers();
            if (all.length >= MOST_LAYERS) {
                say(`${MOST_LAYERS} layers is the most.`);
                return false;
            }
            const added = layerOf(made, all);
            held = added.id;
            nth = 0;
            change(
                {
                    layers: [...all, added],
                    ...(choosing && { subject: added.id }),
                },
                done,
            );
            return true;
        },
        dropShape: () => {
            const was = layer();
            if (!was) return;
            if (was.shapes.length === 1) return drop(was.id);
            const shapes = was.shapes.filter((_, i) => i !== nth);
            nth = Math.min(nth, shapes.length - 1);
            alter({ shapes }, true);
        },
        drop,
        hide: (id) => {
            const was = find(id);
            if (was) alter({ hidden: !was.hidden }, true, id);
        },
        move: (id, to) => {
            const was = find(id);
            if (!was || layers().indexOf(was) === to) return;
            const all = layers().filter((l) => l !== was);
            all.splice(to, 0, was);
            change({ layers: all }, true);
        },
        subject,
        setSubject: (id) => change({ subject: id }, true),
        choosing: () => choosing,
        choose: (on) => {
            if (choosing === on) return;
            choosing = on;
            const chosen = subject();
            if (on && chosen && held !== chosen.id) {
                held = chosen.id;
                nth = 0;
            }
            seen();
        },
        sync: () => {
            // an undo can take away what was in hand
            if (!find(held)) {
                held = null;
                nth = 0;
            }
            nth = Math.min(nth, Math.max(0, (layer()?.shapes.length ?? 1) - 1));
        },
    };
}

/** a shape's name, for screen readers */
export const nameOf = ({ kind, cut }: Shape, i: number): string =>
    `${KINDS[kind]} ${i + 1}, ${cut ? 'subtracts' : 'adds'}`;

/** an edit's settings as the dials need them */
export const dialOf = (
    hand: Hand,
    key: keyof Edits,
): {
    low: number;
    start: number;
    now(): number;
    move(value: number, done: boolean): void;
} => ({
    low: key === 'filter' ? 0 : -100,
    start: UNTOUCHED[key],
    now: () => hand.layer()?.edits[key] ?? UNTOUCHED[key],
    move: (value, done) => hand.edit({ [key]: value }, done),
});
