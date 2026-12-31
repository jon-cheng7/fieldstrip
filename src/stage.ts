// The stage: the picture as large as it will go, or closer.
// Scroll to zoom; a drag on it pans or zooms, by the tool in hand.
// Drag from outside it to turn or flip it; with the camera's body in hand, crop it too

import { bentGrid, tipped } from './bend.ts';
import { matOf, type Mat } from './border.ts';
import { el } from './dom.ts';
import type { Spot } from './auto.ts';
import type { View } from './engine.ts';
import { lieOf, wayOf } from './glass.ts';
import {
    cropBox,
    flipped,
    framed,
    photoBox,
    pulled,
    slid,
    turned,
    WHOLE,
    type Box,
    type Frame,
    type Size,
} from './frame.ts';
import type { Look } from './look.ts';
import type { Lies } from './hand.ts';
import type { Layer, MaskKind, Shape } from './layers.ts';
import { handlesOf, holds, linesOf, pulledTo, type Handle } from './shapes.ts';
import type { Place } from './stamp.ts';
import { icon } from './icons.ts';
import {
    buildTools,
    type CompareWay,
    type Tool,
    type ZoomWay,
} from './tools.ts';
import { isFinger } from './touch.ts';

/** a shape on the photo, by its layer and its place in that */
export interface Marked {
    id: number;
    at: number;
}

export interface Stage {
    node: HTMLElement;
    canvas: HTMLCanvasElement;
    show(name: string, size: Size, frame: Frame): void;
    /** the same photo, trimmed differently */
    resize(size: Size, frame: Frame): void;
    /** the same photo, framed anew */
    reframe(frame: Frame): void;
    /** the part of the picture on show, for the engine to draw */
    view(): View;
    isClose(): boolean;
    /** screen pixels to each of the picture's */
    zoom(): number;
    /** where a point on the page is in the photo, in its pixels, even past its edges */
    place(x: number, y: number): Point;
    /** the photo under a ring on the page; null when its middle is off the picture */
    spot(x: number, y: number, reach: number): Spot | null;
    /** between the whole picture and its true size, around the middle */
    toggleClose(): void;
    /** shows the whole photo with the crop marked on it */
    setFraming(on: boolean): void;
    /** the next drag draws a line to level the photo by */
    setLevelling(on: boolean): void;
    /** drags tip the photo, for perspective */
    setBending(on: boolean): void;
    /** drags move one shot of a trichrome */
    setMoving(on: boolean): void;
    /** marks the shape in hand on the photo, to be dragged about, and the middles of the others; null for no marks */
    outline(layers: readonly Layer[], held: Marked | null): void;
    /** where a mask dropped at a point on the page would lie; null when it's off the photo */
    lies(kind: MaskKind, x: number, y: number): Lies | null;
    /** where one lies that wasn't dropped anywhere */
    middling(kind: MaskKind): Lies;
    /** marks a look's diopter: a point on its edge, and a handle that turns it; null for no marks */
    halve(look: Look | null): void;
    /** marks a place an effect works from, in shares of the photo, which a drag anywhere then moves; null for none */
    pin(at: Point | null): void;
    /** where the date is in the picture, to be dragged somewhere else; null when it can't be */
    date(at: Place | null): void;
    /** makes room for the original in the way it's compared; null when it isn't */
    setComparing(way: CompareWay | null): void;
    /** where the original is drawn, when it's on show along with the edits */
    before(): HTMLCanvasElement | null;
    turn(quarters: number): void;
    flip(way: 'across' | 'down'): void;
    /** `stays` is for something still going on */
    say(text: string, stays?: boolean): void;
}

export interface StageHears {
    /** a way to compare was picked, or null to stop */
    compare(way: CompareWay | null): void;
    /** the view changed */
    move(): void;
    /** the framing changed; `done` is false during a drag */
    frame(frame: Frame, done: boolean): void;
    /** a drawn line is level now, or was given up; the angle is how far it sloped */
    levelled(slope: number | null): void;
    /** the diopter was dragged; `done` is false during the drag */
    halved(part: Partial<Look>, done: boolean): void;
    /** the mask in hand was dragged; `done` is false during the drag */
    shaped(part: Partial<Shape>, done: boolean): void;
    /** another mask was picked up */
    picked(shape: Marked): void;
    /** a finger rests on the photo to see the original, or has let go */
    peeked(on: boolean): void;
    /** the date's middle was dragged here in the picture, and clings to what's this near */
    dated(to: Point, cling: number): void;
    /** then let go, or given up */
    dateDropped(kept: boolean): void;
    /** a spot of the photo was dragged this far up, in css pixels; null when it was given up */
    grabbed(spot: Spot, up: number | null, done: boolean): void;
    /** what's pinned was dragged here, in shares of the photo; null when it was given up */
    pinned(at: Point | null, done: boolean): void;
    /** a trichrome's shot was dragged this far, in photo pixels; null when it was given up */
    moved(by: Point | null, done: boolean): void;
}

type Drag =
    | { kind: 'look'; x: number; y: number; middle: Point }
    | { kind: 'scrub'; x: number; y: number; from: number }
    | { kind: 'box'; x: number; y: number }
    | { kind: 'crop'; x: number; y: number; from: Frame; side: Point | null }
    | { kind: 'line'; x: number; y: number }
    | { kind: 'bend'; x: number; y: number; from: Frame }
    | { kind: 'shot'; x: number; y: number }
    | { kind: 'pin'; x: number; y: number }
    | { kind: 'grab'; x: number; y: number; spot: Spot }
    | { kind: 'date'; x: number; y: number; off: Point }
    /** `off` is how far its handle is from the pointer, in shares of the photo */
    | {
          kind: 'shape';
          x: number;
          y: number;
          handle: Handle;
          shape: Shape;
          off: Point;
      }
    /** the diopter's point; `x` and `y` are the pointer's, `at` is the point's, in picture pixels */
    | { kind: 'point'; x: number; y: number; at: Point; was: Look['diopterAt'] }
    | { kind: 'handle'; x: number; y: number; at: Point; was: number }
    /** from outside the photo; it isn't a turn or a flip until it has gone a little way */
    | { kind: 'outside'; x: number; y: number }
    | { kind: 'turn'; last: number; angle: number }
    | {
          kind: 'flip';
          way: 'across' | 'down';
          from: number;
          length: number;
          sign: number;
          gone: number;
      };

export interface Point {
    x: number;
    y: number;
}

const clamp = (v: number, low: number, high: number): number =>
    Math.min(high, Math.max(low, v));
const degrees = (radians: number): number => (radians * 180) / Math.PI;

