# ApkStart International — Microsoft Store privacy policy
# Chính sách quyền riêng tư bản Microsoft Store / Microsoft Store 版隐私政策

Updated / Cập nhật / 更新: 2026-12-02. Scope: unpublished Store release-readiness branch, Windows x64. This policy is not the policy of Google, Microsoft, the upstream project, or the existing RC1 Setup/Portable release. For those RC1 builds, see [RC1 privacy policy](privacy.md).

## English

### Information, purpose and storage
ApkStart International is a local Android application development/test launcher. It does not require a project account, and this edition does not provide a project-operated advertising or telemetry upload service. The application accesses user-selected APK files, app names, package identifiers, icons, local paths, settings, hardware/OS information, Android Profile data (including guest files and snapshots), performance measurements, backup metadata and diagnostic logs for its stated functionality. These may contain personal information. Settings, caches, logs and profile files are normally stored in %LOCALAPPDATA%\Packages\ApkStartInternational.ApkStartInternational_d8dbpa8ww8fg2\LocalState\data; the default shared folder is in LocalState\shared. User-selected SDK, AVD, shared and backup paths may be outside the package data directory.

The app may synchronize files with /sdcard/ApkStartShared in Android. Apps with relevant guest permissions may read those files. Use only files you intend to share. Android applications and Google services are independent software; they can process accounts, identifiers, network traffic and other data under their own policies. ApkStart cannot guarantee guest privacy, safety or offline operation.

### Network, third parties and control
The Store package excludes Google SDK binaries and images. In-app SDK acquisition is disabled pending licensing review. For permitted Android application development/test use, users obtain the SDK separately with official tools and choose an existing installation; those providers receive ordinary connection information (for example IP addresses and request metadata). Microsoft Store manages application installation and updates. Opening documentation, support or external links may contact GitHub, Google, Microsoft and other linked providers. No automatic report upload is implemented by this project. This is a source-based description, not a completed independent network audit.

SmartCheck inspects local APK metadata and requested permissions; it does not certify app safety. Password-based encrypted backup exports use authenticated encryption, but active guest data, decrypted restore staging, log files and safety copies are not necessarily encrypted. Diagnostic redaction is best-effort. Review reports before sharing. Public issue trackers must not contain secrets, personal APKs, backups or identifying logs.

Users control selected files, folders, Profiles, diagnostic exports and backup destinations; they can inspect/export their local data, choose not to share files, remove shared files, and stop the runtime. The Store edition does not automatically add startup registration or install third-party hypervisor drivers. Before removing the app, export verified encrypted backups outside its package data folder. Windows uninstall may remove package-managed data; external SDKs, manually selected folders and exports may remain. Manage these separately using the appropriate tools. No project-operated account database or fixed remote retention period applies to local files.

