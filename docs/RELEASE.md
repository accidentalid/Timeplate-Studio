# 维护者发布流程

首版标签为 `v0.7.0-beta.1`。发布由 [.github/workflows/build.yml](../.github/workflows/build.yml) 完成。普通提交、拉取请求和手动检查不会签名或创建 Release。自建版本使用自己的签名，不需要原作者提供任何凭据。

## 源码、作品和发行包

仓库只管理源码、构建与测试脚本、文档和公开示例。个人表盘、素材、制作脚本和旧版本备份放在仓库外。构建和测试会重写生成目录，请勿把唯一副本放在 `out/`、`dist/`、`test-results/` 或 `自由设计示例/` 里。

提交前先用 `git diff --cached --name-status` 检查暂存清单，再运行 `node ci/audit.cjs`。审查脚本会检查 Git 已跟踪的文件，包括强制添加的忽略项。新增公开模板时，先确认可以分发，再按完整路径更新 `.gitignore`、示例清单及相应测试。请勿放开整个工程目录。

本地编译结果仅供开发验证。对外分发统一使用 [GitHub Releases](https://github.com/accidentalid/Timeplate-Studio/releases) 的附件。先按 `SHA256SUMS.txt` 核对下载的压缩包，再按 `timeplate-release.json` 中的 `phone.tag` 和 `phone.sha256` 选择并核对配套 APK。相同版本号的本地 ZIP 不一定与线上附件一致。

## 首次准备

1. 在个人仓库中建立名为 `release` 的 [GitHub 环境](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments)，只允许匹配 `v*.*.*` 的**标签**部署。限制工作流、发布标签和环境配置的写入权限。
2. 在该环境的 Secrets 中配置 `ANDROID_KEYSTORE_BASE64` 和 `ANDROID_KEYSTORE_PASSWORD`。前者是单密钥 PKCS#12 文件的 Base64 内容，别名为 `timeplate`，后者是密钥库与密钥共用的口令。Base64 本身不提供保密性。不要把文件、编码内容或口令写入源码、工作流、日志或 Issue。
3. 在相同环境的 Variables 中配置 `ANDROID_CERT_SHA256`，值为可信安装包签名证书的 64 位十六进制 SHA-256 指纹，不带冒号。用 [apksigner](https://developer.android.com/tools/apksigner) 核实。该值用于检查同签名更新，与 APK 文件摘要不同。

托管签名依赖仓库和工作流授权的安全性。请保护账号，审查每次标签指向的代码及工作流改动，并离线备份密钥。自动签名无法消除账号失陷、恶意工作流或运行环境受损的风险。

## 发布一版

1. 同步更新 `package.json` 和 `package-lock.json` 根版本，视需要新增 `docs/releases/v版本号.md`。若手机功能有改动，同步递增 Android 清单中的构建号。
2. 推送到 main。等 Windows 的桌面、编辑器、传输和画面对比全部完成，检查 Android 的构建决定和发布包预检。
3. 由个人仓库所有者为已审查的提交创建并推送与版本完全对应的 `v` 标签。带预发布后缀的版本标记为 Pre-release。工作流不会覆盖已有的发布。
4. 核对发布页、桌面 ZIP、配套 APK 链接、SHA256SUMS.txt 和 timeplate-release.json。保留历史手机版的 Release，供后续只更新桌面的版本引用。

## 哪些变化会构建手机版

`ci/plan.cjs` 比较手机清单、源码、资源、打包后的手机页面、随包声明、Android 构建脚本和 Maven 依赖。第一次发布、手机输入变化、旧文件缺失或摘要不符时会构建 APK。其他情况下跳过 Android 编译和签名，只发布桌面 ZIP 及校验文件，并链接已有的手机端。

如果手机版有改动但本次只发布电脑版，先确认旧版手机仍可使用，并在更新说明中列明预览限制。在 [ci/desktop-only.json](../ci/desktop-only.json) 中以本次发布标签为键，填写旧版 APK 所在发布页的 `timeplate-release.json` 中的 `phone.tag`、`phone.sha256` 和 `phone.inputSha256`。只有对应标签发版时才采用该配置。若原始发行清单或 APK 校验不通过，发版会停止。普通分支继续验证当前源码，下一个未指定手机版的版本仍会检测待发布的手机改动。

普通构建只使用只读仓库权限。需要签名时，先在无密钥的环境中产出未签名 APK。独立签名任务不检出仓库，只核对输入摘要、调用预装的 Android 工具签名、核对证书并清理临时文件。只有签名步骤可读取环境密钥。发布任务单独授予写入 Release 的权限，不读取签名密钥。

## 兼容性约定

电脑发起预览与传输，手机负责预览和进度。检查与发送期间电脑会临时调整配件认证设置，发送前会停止 OPPO 健康。启动器记录未还原状态，后续仅对原手机尝试恢复。不要在尚未恢复时删除原目录或记录。手表没有安装回执，界面只报告文件传输结果。
