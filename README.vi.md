# ApkStart International — Chạy ứng dụng Android trên Windows

**[Website ApkStart International (Tiếng Việt)](https://alexanderajohn.github.io/apkstart-international-windows/vi/)** · [Hướng dẫn cài đặt](https://alexanderajohn.github.io/apkstart-international-windows/vi/huong-dan/)

[English](README.md) · [Tiếng Việt](README.vi.md) · [简体中文安装指南](docs/preview/TESTING.zh-CN.md)

**Đây là dự án mã nguồn mở fork độc lập, không phải bản phát hành chính thức của [RoutineMiku/ApkStart](https://github.com/RoutineMiku/apkstart).**

ApkStart International hướng tới trải nghiệm mở tệp APK từ Windows File Explorer và chạy ứng dụng Android trong cửa sổ riêng, cùng giao diện tiếng Anh, tiếng Việt và tiếng Trung giản thể. Phần mềm sử dụng Android Emulator và ảnh hệ thống của Google, không chạy APK trực tiếp như chương trình Windows gốc.

Bản Developer Preview phù hợp để tìm hiểu giải pháp chạy APK trên Windows, quản lý môi trường Android riêng hoặc thử một lựa chọn khác sau WSA. Đây không phải giải pháp thay thế WSA tương đương hoàn toàn; kiểm thử Windows 10/11 trên máy thật vẫn đang chờ.

**[Hướng dẫn cài đặt](docs/preview/TESTING.vi.md)** · **[Câu hỏi thường gặp (English)](docs/preview/FAQ.en.md)** · **[Hỏi đáp và góp ý](https://github.com/alexanderajohn/apkstart-international-windows/discussions)**

## Dùng thử trên Windows

**[Tải Setup (.exe)](https://github.com/alexanderajohn/apkstart-international-windows/releases/download/v1.0.0-rc.1/ApkStart-International-1.0.0-rc.1-Setup.exe)** · **[Tải Portable (.zip)](https://github.com/alexanderajohn/apkstart-international-windows/releases/download/v1.0.0-rc.1/ApkStart-International-1.0.0-rc.1-Windows-x64-Portable.zip)** · [Trang Release](https://github.com/alexanderajohn/apkstart-international-windows/releases/tag/v1.0.0-rc.1) · [Mã SHA-256](https://github.com/alexanderajohn/apkstart-international-windows/releases/download/v1.0.0-rc.1/SHA256SUMS.txt)

**Developer Preview `1.0.0-rc.1` cho Windows x64.** Các gói chưa ký số. Trình thiết lập tải Android Emulator và ảnh hệ thống riêng từ Google. Kiểm thử trên máy thật Windows 10/11 và toàn bộ quy trình Android vẫn đang chờ.

[Hướng dẫn tiếng Việt](docs/preview/TESTING.vi.md) · [English](docs/preview/TESTING.en.md) · [简体中文](docs/preview/TESTING.zh-CN.md) · [Báo lỗi](https://github.com/alexanderajohn/apkstart-international-windows/issues/new?template=bug-report.yml)

**[Code signing policy](docs/CODE_SIGNING_POLICY.md)** · [Chính sách quyền riêng tư](docs/privacy.md) · [Xác minh nguồn gốc bản build](docs/BUILD_PROVENANCE.md). Đã gửi hồ sơ SignPath; chưa được cấp chữ ký số. RC1 hiện vẫn chưa ký.

## Góp ý và kiểm thử thực tế

Hãy dùng Profile thử nghiệm mới và APK đáng tin cậy. Nếu đã thử trên Windows 10/11, anh/chị có thể chia sẻ phiên bản Windows, cấu hình máy, thao tác và kết quả tại [GitHub Discussions](https://github.com/alexanderajohn/apkstart-international-windows/discussions), hoặc [báo lỗi](https://github.com/alexanderajohn/apkstart-international-windows/issues/new?template=bug-report.yml) nếu có bước tái hiện rõ ràng. Không gửi mật khẩu, token hoặc dữ liệu cá nhân trong log.

## Demo trên Windows

![GIF mở APK mẫu qua liên kết tệp Windows và xem hộp thoại xác nhận của ApkStart](docs/images/windows-apk-approval.gif)

GIF ghi lại bản Portable RC1 trên Windows Server 2025. Hộp thoại hiển thị tên gói và Profile trước khi người thử bấm **Cancel**. [Lượt ghi hình trên Windows CI](https://github.com/alexanderajohn/apkstart-international-windows/actions/runs/46588633578)

![Ảnh giao diện RC1 với Android Profiles, kiểm tra runtime và trung tâm sao lưu](docs/images/windows-rc1.png)

## SmartCheck trước khi cài

Chọn hoặc kéo APK vào giao diện để xem yêu cầu Android, kiến trúc CPU, quyền và SHA-256. Với bộ APKS/XAPK được hỗ trợ, SmartCheck đọc cả APK cơ sở lẫn các APK thành phần. Dấu hiệu chữ ký trong bản xem trước chưa xác nhận danh tính nhà phát triển. Khi mở APK từ Explorer hoặc dòng lệnh, hộp thoại Windows yêu cầu xác nhận trước khi cài vào Profile đã chọn.

## Auto-Repair 2.0 — chẩn đoán và sửa lỗi an toàn

Vào **Cài đặt → Môi trường Android → Auto-Repair 2.0 → Kiểm tra lỗi**. Công cụ nhận diện lỗi GPU, ảo hóa, ADB, Quick Boot, ổ đĩa và thành phần còn thiếu; hiển thị gợi ý tiếng Việt/Anh/Trung. Quét chẩn đoán chỉ đọc; muốn sửa thì người dùng phải xác nhận. Chỉ thay đổi chế độ GPU software, Quick Boot cho lần chạy sau hoặc kết nối lại ADB trên cổng riêng 5044 khi máy ảo đang chạy. Không tự xóa dữ liệu ứng dụng, snapshot, cài driver hay đổi cấu hình Windows.

## Smart Performance Engine — đo hiệu năng và tối ưu theo APK

Vào **Settings → Performance & Resource Usage → Smart Performance Engine → Bắt đầu đo**. Màn hình đo CPU/RAM Windows, CPU/RAM tiến trình emulator khi có, chế độ render GPU và ước lượng FPS bằng Android `dumpsys gfxinfo` khi APK đang chạy. Không có số liệu sẽ báo N/A, không bịa FPS/GPU. Máy ảo Android dùng chung tài nguyên; số đo emulator **không phải CPU/RAM riêng của từng APK**. Chọn cấu hình cho mỗi APK (`inherit/save/balanced/smooth`) để áp dụng mức ưu tiên tiến trình ở **lần mở APK kế tiếp**, không đổi RAM/số nhân VM, không tự chỉnh cấu hình. Dữ liệu đo chỉ dùng trong phiên hiện tại và không được gửi ra máy chủ.

## Android Profiles — môi trường Android độc lập

Trên màn hình chính có thanh **Android Profiles** để tạo môi trường như Công việc / Giải trí / Thử nghiệm. Mỗi profile phụ có danh sách APK, cache, AVD, ứng dụng và dữ liệu Android riêng. Profile **Mặc định** giữ nguyên vị trí dữ liệu cũ, không di chuyển hay xóa gì. Thành phần Android Emulator và ảnh hệ thống được dùng chung để tiết kiệm dung lượng.

Dừng Android và đóng các cửa sổ ứng dụng trước khi chuyển Profile. ApkStart kiểm tra máy ảo còn chạy và khởi động lại sau khi chuyển. Shortcut mới ghi cả tên gói lẫn mã Profile. Mỗi Profile có cấu hình thư mục chia sẻ riêng. [Hướng dẫn Android Profiles](docs/ANDROID_PROFILES.md)

## Sao lưu và khôi phục Android

Dừng Android rồi mở **Backup & Restore Center** để sao lưu Profile đang chọn. Khi chuyển sang máy khác, tạo một Profile phụ có cấu hình AVD tương thích và dùng chức năng nhập bản sao lưu mã hóa. Việc chuyển giữa hai máy Windows thật vẫn đang chờ kiểm chứng. [Hướng dẫn chuyển Profile](docs/PORTABLE_MIGRATION.md)

## Encrypted Backup & Recovery — sao lưu mã hóa bằng mật khẩu

Bản sao lưu mới được mã hóa mặc định bằng **AES-256-GCM**, khóa dẫn xuất bằng **scrypt** với salt ngẫu nhiên. Mỗi file có nonce riêng; danh sách tệp, tên ứng dụng và mã băm nằm trong manifest đã mã hóa. Dữ liệu **không tải lên server**, mật khẩu **không lưu vào cài đặt**. Backup vẫn là **thư mục** chứa các tệp mã hóa, không phải ZIP.

Khi tạo backup, anh nhập mật khẩu và xác nhận. Khi kiểm tra hoặc khôi phục, nhập lại mật khẩu. Nếu sai mật khẩu hoặc dữ liệu bị sửa, chương trình từ chối khôi phục trước khi ghi đè. Khôi phục còn yêu cầu gõ `RESTORE` và đồng ý ở hộp thoại hệ điều hành; bản dữ liệu cũ được giữ dưới dạng `.before-restore`. Backup cũ chưa mã hóa vẫn có thể kiểm tra và khôi phục nhưng được cảnh báo riêng. **Quên mật khẩu là không thể giải mã lại backup.** Thử với Android Emulator thật trước khi dùng cho dữ liệu quan trọng.
