// content.js - Fixed Review Logic for Groups Only
(() => {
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
          <div class="fa-input-group">
             <label class="fa-label">监听设置</label>
             <div style="display:flex; gap:10px;">
               <input type="number" class="fa-input" id="fa-rec-len" value="6" placeholder="长度" style="width:60px;">
               <button class="fa-btn fa-btn-secondary" id="fa-rec-toggle">🔴 开始监听</button>
             </div>
          </div>
          <div class="fa-input-group">
             <label class="fa-label">手动补录</label>
             <div style="display:flex; gap:10px;">
               <input type="text" class="fa-input" id="fa-rec-manual-input" placeholder="输入内容">
               <button class="fa-btn" id="fa-rec-manual-add">添加</button>
             </div>
          </div>
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px;">
            <span class="fa-label">列表(<span id="fa-rec-count">0</span>) | 累计(<span id="fa-rec-total">0</span>):</span>
            <span id="fa-rec-reset-total" style="cursor:pointer; font-size:12px; color:#ef4444;" title="重置累计计数">🔄</span>
          </div>
          <ul class="fa-list" id="fa-rec-list">
            </ul>
          <div style="display:flex; gap:10px; margin-top:10px;">
            <button class="fa-btn" id="fa-rec-export" style="flex:1;">📥 导出 CSV</button>
            <button class="fa-btn fa-btn-secondary" id="fa-rec-clear" style="flex:1;">🗑️ 清空</button>
          </div>
        </div>

        <div class="fa-section" id="fa-sec-tools">
          <div class="fa-sub-nav">
            <div class="fa-sub-tab active" data-sub="text">文本处理</div>
            <div class="fa-sub-tab" data-sub="review">合组审查</div>
            <div class="fa-sub-tab" data-sub="del">指定删除</div>
          </div>

          <div class="fa-tool-content active" id="fa-tool-text">
            <div class="fa-input-group">
               <label class="fa-label">一键处理</label>
               <div style="display:flex; gap:5px;">
                 <button class="fa-btn" id="fa-fmt-basic" style="flex:1;">格式化 & 清理 ID</button>
                 <button class="fa-btn fa-btn-secondary" id="fa-fmt-undo" style="width:40px; padding:0;" title="撤销上一次操作">↩️</button>
               </div>
               <div style="font-size:12px; color:#666; margin-top:4px;">* 功能：中文逗号转英文，去空格，移除 ID，全小写(首字母除外，引号内保持)，去重逗号</div>
            </div>
          </div>

          <div class="fa-tool-content" id="fa-tool-review">
             <div class="fa-input-group">
               <button class="fa-btn" id="fa-review-start">🔍 开始审查 (Diff Check)</button>
             </div>
             <div id="fa-review-status" style="font-size:13px; margin-bottom:10px; min-height:20px;"></div>
          </div>

          <div class="fa-tool-content" id="fa-tool-del">
             <div class="fa-input-group">
               <label class="fa-label">查找与替换</label>
               <input class="fa-input" id="fa-del-keyword" placeholder="查找内容 (留空不执行)" style="margin-bottom: 5px;">
               <input class="fa-input" id="fa-replace-keyword" placeholder="替换为... (留空则删除)">
             </div>
             <button class="fa-btn" id="fa-del-btn" style="background:#d97706;">� 执行替换/删除</button>
          </div>
        </div>

        <div class="fa-section" id="fa-sec-settings">
          <div class="fa-input-group">
             <label class="fa-label">外观设置</label>
             <div style="margin-bottom: 10px;">
               <div style="display:flex; justify-content:space-between; margin-bottom:4px;">
                 <span style="font-size:12px;">背景透明度: <span id="fa-val-opacity">0.55</span></span>
               </div>
               <input type="range" class="fa-range" id="fa-setting-opacity" min="0.1" max="1" step="0.05" value="0.55" style="width:100%;">
             </div>
             <div>
               <div style="display:flex; justify-content:space-between; margin-bottom:4px;">
                 <span style="font-size:12px;">磨砂模糊度: <span id="fa-val-blur">18</span>px</span>
               </div>
               <input type="range" class="fa-range" id="fa-setting-blur" min="0" max="40" step="1" value="18" style="width:100%;">
             </div>
          </div>

          <div class="fa-input-group">
             <label class="fa-label">API Key 配置</label>
             <div style="display:flex; gap:5px;">
               <input type="password" class="fa-input" id="fa-api-key-input" placeholder="输入智谱 API Key (自动保存)" style="flex:1;">
               <button class="fa-btn fa-btn-secondary" id="fa-save-key-btn" style="width:50px;">💾</button>
             </div>
             <div style="font-size:12px; color:#666; margin-top:8px;">
               * API Key 将保存在本地中，用于调用翻译服务。
             </div>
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
    if (req.action === "toggle_ui") {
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

  document.querySelectorAll('.fa-sub-tab').forEach(t => {
    t.addEventListener('click', () => {
      document.querySelectorAll('.fa-sub-tab').forEach(x => x.classList.remove('active'));
      document.querySelectorAll('.fa-tool-content').forEach(x => x.classList.remove('active'));
      t.classList.add('active');
      document.getElementById('fa-tool-' + t.dataset.sub).classList.add('active');
    });
  });

  // 拖拽逻辑
  function makeDraggable(handleEl, targetEl, onEnd) {
    let dragging = false;
    let startX = 0, startY = 0, initLeft = 0, initTop = 0;
    let moved = false;

    handleEl.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      dragging = true;
      moved = false;
      startX = e.clientX;
      startY = e.clientY;
      const rect = targetEl.getBoundingClientRect();
      initLeft = rect.left;
      initTop = rect.top;

      if (targetEl === root) {
        root.style.right = 'auto';
        root.style.width = rect.width + 'px';
      } else {
        ball.style.right = 'auto';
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

  document.getElementById('fa-clean-ids-btn')?.addEventListener('click', () => {
    runIdCleaner(false);
  });

  if (isIdCleanerTarget()) {
    console.log("Floating Assistant: ID Cleaner Auto-Check Active for this domain.");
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
  // 5. 功能模块：翻译
  // =================================================================
  
  // --- 外观设置 ---
  const opacityInput = document.getElementById('fa-setting-opacity');
  const blurInput = document.getElementById('fa-setting-blur');
  const opacityValEl = document.getElementById('fa-val-opacity');
  const blurValEl = document.getElementById('fa-val-blur');

  function applyAppearance(opacity, blur) {
    // 更新 CSS 变量
    root.style.setProperty('--fa-glass-bg', `rgba(255, 255, 255, ${opacity})`);
    root.style.setProperty('--fa-blur', `${blur}px`);
    
    // 更新显示数值
    if (opacityValEl) opacityValEl.textContent = opacity;
    if (blurValEl) blurValEl.textContent = blur;

    // 更新 Input 值 (防止 storage 加载后 input 没变)
    if (opacityInput) opacityInput.value = opacity;
    if (blurInput) blurInput.value = blur;
  }

  // 初始化加载外观设置
  chrome.storage.local.get(['fa_appearance'], (res) => {
    const s = res.fa_appearance || {};
    const op = s.opacity ?? 0.55;
    const bl = s.blur ?? 18;
    applyAppearance(op, bl);
  });

  // 监听变化
  function saveAppearance() {
    const op = opacityInput.value;
    const bl = blurInput.value;
    chrome.storage.local.set({
      fa_appearance: { opacity: op, blur: bl }
    });
  }

  opacityInput.addEventListener('input', () => {
    applyAppearance(opacityInput.value, blurInput.value);
  });
  opacityInput.addEventListener('change', saveAppearance);

  blurInput.addEventListener('input', () => {
    applyAppearance(opacityInput.value, blurInput.value);
  });
  blurInput.addEventListener('change', saveAppearance);

  // --- API Key 管理 ---
  const apiKeyInput = document.getElementById('fa-api-key-input');
  const saveKeyBtn = document.getElementById('fa-save-key-btn');

  // 初始化加载 Key
  chrome.storage.local.get(['zhipu_api_key'], (res) => {
    if (res.zhipu_api_key) {
      apiKeyInput.value = res.zhipu_api_key;
    } else if (typeof FA_CONFIG !== 'undefined' && FA_CONFIG.ZHIPU_API_KEY) {
      apiKeyInput.value = FA_CONFIG.ZHIPU_API_KEY;
    }
  });

  // 保存 Key
  saveKeyBtn.addEventListener('click', () => {
    const key = apiKeyInput.value.trim();
    if (!key) {
      chrome.storage.local.remove('zhipu_api_key');
      showToast('已清除 API Key', 'warn');
    } else {
      chrome.storage.local.set({ zhipu_api_key: key }, () => {
         showToast('API Key 已保存', 'success');
      });
    }
  });

  // --- 翻译逻辑 ---
  document.getElementById('fa-trans-btn').addEventListener('click', async () => {
    const text = document.getElementById('fa-trans-input').value.trim();
    const resDiv = document.getElementById('fa-trans-result');
    if (!text) return showToast('请输入内容', 'warn');

    resDiv.style.display = 'block';
    resDiv.textContent = '翻译中...';

    try {
      // 获取 API Key (优先使用输入框中的值)
      let apiKey = apiKeyInput.value.trim();
      if (!apiKey && typeof FA_CONFIG !== 'undefined') {
          apiKey = FA_CONFIG.ZHIPU_API_KEY;
      }

      if (!apiKey) {
        throw new Error("请在上方输入框配置 API Key");
      }

      const prompt = `请将以下内容翻译成中文（如果是中文则翻成英文），保持专业术语准确：\n\n${text}`;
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
  let recordList = []; // Array of { content: string, remark: string }
  let totalRecordCount = 0;

  const recBtn = document.getElementById('fa-rec-toggle');
  const recListEl = document.getElementById('fa-rec-list');
  const recLenInput = document.getElementById('fa-rec-len');
  const recCountEl = document.getElementById('fa-rec-count');
  const manualInput = document.getElementById('fa-rec-manual-input');
  const manualAddBtn = document.getElementById('fa-rec-manual-add');

  chrome.storage.local.get(['fa_records', 'fa_record_total'], (res) => {
    if (res.fa_records) {
      // Data migration: string -> object
      recordList = res.fa_records.map(item => {
        if (typeof item === 'string') {
          return { content: item, remark: '' };
        }
        return item;
      });
      renderList();
    }
    if (typeof res.fa_record_total === 'number') {
      totalRecordCount = res.fa_record_total;
      const el = document.getElementById('fa-rec-total');
      if (el) el.textContent = totalRecordCount;
    }
  });

  recBtn.addEventListener('click', () => {
    isRecording = !isRecording;
    recBtn.textContent = isRecording ? '🛑 停止监听' : '🔴 开始监听';
    recBtn.style.background = isRecording ? 'rgba(220,38,38,0.8)' : '';
    showToast(isRecording ? '已开启剪贴板监听' : '监听已停止');
  });

  // Manual Add
  manualAddBtn.addEventListener('click', () => {
    const text = manualInput.value.trim();
    if (!text) return showToast('请输入内容', 'warn');
    
    // Check duplicates
    if (recordList.some(r => r.content === text)) {
      return showToast('记录已存在', 'warn');
    }

    addRecord(text);
    manualInput.value = '';
    showToast('已添加');
  });

  manualInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') manualAddBtn.click();
  });

  function addRecord(text) {
    totalRecordCount++;
    const totalEl = document.getElementById('fa-rec-total');
    if (totalEl) totalEl.textContent = totalRecordCount;

    recordList.unshift({ content: text, remark: '' });
    if (recordList.length > 50) {
       recordList.pop();
    }
    saveRecords();
    renderList();
  }

  function renderList() {
    recListEl.innerHTML = '';
    recCountEl.textContent = recordList.length;
    
    recordList.forEach((item, index) => {
      const li = document.createElement('li');
      li.className = 'fa-list-item';
      li.style.flexDirection = 'column';
      li.style.alignItems = 'flex-start';
      
      const contentRow = document.createElement('div');
      contentRow.style.cssText = "display: flex; justify-content: space-between; width: 100%; align-items: center;";
      contentRow.innerHTML = `
        <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:180px;" title="${item.content}">${item.content}</span>
        <div style="display:flex; gap:6px;">
          <span class="fa-copy-btn action-copy" title="复制">📄</span>
          <span class="fa-copy-btn action-del" title="删除" style="color:#ef4444; border-color:rgba(239,68,68,0.3);">🗑️</span>
        </div>
      `;

      const remarkInput = document.createElement('input');
      remarkInput.type = 'text';
      remarkInput.className = 'fa-input';
      remarkInput.placeholder = '备注...';
      remarkInput.value = item.remark || '';
      remarkInput.style.cssText = "margin-top: 5px; font-size: 12px; padding: 4px 8px; width: 100%; box-sizing: border-box; background: rgba(255,255,255,0.15); border: 1px solid rgba(255,255,255,0.2);";
      
      remarkInput.addEventListener('input', () => {
         item.remark = remarkInput.value;
         saveRecords();
      });

      remarkInput.addEventListener('click', (e) => e.stopPropagation());

      li.appendChild(contentRow);
      li.appendChild(remarkInput);
      
      contentRow.querySelector('.action-copy').addEventListener('click', () => {
        navigator.clipboard.writeText(item.content);
        showToast('已复制');
      });

      contentRow.querySelector('.action-del').addEventListener('click', () => {
        recordList.splice(index, 1);
        saveRecords();
        renderList();
      });

      recListEl.appendChild(li);
    });
  }

  function saveRecords() {
    chrome.storage.local.set({ 
      fa_records: recordList,
      fa_record_total: totalRecordCount
    });
  }

  function checkAndRecord(text) {
    if (!text) return;
    text = text.trim();
    const targetLen = parseInt(recLenInput.value) || 6;
    const isNumeric = /^\d+$/.test(text);

    if (isNumeric && text.length === targetLen) {
       if (recordList.some(r => r.content === text)) return;
       
       addRecord(text);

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

  document.getElementById('fa-rec-export').addEventListener('click', () => {
    if (!recordList.length) return showToast('列表为空', 'warn');
    let content = "\uFEFFContent,Remark\n"; 
    recordList.forEach(item => {
        const remark = (item.remark || '').replace(/"/g, '""');
        content += `"\t${item.content}","${remark}"\n`; 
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

  const resetTotalBtn = document.getElementById('fa-rec-reset-total');
  if (resetTotalBtn) {
    resetTotalBtn.addEventListener('click', () => {
      if (confirm('确定重置累计计数吗？')) {
        totalRecordCount = 0;
        document.getElementById('fa-rec-total').textContent = 0;
        saveRecords();
      }
    });
  }

  // =================================================================
  // 8. 功能模块：工具箱 (含新版合组审查)
  // =================================================================
  
  // --- 常规文本格式化 ---
  let undoStack = []; // 简单的撤销栈，存储 { element, value }

  document.getElementById('fa-fmt-basic').addEventListener('click', () => {
    const inputs = getFormatTargets();
    let count = 0;
    
    // 清空旧的撤销记录（简单起见，每次只存最后一次批量操作）
    undoStack = [];

    inputs.forEach(el => {
      let val = getValue(el);
      if (!val) return;
      let original = val;
      
      // 1. 清理 ID
      val = stripIdToken(val);

      // 2. 中文逗号转英文
      val = val.replace(/，/g, ',');
      
      // 3. 删除逗号前后的空格
      val = val.replace(/\s*,\s*/g, ',');
      
      // 3.1 连续逗号去重 (如 "a,,b" -> "a,b")
      val = val.replace(/,+/g, ',');

      val = val.trim();

      // 4. 文本所有大写转换为小写，首字母除外
      // 逻辑：保留整个字符串的第一个字符不变，剩余所有字符转小写。
      // 新增规则：如果文本在英文双引号内，则不改变其大小写
      // 实现思路：使用正则匹配双引号内容并保护起来，或者分段处理
      
      // 步骤 A: 保护双引号内的内容
      const placeholders = [];
      val = val.replace(/"[^"]*"/g, (match) => {
          placeholders.push(match);
          return `__PH_${placeholders.length - 1}__`;
      });

      // 步骤 B: 执行大小写转换 (首字母除外)
      if (val.length > 1) {
          val = val.charAt(0) + val.slice(1).toLowerCase();
      }

      // 步骤 C: 还原双引号内容 (注意：中间的大小写转换可能把 placeholder 也转了，所以正则要忽略大小写)
      val = val.replace(/__ph_(\d+)__/gi, (match, index) => {
          return placeholders[index];
      });

      if (val !== original) {
        // 记录撤销信息
        undoStack.push({ element: el, oldValue: original });
        
        setValue(el, val);
        triggerInput(el);
        count++;
      }
    });
    
    if (count > 0) {
        showToast(`已格式化并清理 ${count} 个输入框`);
    } else {
        showToast('没有需要格式化的内容', 'warn');
    }
  });

  // --- 撤销按钮 ---
  document.getElementById('fa-fmt-undo').addEventListener('click', () => {
      if (undoStack.length === 0) return showToast('没有可撤销的操作', 'warn');
      
      let restoredCount = 0;
      undoStack.forEach(record => {
          // 检查元素是否还存在于文档中（虽然通常都在，但防万一）
          if (document.body.contains(record.element)) {
              setValue(record.element, record.oldValue);
              triggerInput(record.element);
              restoredCount++;
          }
      });
      
      // 清空栈，防止重复撤销
      undoStack = [];
      showToast(`已撤销 ${restoredCount} 处修改`, 'success');
  });

  // --- 指定关键词删除/替换 ---
  document.getElementById('fa-del-btn').addEventListener('click', () => {
    const kw = document.getElementById('fa-del-keyword').value;
    const replaceText = document.getElementById('fa-replace-keyword').value || '';
    
    if (!kw) return showToast('请输入查找内容', 'warn');
    
    const inputs = document.querySelectorAll('textarea, input[type="text"]');
    let count = 0;
    inputs.forEach(el => {
      let val = getValue(el);
      if (val && val.includes(kw)) {
        const regex = new RegExp(kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'); 
        const newVal = val.replace(regex, replaceText);
        if (newVal !== val) {
          setValue(el, newVal);
          triggerInput(el);
          count++;
        }
      }
    });
    
    const actionName = replaceText ? '替换' : '删除';
    showToast(`已在 ${count} 个位置执行${actionName}`);
  });

  // =================================================================
  // 8.1 新版合组审查逻辑 (Group Review - Fixed)
  // =================================================================
  
  let errorQueue = [];
  let currentErrorIndex = -1;
  const reviewStatusEl = document.getElementById('fa-review-status');
  const reviewBtn = document.getElementById('fa-review-start');

  // 辅助：模拟格式化（不修改原值，只返回格式化后的结果）
  function simulateFormat(val) {
    if (!val) return '';
    let res = val;
    // 1. 清理 ID
    res = stripIdToken(res);
    // 2. 中文逗号转英文
    res = res.replace(/，/g, ',');
    // 3. 删除逗号前后的空格
    res = res.replace(/\s*,\s*/g, ',');
    // 3.1 连续逗号去重
    res = res.replace(/,+/g, ',');
    res = res.trim();
    
    // 4. 大写转小写（首字母除外），但在双引号内的保持原样
    // 步骤 A: 保护双引号内的内容
    const placeholders = [];
    res = res.replace(/"[^"]*"/g, (match) => {
        placeholders.push(match);
        return `__PH_${placeholders.length - 1}__`;
    });

    // 步骤 B: 执行大小写转换
    if (res.length > 1) {
        res = res.charAt(0) + res.slice(1).toLowerCase();
    }

    // 步骤 C: 还原双引号内容 (使用 i 标志适配被转小写的 placeholder)
    res = res.replace(/__ph_(\d+)__/gi, (match, index) => {
        return placeholders[index];
    });

    return res;
  }

  // 辅助：获取前缀 (按逗号分割)
  function getPrefix(str) {
      const s = str.replace(/，/g, ','); // 兼容中文逗号
      return s.includes(',') ? s.split(',')[0].trim() : s.trim();
  }

  // 辅助：标记错误样式
  function markError(element) {
      element.style.color = '#ef4444'; // Red
      element.style.borderColor = '#ef4444';
      element.style.transition = 'all 0.3s ease';
  }

  // 辅助：清理旧的扫描样式
  function clearReviewStyles() {
      // 全局清理所有可能被标记过的输入框
      const inputs = document.querySelectorAll('input[type="text"], textarea');
      inputs.forEach(input => {
          input.style.color = '';
          input.style.borderColor = '';
          input.style.backgroundColor = '';
          input.style.boxShadow = '';
      });
  }

  // 辅助：跳转到指定错误索引
  function jumpToError(index) {
      if (errorQueue.length === 0) return;
      
      // 循环逻辑
      if (index >= errorQueue.length) index = 0;
      if (index < 0) index = errorQueue.length - 1;
      
      currentErrorIndex = index;
      const targetInput = errorQueue[currentErrorIndex];

      // 视觉定位
      targetInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
      targetInput.focus();

      // 闪烁动画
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

  // 辅助：比较两个前缀是否相等（特例：双引号内忽略大小写）
  function arePrefixesEqual(p1, p2) {
      if (p1 === p2) return true;
      // 检查是否都被双引号包裹
      const isQ1 = p1.startsWith('"') && p1.endsWith('"');
      const isQ2 = p2.startsWith('"') && p2.endsWith('"');
      
      if (isQ1 && isQ2) {
          // 双引号内忽略大小写
          return p1.toLowerCase() === p2.toLowerCase();
      }
      return false;
  }

  // 核心审查逻辑 (UPDATED)
  function performReview() {
      // 1. 清理旧状态
      clearReviewStyles();
      errorQueue = [];
      currentErrorIndex = -1;
      let issues = 0;
      let checkedGroups = 0;

      // 2. 查找页面上所有的折叠面板项 (.n-collapse-item)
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

          // --- 关键修改：过滤逻辑 ---
          // 1. 如果标题包含 "未分组"，跳过
          if (headerText.includes('未分组')) {
              return;
          }
          // 2. 只有包含 "组" 字才处理 (双重保险)
          if (!headerText.includes('组')) {
              return;
          }

          // 3. 提取该分组内的所有输入框
          const groupInputs = Array.from(item.querySelectorAll('input[type="text"], textarea'))
              .filter(input => !input.disabled && !input.readOnly && !input.closest('#fa-root'));

          // 如果该组有输入框，则进行内部比对
          if (groupInputs.length > 0) {
              checkedGroups++;
              
              // 组内两两比对 (Diff Check)
              for (let i = 0; i < groupInputs.length - 1; i += 2) {
                  const curr = groupInputs[i];
                  const next = groupInputs[i+1];

                  // 若两个都是空，跳过
                  if (!curr.value && !next.value) continue;

                  const prefix1 = getPrefix(curr.value || '');
                  const prefix2 = getPrefix(next.value || '');

                  if (!arePrefixesEqual(prefix1, prefix2)) {
                      issues++;
                      markError(curr);
                      markError(next);
                      // 记录第一个用于跳转
                      errorQueue.push(curr);
                  }
              }

              // 新增：检查是否符合格式化标准 (Format Check)
              // 逻辑：如果当前值经过 simulateFormat 后与原值不同，则标记为错误（黄色警告？）
              // 或者是直接用 markError 标记为红色，视为不合规
              // 用户的需求是 "检查到错误后标出"，这里我们统一视为错误
              groupInputs.forEach(input => {
                  const val = input.value || '';
                  if (!val) return;
                  
                  const formatted = simulateFormat(val);
                  let hasFormatError = false;

                  if (val !== formatted) {
                      hasFormatError = true;
                  }

                  // 新增检查：逗号后是否为空
                  // 逻辑：如果包含逗号，且分割后第二部分为空（trim后），则视为错误
                  // 兼容中文逗号
                  const normalizedVal = val.replace(/，/g, ',');
                  if (normalizedVal.includes(',')) {
                      const parts = normalizedVal.split(',');
                      // 如果分割后的部分少于2个，或者第2个部分为空
                      if (parts.length < 2 || !parts[1].trim()) {
                           hasFormatError = true;
                      }
                  }

                  if (hasFormatError) {
                      issues++;
                      markError(input);
                      // 避免重复入队 (如果之前 Diff Check 已经加过了)
                      if (!errorQueue.includes(input)) {
                          errorQueue.push(input);
                      }
                  }
              });
          }
      });

      // 4. 更新 UI
      if (issues > 0) {
          reviewStatusEl.textContent = `发现 ${issues} 处问题 (格式或不一致)。`;
          reviewStatusEl.style.color = '#ef4444';
          showToast(`发现 ${issues} 处问题`, 'error');
      } else {
          if (checkedGroups === 0) {
             reviewStatusEl.textContent = '未找到符合"组"条件的有效分组。';
             reviewStatusEl.style.color = '#f59e0b';
          } else {
             reviewStatusEl.textContent = `已检查 ${checkedGroups} 个分组，内容完美 ✅`;
             reviewStatusEl.style.color = 'green';
             showToast('检查通过', 'success');
          }
      }
  }

  // 绑定：开始审查
  reviewBtn.addEventListener('click', performReview);

})();

