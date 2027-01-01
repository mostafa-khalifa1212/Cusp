/** Small signals between parts of the page that do not know each other. */
export const CHECK = 'cusp-check' // something was finished: there may be a new badge
export const NEWS = 'cusp-news' // there is something new in the list of news
export const tell = (what: string) => { dispatchEvent(new Event(what)) }
