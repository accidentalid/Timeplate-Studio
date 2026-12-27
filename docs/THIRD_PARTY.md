# 第三方组件与素材

时盘自有部分适用 [PolyForm Noncommercial 1.0.0](https://polyformproject.org/licenses/noncommercial/1.0.0.txt)。下列第三方代码、字体和工具仍按其各自许可使用。主项目许可不会取消或限制相应权利人已授予的权利。

## 随程序分发

| 组件 | 用途与来源 | 许可与声明 |
| --- | --- | --- |
| [AndAgent](https://github.com/congduan/andagent/tree/87db3e8679329609078bbb6d780f1799a6d1ba29) | 表盘容器、运行事件模型以及部分配件回调与声明的参考和改编 | [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0)，具体来源和改动见源码及发行包中的 NOTICE-engine.txt |
| [blueimp JavaScript-MD5 2.19.0](https://github.com/blueimp/JavaScript-MD5/tree/v2.19.0) | 格式要求的标识计算 | MIT，保留作者及上游 Paul Johnston 等的 BSD 署名。详见 web/engine.js 头注及 blueimp-md5-MIT.txt |
| [Microsoft WebView2 SDK 1.0.2903.40](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.2903.40) | Windows 窗口与网页组件 | 随 SDK 提供的 LICENSE.txt 和 NOTICE.txt，位于桌面包 sdk/webview2 下 |
| [Kotlin 标准库 2.2.10](https://github.com/JetBrains/kotlin/tree/v2.2.10) 与 [JetBrains annotations 13.0](https://github.com/JetBrains/java-annotations) | Android 运行依赖 | Apache 2.0。APK 的 assets 中含许可、署名和 THIRD_PARTY.txt |

## 内置字体

电脑版通过 Fontsource 引入下列字体的拉丁字符可变字重 WOFF2 文件。文件随编辑器离线加载，保留上游文件和原始版权声明，适用 [SIL Open Font License 1.1](https://openfontlicense.org/)。可在桌面版「帮助」的许可栏目或发行包 licenses/fonts 目录查看全文。

| 字体 | 权利声明 |
| --- | --- |
| [Inter](https://github.com/rsms/inter) | Copyright 2020 The Inter Project Authors |
| [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono) | Copyright 2020 The JetBrains Mono Project Authors |
| [Roboto Condensed](https://github.com/googlefonts/roboto-classic) | Copyright 2011 The Roboto Project Authors |
| [Source Serif 4](https://github.com/adobe-fonts/source-serif) | Copyright 2014 The Source Serif 4 Project Authors |

中文等未覆盖字形可能回退到本机字体。系统字体只在工程内记录名称，手动导入的字体文件则会随可编辑工程保存。表盘包内的读数素材可能包含逐个绘制的数字或符号。请按所选字体许可核实具体用途。

## 示例与外部工具

随附示例由本仓库的工程参数、绘图代码和示例生成程序构建。模板名仅用于识别作品。OPPO、OnePlus、一加和相关产品名称归各自权利人所有，仅用于说明实测设备。

ADB 和 WebView2 运行时由使用者从官方渠道取得。Node.js、Playwright、Android SDK、JDK 和 Kotlin 编译工具用于构建或测试，不作为桌面包内容分发。
