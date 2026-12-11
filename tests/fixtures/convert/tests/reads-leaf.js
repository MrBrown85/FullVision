// A test that runs a file's text itself, without appSource(): it would throw on `export`.
import { readFileSync } from 'node:fs';
import { runInThisContext } from 'node:vm';

runInThisContext(readFileSync('shared/leaf.js', 'utf8'));
