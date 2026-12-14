export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = !!v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function panel(titre, hint, ...children) {
  return h('div', { class: 'panel' },
    h('h2', {}, titre),
    hint ? h('p', { class: 'hint' }, hint) : null,
    ...children);
}

export function table(headers, rows, opts = {}) {
  const thead = h('thead', {}, h('tr', {}, headers.map((x) => h('th', { class: x.num ? 'num' : '' }, x.label))));
  const tbody = h('tbody', {}, rows.map((r) => h('tr', { class: r.class || '' },
    headers.map((x) => h('td', { class: x.num ? 'num' : '' }, r[x.key] ?? '')))));
  return h('table', {}, thead, tbody);
}

export function alert(msg, type = 'info') {
  return h('div', { class: `alert ${type}` }, msg);
}

export function empty(msg) {
  return h('p', { class: 'muted' }, msg);
}
