// @ts-check
/* tab-bulletins.js — Bulletins on the phone (docs/plans/bulletins-plan.md,
   slice B1f; boards T1 to T4).

   The fourth tab, last in the bar, only while the build flag `bulletins` is
   on (teacher-mobile/tab-bar.js). Bulletins is a one-way class feed: the
   teacher posts, students read, the teacher sees who has seen each one.

   T1 the feed: Post a Photo (the main use) and Write a Bulletin, then the
     class's bulletins with Seen By. Read when the tab shows, then every 15
     seconds while it shows and the page is visible; pull to refresh.
   T2 who has seen it, a sheet, with Show It Again on the phones that have
     not.
   T3 Post a Photo: Add Work's camera screen as it is (its overlay, its round
     shutter, MAddWork.shutterHtml), the photo made smaller and its location
     removed by PhotoShrink.prepare, a caption, the reminder to check for
     faces, Retake and Post.
   T4 Write a Bulletin, a sheet: Announcement or Reminder, words, Stays Pinned
     Until and Linked To for a reminder, a link, a photo or a PDF, Let
     Students React.
   ⋯ under a sent bulletin: Edit (the same sheet, on that bulletin) and
     Delete This Bulletin (bulletins-edit.js).

   Every read and write goes through data-api/ (teacher-mobile/redraw.ts says
   how), the iPhone app's own. A post with a photo or a file waits on the phone
   until it can go, so Post works with no connection; a bulletin waiting
   shows in the feed as Not Sent Yet, and any trouble only on the sync dot.
   In Demo Mode everything stays on the device. */
import type { FileRefusal, NewBulletinFile } from '../data-api/bulletinFiles.ts';
import { letGoOfPictures } from '../data-api/bulletinPictures.ts';
import { heldFiles, letGoOfFiles, makeBulletinFile, MOST_BULLETIN_PAGES } from '../data-api/bulletinFiles.ts';
import {
  dropReturned,
  MOST_BULLETIN_WORDS,
  problemWith,
  readFirstLastDay,
  readLinkableInOrder,
  readTakeBack,
  remindOf,
  removeBulletin,
  sendWaitingBulletins,
  takeBack,
  takeRefusedDeletes,
} from '../data-api/bulletinPosts.ts';
import {
  askForBulletins,
  followBulletins,
  leaveBulletins,
  readBulletinsState,
  readReaders,
} from '../data-api/bulletins.ts';
import { onChange } from '../data-api/changes.ts';
import type { BulletinId, ClassId } from '../data-api/ids.ts';
import { toBulletinId } from '../data-api/ids.ts';
import { isDemo } from '../data-api/open.ts';
import { phoneBulletinPosted, readNotPosted } from '../features/bulletins/model/phone.ts';
import { readPhoneBulletin, readPhoneBulletins } from './bulletins-model.ts';
import type { BulletinSeenData } from './bulletins-seen.ts';
import type { BulletinDraft } from './bulletins-write.ts';
import { asWords } from './bulletins-write.ts';

/** One written and not posted, whose words came back. */
type NotPosted = ReturnType<typeof readNotPosted>[number];

/** Post a Photo, while it is open. */
interface BulletinCamera {
  cid: ClassId;
  photo: NewBulletinFile | null;
  url: string;
  busy: boolean;
  msg: string;
  caption: string;
}

/** The Seen sheet, while it is open. */
interface BulletinSeenState {
  cid: ClassId;
  id: BulletinId;
  data: BulletinSeenData | null;
  again: boolean;
  open: boolean;
}

