// Glitch animated whiteboard renderer.
// Lesson format inspired by the MIT-licensed Whiteboard AI Tutor protocol:
// https://github.com/molly554/whiteboard-ai-tutor
(function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const W = 1600, H = 900;
  const COLORS = { ink: '#202a38', blue: '#3977c8', red: '#d45b63', green: '#368d68', gray: '#7a8492' };
  let instance = 0, clipNumber = 0;

  function svg(tag, attrs, parent) {
    const el = document.createElementNS(NS, tag);
    Object.entries(attrs || {}).forEach(([key, value]) => {
      if (value !== undefined && value !== null) el.setAttribute(key, String(value));
    });
    if (parent) parent.appendChild(el);
    return el;
  }
  function finite(value, min, max) {
    return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
  }
  function safeColor(value) { return COLORS[value] || COLORS.ink; }

  function validOp(op) {
    if (!op || typeof op !== 'object') return false;
    const n = (key, min, max) => finite(op[key], min, max);
    if (op.op === 'erase') {
      return op.all === true || (Array.isArray(op.ids) && op.ids.length <= 40 && op.ids.every(x => typeof x === 'string'));
    }
    if (typeof op.id !== 'string' || !op.id || op.id.length > 80) return false;
    if (op.op === 'write') return n('x', -80, 1680) && n('y', -80, 980) &&
      typeof op.text === 'string' && op.text.length > 0 && op.text.length <= 220 &&
      (op.size === undefined || finite(op.size, 20, 76));
    if (op.op === 'line') return ['x1', 'y1', 'x2', 'y2'].every(k => n(k, -100, 1700));
    if (op.op === 'rect') return n('x', -100, 1700) && n('y', -100, 1000) && n('w', 1, 1800) && n('h', 1, 1100);
    if (op.op === 'ellipse') return n('cx', -100, 1700) && n('cy', -100, 1000) && n('rx', 1, 1000) && n('ry', 1, 1000);
    if (op.op === 'path') return typeof op.d === 'string' && op.d.length <= 1200 &&
      /^[MLHVCAQZ0-9eE+\-.,\s]+$/.test(op.d) && /[ML]/.test(op.d);
    return false;
  }

  function normalizeLesson(input) {
    if (!input || typeof input !== 'object' || !Array.isArray(input.steps)) throw new Error('The whiteboard lesson needs a steps array.');
    const steps = input.steps.slice(0, 8).map((step, index) => ({
      title: String(step && step.title || ('Step ' + (index + 1))).slice(0, 90),
      say: String(step && step.say || '').slice(0, 520),
      ops: (Array.isArray(step && step.ops) ? step.ops : []).slice(0, 12).filter(validOp)
    }));
    if (!steps.length) throw new Error('The whiteboard lesson has no steps.');
    return { title: String(input.title || 'Visual explanation').slice(0, 100), steps: steps };
  }

  function create(lessonInput) {
    const lesson = normalizeLesson(lessonInput);
    const uid = 'glitch-board-' + (++instance);
    const root = document.createElement('section');
    root.className = 'glitch-board';
    root.setAttribute('aria-label', 'Animated whiteboard: ' + lesson.title);

    const head = document.createElement('div');
    head.className = 'gb-head';
    const heading = document.createElement('div');
    heading.className = 'gb-heading';
    const eyebrow = document.createElement('span');
    eyebrow.className = 'gb-eyebrow';
    eyebrow.textContent = 'VISUAL WALKTHROUGH';
    const title = document.createElement('strong');
    title.className = 'gb-title';
    title.textContent = lesson.title;
    heading.append(eyebrow, title);
    const stepCount = document.createElement('span');
    stepCount.className = 'gb-count';
    head.append(heading, stepCount);

    const frame = document.createElement('div');
    frame.className = 'gb-frame';
    const board = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Whiteboard diagram for ' + lesson.title, preserveAspectRatio: 'xMidYMid meet' });
    board.classList.add('gb-svg');
    const defs = svg('defs', {}, board);
    const pattern = svg('pattern', { id: uid + '-grid', width: 48, height: 48, patternUnits: 'userSpaceOnUse' }, defs);
    svg('path', { d: 'M 48 0 L 0 0 0 48', fill: 'none', stroke: '#91a0b5', 'stroke-width': 1.2, opacity: .16 }, pattern);
    svg('rect', { width: W, height: H, fill: '#fbfcff' }, board);
    svg('rect', { width: W, height: H, fill: 'url(#' + uid + '-grid)' }, board);
    const layer = svg('g', {}, board);
    frame.appendChild(board);

    const progress = document.createElement('div');
    progress.className = 'gb-progress';
    const progressFill = document.createElement('span');
    progress.append(progressFill);
    const narration = document.createElement('div');
    narration.className = 'gb-narration';
    const stepHeading = document.createElement('strong');
    stepHeading.className = 'gb-step-title';
    const say = document.createElement('p');
    say.className = 'gb-say';
    narration.append(stepHeading, say);

    const controls = document.createElement('div');
    controls.className = 'gb-controls';
    const left = document.createElement('div');
    left.className = 'gb-control-group';
    const right = document.createElement('div');
    right.className = 'gb-control-group';
    function makeButton(label, action, kind) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'gb-button' + (kind ? ' ' + kind : '');
      button.textContent = label;
      button.addEventListener('click', action);
      return button;
    }
    const prev = makeButton('← Back', goPrevious, 'subtle');
    const play = makeButton('Pause', togglePlayback, 'primary');
    const next = makeButton('Next →', goNext, 'subtle');
    const restart = makeButton('↺ Replay', restartLesson, 'subtle');
    left.append(prev, play, next);
    right.append(restart);
    controls.append(left, right);
    root.append(head, frame, progress, narration, controls);

    const objects = new Map();
    let cursor = -1, token = 0, playing = false, destroyed = false;

    function setCurrent(index) {
      const step = index >= 0 ? lesson.steps[index] : lesson.steps[0];
      stepCount.textContent = Math.max(0, index + 1) + ' / ' + lesson.steps.length;
      stepHeading.textContent = step ? step.title : '';
      say.textContent = step ? step.say : '';
      progressFill.style.width = (Math.max(0, index + 1) / lesson.steps.length * 100) + '%';
      prev.disabled = index <= 0;
      next.disabled = index >= lesson.steps.length - 1;
      play.textContent = playing ? 'Pause' : (index >= lesson.steps.length - 1 ? 'Replay' : 'Play');
    }

    function clearBoard() {
      layer.replaceChildren();
      objects.clear();
    }
    function animate(duration, fn, runToken) {
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        fn(1);
        return Promise.resolve(runToken === token);
      }
      return new Promise(resolve => {
        const start = performance.now();
        function tick(now) {
          if (destroyed || runToken !== token) return resolve(false);
          const p = Math.min(1, (now - start) / duration);
          fn(p);
          if (p >= 1) resolve(true);
          else requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
      });
    }
    function pathFor(op) {
      if (op.op === 'line') return 'M ' + op.x1 + ' ' + op.y1 + ' L ' + op.x2 + ' ' + op.y2;
      if (op.op === 'rect') return 'M ' + op.x + ' ' + op.y + ' L ' + (op.x + op.w) + ' ' + op.y + ' L ' + (op.x + op.w) + ' ' + (op.y + op.h) + ' L ' + op.x + ' ' + (op.y + op.h) + ' Z';
      if (op.op === 'ellipse') return 'M ' + (op.cx - op.rx) + ' ' + op.cy + ' A ' + op.rx + ' ' + op.ry + ' 0 1 0 ' + (op.cx + op.rx) + ' ' + op.cy + ' A ' + op.rx + ' ' + op.ry + ' 0 1 0 ' + (op.cx - op.rx) + ' ' + op.cy + ' Z';
      return op.d;
    }
    function addArrow(path, color, both, parent) {
      try {
        const length = path.getTotalLength();
        function makeHead(atEnd) {
          const end = path.getPointAtLength(atEnd ? length : 0);
          const near = path.getPointAtLength(atEnd ? Math.max(0, length - 18) : Math.min(length, 18));
          const angle = Math.atan2(end.y - near.y, end.x - near.x) + (atEnd ? 0 : Math.PI);
          const size = 17;
          const a = { x: end.x - size * Math.cos(angle - .48), y: end.y - size * Math.sin(angle - .48) };
          const b = { x: end.x - size * Math.cos(angle + .48), y: end.y - size * Math.sin(angle + .48) };
          svg('path', { d: 'M ' + a.x + ' ' + a.y + ' L ' + end.x + ' ' + end.y + ' L ' + b.x + ' ' + b.y, fill: 'none', stroke: color, 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, parent);
        }
        makeHead(true);
        if (both) makeHead(false);
      } catch {}
    }

    async function drawWrite(op, runToken, animated) {
      const group = svg('g', { 'data-board-id': op.id }, layer);
      const size = op.size || 42;
      const lines = op.text.split('\n').slice(0, 5);
      const texts = lines.map((line, index) => svg('text', {
        x: op.x, y: op.y + size * .84 + index * size * 1.28, 'font-size': size,
        fill: safeColor(op.color), 'text-anchor': op.anchor === 'middle' ? 'middle' : 'start',
        'font-family': 'Segoe UI, Arial, sans-serif', 'font-weight': op.bold ? 650 : 450
      }, group));
      texts.forEach((el, index) => { el.textContent = lines[index]; });
      if (op.underline) {
        const lineY = op.y + size * (1.08 + (lines.length - 1) * 1.28);
        svg('path', { d: 'M ' + op.x + ' ' + lineY + ' h ' + Math.min(600, Math.max(50, op.text.length * size * .48)), stroke: safeColor(op.color), 'stroke-width': 4, fill: 'none' }, group);
      }
      objects.set(op.id, group);
      if (!animated) return true;
      const clipId = uid + '-clip-' + (++clipNumber);
      const clip = svg('clipPath', { id: clipId }, defs);
      const maxChars = Math.max.apply(null, lines.map(s => s.length));
      const width = Math.min(1250, Math.max(90, maxChars * size * .62 + 16));
      const clipX = op.anchor === 'middle' ? op.x - width / 2 : op.x;
      const rect = svg('rect', { x: clipX - 4, y: op.y - 8, width: 0, height: size * (lines.length * 1.3 + .8) }, clip);
      group.setAttribute('clip-path', 'url(#' + clipId + ')');
      const ok = await animate(Math.min(1800, Math.max(360, width * 1.5)), p => rect.setAttribute('width', String(width * p)), runToken);
      group.removeAttribute('clip-path');
      clip.remove();
      return ok;
    }

    async function drawShape(op, runToken, animated) {
      const group = svg('g', { 'data-board-id': op.id }, layer);
      const d = pathFor(op), color = safeColor(op.color);
      if (op.fill) svg('path', { d: d, fill: safeColor(op.fill), 'fill-opacity': .13, stroke: 'none' }, group);
      const path = svg('path', {
        d: d, fill: 'none', stroke: color, 'stroke-width': op.width || 5,
        'stroke-linecap': 'round', 'stroke-linejoin': 'round',
        'stroke-dasharray': op.dash ? '12 10' : undefined
      }, group);
      objects.set(op.id, group);
      let length = 0;
      try { length = path.getTotalLength(); } catch {}
      if (!animated || !length || op.dash) {
        if (op.arrow) addArrow(path, color, op.arrow === 'both', group);
        return true;
      }
      path.setAttribute('stroke-dasharray', String(length + 2));
      path.setAttribute('stroke-dashoffset', String(length + 2));
      const ok = await animate(Math.min(1500, Math.max(260, length * 1.15)), p => {
        path.setAttribute('stroke-dashoffset', String((length + 2) * (1 - p)));
      }, runToken);
      path.removeAttribute('stroke-dasharray');
      path.removeAttribute('stroke-dashoffset');
      if (ok && op.arrow) addArrow(path, color, op.arrow === 'both', group);
      return ok;
    }

    async function drawOp(op, runToken, animated) {
      if (!validOp(op)) return true;
      if (op.op === 'erase') {
        const targets = op.all ? Array.from(objects.values()) :
          op.ids.map(id => objects.get(id)).filter(Boolean);
        targets.forEach(group => {
          if (animated) group.style.transition = 'opacity .28s ease';
          group.style.opacity = animated ? '0' : '1';
        });
        if (animated && targets.length) {
          const ok = await new Promise(resolve => setTimeout(() => resolve(runToken === token), 290));
          if (!ok) return false;
        }
        targets.forEach(group => group.remove());
        for (const [id, group] of objects) if (!group.isConnected) objects.delete(id);
        return true;
      }
      if (objects.has(op.id)) {
        objects.get(op.id).remove();
        objects.delete(op.id);
      }
      return op.op === 'write' ? drawWrite(op, runToken, animated) : drawShape(op, runToken, animated);
    }

    async function renderThrough(target, runToken) {
      clearBoard();
      for (let i = 0; i <= target; i++) {
        if (runToken !== token) return false;
        for (const op of lesson.steps[i].ops) await drawOp(op, runToken, false);
        cursor = i;
      }
      cursor = target;
      setCurrent(cursor);
      return true;
    }
    async function playFrom(startAt) {
      token++;
      const runToken = token;
      playing = true;
      setCurrent(cursor);
      for (let index = startAt; index < lesson.steps.length; index++) {
        if (runToken !== token) return;
        setCurrent(index);
        for (const op of lesson.steps[index].ops) {
          const ok = await drawOp(op, runToken, true);
          if (!ok || runToken !== token) return;
        }
        cursor = index;
        setCurrent(cursor);
      }
      if (runToken === token) { playing = false; setCurrent(cursor); }
    }
    async function stopAndRestore() {
      token++;
      playing = false;
      const runToken = token;
      await renderThrough(cursor, runToken);
      setCurrent(cursor);
    }
    async function togglePlayback() {
      if (playing) { await stopAndRestore(); return; }
      if (cursor >= lesson.steps.length - 1) {
        cursor = -1;
        await renderThrough(-1, token);
      }
      playFrom(cursor + 1);
    }
    async function goNext() {
      if (playing) await stopAndRestore();
      if (cursor >= lesson.steps.length - 1) return;
      const runToken = ++token, index = cursor + 1;
      playing = false;
      setCurrent(index);
      for (const op of lesson.steps[index].ops) {
        const ok = await drawOp(op, runToken, true);
        if (!ok || runToken !== token) return;
      }
      cursor = index;
      setCurrent(cursor);
    }
    async function goPrevious() {
      if (playing) await stopAndRestore();
      if (cursor <= 0) return;
      const runToken = ++token;
      playing = false;
      await renderThrough(cursor - 1, runToken);
    }
    async function restartLesson() {
      token++;
      playing = false;
      cursor = -1;
      const runToken = token;
      await renderThrough(-1, runToken);
      playFrom(0);
    }

    setCurrent(0);
    setTimeout(() => { if (!destroyed) playFrom(0); }, 120);
    return root;
  }

  window.GlitchWhiteboard = { create: create };
})();