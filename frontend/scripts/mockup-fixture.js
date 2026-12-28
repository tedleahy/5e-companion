// cspell:words deskwrap framewrap
const { mkdirSync, writeFileSync } = require('node:fs');
const path = require('node:path');

/**
 * A small gallery built like the real ones. Its script draws the frames in its list that have a template,
 * and the list numbers the phones in a different order from their templates. Phone 2 has a die and a
 * spinner. The die shows another face when it comes into view, unless the page has reduced motion.
 */
const GALLERY = `<!doctype html>
<style>
    body { margin: 0; }
    .show-hits { background: pink; }
    .spinner { width: 80px; height: 20px; background: black; animation: spin 1s linear infinite; }
    @keyframes spin { to { transform: rotate(360deg); } }
    @media (prefers-reduced-motion: reduce) { * { animation: none !important; } }
</style>
<body>
<template id="tpl-part-plate">Plate</template>
<template id="tpl-roll">Roll <b class="die">?</b><div class="spinner"></div></template>
<template id="tpl-play">Play</template>
<template id="tpl-d-play">Desk play</template>
<template id="tpl-t-landscape" data-size="1180x820">Tablet landscape</template>
<template id="tpl-t-portrait" data-size="820x1180">Tablet portrait</template>
<div class="gal-top">Gallery heading</div>
<div class="studio" style="padding: 40px"><h2 class="frames-head">Frames heading</h2></div>
<div id="mixer">Inks</div>
<script>
    const FRAMES = [
        {id:'play'}, {id:'d-play'}, {id:'t-landscape'}, {id:'t-portrait'}, {id:'roll'}, {id:'undrawn'},
    ];
    for (const { id } of FRAMES) {
        const template = document.getElementById('tpl-' + id);
        if (!template) continue;
        const [w, h] = (template.dataset.size ?? '1440x900').split('x');
        const wrap = document.createElement('div');
        wrap.className = /^[dt]-/.test(id) ? 'deskwrap' : 'framewrap';
        wrap.innerHTML = '<p class="frame-label">Label</p><p class="frame-note">Note</p>' +
            (/^[dt]-/.test(id)
                ? '<div class="stage" data-w="' + w + '" style="width:' + w + 'px;height:' + h + 'px">' +
                  template.innerHTML + '</div>'
                : '<div class="phone"><div class="phone-screen">' +
                  '<div class="phone-scroll" style="height:812px;overflow-y:auto">' +
                  '<div style="height:900px">' + template.innerHTML + '</div>' +
                  '<div style="height:900px">Below</div></div></div></div>');
        document.querySelector('.studio').append(wrap);
    }
    document.body.classList.toggle('show-hits', /[?&]hits\\b/.test(location.search));
    requestAnimationFrame(() => {
        document.body.dataset.firstFrame = getComputedStyle(document.body).visibility;
    });
    const die = document.querySelector('.die');
    if (die) {
        new IntersectionObserver(([{ isIntersecting }]) => {
            const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
            if (isIntersecting) die.textContent = reduced ? '6' : '3';
        }).observe(die);
    }
</script>
</body>
`;

/** Writes the gallery into a folder of mockups, as `gallery.html`, and returns the folder. */
function writeGallery(folder) {
    mkdirSync(folder, { recursive: true });
    writeFileSync(path.join(folder, 'gallery.html'), GALLERY);
    return folder;
}

module.exports = { writeGallery };
