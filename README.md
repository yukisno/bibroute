# Bibroute

Bibroute は、文献（論文）の引用関係を OpenAlex API を用いて再帰的に収集し、その発展の歴史や構造をブラウザ上で視覚的に分析・探索するための Web アプリケーションです。
引用ネットワークのミクロな繋がり（Cytoscape）や、年代ごとのマクロな潮流（D3 Sankey）、さらには LLM を用いた自動テーマ抽出機能を提供します。

---

## 🚀 Getting Started (環境構築・起動手順)

本アプリケーションは Node.js 環境で動作するフロントエンド (Vite + React) アプリケーションです。
バックエンドサーバーは不要で、すべての処理・データ保存はブラウザ（IndexedDB）内で完結します。

### 方法1: Docker を使用した起動 (推奨)
Node.jsの環境構築が不要で、すぐにアプリを試したい場合はDockerの利用が最も簡単です。

1. リポジトリのルートディレクトリでイメージをビルドします。
   ```bash
   docker build -t bibroute .
   ```
2. コンテナを起動します。
   ```bash
   docker run -d -p 8080:80 --name bibroute-app bibroute
   ```
3. ブラウザで `http://localhost:8080` を開きます。

### 方法2: ローカル環境での起動 (開発・カスタマイズ用)
コードの修正やカスタマイズを行う場合は、Node.js環境を利用します。

**前提条件**: Node.js v18 以上推奨
1. 依存パッケージをインストールします。
   ```bash
   npm install
   ```
2. 開発用サーバーを起動します。
   ```bash
   npm run dev
   ```
3. コンソールに表示されるURL（例: `http://localhost:5173`）をブラウザで開きます。

※ 本番公開用に静的ファイルをビルドする場合は `npm run build` を実行してください（成果物は `dist/` に出力されます）。

---

## 📖 ユーザーガイド (操作手順書)

### Step 0: 初期設定 (Settings & Data)
アプリを起動したら、まずはサイドメニューの **「設定 (Settings)」** を開きます。
- **OpenAlex 連絡先メールアドレス**: 設定すると Polite Pool（優先キュー）を利用でき、文献収集が大幅に高速化されます。快適に利用するための**必須設定として強く推奨**します。
- **LLM API キー**: AIによるテーマ自動抽出を利用する場合、OpenAI または Google Gemini の API キーを入力します。
※これらの情報はすべてブラウザの `localStorage` にのみ保存され、外部サーバーに送信されることはありません。

