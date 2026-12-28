/* global addEventListener, document, Event, location, requestAnimationFrame, window */
// cspell:words deskwrap framewrap

// mockup-frames.js adds this to the end of a mockup's page, so it can't import or export anything. The
// mockup itself never carries screenshot code. It leaves the frame named in the address filling the window,
// without the gallery around it, then marks the page once it's ready for its picture.
(async () => {
    const query = new URLSearchParams(location.search);
    const [, kind, number] = query.get('frame').match(/^([dt]?)(\d+)$/);
    const wraps = { '': '.framewrap', d: '[data-kind=desk]', t: '[data-kind=tablet]' }[kind];
    const wrap = document.querySelectorAll(wraps)[number - 1];
    const extras = '.gal-top, #mixer, .frames-head, .frames-break, .framewrap, .deskwrap';
    for (const element of document.querySelectorAll(extras)) {
        if (element !== wrap) element.remove();
    }
    for (const element of wrap.querySelectorAll('.frame-label, .frame-note')) element.remove();
    document.querySelector('.studio').style.padding = '0';

    if (kind) {
        const stage = wrap.querySelector('.stage');
        wrap.style.cssText += `;flex:none;width:${stage.dataset.w}px`;
        stage.style.cssText += ';border-radius:0;box-shadow:none';
        // The gallery scales each stage to the space it has.
        window.dispatchEvent(new Event('resize'));
    } else {
        wrap.style.width = '390px';
        wrap.querySelector('.phone').style.cssText +=
            ';border-radius:0;box-shadow:none;padding:0;width:390px';
        wrap.querySelector('.phone-screen').style.borderRadius = '0';
    }

    const twoFrames = () =>
        new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    if (document.readyState !== 'complete') {
        await new Promise((resolve) => addEventListener('load', resolve, { once: true }));
    }
    // Drawing the text is what starts its fonts loading.
    await twoFrames();
    await document.fonts.ready;
    if (query.has('scroll')) {
        wrap.querySelector('.phone-scroll').scrollTop = Number(query.get('scroll'));
    }
    // The gallery hears that a roll is in view, and lands its dice, after the first of these.
    await twoFrames();
    document.documentElement.dataset.ready = location.href;
})();
