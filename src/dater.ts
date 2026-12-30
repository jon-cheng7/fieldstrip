// The date stamp's controls: its look, its day and the order it's written in

import { buildCalendar } from './calendar.ts';
import { button, el } from './dom.ts';
import { keyRow } from './keys.ts';
import { buildSlider } from './slider.ts';
import {
    dayOn,
    FACES,
    MONTHS,
    pickedFor,
    UNDATED,
    wordsOf,
    type Face,
    type Order,
    type Stamp,
} from './stamp.ts';
import type { Day } from './taken.ts';

export interface Dater {
    node: HTMLElement;
    /** `own` is the photo's day, if it says */
    sync(stamp: Stamp, own: Day | null): void;
    /** shuts the calendar */
    close(): void;
}

const ORDERS: Order[] = ['ymd', 'mdy', 'dmy'];

export function buildDater(
    change: (part: Partial<Stamp>, done: boolean) => void,
): Dater {
    let own: Day | null = null;
    let day: Day | null = null;

    const tick = el('input', 'fs-tick');
    tick.type = 'checkbox';
    tick.addEventListener('change', () => {
        change({ on: tick.checked }, true);
        if (tick.checked && !day) open(true);
    });
    const faces = keyRow<Face>(
        'Look of the date',
        (Object.keys(FACES) as Face[]).map((face) => [face, FACES[face].name]),
        (face) => change({ face }, true),
    );
    faces.node.classList.add('fs-shapes', 'fs-thirds');
    const size = buildSlider('Size', 0, UNDATED.size, (size, done) =>
        change({ size }, done),
    );
    const reads = el('span');
    const whose = el('em');
    const read = button(
        '',
        () => open(!!calendar.node.hidden),
        'fs-btn fs-read',
    );
    read.append(reads, whose);
    const calendar = buildCalendar((picked, done, closes) => {
        change({ day: pickedFor(picked, own) }, done);
        if (!closes) return;
        open(false);
        read.focus({ preventScroll: true });
    });
    const orders = keyRow<Order>(
        'Order of the date',
        ORDERS.map((order) => [order, '']),
        (order) => change({ order }, true),
    );
    const body = el(
        'div',
        '',
        faces.node,
        size.node,
        read,
        calendar.node,
        orders.node,
    );
    const node = el(
        'div',
        '',
        el('label', 'fs-sub fs-switch', 'Date', tick),
        body,
    );

    function open(on: boolean): void {
        calendar.node.hidden = !on;
        read.setAttribute('aria-expanded', String(on));
        if (!on) return;
        calendar.show(day, own);
        calendar.node.scrollIntoView({ block: 'nearest' });
    }
    open(false);

    return {
        node,
        sync: (stamp, photos) => {
            own = photos;
            day = dayOn(stamp, own);
            tick.checked = stamp.on;
            body.hidden = !stamp.on;
            if (!stamp.on) open(false);
            faces.press(stamp.face);
            size.show(stamp.size);
            orders.press(stamp.order);
            // a lab only wrote the month, and that has one order
            orders.node.hidden = !day || stamp.face === 'margin';
            if (day)
                for (const [i, order] of ORDERS.entries())
                    orders.node.children[i]!.textContent = wordsOf(
                        'quartz',
                        order,
                        day,
                    );
            reads.textContent = day
                ? `${day.d} ${MONTHS[day.m - 1]} ${day.y}`
                : 'Pick a date';
            whose.textContent = day && !stamp.day ? 'From photo' : '';
            if (!calendar.node.hidden) calendar.show(day, own);
        },
        close: () => open(false),
    };
}
