import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  Conversion,
  Input,
  Mp4OutputFormat,
  Output,
  WebMOutputFormat,
} from 'mediabunny';

import type {
  TaskExecutorContext,
} from '@xinmark/media-core';

/**
 * 支持的视频输出格式
 */
export type VideoOutputFormat = 'mp4' | 'webm';

/**
 * 视频格式转换参数
 */
export interface VideoConvertOptions {
  format: VideoOutputFormat;
}

/**
 * 视频格式转换器
 *
 * 使用 Mediabunny 将输入视频转换为指定容器格式，
 * 通过 media-core 的任务上下文管理进度、取消和资源清理。
 */
export class VideoConverter {
  async convert(
    file: File,
    options: VideoConvertOptions,
    context: TaskExecutorContext,
  ): Promise<Blob> {
    const { format } = options;
    const { signal, onProgress, onCleanup } = context;

    if (format !== 'mp4' && format !== 'webm') {
      throw new TypeError(`不支持的视频输出格式：${format}`);
    }

    const throwIfAborted = () => {
      if (signal.aborted) {
        throw new DOMException('任务已取消', 'AbortError');
      }
    };

    throwIfAborted();

    const input = new Input({
      formats: ALL_FORMATS,
      source: new BlobSource(file),
    });

    onCleanup(() => input.dispose());

    const readable = await input.canRead();
    throwIfAborted();

    if (!readable) {
      throw new Error('无法读取该媒体文件');
    }

    const videoTrack = await input.getPrimaryVideoTrack();
    throwIfAborted();

    if (!videoTrack) {
      throw new Error('没有找到视频轨道');
    }

    const target = new BufferTarget();

    const output = new Output({
      format:
        format === 'mp4'
          ? new Mp4OutputFormat()
          : new WebMOutputFormat(),
      target,
    });

    onCleanup(async () => {
      if (
        output.state !== 'finalized' &&
        output.state !== 'canceled'
      ) {
        await output.cancel();
      }
    });

    const conversion = await Conversion.init({
      input,
      output,
      tracks: 'primary',
    });

    let cancelPromise: Promise<void> | undefined;

    const cancelConversion = (): Promise<void> => {
      if (!cancelPromise) {
        try {
          cancelPromise = conversion.cancel();
        } catch (error) {
          cancelPromise = Promise.reject(error);
        }
      }

      return cancelPromise;
    };

    const handleAbort = () => {
      void cancelConversion().catch(() => {});
    };

    const removeAbortListener = () => {
      signal.removeEventListener('abort', handleAbort);
    };

    signal.addEventListener('abort', handleAbort, {
      once: true,
    });

    // 等待转换取消完成后，再继续清理 Output 和 Input
    onCleanup(async () => {
      removeAbortListener();

      if (cancelPromise) {
        await cancelPromise.catch(() => {
          // 取消失败不能阻断后续资源清理
        });
      }
    });

    if (signal.aborted) {
      await cancelConversion();
      throwIfAborted();
    }

    if (!conversion.isValid) {
      throw new Error('当前媒体轨道无法转换为目标格式');
    }

    conversion.onProgress = (progress) => {
      if (!Number.isFinite(progress)) return;

      const normalizedProgress = Math.max(
        0,
        Math.min(100, progress * 100),
      );

      onProgress(normalizedProgress);
    };

    try {
      await conversion.execute();
    } finally {
      removeAbortListener();
    }

    throwIfAborted();

    const buffer = target.buffer;

    if (!buffer) {
      throw new Error('视频转换完成，但没有生成输出文件');
    }

    const mimeType = await output.getMimeType();
    throwIfAborted();

    return new Blob([buffer], { type: mimeType });
  }
}
