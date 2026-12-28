Nyoze - license texts / ライセンスの本文

This folder contains the license texts of Nyoze and of the third-party
software bundled with Nyoze. In the distributed application this folder is
placed at resources/licenses/ and also contains:

  LICENSE  The license of Nyoze: GNU Affero General Public License
           version 3 (AGPL-3.0-or-later).
  NOTICE   Copyright notices and the list of bundled third-party software.

In a source checkout, LICENSE and NOTICE are at the top of the repository.

Vivliostyle Core (@vivliostyle/core 2.46.0) is licensed under the GNU Affero
General Public License version 3. Its package does not include a separate
license file; the same license text is in LICENSE (see NOTICE).

The other files in this folder are copies of the license files of the
bundled packages (from node_modules/<package>/ of a source checkout), named
<package>-<version>-LICENSE.txt. The text of each file is unchanged except
for line endings (LF). format 0.2.2 and isarray 1.0.0 have no separate
license file; their files are the License sections of their READMEs. Two
versions of highlight.js are bundled, so there is a file for each.

The folder also contains the files of a few type definition packages
(@types/prop-types, @types/react, @types/react-dom, csstype). They are
declared as dependencies but are not contained in the application package.

The licenses of Electron and Chromium are not in this folder. They are in
LICENSE.electron.txt and LICENSES.chromium.html of the distributed
application (macOS: Nyoze.app/Contents/Resources/; Windows: the folder that
contains Nyoze.exe).

このフォルダには、Nyoze と、Nyoze が同梱している第三者のソフトウェアの
ライセンスの本文があります。配布物では resources/licenses/ に置かれ、
LICENSE（Nyoze のライセンス。AGPL-3.0-or-later）と NOTICE（著作権の表示と、
同梱している第三者のソフトウェアの一覧）も入っています。
Vivliostyle Core のライセンス（AGPL-3.0）の本文は LICENSE と同じです。
そのほかのファイルは、同梱している各パッケージのライセンスのファイルの写しです
（<package>-<version>-LICENSE.txt。改行の LF のほかは変えていません）。
format と isarray には単独のライセンスのファイルがないので、README のライセンスの
節を写しています。highlight.js は 2 つの版が入るので、それぞれのファイルがあります。
型定義の一部のパッケージ（@types/prop-types・@types/react・@types/react-dom・csstype）の
ファイルは、依存として宣言されているので置いていますが、アプリの本体には入っていません。
Electron と Chromium のライセンスはこのフォルダにはありません。配布物の
LICENSE.electron.txt と LICENSES.chromium.html にあります（macOS は
Nyoze.app/Contents/Resources/、Windows は Nyoze.exe のあるフォルダ）。
