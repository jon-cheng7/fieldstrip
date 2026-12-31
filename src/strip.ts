// The styles and your own saved looks: your photo in every one, side by side

import { button, el, pen } from './dom.ts';
import { framed, type Frame } from './frame.ts';
import { GRADE } from './grade.ts';
import { START, type Look } from './look.ts';
import type { Photo } from './photo.ts';
import { paint } from './preview.ts';
import {
    alike,
    freshName,
    keepSaved,
    onSaved,
    readSaved,
    wornOf,
    type Saved,
} from './saved.ts';
import { splitUp } from './split.ts';
import { streaked } from './streak.ts';
import { STYLES } from './styles.ts';
import { isFinger } from './touch.ts';

/** a thumbnail's long side */
const LONG = 160;
/** how long a thumbnail takes to melt into its new self, and the rest between one and the next, in ms */
const MELT = 280;
/** how finely a thumbnail streaks, as there are many to do */
const STEPS = 16;
const REST = 8;

/** the settings a thumbnail shows; the rest leave it as it was */
const seen = (look: Look, frame: Frame): string =>
    JSON.stringify([
        look.exposure,
        look.midtones,
        look.contrast,
        look.clarity,
        look.dehaze,
        look.highlights,
        look.shadows,
        look.warmth,
        look.tint,
        look.saturation,
        look.swatches,
        look.split,
        look.splitWay,
        look.splitKind,
        look.streak,
        look.way,
        look.layers,
        look.subject,
        look.subjectOnly,
        look.heat,
        look.reach,
        look.hot,
        look.cold,
        look.turn,
        look.rim,
        look.toned,
        ...GRADE.map((dial) => look[dial]),
        frame,
    ]);

export interface Strip {
    node: HTMLElement;
    sync(look: Look): void;
    /** whether it's on show; the thumbnails wait until it is */
    show(on: boolean): void;
    draw(photo: Photo, look: Look, frame: Frame): void;
    /** the photo as it stands, small, for the Recent list */
    picture(photo: Photo, look: Look, frame: Frame): string;
}

export interface StripHears {
    pick(style: string): void;
    wear(saved: Saved): void;
    /** the look as it is this moment */
    now(): Look;
    /** the browser won't keep a saved look */
    refused(): void;
}

/** a thumbnail with a name under it */
function buildCard(name: string, onClick: () => void) {
    const canvas = el('canvas');
    const was = el('canvas', 'fs-was');
    const label = el('span', '', name);
    const node = button('', onClick, 'fs-card');
    node.append(canvas, was, label);
    return {
        node,
        label,
        canvas,
        ctx: pen(canvas),
        /** the thumbnail before this one, on top while it fades */
        was,
        wasCtx: pen(was),
        /** what it was last drawn from */
        photo: null as Photo | null,
        as: '',
    };
}
type Card = ReturnType<typeof buildCard>;

