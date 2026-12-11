// Lets "Stop" end the wait at once, whatever is being waited for. The work itself may carry on; its result is then ignored.
export function abortable(promise, signal) {
  return new Promise((resolve, reject) => {
    const stop = () => reject(new DOMException("Stopped", "AbortError"));
    if (signal.aborted) stop();
    else signal.addEventListener("abort", stop, { once: true });
    // (a failure after stopping is still received here, so it is never reported as unhandled)
    Promise.resolve(promise).then(resolve, reject).finally(() => signal.removeEventListener("abort", stop));
  });
}
