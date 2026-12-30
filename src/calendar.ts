// The calendar: the little screen on a date camera's back. Drag the big numbers, or press a day

import { button, el } from './dom.ts';
import { BARS, LIT } from './letters.ts';
import { MONTHS } from './stamp.ts';
import { daysIn, isSame, type Day } from './taken.ts';

export interface Calendar {
    node: HTMLElement;
    /** `own` is the photo's, which is marked; with no day it's turned to this month */
    show(day: Day | null, own: Day | null): void;
}

type Part = keyof Day;

const SVG = 'http://www.w3.org/2000/svg';
/** how far to drag a number for each step, in css pixels */
const STEP = 9;
const [EARLIEST, LATEST] = [1900, 2099];

const today = (): Day => {
    const now = new Date();
    return { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() };
};

/** a day some years, months or days on; a short month's last day stands in for one it hasn't */
export function moved({ y, m, d }: Day, part: Part, by: number): Day {
    if (part === 'd') {
        const to = new Date(y, m - 1, d + by);
        return { y: to.getFullYear(), m: to.getMonth() + 1, d: to.getDate() };
    }
    const months = y * 12 + m - 1 + by * (part === 'y' ? 12 : 1);
    const to = Math.min(LATEST * 12 + 11, Math.max(EARLIEST * 12, months));
    const [year, month] = [Math.floor(to / 12), (to % 12) + 1];
    return { y: year, m: month, d: Math.min(d, daysIn(year, month)) };
}

/** numbers as the screen has them, with the bars that aren't lit just showing */
function drawNumber(onto: SVGSVGElement, text: string): void {
    const [wide, tall, gap] = [28, 30, 2.4];
    let on = '';
    let off = '';
    [...text].forEach((letter, i) => {
        const at = (x: number, y: number): string =>
            `${(4 + i * 24 + x + (1 - y / tall) * 3).toFixed(1)} ${(4 + y).toFixed(1)}`;
        for (const [name, [x, y, toX, toY]] of Object.entries(BARS)) {
            const dx = Math.sign(toX - x) * gap;
            const dy = Math.sign(toY - y) * gap;
            const bar = `M${at(x * wide + dx, y * tall + dy)}L${at(toX * wide - dx, toY * tall - dy)}`;
            if (LIT[letter]?.includes(name)) on += bar;
            else off += bar;
        }
    });
    onto.setAttribute('viewBox', `0 0 ${text.length * 24 + 2} 38`);
    const [unlit, lit] = onto.children;
    unlit?.setAttribute('d', off);
    lit?.setAttribute('d', on);
}

/** `pick` hears a day; `done` is false while a number is dragged, and `closes` true when the grid was pressed */
export function buildCalendar(
    pick: (day: Day, done: boolean, closes: boolean) => void,
): Calendar {
    let day: Day | null = null;
    let own: Day | null = null;
    /** where it's turned to, which is the day once there is one */
    let turned = today();

    function turn(to: Day, done: boolean): void {
        turned = to;
        if (day) pick(to, done, false);
        else draw();
    }

    const dial = (
        part: Part,
        name: string,
    ): { node: HTMLElement; show(text: string): void } => {
        const face = document.createElementNS(SVG, 'svg');
        face.append(
            document.createElementNS(SVG, 'path'),
            document.createElementNS(SVG, 'path'),
        );
        const node = el('div', 'fs-dial', face, el('small', '', name));
        node.tabIndex = 0;
        node.setAttribute('role', 'spinbutton');
        node.setAttribute('aria-label', name);
        node.title = 'Drag up or down';
        let from: { y: number; day: Day; was: Day; by: number } | null = null;
        node.addEventListener('pointerdown', (e) => {
            if (e.button !== 0) return;
            node.setPointerCapture(e.pointerId);
            from = { y: e.clientY, day: turned, was: turned, by: 0 };
        });
        node.addEventListener('pointermove', (e) => {
            if (!from) return;
            const by = Math.round((from.y - e.clientY) / STEP);
            if (by === from.by) return;
            from.by = by;
            turn(moved(from.day, part, by), false);
        });
        const end = (kept: boolean): void => {
            if (!from) return;
            const { was, by } = from;
            from = null;
            if (by || !kept) turn(kept ? turned : was, true);
        };
        node.addEventListener('pointerup', () => end(true));
        node.addEventListener('pointercancel', () => end(false));
        node.addEventListener('keydown', (e) => {
            const by = { ArrowUp: 1, ArrowDown: -1 }[e.key];
            if (!by) return;
            e.preventDefault();
            turn(moved(turned, part, by), true);
        });
        return {
            node,
            show: (text) => {
                drawNumber(face, text);
                node.setAttribute('aria-valuetext', text);
            },
        };
    };
    const [year, month, date] = [
        dial('y', 'Year'),
        dial('m', 'Month'),
        dial('d', 'Day'),
    ];
    const dials = el('div', 'fs-dials', year.node, month.node, date.node);
    const title = el('b');
    const step = (
        text: string,
        name: string,
        by: number,
    ): HTMLButtonElement => {
        const node = button(
            text,
            () => turn(moved(turned, 'm', by), true),
            'fs-turn',
        );
        node.setAttribute('aria-label', name);
        return node;
    };
    const days = el('div', 'fs-days');
    const screen = el(
        'div',
        'fs-lcd',
        dials,
        el(
            'div',
            'fs-month',
            step('<', 'Month before', -1),
            title,
            step('>', 'Month after', 1),
        ),
        days,
    );

    function draw(): void {
        const { y, m, d } = turned;
        const two = (n: number): string => String(n).padStart(2, '0');
        screen.classList.toggle('fs-unset', !day);
        year.show(String(y));
        month.show(two(m));
        date.show(day ? two(d) : '--');
        title.textContent = `${MONTHS[m - 1]} ${y}`;
        const first = new Date(y, m - 1, 1).getDay();
        days.replaceChildren(
            ...[...'SMTWTFS'].map((letter) => el('span', '', letter)),
            ...Array.from({ length: daysIn(y, m) }, (_, i) => {
                const here = { y, m, d: i + 1 };
                const node = button(
                    String(here.d),
                    () => pick(here, true, true),
                    isSame(here, own) ? 'fs-own' : '',
                );
                node.setAttribute('aria-pressed', String(isSame(here, day)));
                if (i === 0) node.style.gridColumnStart = String(first + 1);
                return node;
            }),
        );
    }

    return {
        node: el('div', 'fs-back', screen),
        show: (next, photos) => {
            // a photo without a day starts from this month, not the last photo's
            if (!next && (day || !isSame(own, photos))) turned = today();
            [day, own] = [next, photos];
            if (day) turned = day;
            draw();
        },
    };
}
