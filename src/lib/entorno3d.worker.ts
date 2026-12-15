/** The hero's 3D in its own thread. Messages in: [id, method, ...args]; out: [id, ok, result]. */
import { motor3d } from './entorno3d';

let motor: ReturnType<typeof motor3d> | null = null;
addEventListener('message', async ({ data: [id, que, ...args] }: MessageEvent<[number, string, ...any[]]>) => {
  try {
    const r = que === 'crea' ? void (motor = motor3d(args[0], args[1])) : await (motor as any)?.[que](...args);
    postMessage([id, true, r]);
  } catch { postMessage([id, false]); }
});
