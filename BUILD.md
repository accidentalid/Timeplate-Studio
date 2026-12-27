# 从源码构建

日常安装和连接说明见 [README](README.md)。本页供自行研究和构建使用。构建时无需连接手机、手表或提供维护者的签名密钥。请遵守 [LICENSE](LICENSE) 和[第三方许可](docs/THIRD_PARTY.md)。

## Windows 环境

- Windows x64、PowerShell 7、.NET Framework 4.8，以及系统自带的 Framework64 C# 编译器。
- Node.js 22 或更高版本，Actions 使用 24。安装 Microsoft Edge 和 [WebView2 Evergreen 运行时](https://developer.microsoft.com/microsoft-edge/webview2/)。
- 构建 Android 时还需要 JDK 17、Android SDK Platform 36 和 Build Tools 36.0.0。设置 JAVA_HOME 及 ANDROID_HOME。SDK 请从 [Android 官方渠道](https://developer.android.com/studio) 安装并接受相应许可。

在源码根目录用 PowerShell 执行以下命令。首次运行需要联网获取依赖。

```powershell
npm ci --ignore-scripts --no-fund --no-audit
npm run build
npm run samples
./ci/restore.ps1 -DesktopOnly
./windows/build.ps1
```

打开 `windows/TimeplateStudio.exe`。保留同目录的配置文件和 sdk 子目录。桌面窗口内嵌编辑页，本机项目与独立保存的工程文件分开存放。经典模板工程与命名表盘包由样例脚本配对生成。

## 验证

```powershell
npm test
```

测试会先重新生成网页和样例，再分别检查桌面程序、模拟手机传输、编辑器和手表运行画面。Windows 测试窗口和模拟桥只允许测试替身。已准备好本机依赖与样例后可以单独运行。

```powershell
./ci/check.ps1 -Suite desktop -Prepared -Offline
./ci/check.ps1 -Suite transfer -Prepared -Offline
./ci/check.ps1 -Suite editor -Prepared -Offline
./ci/check.ps1 -Suite visual -Prepared -Offline
```

desktop 包含 `windows/tests/check.ps1`、更新程序测试和真实 WebView2 隐藏窗口。transfer 包含 `web/tests/check.cjs`、`phone.cjs`、`usb.cjs` 和 `usb-bridge.cjs`，并验证自由设计与多配色包。所有模拟结果都不能替代真机确认。

## Android

先执行上面的网页和样例步骤，然后准备 Kotlin 编译环境。Java 依赖取自 [Google 托管的 Maven Central 镜像](https://storage-download.googleapis.com/maven-central/index.html)。NuGet 和 Maven 依赖的 SHA-256 固定在 `ci/dependencies.json`。不指定输出文件时只编译和验证。

```powershell
./ci/restore.ps1
./build-android.ps1 -UnsignedOutput ./out/unsigned.apk
```

未签名文件不能直接安装。个人测试可自行创建 PKCS#12 密钥，保存在仓库外并妥善备份。以下命令会交互询问口令，请勿把口令写进命令行。已有自己的测试密钥时跳过第一条。

```powershell
& "$env:JAVA_HOME\bin\keytool.exe" -genkeypair -keystore "$HOME\timeplate-dev.p12" -storetype PKCS12 -alias timeplate -keyalg RSA -keysize 3072 -validity 10000
$signer = "$env:ANDROID_HOME\build-tools\36.0.0\lib\apksigner.jar"
& "$env:JAVA_HOME\bin\java.exe" -jar $signer sign --ks "$HOME\timeplate-dev.p12" --ks-key-alias timeplate --v4-signing-enabled false --out ./out/Timeplate-Android.apk ./out/unsigned.apk
& "$env:JAVA_HOME\bin\java.exe" -jar $signer verify --verbose --print-certs ./out/Timeplate-Android.apk
```

同一包名下，自己的测试签名不能覆盖维护者签名的安装。先备份需要保留的文件。具体限制见 [Android 应用签名](https://developer.android.com/studio/publish/app-signing?hl=zh-cn)。官方发行版由 [GitHub Actions](docs/RELEASE.md) 构建和签名。
