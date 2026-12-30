/**
 * PUBLICATION-EXPORT-PV-1a・PV-1b: PDF のプレビューの窓（UI）の preload。編集の窓の preload（`preload.ts`）は使い回さない。
 *
 * 持つのは、プレビューに要る channel（状態を読む・状態を受ける・操作の要求・中身の矩形、PV-1b で足した書き出す・書き出しの
 * キャンセル・書き出しの進み具合の受け取り、PV-1c 追記 1 で足した上の帯のチップを出す・消す（send だけ）、PV-4b で足した EPUB の
 * 表紙を選ぶ（引数なし））と、実行している OS
 * （`process.platform`。窓の上の帯の左右の予約に使う）だけ。設定の変更・読み直し・既定として保存は操作の要求（`command`）の種類。
 * fs・設定の書き込み・メニューの IPC は持たない（既定として保存は、main が開いた編集の窓へ頼む。設定の書き手は編集の窓
 * だけ）。中身（組んだページの view）は main が持ち、この窓からは触れない。
 */
import { contextBridge, ipcRenderer } from 'electron'
import {
  EXPORT_PREVIEW_CHANNELS,
  EXPORT_PREVIEW_PROGRESS_CHANNEL,
  type ExportPreviewBridge,
  type ExportPreviewExportProgress,
  type ExportPreviewState,
} from '../src/ui/export-preview/exportPreviewProtocol'

const bridge: ExportPreviewBridge = {
  getState: () => ipcRenderer.invoke(EXPORT_PREVIEW_CHANNELS.getState),
  command: (command) => ipcRenderer.invoke(EXPORT_PREVIEW_CHANNELS.command, command),
  setContentBounds: (bounds) => ipcRenderer.send(EXPORT_PREVIEW_CHANNELS.setContentBounds, bounds),
  onState: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, state: ExportPreviewState) => listener(state)
    ipcRenderer.on(EXPORT_PREVIEW_CHANNELS.state, handler)
    return () => {
      ipcRenderer.removeListener(EXPORT_PREVIEW_CHANNELS.state, handler)
    }
  },
  exportPdf: () => ipcRenderer.invoke(EXPORT_PREVIEW_CHANNELS.exportPdf),
  // PV-4a: Web Book のタブの「出力」（同じ channel。main が窓の今の形で分け、引数を検査する）。
  exportWebBook: (args) => ipcRenderer.invoke(EXPORT_PREVIEW_CHANNELS.exportPdf, args),
  // PV-4b: EPUB のタブの「出力」（同じ channel。引数なし）と、表紙を選ぶ（引数なし。答えは名前・大きさ・失敗の理由だけ）。
  exportEpub: () => ipcRenderer.invoke(EXPORT_PREVIEW_CHANNELS.exportPdf),
  chooseEpubCover: () => ipcRenderer.invoke(EXPORT_PREVIEW_CHANNELS.chooseEpubCover),
  actOnExportedFile: (request) => ipcRenderer.invoke(EXPORT_PREVIEW_CHANNELS.actOnExportedFile, request),
  cancelExport: (jobId) => ipcRenderer.invoke(EXPORT_PREVIEW_CHANNELS.cancelExport, jobId),
  onExportProgress: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, progress: ExportPreviewExportProgress) => listener(progress)
    ipcRenderer.on(EXPORT_PREVIEW_PROGRESS_CHANNEL, handler)
    return () => {
      ipcRenderer.removeListener(EXPORT_PREVIEW_PROGRESS_CHANNEL, handler)
    }
  },
  platform: process.platform,
  tooltip: (request) => ipcRenderer.send(EXPORT_PREVIEW_CHANNELS.tooltip, request),
}

contextBridge.exposeInMainWorld('nyozeExportPreview', bridge)
