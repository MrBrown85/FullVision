// @ts-check
/* RecDataFiles: how Demo Mode's recordings reach the player (loaded before s/rec-data.js).
   A sample or a recorded Blob plays from an object URL, so seeking never needs the host to answer Range requests. */
export const RecDataFiles = (function () {
  var SAMPLE = '/assets/sample-audio/part-';
  var samples = /** @type {Record<string, Promise<string>>} */ ({});

  /** An object URL for a recorded part, with the player told which file it stands for (AudioPlayer.remember), so a device that cannot play Opus can still decode it. @param {Blob} blob */
  function remembered(blob) {
    var url = URL.createObjectURL(blob);
    var AP = /** @type {any} */ (window).AudioPlayer;
    return AP && AP.remember ? AP.remember(url, blob) : url;
  }

  /** A Demo sample, fetched once and played from an object URL like a sent file (its address when it cannot be fetched). @param {number} n @returns {Promise<string>} */
  function sampleUrl(n) {
    var path = SAMPLE + n + '.wav';
    if (typeof fetch !== 'function' || typeof URL.createObjectURL !== 'function') return Promise.resolve(path);
    var got = (/** @type {Response} */ r) => (r.ok ? r.blob() : Promise.reject(r));
    return (samples[n] =
      samples[n] ||
      fetch(path)
        .then(got)
        .then(remembered, () => (delete samples[n], path)));
  }

  return { remembered: remembered, sampleUrl: sampleUrl };
})();

window.RecDataFiles = RecDataFiles; // bridge until the classic files that read it import it