For questions or requests regarding voluntarily submitted support information, contact the maintainer via [GitHub Issues](https://github.com/alexanderajohn/apkstart-international-windows/issues) without disclosing private information publicly. GitHub controls its own data retention. Provider policies: [Microsoft](https://privacy.microsoft.com/privacystatement), [Google](https://policies.google.com/privacy), [GitHub](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement). This policy will be revised if the Store runtime acquisition model changes.

## Tiếng Việt

### Dữ liệu, mục đích và nơi lưu
ApkStart International là công cụ chạy thử và phát triển ứng dụng Android cục bộ. Không cần tài khoản riêng của dự án; phiên bản này không cung cấp dịch vụ quảng cáo hay tự tải telemetry lên máy chủ của dự án. Ứng dụng truy cập APK do người dùng chọn, tên và mã gói ứng dụng, biểu tượng, đường dẫn, cài đặt, thông tin phần cứng/hệ điều hành, dữ liệu Android Profile (tệp và snapshot), thông số hiệu năng, metadata sao lưu và nhật ký chẩn đoán để phục vụ chức năng đã mô tả. Các dữ liệu này có thể chứa thông tin cá nhân. Thư mục mặc định là %LOCALAPPDATA%\Packages\ApkStartInternational.ApkStartInternational_d8dbpa8ww8fg2\LocalState\data; thư mục chia sẻ mặc định nằm tại LocalState\shared. SDK, AVD, thư mục chia sẻ và đích sao lưu do người dùng chọn có thể nằm ngoài vùng dữ liệu gói.

Ứng dụng có thể đồng bộ tệp với /sdcard/ApkStartShared trong Android. Ứng dụng Android có quyền tương ứng có thể đọc tệp chia sẻ. Chỉ chia sẻ tệp mà bạn thực sự muốn chia sẻ. Ứng dụng Android và dịch vụ Google hoạt động độc lập, có thể xử lý tài khoản, định danh, lưu lượng mạng và dữ liệu khác theo chính sách riêng. ApkStart không đảm bảo quyền riêng tư, an toàn hoặc chế độ ngoại tuyến của chúng.

### Kết nối mạng, bên thứ ba và quyền kiểm soát
Gói Store không kèm SDK hoặc ảnh Android của Google. Tạm khóa tải SDK trong ứng dụng vì chưa xác minh quyền sử dụng. Với mục đích phát triển và kiểm thử ứng dụng Android được giấy phép cho phép, người dùng tự lấy SDK bằng công cụ chính thức và chọn thư mục đã cài. Nhà cung cấp có thể nhận IP và metadata kết nối thông thường. Microsoft Store quản lý cài đặt/cập nhật; mở tài liệu, hỗ trợ hoặc liên kết ngoài có thể truy cập Microsoft, Google, GitHub và các nhà cung cấp tương ứng. Dự án không tự tải báo cáo chẩn đoán lên. Đây là mô tả dựa trên mã nguồn, chưa phải kiểm toán lưu lượng độc lập.

SmartCheck phân tích metadata/quyền APK cục bộ, không chứng nhận ứng dụng an toàn. Bản sao lưu mã hóa bằng mật khẩu dùng mã hóa xác thực; dữ liệu đang chạy, staging giải mã khi khôi phục, nhật ký và bản sao an toàn không nhất thiết được mã hóa. Che thông tin nhạy cảm trong báo cáo chỉ ở mức cố gắng tốt nhất. Kiểm tra báo cáo trước khi chia sẻ; không đăng bí mật, APK cá nhân, bản sao lưu hay nhật ký định danh công khai.

Người dùng kiểm soát tệp, thư mục, Profile, bản xuất chẩn đoán và đích sao lưu; có thể xem/xuất dữ liệu, không chia sẻ hoặc bỏ chia sẻ tệp, và dừng runtime. Bản Store không tự đăng ký khởi động cùng Windows hay cài driver hypervisor bên thứ ba. Trước khi gỡ, xuất bản sao lưu mã hóa đã kiểm tra ra ngoài thư mục dữ liệu gói. Windows có thể xóa dữ liệu thuộc gói; SDK cài riêng, thư mục tùy chọn và bản xuất bên ngoài có thể còn lại. Quản lý chúng riêng bằng công cụ phù hợp. Dữ liệu cục bộ không thuộc cơ sở tài khoản riêng hoặc kỳ lưu giữ từ xa cố định của dự án.

Liên hệ về quyền riêng tư hoặc dữ liệu tự nguyện gửi khi hỗ trợ qua [GitHub Issues](https://github.com/alexanderajohn/apkstart-international-windows/issues); không công khai thông tin riêng tư. GitHub có chính sách lưu giữ riêng. Chính sách bên thứ ba: [Microsoft](https://privacy.microsoft.com/privacystatement), [Google](https://policies.google.com/privacy), [GitHub](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement). Chính sách sẽ được cập nhật nếu mô hình tải runtime thay đổi.

## 简体中文

### 信息、用途与存储
ApkStart International 是本地 Android 应用开发和测试启动工具。无需项目账户，本版本不提供项目运营的广告或遥测上传服务。为实现其功能，应用会访问用户选择的 APK、应用名称、包名、图标、路径、设置、硬件和系统信息、Android 配置文件数据（包括文件和快照）、性能测量、备份元数据及诊断日志，这些信息可能包含个人信息。默认数据路径为 %LOCALAPPDATA%\Packages\ApkStartInternational.ApkStartInternational_d8dbpa8ww8fg2\LocalState\data，默认共享文件夹位于 LocalState\shared。用户选择的 SDK、AVD、共享和备份位置可能在应用数据目录之外。

应用可与 Android 中的 /sdcard/ApkStartShared 同步文件。具备相应权限的 Android 应用可能读取共享文件。仅共享您愿意共享的文件。Android 应用和 Google 服务是独立软件，可能根据自身政策处理账户、标识符、网络流量及其他信息。ApkStart 无法保证这些软件的隐私、安全或离线行为。

### 网络、第三方与控制
商店包不包含 Google SDK 二进制文件或系统镜像。许可审核期间，暂停应用内 SDK 下载。对于许可允许的 Android 应用开发和测试用途，用户通过官方工具独立取得 SDK，并选择已有安装目录。服务提供商可能收到 IP 地址及普通请求元数据。Microsoft Store 管理应用安装与更新。打开文档、支持页面或外部链接可能访问 Microsoft、Google、GitHub 等服务。本项目未实现自动诊断报告上传。此说明基于源码，不代表已完成独立网络流量审计。

SmartCheck 在本地检查 APK 元数据及权限，不提供安全认证。密码加密备份使用认证加密；运行中的数据、解密恢复暂存、日志及安全副本不一定加密。诊断报告仅尽力脱敏，请在分享前检查。请勿公开秘密、个人 APK、备份或可识别个人身份的日志。

用户可控制选择的文件、目录、配置文件、诊断导出及备份目标，可查看或导出本地数据、选择不共享或删除共享文件，并停止运行时。商店版不会自动注册开机启动或安装第三方虚拟化驱动。卸载前，请将已验证的加密备份导出到应用数据目录以外。Windows 卸载可能删除应用包管理的数据；独立安装的 SDK、外部目录和导出文件可能保留，请使用相应工具单独管理。本地数据不属于项目运营的账户数据库或固定远程保留期限。

如有隐私或自愿提交支持资料相关问题，请通过 [GitHub Issues](https://github.com/alexanderajohn/apkstart-international-windows/issues) 联系维护者，不要公开私人信息。GitHub 有自身数据保留政策。第三方政策：[Microsoft](https://privacy.microsoft.com/privacystatement)、[Google](https://policies.google.com/privacy)、[GitHub](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement)。运行时获取模式变更时，本政策将更新。
