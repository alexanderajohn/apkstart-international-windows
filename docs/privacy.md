# ApkStart International — Privacy Policy / Chính sách quyền riêng tư / 隐私政策

Updated: 2026-12-01. Scope: Windows x64 v1.0.0-rc.1 Developer Preview and its documented behavior. This policy is specific to the independent fork at [alexanderajohn/apkstart-international-windows](https://github.com/alexanderajohn/apkstart-international-windows); it does not cover the upstream project's releases or an unpublished Store edition.

## English

### Local information and purpose

ApkStart International is designed to run Android applications locally. It has no project account or advertising service. The application is intended to keep settings, app catalogs, APK/icon caches, emulator data and snapshots, performance measurements, backup/recovery records and diagnostic reports on the user's computer. No project-operated telemetry, advertising or diagnostic upload service is provided by this preview. This is a source-based description, not an independent network-traffic audit.

For normal Windows Setup/Portable installations, the default data directory is `%APPDATA%\apkstart-international`. The default shared folder is `%USERPROFILE%\ApkStartInternationalShared`, synchronized with the guest's `/sdcard/ApkStartShared`. Runtime and shared locations can be configured; secondary Profiles separate persistent data. Files shared with Android may be accessible to apps with appropriate guest permissions. See [Android Profiles](ANDROID_PROFILES.md).

SmartCheck inspects selected APKs locally. Resource measurements are local and on demand. Diagnostic exports and boot-failure reports are local; identifiers and secrets are redacted on a best-effort basis only. Review reports before posting them. [Diagnostic privacy](PRIVACY_DIAGNOSTICS.md).

New backup exports use password-based encryption, and passwords are not intended to be logged or stored. Users control backup destinations; decrypted active data, restore staging and safety copies require separate protection. Archive sizes and timestamps may reveal information. See [Encrypted backup](ENCRYPTED_BACKUP.md).

### Network and third-party services

- First-time setup and runtime component retrieval may contact Google's Android SDK repositories. Automatic provisioning is enabled by default in the current source configuration; users can review the runtime and startup settings. Runtime acquisition also contains paths for other component providers, including QEMU and Android-x86 mirrors on SourceForge. Providers receive ordinary connection/request information such as IP address and HTTP metadata. Their own policies and licensing apply.
- Release metadata checks may run at startup and when requested manually. The RC1 source still references the maintainer's earlier `alexanderajohn/apkstart-international` repository for update/runtime metadata. Automatic executable replacement is disabled by the current update policy. The current public download channel is [GitHub Releases](https://github.com/alexanderajohn/apkstart-international-windows/releases). Do not infer that downloading an update is safe solely because metadata was retrieved.
- Android guest applications and Google components may access the network and process information independently, including app accounts, downloads, analytics or other data under their own policies. ApkStart does not control those services or guarantee that the guest is offline.
- GitHub, GitHub Pages, SourceForge and external links are operated by third parties; their privacy policies apply when users visit them, download software or submit feedback. The project's static website contains no project-added analytics scripts. Public issues/discussions are public; do not post passwords, personal paths, tokens, backups or confidential logs.

Relevant provider policies: [GitHub](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement), [Google](https://policies.google.com/privacy), [SourceForge](https://sourceforge.net/p/terms/privacy-policy/). Other third-party applications and download hosts may have their own policies.

### Control, retention and contact

Review the shared-folder, startup and automatic provisioning settings before use. Stop the runtime before changing storage or restoring data. Setup uninstall retains app data by default; removing the Portable program folder does not necessarily remove the data directory. Users manage local retention and independent backups. Do not delete Profile files or recovery copies without a verified backup. The preview has not completed physical Windows 10/11 validation.

The maintainer processes information users voluntarily send through GitHub to respond to issues; GitHub controls its own retention and access. For privacy questions contact the maintainer through [the project](https://github.com/alexanderajohn/apkstart-international-windows/issues), without posting sensitive information publicly. Updates to this policy will be dated and published in this repository.

## Tiếng Việt

Chính sách này áp dụng cho bản Developer Preview Windows x64 RC1 của ApkStart International, không phải bản gốc hoặc bản Microsoft Store chưa phát hành.

- Ứng dụng hướng tới xử lý cục bộ, không có hệ thống tài khoản hay dịch vụ quảng cáo riêng. Cài đặt, danh sách ứng dụng, cache APK/icon, dữ liệu AVD, snapshot, số đo hiệu năng, bản sao lưu và báo cáo được lưu trên máy. Chưa thực hiện kiểm toán lưu lượng mạng độc lập.
- Thư mục dữ liệu mặc định của Setup/Portable: `%APPDATA%\apkstart-international`; thư mục chia sẻ mặc định: `%USERPROFILE%\ApkStartInternationalShared`, đồng bộ với `/sdcard/ApkStartShared` trong Android. Vị trí có thể tùy chỉnh; ứng dụng Android có quyền phù hợp có thể đọc file chia sẻ.
- SmartCheck và đo hiệu năng xử lý cục bộ. Báo cáo chẩn đoán không tự tải lên; che bí mật chỉ ở mức cố gắng tốt nhất. Kiểm tra báo cáo trước khi gửi. Bản sao lưu mới được mã hóa bằng mật khẩu; dữ liệu đang chạy, staging khôi phục và bản sao an toàn vẫn cần bảo vệ. Không gửi mật khẩu hoặc backup cá nhân công khai.
- Thiết lập/tải runtime có thể truy cập kho Android SDK của Google và các nguồn thành phần khác (QEMU, Android-x86 qua SourceForge). Tự động triển khai được bật mặc định trong cấu hình mã nguồn hiện tại. Kiểm tra metadata phiên bản có thể chạy lúc khởi động và khi người dùng yêu cầu; RC1 còn tham chiếu repo cũ `alexanderajohn/apkstart-international`. Tự thay thế chương trình bị tắt. Nhà cung cấp có thể nhận IP và metadata HTTP thông thường.
- Ứng dụng Android và dịch vụ Google có thể truyền dữ liệu theo chính sách riêng. ApkStart không kiểm soát các dịch vụ này và không bảo đảm Android chạy ngoại tuyến. GitHub, Google, SourceForge và các trang bên ngoài áp dụng chính sách của họ khi truy cập hoặc tải file.
- Người dùng quản lý cài đặt khởi động, tự triển khai, thư mục chia sẻ và thời gian giữ dữ liệu. Gỡ Setup mặc định giữ dữ liệu ứng dụng; xóa thư mục Portable chưa chắc xóa thư mục dữ liệu. Luôn giữ bản sao độc lập trước khi xóa. Bản RC1 chưa hoàn tất kiểm thử máy thật.
- Liên hệ qua [GitHub Issues](https://github.com/alexanderajohn/apkstart-international-windows/issues); không công khai dữ liệu nhạy cảm. Chính sách nhà cung cấp: [GitHub](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement), [Google](https://policies.google.com/privacy), [SourceForge](https://sourceforge.net/p/terms/privacy-policy/).

## 简体中文

本政策适用于 ApkStart International 的 Windows x64 RC1 开发者预览版，不适用于上游项目或尚未发布的 Store 版本。

- 应用以本地处理为目标，无项目账户系统或广告服务。设置、应用目录、APK/图标缓存、AVD 数据、快照、性能测量、备份及诊断报告保存在用户电脑上。尚未进行独立网络流量审计。
- Setup/Portable 默认数据目录为 `%APPDATA%\apkstart-international`；默认共享目录为 `%USERPROFILE%\ApkStartInternationalShared`，与 Android 内 `/sdcard/ApkStartShared` 同步。位置可配置；具有相应权限的 Android 应用可能访问共享文件。
- SmartCheck 与性能测量在本地执行。诊断报告不自动上传，脱敏仅为尽力处理，请分享前检查。新备份使用密码加密；活动数据、恢复暂存区及安全副本仍需保护。不要公开密码或个人备份。
- 设置和组件下载可能访问 Google Android SDK 仓库以及 QEMU、SourceForge 上的 Android-x86 镜像等来源。目前源码配置默认启用自动部署。启动时及手动检查时可能查询版本元数据；RC1 仍引用旧仓库 `alexanderajohn/apkstart-international`，自动替换程序已禁用。服务提供商可能收到 IP 地址与普通 HTTP 元数据。
- Android 应用与 Google 组件可独立联网，遵循自身隐私政策。ApkStart 无法控制这些服务或保证离线运行。访问 GitHub、Google、SourceForge 及外部网站时适用各自政策。
- 用户可管理启动、自动部署、共享目录及数据保留。Setup 卸载默认保留应用数据，删除 Portable 程序目录不一定删除数据目录。删除前请保留独立备份。RC1 实体机验证尚未完成。
- 隐私问题请通过 [项目 GitHub Issues](https://github.com/alexanderajohn/apkstart-international-windows/issues) 联系维护者，不要公开敏感信息。服务政策：[GitHub](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement)、[Google](https://policies.google.com/privacy)、[SourceForge](https://sourceforge.net/p/terms/privacy-policy/)。
