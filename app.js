/* Normandy demo. Vanilla JS, no dependencies.
   Reads data/snapshot.json (exported on the server) and data/research.json (curated).
   Every string from the data files goes in through textContent, never innerHTML. */
(function () {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'class') node.className = attrs[k];
      else if (k === 'text') node.textContent = attrs[k];
      else node.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) {
      node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return node;
  }

  function get(obj, path) {
    return path.split('.').reduce(function (o, k) { return o == null ? o : o[k]; }, obj);
  }

  function num(v) {
    return typeof v === 'number' ? v.toLocaleString('en-US') : v;
  }

  function rel(iso) {
    if (!iso) return 'unknown';
    var s = (Date.now() - new Date(iso).getTime()) / 1000;
    if (isNaN(s)) return 'unknown';
    if (s < 90) return 'just now';
    if (s < 3600) return Math.round(s / 60) + ' min ago';
    if (s < 36 * 3600) return Math.round(s / 3600) + ' h ago';
    return Math.round(s / 86400) + ' days ago';
  }

  function monthYear(isoDate) {
    var d = new Date(isoDate);
    return isNaN(d) ? isoDate : d.toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  }

  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ── generic bindings ───────────────────────────────── */
  function bind(snap) {
    $$('[data-bind]').forEach(function (n) {
      var v = get(snap, n.getAttribute('data-bind'));
      if (v != null) n.textContent = num(v);
    });
    $$('[data-rel]').forEach(function (n) {
      n.textContent = rel(get(snap, n.getAttribute('data-rel')));
    });
    $$('[data-month]').forEach(function (n) {
      var v = get(snap, n.getAttribute('data-month'));
      if (v) n.textContent = monthYear(v);
    });
    $$('[data-rel-timer]').forEach(function (n) {
      var label = n.getAttribute('data-rel-timer');
      var t = ((snap.timers || {}).shown || []).filter(function (x) { return x.label === label; })[0];
      n.textContent = rel(t && t.last_run);
    });
  }

  function hardware(snap) {
    var h = snap.host;
    var box = $('#hardware');
    if (!h || !box) return;
    [h.cpu, h.threads + ' threads', h.ram_gb + ' GB RAM', h.gpu, h.disk_tb + ' TB of disk', h.os, 'up ' + h.uptime_days + ' days']
      .filter(Boolean)
      .forEach(function (part) { box.appendChild(el('span', { text: part })); });
  }

  /* ── 01 pipeline ────────────────────────────────────── */
  // 26 bars: commits per week in the infra repo. Counts only.
  function activity(snap) {
    var box = $('#activity');
    var weeks = (snap.repo || {}).weekly;
    if (!box || !weeks || !weeks.length) { if (box) box.hidden = true; var cap = $('.activity__cap'); if (cap) cap.hidden = true; return; }
    var max = Math.max.apply(null, weeks) || 1;
    var total = weeks.reduce(function (a, b) { return a + b; }, 0);
    box.textContent = '';
    weeks.forEach(function (n, i) {
      var bar = el('span', { 'class': 'activity__bar' + (i === weeks.length - 1 ? ' is-now' : '') });
      bar.style.height = Math.max(n ? 6 : 2, Math.round(n / max * 100)) + '%';
      bar.title = n + (n === 1 ? ' commit' : ' commits');
      box.appendChild(bar);
    });
    box.setAttribute('aria-label', total.toLocaleString('en-US') + ' commits in the last ' + weeks.length + ' weeks. The busiest week had ' + max + '.');
  }

  function pipeline(snap) {
    var stacks = (snap.stacks || {}).shown || [];
    var select = $('#pipeline-stack');
    var button = $('#pipeline-run');
    var log = $('#pipeline-log');
    var steps = $$('#pipeline-steps li');
    if (!select || !stacks.length) return;

    stacks.forEach(function (s) { select.appendChild(el('option', { value: s.id, text: s.id })); });
    select.value = stacks.some(function (s) { return s.id === 'core'; }) ? 'core' : stacks[0].id;

    function line(parts) {
      var row = el('span');
      parts.forEach(function (p) {
        row.appendChild(typeof p === 'string' ? document.createTextNode(p) : el('span', { class: p[0], text: p[1] }));
      });
      row.appendChild(document.createTextNode('\n'));
      log.appendChild(row);
      log.scrollTop = log.scrollHeight;
    }

    function mark(i) {
      steps.forEach(function (s, n) {
        s.classList.toggle('is-done', n < i);
        s.classList.toggle('is-active', n === i);
      });
    }

    var running = false;
    async function run() {
      if (running) return;
      running = true;
      button.disabled = true;
      var stack = stacks.filter(function (s) { return s.id === select.value; })[0];
      var sha = Math.random().toString(16).slice(2, 9);
      var secs = 18 + Math.floor(Math.random() * 40);
      var pace = reduced ? 0 : 1;
      log.textContent = '';

      mark(0);
      line(['$ git push origin main']);
      await sleep(520 * pace);
      line([['dim', '  ' + sha + '  '], stack.id + ': change config']);
      await sleep(420 * pace);

      mark(1);
      line([['hot', '→ forgejo  '], 'workflow deploy-' + stack.id + ' queued']);
      await sleep(640 * pace);

      mark(2);
      line([['hot', '→ runner   '], 'checkout ' + sha]);
      await sleep(420 * pace);
      line([['dim', '           '], 'changed paths → stack: ' + stack.id]);
      await sleep(520 * pace);

      mark(3);
      line([['hot', '→ deploy   '], 'deploy-stack.sh ' + stack.id]);
      await sleep(460 * pace);
      line([['dim', '           '], 'compose config ', ['ok', 'ok']]);
      for (var i = 0; i < stack.services.length; i++) {
        await sleep(190 * pace);
        line([['dim', '           '], stack.services[i].name + ' ', ['ok', 'up']]);
      }
      if (stack.unlisted) {
        await sleep(190 * pace);
        line([['dim', '           + ' + stack.unlisted + ' more ' ], ['ok', 'up']]);
      }
      await sleep(520 * pace);

      mark(4);
      line([['hot', '→ health   '], stack.total + '/' + stack.total + ' containers ', ['ok', 'healthy']]);
      await sleep(560 * pace);

      mark(5);
      line([['hot', '→ notify   '], 'push to my phone: "' + stack.id + ' deployed in ' + secs + 's"']);
      await sleep(420 * pace);

      mark(6);
      line([['ok', '✓ shipped. '], ['dim', 'Nobody logged in to the server.']]);
      running = false;
      button.disabled = false;
      button.textContent = 'Ship another';
    }

    button.addEventListener('click', run);
  }

  /* ── 02 stacks ──────────────────────────────────────── */
  function stackGrid(snap) {
    var data = snap.stacks;
    var grid = $('#stack-grid');
    if (!data || !grid) return;
    data.shown.forEach(function (s) {
      var chips = el('div', { class: 'chips' });
      s.services.forEach(function (svc) {
        chips.appendChild(el('span', { class: 'chip', tabindex: '0', 'data-tip': svc.what, text: svc.name }));
      });
      if (s.unlisted) chips.appendChild(el('span', { class: 'chip chip--more', text: '+' + s.unlisted + ' more' }));
      grid.appendChild(el('article', { class: 'card stack reveal' }, [
        el('div', { class: 'stack__head' }, [
          el('h3', { text: s.label }),
          el('span', { class: 'stack__count', text: s.total + (s.total === 1 ? ' service' : ' services') })
        ]),
        el('p', { class: 'stack__role', text: s.role }),
        chips
      ]));
    });
  }

  /* ── 03 watch ───────────────────────────────────────── */
  function setStatus(node, ok, text) {
    if (!node) return;
    node.textContent = text;
    node.classList.toggle('is-ok', ok === true);
    node.classList.toggle('is-bad', ok === false);
  }

  function watch(snap) {
    var o = snap.observability;
    if (o) {
      setStatus($('#alert-status'), o.alerts_firing === 0,
        o.alerts_firing === 0 ? 'Nothing firing right now' : o.alerts_firing + ' firing right now');
    }
    var shown = (snap.timers || {}).shown || [];
    var nw = shown.filter(function (t) { return /Night Watch/.test(t.label); })[0];
    if (nw && nw.last_run) setStatus($('#nightwatch-status'), nw.ok, 'Last sweep ' + rel(nw.last_run) + (nw.ok ? ', clean exit' : ', failed'));
    var b = snap.backup;
    if (b && b.last_run) {
      setStatus($('#backup-status'), b.ok,
        'Last snapshot ' + rel(b.last_run) + (b.last_restore_test ? '. Last restore test ' + rel(b.last_restore_test) : ''));
    }
    day(shown);
  }

  function day(shown) {
    var track = $('#day-track');
    var list = $('#day-list');
    if (!track || !list || !shown.length) return;

    [0, 6, 12, 18, 24].forEach(function (h) {
      track.appendChild(el('span', { class: 'day__hour', style: 'left:' + (h / 24 * 100) + '%', text: (h < 10 ? '0' : '') + h + ':00' }));
    });

    var rows = [];
    shown.forEach(function (t, i) {
      var state = el('span', { class: 'state' + (t.ok ? ' is-ok' : ''), text: t.last_run ? (t.ok ? '✓ ' : '') + rel(t.last_run) : '' });
      var row = el('li', { 'data-at': t.at || '' }, [
        el('span', { class: 'when', text: t.at || 'every ' + t.every }),
        el('span', { text: t.label }),
        state
      ]);
      rows.push(row);
      list.appendChild(row);
    });

    function light(at, on) {
      rows.forEach(function (r) { r.classList.toggle('is-on', on && r.getAttribute('data-at') === at); });
      $$('.day__pin', track).forEach(function (p) { p.classList.toggle('is-on', on && p.getAttribute('data-at') === at); });
    }

    var seen = {};
    shown.forEach(function (t) {
      var m = /^(\d\d):(\d\d)$/.exec(t.at || '');
      if (!m || seen[t.at]) return;
      seen[t.at] = true;
      var pos = (parseInt(m[1], 10) + parseInt(m[2], 10) / 60) / 24 * 100;
      var labels = shown.filter(function (x) { return x.at === t.at; }).map(function (x) { return x.label; }).join('; ');
      var pin = el('button', {
        class: 'day__pin', type: 'button', 'data-at': t.at,
        style: 'left:' + pos + '%;height:' + (26 + (Object.keys(seen).length % 3) * 9) + 'px',
        'aria-label': t.at + ' UTC: ' + labels
      });
      ['mouseenter', 'focus'].forEach(function (ev) { pin.addEventListener(ev, function () { light(t.at, true); }); });
      ['mouseleave', 'blur'].forEach(function (ev) { pin.addEventListener(ev, function () { light(t.at, false); }); });
      pin.addEventListener('click', function () { light(t.at, true); });
      track.appendChild(pin);
    });
    rows.forEach(function (r) {
      var at = r.getAttribute('data-at');
      if (!seen[at]) return;
      r.addEventListener('mouseenter', function () { light(at, true); });
      r.addEventListener('mouseleave', function () { light(at, false); });
    });

    var now = new Date();
    var nowPos = (now.getUTCHours() + now.getUTCMinutes() / 60) / 24 * 100;
    track.appendChild(el('span', { class: 'day__now', style: 'left:' + nowPos + '%' }));
  }

  /* ── 04 crew ────────────────────────────────────────── */
  var PATH = [
    ['Phone', 'A text or a voice note. The bot reads a voice note back to me before anything runs.'],
    ['Bot', 'Submits a task with an ID. A repeated message returns the same task instead of a second one.'],
    ['Guard', 'Checks the request against the ask-first list. A match becomes a "Run it / Don\'t run" question, and no work starts.'],
    ['Runner', 'Picks the account and builds the workspace: a copy of the notes vault, a git worktree, or a scratch directory.'],
    ['Agent', 'Works in a thread I can open and watch from my phone. Its questions arrive with buttons.'],
    ['Checker', 'When I give acceptance criteria, a second agent compares them with the change. A fail goes back as a fix turn.'],
    ['Merge', 'Notes merge through an integrator. Code gets rebased, checked, pushed and deployed by the runner. Each job has its own copy, so 2 jobs can\'t overwrite each other.'],
    ['Result', 'Evidence and a link to the thread, on Telegram. One tap reverts a code change.']
  ];

  function requestPath() {
    var nodes = $('#path-nodes');
    var detail = $('#path-detail');
    if (!nodes || !detail) return;
    var items = PATH.map(function (step, i) {
      var button = el('button', { type: 'button', 'aria-label': 'Step ' + (i + 1) + ': ' + step[0] }, [
        el('span', { class: 'n', text: String(i + 1) }),
        el('span', { text: step[0] })
      ]);
      var li = el('li', {}, [button]);
      button.addEventListener('click', function () { stop(); show(i); });
      nodes.appendChild(li);
      return li;
    });

    var current = 0;
    function show(i) {
      current = i;
      items.forEach(function (li, n) {
        li.classList.toggle('is-past', n < i);
        li.classList.toggle('is-on', n === i);
      });
      detail.textContent = '';
      detail.appendChild(el('b', { text: PATH[i][0] }));
      detail.appendChild(document.createTextNode(PATH[i][1]));
    }

    var timer = null;
    function stop() { if (timer) { clearInterval(timer); timer = null; } }
    function start() {
      if (timer || reduced) return;
      timer = setInterval(function () { show((current + 1) % PATH.length); }, 3400);
    }
    show(0);

    // auto-advance only while the diagram is on screen, and stop for good once the visitor takes over
    if ('IntersectionObserver' in window) {
      var userTookOver = false;
      nodes.addEventListener('click', function () { userTookOver = true; });
      new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting && !userTookOver) start(); else stop();
      }, { threshold: 0.4 }).observe(nodes);
    }
  }

  function taskScore(snap) {
    var t = snap.tasks;
    var box = $('#task-score');
    if (!t || !box || !t.total) return;
    var parts = [['s-ok', t.succeeded, 'succeeded', 'var(--ok)'], ['s-bad', t.failed, 'failed', 'var(--accent)'], ['s-cancel', t.cancelled, 'cancelled', 'var(--line-2)']];
    var bar = el('div', { class: 'score', role: 'img', 'aria-label': t.succeeded + ' succeeded, ' + t.failed + ' failed, ' + t.cancelled + ' cancelled' });
    var legend = el('div', { class: 'score-legend' });
    parts.forEach(function (p) {
      bar.appendChild(el('span', { class: p[0], style: 'width:' + (p[1] / t.total * 100) + '%' }));
      legend.appendChild(el('span', {}, [el('i', { style: 'background:' + p[3] }), p[1] + ' ' + p[2]]));
    });
    box.replaceWith(bar);
    bar.insertAdjacentElement('afterend', legend);
  }

  /* ── 05 harness ─────────────────────────────────────── */
  function harness(snap) {
    var h = snap.harness;
    if (!h) return;
    var tree = $('#surface-tree');
    if (tree) {
      var width = Math.max.apply(null, h.surfaces.map(function (s) { return s.path.length; }).concat([20]));
      var pad = function (s) { return s + new Array(width - s.length + 3).join(' '); };
      tree.appendChild(el('span', { class: 'real', text: pad('~/.harness/AGENTS.md') }));
      tree.appendChild(el('span', { class: 'dim', text: '← the real file, in git\n' }));
      h.surfaces.forEach(function (s) {
        tree.appendChild(document.createTextNode(pad(s.path)));
        tree.appendChild(el('span', { class: s.linked ? 'ok' : 'hot', text: s.linked ? '→ symlink ✓' : '→ NOT LINKED' }));
        tree.appendChild(el('span', { class: 'dim', text: '  ' + s.reader + '\n' }));
      });
      tree.appendChild(el('span', { class: 'dim', text: '\nchecked ' + rel(snap.generated_at) + ' · ' + h.commits + ' commits since ' + monthYear(h.since) }));
    }
    var groups = $('#skill-groups');
    if (groups) {
      h.skill_groups.forEach(function (g) {
        var chips = el('div', { class: 'chips' });
        g.skills.forEach(function (s) { chips.appendChild(el('span', { class: 'chip', text: s })); });
        groups.appendChild(el('div', { class: 'skill-group' }, [el('h4', { text: g.label }), chips]));
      });
      if (h.skills_other) {
        groups.appendChild(el('div', { class: 'skill-group' }, [
          el('h4', { text: 'Engineering' }),
          el('div', { class: 'chips' }, [el('span', { class: 'chip chip--more', text: '+' + h.skills_other + ' more: TDD, code review, diagnosis, design, mostly vendored' })])
        ]));
      }
    }
  }

  /* ── 07 research ────────────────────────────────────── */
  function research(data) {
    var grid = $('#research-grid');
    if (!grid || !data) return;
    data.notes.forEach(function (n) {
      grid.appendChild(el('article', { class: 'card note reveal' }, [
        el('div', { class: 'note__head' }, [
          el('span', { class: 'note__id', text: n.id }),
          el('span', { class: 'badge badge--' + n.tone, text: n.verdict })
        ]),
        el('p', { class: 'note__q', text: n.asked }),
        el('p', { class: 'note__a', text: n.answer }),
        el('p', { class: 'note__meta', text: n.sources + ' sources cited' })
      ]));
    });
  }

  /* ── page chrome ────────────────────────────────────── */
  function chrome() {
    var year = $('#year');
    if (year) year.textContent = new Date().getFullYear();

    $$('.section__head, .panel, .card, .rules li, .prose').forEach(function (n) { n.classList.add('reveal'); });
    if (!('IntersectionObserver' in window) || reduced) {
      $$('.reveal').forEach(function (n) { n.classList.add('is-in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    $$('.reveal').forEach(function (n) { io.observe(n); });

    var links = $$('.top__nav a');
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        links.forEach(function (a) { a.classList.toggle('is-active', a.getAttribute('href') === '#' + e.target.id); });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    $$('main section[id]').forEach(function (s) { spy.observe(s); });
  }

  /* ── 04 dark factory ─────────────────────────────────── */
  var DF_LAMP = {
    'lights-out': { word: 'Lights out', cls: '', tip: 'Nothing is broken. No agent is fixing anything, and nothing is waiting on me.' },
    'working': { word: 'Agent on the floor', cls: 'is-warn', tip: 'Something broke. An agent is fixing it now.' },
    'waiting': { word: 'Waiting on me', cls: 'is-wait', tip: 'An agent needs a decision from me before it can finish.' }
  };

  function hms(iso) {
    var d = new Date(iso);
    return isNaN(d) ? '' : d.toISOString().slice(11, 19);
  }

  function dayTime(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return '';
    return d.toLocaleString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }) + ' ' + d.toISOString().slice(11, 16);
  }

  function span(s) {
    if (s == null) return '–';
    if (s < 3600) return Math.floor(s / 60) + 'm ' + ('0' + (s % 60)).slice(-2) + 's';
    return Math.floor(s / 3600) + 'h ' + ('0' + Math.floor((s % 3600) / 60)).slice(-2) + 'm';
  }

  function factory(snap) {
    var df = snap.dark_factory;
    if (!df) return;
    var lamp = DF_LAMP[df.lamp] || DF_LAMP['lights-out'];
    var state = $('#df-state');
    state.textContent = lamp.word;
    state.className = 'df__state ' + lamp.cls;
    $('#df-tip-text').textContent = lamp.tip;
    $('#df-tip-when').textContent = 'Checked ' + rel(snap.generated_at) + '. Updates every 15 min, and at once when the lamp changes.';
    var box = $('.df__lamp'), btn = $('#df-lampbtn');
    btn.addEventListener('click', function () {
      var open = box.classList.toggle('is-open');
      btn.setAttribute('aria-expanded', String(open));
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { box.classList.remove('is-open'); btn.setAttribute('aria-expanded', 'false'); }
    });
    document.addEventListener('click', function (e) {
      if (!box.contains(e.target)) { box.classList.remove('is-open'); btn.setAttribute('aria-expanded', 'false'); }
    });

    $('#df-median').textContent = span(df.stats && df.stats.median_no_human_s);

    // latest incident: a timeline from the real times
    var tl = $('#df-tl'), done = $('#df-done'), inc = df.latest;
    tl.textContent = '';
    if (!inc) {
      tl.appendChild(el('li', { class: 'df__empty', text: 'No incident yet. The lamp has been out since the factory started.' }));
      return log(df);
    }
    var steps = [];
    function step(at, cls, what, small) { if (at) steps.push({ at: at, cls: cls, what: what, small: small }); }
    step(inc.opened, 'is-bad', inc.what, inc.drill ? 'broken on purpose, to test the factory' : 'detected');
    step(inc.guard, 'is-run', 'Safety check: no approval needed', 'no deletes, no money, no messages, no access change');
    step(inc.started, 'is-run', 'Fix agent started', 'reads the logs, finds the cause');
    step(inc.asked, 'is-run', 'The agent asked me a question', 'a fix needed my decision');
    step(inc.ended, 'is-run', 'Fix finished', inc.commit ? 'commit ' + inc.commit : 'no repo change');
    step(inc.closed, inc.outcome === 'gave-up' ? 'is-bad' : 'is-ok',
      inc.outcome === 'gave-up' ? 'Still red: handed to me' : 'Verified: the problem cleared', 'checked by the factory, not the agent');
    steps.forEach(function (s) {
      tl.appendChild(el('li', { class: s.cls }, [
        el('time', { datetime: s.at, text: hms(s.at) }),
        el('span', { class: 'df__dot', 'aria-hidden': 'true' }),
        el('div', { class: 'df__what' }, [s.what, el('small', { text: s.small })])
      ]));
    });
    done.textContent = '';
    var verdict = inc.outcome === 'fixed' ? 'no human' : inc.outcome === 'asked' ? 'after my answer' : 'handed to me';
    done.appendChild(el('span', {}, [
      el('b', { text: inc.outcome === 'gave-up' ? 'Not fixed' : 'Fixed in ' + span(inc.took_s) }),
      ' · ' + verdict
    ]));
    done.hidden = false;
    $('#df-cap').textContent = dayTime(inc.opened).replace(/ \d\d:\d\d$/, '') + '. Real times, in UTC. I\'m at UTC+2.';

    log(df);
  }

  /* The 3D floor: loaded only near the screen, only with a real GPU. Otherwise the poster stays. */
  function floor(snap) {
    var df = snap.dark_factory, root = $('#ff');
    if (!df || !root) return;
    var lamp = DF_LAMP[df.lamp] || DF_LAMP['lights-out'];
    $('#ff-lamp').textContent = lamp.word;
    $('#ff-lamp').className = 'ff__lamp ' + lamp.cls;
    if (reduced && !/[?&]floor=3d/.test(location.search)) return;
    var io = new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting) return;
      io.disconnect();
      var forced = /[?&]floor=3d/.test(location.search), ok = false;
      try {
        var gl = document.createElement('canvas').getContext('webgl2');
        if (gl) {
          var info = gl.getExtension('WEBGL_debug_renderer_info');
          var name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
          ok = forced || !/swiftshader|llvmpipe|software|basic render/i.test(name);
          var lose = gl.getExtension('WEBGL_lose_context');
          if (lose) lose.loseContext();
        }
      } catch (e) { ok = false; }
      if (!ok) return;
      import('./factory3d.js')
        .then(function (m) { m.mount(root, df, { reduced: reduced }); })
        .catch(function (err) { if (window.console) console.error(err); });
    }, { rootMargin: '400px 0px' });
    io.observe(root);
  }

  function log(df) {
    var body = $('#df-log');
    body.textContent = '';
    var rows = df.incidents || [];
    if (!rows.length) {
      body.appendChild(el('tr', {}, [el('td', { colspan: '4', class: 'df__empty', text: 'Nothing has broken yet.' })]));
      return;
    }
    rows.forEach(function (r) {
      var res = r.outcome === 'fixed' ? ['Fixed', 'is-ok'] : r.outcome === 'asked' ? ['Asked me', 'is-warn'] : ['Gave up', 'is-bad'];
      if (r.drill && r.outcome === 'fixed') res = ['Fixed (drill)', 'is-ok'];
      var what = r.private ? el('span', {}, [r.what.replace(/1 private .*/, ''), el('span', { class: 'df__priv', text: (r.what.match(/1 private .*/) || [''])[0] })])
                           : el('span', { text: r.what });
      body.appendChild(el('tr', {}, [
        el('td', { class: 'df__when', text: dayTime(r.opened) }),
        el('td', {}, [what]),
        el('td', { class: 'df__n', text: span(r.took_s) }),
        el('td', {}, [el('span', { class: 'df__res ' + res[1], text: res[0] })])
      ]));
    });
  }

  /* ── boot ───────────────────────────────────────────── */
  function json(url) {
    return fetch(url, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error(url + ' ' + r.status);
      return r.json();
    });
  }

  Promise.all([json('data/snapshot.json'), json('data/research.json').catch(function () { return null; })])
    .then(function (res) {
      var snap = res[0];
      var steps = [
        function () { bind(snap); }, function () { hardware(snap); }, function () { activity(snap); }, function () { pipeline(snap); },
        function () { stackGrid(snap); }, function () { watch(snap); }, function () { factory(snap); }, function () { floor(snap); }, requestPath,
        function () { taskScore(snap); }, function () { harness(snap); }, function () { research(res[1]); },
        chrome
      ];
      // one broken section must not blank the rest of the page
      steps.forEach(function (step) {
        try { step(); } catch (err) { if (window.console) console.error(err); }
      });
    })
    .catch(function (err) {
      if (window.console) console.error(err);
      requestPath();
      $$('.reveal').forEach(function (n) { n.classList.add('is-in'); });
      $$('[data-rel]').forEach(function (n) { n.textContent = 'snapshot unavailable'; });
    });
})();
