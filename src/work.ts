// The work in hand: the photo and its history, kept in the browser so a refresh doesn't lose them

import { WHOLE } from './frame.ts';
import type { Step } from './history.ts';
import { mended } from './look.ts';

export interface Work {
    /** null for the test card */
    file: File | null;
    steps: readonly Step[];
    /** the step stood on */
    at: number;
}

/** the photo and its edits are kept apart, so a big photo is only written once; the id ties them together */
interface KeptPhoto {
    id: string;
    file: File | null;
}
interface KeptEdits {
    id: string;
    steps: Step[];
    at: number;
}

const STORE = 'work';
const ids = new WeakMap<File, string>();
let ready: Promise<IDBDatabase> | null = null;

function idOf(file: File | null): string {
    if (!file) return 'test card';
    const id = ids.get(file) ?? `${Date.now()} ${Math.random()}`;
    ids.set(file, id);
    return id;
}

const opened = (): Promise<IDBDatabase> =>
    (ready ??= new Promise((resolve, reject) => {
        const asked = indexedDB.open('fieldstrip', 1);
        asked.onupgradeneeded = () => asked.result.createObjectStore(STORE);
        asked.onsuccess = () => resolve(asked.result);
        asked.onerror = () => reject(asked.error);
    }));

/** throws when the browser has no room for it, or won't keep anything */
export async function keepWork({ file, steps, at }: Work): Promise<void> {
    const id = idOf(file);
    const edits: KeptEdits = { id, steps: [...steps], at };
    const db = await opened();
    await new Promise<void>((resolve, reject) => {
        const deal = db.transaction(STORE, 'readwrite');
        deal.oncomplete = () => resolve();
        deal.onabort = () => reject(deal.error);
        const store = deal.objectStore(STORE);
        // another tab may have put its own photo here since
        const asked: IDBRequest<KeptPhoto | undefined> = store.get('photo');
        asked.onsuccess = () => {
            if (asked.result?.id !== id)
                store.put({ id, file } satisfies KeptPhoto, 'photo');
            store.put(edits, 'edits');
        };
    });
}

/** null when there is nothing to bring back */
export async function lastWork(): Promise<Work | null> {
    const db = await opened();
    const store = db.transaction(STORE).objectStore(STORE);
    const read = <T>(key: string): Promise<T | undefined> =>
        new Promise((resolve, reject) => {
            const asked: IDBRequest<T | undefined> = store.get(key);
            asked.onsuccess = () => resolve(asked.result);
            asked.onerror = () => reject(asked.error);
        });
    const [photo, edits] = await Promise.all([
        read<KeptPhoto>('photo'),
        read<KeptEdits>('edits'),
    ]);
    if (!photo || edits?.id !== photo.id || !edits.steps[edits.at]) return null;
    if (photo.file) ids.set(photo.file, photo.id);
    return {
        file: photo.file,
        steps: edits.steps.map((s) => ({
            ...s,
            edit: {
                look: mended(s.edit.look),
                frame: { ...WHOLE, ...s.edit.frame },
            },
        })),
        at: edits.at,
    };
}
