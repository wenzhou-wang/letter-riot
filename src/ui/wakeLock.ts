import { useEffect } from 'preact/hooks';

/**
 * Keeps the screen from dimming and locking while `on`. A phone that locks in a friends' room
 * drops out of it. Browsers give the lock up when the page is hidden, so it is taken again on return.
 */
export function useWakeLock(on: boolean): void {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let asking = false;
    let done = false;

    const take = async () => {
      if (done || asking || (lock && !lock.released) || document.visibilityState !== 'visible') return;
      asking = true;
      try {
        lock = await navigator.wakeLock.request('screen');
        if (done) void lock.release();
      } catch {
        // Refused, for example on low battery. The next touch tries again.
      }
      asking = false;
    };

    void take();
    document.addEventListener('visibilitychange', take);
    document.addEventListener('pointerup', take, true);
    return () => {
      done = true;
      document.removeEventListener('visibilitychange', take);
      document.removeEventListener('pointerup', take, true);
      void lock?.release().catch(() => {});
    };
  }, [on]);
}
