// The layers' floating menu, over the photo: a list to pick from, hide and reorder, with the masks of the one in
// hand under it. Deleting its last mask deletes a layer. Drag the menu by its top, and a layer by its name

import { button, el, pen } from './dom.ts';
import { nameOf, type Hand, type Into, type Lies } from './hand.ts';
import { icon } from './icons.ts';
import { KINDS, type Layer, type MaskKind } from './layers.ts';
import { slack } from './touch.ts';

export interface Pop {
    node: HTMLElement;
    show(on: boolean): void;
    sync(): void;
}

export interface PopHears {
    close(): void;
    /** where a mask dropped at a point on the page would lie; null when it's off the photo */
    lies(kind: MaskKind, x: number, y: number): Lies | null;
    middling(kind: MaskKind): Lies;
    /** puts a mask on whatever is there, once it's found */
    find(lies: Lies, into: Into): void;
    /** a layer's mask on a small copy of the photo, 0-1, and how wide that is */
    small(layer: Layer): { on: Float32Array; width: number; height: number };
}

/** css pixels; they match .fs-pop and .fs-layer */
const WIDE = 212;
const ROW = 44;
/** how much of it can't be dragged off the foot of the photo */
const STAYS = 120;
const MARGIN = 4;
/** how long a finger rests on a layer to lift it, in ms, as a swipe scrolls the list */
const LIFTS = 300;
/** a mask has to be dragged this far before it's put down, as it starts over the photo */
const MEANT = 24;

const clamp = (v: number, low: number, high: number): number =>
    Math.min(Math.max(low, high), Math.max(low, v));

/** hears a drag as steps from where it began; `end` hears whether it moved, and whether it was dropped */
function dragging(
    node: HTMLElement,
    begin: () => void,
    move: (dx: number, dy: number, e: PointerEvent) => void,
    end: (moved: boolean, dropped: boolean) => void,
): void {
    let from: { x: number; y: number } | null = null;
    let moved = false;
    node.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || !e.isPrimary) return;
        from = { x: e.clientX, y: e.clientY };
        moved = false;
        node.setPointerCapture(e.pointerId);
        begin();
    });
    node.addEventListener('pointermove', (e) => {
        if (!from) return;
        const [dx, dy] = [e.clientX - from.x, e.clientY - from.y];
        moved ||= Math.hypot(dx, dy) > slack(e);
        if (moved) move(dx, dy, e);
    });
    for (const name of ['pointerup', 'pointercancel'] as const)
        node.addEventListener(name, () => {
            if (!from) return;
            from = null;
            end(moved, name === 'pointerup');
        });
}

