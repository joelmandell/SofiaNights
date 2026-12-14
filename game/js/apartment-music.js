'use strict';
// Load on first use and keep each record's playhead while another source plays.
const ApartmentMusic = (() => {
  const records = new Map();
  let selected = null;
  function play(mode) {
    if (mode === selected) return;
    if (mode === null) {
      selected = null;
      Music.setForeground(null);
      return;
    }
    const track = TRACKS.find(t => t.room && t.room === mode);
    if (!track) return;
    if (!records.has(mode)) {
      const el = new Audio('audio/' + track.file);
      el.loop = true;
      el.addEventListener('error', () => {
        if (Music.foreground === el) play(null);
        records.delete(mode);
      });
      records.set(mode, el);
    }
    selected = mode;
    Music.setForeground(records.get(mode));
  }
  document.addEventListener('visibilitychange', () => Music.syncOutput());
  return Object.freeze({play, get mode() { return selected; }});
})();
