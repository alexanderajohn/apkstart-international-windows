# Store runtime setup — developer testing only; publication blocked

The Store preview does not include or acquire Google SDK components in-app while licensing is unresolved. A separate installation does not expand the SDK license. Do not use this guide as permission for general-purpose Android consumption.

For permitted Android app development/testing, read the [Google SDK terms](https://developer.android.com/studio/terms), install [official Android Studio / SDK tools](https://developer.android.com/studio) and independently select Android Emulator, Android SDK Platform-Tools and the currently supported Android 14 Google Play x86_64 system image in SDK Manager if your license permits. Enable Microsoft's Windows Hypervisor Platform manually. In ApkStart's settings, browse to that existing SDK folder and restart the launcher. Do not point it at a valuable or irreplaceable SDK or AVD; use an isolated development SDK and a new Android Profile. Windows 10/11 physical-device and clean-machine validation remain required.

## Tiếng Việt
Bản Store tạm khóa tải SDK trong ứng dụng. Chỉ với mục đích phát triển/kiểm thử ứng dụng Android được phép, đọc điều khoản Google, cài SDK chính thức riêng, chọn Emulator, Platform-Tools và ảnh Android 14 Google Play x86_64 nếu giấy phép cho phép. Bật WHPX thủ công. Chọn thư mục SDK đã cài trong Cài đặt rồi khởi động lại. Dùng SDK phát triển riêng và Profile mới, không dùng dữ liệu quan trọng. Cài riêng không có nghĩa là được phép sử dụng SDK đa mục đích.

## 简体中文
许可审核期间暂停商店版内置 SDK 下载。仅限许可允许的 Android 应用开发和测试，请阅读 Google 条款，独立安装官方 SDK 工具及允许使用的 Android Emulator、Platform-Tools 和 Android 14 Google Play x86_64 镜像。手动启用 WHPX，在设置中选择已有 SDK 目录并重启。请使用独立开发环境和新配置文件，不要使用重要数据。独立安装不扩大 SDK 许可范围。