/** between the original and the edits, side by side, in css pixels; matches .fs-before */
const GAP = 12;
/** how much of the photo the Grab tool takes hold of, in css pixels from the pointer */
const HANDFUL = 8;
/** how close to the crop's edge counts as holding it, in css pixels */
const GRIP = 18;
/** the same for the date */
const HOLD = 10;
/** the same for a mask's handles, and for a finger */
const KNOB = 14;
const THUMB = 28;
/** how far each way from its middle a new linear mask goes, as a share of the picture's height on show */
const FADES = 0.14;
/** the same for the diopter's point and handle, which are small */
const PINCHED = 16;
/** how far the diopter's handle is from its point, in css pixels */
const STEM = 64;
/** degrees from level or upright that count as it */
const SNAP = 4;
const CLICK = 5;
/** a finger is never quite still */
const TAP = 10;
/** how long a finger rests on the photo to see the original, in ms */
const REST = 350;
/** what a finger can hold, where a mouse has HOLD */
const FINGER = 22;
const near = (): number => (isFinger() ? FINGER : HOLD);
/** how near a line a dragged date clings to it, in css pixels */
const CLING = 7;
/** a drawn line shorter than this was a slip */
const SLIP = 20;
/** how far to scroll to double the size, in css pixels; a mouse wheel's click is about 100 */
const DOUBLE = 400;
/** a trackpad pinch counts for more, as it moves in tiny steps */
const PINCH = 6;
/** the same for dragging with Z held */
const SCRUB = 120;
/** how near true size counts as true size when dragging */
const CATCH = 0.04;
const MOST_ZOOM = 8;
/** squares across the perspective grid */
const SQUARES = 8;
const SVG = 'http://www.w3.org/2000/svg';

