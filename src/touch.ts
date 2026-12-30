// What fingers need that a mouse doesn't: more room, double taps, and hints without hovering

/** a finger is the main way to point here, as on a phone or a tablet */
export const isFinger = (): boolean => matchMedia('(pointer: coarse)').matches;

/** a phone, either way up */
export const phone = matchMedia(
    '(pointer: coarse) and (max-width: 760px), (pointer: coarse) and (max-height: 500px)',
);

/** iPhones and iPads, which call themselves Macs */
export const isApple = (): boolean =>
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** two taps closer than this are one double tap, in ms and css pixels */
const TWICE = 350;
const NEARBY = 24;
/** further than this is a drag */
const STILL = 10;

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
const ASK = 500;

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
