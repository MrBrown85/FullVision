// @ts-check
/* The help video viewer. The Help panel shows a video's poster, which links
   to its article's page on the help site (for a new tab). A plain click on it
   opens the video here, over the page, as large as the window allows at 16:9,
   so the app on screen in it can be read. Before this, the panel read the
   poster as a link to the article already open, and a click did nothing.

   It plays at once (the click that opened it lets it play with sound).
   Escape, Close or a click outside closes it and stops the video; the focus
   goes back to the poster. It grows from the poster (shared/open-glide.js). */
export const HelpVideo = (function () {
  'use strict';

  /** @param {string} tag @param {string} className @param {string} [text] */
  function el(tag, className, text) {
    var node = document.createElement(tag);
    node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  /** The dialog, drawn with text only (no HTML from anywhere).
   * @param {string} title @param {string} file */
  function build(title, file) {
    var overlay = el('div', 'confirm-overlay help-video-overlay');
    overlay.id = 'help-video-viewer';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'help-video-title');
    var card = el('div', 'help-video-card');
    var head = el('div', 'help-video-head');
    var h = el('h2', 'help-video-title', title);
    h.id = 'help-video-title';
    var close = el('button', 'cm-help-close', '×');
    close.setAttribute('type', 'button');
    close.setAttribute('aria-label', 'Close');
    head.append(h, close);
    var video = /** @type {HTMLVideoElement} */ (el('video', 'help-video-player'));
    video.controls = true;
    video.playsInline = true;
    video.preload = 'auto';
    var src = '/help/video/' + encodeURIComponent(file);
    video.poster = src.replace(/\.mp4$/, '.jpg');
    video.src = src;
    card.append(head, video);
    overlay.append(card);
    return { overlay: overlay, close: close, video: video };
  }

  /** @param {{ title: string, video: string }} article @param {HTMLElement | null} trigger */
  function open(article, trigger) {
    if (document.getElementById('help-video-viewer')) return;
    var v = build(article.title, article.video);
    document.body.appendChild(v.overlay);
    function close() {
      v.video.pause();
      v.video.removeAttribute('src');
      v.video.load();
      v.overlay.remove();
      document.removeEventListener('keydown', onKey, true);
      if (trigger && trigger.isConnected) trigger.focus();
    }
    /** @param {KeyboardEvent} e */
    function onKey(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close();
      } else if (e.key === 'Tab') {
        // Two stops: the video's controls and Close.
        e.preventDefault();
        (document.activeElement === v.close ? v.video : v.close).focus();
      }
    }
    v.close.addEventListener('click', close);
    v.overlay.addEventListener('click', function (e) {
      if (e.target === v.overlay) close();
    });
    document.addEventListener('keydown', onKey, true);
    v.video.focus();
    v.video.play().catch(function () {
      /* the browser held it: its play button is there */
    });
  }

  return { open: open };
})();

window.HelpVideo = HelpVideo; // bridge until the classic files that read it import it
