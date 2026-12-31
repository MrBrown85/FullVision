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
  const MAX = 100 * 1024 * 1024; // the most an audio file may be (plan, call 5)
  const AUDIO = 'mp3 m4a wav wave ogg oga opus webm aac flac aif aiff'.split(' ');
  const VIDEO = 'mp4 mov m4v mkv avi 3gp mpg mpeg'.split(' ');
  const PROJECT = 'band logicx logic aup aup3 ptx flp als cpr sesx rpp mmpz'.split(' ');
  const MIME: Record<string, string> = {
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
  const ACCEPT =
    'audio/*,video/*,' +
    AUDIO.concat(['mp4', 'mov', 'm4v', 'band'])
      .map(e => '.' + e)
      .join(',');

  function extOf(name: string) {
    const m = /\.([A-Za-z0-9]+)$/.exec(String(name || '').trim());
    return m ? m[1].toLowerCase() : '';
  }

  /** What a file is: { kind: 'audio' | 'video' | 'project' | 'big' | 'empty' | 'other', ext }.*/
  function classify(f: { name?: string; type?: string; size?: number }) {
    const ext = extOf(f.name || '');
    const type = String(f.type || '').toLowerCase();
    const size = Number(f.size) || 0;
    let kind = 'other';
    if (PROJECT.indexOf(ext) >= 0) kind = 'project';
    else if (type.indexOf('audio/') === 0 || AUDIO.indexOf(ext) >= 0)
      kind = type.indexOf('video/') === 0 ? 'video' : 'audio';
    else if (type.indexOf('video/') === 0 || VIDEO.indexOf(ext) >= 0) kind = 'video';
    if (kind === 'other' || kind === 'project') return { kind: kind, ext: ext };
    if (size <= 0) return { kind: 'empty', ext: ext };
    if (size > MAX) return { kind: 'big', ext: ext };
    return { kind: kind, ext: ext };
  }

  /** The type to store a chosen file under.*/
  function mimeOf(f: { name?: string; type?: string }) {
    const type = String(f.type || '').toLowerCase();
    if (type.indexOf('audio/') === 0) return type;
    return MIME[extOf(f.name || '')] || 'audio/mpeg';
  }

  /** "284 MB", "1.2 MB", "850 KB".*/
  function sizeText(bytes: number) {
    const mb = bytes / (1024 * 1024);
    if (mb >= 10) return Math.round(mb) + ' MB';
    if (mb >= 1) {
      const tenths = Math.round(mb * 10);
      return Math.floor(tenths / 10) + '.' + (tenths % 10) + ' MB';
    }
    return Math.max(1, Math.round(bytes / 1024)) + ' KB';
  }

  const WORDS: Record<string, { title: string; text: string; steps?: string[] }> = {
    project: {
      title: 'Export the Song First',
      text: 'A GarageBand project is not a sound yet. Turn it into one:',
      steps: [
        'In GarageBand, open your song, then tap Share and Song. On a Mac, choose Share and Export Song to Disk.',
        'Choose MP3 or AAC, and save it to Files. On a Mac, save it to your Desktop.',
        'Return here and choose the exported file.',
      ],
    },
    empty: { title: 'File Empty', text: 'Choose a file that contains sound.' },
    video: {
      title: 'Video Sound Not Read',
      text: 'Export just the sound as an MP3 or M4A, then choose that file.',
    },
    unreadable: {
      title: 'File Not Opened',
      text: 'Export it as an MP3 or M4A, then choose it again.',
    },
    // Slice A12: a part is at most 3 hours (the server's MAX_PART_MS).
    long: {
      title: 'Recording Too Long',
      text: 'One part can be up to 3 hours. Add it in shorter parts.',
    },
    // Slice A12: on a phone or tablet a compressed file is never decoded whole, so over 100 MB it cannot be sent.
    phone: {
      title: 'Upload From a Computer',
      text: 'This file is too long to upload from a phone. Upload it from a computer, or choose a shorter part.',
    },
    other: {
      title: 'Not an Audio File',
      text: 'Choose an MP3, M4A, WAV, OGG, WEBM, AAC or FLAC file.',
    },
  };

  /**
   * What to tell a student about a file that cannot be used: a title, a sentence and, for a project, the steps.
   * @param kind big | project | other | empty | video | unreadable | long | phone | ipad*/
  function words(kind: string, size: number): { title: string; text: string; steps?: string[] } {
    if (kind === 'big')
      return {
        title: 'File Too Large',
        text:
          'It is ' +
          sizeText(size || MAX) +
          ', and the limit is 100 MB. Export it again as an MP3 or M4A, or in shorter parts, then choose it again.',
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
