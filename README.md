# VoxelAndroid

基于 Vulkan 的体素引擎 Android 移植版（HXVoxel 生态）。

- **版本**：1.0.0
- **目标设备**：arm64-v8a（骁龙 8s Gen4 / Adreno 825 实机验证）
- **渲染后端**：Vulkan 1.1 + VMA

## 特性

| 模块 | 说明 |
|---|---|
| 体素地形 | 16×16×1024 区块，按键生成、异步网格化、流式加载 |
| 体积云 | 全屏 raymarch（预编译 SPIR-V），每列独立云顶、边缘侵蚀、朝太阳自遮蔽 |
| 昼夜循环 | 一天 720 秒，太阳沿大圆运动，光色/环境光/天空/雾随之插值 |
| 日月圆盘 | 清晰实体轮廓，低空偏橙、高空偏白，月亮取 -sun 方向 |
| 天空渐变 | 天顶→地平线插值，含晚霞暖环（限制在水平线以上） |
| 水面 | 菲涅尔反射 + 波纹法线扰动 + 高光，透明 pass 按距离裁剪 |
| 触屏 | 浮动摇杆 + JUMP / CROUCH / MODE / 方块切换 / 换视角 |
| 控制台 | 屏幕键盘输入，`/exit` 关闭 |

## 操作

- 左半屏拖动：移动摇杆
- 右半屏拖动：转视角
- 轻点：挖方块　长按：放方块
- JUMP / CROUCH：跳 / 蹲
- 左下圆：换手持方块
- MODE：切生存 / 旁观
- **HELP**（右上）：使用说明
- **CONSOLE**（HELP 下方）：打开控制台

### 控制台命令

```
/exit                  关闭控制台
/tp x y z              传送
/fill x y z dx dy dz 方块名
/time set <0-24>       设置时间
```

## 构建

```bat
:: 1) 编译 GLSL -> SPIR-V 头文件
powershell -File make_spv.ps1

:: 2) 编译 arm64 原生库
build2.bat

:: 3) 打包并签名 APK
pack.bat
```

依赖：

- Android NDK r21b（`E:\android-ndk-r21b`）
- 构建工具 `C:\android-sdk\build-tools\29.0.2`
- JDK 11（签名用）

## 架构要点

- **线程模型**：4 个 worker 负责区块生成与网格构建，主线程只做提交与呈现
- **着色器**：GLSL 编译为 SPIR-V 后以 C 数组嵌入，运行时零编译，启动无黑屏
- **内存**：每区块 256KB 方块 + 256KB 光照图；169 区块约 145MB Native Heap

## 版本历史

### 1.0.0
- 首个可运行版本
- 体积云、昼夜循环、日月圆盘、天空渐变
- 跨区块光照补光（修复区块边界异色）
- 由近到远的不透明排序（early-Z）
- 崩溃日志（`crash.log`，含信号与调用栈）
- 存档有效性校验（跳过损坏/空文件，避免崩溃循环）

## 已知问题

- 山体背光面偶有偏黑（光照图未覆盖区域）
- 云在低步数下会有轻微颗粒感

---

## 用 Android Studio 打开

这是标准的 Android Studio 工程，可直接 File → Open 打开根目录：

- 原生代码：`app/src/main/cpp/`（`voxel_android2.cpp` + `android_app_glue`）
- 着色器：同目录下 `*.vert` / `*.frag`，预编译后的 `spv_*.h` 一并提交，**无需先跑脚本即可编译**
- 资源：`app/src/main/assets/`（贴图与字体，运行时必需）
- CMake 入口：`app/src/main/cpp/CMakeLists.txt`

命令行构建：

```bat
gradlew.bat assembleDebug
```

若修改了 GLSL，需要重新生成 SPIR-V 头文件：

```bat
powershell -ExecutionPolicy Bypass -File make_spv.ps1
```

需要 NDK（`ndkVersion` 在 `app/build.gradle.kts` 中指定）与 Vulkan 支持（`minSdk 24`）。