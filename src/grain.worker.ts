// Grows the grain away from the page, so nothing stutters while it does

import { growGrain } from './grain.ts';

const grain = growGrain();
self.postMessage(grain, { transfer: [grain.buffer] });
