# Install

公式配布物の導入と初回起動の案内です。  
現行 beta の既知制限や注意事項は [RELEASE_NOTES.md](./RELEASE_NOTES.md)、更新履歴は [CHANGELOG.md](./CHANGELOG.md) を参照してください。

## 公式配布物

- macOS (Apple Silicon): `Nyoze-Mac-<version>-arm64-Installer.dmg`
- macOS (Intel): `Nyoze-Mac-<version>-x64-Installer.dmg`
- Windows (Microsoft Store): `Nyoze`
- Windows: `Nyoze-Windows-<version>-x64.zip`

macOS は **13 以上** が必要です。Apple Silicon Mac では `arm64`、Intel Mac では `x64` を使ってください。
Windows 版は 64bit (`x64`) 環境向けです。32bit Windows は現行 beta の対象外です。

現在のGitHub LatestとMicrosoft Store版は、いずれも`0.6.1-beta.1`です（Microsoft Store版は審査の後に更新されます）。

前の版へ戻すときの注意は、[RELEASE_NOTES.md](./RELEASE_NOTES.md)を参照してください。

## macOS

1. GitHub Releases から、自分の環境に合った DMG をダウンロードします。
2. DMG を開き、`Nyoze.app` を `Applications` へドラッグします。
3. `Applications` から `Nyoze.app` を起動します。

現行 beta の macOS 配布物は、Developer ID 署名と Apple notarization（公証）に未対応です。初回起動時に、通常の「未確認の開発元」より強い Gatekeeper 警告が出ることがあります。

### 初回起動時に開けない場合

beta 配布物は未署名かつ未公証のため、macOS の Gatekeeper 警告が出ることがあります。まずは次の方法を試してください。

方法 1:

1. `Nyoze.app` を一度開こうとして、警告を出します。
2. `システム設定` → `プライバシーとセキュリティ` を開きます。
3. 画面下部の `このまま開く` を選びます。
4. 確認ダイアログでもう一度 `開く` を選びます。

方法 2:

1. `Applications` フォルダで `Nyoze.app` を右クリックします。
2. `開く` を選びます。
3. 確認ダイアログでもう一度 `開く` を選びます。

macOS のバージョンや警告の種類によっては、従来の `右クリック → 開く` が効かないことがあります。その場合は、上の「方法 1」の `このまま開く` を優先してください。

### 「ゴミ箱に入れる必要があります」「このアプリはコンピュータに損害を与える可能性があります」「マルウェアが含まれていないことを検証できませんでした」など、より強い警告が出る場合

通常の未署名アプリ警告より強い拒否です。macOS のバージョンや判定内容によっては、アプリがゴミ箱へ移される扱いになります。

現状の beta 配布物は未公証のため、GitHub Releases から取得した正規の DMG でもこの系統の警告になることがあります。まずは慌てて `ゴミ箱に入れる` を押さず、`完了` で閉じてから `システム設定` → `プライバシーとセキュリティ` の `このまま開く` を確認してください。

実際に `「マルウェアが含まれていないことを検証できませんでした」` と表示されても、いったん `完了` で閉じたあとに `このまま開く` を選ぶことで起動できる場合があります。

- まずは、GitHub Releases からダウンロードしたファイルが壊れていないか確認してください
- 強い警告が出た場合でも、まず `完了` で閉じて `このまま開く` が出るかを確認してください
- 一度起動を拒否されたあと、`システム設定` → `プライバシーとセキュリティ` に `このまま開く` が出ていれば、それを優先してください
- いったん DMG と `Nyoze.app` を削除し、GitHub Releases から再ダウンロードしてやり直してください
- 再ダウンロード後も `このまま開く` が出ない、または同じ警告が続く場合は、その build は使わず、配布元へ報告してください

### 補足: 上級者向けの回避方法

上の方法でも起動できない場合、Terminal で quarantine 属性を外す方法が使われることがあります。ただしこれは Apple の通常手順ではなく、誤った対象へ実行すると危険です。信頼できる配布物だと自分で判断できる場合だけ、自己責任で行ってください。

```bash
xattr -dr com.apple.quarantine "/Applications/Nyoze.app"
```

この操作の前に、必ず GitHub Releases から取得した正規の配布物であることを確認してください。

## Windows

現行 beta の Windows 配布物は、Microsoft Store 版と GitHub Releases の zip 版です。

`0.1.0-beta.1` / `0.1.0-beta.2` では installer を配布していましたが、`0.1.1-beta.1` 以降は一部の Windows 環境で Smart App Control により installer や単一 exe がブロックされたため、zip 形式へ切り替えています。