export function buildStage(hears: StageHears): Stage {
    const canvas = el('canvas', 'fs-photo');
    canvas.setAttribute('role', 'img');
    const wide = el('b');
    const high = el('b');
    const cropSize = el('b');
    const crop = el('div', 'fs-crop', cropSize);
    const mount = el('div', 'fs-mount');
    const line = el('div', 'fs-line');
    line.hidden = true;
    const grid = document.createElementNS(SVG, 'svg');
    grid.classList.add('fs-grid');
    grid.setAttribute('preserveAspectRatio', 'none');
    // dark under light, so it shows on any photo
    const strokes = [0, 1].map(() => document.createElementNS(SVG, 'path'));
    grid.append(...strokes);
    const finder = el('div', 'fs-finder', grid, mount, crop, line);
    finder.hidden = true;
    const lines = document.createElementNS(SVG, 'svg');
    lines.classList.add('fs-lines');
    // dark under light here too
    const [shadow, solid, dashed] = ['fs-under', 'fs-solid', 'fs-dashed'].map(
        (name) => {
            const path = document.createElementNS(SVG, 'path');
            path.classList.add(name);
            lines.append(path);
            return path;
        },
    ) as [SVGPathElement, SVGPathElement, SVGPathElement];
    const knobs = el('div');
    const before = el('canvas', 'fs-photo fs-before');
    before.hidden = true;
    before.setAttribute('role', 'img');
    before.setAttribute('aria-label', 'Before');
    const divider = el('div', 'fs-divider', icon('slide', 2));
    divider.hidden = true;
    divider.tabIndex = 0;
    divider.setAttribute('role', 'slider');
    divider.setAttribute('aria-label', 'Before and after');
    const marks = el('div', 'fs-marks', lines, knobs);
    marks.hidden = true;
    const point = el('b');
    const handle = el('i');
    for (const [mark, name] of [
        [point, 'Diopter point'],
        [handle, 'Diopter turn'],
    ] as const) {
        mark.tabIndex = 0;
        mark.setAttribute('role', 'button');
        mark.setAttribute('aria-label', name);
    }
    const halves = el('div', 'fs-halves', point, handle);
    halves.hidden = true;
    const tack = el('i', 'fs-tack');
    tack.hidden = true;
    const figure = el(
        'figure',
        'fs-figure',
        canvas,
        before,
        marks,
        halves,
        tack,
        divider,
        finder,
        el('span', 'fs-measure fs-measure-wide', wide),
        el('span', 'fs-measure fs-measure-high', high),
    );
    const note = el('p', 'fs-note');
    note.setAttribute('role', 'status');
    const tools = buildTools(
        (picked) => {
            tool = picked;
            syncTool();
        },
        (picked) => {
            way = picked;
            syncTool();
        },
        (picked) => hears.compare(picked),
    );
    const box = el('div', 'fs-box');
    box.hidden = true;
    const node = el('main', 'fs-stage', figure, box, note, tools.node);
    const calm = matchMedia('(prefers-reduced-motion: reduce)');

    let size: Size = { width: 1, height: 1 };
    let frame = WHOLE;
    let framing = false;
    let levelling = false;
    let bending = false;
    let moving = false;
    let pinning = false;
    /** the layers whose masks are marked, and the shape in hand */
    let outlined = '';
    let marked: { layers: readonly Layer[]; held: Marked } | null = null;
    /** the look whose diopter is marked */
    let halved: Look | null = null;
    /** where the date is, while it can be dragged */
    let date: Place | null = null;
    /** null while the whole picture is fitted */
    let zoom: number | null = null;
    let fitted = 1;
    let tool: Tool = 'pan';
    let way: ZoomWay = 'scrub';
    /** the tool lent by a held key: space for pan, Z for zoom */
    let borrowed: Tool | null = null;
    /** what a closer view is centred on, in picture pixels */
    let middle: Point = { x: 0, y: 0 };
    let view: View = { x: 0, y: 0, scale: 1, width: 1, height: 1 };
    /** the size of whatever is on show, before it is fitted */
    let shown: Size = size;
    let comparing: CompareWay | null = null;
    /** how far across the picture the original goes, 0-1 */
    let covered = 0.5;
    /** how far a drag that began on the original is from the same place in the edits, in css pixels */
    let shift = 0;
    /** how far the border sticks out past the photo when framing: left, top, right, bottom */
    let spare: [number, number, number, number] = [0, 0, 0, 0];
    let drag: Drag | null = null;
    let moved = false;
    /** where each finger on the photo is, by its pointer's id */
    const fingers = new Map<number, Point>();
    /** two fingers zooming: how far apart they began, the zoom then, and where they are */
    let pinch: { far: number; from: number; at: Point } | null = null;
    let resting = 0;
    /** a finger is resting to see the original */
    let peeks = false;
    /** true while the photo swings into place by itself */
    let settling = false;
    let hush = 0;

    const isPaired = (): boolean =>
        comparing === 'beside' || comparing === 'slide';
    /** from a place on the original, when it's beside the edits, to the same place in them */
    function aside(x: number): number {
        if (comparing !== 'beside') return 0;
        const { left, width } = figure.getBoundingClientRect();
        return x < left - GAP / 2 ? width + GAP : 0;
    }
    function slideTo(share: number): void {
        covered = clamp(share, 0, 1);
        figure.style.setProperty('--fs-slid', `${covered * 100}%`);
        divider.setAttribute(
            'aria-valuenow',
            String(Math.round(covered * 100)),
        );
    }

    const sharpness = (): number => window.devicePixelRatio || 1;
    const room = (): Size => {
        const css = getComputedStyle(node);
        const wide = Math.max(
            GAP + 2,
            node.clientWidth -
                parseFloat(css.paddingLeft) -
                parseFloat(css.paddingRight),
        );
        return {
            width: comparing === 'beside' ? (wide - GAP) / 2 : wide,
            height:
                node.clientHeight -
                parseFloat(css.paddingTop) -
                parseFloat(css.paddingBottom),
        };
    };

    /** the picture and its border, in picture pixels */
    const matNow = (): Mat =>
        matOf(framed(size, frame), frame.border, frame.pages);

    function lay(): void {
        const sharp = sharpness();
        const space = room();
        const roomX = space.width * sharp;
        const roomY = space.height * sharp;
        const picture = framed(size, frame);
        const mat = matNow();
        fitted = Math.min(roomX / mat.width, roomY / mat.height);
        if (zoom !== null && zoom !== 1 && zoom <= fitted) zoom = null;
        node.classList.toggle('fs-close', zoom !== null);
        if (zoom !== null) {
            const width = Math.max(
                1,
                Math.floor(Math.min(roomX, mat.width * zoom)),
            );
            const height = Math.max(
                1,
                Math.floor(Math.min(roomY, mat.height * zoom)),
            );
            shown = { width: width / zoom, height: height / zoom };
            const halfX = shown.width / 2;
            const halfY = shown.height / 2;
            middle = {
                x: clamp(
                    middle.x,
                    mat.left + halfX,
                    mat.left + mat.width - halfX,
                ),
                y: clamp(
                    middle.y,
                    mat.top + halfY,
                    mat.top + mat.height - halfY,
                ),
            };
            // whole pixels at true size, so nothing is blurred
            const snap = (v: number): number =>
                zoom === 1 ? Math.round(v) : v;
            view = {
                x: snap(middle.x - halfX),
                y: snap(middle.y - halfY),
                scale: 1 / zoom,
                width,
                height,
            };
        } else {
            const photo = photoBox(size, frame);
            const box = cropBox(size, frame);
            // a crop's drag sees the whole photo, and mustn't change the scale under itself
            const bare = drag?.kind === 'crop';
            const outer: Box = {
                left: box.left + mat.left,
                top: box.top + mat.top,
                right: box.right - mat.left,
                bottom: box.bottom - mat.top,
            };
            if (!bare)
                spare = [
                    Math.max(0, photo.left - outer.left),
                    Math.max(0, photo.top - outer.top),
                    Math.max(0, outer.right - photo.right),
                    Math.max(0, outer.bottom - photo.bottom),
                ];
            const all: Box = {
                left: photo.left - spare[0],
                top: photo.top - spare[1],
                right: photo.right + spare[2],
                bottom: photo.bottom + spare[3],
            };
            shown = framing
                ? { width: all.right - all.left, height: all.bottom - all.top }
                : mat;
            const shape = shown.width / shown.height;
            const width = Math.max(
                1,
                Math.floor(Math.min(roomX, roomY * shape)),
            );
            view = {
                x: framing ? all.left + picture.width / 2 : mat.left,
                y: framing ? all.top + picture.height / 2 : mat.top,
                scale: shown.width / width,
                width,
                height: Math.max(1, Math.round(width / shape)),
                bare,
            };
            if (framing) {
                const share = (v: number, of: number): string =>
                    `${(v / of) * 100}%`;
                const put = ({ style }: HTMLElement, at: Box): void => {
                    style.left = share(at.left - all.left, shown.width);
                    style.top = share(at.top - all.top, shown.height);
                    style.width = share(at.right - at.left, shown.width);
                    style.height = share(at.bottom - at.top, shown.height);
                };
                put(crop, box);
                put(mount, bare ? box : outer);
                mount.classList.toggle('fs-paired', frame.pages === 2);
                cropSize.textContent = `${picture.width} × ${picture.height}`;
                if (bending) drawGrid();
            }
        }
        figure.style.width = `${view.width / sharp}px`;
        figure.style.height = `${view.height / sharp}px`;
        // the original goes in the margin
        figure.style.marginLeft =
            comparing === 'beside' ? `${view.width / sharp + GAP}px` : '';
        wide.textContent = `${Math.round(zoom ? shown.width : mat.width)} px`;
        high.textContent = `${Math.round(zoom ? shown.height : mat.height)} px`;
        hears.move();
    }

    function setClose(on: boolean, at: Point): void {
        zoom = on ? 1 : null;
        middle = at;
        lay();
    }

    /** the picture pixel under a point on the page */
    function under(x: number, y: number): Point {
        const box = canvas.getBoundingClientRect();
        return {
            x: view.x + ((x - box.left) / box.width) * view.width * view.scale,
            y: view.y + ((y - box.top) / box.height) * view.height * view.scale,
        };
    }

    /** zooms about a point on the page, which stays put */
    function zoomAt(x: number, y: number, aim: number): void {
        const box = figure.getBoundingClientRect();
        const held = under(x, y);
        const from = zoom ?? fitted;
        const to = clamp(aim, Math.min(fitted, 1), Math.max(fitted, MOST_ZOOM));
        // stops off at true size on the way past
        const now = (from - 1) * (to - 1) < 0 ? 1 : to;
        if (now === from) return;
        zoom = now;
        middle = {
            x: held.x - ((x - (box.left + box.right) / 2) * sharpness()) / now,
            y: held.y - ((y - (box.top + box.bottom) / 2) * sharpness()) / now,
        };
        lay();
    }

    /** fills the stage with a box, given by two of its corners in picture pixels */
    function zoomInto(a: Point, b: Point): void {
        const mat = matNow();
        const across = (v: number): number =>
            clamp(v, mat.left, mat.left + mat.width);
        const down = (v: number): number =>
            clamp(v, mat.top, mat.top + mat.height);
        const left = across(Math.min(a.x, b.x));
        const right = across(Math.max(a.x, b.x));
        const top = down(Math.min(a.y, b.y));
        const bottom = down(Math.max(a.y, b.y));
        // drawn wholly beside the photo
        if (left === right || top === bottom) return;
        const space = room();
        zoom = Math.min(
            Math.max(fitted, MOST_ZOOM),
            (space.width * sharpness()) / (right - left),
            (space.height * sharpness()) / (bottom - top),
        );
        middle = { x: (left + right) / 2, y: (top + bottom) / 2 };
        lay();
    }

    /** how the photo sits part-way through a turn, growing or shrinking to fit as it goes */
    function turnedBy(angle: number): string {
        const space = room();
        const fit = (width: number, height: number): number =>
            Math.min(space.width / width, space.height / height);
        const side =
            fit(shown.height, shown.width) / fit(shown.width, shown.height);
        const sideways = Math.sin((angle * Math.PI) / 180) ** 2;
        return `rotate(${angle}deg) scale(${1 + (side - 1) * sideways})`;
    }

    /** like a card, turned over by the edge that was pushed */
    const flippedBy = (way: 'across' | 'down', angle: number): string =>
        `perspective(1600px) ${way === 'across' ? `rotateY(${angle}deg)` : `rotateX(${-angle}deg)`}`;

    async function settle(
        from: string,
        to: string,
        next: Frame | null,
    ): Promise<void> {
        settling = true;
        node.classList.add('fs-swinging');
        figure.style.transform = '';
        await figure
            .animate([{ transform: from }, { transform: to }], {
                duration: calm.matches ? 0 : 260,
                easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)',
            })
            .finished.catch(() => null);
        settling = false;
        node.classList.remove('fs-swinging');
        if (next) hears.frame(next, true);
    }

    function turn(quarters: number, from = 0): void {
        if (settling || zoom !== null) return;
        void settle(
            turnedBy(from),
            turnedBy(quarters * 90),
            quarters % 4 ? turned(size, frame, quarters) : null,
        );
    }

    function flip(way: 'across' | 'down', from = 0, to = 180): void {
        if (settling || zoom !== null) return;
        void settle(
            flippedBy(way, from),
            flippedBy(way, to),
            to ? flipped(frame, way) : null,
        );
    }

    /** a drag from beside the photo pushes it over; along its side, or from a corner, turns it */
    function choose(x: number, y: number, dx: number, dy: number): Drag {
        const box = figure.getBoundingClientRect();
        const beside = y > box.top && y < box.bottom;
        const over = x > box.left && x < box.right;
        const right = x < box.left ? 1 : -1;
        const down = y < box.top ? 1 : -1;
        if (beside && dx * right > Math.abs(dy))
            return {
                kind: 'flip',
                way: 'across',
                from: x,
                length: box.width,
                sign: right,
                gone: 0,
            };
        if (over && dy * down > Math.abs(dx))
            return {
                kind: 'flip',
                way: 'down',
                from: y,
                length: box.height,
                sign: down,
                gone: 0,
            };
        return { kind: 'turn', last: angleAt(x, y), angle: 0 };
    }

    function angleAt(x: number, y: number): number {
        const box = figure.getBoundingClientRect();
        return degrees(
            Math.atan2(
                y - (box.top + box.bottom) / 2,
                x - (box.left + box.right) / 2,
            ),
        );
    }

    /** which side or corner of the crop is under a point; null when outside it, 0 and 0 inside */
    function sideAt(atX: number, atY: number): Point | null {
        const box = crop.getBoundingClientRect();
        const grip = (length: number): number =>
            Math.min(isFinger() ? GRIP * 1.5 : GRIP, length / 3);
        const which = (v: number, low: number, top: number): number | null => {
            const near = grip(top - low);
            if (v < low - near || v > top + near) return null;
            return v < low + near ? -1 : v > top - near ? 1 : 0;
        };
        const x = which(atX, box.left, box.right);
        const y = which(atY, box.top, box.bottom);
        return x === null || y === null ? null : { x, y };
    }

    const cursorOf = (side: Point | null): string =>
        !side
            ? 'default'
            : !side.x && !side.y
              ? 'move'
              : !side.x
                ? 'ns-resize'
                : !side.y
                  ? 'ew-resize'
                  : side.x === side.y
                    ? 'nwse-resize'
                    : 'nesw-resize';

    /** a place in the photo, in picture pixels */
    function onPicture(x: number, y: number): Point {
        const { from, turn } = framed(size, frame);
        const [dx, dy] = [x - from[0], y - from[1]];
        return {
            x: turn[0] * dx + turn[1] * dy,
            y: turn[2] * dx + turn[3] * dy,
        };
    }

    /** and back: a point on the page, in photo pixels */
    function onPhoto(x: number, y: number): Point {
        const at = under(x, y);
        const { from, turn } = framed(size, frame);
        return {
            x: from[0] + turn[0] * at.x + turn[2] * at.y,
            y: from[1] + turn[1] * at.x + turn[3] * at.y,
        };
    }

    /** a point on the page, in shares of the photo */
    function shareAt(x: number, y: number): Point {
        const at = onPhoto(x, y);
        return { x: at.x / size.width, y: at.y / size.height };
    }

    /** a round patch of the photo under a point on the page; null when it's off the picture */
    function spotAt(x: number, y: number, reach: number): Spot | null {
        const at = under(x, y);
        const { width, height } = framed(size, frame);
        if (at.x < 0 || at.y < 0 || at.x > width || at.y > height) return null;
        const edge = canvas.getBoundingClientRect();
        if (x < edge.left || x > edge.right) return null;
        if (y < edge.top || y > edge.bottom) return null;
        return { ...onPhoto(x, y), reach: reach * sharpness() * view.scale };
    }

    /** how far a drag has gone, in photo pixels */
    function across(from: Point, x: number, y: number): Point {
        const [one, two] = [onPhoto(from.x, from.y), onPhoto(x, y)];
        return { x: two.x - one.x, y: two.y - one.y };
    }

    function drawGrid(): void {
        const { x, y } = view;
        const box = [x, y, shown.width, shown.height];
        grid.setAttribute('viewBox', box.join(' '));
        const ends = bentGrid(frame.tip, size, SQUARES).map((line) =>
            line
                .map(([u, v]) => onPicture(u * size.width, v * size.height))
                .map((at) => `${at.x} ${at.y}`)
                .join('L'),
        );
        for (const stroke of strokes)
            stroke.setAttribute('d', ends.map((line) => `M${line}`).join(''));
    }

    /** a place in the photo, in shares of it, to css pixels on the figure */
    function onFigure(at: Point): Point {
        const on = onPicture(at.x * size.width, at.y * size.height);
        const step = view.scale * sharpness();
        return { x: (on.x - view.x) / step, y: (on.y - view.y) / step };
    }

    /** every shape in sight with a middle to hold, and where that is */
    function middles(): (Marked & { shape: Shape; middle: Point })[] {
        if (!marked) return [];
        const { layers, held } = marked;
        return layers
            .filter((layer) => !layer.hidden || layer.id === held.id)
            .flatMap(({ id, shapes }) =>
                shapes.flatMap((shape, at) => {
                    const middle = handlesOf(shape, size)[0];
                    return middle ? [{ id, at, shape, middle: middle[1] }] : [];
                }),
            );
    }

    const shapeInHand = (): Shape | null => {
        if (!marked) return null;
        const { layers, held } = marked;
        return layers.find(({ id }) => id === held.id)?.shapes[held.at] ?? null;
    };

    /** what of the masks is under a point on the page; `other` when it's not the one in hand */
    function gripOf(
        x: number,
        y: number,
    ): {
        handle: Handle;
        shape: Shape;
        at: Point;
        other: Marked | null;
    } | null {
        if (!marked || borrowed || framing || zooming() || grabbing())
            return null;
        const edge = figure.getBoundingClientRect();
        const far = (at: Point): number => {
            const on = onFigure(at);
            return Math.hypot(on.x + edge.left - x, on.y + edge.top - y);
        };
        const reach = isFinger() ? THUMB : KNOB;
        const shape = shapeInHand();
        const { held } = marked;
        const [mine] = (shape ? handlesOf(shape, size) : [])
            .map(([handle, at]) => ({ handle, at, far: far(at) }))
            .filter((h) => h.far < reach)
            .sort((a, b) => a.far - b.far);
        if (mine && shape) return { ...mine, shape, other: null };
        const [other] = middles()
            .filter(({ id, at }) => id !== held.id || at !== held.at)
            .map((o) => ({ ...o, far: far(o.middle) }))
            .filter((o) => o.far < reach)
            .sort((a, b) => a.far - b.far);
        if (other) {
            const { id, at } = other;
            return {
                handle: 'middle',
                shape: other.shape,
                at: other.middle,
                other: { id, at },
            };
        }
        const inside =
            x > edge.left && x < edge.right && y > edge.top && y < edge.bottom;
        if (!shape || !inside || !holds(shape, size, shareAt(x, y)))
            return null;
        const at = handlesOf(shape, size)[0]![1];
        return { handle: 'middle', shape, at, other: null };
    }

    /** where a new mask lies, from a point on the page; a linear comes in from whichever side is nearer */
    function liesAt(kind: MaskKind, x: number, y: number): Lies {
        const edge = canvas.getBoundingClientRect();
        const low = y > (edge.top + edge.bottom) / 2;
        const half =
            kind === 'linear' ? edge.height * (low ? -FADES : FADES) : 0;
        const [from, to] = [shareAt(x, y - half), shareAt(x, y + half)];
        return { x: from.x, y: from.y, bx: to.x, by: to.y };
    }

    /** whether the date is under a point on the page */
    function onDate(x: number, y: number): boolean {
        if (!date || borrowed || framing || zooming() || grabbing())
            return false;
        const at = under(x, y);
        const reach = near() * sharpness() * view.scale;
        return (
            at.x > date.left - reach &&
            at.y > date.top - reach &&
            at.x < date.left + date.width + reach &&
            at.y < date.top + date.height + reach
        );
    }

    /** keeps a point inside the picture */
    function withinPicture({ x, y }: Point): Point {
        const { width, height } = framed(size, frame);
        return { x: clamp(x, 0, width), y: clamp(y, 0, height) };
    }

    /** the diopter's point in the picture, or as near as a crop leaves it */
    const pointOf = ({ diopterAt: { x, y } }: Look): Point =>
        withinPicture(onPicture(x * size.width, y * size.height));

    function putPoint(at: Point, done: boolean): void {
        const { x, y } = withinPicture(at);
        const { from, turn } = framed(size, frame);
        hears.halved(
            {
                diopterAt: {
                    x: (from[0] + turn[0] * x + turn[2] * y) / size.width,
                    y: (from[1] + turn[1] * x + turn[3] * y) / size.height,
                },
            },
            done,
        );
    }

    /** turns the diopter to cover the side a place is on, from its point */
    function aim(x: number, y: number): void {
        if (!x && !y) return;
        const way = degrees(Math.atan2(y, x));
        const near = Math.round(way / 90) * 90;
        const to = ((Math.abs(way - near) < SNAP ? near : way) * Math.PI) / 180;
        hears.halved(
            { diopterWay: wayOf(Math.cos(to), Math.sin(to), size, frame) },
            false,
        );
    }

    /** which of the diopter's marks is under a point on the page */
    function markAt(x: number, y: number): 'point' | 'handle' | null {
        if (!halved || halves.hidden || borrowed || zooming() || grabbing())
            return null;
        const step = view.scale * sharpness();
        const at = under(x, y);
        const on = pointOf(halved);
        const [dx, dy] = lieOf(halved.diopterWay, size, frame);
        const far = (px: number, py: number): number =>
            Math.hypot(at.x - px, at.y - py) / step;
        if (far(on.x, on.y) < PINCHED) return 'point';
        return far(on.x + dx * STEM * step, on.y + dy * STEM * step) < PINCHED
            ? 'handle'
            : null;
    }

    halves.addEventListener('keydown', (e) => {
        const way = {
            ArrowLeft: [-1, 0],
            ArrowRight: [1, 0],
            ArrowUp: [0, -1],
            ArrowDown: [0, 1],
        }[e.key];
        if (!way || !halved) return;
        e.preventDefault();
        const [x, y] = [way[0]!, way[1]!];
        if (e.target === point) {
            const on = pointOf(halved);
            const step = Math.max(size.width, size.height) / 100;
            putPoint({ x: on.x + x * step, y: on.y + y * step }, true);
            return;
        }
        const [dx, dy] = lieOf(halved.diopterWay, size, frame);
        const to = Math.atan2(dy, dx) + ((x + y) * 5 * Math.PI) / 180;
        hears.halved(
            { diopterWay: wayOf(Math.cos(to), Math.sin(to), size, frame) },
            true,
        );
    });

    function gripCursor(x: number, y: number): string {
        const grip = gripOf(x, y);
        if (!grip) return '';
        if (grip.other) return 'pointer';
        return grip.handle === 'middle' ? 'move' : 'grab';
    }

    const zooming = (): boolean => !framing && (borrowed ?? tool) === 'zoom';
    const grabbing = (): boolean =>
        !framing && !moving && (borrowed ?? tool) === 'grab';

    function syncTool(): void {
        tools.press(borrowed ?? tool, way);
        // a drag keeps its cursor until it ends
        if (drag) return;
        node.classList.toggle('fs-scrubbing', zooming() && way === 'scrub');
        node.classList.toggle('fs-boxing', zooming() && way === 'box');
        node.classList.toggle('fs-toning', grabbing());
    }

    function begin(e: PointerEvent): Drag | null {
        shift = aside(e.clientX);
        const [x, y] = [e.clientX + shift, e.clientY];
        const inside = figure.getBoundingClientRect();
        const on =
            x >= inside.left &&
            x <= inside.right &&
            y >= inside.top &&
            y <= inside.bottom;
        if (zooming())
            return way === 'box'
                ? { kind: 'box', x, y }
                : { kind: 'scrub', x, y, from: zoom ?? fitted };
        // the handle can hang off the picture
        const mark = markAt(x, y);
        if (mark && halved) {
            const at = pointOf(halved);
            return mark === 'point'
                ? { kind: mark, x, y, at, was: halved.diopterAt }
                : { kind: mark, x, y, at, was: halved.diopterWay };
        }
        // so can a mask's
        const grip = gripOf(x, y);
        if (grip) {
            const { handle, shape, at, other } = grip;
            if (other) hears.picked(other);
            const from = shareAt(x, y);
            const off = { x: at.x - from.x, y: at.y - from.y };
            return { kind: 'shape', x, y, handle, shape, off };
        }
        if (bending && on) return { kind: 'bend', x, y, from: frame };
        if (moving && on) return { kind: 'shot', x, y };
        // a crop's edge can be held from just outside the photo
        const side = framing ? sideAt(x, y) : null;
        const edge = side && (side.x || side.y);
        if (!on && !edge)
            return zoom !== null ? null : { kind: 'outside', x, y };
        if (levelling) return { kind: 'line', x, y };
        if (framing)
            return side ? { kind: 'crop', x, y, from: frame, side } : null;
        if (grabbing()) {
            const spot = spotAt(x, y, HANDFUL);
            return spot && { kind: 'grab', x, y, spot };
        }
        if (date && onDate(x, y)) {
            const at = under(x, y);
            const off = {
                x: date.left + date.width / 2 - at.x,
                y: date.top + date.height / 2 - at.y,
            };
            return { kind: 'date', x, y, off };
        }
        if (pinning && !borrowed) return { kind: 'pin', x, y };
        return { kind: 'look', x, y, middle };
    }

    /** how far apart the first two fingers are, and the middle of them */
    function spread(): { far: number; at: Point } | null {
        const [a, b] = fingers.values();
        return a && b
            ? {
                  far: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
                  at: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
              }
            : null;
    }

    /** zooms as two fingers part, and moves the photo along with them */
    function followPinch(): void {
        const now = spread();
        if (!pinch || !now) return;
        // about where they were, as the whole photo can't be moved until it's zoomed
        const { x, y } = pinch.at;
        const aim = (pinch.from * now.far) / pinch.far;
        zoomAt(x + aside(x), y, Math.abs(aim - 1) < CATCH ? 1 : aim);
        pinch.at = now.at;
        if (zoom === null) return;
        const step = view.scale * sharpness();
        middle = {
            x: middle.x - (now.at.x - x) * step,
            y: middle.y - (now.at.y - y) * step,
        };
        lay();
    }

    node.addEventListener('pointerdown', (e) => {
        if (tools.node.contains(e.target as Node)) return;
        const onDivider = divider.contains(e.target as Node);
        if (e.pointerType === 'touch' && !onDivider) {
            if (e.isPrimary) fingers.clear();
            fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (fingers.size > 1) {
                // a crop's drag carries on, as it can't be zoomed
                if (framing || pinch) return;
                end(e, false);
                const now = settling ? null : spread();
                if (!now) return;
                pinch = { ...now, from: zoom ?? fitted };
                node.setPointerCapture(e.pointerId);
                return;
            }
        }
        if (e.button !== 0 || !e.isPrimary || settling) return;
        tools.close();
        if (onDivider) return;
        drag = begin(e);
        moved = false;
        if (!drag) return;
        if (drag.kind === 'look' && e.pointerType === 'touch')
            resting = window.setTimeout(() => {
                if (moved || drag?.kind !== 'look') return;
                peeks = true;
                hears.peeked(true);
            }, REST);
        e.preventDefault();
        node.setPointerCapture(e.pointerId);
    });

    // a finger resting on the photo would open the browser's own menu
    node.addEventListener('contextmenu', (e) => {
        if (isFinger()) e.preventDefault();
    });

    node.addEventListener('pointermove', (e) => {
        if (fingers.has(e.pointerId))
            fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pinch) return followPinch();
        // the second finger while the first one crops
        if (peeks || (e.pointerType === 'touch' && !e.isPrimary)) return;
        const y = e.clientY;
        const x = e.clientX + (drag ? shift : aside(e.clientX));
        if (!drag) {
            finder.style.cursor = levelling
                ? 'crosshair'
                : bending
                  ? 'grab'
                  : moving
                    ? 'move'
                    : cursorOf(sideAt(x, y));
            before.style.cursor = framing ? finder.style.cursor : '';
            const mark = markAt(x, y);
            const dated = !mark && onDate(x, y);
            node.style.cursor = mark ? 'grab' : '';
            canvas.style.cursor = mark || dated ? 'grab' : gripCursor(x, y);
            return;
        }
        if ('x' in drag) {
            const slack = e.pointerType === 'touch' ? TAP : CLICK;
            if (Math.hypot(x - drag.x, y - drag.y) > slack) moved = true;
            if (!moved) return;
            clearTimeout(resting);
        }
        if (drag.kind === 'outside')
            drag = choose(drag.x, drag.y, x - drag.x, y - drag.y);
        // picture pixels to a css pixel
        const step = view.scale * sharpness();
        switch (drag.kind) {
            case 'look':
                if (zoom === null) return;
                middle = {
                    x: drag.middle.x - (x - drag.x) * step,
                    y: drag.middle.y - (y - drag.y) * step,
                };
                lay();
                return;
            case 'scrub': {
                const aim = drag.from * 2 ** ((x - drag.x) / SCRUB);
                zoomAt(drag.x, drag.y, Math.abs(aim - 1) < CATCH ? 1 : aim);
                return;
            }
            case 'box': {
                const all = node.getBoundingClientRect();
                box.hidden = false;
                box.style.left = `${Math.min(x, drag.x) - shift - all.left}px`;
                box.style.top = `${Math.min(y, drag.y) - all.top}px`;
                box.style.width = `${Math.abs(x - drag.x)}px`;
                box.style.height = `${Math.abs(y - drag.y)}px`;
                return;
            }
            case 'crop': {
                const dx = (x - drag.x) * step;
                const dy = (y - drag.y) * step;
                const { from, side } = drag;
                hears.frame(
                    side && (side.x || side.y)
                        ? pulled(size, from, side, dx, dy)
                        : slid(size, from, dx, dy),
                    false,
                );
                return;
            }
            case 'bend': {
                const { from } = drag;
                const { turn } = framed(size, from);
                const dx = (x - drag.x) * step;
                const dy = (y - drag.y) * step;
                const tip = tipped(
                    from.tip,
                    size,
                    turn[0] * dx + turn[2] * dy,
                    turn[1] * dx + turn[3] * dy,
                );
                hears.frame({ ...from, tip }, false);
                return;
            }
            case 'shot':
                hears.moved(across(drag, x, y), false);
                return;
            case 'pin':
                hears.pinned(shareAt(x, y), false);
                return;
            case 'line': {
                const box = finder.getBoundingClientRect();
                line.hidden = false;
                line.style.left = `${drag.x - box.left}px`;
                line.style.top = `${drag.y - box.top}px`;
                line.style.width = `${Math.hypot(x - drag.x, y - drag.y)}px`;
                line.style.rotate = `${degrees(Math.atan2(y - drag.y, x - drag.x))}deg`;
                return;
            }
            case 'shape': {
                const at = shareAt(x, y);
                const { shape, handle, off } = drag;
                const to = { x: at.x + off.x, y: at.y + off.y };
                hears.shaped(pulledTo(shape, size, handle, to), false);
                return;
            }
            case 'grab':
                hears.grabbed(drag.spot, drag.y - y, false);
                return;
            case 'date': {
                const at = under(x, y);
                const { off } = drag;
                hears.dated(
                    { x: at.x + off.x, y: at.y + off.y },
                    CLING * sharpness() * view.scale,
                );
                return;
            }
            case 'point':
                putPoint(
                    {
                        x: drag.at.x + (x - drag.x) * step,
                        y: drag.at.y + (y - drag.y) * step,
                    },
                    false,
                );
                return;
            case 'handle': {
                const at = under(x, y);
                aim(at.x - drag.at.x, at.y - drag.at.y);
                return;
            }
            case 'turn': {
                const now = angleAt(x, y);
                // the short way round, so passing the back doesn't jump
                drag.angle += ((now - drag.last + 540) % 360) - 180;
                drag.last = now;
                node.classList.add('fs-swinging');
                figure.style.transform = turnedBy(drag.angle);
                return;
            }
            case 'flip': {
                const at = drag.way === 'across' ? x : y;
                drag.gone = clamp(
                    ((at - drag.from) * drag.sign) / drag.length,
                    0,
                    1,
                );
                node.classList.add('fs-swinging');
                figure.style.transform = flippedBy(
                    drag.way,
                    drag.gone * 180 * drag.sign,
                );
            }
        }
    });

    function end(e: PointerEvent, dropped: boolean): void {
        const was = drag;
        const [x, y] = [e.clientX + shift, e.clientY];
        drag = null;
        syncTool();
        clearTimeout(resting);
        if (peeks) {
            peeks = false;
            hears.peeked(false);
            return;
        }
        if (!was) return;
        switch (was.kind) {
            case 'look':
            case 'box':
            case 'scrub': {
                box.hidden = true;
                if (!dropped) return;
                if (moved) {
                    if (was.kind === 'box')
                        zoomInto(under(was.x, was.y), under(x, y));
                    return;
                }
                const edge = figure.getBoundingClientRect();
                if (x < edge.left || x > edge.right) return;
                if (y < edge.top || y > edge.bottom) return;
                // fingers pinch to zoom, and tap by accident
                if (e.pointerType === 'touch') return;
                setClose(zoom === null, under(x, y));
                return;
            }
            case 'shot':
                if (moved)
                    hears.moved(dropped ? across(was, x, y) : null, true);
                return;
            case 'pin':
                if (moved) hears.pinned(dropped ? shareAt(x, y) : null, true);
                return;
            case 'bend':
            case 'crop':
                if (moved) hears.frame(dropped ? frame : was.from, true);
                return;
            case 'line': {
                line.hidden = true;
                const dx = x - was.x;
                const dy = y - was.y;
                if (dropped && Math.hypot(dx, dy) < SLIP) return;
                const slope = degrees(Math.atan2(dy, dx));
                // upright lines, like a doorway, count too
                hears.levelled(
                    dropped ? slope - Math.round(slope / 90) * 90 : null,
                );
                return;
            }
            case 'shape':
                if (moved) hears.shaped(dropped ? {} : was.shape, true);
                return;
            case 'grab':
                if (moved)
                    hears.grabbed(was.spot, dropped ? was.y - y : null, true);
                return;
            case 'date':
                if (moved) hears.dateDropped(dropped);
                return;
            case 'point':
                if (moved)
                    hears.halved(dropped ? {} : { diopterAt: was.was }, true);
                return;
            case 'handle':
                if (moved)
                    hears.halved(dropped ? {} : { diopterWay: was.was }, true);
                return;
            case 'turn':
                turn(dropped ? Math.round(was.angle / 90) : 0, was.angle);
                return;
            case 'flip':
                flip(
                    was.way,
                    was.gone * 180 * was.sign,
                    dropped && was.gone > 0.5 ? 180 * was.sign : 0,
                );
        }
    }
    const lift = (e: PointerEvent, dropped: boolean): void => {
        fingers.delete(e.pointerId);
        if (pinch) {
            // the finger that's left does nothing until it's lifted too
            if (fingers.size < 2) pinch = null;
        } else if (e.isPrimary) end(e, dropped);
    };
    node.addEventListener('pointerup', (e) => lift(e, true));
    node.addEventListener('pointercancel', (e) => lift(e, false));
    node.addEventListener(
        'wheel',
        (e) => {
            e.preventDefault();
            if (framing || settling || drag) return;
            // some browsers count in lines or pages
            const unit = [1, 33, 400][e.deltaMode] ?? 1;
            const far = e.deltaY * unit * (e.ctrlKey ? PINCH : 1);
            const times = 2 ** (-clamp(far, -200, 200) / DOUBLE);
            zoomAt(
                e.clientX + aside(e.clientX),
                e.clientY,
                (zoom ?? fitted) * times,
            );
        },
        { passive: false },
    );
    const borrow = (next: Tool | null): void => {
        borrowed = next;
        syncTool();
    };
    const lentBy = (e: KeyboardEvent): Tool | null =>
        e.key === ' '
            ? 'pan'
            : (({ z: 'zoom', g: 'grab' } as const)[e.key.toLowerCase()] ??
              null);
    // caught on the way down, before a button that was clicked last can take the space
    window.addEventListener(
        'keydown',
        (e) => {
            const lent = lentBy(e);
            if (!lent || e.ctrlKey || e.metaKey) return;
            if (lent === 'pan') {
                // someone using the keyboard to get about needs space to press things
                if (document.activeElement?.matches(':focus-visible')) return;
                e.preventDefault();
                e.stopPropagation();
            }
            if (!e.repeat) borrow(lent);
        },
        true,
    );
    window.addEventListener(
        'keyup',
        (e) => {
            if (!borrowed || lentBy(e) !== borrowed) return;
            if (borrowed === 'pan') {
                e.preventDefault();
                e.stopPropagation();
            }
            borrow(null);
        },
        true,
    );
    window.addEventListener('blur', () => borrow(null));

    const slideWith = (e: PointerEvent): void => {
        const { left, width } = figure.getBoundingClientRect();
        slideTo((e.clientX - left) / width);
    };
    divider.addEventListener('pointerdown', (e) => {
        if (e.button === 0) divider.setPointerCapture(e.pointerId);
    });
    divider.addEventListener('pointermove', (e) => {
        if (divider.hasPointerCapture(e.pointerId)) slideWith(e);
    });
    divider.addEventListener('keydown', (e) => {
        const by = { ArrowLeft: -0.05, ArrowRight: 0.05 }[e.key];
        if (!by) return;
        e.preventDefault();
        slideTo(covered + by);
    });
    syncTool();
    new ResizeObserver(lay).observe(node);

    return {
        node,
        canvas,
        show: (name, next, as) => {
            canvas.setAttribute('aria-label', name);
            size = next;
            frame = as;
            zoom = null;
            const picture = framed(size, frame);
            middle = { x: picture.width / 2, y: picture.height / 2 };
            note.textContent = '';
            lay();
        },
        resize: (next, as) => {
            size = next;
            frame = as;
            lay();
        },
        reframe: (next) => {
            frame = next;
            lay();
        },
        view: () => view,
        isClose: () => zoom !== null,
        zoom: () => zoom ?? fitted,
        place: (x, y) => onPhoto(x + aside(x), y),
        spot: (x, y, reach) => spotAt(x + aside(x), y, reach),
        toggleClose: () => {
            const picture = framed(size, frame);
            setClose(zoom === null, {
                x: picture.width / 2,
                y: picture.height / 2,
            });
        },
        setFraming: (on) => {
            framing = on;
            finder.hidden = !on;
            node.classList.toggle('fs-framing', on);
            tools.stow(on);
            syncTool();
            if (on && zoom !== null) setClose(false, middle);
            else lay();
        },
        setLevelling: (on) => {
            levelling = on;
            finder.classList.toggle('fs-levelling', on);
        },
        setBending: (on) => {
            bending = on;
            finder.classList.toggle('fs-bending', on);
            if (on) drawGrid();
        },
        setMoving: (on) => {
            moving = on;
        },
        outline: (layers, held) => {
            marked = held && { layers, held };
            const shape = shapeInHand();
            marks.hidden = !shape;
            if (!shape || !held) return;
            // a slider's every step comes through here
            const as = JSON.stringify([
                layers.map(({ id, hidden, shapes }) => [id, hidden, shapes]),
                held,
                size.width,
                size.height,
                frame,
                view,
                sharpness(),
            ]);
            if (as === outlined) return;
            outlined = as;
            const { solid: rim, dashed: faint, closed } = linesOf(shape, size);
            const drawn = (points: Point[]): string =>
                points
                    .map((at, i) => {
                        const { x, y } = onFigure(at);
                        return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
                    })
                    .join('') + (closed && points.length ? 'Z' : '');
            for (const path of [shadow, solid])
                path.setAttribute('d', drawn(rim));
            dashed.setAttribute('d', drawn(faint));
            marks.classList.toggle('fs-cuts', shape.cut);
            const knob = (at: Point, name: string): HTMLElement => {
                const node = el('i', name);
                const { x, y } = onFigure(at);
                node.style.left = `${x}px`;
                node.style.top = `${y}px`;
                return node;
            };
            knobs.replaceChildren(
                ...middles()
                    .filter(({ id, at }) => id !== held.id || at !== held.at)
                    .map((o) =>
                        knob(
                            o.middle,
                            `fs-others${o.id === held.id ? '' : ' fs-far'}${o.shape.cut ? ' fs-cut' : ''}`,
                        ),
                    ),
                ...handlesOf(shape, size).map(([handle, at]) =>
                    knob(at, handle === 'middle' ? 'fs-middle' : ''),
                ),
            );
        },
        lies: (kind, x, y) => {
            const edge = canvas.getBoundingClientRect();
            const on =
                x >= edge.left &&
                x <= edge.right &&
                y >= edge.top &&
                y <= edge.bottom;
            return on ? liesAt(kind, x, y) : null;
        },
        middling: (kind) => {
            const edge = canvas.getBoundingClientRect();
            // a linear is mostly for skies
            const down = kind === 'linear' ? 0.3 : 0.5;
            return liesAt(
                kind,
                edge.left + edge.width / 2,
                edge.top + edge.height * down,
            );
        },
        halve: (look) => {
            halved = look;
            halves.hidden = !look;
            if (!look) return;
            const on = pointOf(look);
            const step = view.scale * sharpness();
            const [x, y] = [(on.x - view.x) / step, (on.y - view.y) / step];
            // a closer view may not reach it
            if (
                zoom !== null &&
                (x < 0 ||
                    y < 0 ||
                    x * sharpness() > view.width ||
                    y * sharpness() > view.height)
            ) {
                halves.hidden = true;
                return;
            }
            const [dx, dy] = lieOf(look.diopterWay, size, frame);
            halves.style.left = `${x}px`;
            halves.style.top = `${y}px`;
            halves.style.width = `${STEM}px`;
            halves.style.rotate = `${degrees(Math.atan2(dy, dx))}deg`;
        },
        pin: (at) => {
            pinning = at !== null;
            tack.hidden = !at;
            if (!at) return;
            const on = onPicture(at.x * size.width, at.y * size.height);
            const step = view.scale * sharpness();
            const [x, y] = [(on.x - view.x) / step, (on.y - view.y) / step];
            // a closer view may not reach it
            tack.hidden =
                zoom !== null &&
                (x < 0 ||
                    y < 0 ||
                    x * sharpness() > view.width ||
                    y * sharpness() > view.height);
            tack.style.left = `${x}px`;
            tack.style.top = `${y}px`;
        },
        date: (at) => {
            date = at;
        },
        setComparing: (next) => {
            if (comparing === next) return;
            comparing = next;
            tools.compare(next);
            before.hidden = !isPaired();
            divider.hidden = next !== 'slide';
            node.classList.toggle('fs-beside', next === 'beside');
            node.classList.toggle('fs-sliding', next === 'slide');
            if (next === 'slide') slideTo(0.5);
            lay();
        },
        before: () => (isPaired() ? before : null),
        turn: (quarters) => turn(quarters),
        flip: (way) => flip(way),
        say: (text, stays) => {
            note.textContent = text;
            clearTimeout(hush);
            if (stays) return;
            hush = window.setTimeout(() => (note.textContent = ''), 6000);
        },
    };
}
