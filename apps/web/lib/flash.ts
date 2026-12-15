/**
 * A message that shows for a moment and then clears itself ("Copied", then back to "Copy").
 *
 * Kept apart from React so the timing can be tested without a DOM: `flash` sets the message and
 * restarts the countdown, `cancel` stops it, so a late timer never fires after the screen is gone.
 */
export function createFlash<T>(set: (value: T | null) => void, ms = 2000) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const cancel = () => {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
  };
  const flash = (value: T) => {
    cancel();
    set(value);
    timer = setTimeout(() => {
      timer = undefined;
      set(null);
    }, ms);
  };
  return { flash, cancel };
}