**【重要】COREカンファレンスランクデータの配置について**
本アプリの可視化機能（Sankey図や影響力に応じたノードサイズの計算）をフル活用するには、CORE Conference Ranking データが必要です。
1. [CORE Rankings Portal](http://portal.core.edu.au/conf-ranks/) にアクセスし、ランキングデータをエクスポート（ダウンロード）します。デフォルトで `CORE.csv` というファイル名で保存されます。
2. 本アプリの `public/` ディレクトリの中に `data` というフォルダを作成し、その中にダウンロードした `CORE.csv` を配置してください（配置後のパス: `public/data/CORE.csv`）。

### Step 1: プロジェクトの作成
1. アプリ上部のヘッダーバーにある **「新規」** ボタンをクリックするか、サイドメニューの **「プロジェクト一覧」** ページへ移動します。
2. 任意のプロジェクト名（例: "Transformerの系譜"）を入力し、プロジェクトを作成・選択します。

### Step 2: シード文献 (Seed) のインポート
1. サイドメニューの **「プロジェクト (Project)」** タブを開きます。
2. 「文献リスト & 収集」画面の **「BibTeX インポート」** セクションに、起点となる論文の BibTeX データ（Google Scholar 等から取得可能）を貼り付けて「インポート実行」をクリックします。
   - ※複数件のBibTeXを同時に貼り付けることも可能です。

### Step 3: 引用ネットワークの自動収集
1. インポートした文献を起点（シード）として、その論文が「引用している論文」や「引用されている論文」を OpenAlex から取得します。
2. **「文献収集 (Collection)」** パネルにて以下を設定します：
   - **収集の深さ (Depth)**: 1〜3 程度（深いほど指数関数的に件数が増加します）。
   - **1階層あたりの最大幅 (MaxWidth)**: 探索する論文の上限数（被引用数上位から優先的に抽出されます）。
3. **「収集開始」** ボタンを押します。収集はバックグラウンド（Web Worker）で実行され、プログレスバーで進捗が確認できます。

### Step 4: 引用ネットワークの分析 (ミクロ視点)
1. 収集が完了したら、サイドメニューの **「引用ネットワーク (Network)」** を開きます。
2. 個々の論文が点（ノード）、引用関係が線（エッジ）として可視化されます。
3. **操作方法**:
   - 左上のパネルでレイアウト（力学モデル、同心円など）を切り替えられます。
   - ノードのサイズを「被引用数」に連動させることで、影響力の大きい論文を直感的に特定できます。
   - ノードをクリックすると、左側のパネルにアブストラクトや掲載誌などの詳細情報が表示されます。

### Step 5: 時系列 Sankey図での分析 (マクロ視点)
1. サイドメニューの **「時系列 Sankey」** タブを開きます。
2. この画面では、論文を「年代」および「キーワード/掲載誌」ごとに束ね、時代ごとの研究テーマの変遷と引用の潮流（フロー）を確認できます。
3. **操作方法**:
   - 年代の集約幅（1年/3年/5年/10年）を切り替えて、マクロな推移を分析します。
   - ノードにマウスカーソルを合わせると、そのテーマに関連する知識フローのみがハイライトされます。

### Step 6: AIによる研究テーマの抽出 (LLM)
1. 「時系列 Sankey」ページの左下にある **「AI ラベル推論 (LLM)」** パネルを使用します。
2. 「テーマを抽出する」ボタンをクリックすると、設定した LLM が現在収集されている論文群のアブストラクト等を読み込み、3〜5つのマクロな「研究クラスタ名」とその理由を自動生成してくれます。
3. ※事前に「設定」画面でのAPIキー入力が必要です。

**【ローカルLLM (Ollama) を使用する場合】**
手元のPCで Ollama などのローカルLLMサーバーを起動して使用することも可能です。設定画面で「Ollama」を選択し、エンドポイントとモデル名（例: `qwen3.5:4b`）を指定してください。
※ Ollamaを使用する場合は、CORS（Cross-Origin Resource Sharing）エラーを防ぐため、起動時に環境変数 `OLLAMA_ORIGINS` を設定する必要があります。
- **Mac/Linux**: `OLLAMA_ORIGINS="*" ollama serve`
- **Windows**: `set OLLAMA_ORIGINS="*" && ollama serve` (コマンドプロンプトの場合)

### Step 7: データのエクスポート
1. 分析が終了したら、**「プロジェクト」** タブに戻ります。
2. パネル最下部の **「データエクスポート」** から、収集したすべての文献情報を一括で `.bib`（BibTeX形式）としてダウンロードできます。
3. Zotero、Mendeley、LaTeX 等に取り込んで論文執筆に活用してください。

---

## 🛠 技術スタック
- **UI Framework**: React 18, Vite
- **Language**: TypeScript
- **State Management**: Zustand
- **Database**: Dexie.js (IndexedDB)
- **Styling**: Material-UI (MUI v6)
- **Visualizations**: Cytoscape.js (Network), D3.js / d3-sankey (Sankey Diagram)
- **API**: OpenAlex API, OpenAI API, Google Gemini API

---

## 🤖 アプリの開発手法 (How it was built)

本アプリケーションは、最新のAI技術を活用した「人間とAIのペアプログラミング」という新しいアプローチで構築されました。Google DeepMindチームが開発するAIコーディングアシスタント **Antigravity** を導入し、初期のアーキテクチャ設計から実装・リファクタリングに至る全工程をAIドリブンで進めています。

### Antigravity Project Settings
開発に使用した主要なAI環境およびプロジェクト設定は以下の通りです。
- **AI Assistant**: Antigravity IDE
- **Core Models**: Gemini 3.1 Pro (High), Claude
- **Enabled Plugins**: 
  - `modern-web-guidance-plugin` (モダンなUI/UXデザイン・Viteアーキテクチャのガイドライン適用)
  - `science` plugin (OpenAlexなど学術データベース関連の検証)
- **Advanced Settings**:
  - `Planning Mode`: 有効 (大規模なアーキテクチャ変更時にAIが自律的に実装計画（Plan）を起案・合意形成)
  - `Autonomous Terminal`: 有効 (npmコマンドの実行やビルド検証をAIが自律的に実行)
- **Environment**: Windows
- **Project Guidance**: `guidance.md` (初期要件定義およびAIへの指示プロンプトとして活用)

---

## 📄 License

This project is licensed under the [MIT License](LICENSE).

### Data Sources

**OpenAlex**
This application utilizes data from the [OpenAlex](https://openalex.org/) catalog.
OpenAlex data is made available under the [Creative Commons Zero (CC0) Public Domain Dedication](https://creativecommons.org/publicdomain/zero/1.0/).
This means there are no copyright restrictions on the usage, modification, or distribution of the citation data retrieved via the API.

**CORE Conference Rankings**
This application utilizes conference ranking data provided by the [Computing Research and Education Association of Australasia (CORE)](http://core.edu.au/).
Users are required to download the dataset directly from the official CORE portal. Please refer to their website for attribution requirements and terms of use.
