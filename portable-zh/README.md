# HyperFrames 本地多语言增强便携版（源码与说明）

本目录收录基于官方 [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes)（`v0.10.46`）定制的 **Windows x64 绿色免安装多语言增强版** 核心增强源码与文档：

## 核心增强功能
- **4 国语言一键切换**：启动器与 Studio 编辑器均支持 简体中文 / English / 日本語 / 한국어（独立记忆，免重启即时生效）
- **本地 Qwen3-TTS 配音与音色克隆**：内置 9 种音色、支持自然语言控制语气、支持任意人声录音复刻与时间轴批量生成
- **本地离线多语言语音识别字幕**：内置 `faster-whisper`，断网可用、自动对齐时间轴
- **多音轨编辑与一键导出 MP4**：开箱即用 Windows 桌面启动器（`.NET Framework 4.8`）

## 目录结构
- `launcher/`：Windows C# 启动器源码（`Launcher.cs` / `build.ps1`）、Studio 注入脚本（`run.cjs`）、4 语翻译表（`i18n/`）、离线字幕模块（`subtitles/`）、离线语音识别模块（`speech/`）、Qwen3-TTS 语音合成与克隆模块（`tts/`）、新建工程模板（`template/`）
- `app/package.json` & `LICENSE-HyperFrames.txt`：内置 HyperFrames 依赖声明与开源协议
- `使用说明.md`：完整中文使用手册
- `HyperFrames-0.10.46-QwenTTS-Windows-x64.zip.sha256`：完整免安装绿色便携包（含运行环境与本地模型）SHA-256 校验文件

## 绿色免安装便携包校验（SHA-256）
```text
78a101ab7ed165b51d76ee58b54f2b6549ae7cf77391a2f72611be4faa7179d4  HyperFrames-0.10.46-QwenTTS-Windows-x64.zip
```

> 注：因完整便携包（含 Node / FFmpeg / Chromium / Qwen3-TTS 与 faster-whisper 模型权重）体积约 `18.66 GB`，超出 Git 仓库大小限制，仅在此托管纯净增强源码与文档；完整免安装压缩包请通过网盘获取并使用上方 SHA-256 校验完整性。
