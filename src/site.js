// 全站唯一的脚本：筛选、对阵、并排对比、点开才加载的游戏。没有依赖。
{
  const $ = (s, r = document) => r.querySelector(s); const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter((k) => k != null)); return e; };
  const bundled = !!$('template[data-page]');
  const pending = {}; // 预览版没有查询参数，按钮带的预选项放这里
  const params = () => (bundled ? new URLSearchParams(pending) : new URLSearchParams(location.search));
  const remember = (o) => { if (bundled) return; const p = new URLSearchParams(Object.entries(o).filter(([, v]) => v)); history.replaceState(null, '', location.pathname + (String(p) ? `?${p}` : '') + location.hash); };
  const fill = (s, vars) => String(s ?? '').replace(/\{(\w+)\}/g, (_, name) => (vars[name] == null ? '' : String(vars[name])));

  function filters(root) {
    for (const form of $$('form[data-filter]', root)) {
      const items = $$(`#${form.dataset.filter} [data-item]`, root); const msg = $('.empty-msg', root); const start = params();
      for (const [k, v] of start) { const f = form.elements[k]; if (!f) continue; if (f instanceof RadioNodeList) { if ([...f].some((r) => r.value === v)) f.value = v; } else f.value = v; }
      const apply = () => {
        const want = Object.fromEntries(new FormData(form)); let n = 0; const q = (want.text ?? '').trim().toLowerCase();
        for (const it of items) { const ok = Object.entries(want).every(([k, v]) => !v || (k === 'text' ? it.dataset.text.includes(q) : it.dataset[k] === v)); it.hidden = !ok; n += ok; }
        $('[data-count]', form).textContent = n; if (msg) msg.hidden = n > 0; remember(want);
        // 旧版本的作品平时收着，筛到了才打开
        for (const d of $$(`#${form.dataset.filter} details`, root)) { const hit = $$('[data-item]', d).some((it) => !it.hidden); d.hidden = !hit; if (hit && Object.values(want).some(Boolean)) d.open = true; }
      };
      form.addEventListener('input', apply); form.addEventListener('submit', (e) => e.preventDefault()); if ([...start].length) apply();
    }
  }

  const CLS = { pass: 'hit', regression: 'off', fail: 'miss' };
  function lamps(rounds, points, ui) {
    const names = { pass: ui.lampHit, regression: ui.lampOff, fail: ui.lampMiss };
    const label = rounds.map((o, i) => `${fill(ui.lampRound, { n: i + 1, out: names[o] })}${o === 'pass' ? fill(ui.lampScore, { n: points[i] }) : ''}`).join(ui.lang === 'en' ? '; ' : '，');
    const s = el('span', { className: 'lamps', title: label }); s.setAttribute('role', 'img'); s.setAttribute('aria-label', label);
    rounds.forEach((o, i) => s.append(el('i', { className: `lamp ${CLS[o]}`, textContent: o === 'pass' ? points[i] : '' }))); for (let i = rounds.length; i < points.length; i++) s.append(el('i', { className: 'lamp unused' })); return s;
  }
  const num = (v) => (Number.isInteger(v) ? String(v) : String(+v.toFixed(2)));
  const dur = (s, ui) => (s < 90 ? fill(ui.seconds, { n: Math.round(s) }) : s < 5400 ? fill(ui.minutes, { n: (s / 60).toFixed(1) }) : fill(ui.hours, { n: (s / 3600).toFixed(1) }));
  const usd = (v) => (v < 0.1 ? `$${v.toFixed(3)}` : `$${v.toFixed(2)}`);
  const mean = (a, k) => (a.every((x) => x[k] != null) ? a.reduce((t, x) => t + x[k], 0) / a.length : null);

  function duel(root) {
    const box = $('[data-duel]', root); if (!box) return;
    const db = JSON.parse($('script', box).textContent); const ui = { lang: db.lang, ...db.ui }; const A = $('#duel-a', box); const B = $('#duel-b', box); const bankSel = $('#duel-bank', box); const out = $('[data-out]', box); const p = params();
    for (const [k, s] of [['a', A], ['b', B]]) if (db.contestants[p.get(k)]) s.value = p.get(k);
    if (db.banks[p.get('bank')]) bankSel.value = p.get('bank');
    // 没指定题库时，挑一个这两位都考过的；单带一位过来，先挑 TA 考过的
    const settle = (ok) => { if (!ok(bankSel.value)) bankSel.value = [...bankSel.options].map((o) => o.value).find(ok) ?? bankSel.value; };
    const has = (id) => (v) => !!db.banks[v].contestants[id];
    const shared = (x, y) => { const c = db.banks[bankSel.value].contestants; return db.banks[bankSel.value].tasks.filter((t) => c[x]?.[t] && c[y]?.[t]); };
    // 只带了一位选手过来时，替 TA 找一位共同考题最多的对手
    if (p.get('a') && !p.get('bank')) settle(has(A.value));
    if (p.get('a') && !p.get('b')) { const best = [...B.options].map((o) => o.value).filter((v) => v !== A.value).sort((x, y) => shared(A.value, y).length - shared(A.value, x).length)[0]; if (best) B.value = best; }
    const draw = () => {
      const c = db.banks[bankSel.value].contestants; const both = shared(A.value, B.value); out.className = 'duel-out'; out.replaceChildren(); remember({ a: A.value, b: B.value, bank: bankSel.options.length > 1 ? bankSel.value : '' });
      const face = (id) => $(`template[data-face="${CSS.escape(id)}"]`, box).content.cloneNode(true);
      if (A.value === B.value) { out.append(el('p', { textContent: ui.samePerson })); return; }
      const total = (id) => both.reduce((t, k) => t + c[id][k].points, 0); const a = total(A.value); const b = total(B.value);
      const row = el('div', { className: 'duel-row' }, el('div', {}, face(A.value)), el('div'), el('div', {}, face(B.value))); row.style.borderTop = 0; out.append(row);
      if (!both.length) { out.append(el('p', { textContent: fill(ui.noShared, { bank: bankSel.options[bankSel.selectedIndex].textContent }) })); return; }
      out.append(el('div', { className: 'duel-score' }, el('b', { textContent: num(a), className: a > b ? 'win' : '' }), el('span', { textContent: fill(ui.sharedN, { n: both.length }) }), el('b', { textContent: num(b), className: b > a ? 'win' : '' })));
      for (const t of both) {
        const side = (id) => { const at = c[id][t].attempts; const s = mean(at, 'seconds'); const u = mean(at, 'costUsd'); return el('div', {}, ...at.map((x) => (x.rounds ? lamps(x.rounds, db.banks[bankSel.value].tiers[t].points, ui) : el('b', { className: `tally ${x.passed === x.sat ? 'all' : x.passed ? '' : 'zero'}`, title: fill(ui.tallyLabel, { n: x.sat, pass: x.passed }), textContent: `${x.passed}/${x.sat}` }))), el('small', { textContent: [fill(ui.pointsN, { n: num(c[id][t].points) }), s != null && dur(s, ui), u != null && usd(u)].filter(Boolean).join(ui.lang === 'en' ? ', ' : '，') })); };
        out.append(el('div', { className: 'duel-row' }, side(A.value), el('div', {}, db.links[t] ? el('a', { href: db.links[t], textContent: t }) : el('b', { textContent: db.banks[bankSel.value].names[t] }), el('small', { textContent: db.banks[bankSel.value].tiers[t].name })), side(B.value)));
      }
      out.append(el('p', { textContent: `${a === b ? ui.tie : ''}${ui.duelAvg}` }));
    };
    const both = (v) => { const c = db.banks[v].contestants; return db.banks[v].tasks.some((t) => c[A.value]?.[t] && c[B.value]?.[t]); };
    for (const s of [A, B]) s.addEventListener('change', () => { settle(both); draw(); }); bankSel.addEventListener('change', draw);
    if (!p.get('bank')) settle(both); draw();
  }

  function startGame(btn) {
    // 一次只跑一个游戏，别的退回封面
    $$('iframe[data-running]').forEach((f) => f.replaceWith(f.cover));
    const f = el('iframe', { title: btn.dataset.title, src: btn.dataset.game }); f.setAttribute('sandbox', 'allow-scripts'); f.dataset.running = ''; f.cover = btn; f.onload = () => f.focus(); btn.replaceWith(f);
  }

  function compare(root) {
    const box = $('[data-compare]', root); if (!box) return;
    const db = JSON.parse($('script', box).textContent); const ui = db.ui; const sel = { a: $('#cmp-a', box), b: $('#cmp-b', box) }; const views = $('[data-views]', box); const p = params(); let ch; let view;
    const item = (id) => db.items.find((i) => i.id === id); const opts = (c) => [...c.shots.map((s) => [s.id, s.name]), c.view === 'page' ? ['play', ui.play] : ['film', ui.playFilm]];
    const draw = () => {
      for (const k of ['a', 'b']) {
        const it = item(sel[k].value); const slot = $(`[data-slot=${k}]`, box); const cap = $(`[data-cap=${k}]`, box); if (!it) continue; const first = it.shots[ch.shots[0].id] ?? Object.values(it.shots)[0];
        if (view === 'play') { const b = el('button', { type: 'button', className: 'play' }, el('img', { src: first, alt: '' }), el('span', { textContent: ch.cta ?? ui.playNow })); b.dataset.game = it.page; b.dataset.title = it.title; slot.replaceChildren(b); }
        else if (view === 'film') { const v = el('video', { src: it.film, poster: first, muted: true, loop: true, playsInline: true, controls: true }); slot.replaceChildren(v); }
        else slot.replaceChildren(it.shots[view] ? el('img', { src: it.shots[view], alt: `${it.title}${ui.lang === 'en' ? ', ' : '，'}${ch.shots.find((s) => s.id === view).name}` }) : el('p', { textContent: ui.noShot }));
        cap.replaceChildren(el('a', { href: it.url, textContent: it.title }), ` ${it.by}${ui.lang === 'en' ? ', ' : '，'}${it.version}${ui.lang === 'en' ? ', ' : '，'}${it.stage}`);
      }
      const [x, y] = [item(sel.a.value), item(sel.b.value)]; const mixed = $('[data-revs]', box); const why = []; if (x?.revision !== y?.revision) why.push(fill(ui.mixedRev, { a: x.version, b: y.version })); mixed.hidden = !why.length; mixed.textContent = why.length ? `${why.join('')}` : '';
      if (view === 'film') { const vs = $$('video', box); Promise.all(vs.map((v) => new Promise((r) => { if (v.readyState > 2) r(); else { v.addEventListener('canplay', r, { once: true }); setTimeout(r, 8000); } }))).then(() => { if (vs[0].isConnected) vs.forEach((v) => { v.currentTime = 0; v.play().catch(() => {}); }); }); }
      $$('button', views).forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === view)); remember({ a: sel.a.value, b: sel.b.value, view });
    };
    const open = (id, a, b, v) => {
      ch = db.challenges.find((c) => c.id === id); const list = db.items.filter((i) => i.challenge === id); $$('[data-ch]', box).forEach((x) => x.setAttribute('aria-pressed', x.dataset.ch === id));
      for (const k of ['a', 'b']) sel[k].replaceChildren(...list.map((i) => el('option', { value: i.id, textContent: `${i.title}${ui.lang === 'en' ? ' (' : '（'}${i.by}${list.some((o) => o.revision !== list[0].revision) ? fill(ui.optionRev, { n: i.revision }) : ''}${ui.lang === 'en' ? ')' : '）'}` })));
      sel.a.value = a && list.some((i) => i.id === a) ? a : list[0].id; sel.b.value = b && list.some((i) => i.id === b) ? b : (list.find((i) => i.id !== sel.a.value && i.revision === item(sel.a.value).revision) ?? list.find((i) => i.id !== sel.a.value) ?? list[0]).id;
      const o = opts(ch); view = o.some(([x]) => x === v) ? v : ch.view === 'page' ? o[1][0] : o[0][0];
      views.replaceChildren(...o.map(([x, t]) => { const btn = el('button', { type: 'button', textContent: t }); btn.dataset.v = x; btn.onclick = () => { view = x; draw(); }; return btn; })); draw();
    };
    sel.a.onchange = draw; sel.b.onchange = draw; $$('[data-ch]', box).forEach((b) => { b.onclick = () => open(b.dataset.ch); });
    open(item(p.get('a'))?.challenge ?? db.challenges[0].id, p.get('a'), p.get('b'), p.get('view'));
  }

  // 存成图片：把那张 SVG 画到画布上，导出 PNG
  function save(btn) {
    const svg = $('svg.scorecard', btn.closest('[data-shot], .mine')); const [, , w, h] = svg.getAttribute('viewBox').split(' ').map(Number); const copy = svg.cloneNode(true); copy.setAttribute('width', w); copy.setAttribute('height', h);
    const img = new Image(); img.onload = () => { const c = el('canvas', { width: w, height: h }); c.getContext('2d').drawImage(img, 0, 0, w, h); c.toBlob((b) => { const a = el('a', { href: URL.createObjectURL(b), download: `${btn.dataset.save}.png` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }); };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
  }

  function play(root) {
    const box = $('[data-play]', root); if (!box) return;
    const { totals, beat, marks } = JSON.parse($('script', box).textContent); const items = $$('.puzzles > li', box); const mine = $('.mine', box);
    const finish = () => {
      const ok = items.filter((li) => $('.options .right.picked', li)).length; const vars = { ok, n: totals.filter((x) => x < ok).length, same: totals.filter((x) => x === ok).length }; const said = totals.length ? fill(beat[vars.n ? 0 : vars.same ? 1 : 2], vars) : '';
      $('[data-score]', mine).textContent = fill($('[data-score]', mine).dataset.score, vars) + said;
      const holder = $('.shot', mine); holder.replaceChildren($('template', mine).content.cloneNode(true));
      for (const n of $$('text, tspan', holder)) for (const k of n.childNodes) if (k.nodeType === 3) k.data = fill(k.data, { ok, beat: said, ...Object.fromEntries(items.map((li, i) => [`m${i}`, marks[$('.options .right.picked', li) ? 0 : 1]])) });
      for (const n of $$('text', holder)) if (n.textContent === marks[1]) n.setAttribute('fill', '#ff7d74');
      mine.hidden = false; mine.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
    items.forEach((li) => $$('.options button', li).forEach((b, i, all) => {
      b.onclick = () => {
        const right = Number(li.dataset.answer); const v = $('.verdict', li); all.forEach((x, j) => { x.disabled = true; x.classList.toggle('right', j === right); }); b.classList.add('picked');
        v.textContent = i === right ? v.dataset.hit : v.dataset.miss; v.classList.toggle('ok', i === right); $('.reveal', li).hidden = false;
        if (items.every((x) => $('.picked', x))) finish();
      };
    }));
    $('[data-again]', box).onclick = () => { $$('.options button', box).forEach((b) => { b.disabled = false; b.className = ''; }); $$('.reveal', box).forEach((r) => { r.hidden = true; }); mine.hidden = true; items[0].scrollIntoView({ behavior: 'smooth' }); };
  }

  const init = (root) => { filters(root); duel(root); compare(root); play(root); };
  document.addEventListener('click', (e) => { const g = e.target.closest('.play'); if (g) startGame(g); const s = e.target.closest('[data-save]'); if (s) save(s); const a = e.target.closest('[data-set-a]'); if (bundled) { delete pending.a; if (a) pending.a = a.dataset.setA; } });

  if (bundled) {
    const main = $('#main'); const base = document.title; let shown = 'home'; let shownLang = 'zh';
    const showLang = (lang) => {
      document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
      for (const n of $$('[data-preview], [data-shell], [data-foot]')) n.hidden = (n.dataset.preview || n.dataset.shell || n.dataset.foot) !== lang;
      shownLang = lang;
    };
    const go = (first) => {
      const id = location.hash.slice(1) || 'home'; const t = $(`template[data-page="${CSS.escape(id)}"]`); if (!t) { document.getElementById(id)?.scrollIntoView(); return; }
      const lang = t.dataset.lang || 'zh'; if (lang !== shownLang) showLang(lang);
      const page = id.replace(/^en-/, '') || 'home';
      $$('.lang a').forEach((a) => { a.href = `#${lang === 'en' ? '' : 'en-'}${page}`; });
      if (!first || id !== 'home') { main.replaceChildren(t.content.cloneNode(true)); init(main); if (!first) scrollTo(0, 0); } else init(main);
      shown = id; document.title = t.dataset.title ? `${t.dataset.title} · Foil Bench` : base; $$('.top nav a').forEach((a) => { if (a.dataset.nav === t.dataset.nav) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    };
    addEventListener('hashchange', () => go(false)); go(true);
  } else {
    init(document);
    const langLink = $('.lang a');
    if (langLink) langLink.addEventListener('click', () => { langLink.href = langLink.getAttribute('href').split('?')[0].split('#')[0] + location.search + location.hash; });
  }
}
