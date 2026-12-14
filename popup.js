/* 纪念币预约助手 - 弹窗逻辑 */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const DEFAULT_SETTINGS = {
    autoCaptcha: false,
    autoFillCaptcha: false,
    autoClick: false,
    selectedId: null
  };
  const state = { profiles: [], settings: { ...DEFAULT_SETTINGS }, editingId: null };
  let statusTimer = null;

  function setStatus(message, kind) {
    // 主界面状态栏与表单页状态栏同步更新，确保校验错误在任何视图都可见
    ['status', 'formStatus'].forEach((id) => {
      const el = $(id);
      if (!el) return;
      el.textContent = message || '';
      el.className = 'status' + (kind ? ' ' + kind : '');
    });
    clearTimeout(statusTimer);
    if (message) {
      statusTimer = setTimeout(() => {
        ['status', 'formStatus'].forEach((id) => {
          const el = $(id);
          if (!el) return;
          el.textContent = '';
          el.className = 'status';
        });
      }, 5000);
    }
  }

  function showView(name) {
    $('mainView').hidden = name !== 'main';
    $('formView').hidden = name !== 'form';
    $('helpView').hidden = name !== 'help';
    $('mobileView').hidden = name !== 'mobile';
  }

  async function loadState() {
    const data = await chrome.storage.local.get(['profiles', 'settings']);
    state.profiles = Array.isArray(data.profiles) ? data.profiles : [];
    state.settings = { ...DEFAULT_SETTINGS, ...(data.settings || {}) };
    if (!state.profiles.some((p) => p.id === state.settings.selectedId)) {
      state.settings.selectedId = state.profiles.length ? state.profiles[0].id : null;
    }
    await saveState();
    render();
  }

  function saveState() {
    return chrome.storage.local.set({ profiles: state.profiles, settings: state.settings });
  }

  function currentProfile() {
    return state.profiles.find((p) => p.id === state.settings.selectedId) || null;
  }

  function render() {
    const select = $('profileSelect');
    select.innerHTML = '';
    if (!state.profiles.length) {
      const opt = document.createElement('option');
      opt.textContent = '暂无保存的信息';
      opt.value = '';
      select.appendChild(opt);
    } else {
      state.profiles.forEach((p) => {
        const opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = p.name + (p.outlet ? ' · ' + p.outlet : '');
        select.appendChild(opt);
      });
      select.value = state.settings.selectedId;
    }

    const p = currentProfile();
    $('vName').textContent = p ? p.name || '—' : '—';
    $('vId').textContent = p ? p.idNumber || '—' : '—';
    $('vPhone').textContent = p ? p.phone || '—' : '—';
    $('vOutlet').textContent = p ? p.outlet || '—' : '—';
    $('vQty').textContent = p ? String(p.quantity || 1) : '—';
    $('infoCard').hidden = !p;
    $('emptyTip').hidden = !!p;

    ['btnFill', 'btnEdit', 'btnDelete', 'btnMobile'].forEach((id) => { $(id).disabled = !p; });
    $('optCaptcha').checked = !!state.settings.autoCaptcha;
    $('optAutoFillCaptcha').checked = !!state.settings.autoFillCaptcha;
    $('optAutoClick').checked = !!state.settings.autoClick;
  }

  function openForm(profile) {
    state.editingId = profile ? profile.id : null;
    $('formTitle').textContent = profile ? '编辑信息' : '添加信息';
    $('fName').value = profile ? profile.name || '' : '';
    $('fId').value = profile ? profile.idNumber || '' : '';
    $('fPhone').value = profile ? profile.phone || '' : '';
    $('fOutlet').value = profile ? profile.outlet || '' : '';
    $('fQty').value = profile ? profile.quantity || 1 : 1;
    showView('form');
    $('fName').focus();
  }

  async function saveForm() {
    const name = $('fName').value.trim();
    const idNumber = $('fId').value.trim();
    const phone = $('fPhone').value.trim();
    const outlet = $('fOutlet').value.trim();
    const quantity = Number($('fQty').value);

    if (!name) return setStatus('请填写姓名', 'err');
    if (!idNumber) return setStatus('请填写身份证号', 'err');
    if (!phone) return setStatus('请填写手机号', 'err');
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
      return setStatus('预约数量需为 1 到 10 之间的整数', 'err');
    }

    const record = { name, idNumber, phone, outlet, quantity };
    if (state.editingId) {
      const idx = state.profiles.findIndex((p) => p.id === state.editingId);
      if (idx >= 0) state.profiles[idx] = { ...state.profiles[idx], ...record };
      state.settings.selectedId = state.editingId;
    } else {
      const id = 'p_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
      state.profiles.push({ id, ...record });
      state.settings.selectedId = id;
    }
    try {
      await saveState();
    } catch (err) {
      setStatus('保存失败：' + err.message, 'err');
      return;
    }
    render();
    showView('main');
    setStatus(state.editingId ? '修改已保存' : '信息已添加', 'ok');
    state.editingId = null;
  }

  async function deleteProfile() {
    const p = currentProfile();
    if (!p) return;
    if (!window.confirm('确定删除「' + p.name + '」这条信息吗？')) return;
    state.profiles = state.profiles.filter((x) => x.id !== p.id);
    state.settings.selectedId = state.profiles.length ? state.profiles[0].id : null;
    await saveState();
    render();
    setStatus('已删除', 'ok');
  }

  function exportProfiles() {
    if (!state.profiles.length) return setStatus('没有可导出的信息', 'err');
    const payload = { app: '纪念币预约助手', version: 1, profiles: state.profiles };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = '纪念币预约信息-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus('已导出 ' + state.profiles.length + ' 条信息', 'ok');
  }

  function setupImport() {
    $('btnImport').addEventListener('click', () => $('importFile').click());
    $('importFile').addEventListener('change', async (event) => {
      const file = event.target.files && event.target.files[0];
      event.target.value = '';
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        const list = Array.isArray(parsed) ? parsed : parsed.profiles;
        if (!Array.isArray(list)) throw new Error('文件中没有 profiles 列表');
        const valid = list.filter((p) => p && p.name && p.idNumber && p.phone);
        if (!valid.length) throw new Error('文件中没有有效的信息条目');
        const ids = new Set(state.profiles.map((p) => p.id));
        let added = 0;
        valid.forEach((p, i) => {
          const id = p.id && !ids.has(p.id) ? p.id : 'p_' + Date.now() + '_' + i;
          if (ids.has(id)) return;
          ids.add(id);
          state.profiles.push({
            id,
            name: String(p.name),
            idNumber: String(p.idNumber),
            phone: String(p.phone),
            outlet: String(p.outlet || ''),
            quantity: Number(p.quantity) || 1
          });
          added++;
        });
        if (!state.settings.selectedId && state.profiles.length) {
          state.settings.selectedId = state.profiles[0].id;
        }
        await saveState();
        render();
        setStatus('已导入 ' + added + ' 条信息（跳过 ' + (valid.length - added) + ' 条重复）', 'ok');
      } catch (err) {
        setStatus('导入失败：' + err.message, 'err');
      }
    });
  }

  async function fillCurrentPage() {
    const p = currentProfile();
    if (!p) return setStatus('请先添加预约信息', 'err');
    setStatus('正在读取当前页面…');

    let tabs;
    try {
      tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    } catch (err) {
      return setStatus('无法读取当前标签页', 'err');
    }
    const tab = tabs && tabs[0];
    if (!tab || !/^https?:\/\//i.test(tab.url || '')) {
      return setStatus('请在银行的预约网页上使用「填写」', 'err');
    }

    try {
      const results = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: fillInPage,
        args: [{
          profile: p,
          autoCaptcha: !!state.settings.autoCaptcha,
          autoFillCaptcha: !!state.settings.autoFillCaptcha,
          autoClick: !!state.settings.autoClick
        }]
      });
      const report = results && results[0] && results[0].result;
      if (!report) return setStatus('页面注入失败，请刷新页面后重试', 'err');

      const parts = ['已填写 ' + report.filled.length + ' 项'];
      if (report.watching) parts.push('验证码监听已启动');
      if (report.missing.length) parts.push('未找到：' + report.missing.join('、'));
      if (report.submitted) parts.push('已尝试提交');
      setStatus(parts.join('；'), report.missing.length ? 'err' : 'ok');
    } catch (err) {
      setStatus('注入失败：' + err.message, 'err');
    }
  }

  /* 以下函数会被序列化后注入到当前网页中执行，不能使用外部变量。 */
  async function fillInPage(payload) {
    const profile = payload.profile;
    const report = { filled: [], missing: [], submitted: false };

    function normalize(text) {
      return String(text || '').replace(/\s+/g, '').toLowerCase();
    }

    function isVisible(el) {
      if (!el || el.disabled || el.readOnly) return false;
      const style = window.getComputedStyle(el);
      return style.display !== 'none' && style.visibility !== 'hidden' && el.getClientRects().length > 0;
    }

    function nearbyLabel(el) {
      const parts = [];
      if (el.labels) {
        for (const label of el.labels) parts.push(label.textContent || '');
      }
      const prev = el.previousElementSibling;
      if (prev) parts.push(prev.textContent || '');
      const parent = el.parentElement;
      if (parent) {
        for (const node of parent.childNodes) {
          if (node.nodeType === 3) parts.push(node.textContent || '');
        }
        if (!parts.join('').trim()) parts.push((parent.textContent || '').slice(0, 60));
      }
      return parts.join(' ');
    }

    function score(el, keywords) {
      const source = [
        el.getAttribute('name'), el.id, el.getAttribute('placeholder'),
        el.getAttribute('aria-label'), el.getAttribute('data-field'),
        el.getAttribute('title'), nearbyLabel(el)
      ].filter(Boolean).join(' ');
      const text = normalize(source);
      let value = 0;
      for (const kw of keywords) {
        if (text.indexOf(normalize(kw)) >= 0) value += kw.length >= 4 ? 3 : 2;
      }
      if (text.indexOf(normalize(keywords[0])) === 0) value += 3;
      return value;
    }

    function findField(keywords, kind) {
      let best = null;
      let bestScore = 0;
      for (const el of document.querySelectorAll('input, select, textarea')) {
        if (!isVisible(el)) continue;
        const type = (el.type || '').toLowerCase();
        if (type === 'checkbox' || type === 'radio' || type === 'button' ||
            type === 'submit' || type === 'file' || type === 'hidden') continue;
        if (kind === 'select' && el.tagName !== 'SELECT') continue;
        if (kind !== 'select' && el.tagName === 'SELECT') continue;
        const value = score(el, keywords);
        if (value > bestScore) {
          best = el;
          bestScore = value;
        }
      }
      return best;
    }

    function setValue(el, value) {
      if (value === undefined || value === null || value === '') return false;
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value');
      if (setter && setter.set) setter.set.call(el, String(value));
      else el.value = String(value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      el.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: 'End' }));
      el.dispatchEvent(new FocusEvent('blur', { bubbles: true }));
      return true;
    }

    function selectOption(el, target) {
      const options = Array.from(el.options || []);
      const wanted = normalize(target);
      if (!wanted) return false;
      let index = options.findIndex((o) => normalize(o.text) === wanted || normalize(o.value) === wanted);
      if (index < 0) {
        index = options.findIndex((o) => normalize(o.text).indexOf(wanted) >= 0 ||
          (wanted.indexOf(normalize(o.text)) >= 0 && normalize(o.text).length > 1));
      }
      if (index < 0) {
        index = options.findIndex((o) => normalize(o.text).length > 2 &&
          wanted.split('').some((c) => normalize(o.text).indexOf(c) >= 0));
      }
      if (index < 0) return false;
      el.selectedIndex = index;
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }

    function notifyCaptcha(code) {
      try {
        if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
          chrome.runtime.sendMessage({ type: 'mch:captcha', code: code });
        }
      } catch (err) {
        // 弹窗未打开时忽略
      }
    }

    async function readSmsCode() {
      // 优先从页面文本读取（测试页会把验证码直接显示在页面上）
      const body = document.body ? (document.body.innerText || '') : '';
      const pageMatch = body.match(/(?:演示验证码|验证码|短信码)[：:\s]*(\d{4,8})/);
      if (pageMatch) return pageMatch[1];
      // 再从剪贴板读取（真实场景：用户复制短信验证码）
      try {
        const text = await navigator.clipboard.readText();
        const match = String(text || '').match(/(?:验证码|短信码|code)[^\d]{0,12}(\d{4,8})/i) ||
          String(text || '').match(/\b\d{4,8}\b/);
        if (match) return match[1] || match[0];
      } catch (err) {
        // 剪贴板不可用时忽略
      }
      return null;
    }

    function startCaptchaWatcher(input, shouldFill, report) {
      window.__mchCaptchaInput = input;
      window.__mchShouldFill = shouldFill;
      window.__mchLastCode = window.__mchLastCode || '';

      const sendButton = Array.from(document.querySelectorAll('button, input[type="button"], input[type="submit"], a'))
        .find((button) => isVisible(button) &&
          /获取验证码|发送验证码|发送短信|获取短信/.test((button.innerText || button.value || '')));
      if (sendButton && !window.__mchSendClicked) {
        sendButton.click();
        window.__mchSendClicked = true;
      }

      if (window.__mchWatcherActive) return;
      window.__mchWatcherActive = true;

      let lastSeen = window.__mchLastCode;
      let notified = false;

      async function check() {
        const code = await readSmsCode();
        if (!code || code === lastSeen) return;
        lastSeen = code;
        window.__mchLastCode = code;
        const target = window.__mchCaptchaInput;
        if (target && window.__mchShouldFill) setValue(target, code);
        if (!notified) {
          notifyCaptcha(code);
          notified = true;
        }
      }

      const timer = setInterval(() => {
        check();
        if (Date.now() - startedAt > 120000) {
          clearInterval(timer);
          observer.disconnect();
          window.__mchWatcherActive = false;
          window.__mchSendClicked = false;
        }
      }, 800);
      const startedAt = Date.now();

      const observer = new MutationObserver(() => { check(); });
      observer.observe(document.body || document.documentElement, {
        childList: true, subtree: true, characterData: true
      });
      check();
      report.watching = true;
    }

    const simpleFields = [
      { label: '姓名', keywords: ['客户姓名', '姓名', '用户姓名', '申请人姓名', 'name'], value: profile.name },
      { label: '身份证号', keywords: ['身份证号', '身份证号码', '证件号码', '证件号', 'idcard', 'idno', 'certno'], value: profile.idNumber },
      { label: '手机号', keywords: ['手机号码', '手机号', '联系电话', 'mobile', 'phone', 'tel'], value: profile.phone },
      { label: '预约数量', keywords: ['预约数量', '兑换数量', '数量', 'quantity', 'count'], value: profile.quantity }
    ];

    for (const field of simpleFields) {
      const el = findField(field.keywords, 'text');
      if (el && setValue(el, field.value)) report.filled.push(field.label);
      else report.missing.push(field.label);
    }

    const outletKeywords = ['预约网点', '兑换网点', '营业网点', '网点', 'outlet', 'branch'];
    const outletSelect = findField(outletKeywords, 'select');
    if (outletSelect && selectOption(outletSelect, profile.outlet)) {
      report.filled.push('预约网点');
    } else {
      const outletInput = findField(outletKeywords, 'text');
      if (outletInput && setValue(outletInput, profile.outlet)) report.filled.push('预约网点');
      else report.missing.push('预约网点');
    }

    if (payload.autoCaptcha || payload.autoFillCaptcha) {
      const captcha = findField(['短信验证码', '验证码', '短信码', 'verifycode', 'smscode'], 'text');
      if (!captcha) {
        report.missing.push('验证码输入框');
      } else if (payload.autoCaptcha) {
        const code = await readSmsCode();
        if (code) {
          window.__mchLastCode = code;
          notifyCaptcha(code);
          if (payload.autoFillCaptcha && setValue(captcha, code)) report.filled.push('验证码');
          else report.missing.push('验证码（已获取，未自动填写）');
        } else {
          report.missing.push('验证码（监听中）');
        }
        startCaptchaWatcher(captcha, payload.autoFillCaptcha, report);
      } else if (payload.autoFillCaptcha) {
        const code = await readSmsCode();
        if (code && setValue(captcha, code)) report.filled.push('验证码');
        else report.missing.push('验证码（请手动输入）');
      }
    }

    if (payload.autoClick) {
      await new Promise((resolve) => setTimeout(resolve, 300));
      const buttons = Array.from(document.querySelectorAll('button, input[type="button"], input[type="submit"], a'));
      const button = buttons.find((b) => isVisible(b) &&
        /确认预约|立即预约|提交预约|确认提交|确认|提交/.test((b.innerText || b.value || '')));
      if (button) {
        button.click();
        report.submitted = true;
      } else {
        report.missing.push('提交按钮');
      }
    }

    return report;
  }

  /* 生成手机书签小工具：把填表脚本和当前信息打包成 javascript: 链接 */
  function buildBookmarklet(profile) {
    const payload = {
      name: profile.name || '',
      idNumber: profile.idNumber || '',
      phone: profile.phone || '',
      outlet: profile.outlet || '',
      quantity: String(profile.quantity || 1)
    };
    // 注入到手机页面的自包含脚本，不依赖外部变量
    const script = function (data) {
      var labels = {
        name: ['姓名', '客户姓名', 'name', 'custname'],
        idNumber: ['身份证', '证件号', '证件号码', 'idcard', 'certno'],
        phone: ['手机', '手机号', '手机号码', '电话', 'mobile', 'phone', 'tel'],
        outlet: ['网点', '预约网点', '营业网点', 'outlet', 'branch'],
        quantity: ['数量', '预约数量', '份数', 'quantity', 'count', 'num']
      };
      function setValue(el, value) {
        if (!el || !value) return false;
        var proto = el.tagName === 'SELECT' ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype;
        var setter = Object.getOwnPropertyDescriptor(proto, 'value');
        if (setter && setter.set) setter.set.call(el, value); else el.value = value;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      }
      function norm(s) { return String(s || '').toLowerCase().replace(/[\s:：*]/g, ''); }
      function findField(keys) {
        var all = document.querySelectorAll('input,select,textarea');
        for (var i = 0; i < all.length; i++) {
          var el = all[i];
          var text = norm(el.name + ' ' + el.id + ' ' + (el.placeholder || '') + ' ' +
            (el.getAttribute('aria-label') || '') + ' ' + (el.labels ? el.labels[0] && el.labels[0].innerText : ''));
          for (var k = 0; k < keys.length; k++) {
            if (text.indexOf(norm(keys[k])) >= 0 && el.type !== 'hidden') return el;
          }
        }
        return null;
      }
      var done = [];
      if (setValue(findField(labels.name), data.name)) done.push('姓名');
      if (setValue(findField(labels.idNumber), data.idNumber)) done.push('证件号');
      if (setValue(findField(labels.phone), data.phone)) done.push('手机');
      var outlet = findField(labels.outlet);
      if (outlet && outlet.tagName === 'SELECT') {
        var target = data.outlet, opts = outlet.options, idx = -1;
        for (var j = 0; j < opts.length; j++) {
          if (norm(opts[j].text).indexOf(norm(target)) >= 0) { idx = j; break; }
        }
        if (idx >= 0) { outlet.selectedIndex = idx; outlet.dispatchEvent(new Event('change', { bubbles: true })); done.push('网点'); }
      } else if (setValue(outlet, data.outlet)) done.push('网点');
      if (setValue(findField(labels.quantity), data.quantity)) done.push('数量');
      alert('纪念币预约助手：已尝试填写 ' + done.length + ' 项' + (done.length ? '（' + done.join('、') + '）' : '，未识别到表单字段，请确认已在预约页面打开'));
    };
    return 'javascript:' + encodeURIComponent('(' + script.toString() + ')(' + JSON.stringify(payload) + ')');
  }

  function openMobileBookmark() {
    const p = currentProfile();
    if (!p) return setStatus('请先添加预约信息', 'err');
    const link = buildBookmarklet(p);
    $('bookmarkLink').value = link;
    showView('mobile');
  }

  async function copyBookmark() {
    const text = $('bookmarkLink').value;
    try {
      await navigator.clipboard.writeText(text);
      setStatus('链接已复制', 'ok');
    } catch (err) {
      $('bookmarkLink').select();
      document.execCommand && document.execCommand('copy');
      setStatus('已选中链接，请手动复制', 'ok');
    }
  }

  function downloadBookmark() {
    const text = $('bookmarkLink').value;
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = '手机填表书签.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus('已下载书签文本', 'ok');
  }

  function bindEvents() {
    $('btnAdd').addEventListener('click', () => openForm(null));
    $('btnCloseForm').addEventListener('click', () => showView('main'));
    $('btnCancel').addEventListener('click', () => showView('main'));
    $('btnSave').addEventListener('click', saveForm);
    $('btnHelp').addEventListener('click', () => showView('help'));
    $('btnCloseHelp').addEventListener('click', () => showView('main'));
    $('btnEdit').addEventListener('click', () => openForm(currentProfile()));
    $('btnDelete').addEventListener('click', deleteProfile);
    $('btnExport').addEventListener('click', exportProfiles);
    $('btnFill').addEventListener('click', fillCurrentPage);
    $('btnMobile').addEventListener('click', openMobileBookmark);
    $('btnCloseMobile').addEventListener('click', () => showView('main'));
    $('btnCopyBookmark').addEventListener('click', copyBookmark);
    $('btnDownloadBookmark').addEventListener('click', downloadBookmark);

    $('profileSelect').addEventListener('change', async (event) => {
      state.settings.selectedId = event.target.value;
      await saveState();
      render();
    });
    $('optCaptcha').addEventListener('change', async (event) => {
      state.settings.autoCaptcha = event.target.checked;
      await saveState();
      setStatus(event.target.checked ? '已开启自动获取验证码' : '已关闭自动获取验证码');
    });
    $('optAutoFillCaptcha').addEventListener('change', async (event) => {
      state.settings.autoFillCaptcha = event.target.checked;
      await saveState();
      setStatus(event.target.checked ? '已开启自动填写验证码' : '已关闭自动填写验证码');
    });
    $('optAutoClick').addEventListener('change', async (event) => {
      state.settings.autoClick = event.target.checked;
      await saveState();
      setStatus(event.target.checked ? '已开启自动点击' : '已关闭自动点击');
    });

    setupImport();
  }

  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((message) => {
      if (message && message.type === 'mch:captcha') {
        setStatus('获取到验证码：' + message.code, 'ok');
      }
    });
  }

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.tabs) {
    bindEvents();
    loadState();
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { fillInPage };
  }
})();