export function buildStrip(hears: StripHears): Strip {
    const cards = STYLES.map((style) => ({
        id: style.id,
        ...buildCard(style.name, () => hears.pick(style.id)),
    }));
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    let mine = readSaved().map(savedCard);
    let shown = false;
    /** the next thumbnail to draw */
    let next = 0;
    let last: { photo: Photo; look: Look; frame: Frame } | null = null;

    const save = button('', saveNow, 'fs-card fs-fresh');
    save.append(el('i', '', '+'), el('span', '', 'Save look'));
    const node = el('nav', 'fs-cards');
    node.setAttribute('aria-label', 'Styles');
    lay();

    function lay(): void {
        node.replaceChildren(
            ...cards.map((card) => card.node),
            ...mine.map((card) => card.box),
            save,
        );
    }

    function savedCard(saved: Saved) {
        const card = buildCard(saved.name, () => {
            const isWorn = card.node.getAttribute('aria-pressed') === 'true';
            if (isWorn && isFinger()) rename();
            else hears.wear(saved);
        });
        card.node.title = isFinger()
            ? 'Tap again to rename'
            : 'Double-click to rename';
        const forget = button('×', () => {
            if (!forget.classList.contains('fs-sure')) return ask(true);
            mine = mine.filter((other) => other.saved !== saved);
            keep();
            lay();
            sync(hears.now());
        });
        forget.className = 'fs-forget';
        // a second press deletes it, as there's no way back
        const ask = (sure: boolean): void => {
            forget.classList.toggle('fs-sure', sure);
            forget.textContent = sure ? 'Delete?' : '×';
            forget.setAttribute(
                'aria-label',
                `Delete ${saved.name}${sure ? '? Press again' : ''}`,
            );
        };
        ask(false);
        const box = el('div', 'fs-saved', card.node, forget);
        box.addEventListener('pointerleave', () => ask(false));
        forget.addEventListener('blur', () => ask(false));

        function rename(): void {
            if (box.querySelector('.fs-rename')) return;
            const field = el('input', 'fs-rename');
            field.value = saved.name;
            field.maxLength = 24;
            field.setAttribute('aria-label', 'Name');
            let open = true;
            const close = (kept: boolean): void => {
                if (!open) return;
                open = false;
                const name = field.value.trim();
                field.remove();
                if (!kept || !name || name === saved.name) return;
                saved.name = name;
                card.label.textContent = name;
                ask(false);
                keep();
            };
            field.addEventListener('keydown', (e) => {
                // undo and Escape are the field's own while it's open
                e.stopPropagation();
                if (e.key !== 'Enter' && e.key !== 'Escape') return;
                close(e.key === 'Enter');
                card.node.focus();
            });
            field.addEventListener('blur', () => close(true));
            box.append(field);
            field.select();
        }
        card.node.addEventListener('dblclick', rename);
        return { ...card, saved, box, rename };
    }

    function keep(): void {
        if (!keepSaved(mine.map((card) => card.saved))) hears.refused();
    }

    function saveNow(): void {
        const look = hears.now();
        const all = mine.map((card) => card.saved);
        const card = savedCard({ name: freshName(all), look: wornOf(look) });
        mine.push(card);
        keep();
        lay();
        sync(look);
        refresh();
        card.rename();
    }

    onSaved(() => {
        mine = readSaved().map(savedCard);
        lay();
        sync(hears.now());
        refresh();
    });

    function sync(look: Look): void {
        for (const card of cards)
            card.node.setAttribute(
                'aria-pressed',
                String(card.id === look.style),
            );
        for (const card of mine)
            card.node.setAttribute(
                'aria-pressed',
                String(alike(card.saved.look, look)),
            );
        // nothing to save yet, or it's saved already
        save.disabled =
            alike(START, look) ||
            mine.some((card) => alike(card.saved.look, look));
    }

    /** a thumbnail with its colours done, streaked and split as a look asks */
    function moved(
        image: ImageData,
        photo: Photo,
        look: Look,
        frame: Frame,
    ): ImageData {
        const { width, height, from, turn } = framed(photo, frame);
        const shrunk = photo.thumb.width / photo.width;
        const [a, b, c, d] = turn;
        const side = Math.max(width, height) * shrunk;
        return splitUp(
            streaked(image, look, photo, turn, side, STEPS),
            look,
            photo,
            turn,
            side,
            [
                (from[0] + (a * width + c * height) / 2) * shrunk,
                (from[1] + (b * width + d * height) / 2) * shrunk,
            ],
        );
    }

    /** draws a thumbnail of the photo as it's framed */
    function trimmed(
        canvas: HTMLCanvasElement,
        ctx: CanvasRenderingContext2D,
        image: ImageData,
        photo: Photo,
        frame: Frame,
    ): void {
        const { width, height, from, turn } = framed(photo, frame);
        const small = LONG / Math.max(width, height);
        const shrunk = photo.thumb.width / photo.width;
        const [a, b, c, d] = turn;
        const flat = el('canvas');
        flat.width = image.width;
        flat.height = image.height;
        pen(flat).putImageData(image, 0, 0);
        canvas.width = Math.max(1, Math.round(width * small));
        canvas.height = Math.max(1, Math.round(height * small));
        // the framing run backwards, from photo to picture
        ctx.setTransform(
            (a * small) / shrunk,
            (c * small) / shrunk,
            (b * small) / shrunk,
            (d * small) / shrunk,
            -(a * from[0] + b * from[1]) * small,
            -(c * from[0] + d * from[1]) * small,
        );
        ctx.drawImage(flat, 0, 0);
    }

    function put(
        card: Card,
        image: ImageData,
        photo: Photo,
        frame: Frame,
        melts: boolean,
    ): void {
        if (melts) {
            card.was.width = card.canvas.width;
            card.was.height = card.canvas.height;
            card.wasCtx.drawImage(card.canvas, 0, 0);
            for (const old of card.was.getAnimations()) old.cancel();
            card.was.animate([{ opacity: 1 }, { opacity: 0 }], {
                duration: MELT,
                easing: 'ease-out',
                fill: 'backwards',
            });
        }
        trimmed(card.canvas, card.ctx, image, photo, frame);
    }

    /** draws whichever thumbnails are out of date, one at a time so nothing else has to wait */
    function refresh(): void {
        clearTimeout(next);
        if (!last || !shown) return;
        const { photo, look, frame } = last;
        const as = seen(look, frame);
        // a saved look only changes with the photo, its framing and its layers
        const { layers, subject, subjectOnly } = look;
        const asMine = JSON.stringify([layers, subject, subjectOnly, frame]);
        const isOld = (card: Card, now: string): boolean =>
            card.photo !== photo || card.as !== now;
        const step = (): void => {
            const card = cards.find((c) => isOld(c, as));
            const own = card ? null : mine.find((c) => isOld(c, asMine));
            const old = card ?? own;
            if (!old) return;
            const worn = own
                ? { ...look, ...own.saved.look }
                : { ...look, style: card!.id, shift: 0, strength: 100 };
            const { image } = paint(
                photo.thumb,
                photo.levels,
                worn,
                photo.stage,
            );
            const melts = !own && old.photo !== null && !calm.matches;
            put(old, moved(image, photo, worn, frame), photo, frame, melts);
            old.photo = photo;
            old.as = own ? asMine : as;
            next = window.setTimeout(step, REST);
        };
        step();
    }

    return {
        node,
        sync,
        picture: (photo, look, frame) => {
            const { image } = paint(
                photo.thumb,
                photo.levels,
                look,
                photo.stage,
            );
            const canvas = el('canvas');
            trimmed(
                canvas,
                pen(canvas),
                moved(image, photo, look, frame),
                photo,
                frame,
            );
            return canvas.toDataURL('image/jpeg', 0.8);
        },
        show: (on) => {
            shown = on;
            refresh();
        },
        draw: (photo, look, frame) => {
            last = { photo, look, frame };
            refresh();
        },
    };
}
