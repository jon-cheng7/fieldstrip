// What phones and fingers need: more room, double taps, hints without hovering, and the screen's real height

/** a finger is the main way to point here, as on a phone or a tablet */
export const isFinger = (): boolean => matchMedia('(pointer: coarse)').matches;

/** a phone, or a window as narrow as one, where the menu is a tray at the bottom */
export const narrow = matchMedia('(max-width: 760px)');

/** a phone, either way up */
export const phone = matchMedia(
    '(pointer: coarse) and (max-width: 760px), (pointer: coarse) and (max-height: 500px)',
);

/** opened from the home screen, with none of the browser round it */
const installed = matchMedia(
    '(display-mode: standalone), (display-mode: fullscreen)',
);

/** iPhones and iPads, which call themselves Macs */
export const isApple = (): boolean =>
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/**
 * Keeps the page as tall as what can really be seen. Safari's own units can
 * come out too tall, which hides the foot of the page behind its address bar
 */
export function fitScreen(app: HTMLElement): void {
    const seen = window.visualViewport;
    if (!seen) return;
    const fit = (): void => {
        // nothing covers the page there, and the browser's own height keeps up by itself
        if (installed.matches) {
            app.style.removeProperty('--fs-screen');
            return;
        }
        // the keyboard takes room too, but only for a moment
        if (document.activeElement?.matches('.fs-rename')) return;
        const tall = Math.floor(
            Math.min(window.innerHeight, seen.height * seen.scale),
        );
        app.style.setProperty('--fs-screen', `min(100dvh, ${tall}px)`);
        // the keyboard can leave the page pushed up
        if (seen.scale === 1 && window.scrollY) window.scrollTo(0, 0);
    };
    seen.addEventListener('resize', fit);
    window.addEventListener('resize', fit);
    window.addEventListener('pageshow', fit);
    installed.addEventListener('change', fit);
    // once the keyboard has gone
    window.addEventListener('focusout', () => setTimeout(fit, 300));
    fit();
}

/** two taps closer than this are one double tap, in ms and css pixels */
const TWICE = 350;
const NEARBY = 24;
/** further than this is a drag */
const STILL = 10;

/** how far a press can stray and still be one, in css pixels: fingers wobble more than a mouse */
export const slack = (e: PointerEvent): number =>
    e.pointerType === 'touch' ? STILL : 5;

/** hears a double-click, or a double tap, which some phones don't count as one */
export function onDouble(node: HTMLElement, run: () => void): void {
    let down = { x: 0, y: 0 };
    let last = { at: -Infinity, x: 0, y: 0 };
    let ran = -Infinity;
    node.addEventListener('dblclick', (e) => {
        if (e.timeStamp - ran > TWICE * 2) run();
    });
    node.addEventListener('pointerdown', (e) => {
        down = { x: e.clientX, y: e.clientY };
    });
    node.addEventListener('pointerup', (e) => {
        if (e.pointerType !== 'touch') return;
        const { clientX: x, clientY: y, timeStamp: at } = e;
        const isTap = Math.hypot(x - down.x, y - down.y) <= STILL;
        const isSecond =
            isTap &&
            at - last.at < TWICE &&
            Math.hypot(x - last.x, y - last.y) < NEARBY;
        last = { at: isTap && !isSecond ? at : -Infinity, x, y };
        if (!isSecond) return;
        ran = at;
        // once the tap itself has been dealt with
        setTimeout(run);
    });
}

/** how long a finger rests on something to ask what it is, in ms */
const ASK = 700;

/** says what a control is for when a finger rests on it, without pressing it */
export function hintByTouch(say: (text: string) => void): void {
    let waiting = 0;
    let from = { x: 0, y: 0 };
    /** it was only asked about, so its click doesn't count */
    let asked = false;
    window.addEventListener(
        'pointerdown',
        (e) => {
            clearTimeout(waiting);
            asked = false;
            if (e.pointerType !== 'touch' || !e.isPrimary) return;
            const node = (e.target as Element).closest<HTMLElement>(
                '[title], .fs-bar .fs-btn[aria-label]',
            );
            const text = node?.title || node?.getAttribute('aria-label');
            if (!text) return;
            from = { x: e.clientX, y: e.clientY };
            waiting = window.setTimeout(() => {
                asked = true;
                say(text.replace('click', 'tap').replace('Click', 'Tap'));
            }, ASK);
        },
        true,
    );
    window.addEventListener(
        'pointermove',
        (e) => {
            if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > STILL)
                clearTimeout(waiting);
        },
        true,
    );
    for (const name of ['pointerup', 'pointercancel'] as const)
        window.addEventListener(name, () => clearTimeout(waiting), true);
    window.addEventListener(
        'click',
        (e) => {
            if (!asked) return;
            asked = false;
            e.preventDefault();
            e.stopPropagation();
        },
        true,
    );
}
