# Dùng thử ApkStart International trên Windows

**Developer Preview 1.0.0-rc.1 · Windows x64 · chưa ký**

Gói này dành cho người thử chức năng mở ứng dụng Android từ Windows. Hai tệp ZIP bên trong là bản Portable và Setup của commit `03c81415a48afe9019f0b6565c622c0bc4a0a11d`. Mỗi lần đóng gói cho người thử, CI tải lại cả hai tệp, đối chiếu SHA-256, kiểm tra danh sách tệp Portable và chạy thử cả hai bản trên Windows Server 2025.

## Bắt đầu

1. Tải gói ZIP Windows x64 và giải nén vào một thư mục mới. Nếu tải qua mục Actions, anh/chị cần đăng nhập GitHub. Có thể dùng PowerShell trong thư mục đó để đối chiếu kết quả với `SHA256SUMS.txt`.

   ```powershell
   Get-FileHash .\portable.zip, .\setup.zip -Algorithm SHA256
   ```

2. Chọn **một** cách dùng. Với Portable, giải nén toàn bộ `portable.zip` vào thư mục riêng và mở `ApkStart International.exe`. Với Setup, giải nén `setup.zip` rồi mở tệp `*-Setup.exe` trong thư mục `dist/release`. Đối chiếu SHA-256 của EXE với `SETUP-EXE-SHA256.txt` ở thư mục ngoài cùng trước khi chạy. Nếu máy yêu cầu chữ ký của nhà phát hành, dừng tại đó.
3. Dùng một **Profile thử nghiệm mới**. Giữ bản sao lưu ngoại tuyến của các Profile có dữ liệu quan trọng. Trình thiết lập lấy Android Emulator và ảnh hệ thống riêng từ Google.
4. Với APK có nguồn gốc rõ ràng, kiểm tra tên gói, Profile và SHA-256 trong hộp thoại trước khi xác nhận. Mở shortcut của ứng dụng, thử thu nhỏ rồi khôi phục và mở lại ứng dụng sau khi khởi động lại ApkStart.

## Phạm vi kiểm chứng

Trên Windows Server 2025, API Demos và Fossify Calculator đều cài được qua Explorer và mở từ shortcut của đúng Profile. Cả hai ứng dụng đều hiện ở tiền cảnh trên Android và các nút thu nhỏ, phóng to, khôi phục cửa sổ Windows đều hoạt động. Thử nghiệm chuyển dữ liệu mã hóa giữa hai Profile trên cùng máy cũng giữ được dữ liệu riêng của ứng dụng. Windows 10/11 trên máy thật và chuyển Profile giữa hai máy vẫn cần kiểm thử.

Android 14 trên Windows đạt 21/26 bước ở độ phân giải mặc định và 25/26 ở 720p. Cả hai khôi phục được phiên Quick Boot. Khi kiểm tra ứng dụng ở tiền cảnh, đôi lúc Android, giao diện hệ thống hoặc Gboard báo không phản hồi, kể cả khi mở lại XAPK. Ở lượt kiểm tra riêng, App Manager đạt 6/6 bước với APK nguyên gói và gói chia nhỏ. Khi báo lỗi, hãy ghi tên và phiên bản ứng dụng, dạng gói, phiên bản Windows, CPU/GPU, chế độ khởi động và bước cuối thành công.

[Kết quả Android theo từng máy](https://github.com/alexanderajohn/apkstart-international/actions/runs/46473490234) · [Windows CI của hai gói](https://github.com/alexanderajohn/apkstart-international/actions/runs/46473507657)