Windows 版は `x64` 専用です。32bit Windows では起動できません。

通常利用:

1. Microsoft Store で `Nyoze` を開きます。
2. `入手` / `インストール` を実行します。
3. Start メニューから `Nyoze` を起動します。

GitHub zip を使う場合:

1. GitHub Releases から `Nyoze-Windows-<version>-x64.zip` をダウンロードします。
2. zip を任意のフォルダへ展開します。
3. 展開したフォルダ内の `README.txt` を必要に応じて確認します。
4. 展開したフォルダ内の `Nyoze.exe` を起動します。
5. 必要ならショートカットを自分で作成してください。

### Microsoft Store 版について

通常の利用には、Microsoft Store 版をおすすめします。

- Store 版は審査を伴うため、緊急度の低い小修正を毎回すぐ反映するとは限りません。ある程度まとまった単位で更新されることがあります。
- Store 版は Microsoft Store アプリのライブラリ画面から更新できます。
- GitHub Releases の zip は、Store を使えない環境向けの代替配布であると同時に、Store 版より細かい beta 修正を先に含むことがあります。
- Store 版と GitHub zip 版は、Windows 実機で共存と起動を確認しています。設定・控え・バックアップは、Store 版と zip 版で別々です（`0.6.0-beta.1` までの Store 版では、保存先が重なることがあります。後述の「ユーザーデータ保存先」）。通常利用ではどちらか一方に寄せることを推奨します。
- 現行版では多重起動を抑止しているため、片方が起動中はもう片方を同時に立ち上げることはできません。
- 旧版どうしでは多重起動抑止がない場合がありますが、同じ設定や原稿を同時に書き換えるおそれがあるため、同時起動は避けてください。

### 常駐アプリとの同時利用時に編集が著しく遅い場合

一部のWindows環境では、DeepLなどの常駐アプリと同時に使用した際、Nyozeの編集が著しく遅くなる場合があります。その場合は、**表示設定 → Windows互換性 → Chromiumアクセシビリティを無効化する** を有効にし、Nyozeを再起動してください。

