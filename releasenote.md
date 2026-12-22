## 发布日志

**本仓库发布源代码，并在 Release 中附带 WebGAL 引擎网页版压缩包。**

**如果你想要体验使用便捷的图形化编辑器创建、制作并实时预览 WebGAL 游戏，请 [下载 WebGAL 图形化编辑器](https://github.com/OpenWebGAL/WebGAL_Terre/releases)。**

### 在此版本中

#### 新功能

本版本没有功能更新。

#### 修复

修复正在播放的音效不会实时响应主音量与音效音量调整的问题，以及静音时背景音乐淡出结束后未被清除的问题。

修复设置页中自动播放速度的保存与默认选中状态异常，恢复自动播放速度滑杆与快进模式按钮，并修正语言菜单显示与文本预览行高。

修复不同布局下存读档页定位异常的问题，并完善导入存档时的数据校验、写入失败后的原数据恢复与清除范围控制。

修复富文本解析中嵌套 CSS 函数、引号和未闭合标记导致显示异常的问题，以及部分情况下对话播放时长计算不准确的问题。

修复不同目录下同名场景共用已读进度的问题，统一规范场景路径识别。

修复开启系统“减少动态效果”设置后，舞台内剧情演出动画被一并禁用的问题。

修复鉴赏界面切歌、法语环境下底部控制栏显示及键盘快捷键交互异常，并优化菜单页与历史记录的按需渲染。

修复快速切换模板或界面样式时，旧的异步加载请求可能覆盖最新结果的问题。

修复编辑器模拟数据预览模式下修改设置、存读档或触发剧情推进可能影响真实游戏状态的问题。

修复 `create-webgal-ui` 模板中宿主虚拟模块与内联样式的类型识别问题。

<!-- English Translation -->
## Release Notes

**This repository releases source code and includes a WebGAL engine web package in each Release.**

**If you want to create, edit, and preview WebGAL games with a graphical editor, please [download the WebGAL graphical editor](https://github.com/OpenWebGAL/WebGAL_Terre/releases).**

### In this version

#### New Features

This version has no feature updates.

#### Fixes

Fixed playing sound effects not responding in real time to main and sound effect volume changes, and fixed muted BGM not being cleared after fading out.

Fixed saving and default selection of auto-play speed in Options, restored the auto-play speed slider and skip mode buttons, and fixed language menu display and text preview line height.

Fixed save/load page positioning across different layouts, and improved save import validation, rollback on write failure, and clear-data scoping.

Fixed rich text rendering issues with nested CSS functions, quotes, and unclosed tags, as well as inaccurate dialogue duration calculation in some cases.

Fixed scenes with the same filename in different folders sharing read history by unifying scene path normalization.

Fixed stage performance animations being disabled when the operating system's reduced-motion setting is enabled.

Fixed track switching in the Extra gallery, bottom control panel display in French, and keyboard shortcut interactions, while mounting menu tabs and rendering backlog entries on demand.

Fixed stale async requests potentially overwriting newer templates or screen styles when switching rapidly.

Fixed options, save/load, and story progression actions in editor mock-data preview mode potentially affecting real game state.

Fixed TypeScript type recognition for host virtual modules and inline styles in the `create-webgal-ui` template.

<!-- Japanese Translation -->
## リリースノート

**このリポジトリではソースコードを公開し、Release には WebGAL エンジンの Web 版パッケージも同梱しています。**

**グラフィカルエディターで WebGAL ゲームを作成、編集、リアルタイムプレビューしたい場合は、[WebGAL グラフィカルエディターをダウンロードしてください](https://github.com/OpenWebGAL/WebGAL_Terre/releases)。**

### このバージョンについて

#### 新機能

このバージョンでは機能の更新はありません。

#### 修正

再生中の効果音がメイン音量や効果音音量の変更にリアルタイムで反映されない問題、およびミュート中に BGM のフェードアウトが完了してもクリアされない問題を修正しました。

設定画面でオート再生速度の保存や既定の選択状態が正しくない問題を修正し、オート再生速度スライダーと早送りモードボタンを復元したほか、言語メニュー表示とテキストプレビューの行間を修正しました。

レイアウトごとのセーブ・ロード画面のページ位置ずれを修正し、セーブデータ読み込み時の検証、書き込み失敗時の復元処理、データ削除範囲の制御を改善しました。

リッチテキスト解析でネストされた CSS 関数、引用符、閉じられていないタグによって表示が崩れる問題、および一部状況でセリフの表示時間計算が不正確になる問題を修正しました。

異なるディレクトリにある同名シーンで既読履歴が共有されてしまう問題を修正し、シーンパスの正規化を統一しました。

OS の「視差効果を減らす／モーションを減らす」設定が有効な場合に、ステージ内の演出アニメーションまで無効になってしまう問題を修正しました。

鑑賞画面での曲切り替え、フランス語環境での下部コントロールバー表示、キーボードショートカットの挙動を修正し、メニュータブとバックログのオンデマンド描画を最適化しました。

テンプレートや画面スタイルを素早く切り替えた際、古い非同期読み込み結果が最新の状態を上書きしてしまうことがある問題を修正しました。

エディターのモックデータプレビュー中に設定変更・セーブ／ロード・進行操作を行うと実際のゲーム状態へ影響することがある問題を修正しました。

`create-webgal-ui` テンプレートでホストの仮想モジュールやインラインスタイルの型が正しく認識されない問題を修正しました。
