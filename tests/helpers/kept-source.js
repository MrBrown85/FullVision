/** A shared file's text without the parts only the old computer app uses, which are marked in it and go with teacher/. Once
    they are gone it is the text as it stands. */
const MARKED = /^ *\/\/ old-app-only: start\n[\s\S]*?^ *\/\/ old-app-only: end\n/gm;
export const keptSource = text => text.replace(MARKED, '');
