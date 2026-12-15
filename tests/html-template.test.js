/**
 * html`…`, raw() and setHtml() in shared/html.js (docs/screens.md): every value escaped for the place it sits,
 * trusted markup only when marked, and a refusal wherever escaping cannot make a value safe.
 * Prettier leaves the markup in html`…` as written (.prettierrc), so each case here is the template as it reads.
 */
import { describe, expect, it } from 'vitest';
import { parseHTML } from 'linkedom';
import { readFileSync } from 'node:fs';
import { html, raw, setHtml, SafeHtml, esc } from '../shared/html.js';

// Strings that have broken out of a place in a page before: tags, quotes of both kinds, entities, a closing tag.
const NASTY = [
  '<script>alert(1)</script>',
  '<img src=x onerror=alert(1)>',
  '"><img src=x onerror=alert(1)>',
  "'><img src=x onerror=alert(1)>",
  '" onmouseover="alert(1)',
  "' onmouseover='alert(1)",
  '&lt;b&gt;',
  '&amp;',
  '</textarea><b>x</b>',
  '<!-- x -->',
  '-->',
  '`${x}`',
  'Zoë & Ånn',
];

function body(markup) {
  const { document } = parseHTML('<!DOCTYPE html><html><body>' + String(markup) + '</body></html>');
  return document.body;
}

describe('html`…`: text', () => {
  it('escapes every value as esc does', () => {
    for (const s of NASTY) {
      expect(String(html`<p>${s}</p>`)).toBe('<p>' + esc(s) + '</p>');
      const b = body(html`<p>${s}</p>`);
      expect(b.querySelectorAll('*').length).toBe(1);
      expect(b.querySelector('p').textContent).toBe(s);
    }
  });

  it('prints nothing for null, undefined, false and NaN; 0 and true print as text', () => {
    expect(String(html`<b>${null}${undefined}${false}${NaN}</b>`)).toBe('<b></b>');
    expect(String(html`<b>${0}</b>`)).toBe('<b>0</b>');
    expect(String(html`<b>${true}</b>`)).toBe('<b>true</b>');
    expect(String(html`<b>${''}</b>`)).toBe('<b></b>');
  });

  it('joins an array with nothing between, escaping text and keeping html`…` as it is', () => {
    const names = ['Ann', '<Bo>'];
    expect(String(html`<ul>${names.map(n => html`<li>${n}</li>`)}</ul>`)).toBe(
      '<ul><li>Ann</li><li>&lt;Bo&gt;</li></ul>',
    );
    expect(String(html`${['a', ['<b>', html`<i>c</i>`], null]}`)).toBe('a&lt;b&gt;<i>c</i>');
    expect(String(html`<ul>${[]}</ul>`)).toBe('<ul></ul>');
  });

  it('nests html`…` and raw() as they are, and a condition reads as nothing when false', () => {
    const icon = raw('<svg aria-hidden="true"></svg>');
    const on = true;
    const off = false;
    expect(String(html`<button>${icon}Say No</button>`)).toBe('<button><svg aria-hidden="true"></svg>Say No</button>');
    expect(String(html`<p>${on && html`<em>Late</em>`}${off && html`<em>IEP</em>`}</p>`)).toBe('<p><em>Late</em></p>');
  });

  it('escapes in a comment and in a textarea, which cannot hold markup', () => {
    expect(String(html`<!-- ${'-->'} -->`)).toBe('<!-- --&gt; -->');
    const b = body(html`<textarea>${'</textarea><b>x</b>'}</textarea>`);
    expect(b.querySelector('b')).toBeNull();
  });

  it('works out each template once and gives each call its own values', () => {
    const row = n => html`<i title="${n}">${n}</i>`;
    expect(['a', '"', '<'].map(n => String(row(n)))).toEqual([
      '<i title="a">a</i>',
      '<i title="&quot;">&quot;</i>',
      '<i title="&lt;">&lt;</i>',
    ]);
  });

  it('is a SafeHtml whose text is its markup', () => {
    const v = html`<b>${'x'}</b>`;
    expect(v).toBeInstanceOf(SafeHtml);
    expect(v.toString()).toBe('<b>x</b>');
    expect(`${v}`).toBe('<b>x</b>');
  });
});

