export default {
  what: 'an earlier script the tool takes for commented out (<!--> is a whole comment to a browser)',
  base: {
    'early.js': 'let helper = 1;\n',
    'main.js': 'function helper() { return "ok"; }\nwindow.out = "main ran";\n',
    'page.html':
      '<!doctype html>\n<html><body>\n<!--><script src="early.js"></script><!-- end -->\n<script src="main.js"></script>\n</body></html>\n',
  },
  head: {
    'main.js': 'window.out = "main ran";\n',
    'piece.js': 'function helper() { return "ok"; }\n',
    'page.html':
      '<!doctype html>\n<html><body>\n<!--><script src="early.js"></script><!-- end -->\n<script src="piece.js"></script>\n<script src="main.js"></script>\n</body></html>\n',
  },
};
