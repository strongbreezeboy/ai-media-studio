import type { VideoOutputFormat } from '@xinmark/media-engine';

interface VideoInspectorPanelProps {
  videoDuration: number;
  trimStart: string;
  trimEnd: string;
  trimDuration: number;
  isProcessing: boolean;
  convertFormat: VideoOutputFormat;
  isConverting: boolean;
  onTrimStartChange: (value: string) => void;
  onTrimEndChange: (value: string) => void;
  onSeekVideo: (time: number) => void;
  onCreateTask: () => void;
  onConvertFormatChange: (value: VideoOutputFormat) => void;
  onConvert: () => void;
}

export function VideoInspectorPanel({
  videoDuration,
  trimStart,
  trimEnd,
  trimDuration,
  isProcessing,
  convertFormat,
  isConverting,
  onTrimStartChange,
  onTrimEndChange,
  onSeekVideo,
  onCreateTask,
  onConvertFormatChange,
  onConvert,
}: VideoInspectorPanelProps) {
  return (
    <aside className="rounded-2xl border border-slate-800 bg-[#101827] p-5">
      <div className="border-b border-slate-800 pb-4">
        <h2 className="text-base font-semibold text-slate-100">
          编辑参数
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          调整视频裁剪范围和输出格式
        </p>
      </div>

      <div className="mt-5 space-y-6">
        {/* 视频裁剪 */}
        <section className="space-y-6">
          <h3 className="text-sm font-semibold text-slate-200">
            视频裁剪
          </h3>

          {/* 开始时间 */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <label htmlFor="trim-start" className="text-sm text-slate-300">
                开始时间
              </label>

              <button
                type="button"
                onClick={() => onSeekVideo(Number(trimStart))}
                className="rounded-md bg-violet-500/10 px-3 py-1.5 text-xs text-violet-300 transition hover:bg-violet-500/20"
              >
                定位
              </button>
            </div>

            <input
              id="trim-start"
              type="number"
              min="0"
              max={videoDuration}
              step="0.1"
              value={trimStart}
              onChange={(event) => onTrimStartChange(event.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#080b14] px-3 py-2.5 text-sm text-white outline-none transition focus:border-violet-500"
            />

            <input
              type="range"
              min="0"
              max={videoDuration}
              step="0.1"
              value={Number(trimStart) || 0}
              onChange={(event) => onTrimStartChange(event.target.value)}
              className="mt-3 w-full cursor-pointer accent-violet-500"
              aria-label="调整裁剪开始时间"
            />
          </div>

          {/* 结束时间 */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <label htmlFor="trim-end" className="text-sm text-slate-300">
                结束时间
              </label>

              <button
                type="button"
                onClick={() => onSeekVideo(Number(trimEnd))}
                className="rounded-md bg-violet-500/10 px-3 py-1.5 text-xs text-violet-300 transition hover:bg-violet-500/20"
              >
                定位
              </button>
            </div>

            <input
              id="trim-end"
              type="number"
              min={Number(trimStart) + 0.1}
              max={videoDuration}
              step="0.1"
              value={trimEnd}
              onChange={(event) => onTrimEndChange(event.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#080b14] px-3 py-2.5 text-sm text-white outline-none transition focus:border-violet-500"
            />

            <input
              type="range"
              min="0"
              max={videoDuration}
              step="0.1"
              value={Number(trimEnd) || 0}
              onChange={(event) => onTrimEndChange(event.target.value)}
              className="mt-3 w-full cursor-pointer accent-violet-500"
              aria-label="调整裁剪结束时间"
            />
          </div>

          {/* 输出时长 */}
          <div className="rounded-xl border border-violet-500/20 bg-violet-500/5 p-4">
            <p className="text-xs text-slate-400">
              预计输出时长
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-violet-300">
              {trimDuration.toFixed(2)}
              <span className="ml-1 text-sm font-normal text-slate-400">
                秒
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={onCreateTask}
            disabled={isProcessing}
            className="w-full rounded-lg bg-gradient-to-r from-violet-600 to-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-violet-950/30 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isProcessing ? '正在裁剪...' : '开始裁剪'}
          </button>
        </section>

        {/* 视频格式转换 */}
        <section className="space-y-4 border-t border-slate-800 pt-5">
          <div>
            <h3 className="text-sm font-semibold text-slate-200">
              格式转换
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              将当前视频转换为指定格式
            </p>
          </div>

          <div>
            <label
              htmlFor="convert-format"
              className="mb-2 block text-sm text-slate-300"
            >
              输出格式
            </label>

            <select
              id="convert-format"
              value={convertFormat}
              onChange={(event) =>
                onConvertFormatChange(event.target.value as VideoOutputFormat)
              }
              className="w-full rounded-lg border border-slate-700 bg-[#080b14] px-3 py-2.5 text-sm text-white outline-none transition focus:border-violet-500"
            >
              <option value="mp4">MP4</option>
              <option value="webm">WebM</option>
            </select>
          </div>

          <button
            type="button"
            onClick={onConvert}
            disabled={isConverting}
            className="w-full rounded-lg border border-blue-500/30 bg-blue-500/10 px-5 py-3 text-sm font-semibold text-blue-300 transition hover:border-blue-400/60 hover:bg-blue-500/20 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isConverting ? '正在转换...' : '开始格式转换'}
          </button>
        </section>
      </div>
    </aside>
  );
}
