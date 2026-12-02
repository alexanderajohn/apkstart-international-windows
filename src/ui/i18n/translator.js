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
  if (normalize(code) === 'zh-CN') return raw;
  const match = raw.match(/^(\s*)([\s\S]*?)(\s*)$/);
  const source = match[2];
  const dict = global.ASI_CATALOGS[normalize(code)] || {};
  if (Object.prototype.hasOwnProperty.call(dict, source)) return match[1] + dict[source] + match[3];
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
  const rules = [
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
