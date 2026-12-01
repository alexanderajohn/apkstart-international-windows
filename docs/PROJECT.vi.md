# ApkStart International

**Windows desktop launcher for Android apps · Developer Preview 1.0.0-rc.1**

Mở một tệp APK từ Windows Explorer, xem ứng dụng sắp cài vào Profile nào, rồi mở lại ứng dụng từ shortcut trên desktop. ApkStart International là bản phát triển độc lập từ [RoutineMiku/apkstart](https://github.com/RoutineMiku/apkstart). Fork kế thừa launcher Electron và tích hợp Android Emulator của dự án gốc.

![Màn hình ApkStart International trên Windows với bộ chọn Android Profile, kiểm tra runtime và sao lưu](images/international-windows-profiles.png)

*Ảnh chụp từ bản Windows đóng gói tại commit `67e4de7d`. Màn hình khởi chạy đang chờ thiết lập Android. Hai phép thử mở ứng dụng bên dưới chạy riêng với Android 14.* [Nguồn ảnh trong Windows CI](https://github.com/alexanderajohn/apkstart-international/actions/runs/46216355583)

## Những phần phát triển trong fork

- **Cài đúng tệp người dùng đã duyệt.** Bản sao APK được kiểm tra bằng SHA-256 trước khi cài. Với gói chia nhỏ, các phần đi vào cùng phiên cài đặt Android. Nếu mất phản hồi sau lệnh xác nhận, launcher giữ phiên đó và báo tên gói cùng mã phiên. [Mã xử lý phiên cài đặt](https://github.com/alexanderajohn/apkstart-international/blob/03c81415a48afe9019f0b6565c622c0bc4a0a11d/src/core/install-session.js)
- **Mở đúng Profile sau khi khởi động lại.** Launcher đối chiếu Profile, thiết bị ADB, tên máy ảo và định danh phiên khởi động Android. Shortcut gắn với Profile đã tạo nó. [Kiểm tra quyền sở hữu runtime](https://github.com/alexanderajohn/apkstart-international/blob/03c81415a48afe9019f0b6565c622c0bc4a0a11d/src/core/runtime-owner.js)
- **Sao lưu và kiểm tra dữ liệu sau khôi phục.** Thử nghiệm trên Windows xuất bản sao lưu mã hóa gồm 29 tệp, tổng cộng 5,39 GB, nhập vào Profile thứ hai trên cùng máy rồi khởi động nguội để kiểm tra dữ liệu riêng của ứng dụng. [Mã sao lưu](https://github.com/alexanderajohn/apkstart-international/blob/03c81415a48afe9019f0b6565c622c0bc4a0a11d/src/core/encrypted-backup.js) · [11 bước kiểm thử](https://github.com/alexanderajohn/apkstart-international/actions/runs/46473490234/job/142041319314)

## Kết quả tại commit `03c81415`

| Phép thử | Kết quả |
| --- | --- |
| Cài và mở ứng dụng Android từ Windows Explorer | API Demos và Fossify Calculator đều cài được, mở từ shortcut đúng Profile và hiện ở tiền cảnh trên Android 14. Các nút thu nhỏ, phóng to, khôi phục cửa sổ Windows đều hoạt động. [API Demos](https://github.com/alexanderajohn/apkstart-international/actions/runs/46473490234/job/142041319598) · [Fossify Calculator](https://github.com/alexanderajohn/apkstart-international/actions/runs/46473490234/job/142041319296) |
| Đóng gói cho Windows x64 | Bộ test International đạt 247/247 trên mỗi phiên bản Node.js 20 và 22. Một máy Windows khác tải lại hai gói, kiểm SHA-256, mở Portable qua Explorer và cài rồi gỡ Setup. [Windows CI](https://github.com/alexanderajohn/apkstart-international/actions/runs/46473507657) · [Kiểm tra gói tải](https://github.com/alexanderajohn/apkstart-international/actions/runs/46548586895) |
| Khả năng tương thích Android 14 | Linux/KVM đạt 26/26 bước. Windows Server ở 720p đạt 25/26, cấu hình mặc định đạt 21/26. Cả hai cấu hình Windows khôi phục được Quick Boot. Khi mở lại ứng dụng, Android có lúc báo hệ thống không phản hồi. [Kết quả theo từng máy](https://github.com/alexanderajohn/apkstart-international/actions/runs/46473490234) |

**Trạng thái phát hành.** Developer Preview dành cho người thử nghiệm. Stable 1.0 còn chờ kiểm thử Windows 10/11 trên phần cứng, độ ổn định của Android, ký bản phân phối và hoàn tất rà soát thành phần bên thứ ba. [Các điều kiện phát hành](RELEASE_BLOCKERS.md)

**Dùng thử trên Windows x64.** Bản Developer Preview công khai có gói Setup, Portable và mã SHA-256. [Trang Release](https://github.com/alexanderajohn/apkstart-international-windows/releases/tag/v1.0.0-rc.1) · [Hướng dẫn tiếng Việt](preview/TESTING.vi.md) · [Báo lỗi](https://github.com/alexanderajohn/apkstart-international-windows/issues/new?template=bug-report.yml)
