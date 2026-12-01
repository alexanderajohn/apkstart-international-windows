# 在 Windows 上试用 ApkStart International

**开发者预览版 1.0.0-rc.1 · Windows x64 · 未进行数字签名**

[English](TESTING.en.md) · [Tiếng Việt](TESTING.vi.md) · [简体中文](TESTING.zh-CN.md)

## 下载与安装

1. 在[公开发布页面](https://github.com/alexanderajohn/apkstart-international-windows/releases/tag/v1.0.0-rc.1)选择[安装版](https://github.com/alexanderajohn/apkstart-international-windows/releases/download/v1.0.0-rc.1/ApkStart-International-1.0.0-rc.1-Setup.exe)或[便携版](https://github.com/alexanderajohn/apkstart-international-windows/releases/download/v1.0.0-rc.1/ApkStart-International-1.0.0-rc.1-Windows-x64-Portable.zip)。
2. 在 PowerShell 中运行 `Get-FileHash -Algorithm SHA256 -LiteralPath .\<下载的文件名>`。用实际文件名替换占位符，然后与 [SHA256SUMS.txt](https://github.com/alexanderajohn/apkstart-international-windows/releases/download/v1.0.0-rc.1/SHA256SUMS.txt) 核对。
3. 使用**安装版**时，运行已核对校验值的 `*-Setup.exe` 并按提示操作。如果电脑要求软件必须经过数字签名，请向管理员确认获准使用的版本。
4. 使用**便携版**时，将 ZIP 完整解压到一个文件夹，然后在该文件夹内运行 `ApkStart International.exe`。
5. 新建一个测试配置文件，并按 Android 设置向导操作。向导会从 Google 单独下载 Android 模拟器和系统镜像。升级前请对现有配置文件做好离线备份。
6. 从 Windows 文件资源管理器打开来源可信的 APK。确认前请核对对话框中的软件包名称、配置文件和 SHA-256。

## 验证范围

[Windows CI](https://github.com/alexanderajohn/apkstart-international-windows/actions/runs/46568786647) 通过了两个 Node 测试任务，构建了安装版和便携版，使用合成 APK 验证了原生确认对话框，并在专用测试配置文件上试运行了安装程序。Windows 10/11 实机测试和完整的 Android 运行时验证仍待完成。

## 反馈问题

请[填写错误报告](https://github.com/alexanderajohn/apkstart-international-windows/issues/new?template=bug-report.yml)，注明 ApkStart 版本、Windows 版本及内部版本号、软件包格式和复现步骤。上传日志前请移除私人路径和数据。

[Code signing policy](../CODE_SIGNING_POLICY.md) · [隐私政策](../privacy.md) · [构建来源证明](../BUILD_PROVENANCE.md)。SignPath 申请待审，RC1 仍未签名。