export function buildPop(hand: Hand, hears: PopHears): Pop {
    /** where the next mask goes, while there's one to choose */
    let adding: Into | null = null;
    /** the layer in hand, while its masks are folded away */
    let folded: number | null = null;
    /** a row or a new mask is being dragged, so nothing under it may be rebuilt */
    let carrying = false;
    /** what the list was last drawn from */
    let listed = '';

    const rows = el('div', 'fs-layers');
    const name = el('h3', '', 'Layers');
    const shut = button('×', () => hears.close(), 'fs-act');
    shut.setAttribute('aria-label', 'Close the layers');
    const hold = el('div', 'fs-pop-hold', name);
    /** opens the kinds of mask, or shuts them */
    const adder = (into: Into, text: string, className: string) => {
        const act = (): void => {
            adding = adding === into ? null : into;
            sync();
            if (adding) kinds.scrollIntoView({ block: 'nearest' });
        };
        return { into, node: button(text, act, className) };
    };
    const fresh = adder('new', 'New layer', 'fs-plus');
    const adders = [
        fresh,
        adder('add', '+ Add', 'fs-into'),
        adder('cut', '− Subtract', 'fs-into'),
    ];
    const intos = el(
        'div',
        'fs-intos',
        ...adders.slice(1).map(({ node }) => node),
    );
    /** the masks of the layer in hand, and more to add to it */
    const pieces = el('div', 'fs-pieces');
    const kinds = el(
        'div',
        'fs-kinds',
        ...(Object.keys(KINDS) as MaskKind[]).map(kindKey),
    );
    const node = el(
        'section',
        'fs-pop',
        el('header', 'fs-pop-top', hold, shut),
        rows,
        fresh.node,
    );
    node.setAttribute('aria-label', 'Layers');
    node.hidden = true;

    // moving it about

    let at = { x: 8, y: 8 };
    function place(x: number, y: number): void {
        const home = node.parentElement?.querySelector('.fs-stage');
        if (!home) return;
        at = {
            x: clamp(x, MARGIN, home.clientWidth - WIDE - MARGIN),
            y: clamp(y, MARGIN, home.clientHeight - STAYS),
        };
        node.style.left = `${at.x}px`;
        node.style.top = `${at.y}px`;
    }
    let was = at;
    dragging(
        hold,
        () => (was = at),
        (dx, dy) => place(was.x + dx, was.y + dy),
        () => {},
    );
    window.addEventListener('resize', () => place(at.x, at.y));

    // new masks

    /** drag it onto the photo, or press it and it lands in the middle */
    function kindKey(kind: MaskKind): HTMLElement {
        const text = KINDS[kind];
        const key = button(text, () => {}, 'fs-kind');
        key.setAttribute('aria-label', `New ${text.toLowerCase()} mask`);
        const ghost = el('div', 'fs-ghost', text);
        let laid = false;
        /** where a subject was last held over the photo */
        let over: Lies | null = null;
        const finish = (): void => {
            adding = null;
            sync();
        };
        const find = (lies: Lies): void => {
            hears.find(lies, adding ?? 'new');
            finish();
        };
        const press = (): void => {
            if (kind === 'subject') return find(hears.middling(kind));
            if (hand.lay(kind, hears.middling(kind), adding ?? 'new', true))
                finish();
        };
        dragging(
            key,
            () => {
                laid = false;
                over = null;
            },
            (dx, dy, e) => {
                // it covers the whole photo, so there's nowhere to put it
                if (kind === 'alpha') return;
                carrying = true;
                node.classList.add('fs-faint');
                const lies = hears.lies(kind, e.clientX, e.clientY);
                if (laid) {
                    if (lies) hand.reshape(lies, false);
                    return;
                }
                const meant = Math.hypot(dx, dy) > MEANT;
                // it takes a while to find, so not until it's let go
                if (kind === 'subject') over = meant ? lies : null;
                else if (lies && meant) {
                    // when there's no room, it's only said once
                    laid = hand.lay(kind, lies, adding ?? 'new', false);
                    ghost.remove();
                    if (laid) return;
                }
                document.body.append(ghost);
                ghost.style.left = `${e.clientX}px`;
                ghost.style.top = `${e.clientY}px`;
            },
            (moved, dropped) => {
                carrying = false;
                ghost.remove();
                node.classList.remove('fs-faint');
                if (laid) {
                    hand.reshape({}, true);
                    finish();
                } else if (dropped && over) find(over);
                else if (dropped && (!moved || kind === 'alpha')) press();
            },
        );
        // the keyboard's press has no pointer behind it
        key.addEventListener('click', (e) => {
            if (e.detail === 0) press();
        });
        return key;
    }

    // the list

    function thumbOf(layer: Layer): HTMLCanvasElement {
        const { on, width, height } = hears.small(layer);
        const picture = el('canvas', 'fs-mask');
        picture.width = width;
        picture.height = height;
        const ctx = pen(picture);
        const image = ctx.createImageData(width, height);
        on.forEach((v, p) =>
            image.data.set(
                [28 + v * 214, 34 + v * 204, 30 + v * 180, 255],
                p * 4,
            ),
        );
        ctx.putImageData(image, 0, 0);
        return picture;
    }

    /** `up` is its place from the top */
    function rowOf(layer: Layer, up: number, count: number): HTMLElement {
        const { id, hidden } = layer;
        const words = el('span', '', layer.name);
        const isSubject = hand.subject()?.id === id;
        if (isSubject) words.append(el('small', '', 'Subject'));
        let slid = false;
        const act = (): void => {
            if (!slid) hand.pick(id);
        };
        const pick = button('', act, 'fs-layer-name');
        pick.append(thumbOf(layer), words);
        pick.setAttribute('aria-pressed', String(hand.layer()?.id === id));
        const eye = button('', () => hand.hide(id), 'fs-act');
        eye.append(icon(hidden ? 'shut' : 'eye'));
        eye.setAttribute(
            'aria-label',
            `${hidden ? 'Show' : 'Hide'} ${layer.name}`,
        );
        const isOpen = hand.layer()?.id === id && folded !== id;
        const fold = button(
            '',
            () => {
                folded = isOpen ? id : null;
                if (hand.layer()?.id !== id) return hand.pick(id);
                if (isOpen && adding !== 'new') adding = null;
                sync();
            },
            'fs-act fs-fold',
        );
        fold.append(icon('fold'));
        fold.setAttribute('aria-label', `Masks in ${layer.name}`);
        fold.setAttribute('aria-expanded', String(isOpen));
        const row = el('div', 'fs-layer', pick, eye, fold);
        row.classList.toggle('fs-unseen', hidden);
        const moveTo = (to: number): void => hand.move(id, count - 1 - to);
        pick.addEventListener('keydown', (e) => {
            const by = { ArrowUp: -1, ArrowDown: 1 }[e.key];
            if (!by || !e.altKey) return;
            e.preventDefault();
            moveTo(clamp(up + by, 0, count - 1));
        });
        let by = 0;
        /** how far it jumped as the masks under the layer in hand folded away */
        let off = 0;
        let lifted = false;
        let lifts = 0;
        const lift = (): void => {
            lifted = carrying = slid = true;
            const from = row.getBoundingClientRect().top;
            rows.classList.add('fs-sorting');
            row.classList.add('fs-lifted');
            off = from - row.getBoundingClientRect().top;
        };
        // or the list would scroll with it
        pick.addEventListener(
            'touchmove',
            (e) => {
                if (lifted) e.preventDefault();
            },
            { passive: false },
        );
        pick.addEventListener('pointerdown', (e) => {
            clearTimeout(lifts);
            by = 0;
            slid = false;
            if (e.pointerType === 'touch')
                lifts = window.setTimeout(lift, LIFTS);
        });
        dragging(
            pick,
            () => {},
            (_, dy, e) => {
                if (!lifted) {
                    clearTimeout(lifts);
                    if (e.pointerType === 'touch') return;
                    lift();
                }
                const far = clamp(dy + off, -up * ROW, (count - 1 - up) * ROW);
                by = Math.round(far / ROW);
                row.style.transform = `translateY(${far}px)`;
                // the ones it passes step aside
                rows.querySelectorAll<HTMLElement>('.fs-layer').forEach(
                    (other, i) => {
                        if (other === row) return;
                        const steps =
                            i > up && i <= up + by
                                ? -1
                                : i < up && i >= up + by
                                  ? 1
                                  : 0;
                        other.style.transform = steps
                            ? `translateY(${steps * ROW}px)`
                            : '';
                    },
                );
            },
            (_, dropped) => {
                clearTimeout(lifts);
                if (!lifted) return;
                lifted = carrying = false;
                rows.classList.remove('fs-sorting');
                listed = '';
                if (dropped && by) moveTo(up + by);
                else sync();
            },
        );
        return row;
    }

    /** one mask of the layer in hand */
    function pieceOf({ id, shapes }: Layer, i: number): HTMLElement {
        const shape = shapes[i]!;
        const { kind, cut } = shape;
        const sign = button(
            cut ? '−' : '+',
            () => {
                hand.pick(id, i);
                hand.reshape({ cut: !cut }, true);
            },
            'fs-sign',
        );
        sign.setAttribute(
            'aria-label',
            cut ? 'Add it instead' : 'Subtract it instead',
        );
        const pick = button(KINDS[kind], () => hand.pick(id, i), 'fs-piece');
        pick.setAttribute('aria-label', nameOf(shape, i));
        pick.setAttribute('aria-pressed', String(i === hand.at()));
        const wipe = button(
            '×',
            () => {
                hand.pick(id, i);
                hand.dropShape();
            },
            'fs-sign',
        );
        wipe.setAttribute(
            'aria-label',
            shapes.length > 1
                ? 'Delete this mask'
                : 'Delete this mask and its layer',
        );
        return el('div', 'fs-piece-row', sign, pick, wipe);
    }

    function sync(): void {
        if (node.hidden || carrying) return;
        const all = hand.layers();
        name.textContent = hand.choosing() ? 'Subject' : 'Layers';
        const layer = hand.layer();
        if (folded !== layer?.id) folded = null;
        // without a layer in hand there's nothing to add to
        if (!layer && adding !== 'new') adding = null;
        rows.hidden = !all.length;
        for (const { into, node: key } of adders)
            key.setAttribute('aria-expanded', String(adding === into));
        kinds.hidden = !adding;
        if (adding === 'new') fresh.node.after(kinds);
        else if (adding) intos.after(kinds);
        const as = JSON.stringify([
            all.map(({ edits: _, ...rest }) => rest),
            layer?.id,
            hand.at(),
            folded,
            hand.subject()?.id,
        ]);
        if (as === listed) return;
        listed = as;
        if (layer)
            pieces.replaceChildren(
                ...layer.shapes.map((_, i) => pieceOf(layer, i)),
                intos,
                ...(adding && adding !== 'new' ? [kinds] : []),
            );
        rows.replaceChildren(
            ...[...all]
                .reverse()
                .flatMap((each, i) => [
                    rowOf(each, i, all.length),
                    ...(each === layer && each.id !== folded ? [pieces] : []),
                ]),
        );
    }

    return {
        node,
        show: (on) => {
            if (node.hidden === !on) return;
            node.hidden = !on;
            adding = null;
            // the photo may have changed under the list
            listed = '';
            if (on) place(at.x, at.y);
            sync();
        },
        sync,
    };
}
