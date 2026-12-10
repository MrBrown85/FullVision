// A small module as the bridge writes one: it imports, exports, and keeps its old global name.
import { twice } from './helper.js';

export const Doubler = (function () {
  'use strict';
  function run(n) {
    if (typeof twice === 'function' && typeof NotLoadedYet === 'undefined') return twice(n);
    var a = 1,
      b = 2;
    return a + b;
  }
  return { run: run };
})();

window.Doubler = Doubler;
