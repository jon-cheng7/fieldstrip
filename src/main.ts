// Puts the page together and keeps the picture in step with the look

import '@fontsource/departure-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-500.css';
import '@fontsource/jetbrains-mono/latin-700.css';
import './style.css';
import { button, el } from './dom.ts';
import { lastFinish, wearFinish, type FinishName } from './finish.ts';
import { icon, type IconName } from './icons.ts';
import { START, type Look } from './look.ts';
import { buildCamera } from './camera.ts';
import { buildPanel } from './panel.ts';
import { openPhoto, testCard, type Photo } from './photo.ts';
import { paint } from './preview.ts';
import { buildStage } from './stage.ts';
import { buildStrip } from './strip.ts';

let photo = testCard();
let look: Look = { ...START };
/** the look as it was last settled, before any slider now being dragged */
let settled = look;
const past: Look[] = [];
let comparing = false;
let due = 0;

const stage = buildStage();
const strips = ['fs-strip', 'fs-strip fs-shelf'].map((className) =>
    buildStrip((style) => change({ style }, true), className),
);
const [dockStrip, menuStrip] = strips.map((strip) => strip.node) as [
    HTMLElement,
    HTMLElement,
];
const panel = buildPanel(
    menuStrip,
    (part, done) => change(part, done),
    () => camera.close(),
    (finish) => wear(finish),
);
const app = document.querySelector<HTMLElement>('#app')!;
const camera = buildCamera(
    dockStrip,
    (part) => panel.hold(part),
    (openness) => app.style.setProperty('--fs-open', openness.toFixed(4)),
);

function wear(finish: FinishName): void {
    wearFinish(finish);
    panel.wear(finish);
    camera.wear(finish);
}

function redraw(): void {
    due ||= requestAnimationFrame(() => {
        due = 0;
        const { image, tones } = paint(photo.stage, photo.levels, look, true);
        stage.draw(comparing ? photo.stage : image);
        panel.chart(look, tones);
    });
}

function change(part: Partial<Look>, done: boolean): void {
    look = { ...look, ...part };
    if (!done) camera.sync(look);
    if (done) settle();
    redraw();
}

function settle(): void {
    if (JSON.stringify(look) !== JSON.stringify(settled)) past.push(settled);
    settled = look;
    sync();
}

function sync(): void {
    panel.sync(look);
    camera.sync(look);
    for (const strip of strips) {
        strip.sync(look);
        strip.draw(photo, look);
    }
    undoKey.disabled = past.length === 0;
}

function undo(): void {
    const last = past.pop();
    if (!last) return;
    look = settled = last;
    sync();
    redraw();
}

function show(next: Photo): void {
    photo = next;
    stage.show(photo);
    panel.describe(photo);
    const millions = (photo.width * photo.height) / 1e6;
    title.textContent = photo.name;
    size.textContent = `${millions.toFixed(1)} MP`;
    sync();
    redraw();
}

async function open(file: File | undefined): Promise<void> {
    if (!file) return;
    try {
        show(await openPhoto(file));
    } catch {
        stage.say("That file won't open here. Try a JPEG, PNG or WebP.");
    }
}

function key(
    name: IconName,
    text: string,
    onClick: () => void,
    className = '',
): HTMLButtonElement {
    const node = button('', onClick, `fs-btn ${className}`);
    node.append(icon(name), el('span', '', text));
    node.setAttribute('aria-label', text);
    return node;
}

const picker = el('input');
picker.type = 'file';
picker.accept = 'image/*';
picker.addEventListener('change', () => {
    void open(picker.files?.[0]);
    picker.value = '';
});

const title = el('span', 'fs-title');
const size = el('span', 'fs-size');
const undoKey = key('undo', 'Undo', undo);
const compareKey = key('compare', 'Compare', () => {});
compareKey.title = 'Hold to see the original';
const exportKey = key('save', 'Export', () => {}, 'fs-main');
exportKey.disabled = true;
exportKey.title = 'Not built yet';

const compare = (on: boolean): void => {
    if (comparing === on) return;
    comparing = on;
    redraw();
};
compareKey.addEventListener('pointerdown', () => compare(true));
for (const end of ['pointerup', 'pointerleave', 'pointercancel', 'blur'])
    compareKey.addEventListener(end, () => compare(false));
compareKey.addEventListener('keydown', (e) => {
    if (e.key === ' ' || e.key === 'Enter') compare(true);
});
compareKey.addEventListener('keyup', () => compare(false));
compareKey.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') camera.close();
    if (
        (e.ctrlKey || e.metaKey) &&
        !e.shiftKey &&
        e.key.toLowerCase() === 'z'
    ) {
        e.preventDefault();
        undo();
    }
});
window.addEventListener('dragover', (e) => {
    e.preventDefault();
    document.body.classList.add('fs-dropping');
});
window.addEventListener('dragleave', (e) => {
    if (!e.relatedTarget) document.body.classList.remove('fs-dropping');
});
window.addEventListener('drop', (e) => {
    e.preventDefault();
    document.body.classList.remove('fs-dropping');
    void open(e.dataTransfer?.files[0]);
});

wear(lastFinish());
app.append(
    el(
        'header',
        'fs-bar',
        el('h1', 'fs-logo', icon('logo', 2), el('span', '', 'Fieldstrip')),
        key('open', 'Open', () => picker.click()),
        el('div', 'fs-file', title, size),
        undoKey,
        compareKey,
        exportKey,
    ),
    stage.node,
    camera.node,
    panel.node,
);
panel.hold(null);
show(photo);
