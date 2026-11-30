// ABOUTME: Lets components follow the URL as it changes: back/forward, hash edits, and the app's own changes.
// ABOUTME: history.pushState and replaceState fire no event, so code that calls them announces it here.

// history.pushState and replaceState don't fire events, so changes made by the app announce themselves.
const LOCATION_CHANGED = 'shelf-life:location-changed'
const EVENTS = ['popstate', 'hashchange', LOCATION_CHANGED]

/** Calls `onChange` whenever the URL changes; returns a function that stops listening. */
export function subscribeToLocation(onChange: () => void): () => void {
  for (const event of EVENTS) window.addEventListener(event, onChange)
  return () => {
    for (const event of EVENTS) window.removeEventListener(event, onChange)
  }
}

/** Tells subscribers the app changed the URL with pushState or replaceState. */
export function announceLocationChange(): void {
  window.dispatchEvent(new Event(LOCATION_CHANGED))
}
