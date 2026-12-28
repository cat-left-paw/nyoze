import { build as viteBuild, defineConfig, type Plugin } from 'vite'
import path from 'node:path'
import electron from 'vite-plugin-electron/simple'
import electronEntries from 'vite-plugin-electron'
import react from '@vitejs/plugin-react'

/**
 * PUBLICATION-EXPORT-PV-1a: PDF のプレビューの窓の preload（`electron/exportPreviewPreload.ts`）を、編集の窓の preload と
 * 別の build で `dist-electron/exportPreviewPreload.mjs` へ出す。編集の窓の preload と同じ出力の形（`cjs`・1 つのファイル。
 * sandbox の preload は `require` しか使えず、分割できない）。1 つの build に入口を 2 つ置くと、1 つのファイルにまとめる
 * 指定（`inlineDynamicImports`）と両立しないため、build を分ける。
 */
function exportPreviewPreloadBuild() {
  return electronEntries({
    // `npm run dev` で、この build が終わっても Electron を起動・再読み込みしない。Electron を起動するのは下の
    // `electron()`（main と編集の窓の preload が揃ったとき）だけにする。この plugin は別の instance なので、
    // `args.reload()` を呼ぶと、main の build より先に終わったときに Electron を余分に起動し、変更のたびに編集の窓も
    // 読み直す。プレビューの窓は開くたびにこのファイルを読むので、次に開いた窓から新しい preload になる（レビュー担当）。
    onstart() {},
    vite: {
      build: {
        rollupOptions: {
          input: path.join(__dirname, 'electron/exportPreviewPreload.ts'),
          output: {
            format: 'cjs',
            inlineDynamicImports: true,
            entryFileNames: '[name].mjs',
            chunkFileNames: '[name].mjs',
            assetFileNames: '[name].[ext]',
          },
        },
      },
    },
  })
}

/**
 * PUBLICATION-EXPORT-PV-1c 追記 1: PDF のプレビューの上の帯のチップを描く透明な view の preload
 * （`electron/exportPreviewTooltipPreload.ts`）を `dist-electron/exportPreviewTooltipPreload.mjs` へ出す。上の preload と同じ
 * 理由で別の build にし、同じく Electron を起動・再読み込みしない。
 */
function exportPreviewTooltipPreloadBuild() {
  return electronEntries({
    onstart() {},
    vite: {
      build: {
        rollupOptions: {
          input: path.join(__dirname, 'electron/exportPreviewTooltipPreload.ts'),
          output: {
            format: 'cjs',
            inlineDynamicImports: true,
            entryFileNames: '[name].mjs',
            chunkFileNames: '[name].mjs',
            assetFileNames: '[name].[ext]',
          },
        },
      },
    },
  })
}

/**
 * PUBLICATION-EXPORT-S5a: 印刷のホストのページ（2 つ目の入口 `print-host.html`）を `dist/print-host/` へ build する。
 *
 * - エディタの renderer の build（`index.html`）とは別の build にする。エディタの bundle は変わらず、Vivliostyle
 *   Core はホストの bundle にだけ入る。`dist/print-host/` の中身が、そのまま印刷用の protocol が返してよい
 *   ホストのファイルの全部になる（`electron/pdfPrintWindow.ts`）。
 * - `vite build` の最後と、`npm run dev`（dev server の起動の前）の両方で、同じ設定で build する。印刷用の
 *   session は外（localhost の dev server を含む）へ出ないので、dev でも main は disk のこのフォルダから読む。
 *   E2E・packaged（asar の中の `dist/print-host/`）も同じファイルを読む。
 */
function printHostBuild(): Plugin[] {
  const run = async (): Promise<void> => {
    await viteBuild({
      configFile: false,
      root: __dirname,
      base: './',
      logLevel: 'warn',
      publicDir: false,
      build: {
        outDir: 'dist/print-host',
        emptyOutDir: true,
        sourcemap: false,
        // ホストは 1 つの script だけ。preload の polyfill（inline の script にはならないが不要）を入れない。
        modulePreload: false,
        rollupOptions: { input: path.join(__dirname, 'print-host.html') },
      },
    })
  }
  return [
    { name: 'nyoze-print-host:build', apply: 'build', closeBundle: run },
    { name: 'nyoze-print-host:serve', apply: 'serve', configureServer: run },
  ]
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    printHostBuild(),
    exportPreviewPreloadBuild(),
    exportPreviewTooltipPreloadBuild(),
    electron({
      main: {
        // Shortcut of `build.lib.entry`.
        entry: 'electron/main.ts',
      },
      preload: {
        // Shortcut of `build.rollupOptions.input`.
        // Preload scripts may contain Web assets, so use the `build.rollupOptions.input` instead `build.lib.entry`.
        input: path.join(__dirname, 'electron/preload.ts'),
      },
      // Ployfill the Electron and Node.js API for Renderer process.
      // If you want use Node.js in Renderer process, the `nodeIntegration` needs to be enabled in the Main process.
      // See 👉 https://github.com/electron-vite/vite-plugin-electron-renderer
      renderer: process.env.NODE_ENV === 'test'
        // https://github.com/electron-vite/vite-plugin-electron-renderer/issues/78#issuecomment-2053600808
        ? undefined
        : {},
    }),
  ],
})
