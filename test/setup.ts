// happy-dom has no list of the page's fonts: one that tells when a font begins to load, and whose promise is kept at once.
Object.defineProperty(document, 'fonts', { configurable: true, value: Object.assign(new EventTarget(), { status: 'loaded', ready: Promise.resolve() }) });
