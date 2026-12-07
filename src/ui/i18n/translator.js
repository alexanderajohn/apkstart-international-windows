/* ApkStart International — MIT, derived from RoutineMiku/apkstart. */
(function(global) {
'use strict';
const codes = ['en','vi','zh-CN'];
function normalize(value) {
  const code = String(value || '').toLowerCase();
  if (code.startsWith('vi')) return 'vi';
  if (code.startsWith('zh')) return 'zh-CN';
  return 'en';
}
function t(value, code) {
  const raw = String(value == null ? '' : value);
  const match = raw.match(/^(\s*)([\s\S]*?)(\s*)$/);
  const source = match[2];
  const dict = global.ASI_CATALOGS[normalize(code)] || {};
  if (Object.prototype.hasOwnProperty.call(dict, source)) return match[1] + dict[source] + match[3];
  // Stable safety errors emitted by the runtime rather than UI catalog keys.
  const safetyErrors = {
    'Cannot verify failed Android startup ownership; close its window before retrying.': {en:'Cannot verify failed Android startup ownership; close its window before retrying.',vi:'Không xác minh được quyền sở hữu phiên Android lỗi. Hãy đóng cửa sổ Android trước khi thử lại.','zh-CN':'无法确认失败的 Android 启动实例归属。请关闭窗口后重试。'},
    'Android debugging authorization is pending. Close Android normally before retrying.': {en:'Android debugging authorization is pending. Close Android normally before retrying.',vi:'Android đang chờ cấp quyền gỡ lỗi. Hãy đóng Android đúng cách trước khi thử lại.','zh-CN':'Android 正等待调试授权。请正常关闭 Android 后重试。'},
    'Waiting for Android shutdown and AVD lock release…': {en:'Waiting for Android shutdown and AVD lock release…',vi:'Đang chờ Android tắt hoàn toàn và giải phóng khóa AVD…','zh-CN':'正在等待 Android 完全关闭并释放 AVD 锁…'},
    "Android first boot is unhealthy. Retrying one clean boot without deleting data…": {"en":"Android first boot is unhealthy. Retrying one clean boot without deleting data…","vi":"Lần khởi động đầu chưa ổn định. Đang khởi động lạnh lại một lần, không xóa dữ liệu…","zh-CN":"Android 首次启动异常，正在尝试一次冷启动，不删除数据…"},
    "Android recovery is trying a different graphics backend without deleting Profile data.": {"en":"Android recovery is trying a different graphics backend without deleting Profile data.","vi":"Đang thử backend đồ họa khác để phục hồi Android, không xóa dữ liệu Profile.","zh-CN":"Android 正尝试其他图形后端进行恢复，不删除配置文件数据。"},
    "Android did not close cleanly. Close its window and retry; Profile data was not reset.": {"en":"Android did not close cleanly. Close its window and retry; Profile data was not reset.","vi":"Android chưa đóng an toàn. Hãy đóng cửa sổ rồi thử lại; dữ liệu Profile không bị đặt lại.","zh-CN":"Android 未正常关闭。请关闭窗口后重试；配置文件数据未被重置。"},
    "Waiting for a stable Android system interface…": {"en":"Waiting for a stable Android system interface…","vi":"Đang chờ giao diện hệ thống Android ổn định…","zh-CN":"正在等待 Android 系统界面稳定…"},
    "Android System UI ANR observed; waiting for a healthy window.": {"en":"Android System UI is not responding; waiting for recovery.","vi":"Giao diện hệ thống Android không phản hồi; đang chờ phục hồi.","zh-CN":"Android 系统界面无响应；正在等待恢复。"},
    "Android System UI is not responding. Restart Android from Runtime Manager; installed app data has been retained.": {"en":"Android System UI is not responding. Restart Android from Runtime Manager; installed app data has been retained.","vi":"Giao diện hệ thống Android không phản hồi. Khởi động lại Android trong Trình quản lý runtime; dữ liệu ứng dụng đã cài vẫn được giữ nguyên.","zh-CN":"Android 系统界面无响应。请在运行时管理器中重启 Android；已保留应用数据。"},
    "Android app did not acquire input focus. Check the Android window and Runtime Manager.": {"en":"Android did not acquire input focus. Check the Android window and Runtime Manager.","vi":"Android chưa nhận được tiêu điểm nhập liệu. Hãy kiểm tra cửa sổ Android và Trình quản lý runtime.","zh-CN":"Android 未获得输入焦点。请检查 Android 窗口和运行时管理器。"},
    "未匹配到任何驱动，按默认参数启动": {"en":"No matching driver; starting with default settings.","vi":"Không có driver phù hợp; khởi động với cấu hình mặc định.","zh-CN":"未匹配到任何驱动，按默认参数启动"},
    "正在准备安卓运行时…": {"en":"Preparing Android runtime…","vi":"Đang chuẩn bị môi trường Android…","zh-CN":"正在准备安卓运行时…"},
    'AVD lock is held or stale. Close the owning emulator before starting this Profile.': {
      en: 'Android Profile is locked. Close Android Emulator and retry. If it is no longer visible, restart Windows; do not delete the Profile.',
      vi: 'Môi trường Android đang bị khóa. Hãy đóng Android Emulator rồi thử lại. Nếu không thấy tiến trình, khởi động lại Windows; không xóa Profile.',
      'zh-CN': 'Android 配置文件被锁定。请关闭模拟器后重试；若无法找到进程，请重启 Windows，不要删除配置文件。'
    },
    'Close the emulator that owns this AVD lock. Restart Windows if its process is no longer visible.': {
      en: 'Close the emulator holding the lock. If it is no longer visible, restart Windows. Do not delete the Profile.',
      vi: 'Đóng trình giả lập đang giữ khóa. Nếu không còn thấy tiến trình, hãy khởi động lại Windows. Không xóa Profile.',
      'zh-CN': '请关闭持有锁的模拟器。若无法找到进程，请重启 Windows，不要删除配置文件。'
    },
    'Another Android emulator is running. Close it before starting this Profile.': {
      en: 'Another Android emulator is running. Close it before starting this Profile.',
      vi: 'Một trình giả lập Android khác đang chạy. Hãy đóng trình giả lập đó trước khi khởi động Profile này.',
      'zh-CN': '另一个 Android 模拟器正在运行。请先关闭它，再启动此配置文件。'
    }
  };
  if (Object.prototype.hasOwnProperty.call(safetyErrors, source))
    return match[1] + safetyErrors[source][normalize(code)] + match[3];
  const hostBudget=source.match(/^Android host budget: (\d+) logical CPUs, (\d+) MB available RAM$/);
  if(hostBudget){
    const [,c,m]=hostBudget;
    const localized={
      en:source,
      vi:'Tài nguyên máy chủ: '+c+' luồng CPU, '+m+' MB RAM còn trống',
      'zh-CN':'主机资源：'+c+' 个逻辑 CPU，'+m+' MB 可用内存'
    };
    return match[1]+localized[normalize(code)]+match[3];
  }
  if (normalize(code) === 'zh-CN') return raw;
  const versionTime=source.match(/^(v[^\s·]+[ ]+·[ ]+)(刚刚|\d+\s*(?:分钟|小时|天)前)$/);
  if(versionTime)return match[1]+versionTime[1]+t(versionTime[2],code)+match[3];
  const time = source.match(/^(\d+)\s*(分钟|小时|天)前$/);
  if (time) {
    const n = Number(time[1]);
    const enUnit = {'分钟':'minute','小时':'hour','天':'day'}[time[2]];
    const viUnit = {'分钟':'phút','小时':'giờ','天':'ngày'}[time[2]];
    return match[1] + (normalize(code) === 'vi' ? n + ' ' + viUnit + ' trước' : n + ' ' + enUnit + (n === 1 ? '' : 's') + ' ago') + match[3];
  }
  const count = source.match(/^(\d+)\s*个应用$/);
  if (count) {
    const n = Number(count[1]);
    return match[1] + (normalize(code) === 'vi'
      ? n + ' ứng dụng'
      : n + (n === 1 ? ' app' : ' apps')) + match[3];
  }
  const notices = source.match(/^(\d+)\s*[项个]提示$/);
  if (notices) {
    const n = Number(notices[1]);
    return match[1] + (normalize(code) === 'vi'
      ? n + ' thông báo'
      : n + (n === 1 ? ' notice' : ' notices')) + match[3];
  }
  const serious=source.match(/^(\d+)\s*个严重$/);
  if(serious)return match[1]+(normalize(code)==='vi'?serious[1]+' lỗi nghiêm trọng':serious[1]+' serious issue'+(serious[1]==='1'?'':'s'))+match[3];
  const repairs = source.match(/^(\d+)\s*项待修复$/);
  if (repairs) {
    const n = Number(repairs[1]);
    return match[1] + (normalize(code) === 'vi'
      ? n + ' mục cần sửa'
      : n + (n === 1 ? ' item needs attention' : ' items need attention')) + match[3];
  }
  // Translate only known system status templates. Do not translate user-supplied
  // application names or use broad Chinese substring replacement.
  const lang=normalize(code);
  const components={'adb':{en:'ADB',vi:'ADB'},'adb 工具链':{en:'ADB tools',vi:'Công cụ ADB'},'引擎':{en:'Emulator',vi:'Emulator'},'Android 运行时':{en:'Android Emulator',vi:'Android Emulator'},'系统镜像':{en:'system image',vi:'ảnh hệ thống'}};
  function componentList(value){
    const parts=value.split('、');
    return parts.every(p=>components[p])?parts.map(p=>components[p][lang]).join(', '):null;
  }
  const missing=source.match(/^缺少 (.+?)(（硬件加速尚未检查）|（请检查硬件加速）)?$/);
  if(missing){
    const names=componentList(missing[1]);
    if(names!==null){
      const suffix=missing[2]==='（硬件加速尚未检查）'?(lang==='vi'?' (chưa kiểm tra tăng tốc phần cứng)':' (acceleration not checked)'):missing[2]?(lang==='vi'?' (kiểm tra tăng tốc phần cứng)':' (check acceleration)'):'';
      return match[1]+(lang==='vi'?'Còn thiếu: ':'Missing: ')+names+suffix+match[3];
    }
  }
  const setup=source.match(/^还差 (.+)；点下面「一键完成」，会在后台一次装好并自动开机$/);
  if(setup){
    const names=componentList(setup[1]);
    if(names!==null)return match[1]+(lang==='vi'?'Còn thiếu '+names+'. Chọn Thiết lập tự động nếu mục đích sử dụng SDK được phép.':'Missing '+names+'. Choose setup only for permitted SDK use.')+match[3];
  }
  function planText(value,code) {
    const parts=value.split(' / ');
    if(parts.length===2 && ['硬件加速','软件模拟'].includes(parts[1]))return parts[0]+' / '+t(parts[1],code);
    return t(value,code);
  }
  const rules = [
    [/^Android launch configuration: (\d+) vCPU, (\d+) MB RAM, (\d+x\d+), GPU (\w+)$/, {en:(c,m,d,g)=>'Android launch configuration: '+c+' vCPU, '+m+' MB RAM, '+d+', GPU '+g,vi:(c,m,d,g)=>'Cấu hình Android: '+c+' vCPU, '+m+' MB RAM, '+d+', GPU '+g}],
    [/^正在开机…\s*(\d+)s$/, {en:s=>'Booting Android… '+s+'s',vi:s=>'Đang khởi động Android… '+s+' giây'}],
    [/^等待 Android 启动…\s*(\d+)s$/, {en:s=>'Waiting for Android… '+s+'s',vi:s=>'Đang chờ Android… '+s+' giây'}],
    [/^Android 内核已启动，等待系统服务就绪…（(\d+)s）$/, {en:s=>'Android kernel started; waiting for system services… '+s+'s',vi:s=>'Kernel Android đã khởi động; đang chờ dịch vụ… '+s+' giây'}],
    [/^Android 已就绪（(\d+)s）$/, {en:s=>'Android ready ('+s+'s)',vi:s=>'Android sẵn sàng ('+s+' giây)'}],
    [/^启动运行时（第 (\d+)\/(\d+) 次：(.+)）…$/, {en:(n,m,p)=>'Starting Android (attempt '+n+'/'+m+': '+planText(p,'en')+')…',vi:(n,m,p)=>'Đang khởi động Android (lần '+n+'/'+m+': '+planText(p,'vi')+')…'}],
    [/^运行时就绪（(\d+)s，(.+)）$/, {en:(s,p)=>'Android ready ('+s+'s, '+planText(p,'en')+')',vi:(s,p)=>'Android sẵn sàng ('+s+' giây, '+planText(p,'vi')+')'}],
    [/^正在等待安卓虚拟机联网…\s*(\d+)s$/, {en:s=>'Waiting for Android network… '+s+'s',vi:s=>'Đang chờ mạng Android… '+s+' giây'}],
    [/^Waiting for Android debugging connection \((offline|no-device|not listed|unavailable)\)$/, {en:s=>'Waiting for Android debugging connection ('+s+')',vi:s=>'Đang chờ kết nối ADB ('+({'offline':'ngoại tuyến','no-device':'không có thiết bị','not listed':'chưa tìm thấy','unavailable':'không khả dụng'}[s])+')'}],
    [/^虚拟机网络(就绪|已恢复)（([^）]*)）$/, {en:(_,ip)=>'Android network ready'+(ip?' ('+ip+')':''),vi:(_,ip)=>'Mạng Android sẵn sàng'+(ip?' ('+ip+')':'')}],
    [/^快捷方式创建失败：(.+)$/, {en:()=> 'Shortcut creation failed. Export diagnostics for details.',vi:()=> 'Không tạo được lối tắt. Hãy xuất báo cáo chẩn đoán.'}],
    [/^显示适配跳过：(.+)$/, {en:()=> 'Display adjustment skipped. See diagnostics.',vi:()=> 'Đã bỏ qua điều chỉnh hiển thị. Xem chẩn đoán.'}],
    [/^自动重连 Wi-Fi 失败：(.+)$/, {en:()=> 'Wi-Fi reconnection failed. See diagnostics.',vi:()=> 'Kết nối lại Wi-Fi thất bại. Xem chẩn đoán.'}],
    [/^驱动加载失败（已忽略，按默认参数启动）：(.+)$/, {en:()=> 'Driver loading failed. Starting with default settings.',vi:()=> 'Không tải được driver. Khởi động với cấu hình mặc định.'}],
    [/^有 (\d+) 个驱动文件没加载成功（设置 → 驱动 里能看到原因）$/, {en:n=>n+' driver file(s) failed to load. Check Settings → Drivers.',vi:n=>n+' tệp driver không tải được. Kiểm tra Cài đặt → Driver.'}],
    [/^驱动把渲染后端固定为 (.+)$/, {en:v=>'Driver selects graphics backend '+v,vi:v=>'Driver chọn bộ dựng đồ họa '+v}],
    [/^应用启动后退出（第 (\d+) 次），正在自动重试…$/, {en:n=>'App exited (attempt '+n+'). Retrying…',vi:n=>'Ứng dụng đã thoát (lần '+n+'). Đang thử lại…'}],
    [/^创建 (\d+(?:\.\d+)?)GB 虚拟磁盘…$/, {en:n=>'Creating '+n+' GB virtual disk…',vi:n=>'Đang tạo đĩa ảo '+n+' GB…'}],
    [/^首次启动：正在展开系统镜像 (.+)（约 1 分钟，只需一次）$/, {en:n=>'Extracting system image '+n+' (one-time setup)…',vi:n=>'Đang giải nén ảnh hệ thống '+n+' (chỉ lần đầu)…'}],
    [/^运行时已退出（code=([^）]+)）$/, {en:v=>'Android runtime exited (code='+v+')',vi:v=>'Android Runtime đã thoát (mã='+v+')'}],

    [/^安装失败[:：](.+)$/, {en:v=>'Installation failed: '+v,vi:v=>'Cài đặt thất bại: '+v}],
    [/^启动失败[:：](.+)$/, {en:v=>'Startup failed: '+v,vi:v=>'Khởi động thất bại: '+v}],
    [/^(.+) 已安装，桌面快捷方式已创建$/, {en:v=>v+' installed; desktop shortcut created',vi:v=>'Đã cài '+v+'; đã tạo lối tắt trên desktop'}],
    [/^关闭当前应用（(.+)）$/, {en:v=>'Close current app ('+v+')',vi:v=>'Đóng ứng dụng hiện tại ('+v+')'}],
    [/^发现新版本 (.+)$/, {en:v=>'New version '+v,vi:v=>'Có phiên bản mới '+v}],
    [/^解压兼容镜像 (\d+)\/(\d+)$/, {en:(a,b)=>'Extracting system image '+a+'/'+b,vi:(a,b)=>'Đang giải nén ảnh hệ thống '+a+'/'+b}],
    [/^adb (.+) 就绪$/, {en:v=>'ADB '+v+' ready',vi:v=>'ADB '+v+' đã sẵn sàng'}],
    [/^运行时引擎 (.+) 就绪$/, {en:v=>'Emulator '+v+' ready',vi:v=>'Emulator '+v+' đã sẵn sàng'}],
    [/^已识别 (.+)（([^）]+)）$/, {en:(v,p)=>'Detected '+v+' ('+p+')',vi:(v,p)=>'Đã nhận diện '+v+' ('+p+')'}],
    [/^(.+) 安装完成$/, {en:v=>v+' installed',vi:v=>'Đã cài '+v}],

    [/^已就绪 · Android (.*)$/, {en:v=>'Ready · Android '+v,vi:v=>'Sẵn sàng · Android '+v}],
    [/^Android (.*?) 已就绪 · 应用窗口会按屏幕自动适配$/, {en:v=>'Android '+v+' ready',vi:v=>'Android '+v+' đã sẵn sàng'}],
    [/^运行时已就绪 · Android ([^·]+?)(?: · 独立窗口已启用)?$/, {en:v=>'Runtime ready · Android '+v,vi:v=>'Android sẵn sàng · '+v}],
    [/^网络正常(?: (.*))?$/, {en:v=>'Network connected'+(v?' '+v:''),vi:v=>'Đã kết nối mạng'+(v?' '+v:'')}],
    [/^状态检查失败：(.+)$/, {en:()=> 'Runtime status check failed. Export diagnostics.',vi:()=> 'Không kiểm tra được trạng thái Android. Hãy xuất chẩn đoán.'}],
    [/^「(.+)」所在盘仅剩 (\d+) MB，运行时与镜像可能撑爆硬盘。$/, {en:(v,n)=>'Low disk space: '+n+' MB available. Free space before setup.',vi:(v,n)=>'Ổ đĩa chỉ còn '+n+' MB. Giải phóng dung lượng trước khi thiết lập.'}],

    [/^正在打开\s+(.+)$/, {en: name => 'Opening ' + name + '…', vi: name => 'Đang mở ' + name + '…'}],
    [/^正在安装\s+(.+)$/, {en: name => 'Installing ' + name + '…', vi: name => 'Đang cài ' + name + '…'}],
    [/^(.+) 已安装$/, {en: name => name + ' installed', vi: name => 'Đã cài ' + name}],
    [/^(.+) 兼容性提示$/, {en: name => name + ': compatibility notice', vi: name => name + ': lưu ý tương thích'}],
  ];
  for (const [pattern, formats] of rules) {
    const parts = source.match(pattern);
    if (parts) {
      return match[1] + formats[normalize(code)](...parts.slice(1)) + match[3];
    }
  }
  return raw;
}
global.ASI_TRANSLATOR = {codes, normalize, t};
if (typeof module !== 'undefined' && module.exports) module.exports = global.ASI_TRANSLATOR;
})(typeof window !== 'undefined' ? window : {ASI_CATALOGS:{
  en: require('./en.json'), vi: require('./vi.json'), 'zh-CN':require('./zh-CN.json')
}});
