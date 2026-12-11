import { describe, expect, it } from 'vitest';
import { appSource } from './helpers/app-source.js';
import { runInThisContext } from 'vm';

const load = file => runInThisContext(appSource(file), { filename: file });
load('s/rec-file-kind.js');
const K = () => window.RecFileKind;
const MB = 1024 * 1024;

describe('what a chosen file is', () => {
  it('knows the audio a phone or a computer makes', () => {
    for (const name of ['a.mp3', 'a.M4A', 'a.wav', 'a.ogg', 'a.webm', 'a.aac', 'a.flac', 'a.opus'])
      expect(K().classify({ name, type: '', size: MB }).kind, name).toBe('audio');
    expect(K().classify({ name: 'x', type: 'audio/mpeg', size: MB }).kind).toBe('audio');
  });
  it('knows a video, which keeps only its sound', () => {
    expect(K().classify({ name: 'class.mp4', type: 'video/mp4', size: MB }).kind).toBe('video');
    expect(K().classify({ name: 'class.MOV', type: '', size: MB }).kind).toBe('video');
  });
  it('knows a music program project, which needs its steps', () => {
    expect(K().classify({ name: 'My Song.band', type: '', size: 5 * MB }).kind).toBe('project');
    expect(K().classify({ name: 'song.logicx', type: '', size: 5 * MB }).kind).toBe('project');
  });
  it('says too big over 100 MB, for audio and video, and not before', () => {
    expect(K().classify({ name: 'a.wav', type: 'audio/wav', size: 100 * MB }).kind).toBe('audio');
    expect(K().classify({ name: 'a.wav', type: 'audio/wav', size: 100 * MB + 1 }).kind).toBe('big');
    expect(K().classify({ name: 'a.mp4', type: 'video/mp4', size: 284 * MB }).kind).toBe('big');
  });
  it('says empty for a file with nothing in it', () => {
    expect(K().classify({ name: 'a.mp3', type: 'audio/mpeg', size: 0 }).kind).toBe('empty');
  });
  it('says other for anything else, whatever its size', () => {
    expect(K().classify({ name: 'essay.docx', type: 'application/msword', size: MB }).kind).toBe('other');
    expect(K().classify({ name: 'photo.jpg', type: 'image/jpeg', size: 500 * MB }).kind).toBe('other');
    expect(K().classify({ name: 'noext', type: '', size: 10 }).kind).toBe('other');
  });
});

describe('words', () => {
  it('writes sizes the way the board does', () => {
    expect(K().sizeText(284 * MB)).toBe('284 MB');
    expect(K().sizeText(1.2 * MB)).toBe('1.2 MB');
    expect(K().sizeText(850 * 1024)).toBe('850 KB');
    expect(K().sizeText(10)).toBe('1 KB');
  });
  it('gives the way out for a file that is too big and the steps for a project', () => {
    expect(K().words('big', 143 * MB).text).toMatch(/143 MB.*100 MB.*MP3 or M4A/);
    expect(K().words('project').steps).toHaveLength(3);
    expect(K().words('other').title).toBe('That Is Not an Audio File');
  });
  it('gives the stored type of a chosen file', () => {
    expect(K().mimeOf({ name: 'a.m4a', type: '' })).toBe('audio/mp4');
    expect(K().mimeOf({ name: 'a.wav', type: 'audio/x-wav' })).toBe('audio/x-wav');
  });
});