export const MBulletins = (function () {
  'use strict';

  var W = window;
  var MC = W.MComponents;

  var CAMERA_SVG =
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6" width="18" height="14" rx="3"/><circle cx="12" cy="13" r="3.5"/><path d="M9 6l1.5-2h3L15 6"/></svg>';

  var _cid: ClassId | null = null; // the class on screen, while the tab shows
  var _drawnHead = ''; // what the head shows now, so a read that changed nothing draws nothing
  var _following = 0; // the door's ticket: it reads the class every 15 seconds while the tab shows
  var _stopHearing = function () {};
  var _bound = false;
  var _booted = false;
  var _drafts: Record<string, BulletinDraft> = {}; // cid → Write a Bulletin's words, kept while the app is open
  var _cam: BulletinCamera | null = null; // Post a Photo, while it is open
  var _seen: BulletinSeenState | null = null; // the Seen sheet, while it is open

  function on() {
    return !!(W.BuildFlags && typeof W.BuildFlags.on === 'function' && W.BuildFlags.on('bulletins'));
  }

  /* The model: pure, in teacher-mobile/bulletins-model.js (loaded first). */
  var MM = W.MBulletinsModel;
  var dayText = MM.dayText;
  var dayLabel = MM.dayLabel;
  var kindLabel = MM.kindLabel;
  var seenLine = MM.seenLine;
  var feedModel = MM.feedModel;

  /* ── Small helpers ──────────────────────────────────────────── */

  function esc(s: string) {
    return MC.esc(s);
  }

  function _offered(cid: ClassId) {
    if (isDemo()) return true;
    // Read before and could not reach the server: Post still works (it waits on the phone).
    return ['here', 'failed'].includes(readBulletinsState(cid));
  }

  function _bulletinOf(cid: ClassId | null, id: string) {
    return cid && readPhoneBulletin(cid, id);
  }

  /* ── T1: the feed ───────────────────────────────────────────── */

  /** The tab's first screen. html-safe: every word, name and title goes through esc; the rest is fixed markup.*/
  function render(cid: ClassId) {
    _cid = cid;
    _drawnHead = _headHtml(cid);
    var nav = MC.tabBar(cid, { id: 'bulletins' });
    return (
      '<div class="m-screen" id="m-screen-bulletins">' +
      nav +
      '<div class="m-screen-content m-bulletin-content">' +
      // The bubbles are drawn by shown() (_drawFeed), each known and changed in place; the newest is last,
      // with Post a Photo and Write a Bulletin after it, held just above the tab bar (bulletins-bubbles.css).
      '<div class="sp-view m-bubbles"><div class="sp-bulletin-tab">' +
      '<div id="m-bulletin-feed" class="sp-bulletin-feed m-bulletin-feed" aria-live="polite"></div></div></div>' +
      '<div id="m-bulletin-head">' +
      _drawnHead +
      '</div></div></div>'
    );
  }

  function _headHtml(cid: ClassId) {
    if (readBulletinsState(cid) === 'missing')
      return '<p class="m-bulletin-note">Bulletins are not ready for this class yet.</p>';
    if (!_offered(cid)) return '<p class="m-bulletin-note">Loading Bulletins…</p>';
    var note = readReaders(cid).isPageOn
      ? ''
      : '<p class="m-bulletin-note">Students cannot see Bulletins until the Student Page is turned on in Class Settings.</p>';
    return (
      '<div class="m-bulletin-actions">' +
      '<button type="button" class="m-bulletin-btn m-bulletin-btn-main" data-m-bulletin="photo">' +
      CAMERA_SVG +
      '<span>Post a Photo</span></button>' +
      '<button type="button" class="m-bulletin-btn" data-m-bulletin="write"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/></svg><span>Write a Bulletin</span></button>' +
      '</div>' +
      note
    );
  }

  /** The waiting bulletins' photos and the server's, let go (data-api/bulletinFiles.ts holds them). */
  function _releasePictures() {
    W.MBulletinBubbles.release();
    letGoOfPictures();
  }

  /* The feed, drawn again in place as the students' bubbles (teacher-mobile/bulletins-bubbles.js). */
  function _drawFeed() {
    if (!_cid) return;
    var head = document.getElementById('m-bulletin-head');
    var headHtml = _headHtml(_cid);
    // html-safe: _headHtml is fixed markup and one fixed sentence.
    if (head && _drawnHead !== headHtml) {
      head.innerHTML = headHtml;
      _drawnHead = headHtml;
    }
    var cid = _cid;
    _noteRefusedDeletes(cid);
    W.MBulletinBubbles.draw({
      cid: cid,
      list: _offered(cid) ? readPhoneBulletins(cid) : [],
      offered: _offered(cid),
      noteOf: function (id: string) {
        return _notes[id] || '';
      },
    });
  }

  /** Read the class again; the feed draws when it changes. */
  function refresh() {
    return _cid ? askForBulletins(_cid) : Promise.resolve(false);
  }

  /** Something changed, here or on the server: the feed and the Seen sheet follow in place. */
  function _onChanged() {
    if (!_cid) return;
    _drawFeed();
    if (_seen && _seen.cid === _cid) _drawSeen();
  }

  /** The tab is on screen for class cid: read it now and every 15 seconds.*/
  function shown(cid: ClassId) {
    _bind();
    _cid = cid;
    _stopHearing();
    _stopHearing = onChange(_onChanged);
    _following = followBulletins(cid);
    _drawFeed();
  }

  /** The tab is left: no more reads, every picture let go. */
  function left() {
    _stopHearing();
    leaveBulletins(_following);
    _releasePictures();
    _cid = null;
    _drawnHead = '';
  }

  var _drawSeq = 0; // goes up with each tab draw, so a late shown() never follows a newer draw

  /**
   * The shell's one call (teacher-mobile/shell.js, _renderTab): whatever tab
   * is drawn, Bulletins stops reading while it is not showing; with the flag
   * on, the first draw takes up posts waiting on this phone; and the
   * Bulletins tab's screen is drawn here, then read when it is in the page.
   *@param html the shell's own screen for the other tabs
   */
  function tab(name: string, cid: ClassId, html: string) {
    left();
    if (!on()) return html;
    boot();
    if (name !== 'bulletins') return html;
    var seq = ++_drawSeq;
    var out = render(cid);
    Promise.resolve().then(function () {
      if (seq === _drawSeq && document.getElementById('m-screen-bulletins')) shown(cid);
    });
    return out;
  }

  /** The app opened with the flag on: posts waiting on this phone go on. */
  function boot() {
    _bind();
    if (_booted) return;
    _booted = true;
    sendWaitingBulletins();
  }

  /* ── T2: who has seen it ────────────────────────────────────── */

  function openSeen(id: string) {
    var cid = _cid;
    var b = _bulletinOf(cid, id);
    if (!cid || !b || b.waiting) return;
    const seen: BulletinSeenState = (_seen = { cid: cid, id: b.id, data: null, again: false, open: false });
    const draw = (d: BulletinSeenData | null) => _seen === seen && ((seen.data = d), _drawSeen());
    // The sheet opens with the names in, not a Loading line (bulletins-seen.js whenRead).
    W.MBulletinsSeen.whenRead(
      cid,
      b.id,
      d => {
        if (_seen === seen) W.MBulletinsSeen.present(() => (_seen = null));
        draw(d);
      },
      draw,
    );
  }

  /** The Seen sheet, drawn from teacher-mobile/bulletins-seen.js. */
  function _drawSeen() {
    var box = document.getElementById('m-bulletin-seen-sheet');
    var b = _seen && _bulletinOf(_seen.cid, _seen.id);
    if (!box || !_seen || !b) return;
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-labelledby', 'm-bulletin-seen-title');
    // html-safe: MBulletinsSeen.html escapes every word and name; the rest is fixed markup.
    box.innerHTML = W.MBulletinsSeen.html(b, _seen);
  }

  /** Show Who Has Seen It opens and closes the list. */
  function _toggleSeen() {
    if (_seen) _seen.open = !_seen.open;
    _drawSeen();
  }

  /** An observation started on the students who have not seen it. */
  function _observeThese() {
    var d = _seen && _seen.data;
    if (!d || d === 'failed' || !d.notSeen.length || !W.MObserve) return;
    var cid = _seen!.cid;
    var ids = d.notSeen.map(p => p.id);
    _seen = null;
    W.MObserve.presentNewObsSheet(cid, ids);
  }

  function _showAgain() {
    if (!_seen || _seen.again) return;
    _seen.again = true;
    _drawSeen();
    remindOf(_seen.cid, _seen.id, []).catch(reportError);
  }

  /* ── T3: Post a Photo ───────────────────────────────────────── */

  function openCamera() {
    if (!_cid) return;
    closeCamera();
    _cam = { cid: _cid, photo: null, url: '', busy: false, msg: '', caption: '' };
    var root = document.createElement('div');
    root.id = 'm-bulletin-camera';
    root.className = 'm-addwork m-bulletin-camera';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-labelledby', 'm-bulletin-camera-title');
    document.body.appendChild(root);
    root.addEventListener('click', _onCameraClick);
    root.addEventListener('change', _onCameraChange);
    document.addEventListener('keydown', _onCameraKey);
    _drawCamera();
    var shutter = root.querySelector('.m-addwork-shutter') as HTMLElement | null;
    if (shutter) shutter.focus();
  }

  function closeCamera() {
    var root = document.getElementById('m-bulletin-camera');
    if (root) root.remove();
    document.removeEventListener('keydown', _onCameraKey);
    if (_cam) _letGoOfPhoto(_cam);
    _cam = null;
  }

  function _letGoOfPhoto(cam: BulletinCamera) {
    if (cam.url) URL.revokeObjectURL(cam.url);
    if (cam.photo) letGoOfFiles([cam.photo]);
  }

  /** html-safe: the class name, the caption and messages go through esc; the picture is a blob: address made here. */
  function _drawCamera() {
    var root = document.getElementById('m-bulletin-camera');
    if (!root || !_cam) return;
    var top =
      '<div class="m-addwork-top"><button type="button" class="m-addwork-close" data-m-bulletin-cam="close">Done</button>' +
      '<div class="m-addwork-title" id="m-bulletin-camera-title">Post a Photo</div></div>';
    var msg = '<div class="m-addwork-msg" role="status">' + esc(_cam.msg) + '</div>';
    if (!_cam.photo) {
      root.innerHTML =
        top +
        '<div class="m-addwork-view">' +
        '<div class="m-addwork-empty">' +
        esc(_cam.busy ? 'Getting the photo ready…' : 'Post a photo or a scanned page.') +
        '</div>' +
        W.MAddWork.shutterHtml({ label: 'Take a photo', accept: 'image/*', multiple: false, busy: _cam.busy }) +
        '</div>' +
        msg;
      return;
    }
    // html-safe: the caption, the class name and the messages go through esc; the picture is a blob: address made here.
    root.innerHTML =
      top +
      '<div class="m-addwork-view m-bulletin-shot"><img class="m-bulletin-shot-img" alt="The photo to post" src="' +
      esc(_cam.url) +
      '"></div>' +
      '<label class="m-bulletin-cap-label" for="m-bulletin-caption">Caption</label>' +
      '<input type="text" class="m-bulletin-caption" id="m-bulletin-caption" maxlength="' +
      MOST_BULLETIN_WORDS +
      '" placeholder="Add a line (optional)" value="' +
      esc(_cam.caption) +
      '">' +
      '<p class="m-bulletin-faces">Check the photo for students’ faces before you post.</p>' +
      msg +
      '<div class="m-bulletin-two">' +
      '<label class="m-addwork-choice m-bulletin-retake" tabindex="0">Retake' +
      '<input type="file" class="m-addwork-input" accept="image/*" capture="environment"' +
      (_cam.busy ? ' disabled' : '') +
      '></label>' +
      '<button type="button" class="m-addwork-save" data-m-bulletin-cam="post"' +
      (_cam.busy ? ' disabled' : '') +
      '>Post</button></div>';
  }

  function _onCameraChange(e: Event) {
    var input = e.target as HTMLInputElement | null;
    if (!_cam || !input || !input.classList || !input.classList.contains('m-addwork-input')) return;
    var file = input.files && input.files[0];
    input.value = '';
    if (file && !_cam.busy) takePhoto(file);
  }

  /** The file as Post a Photo sends it: called Photo, whatever the phone's camera called it. */
  function _asPhoto(file: File) {
    var ending = /\.[A-Za-z0-9]{1,5}$/.exec(file.name);
    return new File([file], 'Photo' + (ending ? ending[0] : ''), { type: file.type });
  }

  /** The photo taken: made smaller, its location removed (data-api/bulletinFiles.ts), and shown.*/
  function takePhoto(file: File) {
    if (!_cam) return Promise.resolve();
    var cam = _cam;
    _readCaption();
    cam.busy = true;
    cam.msg = '';
    _drawCamera();
    return makeBulletinFile(_asPhoto(file)).then(function (made) {
      if (_cam !== cam) {
        if ('key' in made) letGoOfFiles([made]);
        return;
      }
      _readCaption(); // what was typed meanwhile
      cam.busy = false;
      if ('key' in made && made.kind === 'photo') {
        _letGoOfPhoto(cam);
        cam.photo = made;
        // The whole page, as it will be posted: faces are checked on the real picture, not a small copy.
        cam.url = URL.createObjectURL(heldFiles([made])[0].pages[0].blob);
      } else {
        if ('key' in made) letGoOfFiles([made]);
        cam.msg =
          'refused' in made && made.refused === 'heic'
            ? 'Take the photo here, or save it as a JPEG first.'
            : "That photo couldn't be used. Try another.";
      }
      _drawCamera();
    });
  }

  function _readCaption() {
    var input = document.getElementById('m-bulletin-caption') as HTMLInputElement | null;
    if (input && _cam) _cam.caption = input.value;
  }

  function postPhoto() {
    if (!_cam || _cam.busy || !_cam.photo) return Promise.resolve();
    _readCaption();
    var cam = _cam;
    cam.busy = true;
    cam.msg = '';
    _drawCamera();
    var words = asWords(Object.assign(_blank(), { body: cam.caption }));
    return phoneBulletinPosted(cam.cid, words, [_cam.photo]).then(function (out) {
      if (_cam !== cam) return;
      if (out.isDone) {
        closeCamera();
        _drawFeed();
        return;
      }
      _readCaption();
      cam.busy = false;
      cam.msg = out.why || "The photo couldn't be posted. Try again.";
      _drawCamera();
    });
  }

  function _onCameraClick(e: Event) {
    var btn =
      e.target && (e.target as Element).closest
        ? (e.target as Element).closest<HTMLButtonElement>('[data-m-bulletin-cam]')
        : null;
    if (!btn || btn.disabled) return;
    var what = btn.getAttribute('data-m-bulletin-cam');
    if (what === 'close') closeCamera();
    else if (what === 'post') postPhoto();
  }

  function _onCameraKey(e: KeyboardEvent) {
    if (!_cam) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      closeCamera();
      return;
    }
    // The shutter and Retake are labels: Enter and Space open the camera from the keyboard.
    var t = e.target as HTMLElement | null;
    if (
      (e.key === 'Enter' || e.key === ' ') &&
      t &&
      t.classList &&
      (t.classList.contains('m-addwork-shutter') || t.classList.contains('m-bulletin-retake'))
    ) {
      e.preventDefault();
      var input = t.querySelector('input') as HTMLInputElement | null;
      if (input && !input.disabled) input.click();
    }
  }

  /* ── T4: Write a Bulletin ───────────────────────────────────── */

  function _blank(): BulletinDraft {
    return {
      kind: 'announcement',
      body: '',
      until: '',
      assessmentId: '',
      linkOn: false,
      linkUrl: '',
      linkTitle: '',
      reactions: false,
      files: [],
      msg: '',
      busy: false,
    };
  }

  /** The draft the sheet shows: the bulletin's while Edit is open, else the new bulletin's.*/
  function _draft(cid: ClassId) {
    var ed = W.MBulletinsEdit.current(cid);
    if (ed) return ed.d;
    return (_drafts[cid] = _drafts[cid] || _blank());
  }

  function _draftEmpty(d: BulletinDraft) {
    return !String(d.body || '').trim() && !(d.linkOn && String(d.linkUrl || '').trim()) && !d.files.length;
  }

  /**
   * A returned bulletin's words into the box.
   **/
  function _loadReturned(d: BulletinDraft, e: NotPosted) {
    d.kind = e.words.kind;
    d.body = e.words.text;
    d.until = e.words.until;
    d.assessmentId = e.words.workId || '';
    d.linkOn = e.words.hasLink;
    d.linkUrl = e.words.link;
    d.linkTitle = e.words.linkName;
    d.reactions = e.words.reactionsOn;
  }

  function openWrite() {
    const cid = _cid;
    if (!cid) return;
    W.MBulletinsEdit.stop();
    var d = _draft(cid);
    // A bulletin that was not posted comes back into an empty box, with one plain sentence;
    // into a box that holds words it is only offered (Put It Back in the Box, which asks first).
    var list = readNotPosted(cid);
    if (list.length && !d.busy && _draftEmpty(d)) {
      var e = list[list.length - 1];
      _loadReturned(d, e);
      dropReturned(cid, e.key);
      d.msg = 'This bulletin was not posted, so its words are back in the box.' + (e.why ? ' ' + e.why : '');
    }
    MC.presentSheet('<div class="m-bulletin-sheet m-bulletin-write" id="m-bulletin-write"></div>', {
      onClose: function () {
        var cur = _drafts[cid];
        if (cur) cur.msg = '';
      },
    });
    _drawWrite();
    var words = document.getElementById('m-bulletin-words') as HTMLElement | null;
    if (words) words.focus({ preventScroll: true });
  }

  /** The bulletins not posted, each offered back. html-safe: their words and sentences go through esc.*/
  function _returnedHtml(cid: ClassId) {
    return readNotPosted(cid)
      .map(function (e) {
        var words = e.words.text.trim();
        return (
          '<div class="m-bulletin-returned" role="status"><span>' +
          esc('Not posted: “' + (words.length > 60 ? words.slice(0, 59) + '…' : words) + '”') +
          (e.why ? ' ' + esc(e.why) : '') +
          '</span><span class="m-bulletin-returned-acts"><button type="button" class="m-bulletin-text-btn" data-m-bulletin="put-back" data-key="' +
          esc(e.key) +
          '">Put It Back in the Box</button><button type="button" class="m-bulletin-text-btn" data-m-bulletin="drop-returned" data-key="' +
          esc(e.key) +
          '">Dismiss</button></span></div>'
        );
      })
      .join('');
  }

  function _putBack(key: string, tap: { x: number; y: number } | null) {
    var cid = _cid;
    var e =
      cid &&
      readNotPosted(cid).filter(function (x) {
        return x.key === key;
      })[0];
    if (!cid || !e) return;
    const back = e;
    const at = cid;
    _readWrite();
    var go = function () {
      var d = _draft(at);
      _loadReturned(d, back);
      d.msg = '';
      dropReturned(at, key);
      if (document.getElementById('m-bulletin-write')) _drawWrite();
      else openWrite();
    };
    if (_draftEmpty(_draft(cid))) return go();
    _confirm(
      'Put It Back in the Box?',
      'The box holds words you have not posted. What is in the box now is replaced.',
      'Put It Back',
      go,
      tap,
      'Keep What I Have',
    );
  }

  function _readWrite() {
    var box = document.getElementById('m-bulletin-write');
    if (!box || !_cid) return;
    var d = _draft(_cid);
    var val = function (id: string) {
      var el = document.getElementById(id) as HTMLInputElement | null;
      return el ? el.value : null;
    };
    var words = val('m-bulletin-words');
    if (words != null) d.body = words;
    var until = val('m-bulletin-until');
    if (until != null) d.until = until;
    var linked = val('m-bulletin-linked');
    if (linked != null) d.assessmentId = linked;
    var url = val('m-bulletin-link-url');
    if (url != null) d.linkUrl = url;
    var name = val('m-bulletin-link-name');
    if (name != null) d.linkTitle = name;
    var react = document.getElementById('m-bulletin-react') as HTMLInputElement | null;
    if (react) d.reactions = !!react.checked;
  }

  /** The sheet, drawn again from teacher-mobile/bulletins-write.js: a new bulletin, or the one Edit is open on. */
  function _drawWrite() {
    var box = document.getElementById('m-bulletin-write');
    if (!box || !_cid) return;
    var cid = _cid;
    var d = _draft(cid);
    var ed = W.MBulletinsEdit.current(cid);
    var eb = ed ? _bulletinOf(cid, ed.id) : null;
    // Deleted (from another device) while Edit was open: nothing left to edit.
    if (ed && (!eb || eb.waiting)) return W.MBulletinsEdit.stop(true);
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-labelledby', 'm-bulletin-write-title');
    // html-safe: MBulletinsWrite.html escapes the words, titles, dates and messages; _returnedHtml escapes its own.
    box.innerHTML = W.MBulletinsWrite.html({
      d: d,
      eb: eb,
      returned: eb ? '' : _returnedHtml(cid),
      // The class's date (courseToday), not the phone's.
      today: readFirstLastDay(cid),
      // Only those the server has. Demo Mode's are all on the device.
      assessments: readLinkableInOrder(cid),
    });
  }

  function _fileRefusal(why: FileRefusal) {
    if (why === 'tooManyPages') return 'That PDF has more than ' + MOST_BULLETIN_PAGES + ' pages.';
    if (why === 'office') return 'Save it as a PDF first.';
    return "That file couldn't be used. Choose a photo or a PDF.";
  }

  /** A photo or a PDF from the phone, made into pages (data-api/bulletinFiles.ts).*/
  function addFile(file: File) {
    var cid = _cid;
    if (!cid || !file) return Promise.resolve();
    var d = _draft(cid);
    _readWrite();
    d.busy = true;
    d.msg = 'Getting the file ready…';
    _drawWrite();
    return makeBulletinFile(file).then(function (made) {
      _readWrite(); // what was typed meanwhile
      d.busy = false;
      d.msg = '';
      if ('refused' in made) d.msg = _fileRefusal(made.refused);
      else if (d.files.reduce((n, f) => n + f.pages, made.pages) > MOST_BULLETIN_PAGES) {
        letGoOfFiles([made]);
        d.msg = 'A bulletin can hold up to ' + MOST_BULLETIN_PAGES + ' pages in all.';
      } else d.files.push(made);
      if (cid === _cid) _drawWrite();
    });
  }

  function postWritten() {
    var cid = _cid;
    if (!cid) return Promise.resolve();
    _readWrite();
    var d = _draft(cid);
    if (d.busy) return Promise.resolve();
    var words = asWords(d);
    var files = d.files.slice();
    var problem = problemWith(
      cid,
      words,
      files.map(f => f.pages),
    );
    if (problem) {
      d.msg = problem;
      _drawWrite();
      return Promise.resolve();
    }
    var at = cid;
    if (files.length) {
      d.busy = true;
      d.msg = '';
      _drawWrite();
    } else {
      // Words only: it waits in the outbox as Not Sent Yet; the sheet closes at once.
      delete _drafts[at];
      MC.dismissSheet();
    }
    return phoneBulletinPosted(at, words, files).then(function (out) {
      if (files.length) {
        d.busy = false;
        if (out.isDone) {
          letGoOfFiles(files);
          delete _drafts[at];
          MC.dismissSheet();
        } else {
          _readWrite(); // what was typed meanwhile
          d.msg = out.why || 'This was not posted. Try again.';
          if (at === _cid) _drawWrite();
        }
      } else if (!out.isDone && out.why && !readNotPosted(at).length && !_drafts[at]) {
        // Refused before it was kept: the words are back in the box.
        d.msg = out.why;
        _drafts[at] = d;
      }
      // Words only and refused by the server: they come back (readNotPosted), offered when the sheet opens.
      if (at === _cid) _drawFeed();
    });
  }

  /* ── A confirm whose main button is never under the tap that opened it ── */

  /**
   * A question in a sheet whose main button is never where the tap that
   * opened it was: of the two orders (main button first or last), the one
   * that keeps the tap point off the main button's resting place is drawn.
   *@param onOk given where the main button was tapped
   *@param [danger] red, for a delete
   */
  function _confirm(
    title: string,
    text: string,
    okLabel: string,
    onOk: (tap: { x: number; y: number } | null) => void,
    tap: { x: number; y: number } | null,
    cancelLabel?: string,
    danger?: boolean,
  ) {
    MC.presentSheet(
      '<div class="m-bulletin-sheet m-bulletin-confirm" role="dialog" aria-modal="true" aria-labelledby="m-bulletin-confirm-title">' +
        '<h2 class="m-bulletin-sheet-title" id="m-bulletin-confirm-title">' +
        esc(title) +
        '</h2><p class="m-bulletin-hint">' +
        esc(text) +
        '</p><div class="m-bulletin-confirm-acts">' +
        '<button type="button" class="m-bulletin-btn m-bulletin-confirm-ok' +
        (danger ? ' is-danger' : '') +
        '">' +
        esc(okLabel) +
        '</button>' +
        '<button type="button" class="m-bulletin-btn m-bulletin-confirm-cancel" data-m-bulletin="close">' +
        esc(cancelLabel || 'Cancel') +
        '</button></div></div>',
      { half: true },
    );
    var sheet = document.querySelector('#m-sheet-container .m-sheet') as HTMLElement | null;
    var acts = document.querySelector('#m-sheet-container .m-bulletin-confirm-acts');
    var ok = document.querySelector('#m-sheet-container .m-bulletin-confirm-ok') as HTMLButtonElement | null;
    var cancel = document.querySelector('#m-sheet-container .m-bulletin-confirm-cancel') as HTMLButtonElement | null;
    if (!sheet || !ok || !cancel || !acts) return;
    var box = sheet;
    var main = ok;
    // Where the main button rests once the sheet has slid up: the sheet sits on the bottom edge (its slide is not counted).
    var under = function () {
      if (!tap) return false;
      var r = main.getBoundingClientRect();
      var top = window.innerHeight - box.offsetHeight + (r.top - box.getBoundingClientRect().top);
      return tap.y >= top - 4 && tap.y <= top + r.height + 4 && tap.x >= r.left - 4 && tap.x <= r.right + 4;
    };
    if (under()) {
      acts.appendChild(ok); // the main button last: the two never overlap, so the tap is now off it
      if (under()) acts.insertBefore(ok, cancel);
    }
    var done = false;
    ok.onclick = function (ev: MouseEvent) {
      if (done) return;
      done = true;
      MC.dismissSheet();
      onOk(ev && (ev.clientX || ev.clientY) ? { x: ev.clientX, y: ev.clientY } : null);
    };
    cancel.focus({ preventScroll: true });
  }

  /* ── Take It Back and Delete ────────────────────────────────── */

  /**
   * Take It Back always ends with the bulletin gone or the teacher told. The
   * words are true for where it stands when OK is tapped: if that changed
   * since the question opened, the question is asked again with the new
   * words before anything is done.
   **/
  function _askTakeBack(cid: ClassId, key: string, tap: { x: number; y: number } | null) {
    var state = readTakeBack(cid, key);
    var sent = state === 'sent';
    _confirm(
      'Take It Back?',
      sent
        ? 'Students may already have seen it. It will be deleted.'
        : 'It will not be posted, and students will never see it.',
      sent ? 'Delete It' : 'Take It Back',
      function (okTap) {
        var now = readTakeBack(cid, key);
        // Moved on while the question was open: ask again in words that are true now (after this sheet has gone),
        // its main button kept off the place the first OK was tapped.
        if ((now === 'sent') !== sent && now !== 'none') return void setTimeout(_askTakeBack, 380, cid, key, okTap);
        _takeBackNow(cid, key, true);
      },
      tap,
      undefined,
      sent,
    );
  }

  function _takeBackNow(cid: ClassId, key: string, retry: boolean) {
    if (takeBack(cid, key)) return _drawFeed();
    if (!retry) {
      // Said on its card, as a refused delete is.
      var card = readPhoneBulletins(cid).filter(b => b.key === key)[0];
      if (card) _notes[card.id] = 'It could not be taken back. Open it and choose Delete This Bulletin.';
      return _drawFeed();
    }
    // Not known here yet (its answer has not been read): read the class, then try once more.
    askForBulletins(cid)
      .then(() => _takeBackNow(cid, key, false))
      .catch(reportError);
  }

  var _notes: Record<string, string> = {}; // bulletin id → the plain sentence of a refused delete (or a Take It Back that could not be done), on its card

  /**
   * Delete a sent bulletin: gone from the feed at once (and while it waits in the outbox); a refusal brings it back with its sentence.
   **/
  function _deleteNow(cid: ClassId, id: BulletinId) {
    delete _notes[id];
    removeBulletin(cid, id)
      .then(function (out) {
        if (!out.isDone) _notes[id] = out.why || 'It could not be deleted.';
        if (cid === _cid) _drawFeed();
      })
      .catch(reportError);
    _drawFeed();
  }

  /** A delete refused, while the page was closed too: its sentence goes on the card, and the outbox forgets it.*/
  function _noteRefusedDeletes(cid: ClassId) {
    takeRefusedDeletes(cid).forEach(function (e) {
      _notes[e.id] = _notes[e.id] || e.why;
    });
  }

  /* ── Events ─────────────────────────────────────────────────── */

  function _bind() {
    if (_bound) return;
    _bound = true;
    document.addEventListener('click', _onClick);
    document.addEventListener('click', _onBubbleTap);
    document.addEventListener('change', _onChange);
    // ⋯, Edit and Save (bulletins-edit.js) use the sheet and the feed through these.
    W.MBulletinsEdit.use({
      cid: () => _cid,
      bulletinOf: _bulletinOf,
      readWrite: _readWrite,
      drawWrite: _drawWrite,
      drawFeed: _drawFeed,
      notes: _notes,
    });
  }

  function _onClick(e: MouseEvent) {
    var el =
      e.target && (e.target as Element).closest
        ? (e.target as Element).closest<HTMLButtonElement>('[data-m-bulletin]')
        : null;
    if (!el || el.disabled) return;
    var what = el.getAttribute('data-m-bulletin');
    if (what === 'photo') return openCamera();
    if (what === 'write') return openWrite();
    if (what === 'seen') return openSeen(el.getAttribute('data-id') || '');
    if (what === 'close') return MC.dismissSheet();
    if (what === 'again') return _showAgain();
    if (what === 'observe-these') return _observeThese();
    if (what === 'show-seen') return _toggleSeen();
    const cid = _cid;
    if (!cid) return;
    if (what === 'kind') {
      _readWrite();
      _draft(cid).kind = el.getAttribute('data-kind') === 'reminder' ? 'reminder' : 'announcement';
      return _drawWrite();
    }
    if (what === 'add-link') {
      _readWrite();
      _draft(cid).linkOn = true;
      _drawWrite();
      var url = document.getElementById('m-bulletin-link-url');
      if (url) url.focus();
      return;
    }
    if (what === 'drop-file') {
      _readWrite();
      letGoOfFiles(_draft(cid).files.splice(Number(el.getAttribute('data-i')) || 0, 1));
      return _drawWrite();
    }
    if (what === 'post') return postWritten();
    var tap = typeof e.clientX === 'number' && (e.clientX || e.clientY) ? { x: e.clientX, y: e.clientY } : null;
    if (what === 'put-back') return _putBack(el.getAttribute('data-key') || '', tap);
    if (what === 'drop-returned') {
      _readWrite();
      dropReturned(cid, el.getAttribute('data-key') || '');
      return _drawWrite();
    }
    if (what === 'take-back') return _askTakeBack(cid, el.getAttribute('data-key') || '', tap);
    if (what === 'delete') {
      var id = toBulletinId(el.getAttribute('data-id'));
      return _confirm(
        'Delete This Bulletin?',
        'It is removed from every student’s phone, with who has seen it. This cannot be undone.',
        'Delete',
        function () {
          _deleteNow(cid, id);
        },
        tap,
        undefined,
        true,
      );
    }
  }

  /** A tap on a bubble or its full-size page: the reminder's bar, a page, a link (bulletins-bubbles.js).*/
  function _onBubbleTap(e: Event) {
    var el =
      e.target && (e.target as Element).closest
        ? (e.target as Element).closest<HTMLButtonElement>('.m-bubbles [data-act]')
        : null;
    if (el && !el.disabled && W.MBulletinBubbles.press(el)) e.preventDefault();
  }

  function _onChange(e: Event) {
    var input = e.target as HTMLInputElement | null;
    if (!input || !input.classList || !input.classList.contains('m-bulletin-file-input')) return;
    var file = input.files && input.files[0];
    input.value = '';
    if (file) addFile(file);
  }

  return {
    on: on,
    boot: boot,
    tab: tab,
    render: render,
    shown: shown,
    left: left,
    refresh: refresh,
    openSeen: openSeen,
    openCamera: openCamera,
    closeCamera: closeCamera,
    takePhoto: takePhoto,
    postPhoto: postPhoto,
    openWrite: openWrite,
    addFile: addFile,
    postWritten: postWritten,
    // The model, for the tests.
    feedModel: feedModel,
    kindLabel: kindLabel,
    seenLine: seenLine,
    dayLabel: dayLabel,
    dayText: dayText,
  };
})();

window.MBulletins = MBulletins; // bridge until the classic files that read it import it
