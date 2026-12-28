(() => {
  'use strict';

  /* =========================
   * 1. Accessible Tabs Logic
   * ========================= */
  const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
  const panels = Array.from(document.querySelectorAll('[role="tabpanel"]'));

  function activateTab(targetTab, focusTab = false) {
    for (const tab of tabs) {
      const selected = tab === targetTab;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      const panel = document.getElementById(tab.dataset.panel);
      if (panel) {
        if (selected) {
          panel.removeAttribute('hidden');
        } else {
          panel.setAttribute('hidden', 'until-found');
        }
      }
    }
    if (focusTab) targetTab.focus();
  }

  tabs.forEach((tab, idx) => {
    tab.addEventListener('click', () => activateTab(tab));
    tab.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        activateTab(tabs[(idx + 1) % tabs.length], true);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        activateTab(tabs[(idx - 1 + tabs.length) % tabs.length], true);
      } else if (e.key === 'Home') {
        e.preventDefault();
        activateTab(tabs[0], true);
      } else if (e.key === 'End') {
        e.preventDefault();
        activateTab(tabs[tabs.length - 1], true);
      }
    });
  });

  // Sync tab state when browser find-in-page reveals a hidden="until-found" panel
  panels.forEach((panel) => {
    panel.addEventListener('beforematch', () => {
      const owner = tabs.find((t) => t.dataset.panel === panel.id);
      if (owner) activateTab(owner);
    });
  });

  /* =========================
   * Helper: Sync CSS range progress
   * ========================= */
  function syncSlider(slider, valueText) {
    slider.style.setProperty('--attr-min', slider.min || '0');
    slider.style.setProperty('--attr-max', slider.max || '100');
    slider.style.setProperty('--control-value', slider.value);
    if (valueText) {
      slider.setAttribute('aria-valuetext', valueText);
    }
  }

  /* =========================
   * 2. Experiment 1: Sampling Lab
   * ========================= */
  const SCENARIOS = {
    fact: {
      prefix: '中国的首都是',
      suffix: '。',
      tokens: [
        { text: '北京', logit: 7.4, kind: 'safe', note: '唯一准确事实答案' },
        { text: '北京市', logit: 6.2, kind: 'safe', note: '准确但略书面化的表达' },
        { text: '首都北京', logit: 5.1, kind: 'safe', note: '语义重复但事实正确' },
        { text: '上海', logit: 4.3, kind: 'risk', note: '高频共现城市，但事实错误（典型幻觉）' },
        { text: '南京', logit: 3.9, kind: 'risk', note: '历史古都干扰项，当下事实错误' },
        { text: '西安', logit: 3.6, kind: 'risk', note: '历史联想词，事实错误' },
        { text: '杭州', logit: 3.3, kind: 'risk', note: '热门城市长尾干扰' },
        { text: '广州', logit: 3.0, kind: 'risk', note: '一线城市长尾干扰' },
        { text: '深圳', logit: 2.8, kind: 'risk', note: '高频现代城市干扰' },
        { text: '一个', logit: 2.5, kind: 'creative', note: '拐弯句式（如「一个历史悠久的城市」）' },
        { text: '东京', logit: 2.1, kind: 'risk', note: '跨国首都串味幻觉' },
        { text: '火星基地', logit: 1.4, kind: 'risk', note: '极端长尾胡言乱语' }
      ]
    },
    code: {
      prefix: 'const res = await fetch(',
      suffix: ');',
      tokens: [
        { text: 'url', logit: 7.4, kind: 'safe', note: '标准变量名，语法与语义最稳妥' },
        { text: 'apiUrl', logit: 6.7, kind: 'safe', note: '常见 API 地址变量' },
        { text: "'/api/user'", logit: 6.0, kind: 'safe', note: '合理的相对路径接口' },
        { text: 'endpoint', logit: 5.5, kind: 'safe', note: '工程常见命名' },
        { text: 'requestUrl', logit: 4.6, kind: 'safe', note: '清晰合法的参数' },
        { text: '`https://...`', logit: 4.0, kind: 'creative', note: '模板字符串，需核查域名是否真实' },
        { text: 'config.url', logit: 3.5, kind: 'safe', note: '对象属性引用' },
        { text: 'data', logit: 2.7, kind: 'risk', note: '变量语义错位，容易传入非 URL 对象' },
        { text: 'null', logit: 2.0, kind: 'risk', note: '运行时异常风险' },
        { text: 'window.magic()', logit: 1.4, kind: 'risk', note: '凭空编造不存在的 API（代码幻觉）' },
        { text: '12345', logit: 0.9, kind: 'risk', note: '错误类型参数' },
        { text: 'SELECT *', logit: 0.2, kind: 'risk', note: '跨语言语法污染' }
      ]
    },
    creative: {
      prefix: '深夜的便利店推门进来一只',
      suffix: '。',
      tokens: [
        { text: '橘猫', logit: 6.4, kind: 'safe', note: '最常见、最接地气的日常画面' },
        { text: '淋湿的流浪狗', logit: 6.0, kind: 'safe', note: '温暖现实主义开篇' },
        { text: '浑身发抖的小猫', logit: 5.6, kind: 'safe', note: '情绪细腻的常见延续' },
        { text: '叼着硬币的乌鸦', logit: 5.1, kind: 'creative', note: '带一点奇幻悬疑感，非常抓人' },
        { text: '发光的纸鹤', logit: 4.7, kind: 'creative', note: '轻奇幻意象，有故事延展性' },
        { text: '穿雨衣的企鹅', logit: 4.2, kind: 'creative', note: '荒诞幽默风格' },
        { text: '机械狐狸', logit: 3.8, kind: 'creative', note: '赛博朋克设定切入' },
        { text: '透明的蓝鲸', logit: 3.1, kind: 'creative', note: '超现实梦境风格' },
        { text: '打着领带的松鼠', logit: 2.6, kind: 'creative', note: '童话拟人风格' },
        { text: '微波炉', logit: 1.7, kind: 'risk', note: '量词与常识冲突（语义崩坏前兆）' },
        { text: '404报错', logit: 1.1, kind: 'risk', note: '跳戏/逻辑断裂' },
        { text: '递归三角形', logit: 0.4, kind: 'risk', note: '无意义词堆砌（高温度崩塌）' }
      ]
    }
  };

  const PRESETS = {
    strict: { temp: 0.15, topP: 0.80, topK: 5 },
    balanced: { temp: 0.70, topP: 0.90, topK: 10 },
    creative: { temp: 1.20, topP: 0.95, topK: 12 },
    chaos: { temp: 1.85, topP: 1.00, topK: 12 }
  };

  let currentScenarioKey = 'fact';
  let inspectedIdx = -1;
  let pickedIdx = -1;
  let currentDist = [];

  const sliderTemp = document.getElementById('slider-temp');
  const sliderTopP = document.getElementById('slider-topp');
  const sliderTopK = document.getElementById('slider-topk');
  const valTemp = document.getElementById('val-temp');
  const valTopP = document.getElementById('val-topp');
  const valTopK = document.getElementById('val-topk');

  const promptPrefixEl = document.getElementById('prompt-prefix');
  const promptChosenEl = document.getElementById('prompt-chosen');
  const promptVerdictEl = document.getElementById('prompt-verdict');

  const metricEntropyEl = document.getElementById('metric-entropy');
  const metricPoolEl = document.getElementById('metric-pool');
  const metricSafeEl = document.getElementById('metric-safe');
  const metricRiskEl = document.getElementById('metric-risk');

  const tokenBarsEl = document.getElementById('token-bars');
  const inspectorEl = document.getElementById('token-inspector');
  const samplingInsightEl = document.getElementById('sampling-insight');
  const mcBoxEl = document.getElementById('mc-box');
  const mcStatsEl = document.getElementById('mc-stats');

  function computeDistribution(tokens, temp, topP, topK) {
    // Softmax with numerical stability
    const scaled = tokens.map((t) => t.logit / temp);
    const maxScaled = Math.max(...scaled);
    const exps = scaled.map((v) => Math.exp(v - maxScaled));
    const sumExp = exps.reduce((a, b) => a + b, 0);

    const rawList = tokens.map((t, idx) => ({
      ...t,
      idx,
      scaled: scaled[idx],
      rawProb: exps[idx] / sumExp
    }));

    // Sort descending by rawProb
    const sorted = [...rawList].sort((a, b) => b.rawProb - a.rawProb);

    // Apply Top-K first, then Top-P (always keep at least top 1 token)
    let cumProb = 0;
    let keepCount = 0;
    const processed = sorted.map((item, rank) => {
      const passK = rank < topK;
      const passP = rank === 0 || cumProb < topP;
      const kept = passK && passP;
      if (passK) cumProb += item.rawProb;
      if (kept) keepCount++;
      return {
        ...item,
        rank,
        kept,
        cutReason: !passK ? 'Top-K 截断' : !passP ? 'Top-P 截断' : ''
      };
    });

    // Renormalize kept tokens
    const keptSum = processed.reduce((acc, x) => acc + (x.kept ? x.rawProb : 0), 0) || 1;
    const finalDist = processed.map((item) => ({
      ...item,
      finalProb: item.kept ? item.rawProb / keptSum : 0
    }));

    // Shannon entropy in bits over final distribution
    let entropy = 0;
    for (const item of finalDist) {
      if (item.finalProb > 1e-12) {
        entropy -= item.finalProb * Math.log2(item.finalProb);
      }
    }

    const safeProb = finalDist
      .filter((x) => x.kind === 'safe' || (currentScenarioKey === 'creative' && x.kind === 'creative'))
      .reduce((acc, x) => acc + x.finalProb, 0);
    const riskProb = finalDist
      .filter((x) => x.kind === 'risk')
      .reduce((acc, x) => acc + x.finalProb, 0);

    return { finalDist, entropy, keepCount, safeProb, riskProb };
  }

  function renderInspector(item, temp) {
    if (!item) {
      inspectorEl.innerHTML =
        '点击或悬停任意候选词条，查看该词的原始打分 Logit z<sub>i</sub>、温度缩放 z<sub>i</sub>/T 与最终概率计算过程。';
      return;
    }
    const statusText = item.kept
      ? `进入采样池 → 归一化最终概率 ${(item.finalProb * 100).toFixed(2)}%`
      : `已被 ${item.cutReason}（过滤前 Softmax 概率 ${(item.rawProb * 100).toFixed(2)}%）`;
    inspectorEl.innerHTML =
      `词「<strong>${item.text}</strong>」｜原始 Logit z = ${item.logit.toFixed(1)} ｜ ` +
      `缩放 z/T = ${(item.logit / temp).toFixed(2)} ｜ ${statusText} ｜ 备注：${item.note}`;
  }

  function buildSamplingInsight(temp, topP, topK, riskProb, keepCount) {
    if (temp <= 0.25) {
      return `<strong>低温度锁定模式（T = ${temp.toFixed(2)}）</strong>：最高分词的概率被大幅拉高，目前候选池有效词仅 ${keepCount} 个，幻觉风险仅 ${(riskProb * 100).toFixed(1)}%。非常适合事实问答、信息抽取和代码补全，但用于写故事会显得呆板。`;
    }
    if (temp >= 1.4 && topP >= 0.95) {
      return `<strong>高温 + 放开 Top-P 警告（幻觉风险 ${(riskProb * 100).toFixed(1)}%）</strong>：当 T 拉高到 ${temp.toFixed(2)} 且 Top-P 几乎不截断时，原本排在末尾的错误词被显著抬升，这就是 AI「一本正经胡说八道」的直接数学来源。试着把 <strong>Top-P 降到 0.75</strong>，观察长尾噪音如何瞬间被切掉！`;
    }
    if (temp >= 1.1 && topP <= 0.85) {
      return `<strong>核采样兜底生效中</strong>：虽然温度较高（T = ${temp.toFixed(2)}），但 Top-P = ${topP.toFixed(2)} 与 Top-K = ${topK} 共同截断了最底层的离谱长尾词，将幻觉风险压制在 ${(riskProb * 100).toFixed(1)}%，实现了「有创意但不胡说」。`;
    }
    return `<strong>均衡采样区间（T = ${temp.toFixed(2)}, Top-P = ${topP.toFixed(2)}）</strong>：分布保留了 ${keepCount} 个候选词，偏离/幻觉概率为 ${(riskProb * 100).toFixed(1)}%。你可以切换上方「故事续写」语境，对比同一套参数在低熵题和高熵题里的表现差异。`;
  }

  function renderSamplingLab() {
    const temp = parseFloat(sliderTemp.value);
    const topP = parseFloat(sliderTopP.value);
    const topK = parseInt(sliderTopK.value, 10);

    valTemp.textContent = temp.toFixed(2);
    valTopP.textContent = topP.toFixed(2);
    valTopK.textContent = String(topK);

    syncSlider(sliderTemp, `温度 ${temp.toFixed(2)}`);
    syncSlider(sliderTopP, `Top-P ${topP.toFixed(2)}`);
    syncSlider(sliderTopK, `Top-K ${topK} 个词`);

    const scenario = SCENARIOS[currentScenarioKey];
    promptPrefixEl.textContent = scenario.prefix;

    const { finalDist, entropy, keepCount, safeProb, riskProb } = computeDistribution(
      scenario.tokens,
      temp,
      topP,
      topK
    );
    currentDist = finalDist;

    metricEntropyEl.textContent = `${entropy.toFixed(2)} bits`;
    metricPoolEl.textContent = `${keepCount} / ${scenario.tokens.length} 词`;
    metricSafeEl.textContent = `${(safeProb * 100).toFixed(1)}%`;
    metricRiskEl.textContent = `${(riskProb * 100).toFixed(1)}%`;

    tokenBarsEl.innerHTML = '';
    finalDist.forEach((item, rankIdx) => {
      const row = document.createElement('div');
      row.className = 'bar-row';
      if (!item.kept) row.classList.add('is-cut');
      if (item.idx === pickedIdx) row.classList.add('is-picked');
      if (item.idx === inspectedIdx) row.classList.add('is-inspected');

      const fillPct = item.kept ? item.finalProb * 100 : item.rawProb * 100;
      const fillClass = item.kept ? item.kind : 'cut';
      const tagClass = !item.kept
        ? 'cut'
        : item.kind === 'risk'
          ? 'kept-risk'
          : item.kind === 'creative'
            ? 'kept-creative'
            : 'kept';
      const tagLabel = !item.kept
        ? '截断'
        : item.kind === 'risk'
          ? '风险'
          : item.kind === 'creative'
            ? '发散'
            : '合理';

      row.innerHTML = `
        <span class="tok-name" title="${item.text}">${rankIdx + 1}. ${item.text}</span>
        <div class="bar-track">
          <div class="bar-fill ${fillClass}" style="width: ${Math.max(fillPct, 0.8).toFixed(2)}%"></div>
        </div>
        <span class="tok-prob">${item.kept ? (item.finalProb * 100).toFixed(1) + '%' : '0.0%'}</span>
        <span class="tok-tag ${tagClass}">${tagLabel}</span>
      `;

      row.addEventListener('mouseenter', () => {
        inspectedIdx = item.idx;
        renderInspector(item, temp);
      });
      row.addEventListener('click', () => {
        inspectedIdx = item.idx;
        renderInspector(item, temp);
      });
      tokenBarsEl.appendChild(row);
    });

    const activeInspect = finalDist.find((x) => x.idx === inspectedIdx);
    renderInspector(activeInspect || null, temp);
    samplingInsightEl.innerHTML = buildSamplingInsight(temp, topP, topK, riskProb, keepCount);
  }

  function drawOneToken() {
    const r = Math.random();
    let acc = 0;
    let chosen = currentDist[0];
    for (const item of currentDist) {
      if (!item.kept) continue;
      acc += item.finalProb;
      if (r <= acc) {
        chosen = item;
        break;
      }
    }
    return chosen;
  }

  document.getElementById('btn-sample-one').addEventListener('click', () => {
    const chosen = drawOneToken();
    pickedIdx = chosen.idx;
    inspectedIdx = chosen.idx;
    const scenario = SCENARIOS[currentScenarioKey];
    promptChosenEl.textContent = chosen.text + scenario.suffix;
    promptChosenEl.className = `prompt-blank is-${chosen.kind}`;

    if (chosen.kind === 'safe') {
      promptVerdictEl.textContent = `命中合理答案（概率 ${(chosen.finalProb * 100).toFixed(1)}%）`;
    } else if (chosen.kind === 'creative') {
      promptVerdictEl.textContent = `命中发散联想（概率 ${(chosen.finalProb * 100).toFixed(1)}%）`;
    } else {
      promptVerdictEl.textContent = `触发偏离/幻觉！（概率 ${(chosen.finalProb * 100).toFixed(1)}%）`;
    }
    renderSamplingLab();
  });

  document.getElementById('btn-sample-100').addEventListener('click', () => {
    const counts = { safe: 0, creative: 0, risk: 0 };
    const topFreq = new Map();
    for (let i = 0; i < 100; i++) {
      const c = drawOneToken();
      counts[c.kind]++;
      topFreq.set(c.text, (topFreq.get(c.text) || 0) + 1);
    }
    const topEntries = Array.from(topFreq.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([word, n]) => `「${word}」${n}次`)
      .join('、');

    mcBoxEl.hidden = false;
    mcStatsEl.innerHTML = `
      <div class="mc-row"><span>合理/准确输出</span><strong style="color:var(--safe)">${counts.safe} 次</strong></div>
      <div class="mc-row"><span>发散联想输出</span><strong style="color:var(--creative)">${counts.creative} 次</strong></div>
      <div class="mc-row"><span>偏离/幻觉输出</span><strong style="color:var(--risk)">${counts.risk} 次</strong></div>
      <div style="margin-top:4px;color:var(--ink-muted);font-size:12px;">高频出现：${topEntries}</div>
    `;
  });

  document.getElementById('btn-mc-clear').addEventListener('click', () => {
    mcBoxEl.hidden = true;
  });

  // Scenario switch
  document.querySelectorAll('.chip[data-scenario]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.chip[data-scenario]').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      currentScenarioKey = btn.dataset.scenario;
      pickedIdx = -1;
      inspectedIdx = -1;
      promptChosenEl.textContent = '？';
      promptChosenEl.className = 'prompt-blank';
      promptVerdictEl.textContent = '点击右侧「抽样 1 次」观察输出';
      mcBoxEl.hidden = true;
      renderSamplingLab();
    });
  });

  // Presets
  function clearPresetActive() {
    document.querySelectorAll('.preset-btn').forEach((b) => b.classList.remove('is-active'));
  }

  document.querySelectorAll('.preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = PRESETS[btn.dataset.preset];
      if (!p) return;
      clearPresetActive();
      btn.classList.add('is-active');
      sliderTemp.value = p.temp.toFixed(2);
      sliderTopP.value = p.topP.toFixed(2);
      sliderTopK.value = String(p.topK);
      renderSamplingLab();
    });
  });

  [sliderTemp, sliderTopP, sliderTopK].forEach((s) => {
    s.addEventListener('input', () => {
      clearPresetActive();
      renderSamplingLab();
    });
  });

  /* =========================
   * 3. Experiment 2: Lost in the Middle Lab
   * ========================= */
  const CTX_LABELS = ['4K tokens', '16K tokens', '32K tokens', '128K tokens'];
  const CTX_DEPTHS = [0.14, 0.24, 0.34, 0.45]; // Mid-valley drop intensity
  const DISTRACT_LABELS = ['低（无关文本）', '中（同主题文档）', '高（近似旧条款）'];
  const DISTRACT_PENALTIES = [0.0, 0.08, 0.17];

  const sliderPos = document.getElementById('slider-pos');
  const sliderCtx = document.getElementById('slider-ctx');
  const sliderDistract = document.getElementById('slider-distract');
  const toggleRestate = document.getElementById('toggle-restate');

  const valPos = document.getElementById('val-pos');
  const valCtx = document.getElementById('val-ctx');
  const valDistract = document.getElementById('val-distract');

  const docRailEl = document.getElementById('doc-rail');
  const zoneBadgeEl = document.getElementById('zone-badge');
  const metricRecallEl = document.getElementById('metric-recall');
  const metricAttnWeightEl = document.getElementById('metric-attn-weight');
  const metricDropEl = document.getElementById('metric-drop');
  const uCurveSvg = document.getElementById('u-curve-svg');
  const attentionInsightEl = document.getElementById('attention-insight');
  const simOutputEl = document.getElementById('sim-output');

  // Parametric U-curve grounded in Liu et al. (TACL 2024) primacy + recency pattern
  function recallAtPosition(pos, ctxIdx, distractIdx, restate) {
    const x = (pos - 1) / 19; // 0.0 -> 1.0
    const primacy = Math.exp(-x * 5.2);
    const recency = Math.exp(-(1 - x) * 4.4) * 0.92;
    const edgeBoost = Math.max(primacy, recency);

    const baseCeiling = 0.96 - distractIdx * 0.03 - ctxIdx * 0.012;
    const valleyDepth = CTX_DEPTHS[ctxIdx] + DISTRACT_PENALTIES[distractIdx];

    let recall = baseCeiling - valleyDepth * (1 - edgeBoost);
    if (restate) {
      // Restating key constraint at the end lifts middle-position recall toward recency anchor
      const endAnchor = baseCeiling - valleyDepth * (1 - 0.92);
      recall = Math.max(recall, endAnchor - 0.03);
    }
    return Math.max(0.24, Math.min(0.98, recall));
  }

  function renderAttentionCurve(pos, ctxIdx, distractIdx, restate) {
    const W = 640;
    const H = 280;
    const padL = 52;
    const padR = 24;
    const padT = 26;
    const padB = 42;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const toX = (p) => padL + ((p - 1) / 19) * plotW;
    const toY = (val) => padT + (1 - (val - 0.2) / 0.85) * plotH;

    const rawPoints = [];
    const activePoints = [];
    for (let p = 1; p <= 20; p++) {
      const rRaw = recallAtPosition(p, ctxIdx, distractIdx, false);
      const rAct = recallAtPosition(p, ctxIdx, distractIdx, restate);
      rawPoints.push({ p, val: rRaw, x: toX(p), y: toY(rRaw) });
      activePoints.push({ p, val: rAct, x: toX(p), y: toY(rAct) });
    }

    const pathD = (pts) =>
      pts.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(' ');

    const cur = activePoints[pos - 1];
    const midX1 = toX(7);
    const midX2 = toX(14);

    // Horizontal grid lines
    const gridVals = [0.2, 0.4, 0.6, 0.8, 1.0];
    const gridSvg = gridVals
      .map((gv) => {
        const y = toY(gv);
        return `
          <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="#e5e0d6" stroke-width="1" />
          <text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="#71717a" font-size="11" font-family="ui-monospace, monospace">${Math.round(gv * 100)}%</text>
        `;
      })
      .join('');

    const xTicks = [1, 5, 10, 15, 20]
      .map((t) => {
        const x = toX(t);
        return `<text x="${x.toFixed(1)}" y="${H - 16}" text-anchor="middle" fill="#71717a" font-size="11" font-family="ui-monospace, monospace">第${t}段</text>`;
      })
      .join('');

    uCurveSvg.innerHTML = `
      <!-- Shaded Lost in the Middle Zone -->
      <rect x="${midX1.toFixed(1)}" y="${padT}" width="${(midX2 - midX1).toFixed(1)}" height="${plotH}" fill="rgba(194, 65, 12, 0.07)" rx="4" />
      <text x="${((midX1 + midX2) / 2).toFixed(1)}" y="${padT + 16}" text-anchor="middle" fill="#c2410c" font-size="11" font-weight="600">中段迷失区（第7–14段）</text>

      ${gridSvg}
      ${xTicks}

      ${
        restate
          ? `<path d="${pathD(rawPoints)}" fill="none" stroke="#94a3b8" stroke-width="2" stroke-dasharray="5 4" />`
          : ''
      }
      <path d="${pathD(activePoints)}" fill="none" stroke="#1d4ed8" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />

      <!-- Vertical guide for selected position -->
      <line x1="${cur.x.toFixed(1)}" y1="${cur.y.toFixed(1)}" x2="${cur.x.toFixed(1)}" y2="${padT + plotH}" stroke="#0f766e" stroke-width="1.5" stroke-dasharray="3 3" />
      <circle cx="${cur.x.toFixed(1)}" cy="${cur.y.toFixed(1)}" r="7" fill="#0f766e" stroke="#ffffff" stroke-width="2.5" />
      <rect x="${Math.min(W - 122, Math.max(padL + 4, cur.x - 52)).toFixed(1)}" y="${Math.max(4, cur.y - 34).toFixed(1)}" width="104" height="24" rx="6" fill="#18181b" />
      <text x="${Math.min(W - 70, Math.max(padL + 56, cur.x)).toFixed(1)}" y="${Math.max(20, cur.y - 18).toFixed(1)}" text-anchor="middle" fill="#ffffff" font-size="11.5" font-weight="700" font-family="ui-monospace, monospace">第${pos}段: ${(cur.val * 100).toFixed(0)}%</text>
    `;
  }

  function renderAttentionLab() {
    const pos = parseInt(sliderPos.value, 10);
    const ctxIdx = parseInt(sliderCtx.value, 10);
    const distractIdx = parseInt(sliderDistract.value, 10);
    const restate = toggleRestate.checked;

    valPos.textContent = `第 ${pos} / 20 段`;
    valCtx.textContent = CTX_LABELS[ctxIdx];
    valDistract.textContent = DISTRACT_LABELS[distractIdx];

    syncSlider(sliderPos, `第 ${pos} 段`);
    syncSlider(sliderCtx, CTX_LABELS[ctxIdx]);
    syncSlider(sliderDistract, DISTRACT_LABELS[distractIdx]);

    const currentRecall = recallAtPosition(pos, ctxIdx, distractIdx, restate);
    const topRecall = recallAtPosition(1, ctxIdx, distractIdx, false);
    const dropPct = Math.max(0, (topRecall - currentRecall) * 100);

    // Relative attention density (normalized around middle baseline = 1.0x)
    const midRecall = recallAtPosition(10, ctxIdx, distractIdx, false);
    const relWeight = currentRecall / Math.max(0.2, midRecall);

    metricRecallEl.textContent = `${(currentRecall * 100).toFixed(1)}%`;
    metricRecallEl.className = `metric-val ${currentRecall >= 0.78 ? 'good' : 'warn'}`;
    metricAttnWeightEl.textContent = `${relWeight.toFixed(2)}×`;
    metricDropEl.textContent = dropPct < 0.5 ? '0.0%' : `-${dropPct.toFixed(1)}%`;

    // Zone badge
    const inMiddle = pos >= 7 && pos <= 14;
    if (restate) {
      zoneBadgeEl.textContent = `已启用末尾重申（原位于第 ${pos} 段 → 尾部锚定）`;
      zoneBadgeEl.className = 'zone-badge is-strong';
    } else if (inMiddle) {
      zoneBadgeEl.textContent = `当前位于：中段迷失区（第 ${pos} / 20 段）`;
      zoneBadgeEl.className = 'zone-badge';
    } else if (pos <= 3) {
      zoneBadgeEl.textContent = `当前位于：首部强关注区（第 ${pos} / 20 段）`;
      zoneBadgeEl.className = 'zone-badge is-strong';
    } else if (pos >= 18) {
      zoneBadgeEl.textContent = `当前位于：尾部近因强区（第 ${pos} / 20 段）`;
      zoneBadgeEl.className = 'zone-badge is-strong';
    } else {
      zoneBadgeEl.textContent = `当前位于：过渡衰减区（第 ${pos} / 20 段）`;
      zoneBadgeEl.className = 'zone-badge';
    }

    // Build 20-slot clickable document rail
    docRailEl.innerHTML = '';
    for (let p = 1; p <= 20; p++) {
      const slot = document.createElement('button');
      slot.type = 'button';
      slot.className = 'doc-slot';
      if (p === pos) slot.classList.add('is-gold');
      if (restate && p === 20) slot.classList.add('is-restate');

      const rVal = recallAtPosition(p, ctxIdx, distractIdx, false);
      const heatHeight = Math.round(((rVal - 0.2) / 0.8) * 100);
      slot.setAttribute('aria-label', `将黄金条款放到第 ${p} 段`);
      slot.innerHTML = `
        <div class="heat-bar" style="height: ${Math.max(15, Math.min(100, heatHeight))}%"></div>
        ${p === pos ? '<span class="gold-star" aria-hidden="true">★</span>' : ''}
        <span>#${p}</span>
      `;
      slot.addEventListener('click', () => {
        sliderPos.value = String(p);
        renderAttentionLab();
      });
      docRailEl.appendChild(slot);
    }

    renderAttentionCurve(pos, ctxIdx, distractIdx, restate);

    // Dynamic explanation
    if (restate) {
      attentionInsightEl.innerHTML = `<strong>优化生效（灰虚线 vs 蓝实线）</strong>：尽管原始黄金条款仍藏在第 ${pos} 段，但在文档末尾用一句话重申约束后，模型借助<strong>近因效应</strong>将命中率拉升至 <strong>${(currentRecall * 100).toFixed(1)}%</strong>。这就是写长 Prompt 时推荐「首尾三明治结构」的原因。`;
    } else if (inMiddle) {
      attentionInsightEl.innerHTML = `<strong>触发「中间迷失」洼地</strong>：在 ${CTX_LABELS[ctxIdx]} 长度 + ${DISTRACT_LABELS[distractIdx]} 条件下，第 ${pos} 段的模拟命中率比放在开头低了 <strong>${dropPct.toFixed(1)} 个百分点</strong>。试着把它拖到第 1 段、第 20 段，或勾选左侧「末尾重申」看对比。`;
    } else {
      attentionInsightEl.innerHTML = `<strong>处于注意力高地（第 ${pos} 段）</strong>：得益于 ${pos <= 6 ? '首因效应（Attention Sink）' : '近因效应（距离生成位置最近）'}，当前命中率达到 <strong>${(currentRecall * 100).toFixed(1)}%</strong>。你可以把滑块拖到第 10 段，对比长上下文中段的衰减幅度。`;
    }
  }

  document.getElementById('btn-test-recall').addEventListener('click', () => {
    const pos = parseInt(sliderPos.value, 10);
    const ctxIdx = parseInt(sliderCtx.value, 10);
    const distractIdx = parseInt(sliderDistract.value, 10);
    const restate = toggleRestate.checked;

    const prob = recallAtPosition(pos, ctxIdx, distractIdx, restate);
    const hit = Math.random() < prob;
    if (hit) {
      simOutputEl.className = 'sim-output hit';
      simOutputEl.innerHTML = `<strong>✅ 命中黄金条款！</strong>（当前条件命中概率 ${(prob * 100).toFixed(1)}%）<br>模型成功定位到第 ${pos} 段的最新约束${restate ? '（末尾重申起到了关键锚定作用）' : ''}，按要求给出了准确回答。`;
    } else {
      simOutputEl.className = 'sim-output miss';
      simOutputEl.innerHTML = `<strong>⚠️ 发生「中段漏看」！</strong>（当前条件命中概率仅 ${(prob * 100).toFixed(1)}%）<br>模型忽略了夹在第 ${pos} 段的黄金条款，转而沿用了第 1 段或第 19 段的旧规则来作答。建议把关键规则移至首尾，或勾选「末尾重申」。`;
    }
  });

  [sliderPos, sliderCtx, sliderDistract].forEach((s) => {
    s.addEventListener('input', renderAttentionLab);
  });
  toggleRestate.addEventListener('change', renderAttentionLab);

  /* =========================
   * 4. Panel 3: Practice Checklist
   * ========================= */
  const checklistInputs = Array.from(document.querySelectorAll('#practice-checklist input[type="checkbox"]'));
  const checklistProgressEl = document.getElementById('checklist-progress');

  function updateChecklist() {
    const done = checklistInputs.filter((i) => i.checked).length;
    checklistProgressEl.textContent = `已勾选 ${done} / ${checklistInputs.length} 项${done === checklistInputs.length ? ' · 已掌握全套防幻觉与防漏看工程习惯！' : ''}`;
  }
  checklistInputs.forEach((i) => i.addEventListener('change', updateChecklist));

  /* Initial Render */
  renderSamplingLab();
  renderAttentionLab();
})();
