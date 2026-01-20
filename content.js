// content.js - Fixed Review Logic & Group Replace & Symbol/Space Deduplication & Visual Settings & Expand Groups
(() => {
  if (globalThis.__FA_CONTENT_SCRIPT_LOADED__) {
    return;
  }
  globalThis.__FA_CONTENT_SCRIPT_LOADED__ = true;
  console.log("Floating Assistant: Content Script Loaded");

  // =================================================================
  // 1. 核心配置与状态
  // =================================================================
  let isVisible = false;
  
  // ID Cleaner 域名配置
  const ID_CLEANER_HOSTS = [
    /(^|\.)fortidyndns\.com$/i,     
    /^abaka\.fortidyndns\.com$/i,   
    /^\d{1,3}(\.\d{1,3}){3}$/       
  ];
  const ID_CLEANER_PORTS = new Set(['', '30472']); 
  
  const isIdCleanerTarget = () => {
    const hostOk = ID_CLEANER_HOSTS.some(re => re.test(location.hostname));
    const portOk = ID_CLEANER_PORTS.has(String(location.port || ''));
    return hostOk && portOk;
  };

  // =================================================================
  // 2. UI 构建 (HTML 模板)
  // =================================================================
  const FA_HTML = `
    <div class="fa-container" id="fa-root" style="display: none; opacity: 0; transform: translateY(10px);">
      <div class="fa-header" id="fa-header">
        <div class="fa-title">悬浮助手</div>
        <div class="fa-controls">
          <div class="fa-control-box" id="fa-minimize" title="最小化"><span>-</span></div>
          <div class="fa-control-box fa-close" id="fa-close" title="关闭"><span>×</span></div>
        </div>
      </div>

      <div class="fa-tabs">
        <div class="fa-tab active" data-tab="translate">🌏 翻译</div>
        <div class="fa-tab" data-tab="notepad">📝 记事</div>
        <div class="fa-tab" data-tab="recorder" id="tab-recorder-icon">🔢 记录</div>
        <div class="fa-tab" data-tab="tools">🔧 工具</div>
        <div class="fa-tab" data-tab="settings">⚙️ 设置</div>
      </div>

      <div class="fa-body">
        
        <div class="fa-section active" id="fa-sec-translate">
          <div class="fa-input-group">
            <textarea class="fa-textarea" id="fa-trans-input" placeholder="输入要翻译的文本 (Ctrl+Enter 发送)..."></textarea>
          </div>
          <button class="fa-btn" id="fa-trans-btn">✨ 智能翻译</button>
          <div class="fa-result" id="fa-trans-result" style="display:none;"></div>
        </div>

        <div class="fa-section" id="fa-sec-notepad">
          <textarea class="fa-textarea" id="fa-notepad" style="height: 300px;" placeholder="随手记... (自动保存)"></textarea>
        </div>

        <div class="fa-section" id="fa-sec-recorder">
          <!-- 监听控制区 -->
          <div class="fa-rec-header">
             <div class="fa-rec-status-row">
               <button class="fa-btn fa-btn-secondary fa-rec-toggle-btn" id="fa-rec-toggle">🔴 开始监听</button>
               <input type="number" class="fa-input fa-rec-len-input" id="fa-rec-len" value="6" placeholder="长度" title="目标数字长度">
             </div>
             <div class="fa-rec-count-info">已捕获: <span id="fa-rec-count" style="font-weight:bold; color:var(--fa-primary);">0</span></div>
          </div>

          <!-- 手动添加区 (折叠式/紧凑式) -->
          <div class="fa-rec-input-area">
            <div class="fa-input-group-compact">
              <input class="fa-input" id="fa-rec-manual" placeholder="粘贴内容 (支持多条/带标签)..." />
              <button class="fa-btn fa-btn-icon" id="fa-rec-add" title="添加">➕</button>
              <button class="fa-btn fa-btn-icon" id="fa-rec-add-clip" title="从剪贴板添加">📋</button>
            </div>
          </div>

          <!-- 列表区 -->
          <div class="fa-rec-list-wrap">
            <ul class="fa-list" id="fa-rec-list">
              <!-- JS 动态生成 -->
            </ul>
          </div>

          <!-- 底部工具栏 -->
          <div class="fa-rec-footer">
            <input type="file" id="fa-rec-import-file" accept=".csv" style="display: none;" />
            <div class="fa-btn-group-row">
               <button class="fa-btn fa-btn-secondary fa-btn-sm" id="fa-rec-import" title="导入 CSV">📤 导入</button>
               <button class="fa-btn fa-btn-sm" id="fa-rec-export" title="导出 CSV">📥 导出</button>
               <button class="fa-btn fa-btn-secondary fa-btn-sm fa-btn-danger-text" id="fa-rec-clear" title="清空列表">🗑️ 清空</button>
            </div>
          </div>
        </div>

        <div class="fa-section" id="fa-sec-tools">
          
          <!-- Tool Group 1: 视图与检查 -->
          <div class="fa-tool-group active">
            <div class="fa-tool-header">
               <span>👁️ 视图与检查 (View & Check)</span>
               <span class="fa-chevron">▼</span>
            </div>
            <div class="fa-tool-body">
               <div class="fa-row-2-col">
                  <button class="fa-btn" id="fa-expand-groups" style="background:#7c3aed; border-color:#6d28d9;">📂 展开所有</button>
                  <button class="fa-btn fa-btn-secondary" id="fa-collapse-groups" style="background:#4b5563; border-color:#374151; color:white;">📁 折叠所有</button>
               </div>
               
               <div class="fa-separator"></div>

               <button class="fa-btn" id="fa-review-start">🔍 合组审查 (Diff Check)</button>
               <div id="fa-review-status" style="font-size:12px; margin:8px 0; min-height:16px;"></div>
               <div class="fa-row-2-col">
                  <button class="fa-btn fa-btn-secondary" id="fa-prev-err">⬅ 上一个</button>
                  <button class="fa-btn fa-btn-secondary" id="fa-next-err">下一个 ➡</button>
               </div>
            </div>
          </div>

          <!-- Tool Group 2: 批量编辑 -->
          <div class="fa-tool-group">
            <div class="fa-tool-header">
               <span>✏️ 批量编辑 (Batch Edit)</span>
               <span class="fa-chevron">▼</span>
            </div>
            <div class="fa-tool-body">
               <div class="fa-input-group-compact">
                  <button class="fa-btn" id="fa-fmt-basic" style="flex: 1;">✨ 一键格式化 & 清理 ID</button>
                  <button class="fa-btn fa-btn-secondary" id="fa-fmt-undo" title="撤销上一次格式化" style="width: auto; padding: 0 10px;">↩️ 撤销</button>
               </div>
               <div style="font-size:12px; color:#666; margin-bottom:12px;">* 清除尖括号标签、转英文逗号、去多余空格。</div>

               <div class="fa-separator"></div>

               <div class="fa-label">分组替换 (仅在"组"内)</div>
               <div class="fa-input-group-compact">
                 <input class="fa-input" id="fa-repl-find" placeholder="查找内容...">
                 <input class="fa-input" id="fa-repl-replace" placeholder="替换为...">
               </div>
               <button class="fa-btn" id="fa-repl-start" style="background:#059669; border-color:#047857;">� 执行替换</button>

               <div class="fa-separator"></div>

               <div class="fa-label">删除关键词 (全局)</div>
               <div class="fa-input-group-compact">
                 <input class="fa-input" id="fa-del-keyword" placeholder="输入要删除的词...">
                 <button class="fa-btn" id="fa-del-btn" style="background:#d97706; width:auto;">🗑️ 删除</button>
               </div>
            </div>
          </div>
        </div>

        <div class="fa-section" id="fa-sec-settings">
          <!-- 新增：API Key 设置 -->
          <div class="fa-input-group" style="margin-bottom: 25px;">
            <label class="fa-label">🔑 Zhipu API Key</label>
            <input type="password" class="fa-input" id="fa-set-apikey" placeholder="留空则使用默认配置 (config.js)" style="width: 100%; font-family: monospace;">
            <div style="font-size:12px; color:#666; margin-top:4px;">自定义 API Key，优先级高于 config.js。</div>
          </div>

          <div class="fa-input-group" style="margin-bottom: 25px;">
            <label class="fa-label" style="display:flex; justify-content:space-between;">
              <span>🖼️ 背景不透明度 (Opacity)</span>
              <span id="fa-val-opacity" style="color:var(--fa-primary);">30%</span>
            </label>
            <input type="range" class="fa-range" id="fa-set-opacity" min="10" max="95" value="30" step="1">
            <div style="font-size:12px; color:#666; margin-top:4px;">调节背景板的透明程度。</div>
          </div>

          <div class="fa-input-group">
             <label class="fa-label" style="display:flex; justify-content:space-between;">
               <span>🌫️ 磨砂模糊度 (Blur)</span>
               <span id="fa-val-blur" style="color:var(--fa-primary);">24px</span>
             </label>
             <input type="range" class="fa-range" id="fa-set-blur" min="0" max="50" value="24" step="1">
             <div style="font-size:12px; color:#666; margin-top:4px;">调节背景毛玻璃效果的强度。</div>
          </div>

          <!-- 新增：翻译方向设置 -->
          <div class="fa-input-group" style="margin-bottom: 25px;">
            <label class="fa-label" style="display:flex; justify-content:space-between;">
              <span>🌐 翻译方向</span>
              <span id="fa-val-translation" style="color:var(--fa-primary);">自动检测</span>
            </label>
            <select class="fa-input" id="fa-set-translation" style="width: 100%; padding: 10px 12px; border-radius: 12px; font-size: 14px; background: rgba(255,255,255,0.30); border: 1px solid rgba(255,255,255,0.35);">
              <option value="auto">自动检测 (中↔英)</option>
              <option value="zh2en">中文 → 英文</option>
              <option value="en2zh">英文 → 中文</option>
              <option value="zh2ja">中文 → 日文</option>
              <option value="en2ja">英文 → 日文</option>
            </select>
            <div style="font-size:12px; color:#666; margin-top:4px;">设置翻译的固定方向，或使用自动检测。</div>
          </div>

          <div style="margin-top:30px; border-top: 1px solid rgba(255,255,255,0.3); padding-top:15px;">
             <button class="fa-btn fa-btn-secondary" id="fa-reset-settings">↺ 恢复默认设置</button>
          </div>
        </div>

      </div>
    </div>

    <div class="fa-ball" id="fa-ball" title="点击展开悬浮助手"></div>
  `;

  // 插入 UI 到页面
  const div = document.createElement('div');
  div.innerHTML = FA_HTML;
  document.body.appendChild(div);

  const root = document.getElementById('fa-root');
  const ball = document.getElementById('fa-ball');

  // =================================================================
  // 3. 通用 Helper 函数
  // =================================================================
  
  function showToast(msg, type = 'success') {
    const toast = document.createElement('div');
    toast.textContent = msg;
    
    let bg = 'rgba(16, 185, 129, 0.9)'; // success
    if (type === 'error') bg = 'rgba(239, 68, 68, 0.9)';
    if (type === 'warn') bg = 'rgba(245, 158, 11, 0.9)';

    toast.style.cssText = `
      position: fixed; top: 20px; left: 50%; transform: translateX(-50%);
      background: ${bg}; color: white; padding: 10px 20px; border-radius: 20px;
      font-size: 14px; font-weight: 600; z-index: 2147483647;
      box-shadow: 0 5px 15px rgba(0,0,0,0.2); backdrop-filter: blur(4px);
      opacity: 0; transition: opacity 0.3s, transform 0.3s;
    `;
    document.body.appendChild(toast);

    requestAnimationFrame(() => {
      toast.style.opacity = '1';
      toast.style.transform = 'translateX(-50%) translateY(10px)';
    });

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(-50%) translateY(0px)';
      setTimeout(() => toast.remove(), 300);
    }, 2500);
  }

  // =================================================================
  // 3.1 悬浮球状态管理
  // =================================================================
  let uiState = 'hidden'; 
  let lastShownState = 'expanded';
  let suppressBallClick = false;

  function rectToPos(rect) {
    return {
      left: Math.max(0, Math.round(rect.left)),
      top: Math.max(0, Math.round(rect.top))
    };
  }

  function applyPos(el, pos) {
    if (!el || !pos) return;
    el.style.right = 'auto';
    el.style.left = pos.left + 'px';
    el.style.top = pos.top + 'px';
  }

  function saveUiStateToStorage() {
    try {
      const target = (uiState === 'ball') ? ball : root;
      const rect = target.getBoundingClientRect();
      const pos = rectToPos(rect);
      chrome.storage.local.set({
        fa_ui_state: {
          uiState,
          lastShownState,
          pos
        }
      });
    } catch (_) {}
  }

  function loadUiStateFromStorage() {
    chrome.storage.local.get(['fa_ui_state'], (res) => {
      const st = res.fa_ui_state;
      if (!st) return;
      if (st.lastShownState) lastShownState = st.lastShownState;
      if (st.pos && typeof st.pos.left === 'number' && typeof st.pos.top === 'number') {
        applyPos(root, st.pos);
        applyPos(ball, st.pos);
      }
    });
  }

  function setUiState(next) {
    uiState = next;
    if (next !== 'hidden') lastShownState = next;

    if (next === 'expanded') {
      if (ball.classList.contains('fa-ball-show')) {
        const pos = rectToPos(ball.getBoundingClientRect());
        applyPos(root, pos);
      }
      ball.classList.remove('fa-ball-show');
      root.style.display = 'flex';
      root.offsetHeight;
      root.style.opacity = '1';
      root.style.transform = 'translateY(0)';
    } else if (next === 'ball') {
      if (root.style.display !== 'none') {
        const pos = rectToPos(root.getBoundingClientRect());
        applyPos(ball, pos);
      }
      root.style.opacity = '0';
      root.style.transform = 'translateY(10px)';
      setTimeout(() => {
        if (uiState === 'ball') root.style.display = 'none';
      }, 200);
      ball.classList.add('fa-ball-show');
    } else {
      root.style.opacity = '0';
      root.style.transform = 'translateY(10px)';
      setTimeout(() => {
        if (uiState === 'hidden') root.style.display = 'none';
      }, 200);
      ball.classList.remove('fa-ball-show');
    }
    saveUiStateToStorage();
  }

  function toggleUI(show) {
    if (show === true) {
      setUiState(lastShownState || 'expanded');
      return;
    }
    if (show === false) {
      setUiState('hidden');
      return;
    }
    if (uiState === 'hidden') setUiState(lastShownState || 'expanded');
    else setUiState('hidden');
  }

  chrome.runtime.onMessage.addListener((req, sender, sendResponse) => {
    if (req?.action === 'fa_ping') {
      sendResponse({ ok: true });
      return;
    }
    if (req?.action === "toggle_ui") {
      toggleUI();
    }
  });

  loadUiStateFromStorage();

  document.querySelectorAll('.fa-tab').forEach(t => {
    t.addEventListener('click', () => {
      document.querySelectorAll('.fa-tab').forEach(x => x.classList.remove('active'));
      document.querySelectorAll('.fa-section').forEach(x => x.classList.remove('active'));
      t.classList.add('active');
      document.getElementById('fa-sec-' + t.dataset.tab).classList.add('active');
    });
  });

  document.querySelectorAll('.fa-tool-header').forEach(h => {
    h.addEventListener('click', () => {
      const group = h.parentElement;
      group.classList.toggle('active');
    });
  });

  // 拖拽逻辑
  function makeDraggable(handleEl, targetEl, onEnd) {
    let dragging = false;
    let startX = 0, startY = 0, initLeft = 0, initTop = 0;
    let moved = false;

    handleEl.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      if (e.target && e.target.closest && e.target.closest('.fa-controls')) return;

      dragging = true;
      moved = false;
      startX = e.clientX;
      startY = e.clientY;
      const rect = targetEl.getBoundingClientRect();
      initLeft = rect.left;
      initTop = rect.top;

      targetEl.style.left = initLeft + 'px';
      targetEl.style.top = initTop + 'px';
      targetEl.style.right = 'auto';

      if (targetEl === root) {
        root.style.width = rect.width + 'px';
      }

      e.preventDefault();
      e.stopPropagation();
    });

    document.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
      targetEl.style.left = (initLeft + dx) + 'px';
      targetEl.style.top = (initTop + dy) + 'px';
    });

    document.addEventListener('mouseup', () => {
      if (!dragging) return;
      dragging = false;
      if (moved && typeof onEnd === 'function') onEnd();
    });
  }

  const header = document.getElementById('fa-header');
  makeDraggable(header, root, saveUiStateToStorage);
  makeDraggable(ball, ball, () => {
    suppressBallClick = true;
    setTimeout(() => (suppressBallClick = false), 200);
    saveUiStateToStorage();
  });

  document.getElementById('fa-close').addEventListener('click', () => toggleUI(false));
  document.getElementById('fa-minimize').addEventListener('click', (e) => {
    if (e.altKey) {
      const body = document.querySelector('.fa-body');
      const tabs = document.querySelector('.fa-tabs');
      if (body.style.display === 'none') {
        body.style.display = 'block';
        tabs.style.display = 'flex';
        showToast('已展开内容区', 'success');
      } else {
        body.style.display = 'none';
        tabs.style.display = 'none';
        showToast('已折叠内容区', 'success');
      }
      return;
    }
    setUiState(uiState === 'ball' ? 'expanded' : 'ball');
  });

  ball.addEventListener('click', () => {
    if (suppressBallClick) return;
    setUiState('expanded');
  });

  // =================================================================
  // 4. 功能模块：<ID> 清理
  // =================================================================
  
  function decodeHtmlEntities(str) {
    if (!str) return '';
    const ta = document.createElement('textarea');
    ta.innerHTML = str;
    return ta.value;
  }

  function getValue(el) {
    if (!el) return '';
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') return el.value ?? '';
    if (el.isContentEditable) return el.textContent ?? '';
    return (el.value ?? el.getAttribute?.('value') ?? el.textContent ?? '').toString();
  }

  function setValue(el, v) {
    if (!el) return;
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') el.value = v;
    else if (el.isContentEditable) el.textContent = v;
    else {
      try { el.value = v; } catch (_) {}
      try { el.setAttribute?.('value', v); } catch (_) {}
    }
  }

  function triggerInput(el) {
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function hasIdToken(value) {
    const v = (value ?? '').toString();
    return (
      /<\s*id\s*=\s*\d+\s*>/i.test(v) ||
      /&lt;\s*id\s*=\s*\d+\s*&gt;/i.test(v) ||
      /<\s*id\s*=\s*\d+\s*>/i.test(decodeHtmlEntities(v))
    );
  }

  function stripIdToken(value) {
    const v = (value ?? '').toString();
    const regexEscaped = /\s?&lt;\s*id\s*=\s*\d+\s*&gt;/gi;
    const regexNormal = /\s?<\s*id\s*=\s*\d+\s*>/gi;
    let res = v.replace(regexEscaped, '');
    res = res.replace(regexNormal, '');
    const decoded = decodeHtmlEntities(res);
    const decodedRemoved = decoded.replace(regexNormal, '');
    return decodedRemoved !== decoded ? decodedRemoved : res;
  }

  function getIdTargets() {
    const selector = [
      'textarea.n-input__textarea-el',
      '.n-input__textarea-el',
      'textarea',
      '[contenteditable="true"]',
      'input[type="text"]'
    ].join(',');
    const all = Array.from(document.querySelectorAll(selector));
    return all.filter(el => hasIdToken(getValue(el)));
  }

  function getFormatTargets() {
    const selector = [
      'textarea.n-input__textarea-el',
      '.n-input__textarea-el',
      'textarea',
      '[contenteditable="true"]',
      'input[type="text"]'
    ].join(',');
    return Array.from(document.querySelectorAll(selector));
  }

  function runIdCleaner(silent = false) {
    const targets = getIdTargets();
    if (targets.length === 0) {
      if (!silent) showToast('当前页面未检测到 <id=> 标签', 'warn');
      return 0;
    }
    let changed = 0;
    for (const el of targets) {
      const before = getValue(el);
      const after = stripIdToken(before);
      if (after !== before) {
        setValue(el, after);
        triggerInput(el);
        changed++;
      }
    }
    if (!silent || changed > 0) {
      showToast(`成功清理 ${changed} 个输入框的 <id=> 标签`, 'success');
    }
    return changed;
  }

  if (isIdCleanerTarget()) {
    let checkTimer = null;
    const checkForIds = () => {
      const targets = getIdTargets();
      if (targets.length > 0) {
        showToast(`检测到 ${targets.length} 处 <id=> 标签，请打开悬浮窗清理`, 'warn');
      }
    };
    const observer = new MutationObserver(() => {
      if (checkTimer) clearTimeout(checkTimer);
      checkTimer = setTimeout(checkForIds, 1500); 
    });
    observer.observe(document.body, { childList: true, subtree: true });
    setTimeout(checkForIds, 2000);
  }

  // =================================================================
  // 5. 功能模块：翻译（增强版，支持方向调节）
  // =================================================================
  
  // 翻译方向映射表
  const TRANSLATION_DIRECTIONS = {
    'auto': { label: '自动检测', desc: '自动检测语言并互译' },
    'zh2en': { label: '中→英', desc: '中文翻译为英文' },
    'en2zh': { label: '英→中', desc: '英文翻译为中文' },
    'zh2ja': { label: '中→日', desc: '中文翻译为日文' },
    'en2ja': { label: '英→日', desc: '英文翻译为日文' }
  };

  // 获取翻译提示词
  function getTranslationPrompt(text, direction) {
    const prompts = {
      'auto': `请将以下内容翻译成中文（如果是中文则翻成英文），保持专业术语准确：\n\n${text}`,
      'zh2en': `请将以下中文内容翻译成英文，保持专业术语准确：\n\n${text}`,
      'en2zh': `请将以下英文内容翻译成中文，保持专业术语准确：\n\n${text}`,
      'zh2ja': `请将以下中文内容翻译成日文，保持专业术语准确：\n\n${text}`,
      'en2ja': `请将以下英文内容翻译成日文，保持专业术语准确：\n\n${text}`
    };
    return prompts[direction] || prompts['auto'];
  }

  document.getElementById('fa-trans-btn').addEventListener('click', async () => {
    const text = document.getElementById('fa-trans-input').value.trim();
    const resDiv = document.getElementById('fa-trans-result');
    if (!text) return showToast('请输入内容', 'warn');

    resDiv.style.display = 'block';
    resDiv.textContent = '翻译中...';

    try {
      // 优先从 storage 获取自定义 key，如果没有则尝试从 config 获取
      const storageData = await chrome.storage.local.get(['fa_custom_api_key']);
      const customKey = storageData.fa_custom_api_key;
      const configKey = (typeof FA_CONFIG !== 'undefined') ? FA_CONFIG.ZHIPU_API_KEY : '';
      
      const apiKey = customKey || configKey;

      if (!apiKey) {
        throw new Error("请在设置中输入 API Key，或在 config.js 中配置");
      }
      
      // 获取当前翻译方向
      const translationDirection = document.getElementById('fa-set-translation').value;
      const prompt = getTranslationPrompt(text, translationDirection);
      
      const response = await fetch("https://open.bigmodel.cn/api/paas/v4/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: "glm-4-flash",
          messages: [{ role: "user", content: prompt }]
        })
      });
      const data = await response.json();
      if (data.error) throw new Error(data.error.message);
      resDiv.textContent = data.choices[0].message.content;
    } catch (err) {
      resDiv.textContent = "Error: " + err.message;
      showToast('翻译请求失败', 'error');
    }
  });

  document.getElementById('fa-trans-input').addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.key === 'Enter') {
      document.getElementById('fa-trans-btn').click();
    }
  });

  // =================================================================
  // 6. 功能模块：记事本
  // =================================================================
  const noteArea = document.getElementById('fa-notepad');
  chrome.storage.local.get(['fa_note'], (res) => {
    if (res.fa_note) noteArea.value = res.fa_note;
  });
  let noteTimer;
  noteArea.addEventListener('input', () => {
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => {
      chrome.storage.local.set({ fa_note: noteArea.value });
    }, 500);
  });

  // =================================================================
  // 7. 功能模块：记录器
  // =================================================================
  let isRecording = false;
  let recordList = [];

  const recBtn = document.getElementById('fa-rec-toggle');
  const recListEl = document.getElementById('fa-rec-list');
  const recLenInput = document.getElementById('fa-rec-len');
  const recCountEl = document.getElementById('fa-rec-count');
  const recManualInput = document.getElementById('fa-rec-manual');
  const recAddBtn = document.getElementById('fa-rec-add');
  const recAddClipBtn = document.getElementById('fa-rec-add-clip');

  function normalizeRecords(list) {
    if (!Array.isArray(list)) return [];
    return list
      .map((it) => {
        if (typeof it === 'string') return { value: it, tagCount: '', time: '' };
        if (it && typeof it === 'object') {
          const value = (it.value ?? it.data ?? '').toString();
          const tagCount = (it.tagCount ?? it.labelCount ?? '');
          const time = (it.time ?? '').toString();
          if (!value) return null;
          return { value, tagCount, time };
        }
        return null;
      })
      .filter(Boolean);
  }

  function getRecValue(item) {
    return (typeof item === 'string') ? item : (item?.value ?? '').toString();
  }

  function getRecTagCount(item) {
    if (typeof item === 'string') return '';
    return (item?.tagCount ?? '').toString();
  }

  function getRecTime(item) {
    if (typeof item === 'string') return '';
    return (item?.time ?? '').toString();
  }

  chrome.storage.local.get(['fa_records'], (res) => {
    if (res.fa_records) {
      const normalized = normalizeRecords(res.fa_records);
      recordList = normalized;
      if (Array.isArray(res.fa_records) && res.fa_records.some(x => typeof x === 'string')) {
        chrome.storage.local.set({ fa_records: recordList });
      }
      renderList();
      updateBallState(); // 加载后更新悬浮球状态
    }
  });

  recBtn.addEventListener('click', () => {
    isRecording = !isRecording;
    recBtn.textContent = isRecording ? '🛑 停止监听' : '🔴 开始监听';
    recBtn.style.background = isRecording ? 'rgba(220,38,38,0.8)' : '';
    showToast(isRecording ? '已开启剪贴板监听' : '监听已停止');
  });

  function renderList() {
    recListEl.innerHTML = '';
    recCountEl.textContent = recordList.length;
    
    recordList.forEach((item, index) => {
      const value = getRecValue(item);
      const tagCount = getRecTagCount(item);
      const time = getRecTime(item);
      const li = document.createElement('li');
      li.className = 'fa-list-item';
      li.innerHTML = `
        <div style="flex: 1; overflow: hidden; display: flex; flex-direction: column; margin-right: 8px;">
          <span class="fa-rec-val" title="${value}" style="font-weight:500; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:var(--fa-text-main);">${index + 1}. ${value}</span>
          <span class="fa-rec-time" style="font-size:10px; color:#9ca3af;">${time || ''}</span>
        </div>
        <div class="fa-rec-item-actions">
          <input class="fa-input fa-rec-tag-input" data-tagcount-input="1" type="number" inputmode="numeric" min="0" placeholder="标签数" value="${tagCount}" />
          <button type="button" class="fa-rec-icon-btn action-copy" title="复制" aria-label="复制">📄</button>
          <button type="button" class="fa-rec-icon-btn fa-rec-icon-btn-danger action-del" title="删除" aria-label="删除">🗑️</button>
        </div>
      `;
      li.querySelector('.action-copy').addEventListener('click', () => {
        navigator.clipboard.writeText(value);
        showToast('已复制');
      });
      const tagInput = li.querySelector('[data-tagcount-input="1"]');
      let tagTimer;
      if (tagInput) {
        tagInput.addEventListener('input', () => {
          clearTimeout(tagTimer);
          tagTimer = setTimeout(() => {
            const v = tagInput.value;
            if (typeof recordList[index] === 'string') {
              recordList[index] = { value: value, tagCount: v };
            } else {
              recordList[index].tagCount = v;
            }
            saveRecords();
          }, 250);
        });
      }
      li.querySelector('.action-del').addEventListener('click', () => {
        recordList.splice(index, 1);
        saveRecords();
        renderList();
      });
      recListEl.appendChild(li);
    });
  }

  // =================================================================
  // 悬浮球状态管理
  // =================================================================

  // 检查是否有新消息（这里以记录器的新记录为例）
  function checkBallNotification() {
    const recordCount = recordList.length;
    const hasNewRecords = recordCount > 0;
    
    if (hasNewRecords) {
      ball.classList.add('fa-ball-active');
      
      // 添加徽章（如果还没有）
      if (!ball.querySelector('.fa-ball-badge')) {
        const badge = document.createElement('div');
        badge.className = 'fa-ball-badge';
        badge.textContent = recordCount > 9 ? '9+' : recordCount;
        ball.appendChild(badge);
      } else {
        const badge = ball.querySelector('.fa-ball-badge');
        badge.textContent = recordCount > 9 ? '9+' : recordCount;
      }
    } else {
      ball.classList.remove('fa-ball-active');
      
      // 移除徽章
      const badge = ball.querySelector('.fa-ball-badge');
      if (badge) badge.remove();
    }
  }

  // 在记录器相关操作后调用
  function updateBallState() {
    checkBallNotification();
  }

  // 修改记录器的保存函数，在保存后更新悬浮球状态
  function saveRecords() {
    chrome.storage.local.set({ fa_records: recordList });
    updateBallState(); // 新增：更新悬浮球状态
  }

  // 当悬浮球显示时，根据当前状态设置徽章
  ball.addEventListener('mouseenter', () => {
    // 鼠标进入时暂停呼吸动画，让脉动动画接管
    ball.style.animationPlayState = 'paused';
  });

  ball.addEventListener('mouseleave', () => {
    // 鼠标离开时恢复呼吸动画
    ball.style.animationPlayState = 'running';
  });

  // 为悬浮球添加点击展开助手后的处理
  ball.addEventListener('click', () => {
    if (suppressBallClick) return;
    
    // 点击后清除激活状态
    ball.classList.remove('fa-ball-active');
    const badge = ball.querySelector('.fa-ball-badge');
    if (badge) badge.remove();
    
    setUiState('expanded');
  });

  // 当切换到记录器选项卡时也清除徽章
  document.querySelectorAll('.fa-tab').forEach(tab => {
    if (tab.dataset.tab === 'recorder') {
      tab.addEventListener('click', () => {
        ball.classList.remove('fa-ball-active');
        const badge = ball.querySelector('.fa-ball-badge');
        if (badge) badge.remove();
      });
    }
  });

  // --- 新增：手动/剪贴板导入（用于录入"非当前页面"的数据） ---
  function upsertRecord(value, tagCount = '', time = null) {
    const v = (value ?? '').toString().trim();
    if (!v) return { added: false, updated: false };
    const tc = (tagCount ?? '').toString().trim();

    const idx = recordList.findIndex(r => getRecValue(r) === v);
    if (idx >= 0) {
      // 已存在：如果传入了标签数，且原来为空，则补写
      const oldTc = getRecTagCount(recordList[idx]);
      if (tc !== '' && (!oldTc || oldTc === '')) {
        if (typeof recordList[idx] === 'string') {
          recordList[idx] = { value: v, tagCount: tc, time: time || getRecTime(recordList[idx]) };
        } else {
          recordList[idx].tagCount = tc;
          // 只有在没有时间的情况下才补充时间
          if (!recordList[idx].time && time) recordList[idx].time = time;
        }
        return { added: false, updated: true };
      }
      return { added: false, updated: false };
    }

    recordList.unshift({ value: v, tagCount: tc, time: time || new Date().toLocaleString() });
    return { added: true, updated: false };
  }

  function parseRecordsFromText(text) {
    const raw = (text ?? '').toString();
    const targetLen = parseInt(recLenInput.value) || 6;
    if (!raw.trim()) return [];

    const lines = raw
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map(l => l.trim())
      .filter(Boolean);

    const out = [];
    const isValueRun = (run) => typeof run === 'string' && run.length === targetLen;

    for (const line of lines) {
      // 一行可能有多个数字：尽量支持"多条粘贴"
      const runs = (line.match(/\d+/g) || []).filter(Boolean);
      const values = runs.filter(isValueRun);
      if (values.length === 0) continue;

      // 如果这一行只有 1 个目标长度数字，且还有别的数字，则将"最后一个其他数字"当作标签数
      let tagCount = '';
      if (values.length === 1) {
        const rest = runs.filter(r => r !== values[0]);
        if (rest.length > 0) tagCount = rest[rest.length - 1];
      }

      // 多个 value：标签数不强行绑定，避免错配
      values.forEach(v => out.push({ value: v, tagCount: (values.length === 1 ? tagCount : '') }));
    }

    return out;
  }

  function addRecordsFromText(text, sourceLabel = '输入') {
    const parsed = parseRecordsFromText(text);
    if (parsed.length === 0) {
      showToast(`未识别到符合长度的数字（长度=${parseInt(recLenInput.value) || 6}）`, 'warn');
      return { added: 0, updated: 0 };
    }

    let added = 0;
    let updated = 0;

    // 为了保持"粘贴顺序"在列表中从上到下展示，倒序 unshift
    for (let i = parsed.length - 1; i >= 0; i--) {
      const it = parsed[i];
      const res = upsertRecord(it.value, it.tagCount);
      if (res.added) added++;
      if (res.updated) updated++;
    }

    while (recordList.length > 500) recordList.pop();
    saveRecords();
    renderList();

    const parts = [];
    if (added) parts.push(`新增 ${added} 条`);
    if (updated) parts.push(`补写标签数 ${updated} 条`);
    if (parts.length === 0) parts.push('没有可新增的条目（可能都已存在）');
    showToast(`${sourceLabel}：${parts.join('，')}`);
    return { added, updated };
  }

  if (recAddBtn && recManualInput) {
    recAddBtn.addEventListener('click', () => {
      const text = recManualInput.value;
      const res = addRecordsFromText(text, '手动添加');
      if (res.added > 0 || res.updated > 0) recManualInput.value = '';
    });
    recManualInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        recAddBtn.click();
      }
    });
  }

  if (recAddClipBtn) {
    recAddClipBtn.addEventListener('click', async () => {
      if (!navigator.clipboard?.readText) {
        showToast('当前环境不支持读取剪贴板', 'error');
        return;
      }
      try {
        const text = await navigator.clipboard.readText();
        addRecordsFromText(text, '剪贴板导入');
      } catch (err) {
        showToast('读取剪贴板失败（可能被浏览器拦截）', 'error');
      }
    });
  }

  function checkAndRecord(text) {
    if (!text) return;
    text = text.trim();
    const targetLen = parseInt(recLenInput.value) || 6;
    const isNumeric = /^\d+$/.test(text);

    if (isNumeric && text.length === targetLen) {
       if (recordList.some(r => getRecValue(r) === text)) return;
       recordList.unshift({ value: text, tagCount: '', time: new Date().toLocaleString() });
       if (recordList.length > 500) {
          recordList.pop();
       }
       saveRecords();
       renderList();

       const tabIcon = document.getElementById('tab-recorder-icon');
       if (tabIcon) {
          const originalColor = tabIcon.style.color;
          tabIcon.style.color = '#ef4444';
          tabIcon.style.fontWeight = 'bold';
          setTimeout(() => {
              tabIcon.style.color = originalColor;
              tabIcon.style.fontWeight = '';
          }, 800);
       }
    }
  }

  document.addEventListener('copy', async (e) => {
    if (!isRecording) return;
    let text = "";
    const activeEl = document.activeElement;
    if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA')) {
      const val = activeEl.value || "";
      if (activeEl.selectionStart !== activeEl.selectionEnd) {
        text = val.substring(activeEl.selectionStart, activeEl.selectionEnd);
      }
    }
    if (!text) {
      const sel = window.getSelection?.();
      text = sel ? sel.toString() : "";
    }
    if (!text && navigator.clipboard?.readText) {
      try {
        text = await navigator.clipboard.readText();
      } catch (_) {}
    }
    checkAndRecord(text);
  }, true);

  // --- 导入功能 ---
  const importInput = document.getElementById('fa-rec-import-file');
  document.getElementById('fa-rec-import').addEventListener('click', () => {
    importInput.value = ''; // 重置，允许重复选择同一文件
    importInput.click();
  });

  importInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      const content = evt.target.result;
      const lines = content.replace(/\r\n/g, '\n').split('\n');
      let added = 0;
      let updated = 0;

      // 检测是否包含表头 (Data,标签数,时间)
      const startIdx = (lines[0] && (lines[0].includes('Data') || lines[0].includes('Data,标签数'))) ? 1 : 0;

      // 倒序遍历以保持 CSV 里的顺序（因为 upsertRecord 是 unshift）
      for (let i = lines.length - 1; i >= startIdx; i--) {
        const line = lines[i].trim();
        if (!line) continue;
        
        let val = '';
        let tc = '';
        let time = '';

        // 尝试解析带引号的导出格式: "val","tag","time"
        // 支持2列或3列
        const match3 = line.match(/^"\\t?(.*?)","(.*?)","(.*?)"$/);
        const match2 = line.match(/^"\\t?(.*?)","(.*?)"$/);
        
        if (match3) {
          val = match3[1];
          tc = match3[2];
          time = match3[3];
        } else if (match2) {
          val = match2[1];
          tc = match2[2];
        } else {
          // 简单逗号分隔
          const parts = line.split(',');
          val = parts[0];
          tc = parts.length > 1 ? parts[1].trim() : '';
          time = parts.length > 2 ? parts.slice(2).join(',').trim() : '';
        }

        val = val.trim();
        if (!val) continue;

        // 如果是纯数字行（可能没有引号），去掉可能的 \t 前缀
        val = val.replace(/^\t/, '');

        const res = upsertRecord(val, tc, time);
        if (res.added) added++;
        if (res.updated) updated++;
      }

      saveRecords();
      renderList();
      
      const parts = [];
      if (added) parts.push(`新增 ${added} 条`);
      if (updated) parts.push(`更新/补全 ${updated} 条`);
      if (parts.length === 0) parts.push('无有效变更');
      showToast(`导入完成：${parts.join('，')}`);
    };
    reader.readAsText(file);
  });

  document.getElementById('fa-rec-export').addEventListener('click', () => {
    if (!recordList.length) return showToast('列表为空', 'warn');
    const esc = (s) => (s ?? '').toString().replace(/"/g, '""');
    let content = "\uFEFFData,标签数,时间\n";
    recordList.forEach(item => {
        const v = getRecValue(item);
        const tc = getRecTagCount(item);
        const time = getRecTime(item);
        content += `"\t${esc(v)}","${esc(tc)}","${esc(time)}"\n`;
    });
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    const dateStr = new Date().toISOString().slice(0,10);
    link.setAttribute("download", `Records_${dateStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  });

  document.getElementById('fa-rec-clear').addEventListener('click', () => {
    if (confirm('确定清空列表吗？')) {
      recordList = [];
      renderList();
      saveRecords();
    }
  });

  // =================================================================
  // 8. 功能模块：工具箱 (含新版合组审查 & 分组替换 & 展开分组)
  // =================================================================

  // 新增函数：清除所有尖括号标签
  function stripAllTags(value) {
    const v = (value ?? '').toString();
    // 处理HTML实体转义的尖括号
    let result = v.replace(/&lt;/gi, '<').replace(/&gt;/gi, '>');
    // 清除所有尖括号内的内容（包括尖括号本身）
    result = result.replace(/<[^>]*>/g, '');
    // 清除可能遗漏的单个尖括号
    result = result.replace(/</g, '').replace(/>/g, '');
    return result;
  }

  // 辅助函数：保护引号内的内容
  // 返回一个对象 { processed: string, placeholders: map }
  function protectQuotedText(text) {
    const placeholders = new Map();
    let counter = 0;
    
    // 匹配双引号或单引号内的内容
    // 注意：这个简单的正则可能无法处理嵌套引号，但对于一般用途足够
    const regex = /"([^"]*)"|'([^']*)'|“([^”]*)”|‘([^’]*)’/g;
    
    const processed = text.replace(regex, (match) => {
      const key = `__QUOTED_${counter++}__`;
      placeholders.set(key, match);
      return key;
    });
    
    return { processed, placeholders };
  }

  // 辅助函数：恢复引号内的内容
  function restoreQuotedText(text, placeholders) {
    let result = text;
    placeholders.forEach((value, key) => {
      result = result.replace(key, value);
    });
    return result;
  }

  // 统一的格式化/标准化函数
  function normalizeText(value) {
    if (!value) return '';
    let val = value.toString();

    // 1. 清除标签 (这个应该在保护引用之前做，还是之后？)
    // 通常标签清理是全局的，比如 <id=123> 应该被清理，即使在引号内？
    // 假设标签清理优先
    val = stripAllTags(val);

    // 2. 保护引号内容
    const { processed, placeholders } = protectQuotedText(val);
    let temp = processed;

    // 3. 格式化逻辑 (仅对非引号内容生效)
    temp = temp.replace(/，/g, ',');
    temp = temp.replace(/\s*,\s*/g, ',');
    temp = temp.replace(/([,.;:?!])\1+/g, '$1'); // 去重标点
    temp = temp.replace(/[\u00A0\u3000]/g, ' '); 
    temp = temp.replace(/ {2,}/g, ' '); // 合并空格
    temp = temp.trim();
    
    // 逗号后首字母小写 (注意：这可能会影响 placeholders，如果 placeholder 刚好在逗号后)
    // 例如: Hello, __QUOTED_0__ -> Hello, __quoted_0__ (如果 key 没选好)
    // 我们的 key 是 __QUOTED_...__，全大写。
    // replace 回调里会把 key 的首字母变小写吗？
    // 正则: /,\s*([A-Z])(?=[a-z])/g
    // __QUOTED... 的第二个字母是 _ (非 a-z)，所以不会匹配到 key 的开头。
    // 但如果 key 之后是普通单词，逻辑正常。
    
    temp = temp.replace(/,\s*([A-Z])(?=[a-z])/g, (_, c) => ',' + c.toLowerCase());
    
    // 整体首字母大写，其余小写 (Sentence case) - 已根据需求移除强制大小写转换
    // 文本首字母可以是大写，也可以是小写
    // if (temp.length > 1) { ... }

    // 4. 恢复引号内容
    // 由于 temp 经历了 toLowerCase，key 变了。
    // 我们需要遍历 map，把 key 也 toLowerCase 之后去匹配 temp 里的 token。
    
    placeholders.forEach((originalContent, originalKey) => {
      // originalKey 比如 "__QUOTED_0__"
      // temp 里现在可能是 "__quoted_0__" (如果它不在开头) 或 "__Quoted_0__" (如果在开头)
      // 最稳妥的是构建一个正则来查找不区分大小写的 key
      const keyRegex = new RegExp(originalKey.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&'), 'gi');
      temp = temp.replace(keyRegex, originalContent);
    });

    return temp;
  }

  let formatUndoStack = [];

  document.getElementById('fa-fmt-basic').addEventListener('click', () => {
    const inputs = getFormatTargets();
    let changes = [];
    
    inputs.forEach(el => {
      const original = getValue(el);
      if (!original) return;
      
      const formatted = normalizeText(original);
      
      if (formatted !== original) {
        changes.push({ element: el, oldValue: original, newValue: formatted });
      }
    });
    
    if (changes.length > 0) {
      // 记录撤销状态
      formatUndoStack.push(changes.map(c => ({ element: c.element, value: c.oldValue })));
      if (formatUndoStack.length > 20) formatUndoStack.shift(); // 限制栈大小

      // 应用修改
      changes.forEach(c => {
        setValue(c.element, c.newValue);
        triggerInput(c.element);
      });

      showToast(`已格式化/清理 ${changes.length} 个输入框`, 'success');
    } else {
      showToast('无需清理或格式化', 'warn');
    }
  });

  document.getElementById('fa-fmt-undo').addEventListener('click', () => {
    if (formatUndoStack.length === 0) {
      return showToast('没有可撤销的操作', 'warn');
    }
    
    const lastState = formatUndoStack.pop();
    let restoreCount = 0;
    
    lastState.forEach(item => {
      if (document.body.contains(item.element)) {
        setValue(item.element, item.value);
        triggerInput(item.element);
        restoreCount++;
      }
    });
    
    showToast(`已撤销 ${restoreCount} 处修改`, 'success');
  });

  document.getElementById('fa-del-btn').addEventListener('click', () => {
    const kw = document.getElementById('fa-del-keyword').value;
    if (!kw) return showToast('请输入关键词', 'warn');
    const inputs = document.querySelectorAll('textarea, input[type="text"]');
    let count = 0;
    inputs.forEach(el => {
      let val = getValue(el);
      if (val && val.includes(kw)) {
        const regex = new RegExp(kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'); 
        const newVal = val.replace(regex, '');
        if (newVal !== val) {
          setValue(el, newVal);
          triggerInput(el);
          count++;
        }
      }
    });
    showToast(`已在 ${count} 个位置删除关键词`);
  });

  // =================================================================
  // 8.1 新版合组审查逻辑 (Group Review - Fixed)
  // =================================================================

  let errorQueue = [];
  let currentErrorIndex = -1;
  const reviewStatusEl = document.getElementById('fa-review-status');
  const reviewBtn = document.getElementById('fa-review-start');

  function getPrefix(str) {
    const s = str.replace(/，/g, ','); 
    return s.includes(',') ? s.split(',')[0].trim() : s.trim();
  }

  function markError(element) {
    element.style.color = '#ef4444'; 
    element.style.borderColor = '#ef4444';
    element.style.transition = 'all 0.3s ease';
  }

  function clearReviewStyles() {
    const inputs = document.querySelectorAll('input[type="text"], textarea');
    inputs.forEach(input => {
      input.style.color = '';
      input.style.borderColor = '';
      input.style.backgroundColor = '';
      input.style.boxShadow = '';
    });
  }

  function jumpToError(index) {
    if (errorQueue.length === 0) return;
    if (index >= errorQueue.length) index = 0;
    if (index < 0) index = errorQueue.length - 1;
    currentErrorIndex = index;
    const targetInput = errorQueue[currentErrorIndex];
    targetInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
    targetInput.focus();
    const originalShadow = targetInput.style.boxShadow;
    targetInput.style.boxShadow = '0 0 0 6px rgba(239, 68, 68, 0.4)';
    setTimeout(() => {
      targetInput.style.boxShadow = originalShadow || '';
    }, 500);
    if (reviewStatusEl) {
      reviewStatusEl.textContent = `定位错误: ${currentErrorIndex + 1} / ${errorQueue.length}`;
      reviewStatusEl.style.color = '#ef4444';
    }
  }

  function performReview() {
    clearReviewStyles();
    errorQueue = [];
    currentErrorIndex = -1;
    let issues = 0;
    let checkedGroups = 0;

    const collapseItems = document.querySelectorAll('.n-collapse-item');
    if (collapseItems.length === 0) {
      showToast('未检测到分组结构', 'warn');
      reviewStatusEl.textContent = '页面无分组，请刷新或确认页面结构。';
      return;
    }

    collapseItems.forEach(item => {
      const header = item.querySelector('.n-collapse-item__header');
      if (!header) return;
      const headerText = header.innerText || "";
      if (headerText.includes('未分组')) return;
      if (!headerText.includes('组')) return;

      const groupInputs = Array.from(item.querySelectorAll('input[type="text"], textarea'))
        .filter(input => !input.disabled && !input.readOnly && !input.closest('#fa-root'));

      if (groupInputs.length > 0) {
        checkedGroups++;
        
        // 规则1：检查每个输入框是否符合"一键格式化"标准
        // 凡是 normalizeText 后发生变化的，都视为未格式化/有错误
        groupInputs.forEach(input => {
          const original = getValue(input);
          if (!original) return;
          
          const ideal = normalizeText(original);
          // 检查1：基础格式化一致性
          if (original !== ideal) {
            issues++;
            markError(input);
            if (!errorQueue.includes(input)) errorQueue.push(input);
          }
          
          // 检查2：逗号结尾检查 (逗号后面没有单词就算错)
          if (/,\s*$/.test(original)) {
            issues++;
            markError(input);
            if (!errorQueue.includes(input)) errorQueue.push(input);
          }
        });

        // 规则2：保留原有的"成对前缀检查"
        // 仅在格式化检查通过(或并行)时，检查相邻两项的前缀是否一致
        for (let i = 0; i < groupInputs.length - 1; i += 2) {
          const curr = groupInputs[i];
          const next = groupInputs[i+1];
          if (!curr.value && !next.value) continue;
          
          const prefix1 = getPrefix(curr.value || '');
          const prefix2 = getPrefix(next.value || '');
          
          if (prefix1 !== prefix2) {
            issues++;
            markError(curr);
            markError(next);
            if (!errorQueue.includes(curr)) errorQueue.push(curr);
            if (!errorQueue.includes(next)) errorQueue.push(next);
          }
        }
      }
    });

    if (issues > 0) {
      reviewStatusEl.textContent = `发现 ${issues} 处问题 (在 ${checkedGroups} 个分组中)。`;
      reviewStatusEl.style.color = '#ef4444';
      showToast(`发现 ${issues} 处问题`, 'error');
      jumpToError(0);
    } else {
      if (checkedGroups === 0) {
        reviewStatusEl.textContent = '未找到符合"组"条件的有效分组。';
        reviewStatusEl.style.color = '#f59e0b';
      } else {
        reviewStatusEl.textContent = `已检查 ${checkedGroups} 个分组，内容一致且格式正确 ✅`;
        reviewStatusEl.style.color = 'green';
        showToast('分组内容完美', 'success');
      }
    }
  }

  reviewBtn.addEventListener('click', performReview);
  document.getElementById('fa-prev-err').addEventListener('click', () => {
    if (errorQueue.length === 0) return showToast('请先进行审查', 'warn');
    jumpToError(currentErrorIndex - 1);
  });
  document.getElementById('fa-next-err').addEventListener('click', () => {
    if (errorQueue.length === 0) return showToast('请先进行审查', 'warn');
    jumpToError(currentErrorIndex + 1);
  });
  // 已移除 Alt+D / Alt+F 快捷键监听

  // 8.2 新增：分组限定查找替换
  document.getElementById('fa-repl-start').addEventListener('click', () => {
    const findStr = document.getElementById('fa-repl-find').value;
    const repStr = document.getElementById('fa-repl-replace').value || '';

    if (!findStr) {
      showToast('请输入"查找内容"', 'warn');
      return;
    }
    if (!confirm(`确定要在所有有效"分组"中，将 "${findStr}" 替换为 "${repStr}" 吗？\n(未分组区域将被忽略)`)) {
      return;
    }
    const collapseItems = document.querySelectorAll('.n-collapse-item');
    if (collapseItems.length === 0) {
      showToast('未检测到分组结构', 'warn');
      return;
    }
    let checkedGroups = 0;
    let replaceCount = 0;
    collapseItems.forEach(item => {
      const header = item.querySelector('.n-collapse-item__header');
      if (!header) return;
      const headerText = header.innerText || "";
      if (headerText.includes('未分组')) return;
      if (!headerText.includes('组')) return;
      checkedGroups++;
      const groupInputs = Array.from(item.querySelectorAll('input[type="text"], textarea'))
        .filter(input => !input.disabled && !input.readOnly && !input.closest('#fa-root'));
      groupInputs.forEach(input => {
        const originalVal = getValue(input);
        if (!originalVal) return;
        if (originalVal.includes(findStr)) {
          const newVal = originalVal.split(findStr).join(repStr);
          if (newVal !== originalVal) {
            setValue(input, newVal);
            triggerInput(input);
            replaceCount++;
          }
        }
      });
    });
    if (replaceCount > 0) {
      showToast(`在 ${checkedGroups} 个分组中完成了 ${replaceCount} 处替换`, 'success');
    } else {
      if (checkedGroups === 0) {
        showToast('未找到有效的分组', 'warn');
      } else {
        showToast(`搜索了 ${checkedGroups} 个分组，未找到匹配内容`, 'warn');
      }
    }
  });

  // 8.3 新增：一键展开/折叠所有分组功能
  const toggleAllGroups = (mode = 'auto') => {
    const collapseItems = document.querySelectorAll('.n-collapse-item');

    if (collapseItems.length === 0) {
      showToast('未检测到分组结构', 'warn');
      return { changedCount: 0, skippedCount: 0, action: null };
    }

    // Naive UI 的折叠组件在不同版本里，真正绑定 toggle 的可能不是 header 本身。
    // 仅 header.click() 很容易出现“只高亮、不展开”的情况。
    // 这里用“找最可能的可点击节点 + 模拟一整套鼠标事件”来提高命中率。
    const simulateClick = (el) => {
      if (!el) return false;
      try {
        const opts = { bubbles: true, cancelable: true, view: window };
        el.dispatchEvent(new PointerEvent('pointerdown', opts));
        el.dispatchEvent(new MouseEvent('mousedown', opts));
        el.dispatchEvent(new PointerEvent('pointerup', opts));
        el.dispatchEvent(new MouseEvent('mouseup', opts));
        el.dispatchEvent(new MouseEvent('click', opts));
        return true;
      } catch (e) {
        // 某些页面禁用了 PointerEvent；降级到 click()
        try { el.click(); return true; } catch (_) { return false; }
      }
    };

    const getHeaderText = (headerEl) => (headerEl?.innerText || headerEl?.textContent || '').trim();

    const isExpanded = (item) => {
      // 1) 类名
      if (item.classList.contains('is-active') || item.classList.contains('n-collapse-item--active')) return true;
      // 2) aria
      const ariaBtn = item.querySelector('[role="button"][aria-expanded]');
      if (ariaBtn && ariaBtn.getAttribute('aria-expanded') === 'true') return true;
      // 3) 内容高度/可见性（兼容动画 wrapper）
      const content = item.querySelector('.n-collapse-item__content, .n-collapse-item__content-wrapper');
      if (content) {
        const style = window.getComputedStyle(content);
        if (style.display !== 'none' && style.visibility !== 'hidden' && content.offsetHeight > 0) return true;
      }
      return false;
    };

    const getToggleTarget = (item) => {
      const header = item.querySelector('.n-collapse-item__header');
      if (!header) return null;
      // 优先找“真正的按钮”
      const ariaBtn = header.querySelector('[role="button"][aria-expanded]') || item.querySelector('[role="button"][aria-expanded]');
      if (ariaBtn) return ariaBtn;
      // 常见的可点击区域（不同 Naive UI/业务 UI 版本会变）
      return header.querySelector(
        '.n-collapse-item__header-main, .n-collapse-item__header__main, .n-collapse-item__header-content, .n-collapse-item__header__content, .n-collapse-item__header-text, .n-collapse-item__header__text'
      ) || header;
    };

    // 仅处理“组*”且不是“未分组”
    const eligibleItems = Array.from(collapseItems).filter(item => {
      const header = item.querySelector('.n-collapse-item__header');
      if (!header) return false;
      const t = getHeaderText(header);
      if (!t) return false;
      if (t.includes('未分组')) return false;
      return t.includes('组');
    });

    if (eligibleItems.length === 0) {
      showToast('未找到可操作的分组', 'warn');
      return { changedCount: 0, skippedCount: 0, action: null };
    }

    const expandedNow = eligibleItems.filter(isExpanded);
    const shouldCollapse = mode === 'collapse'
      ? true
      : (mode === 'expand'
        ? false
        : (expandedNow.length === eligibleItems.length)); // auto: 全部已展开 -> 本次执行“全部折叠”

    let changedCount = 0;
    let skippedCount = 0;

    eligibleItems.forEach(item => {
      const header = item.querySelector('.n-collapse-item__header');
      const target = getToggleTarget(item);
      const expanded = isExpanded(item);

      // 需要切换的才点
      const needToggle = shouldCollapse ? expanded : !expanded;
      if (!needToggle) {
        skippedCount++;
        return;
      }

      const ok = simulateClick(target);
      if (ok) {
        changedCount++;

        // 轻微视觉反馈（避免“只高亮，不知道点没点到”）
        if (header) {
          header.style.backgroundColor = 'rgba(124, 58, 237, 0.10)';
          header.style.transition = 'background-color 0.25s ease';
          setTimeout(() => { header.style.backgroundColor = ''; }, 600);
        }
      }
    });

    const action = shouldCollapse ? '折叠' : '展开';

    // 显示结果
    if (changedCount > 0) {
      showToast(`已${action} ${changedCount} 个分组${skippedCount ? `（跳过 ${skippedCount} 个）` : ''}`, 'success');
    } else {
      showToast(`未检测到需要${action}的分组`, 'warn');
    }

    return { changedCount, skippedCount, action };
  };

  // 展开按钮：强制“展开”
  document.getElementById('fa-expand-groups').addEventListener('click', () => {
    const res = toggleAllGroups('expand');
    const btn = document.getElementById('fa-expand-groups');
    const originalText = btn.textContent;
    const originalBg = btn.style.background;
    btn.textContent = res.changedCount > 0 ? '✅ 展开完成' : '📂 无需展开';
    btn.style.background = res.changedCount > 0 ? 'rgba(16, 185, 129, 0.8)' : 'rgba(124, 58, 237, 0.8)';
    setTimeout(() => {
      btn.textContent = originalText;
      btn.style.background = originalBg;
    }, 2000);
  });

  // 折叠按钮：强制“折叠”
  document.getElementById('fa-collapse-groups').addEventListener('click', () => {
    const res = toggleAllGroups('collapse');
    const btn = document.getElementById('fa-collapse-groups');
    const originalText = btn.textContent;
    const originalBg = btn.style.background;
    btn.textContent = res.changedCount > 0 ? '✅ 折叠完成' : '📁 无需折叠';
    btn.style.background = res.changedCount > 0 ? 'rgba(16, 185, 129, 0.8)' : 'rgba(75, 85, 99, 0.8)';
    setTimeout(() => {
      btn.textContent = originalText;
      btn.style.background = originalBg;
    }, 2000);
  });

  // =================================================================
  // 9. 功能模块：设置 (视觉自定义 + 翻译设置 + API Key)
  // =================================================================
  const setOpacity = document.getElementById('fa-set-opacity');
  const setBlur = document.getElementById('fa-set-blur');
  const setTranslation = document.getElementById('fa-set-translation');
  const setApiKey = document.getElementById('fa-set-apikey'); // 新增
  const valOpacity = document.getElementById('fa-val-opacity');
  const valBlur = document.getElementById('fa-val-blur');
  const valTranslation = document.getElementById('fa-val-translation');
  const resetBtn = document.getElementById('fa-reset-settings');

  // 默认值
  const DEFAULT_OPACITY = 30; // 0.30
  const DEFAULT_BLUR = 24;    // 24px
  const DEFAULT_TRANSLATION = 'auto'; // 自动检测

  // 更新翻译方向显示
  function updateTranslationDisplay() {
    const value = setTranslation.value;
    const direction = TRANSLATION_DIRECTIONS[value] || TRANSLATION_DIRECTIONS['auto'];
    valTranslation.textContent = direction.label;
  }

  function applyVisualSettings(opacityVal, blurVal) {
    // opacityVal: 10 - 95 (int)
    // blurVal: 0 - 50 (int)
    
    // 更新显示文本
    valOpacity.textContent = opacityVal + '%';
    valBlur.textContent = blurVal + 'px';

    // 转换 opacity 为小数
    const alpha = parseInt(opacityVal) / 100;
    const blurPx = parseInt(blurVal) + 'px';

    // 动态修改根容器 CSS 变量 (inline style 优先级高于 class 定义)
    // 修改背景色：rgba(255, 255, 255, alpha)
    root.style.setProperty('--fa-glass-bg', `rgba(255, 255, 255, ${alpha})`);
    
    // 修改强调色背景 (比主背景稍不透明一些，增强对比)
    const strongAlpha = Math.min(1, alpha + 0.15); 
    root.style.setProperty('--fa-glass-bg-strong', `rgba(255, 255, 255, ${strongAlpha})`);

    // 修改模糊度
    root.style.setProperty('--fa-blur', blurPx);
  }

  // 加载设置
  chrome.storage.local.get(['fa_visual_settings', 'fa_custom_api_key'], (res) => {
    let settings = res.fa_visual_settings || {};
    let op = settings.opacity ?? DEFAULT_OPACITY;
    let bl = settings.blur ?? DEFAULT_BLUR;
    let tr = settings.translation ?? DEFAULT_TRANSLATION;
    let key = res.fa_custom_api_key || '';

    setOpacity.value = op;
    setBlur.value = bl;
    setTranslation.value = tr;
    setApiKey.value = key; // 加载 Key
    
    applyVisualSettings(op, bl);
    updateTranslationDisplay();
  });

  // 监听 API Key 变化
  let keyTimer;
  setApiKey.addEventListener('input', (e) => {
    clearTimeout(keyTimer);
    keyTimer = setTimeout(() => {
      chrome.storage.local.set({ fa_custom_api_key: e.target.value.trim() });
    }, 500);
  });

  // 监听滑块事件
  setOpacity.addEventListener('input', (e) => {
    const val = e.target.value;
    const blurVal = setBlur.value;
    applyVisualSettings(val, blurVal);
    saveVisualSettings(val, blurVal, setTranslation.value);
  });

  setBlur.addEventListener('input', (e) => {
    const val = e.target.value;
    const opVal = setOpacity.value;
    applyVisualSettings(opVal, val);
    saveVisualSettings(opVal, val, setTranslation.value);
  });

  // 监听翻译方向变化
  setTranslation.addEventListener('change', (e) => {
    const val = e.target.value;
    updateTranslationDisplay();
    const opVal = setOpacity.value;
    const blVal = setBlur.value;
    saveVisualSettings(opVal, blVal, val);
    showToast(`翻译方向已设置为: ${TRANSLATION_DIRECTIONS[val].label}`);
  });

  // 简单的防抖保存
  let saveTimer;
  function saveVisualSettings(op, bl, tr) {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      chrome.storage.local.set({
        fa_visual_settings: {
          opacity: parseInt(op),
          blur: parseInt(bl),
          translation: tr
        }
      });
    }, 500);
  }

  // 恢复默认
  resetBtn.addEventListener('click', () => {
    if (confirm('确定要恢复默认设置吗？\n注意：API Key 也会被清空。')) {
      setOpacity.value = DEFAULT_OPACITY;
      setBlur.value = DEFAULT_BLUR;
      setTranslation.value = DEFAULT_TRANSLATION;
      setApiKey.value = ''; // 清空 Key
      
      applyVisualSettings(DEFAULT_OPACITY, DEFAULT_BLUR);
      updateTranslationDisplay();
      
      saveVisualSettings(DEFAULT_OPACITY, DEFAULT_BLUR, DEFAULT_TRANSLATION);
      chrome.storage.local.remove('fa_custom_api_key'); // 移除 Key
      
      showToast('已恢复所有默认设置');
    }
  });

  // =================================================================
  // 10. 页面加载后初始化悬浮球状态
  // =================================================================
  // 在页面加载时检查初始状态
  setTimeout(() => {
    checkBallNotification();
  }, 1000);

})();