describe('html`…`: attributes', () => {
  it('keeps a value inside double or single quotes, whatever it holds', () => {
    for (const s of NASTY) {
      for (const view of [html`<a title="${s}">x</a>`, html`<a title='${s}'>x</a>`, html`<a title="Hi ${s}!">x</a>`]) {
        const b = body(view);
        const a = b.querySelector('a');
        expect(b.querySelectorAll('*').length).toBe(1);
        expect(a.attributes.length).toBe(1);
        expect(a.getAttribute('title')).toContain(s);
      }
    }
  });

  it('reads a > inside a quoted value as text, not the end of the tag', () => {
    expect(() => html`<a title="a>b" href=${'x'}>`).toThrow(/without quotes/);
    expect(String(html`<a title="a>b" href="${'x'}">`)).toBe('<a title="a>b" href="x">');
  });

  it('refuses a value in an attribute without quotes', () => {
    expect(() => html`<a href=${'x onclick=alert(1)'}>`).toThrow(/without quotes/);
    expect(() => html`<a class=big-${'x'}>`).toThrow(/without quotes/);
    expect(() => html`<a class = ${'x'}>`).toThrow(/without quotes/);
  });

  it('refuses a value in an on… attribute or srcdoc, where escaped text still runs', () => {
    expect(() => html`<b onclick="${'alert(1)'}">`).toThrow(/onclick/);
    expect(() => html`<b ONMouseOver="go(${'1'})">`).toThrow(/onmouseover/);
    expect(() => html`<iframe srcdoc="${'<script>x</script>'}"></iframe>`).toThrow(/srcdoc/);
  });

  it('turns a link that would run script into about:invalid', () => {
    const bad = ['javascript:alert(1)', ' JaVa\tScRipt:alert(1)', 'vbscript:x', 'data:text/html,<script>x</script>'];
    for (const url of bad) {
      expect(String(html`<a href="${url}">x</a>`)).toBe('<a href="about:invalid">x</a>');
      expect(String(html`<img src='${url}'>`)).toBe("<img src='about:invalid'>");
      expect(String(html`<form action="${url}"></form>`)).toBe('<form action="about:invalid"></form>');
    }
    const good = ['https://fullvision.ca/help', '/s/?c=1&d=2', '#top', 'mailto:a@b.ca', 'data:image/png;base64,AAAA'];
    for (const url of good) expect(String(html`<a href="${url}">x</a>`)).toBe('<a href="' + esc(url) + '">x</a>');
    // A value after a fixed start cannot change the link's scheme.
    expect(String(html`<a href="/s/${'javascript:x'}">x</a>`)).toBe('<a href="/s/javascript:x">x</a>');
  });

  it('between attributes takes attribute names, raw() and html`…`, and refuses anything else', () => {
    expect(String(html`<button ${'disabled'}>x</button>`)).toBe('<button disabled>x</button>');
    expect(String(html`<button ${false} ${null}>x</button>`)).toBe('<button  >x</button>');
    expect(String(html`<b ${raw('data-x="1"')}>`)).toBe('<b data-x="1">');
    expect(() => html`<b ${'x onclick=alert(1)'}>`).toThrow(/between attributes/);
    expect(() => html`<b ${'"'}>`).toThrow(/between attributes/);
    expect(() => html`<b class="a" ${'>'}>`).toThrow(/between attributes/);
  });

  it("refuses a value in an attribute whose name was built from a value, but a data- name's is fine", () => {
    expect(() => html`<b ${'on'}click="${'alert(1)'}">`).toThrow(/name is a value/);
    expect(String(html`<b data-${'sid'}="${'s1'}">`)).toBe('<b data-sid="s1">');
  });
});

describe('html`…`: places a value can never go', () => {
  it("refuses a tag's name", () => {
    expect(() => html`<${'script'}>`).toThrow(/tag's name/);
    expect(() => html`</${'div'}>`).toThrow(/tag's name/);
  });

  it('refuses the inside of <script> and <style>, and allows text again after them', () => {
    expect(() => html`<script>var x = ${'1'};</script>`).toThrow(/<script>/);
    expect(() => html`<style>.a { color: ${'red'} }</style>`).toThrow(/<style>/);
    expect(String(html`<style>.a{}</style><p>${'<b>'}</p>`)).toBe('<style>.a{}</style><p>&lt;b&gt;</p>');
  });
});

describe('raw() and setHtml()', () => {
  it('raw() marks markup as it is; nothing is empty', () => {
    expect(String(raw('<b>x</b>'))).toBe('<b>x</b>');
    expect(String(raw(null))).toBe('');
    expect(String(raw(false))).toBe('');
    const v = html`<b></b>`;
    expect(raw(v)).toBe(v);
  });

  it('setHtml() puts a SafeHtml in an element and refuses plain text', () => {
    const b = body('<div id="box">old</div>');
    const box = b.querySelector('#box');
    setHtml(box, html`<p>${'<i>Ann</i>'}</p>`);
    expect(box.innerHTML).toBe('<p>&lt;i&gt;Ann&lt;/i&gt;</p>');
    expect(() => setHtml(box, '<img src=x onerror=alert(1)>')).toThrow(TypeError);
    expect(box.innerHTML).toBe('<p>&lt;i&gt;Ann&lt;/i&gt;</p>');
  });

  it('is on window for the classic files, as esc is', () => {
    expect(window.html).toBe(html);
    expect(window.raw).toBe(raw);
    expect(window.setHtml).toBe(setHtml);
  });
});

describe("docs/screens.md's example", () => {
  // The example in the doc runs as written: its view escapes, and its buttons change the state and draw again.
  const doc = readFileSync('docs/screens.md', 'utf-8');
  const code = doc.match(/```js\n([\s\S]*?)```/)[1];
  const make = new Function(
    'html',
    'setHtml',
    code.replace(/^import .*$/m, '').replace(/^export /gm, '') + '\nreturn { view, mount };',
  );
  const { view, mount } = make(html, setHtml);

  it('draws from the state, hides a row on Hide and brings it back on Show All', () => {
    const { document } = parseHTML('<!DOCTYPE html><html><body><div id="list"></div></body></html>');
    const el = document.querySelector('#list');
    const press = sel =>
      el.querySelector(sel).dispatchEvent(new document.defaultView.Event('click', { bubbles: true }));
    mount(el, [
      { id: 's1', name: '<Ann>' },
      { id: 's2', name: 'Bo' },
    ]);
    expect(el.querySelectorAll('li').length).toBe(2);
    expect(el.querySelector('li span').textContent).toBe('<Ann>');
    press('[data-sid="s1"] [data-action="hide"]');
    expect([...el.querySelectorAll('li')].map(li => li.getAttribute('data-sid'))).toEqual(['s2']);
    expect(el.querySelector('[data-action="showAll"]').textContent).toBe('Show All 1');
    press('[data-action="showAll"]');
    expect(el.querySelectorAll('li').length).toBe(2);
    expect(el.querySelector('[data-action="showAll"]')).toBeNull();
    expect(String(view({ students: [{ id: 's1', name: '<Ann>' }], hidden: new Set() }))).toContain('&lt;Ann&gt;');
  });
});
