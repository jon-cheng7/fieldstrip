// The camera, at the foot of the photo. It comes apart when you point at it, and each part opens a menu; it folds
// up whenever you turn to something else, and the menu stays. On phones it turns into the tray instead

import { button, el, pen } from './dom.ts';
import { FINISHES, type FinishName } from './finish.ts';
import type { Look } from './look.ts';
import { BANDS, ORDER, type PartName, type Vec } from './model.ts';
import { toneColour } from './preview.ts';
import { drawCamera, type Drawn } from './raster.ts';
import { narrow } from './touch.ts';

/** css pixels to each of the camera's own */
const CHUNK = 2;
const OPENING = 550;
/** on phones it comes apart and then becomes the menu, each in this long */
const STAGE = 420;
/** how much bigger the menu's icons start, to match the camera's parts */
const GROWN = 2;
/** how long the pointer rests on the folded camera, or is gone from the open one, before it moves, in ms */
const RESTS = 60;
const LEAVES = 200;
/** longer when it was the camera that moved, not the pointer */
const LINGERS = 2500;
/** a hand this still, in css pixels, hasn't moved */
const STILL = 6;
const LABEL_GAP = 82;
/** an icon's size, in css pixels; small, so it's drawn finer than the camera */
const ICON = { width: 46, height: 40 };
const TURN = { yaw: 1.05, tilt: 0.16 };

const LABELS: [PartName, string][] = [
    ['filter', 'Filter'],
    ['lens', 'Lens'],
    ['shutter', 'Shutter'],
    ['body', 'Body'],
    ['film', 'Film'],
];

export interface Camera {
    node: HTMLElement;
    /** the parts again, small, for the top of the menu, or the foot of the tray */
    icons: HTMLElement;
    close(): void;
    /** holds its menu this far open, 0-1, until it's let go */
    pull(openness: number): void;
    letGo(shut: boolean): void;
    sync(look: Look): void;
    wear(finish: FinishName): void;
}

const clamp = (v: number, low: number, high: number): number =>
    Math.min(high, Math.max(low, v));
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const ease = (t: number): number =>
    t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
/** `ease` backwards */
const uneased = (v: number): number =>
    v < 0.5 ? Math.cbrt(v / 4) : 1 - Math.cbrt(2 - 2 * v) / 2;

/**
 * `onHold` hears which part is in hand, or null once the camera shuts.
 * `onMove` hears how open its menu is, 0-1, on every frame that changes it
 */
