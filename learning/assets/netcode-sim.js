(() => {
  'use strict';

  const THEME_KEY = 'gfl:dash:theme';
  const VP_THEME_KEY = 'vitepress-theme-appearance';

  function resolveTheme() {
    try {
      const saved = window.localStorage.getItem(THEME_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
      if (window.localStorage.getItem(VP_THEME_KEY) === 'light') return 'light';
    } catch {}
    return 'dark';
  }

  function applyTheme(theme, persist) {
    const next = theme === 'light' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', next === 'light' ? '#F6F6F4' : '#0A0A0C');
    document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
      btn.setAttribute('aria-pressed', next === 'light' ? 'true' : 'false');
      btn.setAttribute('title', next === 'light' ? '切换至暗色主题' : '切换至亮色主题');
    });
    if (persist) {
      try {
        window.localStorage.setItem(THEME_KEY, next);
      } catch {}
    }
  }

  function initChrome() {
    applyTheme(document.documentElement.dataset.theme || resolveTheme(), false);

    if (window.location.protocol === 'file:') {
      document.querySelectorAll('[data-http-only]').forEach((el) => {
        el.style.display = 'none';
      });
    }

    document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cur = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
        applyTheme(cur === 'light' ? 'dark' : 'light', true);
      });
    });

    document.querySelectorAll('[data-print-page]').forEach((btn) => {
      btn.addEventListener('click', () => window.print());
    });

    window.addEventListener('storage', (ev) => {
      if (ev.key === THEME_KEY && (ev.newValue === 'light' || ev.newValue === 'dark')) {
        applyTheme(ev.newValue, false);
      }
      if (ev.key && ev.key.startsWith('gfl:quiz:')) {
        syncHubQuizProgress();
      }
    });
  }

  function syncHubQuizProgress() {
    const items = Array.from(document.querySelectorAll('[data-lesson-file]'));
    if (items.length === 0) return;

    let totalQuestions = 0;
    let totalCorrect = 0;
    let completedLessons = 0;

    items.forEach((item) => {
      const file = item.dataset.lessonFile;
      const defaultTotal = Number(item.dataset.quizTotal || 4);
      const statusEl = item.querySelector('.quiz-status');
      const fillEl = item.querySelector('[data-lesson-bar]');

      let correct = 0;
      let total = defaultTotal;
      let answered = 0;
      let completed = false;

      try {
        const raw = window.localStorage.getItem('gfl:quiz:' + file);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            total = Number(parsed.total) || defaultTotal;
            correct = Number(parsed.correct) || 0;
            answered = Number(parsed.answered) || 0;
            completed = Boolean(parsed.completed);
          }
        }
      } catch {}

      totalQuestions += total;
      totalCorrect += correct;
      if (completed) completedLessons += 1;

      const pct = total > 0 ? Math.min(100, Math.round((correct / total) * 100)) : 0;

      if (statusEl) {
        statusEl.classList.remove('is-done', 'is-wip');
        if (completed) {
          statusEl.classList.add('is-done');
          statusEl.textContent = `已通关 ${correct}/${total}`;
        } else if (answered > 0 || correct > 0) {
          statusEl.classList.add('is-wip');
          statusEl.textContent = `进行中 ${correct}/${total}`;
        } else {
          statusEl.textContent = `未开始 0/${total}`;
        }
      }

      if (fillEl) {
        fillEl.style.width = `${pct}%`;
        fillEl.classList.toggle('is-done', completed);
      }
    });

    const summaryEl = document.querySelector('[data-mastery-summary]');
    const pctEl = document.querySelector('[data-mastery-pct]');
    const fillEl = document.querySelector('[data-mastery-fill]');
    const pct = totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : 0;
    const allDone = completedLessons === items.length && items.length > 0;

    if (summaryEl) {
      summaryEl.textContent = `${totalCorrect} / ${totalQuestions} 题答对 · ${completedLessons} / ${items.length} 课已通关`;
    }
    if (pctEl) {
      pctEl.textContent = `${pct}%`;
      pctEl.classList.toggle('is-complete', allDone);
    }
    if (fillEl) {
      fillEl.style.width = `${pct}%`;
      fillEl.classList.toggle('is-complete', allDone);
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function mountPredictionSim(root) {
    const rttInput = root.querySelector('[data-sim-rtt]');
    const lossInput = root.querySelector('[data-sim-loss]');
    const modeSelect = root.querySelector('[data-sim-mode]');
    const runBtn = root.querySelector('[data-sim-run]');
    const out = root.querySelector('[data-sim-output]');
    const rttVal = root.querySelector('[data-sim-rtt-val]');
    const lossVal = root.querySelector('[data-sim-loss-val]');
    if (!rttInput || !lossInput || !modeSelect || !out) return;

    out.classList.add('sim-output');

    function syncLabels() {
      if (rttVal) rttVal.textContent = `${rttInput.value} ms`;
      if (lossVal) lossVal.textContent = `${lossInput.value}%`;
    }

    function simulate() {
      const rttMs = Number(rttInput.value);
      const lossPct = Number(lossInput.value);
      const predict = modeSelect.value === 'predict';
      const dt = 1 / 30;
      const halfTicks = Math.max(1, Math.round((rttMs / 2) / (dt * 1000)));
      const totalTicks = 90;
      let seed = 1337 + rttMs * 7 + lossPct * 31;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };

      const inFlightToServer = [];
      const inFlightToClient = [];
      const pendingIntents = [];
      const authSeries = [];
      const clientSeries = [];
      const errSeries = [];

      let authPos = 0;
      let clientPos = 0;
      let lastAckSeq = 0;
      let maxErrCm = 0;
      let firstMoveTick = -1;
      let maxBuffer = 0;

      for (let t = 1; t <= totalTicks; t++) {
        const speed = t >= 10 && t <= 40 ? 18.0 : 0.0;
        const intent = { seq: t, tick: t, speed };
        let tickErrCm = 0;

        if (predict) {
          clientPos += speed * dt;
          pendingIntents.push(intent);
          if (speed > 0 && firstMoveTick < 0) firstMoveTick = t;
        }
        if (rand() * 100 >= lossPct) {
          inFlightToServer.push({ deliverAt: t + halfTicks, intent });
        }

        for (let i = inFlightToServer.length - 1; i >= 0; i--) {
          if (inFlightToServer[i].deliverAt <= t) {
            const arrived = inFlightToServer[i].intent;
            if (arrived.seq > lastAckSeq) {
              authPos += arrived.speed * dt;
              lastAckSeq = arrived.seq;
            }
            inFlightToServer.splice(i, 1);
          }
        }

        if (rand() * 100 >= lossPct) {
          inFlightToClient.push({ deliverAt: t + halfTicks, authPos, ackSeq: lastAckSeq });
        }

        for (let i = inFlightToClient.length - 1; i >= 0; i--) {
          if (inFlightToClient[i].deliverAt <= t) {
            const snap = inFlightToClient[i];
            if (predict) {
              while (pendingIntents.length > 0 && pendingIntents[0].seq <= snap.ackSeq) {
                pendingIntents.shift();
              }
              let replayed = snap.authPos;
              for (const p of pendingIntents) replayed += p.speed * dt;
              const errCm = Math.abs(clientPos - replayed) * 100;
              if (errCm > tickErrCm) tickErrCm = errCm;
              if (errCm > maxErrCm) maxErrCm = errCm;
              clientPos = replayed;
            } else {
              if (snap.authPos > 0 && firstMoveTick < 0) firstMoveTick = t;
              clientPos = snap.authPos;
              const errCm = Math.abs(clientPos - authPos) * 100;
              if (errCm > tickErrCm) tickErrCm = errCm;
              if (errCm > maxErrCm) maxErrCm = errCm;
            }
            inFlightToClient.splice(i, 1);
          }
        }

        if (!predict && tickErrCm === 0) {
          tickErrCm = Math.abs(clientPos - authPos) * 100;
        }
        if (pendingIntents.length > maxBuffer) maxBuffer = pendingIntents.length;

        authSeries.push(authPos);
        clientSeries.push(clientPos);
        errSeries.push(tickErrCm);
      }

      const perceivedDelayMs = firstMoveTick >= 10
        ? Math.round((firstMoveTick - 10) * dt * 1000)
        : rttMs;
      const steadyErrCm = Math.abs(clientPos - authPos) * 100;

      const peakPass = maxErrCm < 15;
      const steadyPass = steadyErrCm < 1;
      const delayPass = perceivedDelayMs <= 34;

      const maxPos = Math.max(20, ...authSeries, ...clientSeries);
      const yPosCeiling = Math.ceil(maxPos / 5) * 5;
      const yErrCeiling = Math.max(30, Math.ceil(Math.max(maxErrCm, 20) / 15) * 15);

      const left = 46;
      const right = 626;
      const plotW = right - left;
      const xOf = (tickIdx) => left + (tickIdx / (totalTicks - 1)) * plotW;

      const posTop = 26;
      const posBottom = 116;
      const posH = posBottom - posTop;
      const yPosOf = (m) => posBottom - (m / yPosCeiling) * posH;

      const errTop = 132;
      const errBottom = 176;
      const errH = errBottom - errTop;
      const yErrOf = (cm) => errBottom - (Math.min(cm, yErrCeiling) / yErrCeiling) * errH;

      const authPoints = authSeries
        .map((v, i) => `${xOf(i).toFixed(1)},${yPosOf(v).toFixed(1)}`)
        .join(' ');
      const clientPoints = clientSeries
        .map((v, i) => `${xOf(i).toFixed(1)},${yPosOf(v).toFixed(1)}`)
        .join(' ');
      const clientArea = `${xOf(0).toFixed(1)},${posBottom} ${clientPoints} ${xOf(totalTicks - 1).toFixed(1)},${posBottom}`;

      const dashX1 = xOf(9);
      const dashX2 = xOf(39);
      const gateY = yErrOf(15);
      const barW = Math.max(3, (plotW / totalTicks) - 1.5);

      const errBarsSvg = errSeries.map((cm, i) => {
        if (cm <= 0.05) return '';
        const h = Math.max(2, (Math.min(cm, yErrCeiling) / yErrCeiling) * errH);
        const y = errBottom - h;
        const fill = cm >= 15 ? 'var(--err)' : 'var(--ember)';
        return `<rect x="${(xOf(i) - barW / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="1" fill="${fill}" opacity="0.88" />`;
      }).join('');

      const delayGuideSvg = (!predict && firstMoveTick > 10 && firstMoveTick <= totalTicks)
        ? `<line x1="${xOf(firstMoveTick - 1).toFixed(1)}" y1="${posTop}" x2="${xOf(firstMoveTick - 1).toFixed(1)}" y2="${posBottom}" stroke="var(--err)" stroke-width="1" stroke-dasharray="3 3" opacity="0.7" />`
        : '';

      const modeTag = predict ? '客户端预测 + 服务端和解' : '纯服务端回传（无预测）';

      out.innerHTML = `
        <div class="sim-kpi-grid">
          <div class="sim-kpi-tile">
            <div class="sim-kpi-label">
              <span>按键体感延迟</span>
              <span class="gate-pill ${delayPass ? 'gate-pill--ok' : 'gate-pill--err'}">${delayPass ? '0ms 响应' : 'RTT 滞后'}</span>
            </div>
            <div class="sim-kpi-val ${delayPass ? 'is-ok' : 'is-err'}">${perceivedDelayMs} ms</div>
            <div class="sim-kpi-sub">无预测约等于完整 RTT</div>
          </div>
          <div class="sim-kpi-tile">
            <div class="sim-kpi-label">
              <span>峰值修正抖动</span>
              <span class="gate-pill ${peakPass ? 'gate-pill--ok' : 'gate-pill--err'}">${peakPass ? 'PASS' : 'FAIL'}</span>
            </div>
            <div class="sim-kpi-val ${peakPass ? 'is-ok' : 'is-err'}">${maxErrCm.toFixed(1)} cm</div>
            <div class="sim-kpi-sub">硬门禁 P99 &lt; 15 cm</div>
          </div>
          <div class="sim-kpi-tile">
            <div class="sim-kpi-label">
              <span>稳态位置误差</span>
              <span class="gate-pill ${steadyPass ? 'gate-pill--ok' : 'gate-pill--err'}">${steadyPass ? 'PASS' : 'DRIFT'}</span>
            </div>
            <div class="sim-kpi-val ${steadyPass ? 'is-ok' : 'is-ember'}">${steadyErrCm.toFixed(2)} cm</div>
            <div class="sim-kpi-sub">收敛目标 &lt; 1 cm</div>
          </div>
          <div class="sim-kpi-tile">
            <div class="sim-kpi-label">
              <span>未确认意图缓冲</span>
              <span class="gate-pill gate-pill--info">30 Hz</span>
            </div>
            <div class="sim-kpi-val is-info">${maxBuffer} ticks</div>
            <div class="sim-kpi-sub">${escapeHtml(modeTag)}</div>
          </div>
        </div>
        <div class="sim-chart-box">
          <svg class="sim-chart-svg" viewBox="0 0 640 196" width="100%" role="img" aria-label="30Hz 预测与服务端和解实时遥测波形图">
            <g font-family="var(--font-mono)" font-size="10" fill="var(--text-3)">
              <line x1="46" y1="12" x2="60" y2="12" stroke="var(--ember)" stroke-width="2.2" />
              <text x="65" y="15" fill="var(--text-2)">Client 客户端位置</text>
              <line x1="172" y1="12" x2="186" y2="12" stroke="var(--info)" stroke-width="2" stroke-dasharray="4 2.5" />
              <text x="191" y="15" fill="var(--text-2)">Server 权威服</text>
              <rect x="284" y="7" width="10" height="10" rx="2" fill="var(--ember-soft)" stroke="var(--ember-border)" />
              <text x="299" y="15">Dash 10–40t</text>
              <text x="626" y="15" text-anchor="end" fill="var(--text-3)">RTT ${rttMs}ms · Loss ${lossPct}%</text>
            </g>

            <rect x="${left}" y="${posTop}" width="${plotW}" height="${posH}" rx="4" fill="var(--surface-1)" stroke="var(--border)" />
            <rect x="${dashX1.toFixed(1)}" y="${posTop + 1}" width="${(dashX2 - dashX1).toFixed(1)}" height="${posH - 2}" fill="var(--ember-soft)" opacity="0.65" />
            <text x="${(dashX1 + 5).toFixed(1)}" y="${posTop + 13}" font-family="var(--font-mono)" font-size="9" fill="var(--ember)" opacity="0.9">DASH 18 m/s</text>

            <line x1="${left}" y1="${yPosOf(yPosCeiling / 2).toFixed(1)}" x2="${right}" y2="${yPosOf(yPosCeiling / 2).toFixed(1)}" stroke="var(--border)" stroke-dasharray="2 3" />
            <g font-family="var(--font-mono)" font-size="9.5" fill="var(--text-3)" text-anchor="end">
              <text x="${left - 6}" y="${posTop + 7}">${yPosCeiling}m</text>
              <text x="${left - 6}" y="${(yPosOf(yPosCeiling / 2) + 3).toFixed(1)}">${(yPosCeiling / 2).toFixed(0)}m</text>
              <text x="${left - 6}" y="${posBottom}">${0}m</text>
            </g>

            ${delayGuideSvg}
            <polygon points="${clientArea}" fill="var(--ember)" opacity="0.08" />
            <polyline fill="none" stroke="var(--info)" stroke-width="2" stroke-dasharray="5 3" stroke-linejoin="round" points="${authPoints}" />
            <polyline fill="none" stroke="var(--ember)" stroke-width="2.2" stroke-linejoin="round" points="${clientPoints}" />

            <rect x="${left}" y="${errTop}" width="${plotW}" height="${errH}" rx="4" fill="var(--surface-1)" stroke="var(--border)" />
            ${errBarsSvg}
            <line x1="${left}" y1="${gateY.toFixed(1)}" x2="${right}" y2="${gateY.toFixed(1)}" stroke="${peakPass ? 'var(--ok)' : 'var(--err)'}" stroke-width="1.2" stroke-dasharray="4 3" />
            <text x="${right - 5}" y="${Math.max(errTop + 10, gateY - 3).toFixed(1)}" font-family="var(--font-mono)" font-size="9" fill="${peakPass ? 'var(--ok)' : 'var(--err)'}" text-anchor="end">15cm P99 门禁</text>

            <g font-family="var(--font-mono)" font-size="9.5" fill="var(--text-3)" text-anchor="end">
              <text x="${left - 6}" y="${errTop + 8}">${yErrCeiling}cm</text>
              <text x="${left - 6}" y="${errBottom}">0</text>
            </g>

            <g font-family="var(--font-mono)" font-size="9.5" fill="var(--text-3)" text-anchor="middle">
              <text x="${xOf(0).toFixed(1)}" y="191">T1</text>
              <text x="${xOf(9).toFixed(1)}" y="191">T10</text>
              <text x="${xOf(39).toFixed(1)}" y="191">T40</text>
              <text x="${xOf(64).toFixed(1)}" y="191">T65</text>
              <text x="${right}" y="191" text-anchor="end">T90 (3.0s)</text>
            </g>
          </svg>
        </div>
      `;
    }

    [rttInput, lossInput, modeSelect].forEach((el) => {
      el.addEventListener('input', () => { syncLabels(); simulate(); });
      el.addEventListener('change', () => { syncLabels(); simulate(); });
    });
    if (runBtn) runBtn.addEventListener('click', simulate);
    syncLabels();
    simulate();
  }

  function mountChainBarrierSim(root) {
    const checkboxes = Array.from(root.querySelectorAll('[data-slot-commit]'));
    const ticks = Array.from(root.querySelectorAll('[data-slot-tick]'));
    const rttInput = root.querySelector('[data-chain-rtt]');
    const rttVal = root.querySelector('[data-chain-rtt-val]');
    const out = root.querySelector('[data-chain-output]');
    if (!rttInput || !out || checkboxes.length === 0) return;

    out.classList.add('sim-output');

    function evaluate() {
      const startTick = 1000;
      const deadlineTick = startTick + 90;
      const graceTicks = 5;
      const graceLimit = deadlineTick + graceTicks;
      const rttMs = Number(rttInput.value);
      const oneWayTicks = Math.round((rttMs / 2) / (1000 / 30));
      if (rttVal) rttVal.textContent = `${rttMs} ms（单程 ${oneWayTicks}t）`;

      let mask = 0;
      let count = 0;
      const slots = checkboxes.map((cb, i) => {
        const name = cb.dataset.slotName || `Slot ${i}`;
        const clientTick = Number(ticks[i] ? ticks[i].value : startTick);
        const arrivalTick = clientTick + oneWayTicks;
        if (!cb.checked) {
          return { i, name, active: false, accepted: false, clientTick, arrivalTick };
        }
        const withinClientDeadline = clientTick >= startTick && clientTick <= deadlineTick;
        const withinServerGrace = arrivalTick <= graceLimit;
        const accepted = withinClientDeadline && withinServerGrace;
        if (accepted) {
          mask |= (1 << i);
          count += 1;
        }
        return { i, name, active: true, accepted, clientTick, arrivalTick };
      });

      let tier = '单人终结技（Solo Ultimate）';
      let pillClass = 'gate-pill--info';
      let multClass = 'is-info';
      let mult = '1.0x';
      let bonus = '无额外破防延长，窗口按截止步进确定性结束';
      if (count === 4) {
        tier = '4/4 满员连携（Full Chain）';
        pillClass = 'gate-pill--ok';
        multClass = 'is-ok';
        mult = '2.4x';
        bonus = '若 Boss 处于 Break 破防期，额外延长 +45 ticks（1.5s）';
      } else if (count === 3) {
        tier = '3/4 部分连携（Partial Chain）';
        pillClass = 'gate-pill--ember';
        multClass = 'is-ember';
        mult = '1.75x';
        bonus = '中等额外削韧，不触发满员破防延长';
      } else if (count === 2) {
        tier = '2/4 部分连携（Partial Chain）';
        pillClass = 'gate-pill--ember';
        multClass = 'is-ember';
        mult = '1.35x';
        bonus = '轻度额外削韧，窗口按截止 Tick 确定性结束';
      } else if (count === 0) {
        tier = '未触发 · 0/4（无有效提交）';
        pillClass = 'gate-pill--muted';
        multClass = '';
        mult = '0.0x';
        bonus = '至少需要 1 名满能量小队成员在窗口与宽限内有效提交';
      }

      const maskBin = mask.toString(2).padStart(4, '0');
      const bitsHtml = [3, 2, 1, 0].map((bitIdx) => {
        const isSet = ((mask >> bitIdx) & 1) === 1;
        return `
          <div class="commit-bit ${isSet ? 'is-set' : ''}">
            <span class="commit-bit-val">${isSet ? '1' : '0'}</span>
            <span class="commit-bit-tag">T${bitIdx}</span>
          </div>
        `;
      }).join('');

      const minTick = 995;
      const maxTick = 1110;
      const left = 84;
      const right = 622;
      const plotW = right - left;
      const xOf = (tk) => {
        const clamped = Math.max(minTick, Math.min(maxTick, tk));
        return left + ((clamped - minTick) / (maxTick - minTick)) * plotW;
      };

      const winX1 = xOf(startTick);
      const winX2 = xOf(deadlineTick);
      const graceX2 = xOf(graceLimit);

      const laneTop = 28;
      const laneH = 29;
      const chartBottom = laneTop + laneH * 4;

      const lanesSvg = slots.map((s, idx) => {
        const cy = laneTop + idx * laneH + laneH / 2;
        const labelSvg = `
          <text x="10" y="${cy + 3.5}" font-family="var(--font-sans)" font-size="11.5" font-weight="600" fill="var(--text-1)">${escapeHtml(s.name)}</text>
          <text x="74" y="${cy + 3.5}" font-family="var(--font-mono)" font-size="9.5" fill="var(--text-3)" text-anchor="end">T${s.i}</text>
          <line x1="${left}" y1="${cy}" x2="${right}" y2="${cy}" stroke="var(--border)" stroke-width="1" />
        `;

        if (!s.active) {
          const midX = (winX1 + winX2) / 2;
          return `
            ${labelSvg}
            <line x1="${winX1.toFixed(1)}" y1="${cy}" x2="${winX2.toFixed(1)}" y2="${cy}" stroke="var(--text-3)" stroke-width="1.5" stroke-dasharray="4 4" opacity="0.5" />
            <rect x="${(midX - 54).toFixed(1)}" y="${cy - 9}" width="108" height="18" rx="9" fill="var(--surface-2)" stroke="var(--border)" />
            <text x="${midX.toFixed(1)}" y="${cy + 3.5}" font-family="var(--font-mono)" font-size="9.5" fill="var(--text-3)" text-anchor="middle">未响应 · 不阻塞</text>
          `;
        }

        const cxStart = xOf(s.clientTick);
        const cxEnd = xOf(s.arrivalTick);
        const strokeColor = s.accepted ? 'var(--ok)' : 'var(--err)';
        const nearRight = cxEnd > winX2 - 16;
        const textX = nearRight ? cxStart - 10 : cxEnd + 10;
        const textAnchor = nearRight ? 'end' : 'start';
        const tagText = s.accepted
          ? `${s.clientTick}→${s.arrivalTick}`
          : `超窗 ${s.arrivalTick}t`;

        const glyph = s.accepted
          ? `<path d="M ${(cxEnd - 2.6).toFixed(1)} ${(cy + 0.2).toFixed(1)} L ${(cxEnd - 0.6).toFixed(1)} ${(cy + 2.2).toFixed(1)} L ${(cxEnd + 3).toFixed(1)} ${(cy - 2.2).toFixed(1)}" fill="none" stroke="var(--bg)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />`
          : `<path d="M ${(cxEnd - 2.3).toFixed(1)} ${(cy - 2.3).toFixed(1)} L ${(cxEnd + 2.3).toFixed(1)} ${(cy + 2.3).toFixed(1)} M ${(cxEnd + 2.3).toFixed(1)} ${(cy - 2.3).toFixed(1)} L ${(cxEnd - 2.3).toFixed(1)} ${(cy + 2.3).toFixed(1)}" fill="none" stroke="var(--bg)" stroke-width="1.6" stroke-linecap="round" />`;

        return `
          ${labelSvg}
          <line x1="${cxStart.toFixed(1)}" y1="${cy}" x2="${cxEnd.toFixed(1)}" y2="${cy}" stroke="${strokeColor}" stroke-width="2.2" />
          <circle cx="${cxStart.toFixed(1)}" cy="${cy}" r="4" fill="var(--surface-1)" stroke="${strokeColor}" stroke-width="1.8" />
          <circle cx="${cxEnd.toFixed(1)}" cy="${cy}" r="6" fill="${strokeColor}" />
          ${glyph}
          <text x="${textX.toFixed(1)}" y="${cy + 3.5}" font-family="var(--font-mono)" font-size="9.5" fill="${strokeColor}" text-anchor="${textAnchor}">${tagText}</text>
        `;
      }).join('');

      const summaryHtml = slots.map((s) => {
        if (!s.active) {
          return `<div class="chain-slot-row"><span class="chain-slot-dot"></span><span>${escapeHtml(s.name)}：未响应 / 倒地掉线（不阻塞）</span></div>`;
        }
        if (s.accepted) {
          return `<div class="chain-slot-row"><span class="chain-slot-dot is-ok"></span><span>${escapeHtml(s.name)}：计入掩码（发起 ${s.clientTick} → 到达 ${s.arrivalTick}）</span></div>`;
        }
        return `<div class="chain-slot-row"><span class="chain-slot-dot is-err"></span><span>${escapeHtml(s.name)}：超窗拒收（发起 ${s.clientTick} → 到达 ${s.arrivalTick}）</span></div>`;
      }).join('');

      out.innerHTML = `
        <div class="chain-verdict">
          <div class="chain-verdict-main">
            <div class="chain-tier-row">
              <span class="gate-pill ${pillClass}">${escapeHtml(tier)}</span>
              <span class="chain-mult ${multClass}">${mult}</span>
            </div>
            <div class="chain-bonus">${escapeHtml(bonus)}</div>
          </div>
          <div class="commit-mask-box">
            <div class="commit-mask-label">CommitMask · 0b${maskBin}</div>
            <div class="commit-bits">${bitsHtml}</div>
          </div>
        </div>
        <div class="sim-chart-box">
          <svg class="sim-chart-svg" viewBox="0 0 640 172" width="100%" role="img" aria-label="90-Tick 四人连携提交屏障时间轴">
            <rect x="${left}" y="${laneTop}" width="${plotW}" height="${chartBottom - laneTop}" rx="4" fill="var(--surface-1)" stroke="var(--border)" />
            <rect x="${winX1.toFixed(1)}" y="${laneTop + 1}" width="${(winX2 - winX1).toFixed(1)}" height="${chartBottom - laneTop - 2}" fill="var(--info-soft)" opacity="0.55" />
            <rect x="${winX2.toFixed(1)}" y="${laneTop + 1}" width="${(graceX2 - winX2).toFixed(1)}" height="${chartBottom - laneTop - 2}" fill="var(--ember-soft)" opacity="0.95" />
            <rect x="${graceX2.toFixed(1)}" y="${laneTop + 1}" width="${(right - graceX2).toFixed(1)}" height="${chartBottom - laneTop - 2}" fill="var(--err-soft)" opacity="0.85" />

            <line x1="${winX1.toFixed(1)}" y1="${laneTop}" x2="${winX1.toFixed(1)}" y2="${chartBottom}" stroke="var(--info)" stroke-width="1.2" stroke-dasharray="3 3" />
            <line x1="${winX2.toFixed(1)}" y1="${laneTop}" x2="${winX2.toFixed(1)}" y2="${chartBottom}" stroke="var(--ember)" stroke-width="1.3" stroke-dasharray="3 3" />
            <line x1="${graceX2.toFixed(1)}" y1="${laneTop}" x2="${graceX2.toFixed(1)}" y2="${chartBottom}" stroke="var(--err)" stroke-width="1.3" stroke-dasharray="3 3" />

            <g font-family="var(--font-mono)" font-size="9.5">
              <text x="${((winX1 + winX2) / 2).toFixed(1)}" y="18" fill="var(--info)" text-anchor="middle">COMMIT WINDOW · 90T (1000–1090)</text>
              <text x="${((winX2 + graceX2) / 2).toFixed(1)}" y="18" fill="var(--ember)" text-anchor="middle">+5t</text>
              <text x="${((graceX2 + right) / 2).toFixed(1)}" y="18" fill="var(--err)" text-anchor="middle">REJECT</text>
            </g>

            ${lanesSvg}

            <g font-family="var(--font-mono)" font-size="9.5" fill="var(--text-3)" text-anchor="middle">
              <text x="${xOf(1000).toFixed(1)}" y="162">1000</text>
              <text x="${xOf(1030).toFixed(1)}" y="162">1030</text>
              <text x="${xOf(1060).toFixed(1)}" y="162">1060</text>
              <text x="${xOf(1090).toFixed(1)}" y="162" fill="var(--ember)">1090</text>
              <text x="${xOf(1108).toFixed(1)}" y="162" fill="var(--err)">1110</text>
            </g>
          </svg>
        </div>
        <div class="chain-slot-summary">${summaryHtml}</div>
      `;
    }

    [...checkboxes, ...ticks, rttInput].forEach((el) => {
      el.addEventListener('input', evaluate);
      el.addEventListener('change', evaluate);
    });
    evaluate();
  }

  initChrome();
  syncHubQuizProgress();
  document.querySelectorAll('[data-sim="prediction-reconcile"]').forEach(mountPredictionSim);
  document.querySelectorAll('[data-sim="combustion-barrier"]').forEach(mountChainBarrierSim);
})();
