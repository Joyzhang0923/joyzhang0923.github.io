/* 紫微斗数 · 排盘与解读 —— 规则式解读，仅供传统文化学习参考 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var BRANCHES = ['子','丑','寅','卯','辰','巳','午','未','申','酉','戌','亥'];
  var HOURS = ['23:00–01:00','01:00–03:00','03:00–05:00','05:00–07:00','07:00–09:00','09:00–11:00',
               '11:00–13:00','13:00–15:00','15:00–17:00','17:00–19:00','19:00–21:00','21:00–23:00'];
  // grid position (row, col) of each branch in the 4×4 board
  var POS = {'巳':[1,1],'午':[1,2],'未':[1,3],'申':[1,4],'辰':[2,1],'酉':[2,4],'卯':[3,1],'戌':[3,4],
             '寅':[4,1],'丑':[4,2],'子':[4,3],'亥':[4,4]};
  var MG_ORDER = ['禄','权','科','忌'];
  var KEY_MINORS = ['左辅','右弼','文昌','文曲','天魁','天钺','禄存','天马','擎羊','陀罗','火星','铃星','地空','地劫'];
  var BAD = {'擎羊':1,'陀罗':1,'火星':1,'铃星':1,'地空':1,'地劫':1};
  var CUR = new Date().getFullYear();
  var NEXT = CUR + 1;
  var KB = null, chart = null, selected = null;

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }

  /* ---------- form ---------- */
  function fillSelect(el, n, fmt) {
    var v = el.value; el.innerHTML = '<option value="">—</option>';
    for (var i = 1; i <= n; i++) { var o = document.createElement('option'); o.value = i; o.textContent = fmt(i); el.appendChild(o); }
    if (v && +v <= n) el.value = v;
  }
  var LM = ['正','二','三','四','五','六','七','八','九','十','冬','腊'];
  var LD = function (i) { var a = ['初一','初二','初三','初四','初五','初六','初七','初八','初九','初十'];
    if (i <= 10) return a[i-1]; if (i < 20) return '十' + a[i-11].slice(1); if (i === 20) return '二十'; if (i < 30) return '廿' + a[i-21].slice(1); return '三十'; };
  function isLunar() { return document.querySelector('input[name=cal]:checked').value === 'lunar'; }
  function setupDates() {
    if (isLunar()) {
      fillSelect($('m'), 12, function (i) { return LM[i-1] + '月'; });
      fillSelect($('d'), 30, LD);
      $('leapWrap').classList.remove('hidden');
    } else {
      fillSelect($('m'), 12, function (i) { return i + '月'; });
      fillSelect($('d'), 31, function (i) { return i + '日'; });
      $('leapWrap').classList.add('hidden'); $('leap').checked = false;
    }
  }
  function setupHours() {
    var t = $('t'); t.innerHTML = '<option value="">— 选择时辰 —</option>';
    BRANCHES.forEach(function (b, i) { var o = document.createElement('option'); o.value = i; o.textContent = b + '时　' + HOURS[i]; t.appendChild(o); });
  }

  /* ---------- helpers ---------- */
  function palByName(n) { for (var i = 0; i < 12; i++) if (chart.palaces[i].name === n) return chart.palaces[i]; return null; }
  function opposite(p) { return chart.palaces[(p.index + 6) % 12]; }
  function findStar(name) {
    for (var i = 0; i < 12; i++) { var p = chart.palaces[i];
      var all = p.majorStars.concat(p.minorStars);
      for (var j = 0; j < all.length; j++) if (all[j].name === name) return { palace: p, star: all[j] }; }
    return null;
  }
  function pLabel(p) { return p.name === '命宫' ? '命宫' : p.name + '宫'; }
  function gz(p) { return p.heavenlyStem + p.earthlyBranch; }
  function majorsText(list) { return list.map(function (s) { return s.name + (s.brightness ? '（' + s.brightness + '）' : '') + (s.mutagen ? '化' + s.mutagen : ''); }).join('、'); }
  function eff(p) { // effective major stars, borrowing the opposite palace when empty
    if (p.majorStars.length) return { stars: p.majorStars, borrowed: false, from: p };
    var o = opposite(p); return { stars: o.majorStars, borrowed: true, from: o };
  }
  function mutagensIn(p) { return p.majorStars.concat(p.minorStars).filter(function (s) { return s.mutagen; }); }
  function minorsIn(p) { return p.minorStars.filter(function (s) { return KEY_MINORS.indexOf(s.name) >= 0; }); }
  function para(html) { return '<p>' + html + '</p>'; }
  function k(t) { return '<span class="k">' + esc(t) + '</span>'; }

  /* ---------- chart ---------- */
  function birthMutagens() {
    var out = [];
    chart.palaces.forEach(function (p) { mutagensIn(p).forEach(function (s) { out.push({ s: s.name, m: s.mutagen, p: p }); }); });
    out.sort(function (a, b) { return MG_ORDER.indexOf(a.m) - MG_ORDER.indexOf(b.m); });
    return out;
  }
  function renderChart(name) {
    var el = $('chart'); el.innerHTML = '';
    chart.palaces.forEach(function (p) {
      var c = document.createElement('div'); var pos = POS[p.earthlyBranch];
      c.className = 'cell' + (p.name === '命宫' ? ' ming' : ''); c.style.gridRow = pos[0]; c.style.gridColumn = pos[1];
      c.dataset.idx = p.index;
      var h = '<div class="majors">';
      if (!p.majorStars.length) h += '<span class="star major"><span class="sn dim">（空宫）</span></span>';
      p.majorStars.forEach(function (s) {
        h += '<span class="star major"><span class="sn">' + s.name + '</span>' + (s.brightness ? '<span class="br">' + s.brightness + '</span>' : '') +
             (s.mutagen ? '<i class="mg mg-' + s.mutagen + '">' + s.mutagen + '</i>' : '') + '</span>';
      });
      h += '</div><div class="minors">';
      p.minorStars.forEach(function (s) {
        h += '<span class="star' + (BAD[s.name] ? ' bad' : '') + '">' + s.name + (s.brightness ? '<span class="br">' + s.brightness + '</span>' : '') +
             (s.mutagen ? '<i class="mg mg-' + s.mutagen + '">' + s.mutagen + '</i>' : '') + '</span>';
      });
      h += '</div>';
      if (p.adjectiveStars && p.adjectiveStars.length) h += '<div class="adj">' + p.adjectiveStars.slice(0, 6).map(function (s) { return s.name; }).join(' ') + '</div>';
      h += '<div class="pfoot"><span><span class="pname">' + p.name + '</span>' + (p.isBodyPalace ? '<span class="shen">身</span>' : '') +
           '</span><span class="decade">' + p.decadal.range[0] + '–' + p.decadal.range[1] + '</span><span class="pgz">' + gz(p) + '</span></div>';
      c.innerHTML = h;
      c.addEventListener('click', function () { highlight(p.index); });
      el.appendChild(c);
    });
    var bm = birthMutagens();
    var ctr = document.createElement('div'); ctr.className = 'center';
    var body = palByName('命宫'); var shen = chart.palaces.filter(function (p) { return p.isBodyPalace; })[0];
    ctr.innerHTML = '<h3>' + (name ? esc(name) + ' · ' : '') + chart.gender + '命</h3><dl>' +
      '<dt>阳历</dt><dd>' + (function (a) { return +a[0] + '年' + (+a[1]) + '月' + (+a[2]) + '日'; })(String(chart.solarDate).split('-')) + '</dd>' +
      '<dt>农历</dt><dd>' + chart.lunarDate + ' ' + chart.time + '</dd>' +
      '<dt>四柱</dt><dd>' + chart.chineseDate + '</dd>' +
      '<dt>五行局</dt><dd>' + chart.fiveElementsClass + '　生肖 ' + chart.zodiac + '</dd>' +
      '<dt>命主 / 身主</dt><dd>' + chart.soul + ' / ' + chart.body + '</dd>' +
      '<dt>命宫 / 身宫</dt><dd>' + gz(body) + ' / ' + (shen ? shen.name + '（' + shen.earthlyBranch + '）' : '—') + '</dd>' +
      '<dt>生年四化</dt><dd>' + bm.map(function (x) { return x.s + '<i class="mg mg-' + x.m + '">' + x.m + '</i>'; }).join('　') + '</dd>' +
      '</dl>';
    el.appendChild(ctr);
    highlight(body.index);
  }
  function highlight(idx) {
    selected = idx;
    var tri = [idx, (idx + 4) % 12, (idx + 8) % 12, (idx + 6) % 12];
    Array.prototype.forEach.call(document.querySelectorAll('.cell'), function (c) {
      var i = +c.dataset.idx; c.classList.toggle('self', i === idx); c.classList.toggle('tri', i !== idx && tri.indexOf(i) >= 0);
    });
  }

  /* ---------- reading ---------- */
  function starLines(p, kbKey) {
    var e = eff(p), out = '';
    if (!e.stars.length) return para('本宫与对宫均无主星，宜综合辅星与大限流年来看。');
    if (e.borrowed) out += para(esc(KB.emptyPalace) + '此处借对宫' + k(pLabel(e.from)) + '的' + k(majorsText(e.stars)) + '参看。');
    e.stars.forEach(function (s) {
      var t = (KB.palaceStar[kbKey] && KB.palaceStar[kbKey][s.name]) || KB.starTrait[s.name];
      out += para(k(s.name) + (s.brightness ? '（' + s.brightness + '）' : '') + '：' + esc(t));
    });
    return out;
  }
  function extras(p) {
    var out = '';
    var ms = mutagensIn(p);
    ms.forEach(function (s) { out += para(k(s.name + '化' + s.mutagen) + '在此宫：' + esc(KB.mutagenPalace[s.mutagen][p.name])); });
    var mi = minorsIn(p);
    if (mi.length) out += para('<span class="note">同宫辅星：' + mi.map(function (s) { return s.name + '——' + esc(KB.minorStars[s.name].replace(/。$/, '')); }).join('；') + '。' + '</span>');
    return out;
  }
  function header(p) {
    var e = eff(p);
    return para('<span class="note">' + pLabel(p) + '位于' + gz(p) + '，' + (p.majorStars.length ? '主星' + majorsText(p.majorStars) : '空宫（借对宫' + majorsText(e.stars) + '）') + '。' + esc(KB.palaceMeaning[p.name]) + '</span>');
  }

  function renderReading(name) {
    var ming = palByName('命宫'), h = '';
    var who = name ? esc(name) : '命主';
    h += '<h2>命盘解读</h2><p class="sub">' + who + ' · ' + chart.gender + ' · ' + chart.fiveElementsClass + ' · 规则式拼装，仅供学习参考</p>';

    // 1 命宫总论
    var e = eff(ming);
    h += '<h3>一、命宫总论</h3>';
    h += para('命宫在' + k(ming.earthlyBranch + '宫') + '（' + gz(ming) + '），' +
      (ming.majorStars.length ? '主星为' + k(majorsText(ming.majorStars)) : '为空宫，借对宫迁移宫的' + k(majorsText(e.stars)) + '参看') +
      '。' + esc(KB.palaceMeaning['命宫']));
    if (e.borrowed) h += para(esc(KB.emptyPalace));
    e.stars.forEach(function (s) {
      h += para(esc(KB.starInMing[s.name]) + (s.brightness && KB.brightness[s.brightness] ? '此星在命宫为「' + s.brightness + '」，' + esc(KB.brightness[s.brightness]) : ''));
    });
    if (e.stars.length === 2) h += para('两颗主星同宫，特质相互调和：' + e.stars[0].name + '与' + e.stars[1].name + '的长处可以互补，短处也可能相互放大，看个人如何取用。');
    h += extras(ming);
    var shen = chart.palaces.filter(function (p) { return p.isBodyPalace; })[0];
    if (shen) h += para('身宫落在' + k(pLabel(shen)) + '（' + shen.earthlyBranch + '）。传统上身宫反映后天的着力点与中年以后的重心，' + esc(KB.palaceMeaning[shen.name].replace(/^看/, '这里看')) + '命主星为' + chart.soul + '，身主星为' + chart.body + '。');
    var sf = [palByName('迁移'), palByName('财帛'), palByName('官禄')];
    h += para('<span class="note">命宫的三方四正：' + sf.map(function (p) { return pLabel(p) + (p.majorStars.length ? majorsText(p.majorStars) : '空宫'); }).join('，') + '。命宫的格局要与这几宫合看。</span>');

    // 2 性格
    h += '<h3>二、性格特质</h3>';
    e.stars.forEach(function (s) { h += para(k(s.name) + '：' + esc(KB.starTrait[s.name])); });
    var mm = minorsIn(ming);
    if (mm.length) h += para('命宫另有' + mm.map(function (s) { return s.name; }).join('、') + '，' + mm.map(function (s) { return s.name + esc(KB.minorStars[s.name].replace(/。$/, '')); }).join('；') + '。');
    if (!e.stars.length) h += para('命宫与迁移宫皆无主星，性格较受环境影响，可塑性强。');

    // 3-6
    var secs = [['三、事业', '官禄'], ['四、财运', '财帛'], ['五、感情', '夫妻']];
    secs.forEach(function (x) { var p = palByName(x[1]); h += '<h3>' + x[0] + '（' + pLabel(p) + '）</h3>' + header(p) + starLines(p, x[1]) + extras(p); });
    var jie = palByName('疾厄'), fu = palByName('福德');
    h += '<h3>六、健康与福德</h3>' + header(jie) + starLines(jie, '疾厄') + extras(jie) + header(fu) + starLines(fu, '福德') + extras(fu);
    h += para('<span class="note">健康部分只是传统星曜的象征说法，身体状况请以医生和体检为准。</span>');

    // 7 当前大限
    var lunarYear = chart.rawDates.lunarDate.lunarYear;
    var age = CUR - lunarYear + 1;
    h += '<h3>七、当前大限（' + CUR + ' 年，虚岁 ' + age + '）</h3>';
    var dp = null;
    chart.palaces.forEach(function (p) { if (age >= p.decadal.range[0] && age <= p.decadal.range[1]) dp = p; });
    if (!dp) {
      h += para('按虚岁计，目前尚未进入第一步大限（' + Math.min.apply(null, chart.palaces.map(function (p) { return p.decadal.range[0]; })) + ' 岁起运），此阶段传统上以命宫与小限参看。');
    } else {
      var de = eff(dp);
      h += para(dp.decadal.range[0] + '–' + dp.decadal.range[1] + ' 岁这一步大限走在本命' + k(pLabel(dp)) + '（' + gz(dp) + '），' +
        (dp.majorStars.length ? '主星' + k(majorsText(dp.majorStars)) : '空宫，借对宫' + pLabel(de.from) + '的' + k(majorsText(de.stars))) +
        '。这十年的重心容易落在' + pLabel(dp) + '所代表的领域：' + esc(KB.palaceMeaning[dp.name].replace(/^看/, '')));
      de.stars.forEach(function (s) {
        var t = (KB.palaceStar[dp.name] && KB.palaceStar[dp.name][s.name]) || KB.starTrait[s.name];
        h += para(k(s.name) + '主导这步大限：' + esc(t));
      });
      try {
        var hd = chart.horoscope(CUR + '-07-01').decadal;
        if (hd && hd.mutagen && hd.mutagen.length === 4) {
          var lines = hd.mutagen.map(function (sn, i) { var f = findStar(sn); var m = MG_ORDER[i];
            return f ? '大限' + k(sn + '化' + m) + '入本命' + pLabel(f.palace) + '：' + esc(KB.mutagenPalace[m][f.palace.name]) : ''; }).filter(Boolean);
          h += para('<span class="note">大限宫干' + dp.heavenlyStem + '引动四化：</span>');
          lines.forEach(function (l) { h += para(l); });
        }
      } catch (err) { /* ignore */ }
    }

    // 8 流年
    h += '<h3>八、' + NEXT + ' 年流年简述</h3>';
    try {
      var hy = chart.horoscope(NEXT + '-07-01').yearly;
      var yp = chart.palaces[hy.index], ye = eff(yp);
      h += para(NEXT + ' 年为' + k(hy.heavenlyStem + hy.earthlyBranch + '年') + '，虚岁 ' + (NEXT - lunarYear + 1) + '。流年命宫落在本命' + k(pLabel(yp)) + '（' + yp.earthlyBranch + '宫），' +
        (yp.majorStars.length ? '主星' + majorsText(yp.majorStars) : '空宫，借对宫' + majorsText(ye.stars)) + '。这一年的注意力容易被' + pLabel(yp) + '相关的事情牵动：' + esc(KB.palaceMeaning[yp.name].replace(/^看/, '')));
      if (hy.mutagen && hy.mutagen.length === 4) {
        h += para('<span class="note">流年天干' + hy.heavenlyStem + '引动四化：</span>');
        hy.mutagen.forEach(function (sn, i) { var f = findStar(sn); var m = MG_ORDER[i];
          if (f) h += para('流年' + k(sn + '化' + m) + '入本命' + pLabel(f.palace) + '：' + esc(KB.mutagenPalace[m][f.palace.name])); });
      }
      h += para('<span class="note">流年只是一年的气氛提示，宜与大限、本命合看，不宜据此做具体决定。</span>');
    } catch (err) { h += para('流年数据计算失败。'); }

    h += '<p class="note" style="margin-top:22px;text-align:center">—— 传统文化学习参考，非预测，不作决策依据 ——</p>';
    $('reading').innerHTML = h;
  }

  /* ---------- run ---------- */
  function run(ev) {
    if (ev) ev.preventDefault();
    $('err').textContent = '';
    var y = +$('y').value, m = +$('m').value, d = +$('d').value, t = $('t').value;
    var g = document.querySelector('input[name=gender]:checked').value;
    if (!y || y < 1900 || y > 2100) return ($('err').textContent = '请填写 1900–2100 之间的出生年份');
    if (!m || !d) return ($('err').textContent = '请选择出生月、日');
    if (t === '') return ($('err').textContent = '请选择出生时辰');
    var ds = y + '-' + m + '-' + d;
    try {
      if (isLunar()) {
        chart = iztro.astro.byLunar(ds, +t, g, $('leap').checked, true, 'zh-CN');
      } else {
        var dt = new Date(y, m - 1, d);
        if (dt.getMonth() !== m - 1) return ($('err').textContent = '这个公历日期不存在，请检查');
        chart = iztro.astro.bySolar(ds, +t, g, true, 'zh-CN');
      }
    } catch (err) { $('err').textContent = '排盘失败：日期可能无效（如农历该年无此闰月）'; return; }
    var name = $('name').value.trim();
    $('out').classList.remove('hidden');
    renderChart(name);
    renderReading(name);
    window.__ziwei = { chart: chart, name: name };
    try { window.dispatchEvent(new CustomEvent('ziwei:chart', { detail: window.__ziwei })); } catch (e) { /* old browsers */ }
    $('out').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function init() {
    setupHours(); setupDates();
    Array.prototype.forEach.call(document.querySelectorAll('input[name=cal]'), function (r) { r.addEventListener('change', setupDates); });
    $('f').addEventListener('submit', run);
    $('demo').addEventListener('click', function () {
      document.querySelector('input[name=cal][value=solar]').checked = true; setupDates();
      document.querySelector('input[name=gender][value=男]').checked = true;
      $('name').value = '示例'; $('y').value = 1990; $('m').value = 5; $('d').value = 15; $('t').value = 6; run();
    });
    fetch('kb.json').then(function (r) { return r.json(); }).then(function (j) { KB = j; })
      .catch(function () { $('err').textContent = '解读知识库加载失败，请刷新页面'; });
    // allow ?y=1990&m=5&d=15&t=6&g=男&cal=solar for quick links
    var q = new URLSearchParams(location.search);
    if (q.get('y')) {
      if (q.get('cal') === 'lunar') { document.querySelector('input[name=cal][value=lunar]').checked = true; setupDates(); }
      if (q.get('g')) { var gr = document.querySelector('input[name=gender][value="' + q.get('g') + '"]'); if (gr) gr.checked = true; }
      $('y').value = q.get('y'); $('m').value = q.get('m'); $('d').value = q.get('d'); $('t').value = q.get('t');
      if (q.get('leap') === '1') $('leap').checked = true;
      var wait = setInterval(function () { if (KB) { clearInterval(wait); run(); } }, 50);
    }
  }
  // hold submit until KB ready
  var origRun = run;
  run = function (ev) { if (ev) ev.preventDefault(); if (!KB) { var w = setInterval(function () { if (KB) { clearInterval(w); origRun(); } }, 50); return; } origRun(ev); };
  init();
})();
