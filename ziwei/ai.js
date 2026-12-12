/* 紫微斗数 · AI 深度解读（Gemini）
 * 纯前端：访客自带 Gemini API Key，只存本机 localStorage，浏览器直接请求 Google，不经任何中转。
 * buildPrompt() 不依赖 DOM，可在 Node 里复用（module.exports）。
 */
(function (root) {
  'use strict';
  var MG = ['禄', '权', '科', '忌'];
  var DEFAULT_MODEL = 'gemini-3.8-flash';
  var FALLBACK_MODEL = 'gemini-2.5-flash';
  var MODELS = [
    ['gemini-3.8-flash', 'Gemini 3.8 Flash（默认）'],
    ['gemini-2.5-flash', 'Gemini 2.5 Flash（备用）'],
    ['gemini-3.1-pro-preview', 'Gemini 3.1 Pro 预览（更慢更细）'],
    ['gemini-2.5-pro', 'Gemini 2.5 Pro']
  ];
  var LS_KEY = 'ziwei.gemini.key', LS_MODEL = 'ziwei.gemini.model';

  /* ---------------- 命盘 → 文本 ---------------- */
  function pName(p) { return p.name === '命宫' ? '命宫' : p.name + '宫'; }
  function gz(p) { return p.heavenlyStem + p.earthlyBranch; }
  function starStr(s) {
    var a = [];
    if (s.brightness) a.push(s.brightness);
    if (s.mutagen) a.push('化' + s.mutagen);
    return s.name + (a.length ? '（' + a.join('，') + '）' : '');
  }
  function findStar(chart, name) {
    for (var i = 0; i < 12; i++) {
      var p = chart.palaces[i], all = p.majorStars.concat(p.minorStars);
      for (var j = 0; j < all.length; j++) if (all[j].name === name) return p;
    }
    return null;
  }
  function mutagenLine(chart, stars, names, label) {
    return stars.map(function (sn, i) {
      var p = findStar(chart, sn);
      return sn + '化' + MG[i] + (p ? '（入本命' + pName(p) + (names ? '，即' + label + pName({ name: names[p.index] }) : '') + '）' : '');
    }).join('、');
  }
  function mapLine(chart, names, label) {
    return chart.palaces.map(function (p) { return label + pName({ name: names[p.index] }) + '=本命' + pName(p) + '（' + p.earthlyBranch + '）'; }).join('、');
  }
  function majorsOf(p) { return p.majorStars.map(starStr).join('、'); }

  function buildChartText(chart, opts) {
    opts = opts || {};
    var now = opts.year || new Date().getFullYear();
    var next = now + 1;
    var lunarYear = chart.rawDates.lunarDate.lunarYear;
    var L = [];
    var sd = String(chart.solarDate).split('-');
    var ming = chart.palaces.filter(function (p) { return p.name === '命宫'; })[0];
    var shen = chart.palaces.filter(function (p) { return p.isBodyPalace; })[0];
    L.push('【基本资料】');
    L.push('性别：' + chart.gender);
    L.push('阳历：' + (+sd[0]) + '年' + (+sd[1]) + '月' + (+sd[2]) + '日');
    L.push('农历：' + chart.lunarDate + ' ' + chart.time + '（' + chart.timeRange + '）');
    L.push('四柱：' + chart.chineseDate);
    L.push('五行局：' + chart.fiveElementsClass + '；生肖：' + chart.zodiac);
    L.push('命主：' + chart.soul + '；身主：' + chart.body);
    L.push('命宫：' + gz(ming) + '（' + ming.earthlyBranch + '宫）；身宫：' + (shen ? pName(shen) + '（' + shen.earthlyBranch + '）' : '—'));
    var birth = [];
    chart.palaces.forEach(function (p) {
      p.majorStars.concat(p.minorStars).forEach(function (s) { if (s.mutagen) birth.push({ m: s.mutagen, t: s.name + '化' + s.mutagen + '（' + pName(p) + '）' }); });
    });
    birth.sort(function (a, b) { return MG.indexOf(a.m) - MG.indexOf(b.m); });
    var tri = [(ming.index + 6) % 12, (ming.index + 4) % 12, (ming.index + 8) % 12, (ming.index + 6) % 12].map(function (i) { return pName(chart.palaces[i]); });
    L.push('命宫三方四正：命宫本宫，对宫' + tri[0] + '，三合' + tri[1] + '、' + tri[2]);
    L.push('生年四化：' + birth.map(function (x) { return x.t; }).join('、'));
    L.push('');
    L.push('【十二宫】（从命宫起逆排；仆役宫即交友宫；亮度：庙旺得利平不陷）');
    var start = ming.index;
    for (var k = 0; k < 12; k++) {
      var p = chart.palaces[(start - k + 12) % 12];
      var opp = chart.palaces[(p.index + 6) % 12];
      var line = pName(p) + '｜' + gz(p) + (p.isBodyPalace ? '｜身宫' : '') + '｜大限 ' + p.decadal.range[0] + '–' + p.decadal.range[1] + ' 岁';
      line += '｜主星：' + (p.majorStars.length ? majorsOf(p) : '无（空宫，借对宫' + pName(opp) + (opp.majorStars.length ? '的' + majorsOf(opp) : '') + '参看）');
      line += '｜辅星：' + (p.minorStars.length ? p.minorStars.map(starStr).join('、') : '无');
      if (p.adjectiveStars && p.adjectiveStars.length) line += '｜杂曜：' + p.adjectiveStars.map(function (s) { return s.name; }).join('、');
      L.push(line);
    }
    L.push('');
    var age = now - lunarYear + 1;
    L.push('【当前大限】（' + now + ' 年，虚岁 ' + age + '）');
    var dp = null;
    chart.palaces.forEach(function (p) { if (age >= p.decadal.range[0] && age <= p.decadal.range[1]) dp = p; });
    if (!dp) {
      L.push('尚未起运（最早一步大限起于 ' + Math.min.apply(null, chart.palaces.map(function (p) { return p.decadal.range[0]; })) + ' 岁）。');
    } else {
      L.push('大限 ' + dp.decadal.range[0] + '–' + dp.decadal.range[1] + ' 岁，大限命宫在本命' + pName(dp) + '（' + gz(dp) + '），主星：' +
        (dp.majorStars.length ? majorsOf(dp) : '无（空宫，借对宫' + pName(chart.palaces[(dp.index + 6) % 12]) + '）'));
      try {
        var hd = chart.horoscope(now + '-07-01').decadal;
        if (hd && hd.palaceNames && hd.palaceNames.length === 12) L.push('大限十二宫对应：' + mapLine(chart, hd.palaceNames, '大限'));
        if (hd && hd.mutagen && hd.mutagen.length === 4) L.push('大限宫干 ' + hd.heavenlyStem + ' 四化：' + mutagenLine(chart, hd.mutagen, hd.palaceNames, '大限'));
      } catch (e) { /* ignore */ }
    }
    L.push('');
    try {
      var hy = chart.horoscope(next + '-07-01').yearly;
      var yp = chart.palaces[hy.index];
      L.push('【' + next + ' 年流年】');
      L.push(next + ' 年为' + hy.heavenlyStem + hy.earthlyBranch + '年，虚岁 ' + (next - lunarYear + 1) + '；流年命宫在本命' + pName(yp) + '（' + gz(yp) + '），主星：' +
        (yp.majorStars.length ? majorsOf(yp) : '无（空宫，借对宫' + pName(chart.palaces[(yp.index + 6) % 12]) + '）'));
      if (hy.palaceNames && hy.palaceNames.length === 12) L.push('流年十二宫对应：' + mapLine(chart, hy.palaceNames, '流年'));
      if (hy.mutagen && hy.mutagen.length === 4) L.push('流年天干 ' + hy.heavenlyStem + ' 四化：' + mutagenLine(chart, hy.mutagen, hy.palaceNames, '流年'));
    } catch (e) { L.push('（流年数据计算失败）'); }
    return L.join('\n');
  }

  function buildPrompt(chart, opts) {
    opts = opts || {};
    var now = opts.year || new Date().getFullYear(), next = now + 1;
    var head = '你是一位熟悉紫微斗数（三合派传统说法）的传统文化研究者。下面是一张由排盘程序 iztro 排出的完整命盘，' +
      '请以传统文化的角度，用简体中文为命主写一份分节解读。\n\n';
    var rules = '\n\n【写作要求】\n' +
      '1. 只依据上面给出的盘面：星曜、亮度、四化、宫位都以上表为准。盘上没有列出的星曜一律不要提及，不要自行补星、改亮度或改四化；空宫就按“借对宫”说明；星曜亮度照表中写法，不要改成“入庙”等别的等级。大限宫、流年宫的对应关系也以表中所列为准，不要自行推算。\n' +
      '2. 用 Markdown 分节，依次为：\n' +
      '   ## 命格总论（命宫主星、三方四正、身宫、生年四化的整体格局）\n' +
      '   ## 性格\n   ## 事业\n   ## 财运\n   ## 感情婚姻\n' +
      '   ## 健康提示（只讲传统象征说法，并提醒身体状况以医生和体检为准）\n' +
      '   ## 当前大限（' + now + ' 年所在的十年）\n   ## ' + next + ' 流年\n   ## 建议\n' +
      '3. 每节先点出依据（哪一宫、哪些星、哪个四化），再解释含义；每节 2–4 段，总字数 1800–2800 字。\n' +
      '4. 语气温和、务实，多用“倾向”“传统上认为”“宜”等说法，不做绝对断言，不预言具体灾祸、疾病、离婚或寿数。\n' +
      '5. 最后单独一行写：传统文化参考，非预测。';
    return head + buildChartText(chart, opts) + rules;
  }

  /* ---------------- 轻量 Markdown → HTML ---------------- */
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function inline(s) {
    s = esc(s);
    s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/__([^_]+)__/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
    return s;
  }
  function md(src) {
    var lines = String(src).replace(/\r/g, '').split('\n'), out = [], list = null, para = [];
    function flushP() { if (para.length) { out.push('<p>' + inline(para.join(' ')) + '</p>'); para = []; } }
    function flushL() { if (list) { out.push('</' + list + '>'); list = null; } }
    lines.forEach(function (ln) {
      var m;
      if (/^\s*$/.test(ln)) { flushP(); flushL(); return; }
      if ((m = ln.match(/^\s*(#{1,6})\s+(.*)$/))) {
        flushP(); flushL();
        var lv = Math.min(4, Math.max(3, m[1].length + 1));
        out.push('<h' + lv + '>' + inline(m[2].replace(/\s*#+\s*$/, '')) + '</h' + lv + '>'); return;
      }
      if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(ln)) { flushP(); flushL(); out.push('<hr>'); return; }
      if ((m = ln.match(/^\s*>\s?(.*)$/))) { flushP(); flushL(); out.push('<blockquote>' + inline(m[1]) + '</blockquote>'); return; }
      if ((m = ln.match(/^\s*[-*+]\s+(.*)$/)) || (m = ln.match(/^\s*\d+[.)、]\s+(.*)$/))) {
        flushP();
        var t = /^\s*\d/.test(ln) ? 'ol' : 'ul';
        if (list !== t) { flushL(); out.push('<' + t + '>'); list = t; }
        out.push('<li>' + inline(m[1]) + '</li>'); return;
      }
      flushL(); para.push(ln.trim());
    });
    flushP(); flushL();
    return out.join('');
  }

  /* ---------------- Gemini 调用 ---------------- */
  function classify(status, body) {
    var msg = '', reason = '';
    try {
      var j = JSON.parse(body); var e = Array.isArray(j) ? j[0].error : j.error;
      if (e) { msg = e.message || ''; reason = (e.status || '') + ' ' + JSON.stringify(e.details || ''); }
    } catch (x) { msg = String(body || '').slice(0, 200); }
    var all = (msg + ' ' + reason);
    if (/API_KEY_INVALID|API key not valid|API key expired|invalid api key/i.test(all)) return { kind: 'key', text: 'API Key 无效或已过期。请检查是否复制完整（通常以 AIza 开头），或到 Google AI Studio 重新生成。' };
    if (/location is not supported|FAILED_PRECONDITION|unsupported_country|not available in your country/i.test(all)) return { kind: 'region', text: '当前网络所在地区不支持 Gemini API（例如中国大陆、香港地区直连会被拒绝）。' };
    if (status === 403 || /PERMISSION_DENIED/.test(all)) return { kind: 'key', text: '这个 Key 没有调用 Gemini API 的权限（403）。请确认已在 Google AI Studio 启用，或换一个 Key。' };
    if (status === 429 || /RESOURCE_EXHAUSTED/.test(all)) return { kind: 'quota', text: '这个 Key 的额度或频率已用完（429）。稍等一会儿再试，或换用其他模型。' };
    if (status === 404 || /NOT_FOUND|is not found|not supported for/i.test(all)) return { kind: 'model', text: '所选模型暂不可用（404）。' };
    if (status >= 500) return { kind: 'server', text: 'Google 服务暂时出错（' + status + '）。' };
    return { kind: 'other', text: '请求失败（' + status + '）' + (msg ? '：' + msg.slice(0, 160) : '') };
  }

  // 返回 {ok:true} 或 {ok:false, kind, text, started}
  function streamOnce(model, key, prompt, signal, onText) {
    var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':streamGenerateContent?alt=sse';
    var body = { contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: 0.7, maxOutputTokens: 8192 } };
    var started = false;
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body), signal: signal })
      .then(function (res) {
        if (!res.ok) return res.text().then(function (t) { var c = classify(res.status, t); c.ok = false; return c; });
        if (!res.body || !res.body.getReader) {
          return res.text().then(function (t) { return handleChunk(t, true); });
        }
        var reader = res.body.getReader(), dec = new TextDecoder('utf-8'), buf = '', blocked = null, finish = '';
        function handleEvent(data) {
          if (!data || data === '[DONE]') return;
          var j; try { j = JSON.parse(data); } catch (e) { return; }
          if (j.error) { blocked = classify(j.error.code || 500, JSON.stringify(j)); return; }
          if (j.promptFeedback && j.promptFeedback.blockReason) blocked = { kind: 'blocked', text: '内容被 Gemini 安全策略拦截（' + j.promptFeedback.blockReason + '）。' };
          var c = j.candidates && j.candidates[0]; if (!c) return;
          if (c.finishReason) finish = c.finishReason;
          var parts = (c.content && c.content.parts) || [];
          parts.forEach(function (pt) { if (pt.text && !pt.thought) { started = true; onText(pt.text); } });
        }
        function handleChunk(t, final) {
          buf += t;
          var evs = buf.split(/\r?\n\r?\n/); buf = final ? '' : evs.pop();
          evs.forEach(function (ev) {
            var d = ev.split(/\r?\n/).filter(function (l) { return l.indexOf('data:') === 0; }).map(function (l) { return l.slice(5).trim(); }).join('');
            handleEvent(d);
          });
          if (final) {
            if (blocked && !started) { blocked.ok = false; return blocked; }
            if (!started) return { ok: false, kind: 'empty', text: '模型没有返回内容' + (finish ? '（' + finish + '）' : '') + '。' };
            return { ok: true, finish: finish };
          }
        }
        function pump() {
          return reader.read().then(function (r) {
            if (r.done) return handleChunk(dec.decode(), true);
            handleChunk(dec.decode(r.value, { stream: true }), false);
            return pump();
          });
        }
        return pump();
      })
      .catch(function (err) {
        if (err && err.name === 'AbortError') return { ok: false, kind: 'abort', text: '已停止。', started: started };
        return { ok: false, kind: started ? 'cut' : 'network', started: started,
          text: started ? '连接中断，输出不完整。' : '无法连接 Google 服务器（网络不通或被拦截）。在中国大陆通常需要能访问 Google 的网络。' };
      });
  }

  function copyText(t) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(t).then(function () { return true; }, function () { return legacy(); });
    return Promise.resolve(legacy());
    function legacy() {
      var ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.top = '-1000px';
      document.body.appendChild(ta); ta.select(); var ok = false; try { ok = document.execCommand('copy'); } catch (e) { } document.body.removeChild(ta); return ok;
    }
  }

  /* ---------------- UI ---------------- */
  function initUI() {
    var $ = function (id) { return document.getElementById(id); };
    var card = $('aiCard'); if (!card) return;
    var cur = null, ctrl = null;
    var store = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
                  set: function (k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
                  del: function (k) { try { localStorage.removeItem(k); } catch (e) { } } };
    var sel = $('aiModel');
    MODELS.forEach(function (m) { var o = document.createElement('option'); o.value = m[0]; o.textContent = m[1]; sel.appendChild(o); });
    var savedModel = store.get(LS_MODEL); if (savedModel && MODELS.some(function (m) { return m[0] === savedModel; })) sel.value = savedModel;
    sel.addEventListener('change', function () { store.set(LS_MODEL, sel.value); });

    function refreshKey() {
      var k = store.get(LS_KEY);
      $('aiKeyRow').classList.toggle('hidden', !!k);
      $('aiKeySaved').classList.toggle('hidden', !k);
      if (k) $('aiKeyTail').textContent = k.slice(0, 4) + '…' + k.slice(-4);
    }
    refreshKey();
    function status(html, cls) { var s = $('aiStatus'); s.className = 'ai-status' + (cls ? ' ' + cls : ''); s.innerHTML = html; }
    var FALLBACK_TIP = '建议点「复制提示词」，粘贴到 Gemini App、豆包、DeepSeek 等任意 AI 里使用。';

    $('aiSaveKey').addEventListener('click', function () {
      var v = $('aiKey').value.trim();
      if (!v) { status('请先粘贴你的 Gemini API Key。', 'err'); return; }
      store.set(LS_KEY, v); $('aiKey').value = ''; refreshKey(); status('Key 已保存在本机浏览器。', '');
    });
    $('aiClearKey').addEventListener('click', function () { store.del(LS_KEY); refreshKey(); status('已从本机清除 Key。', ''); });

    function onChart(detail) {
      cur = detail;
      card.classList.remove('hidden');
      if (!ctrl) { $('aiOut').innerHTML = ''; status('', ''); }
    }
    window.addEventListener('ziwei:chart', function (e) { onChart(e.detail); });
    if (window.__ziwei) onChart(window.__ziwei);

    $('aiCopy').addEventListener('click', function () {
      if (!cur) { status('请先排盘。', 'err'); return; }
      copyText(buildPrompt(cur.chart)).then(function (ok) {
        status(ok ? '已复制命盘与提示词，可粘贴到 Gemini App、豆包等任意 AI。' : '复制失败，请长按下方文本手动复制。', ok ? 'ok' : 'err');
        if (!ok) $('aiOut').innerHTML = '<textarea class="ai-copy" readonly>' + esc(buildPrompt(cur.chart)) + '</textarea>';
      });
    });

    $('aiStop').addEventListener('click', function () { if (ctrl) ctrl.abort(); });

    $('aiGo').addEventListener('click', function () {
      if (!cur) { status('请先排盘。', 'err'); return; }
      var typed = $('aiKey').value.trim();
      if (typed) { store.set(LS_KEY, typed); $('aiKey').value = ''; refreshKey(); }
      var key = store.get(LS_KEY) || typed;
      if (!key) { status('请先填写 Gemini API Key（可在 Google AI Studio 免费申请）。没有 Key 也可以用「复制提示词」。', 'err'); $('aiKey').focus(); return; }
      if (ctrl) ctrl.abort();
      var prompt = buildPrompt(cur.chart), text = '', raf = 0, out = $('aiOut');
      ctrl = new AbortController();
      var myCtrl = ctrl;
      out.innerHTML = ''; out.classList.add('streaming');
      $('aiGo').disabled = true; $('aiStop').classList.remove('hidden');
      function paint() { raf = 0; out.innerHTML = md(text); }
      function onText(t) { text += t; if (!raf) raf = (window.requestAnimationFrame || setTimeout)(paint); }
      var first = sel.value;
      var chain = [first]; if (first !== FALLBACK_MODEL) chain.push(FALLBACK_MODEL);
      function attempt(i) {
        status('正在请求 ' + esc(chain[i]) + '，模型思考需要十几秒到一分钟…', 'busy');
        return streamOnce(chain[i], key, prompt, myCtrl.signal, onText).then(function (r) {
          if (r.ok || r.started || r.kind === 'abort') return { r: r, model: chain[i] };
          var canFall = i + 1 < chain.length && /model|server|empty|quota|other/.test(r.kind);
          if (canFall) { status(esc(chain[i]) + ' 不可用，自动改用 ' + esc(chain[i + 1]) + '…', 'busy'); return attempt(i + 1); }
          return { r: r, model: chain[i] };
        });
      }
      attempt(0).then(function (x) {
        if (myCtrl !== ctrl) return;
        paint(); out.classList.remove('streaming');
        $('aiGo').disabled = false; $('aiStop').classList.add('hidden'); ctrl = null;
        var r = x.r;
        if (r.ok) {
          status('由 ' + esc(x.model) + ' 生成' + (r.finish === 'MAX_TOKENS' ? '（达到长度上限，结尾可能不完整）' : '') + '。AI 生成内容仅供传统文化参考，可能有误，请勿据此做决定。', 'ok');
        } else if (r.kind === 'abort') {
          status('已停止。', '');
        } else {
          status(esc(r.text) + (r.kind === 'region' || r.kind === 'network' || r.kind === 'key' ? '<br>' + FALLBACK_TIP : '<br>可以换个模型重试，或' + FALLBACK_TIP.replace('建议', '')), 'err');
        }
      });
    });
  }

  var api = { buildPrompt: buildPrompt, buildChartText: buildChartText, md: md, classify: classify, DEFAULT_MODEL: DEFAULT_MODEL };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else {
    root.ZiweiAI = api;
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initUI); else initUI();
  }
})(this);