export function buildCamera(
    onHold: (part: PartName | null) => void,
    onMove: (openness: number) => void,
): Camera {
    const canvas = el('canvas', 'fs-camera');
    const ctx = pen(canvas);
    const opener = button('', () => hold(held), 'fs-opener');
    opener.setAttribute('aria-label', 'Open the camera');
    opener.setAttribute('aria-expanded', 'false');
    const tags = LABELS.map(([part, text]) => ({
        part,
        node: button(text, () => hold(part), 'fs-tag'),
    }));
    const tagRow = el('div', 'fs-tags', ...tags.map((tag) => tag.node));
    const icons = LABELS.map(([part, text]) => {
        const picture = el('canvas');
        picture.width = ICON.width;
        picture.height = ICON.height;
        // swaps the menu and leaves the camera folded
        const key = button('', () => pick(part), 'fs-part');
        key.append(picture, text);
        return { part, node: key, picture, ctx: pen(picture) };
    });
    const iconRow = el('div', 'fs-parts', ...icons.map((i) => i.node));
    iconRow.setAttribute('role', 'group');
    iconRow.setAttribute('aria-label', 'Parts of the camera');
    const node = el('section', 'fs-dock', canvas, tagRow, opener);
    node.setAttribute('aria-label', 'Camera');

    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    /** its menu is out */
    let open = false;
    /** it's the thing you're using now, so it's apart */
    let minded = false;
    let waiting = 0;
    /** opening the menu slid the camera out from under the pointer */
    let slipped = false;
    let slippedAt = { x: 0, y: 0 };
    /** just folded by hand, so the pointer still over it doesn't count until it has left */
    let dismissed = false;
    let held: PartName = 'filter';
    /** 0-1, even over time; easing comes after */
    let opened = 0;
    /** a hand is on the menu's grip */
    let pulled = false;
    let apart = 0;
    const lifts = ORDER.map(() => 0);
    const turn = { ...TURN };
    let bands: Vec[] = [];
    let finish = FINISHES.khaki;
    let drawn: Drawn | null = null;
    let due = 0;
    let last = 0;

    const wake = (): void => {
        if (due) return;
        last = performance.now();
        due = requestAnimationFrame(frame);
    };

    function frame(now: number): void {
        due = 0;
        const gone = Math.max(0, Math.min(50, now - last));
        last = now;
        const before = opened;
        const phone = narrow.matches;
        const ready = !phone || apart === 1;
        const goal = pulled ? opened : open && ready ? 1 : 0;
        const stride = calm.matches ? 1 : gone / (phone ? STAGE : OPENING);
        opened = clamp(goal, opened - stride, opened + stride);
        const spread = (phone ? open || opened > 0 : minded) ? 1 : 0;
        const beforeApart = apart;
        apart = clamp(spread, apart - stride, apart + stride);
        let moving =
            opened !== goal ||
            apart !== spread ||
            (phone && !pulled && open !== opened > 0);

        const settle = calm.matches ? 1 : 1 - Math.exp(-gone / 70);
        const near = (from: number, to: number): number => {
            if (Math.abs(to - from) < 0.003) return to;
            moving = true;
            return from + (to - from) * settle;
        };
        ORDER.forEach((part, i) => {
            const up = minded && open && part === held && part !== 'body';
            lifts[i] = near(lifts[i]!, up ? 0.22 : 0);
        });
        if (!minded) {
            turn.yaw = near(turn.yaw, TURN.yaw);
            turn.tilt = near(turn.tilt, TURN.tilt);
        }

        if (opened !== before) {
            onMove(ease(opened));
            if (opened === 1 && slipped) mindSoon(false, LINGERS);
        }
        if (apart !== beforeApart)
            node.style.setProperty('--fs-apart', ease(apart).toFixed(4));
        if (opened !== before || apart !== beforeApart) land();
        draw();
        if (moving) due = requestAnimationFrame(frame);
    }

    /** on phones, the camera's parts shrink into the tray's icons as it rises */
    function land(): void {
        const phone = narrow.matches;
        const up = phone ? ease(opened) : 1;
        // the icons take over from the camera as they set off
        const swap = phone ? clamp(up * 6, 0, 1) : 0;
        node.style.opacity = swap ? String(1 - swap) : '';
        opener.inert = minded || (phone && (open || opened > 0));
        const flying = up > 0 && up < 1;
        iconRow.classList.toggle('fs-flying', flying);
        iconRow.style.setProperty('--fs-up', flying ? up.toFixed(3) : '1');
        const tall = iconRow.offsetHeight;
        /** how much of the tray is still to come */
        const below =
            (1 - up) *
            (iconRow.closest<HTMLElement>('.fs-panel')?.offsetHeight ?? 0);
        for (const { part, node: key, picture } of icons) {
            const pin = drawn?.pins.get(part);
            if (!flying || !pin) {
                picture.style.transform = '';
                picture.style.opacity = '';
                continue;
            }
            const x =
                node.offsetLeft +
                pin[0] * CHUNK -
                key.offsetLeft -
                key.offsetWidth / 2;
            // both from the foot of the screen, up
            const home = tall - picture.offsetTop - picture.offsetHeight / 2;
            const away = mix(canvas.offsetHeight / 2, home, up);
            const y = home - away - below;
            const size = mix(GROWN, 1, up);
            picture.style.transform = `translate(${x * (1 - up)}px, ${y}px) scale(${size})`;
            picture.style.opacity = String(swap);
        }
    }

    function draw(): void {
        if (node.style.opacity === '0') return;
        const width = Math.floor(canvas.clientWidth / CHUNK);
        const height = Math.floor(canvas.clientHeight / CHUNK);
        if (!width || !height) return;
        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;

        const t = ease(apart);
        const corner = {
            wide: opener.offsetWidth / CHUNK,
            high: opener.offsetHeight / CHUNK,
        };
        // room for the labels above it, which phones do without
        const head = narrow.matches ? 8 : 26;
        const foot = narrow.matches ? 8 : 6;
        drawn = drawCamera(
            width,
            height,
            {
                apart: t,
                yaw: mix(turn.yaw - 0.45, turn.yaw, t),
                tilt: mix(turn.tilt + 0.14, turn.tilt, t),
                x: mix(
                    opener.offsetLeft / CHUNK + corner.wide / 2,
                    width / 2,
                    t,
                ),
                y: mix(height - corner.high / 2, (head + height - foot) / 2, t),
                wide: mix(corner.wide - 6, width - 24, t),
                high: mix(corner.high - 6, height - head - foot, t),
            },
            lifts,
            minded && open ? held : null,
            bands,
            finish,
        );
        ctx.putImageData(drawn.image, 0, 0);
        // labels run left to right, and nudge along rather than overlap
        let clear = -Infinity;
        for (const { part, node: tag } of tags) {
            const [x, y] = drawn.pins.get(part)!;
            const at = Math.max(clear, Math.round(x * CHUNK));
            clear = at + LABEL_GAP;
            tag.style.setProperty('--fs-x', `${at}px`);
            tag.style.setProperty('--fs-y', `${Math.round(y * CHUNK)}px`);
            tag.style.setProperty(
                '--fs-lean',
                `${Math.round(x * CHUNK) - at}px`,
            );
        }
    }

    function drawIcons(): void {
        const { width, height } = ICON;
        const pose = {
            apart: 0,
            yaw: 0.72,
            tilt: 0.2,
            x: width / 2,
            y: height / 2,
            wide: width - 2,
            high: height - 2,
        };
        const level = ORDER.map(() => 0);
        for (const { part, ctx: small } of icons)
            small.putImageData(
                drawCamera(
                    width,
                    height,
                    pose,
                    level,
                    null,
                    bands,
                    finish,
                    part,
                ).image,
                0,
                0,
            );
    }

    /** puts a part in hand, and shows its menu */
    function pick(part: PartName): void {
        held = part;
        show();
        onHold(part);
        wake();
    }

    function hold(part: PartName): void {
        const opening = !minded;
        const focused = opener.matches(':focus-visible');
        clearTimeout(waiting);
        open = true;
        minded = !narrow.matches;
        slipped = false;
        pick(part);
        if (opening && focused)
            tags.find((tag) => tag.part === part)?.node.focus();
        wake();
    }

    function close(): void {
        dismissed = true;
        if (!open) {
            mind(false);
            return;
        }
        clearTimeout(waiting);
        open = minded = false;
        show();
        onHold(null);
        opener.focus({ preventScroll: true });
        wake();
    }

    /** comes apart for you, or folds away and leaves its menu */
    function mind(on: boolean): void {
        clearTimeout(waiting);
        // on phones it only comes apart on its way to being the menu
        if (minded === on || (on && narrow.matches)) return;
        minded = on;
        show();
        wake();
    }

    function mindSoon(on: boolean, wait = on ? RESTS : LEAVES): void {
        clearTimeout(waiting);
        waiting = window.setTimeout(() => mind(on), wait);
    }

    function show(): void {
        node.classList.toggle('fs-open', minded);
        land();
        opener.setAttribute('aria-expanded', String(minded));
        tagRow.inert = !minded;
        for (const tag of [...tags, ...icons])
            tag.node.setAttribute(
                'aria-pressed',
                String(open && tag.part === held),
            );
    }

    for (const [name, on] of [
        ['pointerenter', true],
        ['pointerleave', false],
    ] as const)
        opener.addEventListener(name, (e) => {
            if (!on) dismissed = false;
            if (e.pointerType !== 'mouse' || dismissed) return;
            if (minded) return;
            if (on) mindSoon(true);
            else clearTimeout(waiting);
        });
    // only once it rests there, so passing over it doesn't set it off
    opener.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'mouse' && !minded && !dismissed) mindSoon(true);
    });
    node.addEventListener('pointerenter', () => {
        slipped = dismissed = false;
        if (minded) clearTimeout(waiting);
    });
    node.addEventListener('pointerleave', (e) => {
        dismissed = false;
        if (!minded || grab || e.pointerType !== 'mouse') return;
        if (open && opened < 1) {
            slipped = true;
            slippedAt = { x: e.clientX, y: e.clientY };
        } else mindSoon(false);
    });
    // once the hand itself moves away, there's no need to linger
    window.addEventListener('pointermove', (e) => {
        if (!slipped || !minded || node.contains(e.target as Node)) return;
        const { x, y } = slippedAt;
        if (Math.hypot(e.clientX - x, e.clientY - y) <= STILL) return;
        slipped = false;
        mindSoon(false);
    });
    // using anything else folds it at once
    const elsewhere = (e: Event): void => {
        if (minded && !node.contains(e.target as Node)) mind(false);
    };
    window.addEventListener('pointerdown', elsewhere);
    window.addEventListener('wheel', elsewhere, { passive: true });
    window.addEventListener('focusin', elsewhere);

    // click a part to hold it, drag to turn the whole thing
    let grab: { x: number; y: number; yaw: number; tilt: number } | null = null;
    let dragged = false;
    const under = (e: PointerEvent): PartName | null =>
        drawn?.partAt(e.offsetX / CHUNK, e.offsetY / CHUNK) ?? null;
    canvas.addEventListener('pointerdown', (e) => {
        if (!minded || e.button !== 0) return;
        grab = { x: e.clientX, y: e.clientY, ...turn };
        dragged = false;
        canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
        if (!grab) {
            canvas.style.cursor = under(e) ? 'pointer' : 'grab';
            return;
        }
        const across = e.clientX - grab.x;
        const down = e.clientY - grab.y;
        if (Math.hypot(across, down) > 5) dragged = true;
        if (!dragged) return;
        canvas.style.cursor = 'grabbing';
        turn.yaw = clamp(grab.yaw + across / 260, 0.8, 1.4);
        turn.tilt = clamp(grab.tilt + down / 260, 0.02, 0.45);
        wake();
    });
    canvas.addEventListener('pointerup', (e) => {
        if (!grab) return;
        const part = dragged ? null : under(e);
        const box = canvas.getBoundingClientRect();
        const outside =
            e.clientX < box.left ||
            e.clientX > box.right ||
            e.clientY < box.top;
        grab = null;
        if (part) hold(part);
        // a click beside it puts it away, and a drag may end somewhere else
        else if (!dragged && apart < 1) hold(held);
        else if (!dragged) {
            dismissed = true;
            mind(false);
        } else if (outside) mindSoon(false);
    });
    canvas.addEventListener('pointercancel', () => (grab = null));

    new ResizeObserver(() => {
        if (!due) draw();
    }).observe(node);
    show();
    narrow.addEventListener('change', () => {
        minded = open && !narrow.matches;
        show();
        wake();
    });

    return {
        node,
        icons: iconRow,
        close,
        pull: (openness) => {
            pulled = true;
            opened = uneased(openness);
            onMove(openness);
            if (narrow.matches) land();
            wake();
        },
        letGo: (shut) => {
            pulled = false;
            if (shut) close();
            wake();
        },
        wear: (name) => {
            finish = FINISHES[name];
            drawIcons();
            wake();
        },
        sync: (look) => {
            bands = Array.from({ length: BANDS }, (_, i) => {
                const rgb = toneColour(look, i / (BANDS - 1)).match(/\d+/g);
                return (rgb ?? [0, 0, 0]).map(Number) as Vec;
            });
            drawIcons();
            wake();
        },
    };
}
