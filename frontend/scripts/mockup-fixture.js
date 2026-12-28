// cspell:words deskwrap framewrap
const { mkdirSync, writeFileSync } = require('node:fs');
const path = require('node:path');

const phone = (text) => `<div class="framewrap">
    <p class="frame-label">Label</p>
    <div class="phone"><div class="phone-screen">
        <div class="phone-scroll" style="height: 812px; overflow-y: auto">
            <div style="height: 900px">${text}</div><div style="height: 900px">Below</div>
        </div>
    </div></div>
</div>`;

const stage = (kind, width, height, text) => `<div class="deskwrap" data-kind="${kind}">
    <p class="frame-note">Note</p>
    <div class="stage" data-w="${width}" style="width: ${width}px; height: ${height}px">${text}</div>
</div>`;

/**
 * A small gallery built like the real ones. Phone 2 has a roll and a spinner. The dice start when
 * they come into view and show other faces first, unless the page is drawn with reduced motion.
 */
const GALLERY = `<!doctype html>
<style>
    body { margin: 0; }
    .show-hits { background: pink; }
    .spinner { width: 80px; height: 20px; background: black; animation: spin 1s linear infinite; }
    @keyframes spin { to { transform: rotate(360deg); } }
    @media (prefers-reduced-motion: reduce) { * { animation: none !important; } }
</style>
<template id="tpl-play"></template>
<template id="tpl-d-play"></template>
<template id="tpl-part-plate"></template>
<template id="tpl-t-landscape" data-size="1180x820"></template>
<template id="tpl-roll"></template>
<template id="tpl-t-portrait" data-size="820x1180"></template>
<div class="gal-top">Gallery heading</div>
<div class="studio" style="padding: 40px">
    <h2 class="frames-head">Frames heading</h2>
    ${phone('Play')}
    ${stage('desk', 1440, 900, 'Desk play')}
    ${stage('tablet', 1180, 820, 'Tablet landscape')}
    ${phone('Roll <b class="die">?</b><div class="spinner"></div>')}
    ${stage('tablet', 820, 1180, 'Tablet portrait')}
</div>
<div id="mixer">Inks</div>
<script>
    document.body.classList.toggle('show-hits', /[?&]hits\\b/.test(location.search));
    const die = document.querySelector('.die');
    new IntersectionObserver(([{ isIntersecting }], observer) => {
        if (!isIntersecting) return;
        observer.disconnect();
        die.textContent = matchMedia('(prefers-reduced-motion: reduce)').matches ? '6' : '3';
    }).observe(die);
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
