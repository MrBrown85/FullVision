// @ts-check
/* rec-file-kind.js — what a chosen file is, and what to say when it cannot be
   used (docs/plans/audio-submissions-plan.md, slice A3, "Choose an Audio
   File"; call 5). Pure: no page, no storage. A file is audio (mp3, m4a, wav,
   ogg, webm, aac, flac), a video (its sound is kept and nothing else, where
   the device can read it), a project of a music program (GarageBand's own
   file is no sound yet: the steps to export one), too big, empty, or
   something else. The words are plain sentences with the way out in them. */
export const RecFileKind = (function () {
  'use strict';
  var MAX = 100 * 1024 * 1024; // the most an audio file may be (plan, call 5)
  var AUDIO = 'mp3 m4a wav wave ogg oga opus webm aac flac aif aiff'.split(' ');
  var VIDEO = 'mp4 mov m4v mkv avi 3gp mpg mpeg'.split(' ');
  var PROJECT = 'band logicx logic aup aup3 ptx flp als cpr sesx rpp mmpz'.split(' ');
  /** @type {Record<string, string>} */
  var MIME = {
    mp3: 'audio/mpeg',
    m4a: 'audio/mp4',
    aac: 'audio/aac',
    wav: 'audio/wav',
    wave: 'audio/wav',
    ogg: 'audio/ogg',
    oga: 'audio/ogg',
    opus: 'audio/ogg',
    webm: 'audio/webm',
    flac: 'audio/flac',
    aif: 'audio/aiff',
    aiff: 'audio/aiff',
  };
  /** What a chooser may offer: every audio and video type, and the GarageBand file so its steps can be shown. */
  var ACCEPT =
    'audio/*,video/*,' +
    AUDIO.concat(['mp4', 'mov', 'm4v', 'band'])
      .map(e => '.' + e)
      .join(',');

  /** @param {string} name */
  function extOf(name) {
    var m = /\.([A-Za-z0-9]+)$/.exec(String(name || '').trim());
    return m ? m[1].toLowerCase() : '';
  }

  /** What a file is: { kind: 'audio' | 'video' | 'project' | 'big' | 'empty' | 'other', ext }. @param {{ name?: string, type?: string, size?: number }} f */
  function classify(f) {
    var ext = extOf(f.name || '');
    var type = String(f.type || '').toLowerCase();
    var size = Number(f.size) || 0;
    var kind = 'other';
    if (PROJECT.indexOf(ext) >= 0) kind = 'project';
    else if (type.indexOf('audio/') === 0 || AUDIO.indexOf(ext) >= 0)
      kind = type.indexOf('video/') === 0 ? 'video' : 'audio';
    else if (type.indexOf('video/') === 0 || VIDEO.indexOf(ext) >= 0) kind = 'video';
    if (kind === 'other' || kind === 'project') return { kind: kind, ext: ext };
    if (size <= 0) return { kind: 'empty', ext: ext };
    if (size > MAX) return { kind: 'big', ext: ext };
    return { kind: kind, ext: ext };
  }

  /** The type to store a chosen file under. @param {{ name?: string, type?: string }} f */
  function mimeOf(f) {
    var type = String(f.type || '').toLowerCase();
    if (type.indexOf('audio/') === 0) return type;
    return MIME[extOf(f.name || '')] || 'audio/mpeg';
  }

  /** "284 MB", "1.2 MB", "850 KB". @param {number} bytes */
  function sizeText(bytes) {
    var mb = bytes / (1024 * 1024);
    if (mb >= 10) return Math.round(mb) + ' MB';
    if (mb >= 1) {
      var tenths = Math.round(mb * 10);
      return Math.floor(tenths / 10) + '.' + (tenths % 10) + ' MB';
    }
    return Math.max(1, Math.round(bytes / 1024)) + ' KB';
  }

  /** @type {Record<string, { title: string, text: string, steps?: string[] }>} */
  var WORDS = {
    project: {
      title: 'Export Your Song First',
      text: 'A GarageBand project is not a sound yet. Turn it into one:',
      steps: [
        'In GarageBand, open your song, then tap Share and Song. On a Mac, choose Share and Export Song to Disk.',
        'Choose MP3 or AAC, and save it to Files. On a Mac, save it to your Desktop.',
        'Come back here and choose that file.',
      ],
    },
    empty: { title: 'That File Is Empty', text: 'Choose a file that has sound in it.' },
    video: {
      title: 'We Could Not Read the Sound in That Video',
      text: 'Export just the sound as an MP3 or M4A, then choose that file.',
    },
    unreadable: {
      title: 'This Device Could Not Open That File',
      text: 'Export it as an MP3 or M4A, then choose it again.',
    },
    // Slice A12: a part is at most 3 hours (the server's MAX_PART_MS).
    long: {
      title: 'That Recording Is Too Long',
      text: 'One part can be up to 3 hours. Send it in shorter parts.',
    },
    // Slice A12: on a phone or tablet a compressed file is never decoded whole, so over 100 MB it cannot be sent.
    phone: {
      title: 'Send This One From a Computer',
      text: 'This one is too long to send from a phone. Send it from a computer, or send a shorter part.',
    },
    other: {
      title: 'That Is Not an Audio File',
      text: 'Choose a file that holds sound: MP3, M4A, WAV, OGG, WEBM, AAC or FLAC.',
    },
  };

  /**
   * What to tell a student about a file that cannot be used: a title, a sentence and, for a project, the steps.
   * @param {string} kind big | project | other | empty | video | unreadable | long | phone | ipad @param {number} [size]
   * @returns {{ title: string, text: string, steps?: string[] }}
   */
  function words(kind, size) {
    if (kind === 'big')
      return {
        title: 'That File Is Too Big',
        text:
          'It is ' +
          sizeText(size || MAX) +
          ', and 100 MB is the most we can take. Export it again as an MP3 or M4A, or send it in shorter parts, then choose it again.',
      };
    if (kind === 'ipad')
      return { title: WORDS.phone.title, text: WORDS.phone.text.replace('from a phone', 'from an iPad') };
    return WORDS[kind] || WORDS.other;
  }

  return {
    MAX: MAX,
    ACCEPT: ACCEPT,
    classify: classify,
    mimeOf: mimeOf,
    sizeText: sizeText,
    words: words,
    extOf: extOf,
  };
})();

window.RecFileKind = RecFileKind; // bridge until the classic files that read it import it
