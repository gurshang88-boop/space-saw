/** Lets the demo know what someone just did in the app, so it can tick it off. */
export const tell = (did) => window.dispatchEvent(new CustomEvent('space-saw-did', { detail: did }))
