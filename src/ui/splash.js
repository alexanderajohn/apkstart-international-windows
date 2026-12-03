'use strict';
const api = window.apkstartSplash;
const $ = id => document.getElementById(id);
const copy = {
  en: {
    tagline: 'Android apps on Windows', preparing: 'Preparing Android…',
    downloadTitle: 'First run · Preparing Android',
    download: ['Download Android runtime components','Download the Android system image','Prepare acceleration and networking','Open APKs and app shortcuts after setup'],
    localTitle: 'First run · Preparing bundled components',
    local: ['Runtime components are included','Extract the system image locally','Prepare acceleration and networking','Open APKs and app shortcuts after setup']
  },
  vi: {
    tagline: 'Chạy ứng dụng Android trên Windows', preparing: 'Đang chuẩn bị Android…',
    downloadTitle: 'Lần đầu sử dụng · Đang thiết lập Android',
    download: ['Tải các thành phần Android Runtime','Tải ảnh hệ thống Android','Thiết lập tăng tốc phần cứng và mạng','Mở APK và lối tắt ứng dụng sau khi thiết lập'],
    localTitle: 'Lần đầu sử dụng · Đang chuẩn bị thành phần có sẵn',
    local: ['Gói cài đặt đã có các thành phần Runtime','Giải nén ảnh hệ thống trên máy','Thiết lập tăng tốc phần cứng và mạng','Mở APK và lối tắt ứng dụng sau khi thiết lập']
  },
  'zh-CN': {
    tagline: 'Windows 上的安卓应用运行器', preparing: '正在准备 Android…',
    downloadTitle: '首次使用 · 正在配置 Android',
    download: ['下载 Android 运行时组件','下载 Android 系统镜像','配置硬件加速与网络','完成后打开 APK 或应用快捷方式'],
    localTitle: '首次启动 · 正在准备内置组件',
    local: ['运行时组件已随安装包内置','在本地展开系统镜像','配置硬件加速与网络','完成后打开 APK 或应用快捷方式']
  }
};
let locale = 'en', firstRun = false, bundled = false, hasProgress = false;
function renderLanguage(value) {
  const next = String(value || '').toLowerCase();
  locale = next.startsWith('vi') ? 'vi' : next.startsWith('zh') ? 'zh-CN' : 'en';
  const c = copy[locale];
  document.documentElement.lang = locale;
  $('tagline').textContent = c.tagline;
  if (!hasProgress) $('status').textContent = c.preparing;
  $('firstRun').hidden = !firstRun;
  $('firstRunTitle').textContent = bundled ? c.localTitle : c.downloadTitle;
  const list = $('firstRunList');
  list.textContent = '';
  for (const item of bundled ? c.local : c.download) {
    const li = document.createElement('li');
    li.textContent = item;
    list.appendChild(li);
  }
}
renderLanguage(new URLSearchParams(window.location.search).get('locale'));
Promise.resolve(api?.version?.()).then(v => { $('ver').textContent = v || ''; }).catch(() => {});
Promise.all([
  Promise.resolve(api?.isFirstRun?.()).catch(() => false),
  Promise.resolve(api?.bundled?.()).catch(() => false)
]).then(([first, included]) => {
  firstRun = !!first;
  bundled = !!included;
  renderLanguage(locale);
}).catch(() => {});
api?.onProgress?.(p => {
  if (!p) return;
  if (p.locale && p.locale !== locale) renderLanguage(p.locale);
  if (p.percent != null && $('progressBar')) {
    $('progressBar').style.width = Math.min(100, Math.max(0, p.percent)) + '%';
  }
  if (p.message) {
    hasProgress = true;
    $('status').textContent = p.message;
  }
});
api?.onDone?.(() => {
  $('splash').classList.add('out');
  setTimeout(() => api?.close?.(), 520);
});
