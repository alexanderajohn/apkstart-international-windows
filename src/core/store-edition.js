'use strict';
const path = require('node:path');
const FAMILY = 'ApkStartInternational.ApkStartInternational_d8dbpa8ww8fg2';
const STORE_URI = 'ms-windows-store://pdp/?productid=9P786RN6MRDX';
function localState(localAppData) {
  if (!localAppData || !path.isAbsolute(localAppData)) throw Error('Missing absolute LocalAppData path');
  return path.join(localAppData, 'Packages', FAMILY, 'LocalState');
}
function constrain(settings) {
  return {...settings, storeEdition:true, autoStart:false, autoDeploy:false,
    createShortcutOnInstall:false, createStartMenuShortcut:false,
    engine:{...settings.engine,prewarm:false}};
}
const messages={
 en:{download:['Cancel','Read Google SDK terms','Continue download','Download separate Android SDK components from Google?','Android Emulator, platform-tools and Android image are not included. Downloads may use several GB of storage and bandwidth. Read the SDK license and continue only if your use is permitted. No third-party hypervisor driver will be installed.'],uninstall:'Back up Android Profiles outside application data first. Uninstall in Windows Settings > Apps. Windows may remove Store data, including Android Profiles.',association:'Use the in-app APK picker in this Store preview. File associations are managed by Windows.',shortcuts:'Per-APK shortcuts are not supported in this Store preview.',update:'Updates are managed by Microsoft Store.',driver:'Enable Windows Hypervisor Platform manually in Windows Features and restart. The Store edition does not install AEHD or elevate.'},
 vi:{download:['Hủy','Đọc điều khoản Google SDK','Tiếp tục tải','Tải Android SDK riêng từ Google?','Gói Store không kèm Android Emulator, platform-tools hay ảnh Android. Tải xuống có thể dùng nhiều GB dung lượng và dữ liệu mạng. Đọc điều khoản SDK và chỉ tiếp tục nếu mục đích sử dụng được phép. Không cài trình điều khiển hypervisor bên thứ ba.'],uninstall:'Sao lưu Android Profile ra ngoài dữ liệu ứng dụng trước. Gỡ cài đặt trong Settings > Apps. Windows có thể xóa dữ liệu Store, gồm Android Profile.',association:'Bản Store Preview dùng trình chọn APK trong ứng dụng. Windows quản lý liên kết tệp.',shortcuts:'Bản Store Preview chưa hỗ trợ shortcut riêng cho APK.',update:'Microsoft Store quản lý cập nhật.',driver:'Bật Windows Hypervisor Platform thủ công trong Windows Features rồi khởi động lại. Bản Store không cài AEHD hay nâng quyền.'},
 'zh-CN':{download:['取消','阅读 Google SDK 条款','继续下载','从 Google 下载独立 Android SDK 组件？','商店包不含 Android Emulator、platform-tools 或 Android 镜像。下载可能占用数 GB 存储和网络流量。请先阅读 SDK 许可，仅在许可允许的情况下继续。不会安装第三方虚拟化驱动。'],uninstall:'卸载前请将 Android 配置文件备份到应用数据目录之外。请通过 Windows 设置 > 应用卸载。Windows 可能删除商店应用数据。',association:'此商店预览版请使用应用内 APK 选择器。文件关联由 Windows 管理。',shortcuts:'此商店预览版不支持每个 APK 的快捷方式。',update:'更新由 Microsoft Store 管理。',driver:'请在 Windows 功能中手动启用 Windows 虚拟机监控程序平台并重启。商店版不会安装 AEHD 或提升权限。'}
};
function message(locale,topic){return (messages[locale]||messages.en)[topic] || messages.en[topic];}
// Runtime licensing is unresolved. No user setting, env var or command-line flag can enable in-app acquisition in the Store package.
// Revisit in a separately reviewed source change only with component-specific authorization.
const runtimeAcquisitionApproved = false;
const privacyUrl='https://github.com/alexanderajohn/apkstart-international-windows/blob/store-msix-preview/docs/STORE_PRIVACY.md';
const runtimeGuideUrl='https://github.com/alexanderajohn/apkstart-international-windows/blob/store-msix-preview/docs/STORE_RUNTIME_SETUP.md';
const runtimeNotice={
 en:'In-app Android SDK downloads are disabled pending license review. For Android application development and testing, obtain the SDK independently through official Google tools under its license, then select its existing SDK directory in Settings. This is not a general-purpose consumer-runtime license.',
 vi:'Tạm khóa tải Android SDK trong ứng dụng vì chưa xác minh quyền sử dụng. Để phát triển và kiểm thử ứng dụng Android, hãy cài SDK riêng bằng công cụ Google chính thức theo giấy phép, rồi chọn thư mục SDK có sẵn trong Cài đặt. Đây không phải giấy phép sử dụng Android đa mục đích.',
 'zh-CN':'许可审核期间，商店版暂停内置 Android SDK 下载。仅用于 Android 应用开发及测试时，请按 Google 许可使用官方工具独立安装 SDK，然后在设置中选择现有 SDK 目录。此方式不授予通用消费用途许可。'
};
function acquisitionNotice(locale){return runtimeNotice[locale]||runtimeNotice.en;}
function assertAcquisition(storeBuild,locale){if(storeBuild&&!runtimeAcquisitionApproved)throw Error(acquisitionNotice(locale));}
module.exports={FAMILY,STORE_URI,localState,constrain,message,runtimeAcquisitionApproved,privacyUrl,runtimeGuideUrl,acquisitionNotice,assertAcquisition};
