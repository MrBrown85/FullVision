// What the Mac's web view runs to read a Word file (scripts/build-door-pack.mjs): the web's own reader, which needs a
// browser's parser. mammoth and fflate are packed before it.
// writing-rule.ts reads the model as it loads.
import '../../shared/writing-model.ts';
import '../../shared/writing-rule.ts';
import '../../shared/writing-marks-rule.ts';
import '../../shared/writing-paste-lines.ts';
import '../../shared/writing-paste.ts';
import '../../shared/word-equations.ts';
import { WordWriting } from '../../shared/word-writing.ts';

const base64 = bytes => {
  let text = '';
  for (let at = 0; at < bytes.length; at += 32768) text += String.fromCharCode(...bytes.subarray(at, at + 32768));
  return btoa(text);
};

/** `data`: the file, as base64. Answers the writing, or why it can't be read, and the pictures in it. */
globalThis.readWord = async (name, data) => {
  const bytes = Uint8Array.from(atob(data), letter => letter.charCodeAt(0));
  const { pictures, ...word } = await WordWriting.convert(new File([bytes], name));
  const all = Array.isArray(pictures) ? pictures.map(picture => base64(picture.bytes)) : [];
  return { word: JSON.stringify(word), pictures: all };
};
