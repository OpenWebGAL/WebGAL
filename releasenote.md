## 发布日志

**本仓库发布源代码，并在 Release 中附带 WebGAL 引擎网页版压缩包。**

**如果你想要体验使用便捷的图形化编辑器创建、制作并实时预览 WebGAL 游戏，请 [下载 WebGAL 图形化编辑器](https://github.com/OpenWebGAL/WebGAL_Terre/releases)。**

### 在此版本中

#### 新功能

推出全新的模块化界面自定义体系。游戏内的标题界面、文本框、分支选择、存读档、设置、流程图、鉴赏、历史记录、菜单浮层、全局弹窗与底部快捷栏现已支持按界面独立更换与加载，创作者可自由组合不同布局并配合编辑器进行实时可视化调试与模拟数据预览。

提供多套开箱即用的全新界面预设变体。除保持统一的默认风格外，默认模板内置了多种经典与全新变体方案，涵盖标题（经典底栏、右侧书卷等）、文本框（默认、Classic、Black、无样式基底）、分支选择（默认、极简暗色）、存读档（2×5 网格、纵向列表、分栏预览）、设置（分类标签、单页滚动）与鉴赏（经典画廊、双页签分离），满足不同题材作品的视觉风格需求。

新增独立界面开发脚手架（`create-webgal-ui`）。界面开发者与创作者可通过脚手架一键创建自定义界面项目，进行本地预览调试并打包导出供游戏与编辑器直接导入使用的界面扩展包。

可在 `config.txt` 中通过 `Landing_img` 自定义进入游戏前的启动图。设置启动图后，默认提示文字会自动隐藏。

#### 修复

修复切换对话时，句首文字在打字机动画开始前偶尔闪烁的问题。

修复存读档界面中，过长的对话会挤压角色名的问题。

修复部分情况下无法点击分支选项的问题。

修复清空启动图后，刷新游戏又显示旧图的问题。

修复从源码运行 `yarn build` 时，Rollup 可能无法编译解析器的问题。

更新表达式求值、网络请求和开发工具相关依赖，处理已知安全告警。

<!-- English Translation -->
## Release Notes

**This repository releases source code and includes a WebGAL engine web package in each Release.**

**If you want to create, edit, and preview WebGAL games with a graphical editor, please [download the WebGAL graphical editor](https://github.com/OpenWebGAL/WebGAL_Terre/releases).**

### In this version

#### New Features

Introduced a modular screen customization system. Individual in-game screens—including the Title screen, Textbox, Choice prompt, Save/Load screens, Options, Flowchart, Extra Gallery, Backlog, Menu overlay, Global Dialog, and Bottom Control Bar—can now be swapped and loaded independently, allowing creators to mix layouts and enjoy live visual debugging with mock data in the editor.

Added multiple ready-to-use built-in screen presets. Alongside the unified default style, the default template now ships with curated preset variants covering Title (Classic bottom bar, Editorial right), Textbox (Default, Classic, Black, Bare base), Choice (Default, Sleek Dark), Save/Load (2×5 Grid, Vertical List, Split Preview), Options (Tabbed Classic, Single Scroll), and Gallery (Classic, Split Tabs).

Added the custom screen scaffolding toolkit (`create-webgal-ui`), enabling creators and UI developers to quickly scaffold standalone screen projects, preview changes locally, and export screen bundles ready for games and templates.

You can now set a custom startup image with `Landing_img` in `config.txt`. The image replaces the default prompt shown before entering the game.

#### Fixes

Fixed a brief flash at the start of a new line of dialogue before the typewriter animation began.

Fixed long dialogue squeezing the speaker’s name in save and load slots.

Fixed an issue that could prevent players from clicking choices.

Fixed a cleared startup image reappearing when the game was reloaded.

Fixed a Rollup issue that could cause `yarn build` to fail when compiling the parser from source.

Updated dependencies for expression evaluation, network requests, and development tools to address known security alerts.

<!-- Japanese Translation -->
## リリースノート

**このリポジトリではソースコードを公開し、Release には WebGAL エンジンの Web 版パッケージも同梱しています。**

**グラフィカルエディターで WebGAL ゲームを作成、編集、リアルタイムプレビューしたい場合は、[WebGAL グラフィカルエディターをダウンロードしてください](https://github.com/OpenWebGAL/WebGAL_Terre/releases)。**

### このバージョンについて

#### 新機能

モジュール式の画面カスタマイズ仕組みを新たに導入しました。タイトル画面、テキストボックス、選択肢、セーブ／ロード画面、設定、フローチャート、鑑賞、バックログ、メニューオーバーレイ、確認ダイアログ、下部コントロールバーなどの各画面を個別に差し替えて読み込めるようになり、エディター上でのリアルタイム調整やテストデータを用いたプレビューにも対応しました。

すぐに使える多彩な画面プリセットバリエーションを追加しました。統一感のある標準デザインに加えて、タイトル（クラシック下部バー、右寄せエディトリアル）、テキストボックス（標準、Classic、Black、無装飾ベース）、選択肢（標準、ダークミニマル）、セーブ／ロード（2×5 グリッド、縦リスト、プレビュー分割）、設定（タブ切り替え、単ページスクロール）、鑑賞（クラシック、タブ分割）の各バリエーションを標準テンプレートに同梱しています。

カスタム画面開発用のスキャフォールドツール（`create-webgal-ui`）を追加し、独立した画面プロジェクトの作成からローカルプレビュー、ゲームやテンプレートでそのまま読み込める画面パッケージの出力までを手軽に行えるようになりました。

`config.txt` の `Landing_img` でゲーム開始前の画像を指定できるようになりました。画像を指定すると、標準の案内文は非表示になります。

#### 修正

セリフが切り替わる際、タイプライター演出が始まる前に文頭の文字が一瞬ちらつくことがある問題を修正しました。

セーブ・ロード画面で、長いセリフによって話者名の表示欄が狭くなる問題を修正しました。

選択肢をクリックできないことがある問題を修正しました。

起動画像の設定を解除しても、ゲームを再読み込みすると以前の画像が再び表示される問題を修正しました。

ソースから `yarn build` を実行した際、Rollup でパーサーのビルドに失敗することがある問題を修正しました。

式の評価、通信、開発ツールに関連する依存パッケージを更新し、既知のセキュリティ警告に対処しました。
