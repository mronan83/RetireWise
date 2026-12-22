/**
 * Saves the Projections page's controls a moment after the last change.
 *
 * Changes made within the delay are saved together. They used to share one
 * timer that kept only the newest, so moving two controls in quick succession
 * saved the second and lost the first.
 */
export function createControlSaver(send: (changes: Record<string, unknown>) => void, delayMs = 800) {
  let pending: Record<string, unknown> = {};
  let timer: ReturnType<typeof setTimeout> | null = null;

  const flush = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    if (Object.keys(pending).length === 0) return;
    const changes = pending;
    pending = {};
    send(changes);
  };

  return {
    save(changes: Record<string, unknown>) {
      pending = { ...pending, ...changes };
      if (timer) clearTimeout(timer);
      timer = setTimeout(flush, delayMs);
    },
    /** Send what is waiting now, because the page is about to go. */
    flush,
  };
}