この設定は既定OFFです。スクリーンリーダーなどの支援技術を利用している場合は有効にしないでください。詳しくは[MANUAL.mdのWindows互換性](./MANUAL.md#windows互換性windowsで編集が極端に遅い場合)を参照してください。

### 旧 installer 版を使っている人へ

- `0.1.0-beta.1` / `0.1.0-beta.2` を installer で入れている場合でも、現行 beta は自動で上書き更新されません。
- 現行 beta を使うには、新しく zip 版をダウンロードして展開し、その中の `README.txt` と `Nyoze.exe` を使ってください。
- 旧 installer 版を残したまま zip 版を試しても構いませんが、混乱を避けるため同時起動はしないでください。
- 旧 installer 版が不要になった場合は、Windows のアプリ設定からアンインストールしてください。

### Smart App Control について

Smart App Control の挙動は環境やタイミングによって異なることがあります。過去の確認では、installer や単一 exe 形式は Smart App Control によってブロックされることがありました。加えて、**zip 展開後の `Nyoze.exe` も Smart App Control によって実行を拒否される場合がある**ことを実機で確認しています。zip 版なら必ず起動できる、とは考えないでください。

- 現行 beta の Windows 版は zip 展開後の `Nyoze.exe` を使ってください。
- zip 版でも起動できない場合は、無理に回避しようとせず、Microsoft Store 版の利用を優先してください。
- 以前の installer 版を使っている環境でも、現行 beta へ更新するときは zip 版へ切り替えてください。

## アンインストール

### macOS

- `Applications` から `Nyoze.app` を削除します。
- ただし、設定ファイル・バックアップ・保存していない内容の控え・診断情報は自動では消えません。
- 完全に削除したい場合は、後述の「ユーザーデータ保存先」にある `Nyoze` フォルダも手動で削除してください。

### Windows

- zip 版はインストール型ではないため、展開したフォルダを削除すればアプリ本体は取り除けます。
- `0.1.0-beta.1` / `0.1.0-beta.2` の旧 installer 版を使っていた場合は、Windows の「設定 > アプリ」からアンインストールしてください。
- ただし、zip 版と旧 installer 版の設定ファイル・バックアップ・保存していない内容の控え・診断情報は自動では消えません。
- **Microsoft Store 版は、アンインストールすると、専用の場所（`LocalCache` の下）にある設定・バックアップ・控え・診断情報もすべて消えます。** 残したいものは先に写してください（後述の「ユーザーデータ保存先」）。
- 完全に削除したい場合は、後述の「ユーザーデータ保存先」にある `Nyoze` フォルダも手動で削除してください。

## ユーザーデータ保存先

Nyoze の設定、バックアップ、控え、診断情報、書庫の状態は、アプリ本体とは別にユーザーデータフォルダへ保存されます。zip 版でも DMG 版でも、この保存先は同じです。

代表的な保存内容:

- `settings.json`
  - 表示設定、テーマ、UI 言語、登録フォントなど
- `backups/`
  - 保存前バックアップ（文書の内容が入っています）
- `recovery/`
  - 保存していない内容の控え（文書の内容が入っています）
- `diagnostics/`
  - 診断情報（起動・終了・異常の時刻など。原稿の内容や文書の名前は入りません）
- `workspace-state.json`
  - 書庫の状態
- `editor-session-state.json`
  - 終了時に開いていた保存済み文書のタブ、順序、アクティブなタブ

場所:

- macOS:
  - `~/Library/Application Support/Nyoze/`
- Windows（zip 版）:
  - `%APPDATA%\Nyoze\`
- Windows（Microsoft Store 版）:
  - `%LOCALAPPDATA%\Packages\LeftPawStudio.Nyoze_bsv2yhp2m4k3w\LocalCache\Roaming\Nyoze\`（Store 版専用の場所）に、設定・控え・バックアップ・診断情報のすべてを保存します。zip 版の `%APPDATA%\Nyoze\` とは別々です。
  - `0.6.0-beta.1` までの Store 版では、zip 版を先に使った PC などで、一部が `%APPDATA%\Nyoze\` に保存されていることがあります。それより後の Store 版は、最初の起動で、そこに見える設定・書庫の状態・タブ・控えを専用の場所へ写し、バックアップは画面が開いた後に写します。すでに専用の場所にあるものは上書きしません。診断情報は写しません。
  - `%APPDATA%\Nyoze\` の元のファイルは、変更も削除もしません。zip 版を使っていなければ、専用の場所に写ったことを確かめた後に、手動で削除できます。ディスクの空きが少ないとき（写した後の空きが約 512 MB を下回るとき）は、バックアップはまだ写らず、次の起動でもう一度試します。消す前に、専用の場所の `backups` にもファイルがそろっていることを確かめてください。
  - 確かなのは、アプリのメニューから開くことです（**ファイル → 控えのフォルダを開く** / **バックアップフォルダを開く** / **このファイルのバックアップを開く**、**ヘルプ → 診断情報のフォルダを開く**）。

開き方の例:

- macOS:
  - Finder で `移動 > フォルダへ移動...` を開き、`~/Library/Application Support/Nyoze/` を入力します。
- Windows:
  - エクスプローラーのアドレス欄に `%APPDATA%\Nyoze\` と入力します。Store 版は `%LOCALAPPDATA%\Packages\LeftPawStudio.Nyoze_bsv2yhp2m4k3w\LocalCache\Roaming\Nyoze\` と入力します。

注意:

- zip 版と DMG 版は、アプリ本体を削除しても、このフォルダは自動では消えません。
- **Microsoft Store 版は当てはまりません。Store 版をアンインストールすると、専用の場所（上の `LocalCache` の下）の設定・バックアップ・控え・診断情報はすべて消えます。** 残したいものは、アンインストールの前にフォルダの外へ写してください（[Microsoft の説明](https://learn.microsoft.com/en-us/windows/msix/desktop/desktop-to-uwp-behind-the-scenes)）。
- 設定やバックアップ・控えを引き継ぎたい場合は残してください。
- 完全削除したい場合だけ、内容を確認した上で手動削除してください。`recovery/` に、まだ保存していない原稿の控えが残っていることがあります。
- 控えと診断情報は、アプリの **ファイル → 控えのフォルダを開く**、**ヘルプ → 診断情報のフォルダを開く** からも開けます。

## 原稿を開く前に

- beta 版では、重要な原稿を初めて開く前に別途バックアップを取ってください。
- 実用上対応している文字コードは UTF-8 のみです。Shift-JIS / CP932 の `.txt` は先に UTF-8 へ変換してください。
- 正式な読み込み導線はアプリ内の **ファイルを開く** と、activeな書庫内の File Explorer です。

## ソースコードから試す場合

ソースコードから起動・build・package したい場合は [README.md](./README.md) を参照してください。
