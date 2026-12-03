'use strict';
/* 应用窗口标题栏：只有 旋转 / 最小化 / 最大化 / 关闭，其余设置都在 ApkStart 主界面 */
const api = window.apkstart;
const $ = (id) => document.getElementById(id);

const btn = {
  rotate: $('btnRotate'),
  min: $('btnMin'),
  max: $('btnMax'),
  close: $('btnClose'),
};

btn.rotate.addEventListener('click', () => api.shell.rotate());
btn.min.addEventListener('click', () => api.shell.minimize());
btn.max.addEventListener('click', () => api.shell.maximize());
btn.close.addEventListener('click', () => api.shell.close());

// 标题栏上右键不要弹出 Chromium 的网页菜单；画面区域的右键已由主进程
// 拦下并映射成「安卓返回」，这里补掉外壳这一圈。
window.addEventListener('contextmenu', (e) => e.preventDefault());

// Ctrl+R 旋转，F11 最大化（和 Windows 习惯一致）
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey && (e.key === 'r' || e.key === 'R')) { e.preventDefault(); api.shell.rotate(); }
  else if (e.key === 'F11') { e.preventDefault(); api.shell.maximize(); }
  else if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); api.shell.back(); }
  else if (e.altKey && e.key === 'ArrowRight') { e.preventDefault(); api.shell.forward(); }
  else {
    // 其余按键转发给主进程的按键映射引擎（游戏手柄/键盘→触屏）
    api.shell.keyEvent(e.key).catch(() => {});
  }
});

let bootTimer=null;
function applyState(s) {
  if (!s) return;
  const language = window.ASI_TRANSLATOR.normalize(s.locale);
  const t = value => window.ASI_TRANSLATOR.t(value,language);
  document.documentElement.lang = language;
  const labels = {rotate:'横屏 / 竖屏（Ctrl+R）',min:'最小化',max:s.maximized?'还原窗口':'最大化',close:'关闭'};
  for (const [id, label] of Object.entries(labels)) {
    btn[id].title = t(label);
    btn[id].setAttribute('aria-label', t(label));
  }
  $('appName').textContent = s.label || t('应用');
  $('bootName').textContent = s.label || '';
  const icon = s.iconUrl || '';
  if (icon) {
    $('appIcon').src = icon;
    $('bootIcon').src = icon;
  }
  $('bootTip').textContent = t(s.tip || '');
  const boot = $('boot');
  if(bootTimer){clearTimeout(bootTimer);bootTimer=null;}
  if (s.ready) {
    if (boot) {
      boot.classList.add('out');
      bootTimer=setTimeout(() => { boot.style.display = 'none'; bootTimer=null; }, 420);
    }
    document.body.style.background = '#0b0c0e';
  } else if(boot) {
    boot.style.display='';
    boot.classList.remove('out');
  }
}

api.shell.onState(applyState);
api.shell.state().then(applyState).catch(() => {});
