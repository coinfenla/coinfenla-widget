// happy-dom has no list of the page's fonts: one that only tells when a font has come.
Object.defineProperty(document, 'fonts', { configurable: true, value: new EventTarget() });
