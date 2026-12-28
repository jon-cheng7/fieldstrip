// The export panel: how big, what kind, and a file at the end

import { button, el } from './dom.ts';
import type { Size } from './frame.ts';
import { keyRow } from './keys.ts';

/** the long side of a copy for sharing, in pixels */
const SHARE = 2048;
const JPEG_QUALITY = 0.92;

type Kind = 'jpeg' | 'png';

export interface Save {
    nodes: Node[];
    /** catches up with the picture's size */
    sync(): void;
}

export function buildSave(
    picture: () => Size & { name: string },
    print: (
        long: number,
        onPart: (done: number) => void,
    ) => Promise<HTMLCanvasElement>,
): Save {
    let long = Infinity;
    let kind: Kind = 'jpeg';
    let busy = false;

    const sizes = keyRow<number>(
        'Size',
        [
            [Infinity, 'Full size'],
            [SHARE, 'For sharing'],
        ],
        (value) => {
            long = value;
            sync();
        },
    );
    const kinds = keyRow<Kind>(
        'Kind of file',
        [
            ['jpeg', 'JPEG'],
            ['png', 'PNG'],
        ],
        (value) => {
            kind = value;
            sync();
        },
    );
    const says = el('p', 'fs-says');
    says.setAttribute('role', 'status');
    const go = button('Save', () => void save(), 'fs-btn fs-main');

    function sync(): void {
        sizes.press(long);
        kinds.press(kind);
        if (busy) return;
        const { width, height } = picture();
        const scale = Math.min(1, long / Math.max(width, height));
        says.textContent = `${Math.round(width * scale)} × ${Math.round(height * scale)} px`;
    }

    async function save(): Promise<void> {
        if (busy) return;
        busy = true;
        go.disabled = true;
        const { name } = picture();
        const file = kind;
        try {
            const paper = await print(long, (done) => {
                says.textContent = `Developing, ${Math.round(done * 100)}%`;
            });
            const blob = await new Promise<Blob | null>((done) =>
                paper.toBlob(done, `image/${file}`, JPEG_QUALITY),
            );
            // gives the memory back at once
            paper.width = paper.height = 0;
            if (!blob) throw new Error('no file');
            const link = el('a');
            link.href = URL.createObjectURL(blob);
            link.download = `${name.replace(/\.[^.]+$/, '')}-fieldstrip.${file === 'jpeg' ? 'jpg' : 'png'}`;
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
            says.textContent = `Saved, ${(blob.size / 1e6).toFixed(1)} MB`;
        } catch {
            says.textContent =
                long === Infinity
                    ? "That didn't save. It may be too big here, so try the sharing size."
                    : "That didn't save. Try again.";
        }
        busy = false;
        go.disabled = false;
    }

    sync();
    return { nodes: [sizes.node, kinds.node, says, go], sync };
}
