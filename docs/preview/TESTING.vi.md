# Dùng thử ApkStart International trên Windows

**Developer Preview 1.0.0-rc.1 · Windows x64 · chưa ký số**

[English](TESTING.en.md) · [Tiếng Việt](TESTING.vi.md) · [简体中文](TESTING.zh-CN.md)

## Tải và cài đặt

1. Chọn [Setup](https://github.com/alexanderajohn/apkstart-international-windows/releases/download/v1.0.0-rc.1/ApkStart-International-1.0.0-rc.1-Setup.exe) hoặc [Portable](https://github.com/alexanderajohn/apkstart-international-windows/releases/download/v1.0.0-rc.1/ApkStart-International-1.0.0-rc.1-Windows-x64-Portable.zip) trên [trang Release công khai](https://github.com/alexanderajohn/apkstart-international-windows/releases/tag/v1.0.0-rc.1).
2. Trong PowerShell, chạy `Get-FileHash -Algorithm SHA256 -LiteralPath .\<tên-file-đã-tải>` với tên file thực tế và đối chiếu kết quả với [SHA256SUMS.txt](https://github.com/alexanderajohn/apkstart-international-windows/releases/download/v1.0.0-rc.1/SHA256SUMS.txt).
3. Với **Setup**, mở tệp `*-Setup.exe` đã đối chiếu và làm theo trình cài đặt. Nếu máy chỉ cho chạy phần mềm đã ký, hỏi quản trị viên về các bản được phép dùng.
4. Với **Portable**, giải nén toàn bộ ZIP vào một thư mục, rồi mở `ApkStart International.exe` trong thư mục đó.
5. Tạo Profile mới để thử và làm theo trình thiết lập Android. Trình thiết lập tải Android Emulator và ảnh hệ thống riêng từ Google. Sao lưu ngoại tuyến các Profile hiện có trước khi thử nâng cấp.
6. Mở APK có nguồn gốc tin cậy từ Windows File Explorer. Kiểm tra tên gói, Profile và SHA-256 trong hộp thoại trước khi xác nhận.

## Phạm vi kiểm chứng

[Windows CI](https://github.com/alexanderajohn/apkstart-international-windows/actions/runs/46568786647) đã qua cả hai job test Node, build Setup và Portable, kiểm tra hộp thoại xác nhận bằng APK mẫu và thử bộ cài trên một Profile dùng riêng cho kiểm thử. Kiểm tra Windows 10/11 trên máy thật và toàn bộ quy trình Android vẫn đang chờ.

## Báo lỗi

[Mở mẫu báo lỗi](https://github.com/alexanderajohn/apkstart-international-windows/issues/new?template=bug-report.yml) rồi điền phiên bản ApkStart, phiên bản và bản dựng Windows, định dạng gói APK và các bước tái hiện. Xóa đường dẫn cá nhân hoặc dữ liệu riêng tư khỏi log trước khi đính kèm.

[Code signing policy](../CODE_SIGNING_POLICY.md) · [Quyền riêng tư](../privacy.md) · [Nguồn gốc bản build](../BUILD_PROVENANCE.md). Hồ sơ SignPath đang chờ; RC1 chưa ký số.
