import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
} from 'vitest';

import {
  Mp4OutputFormat,
  WebMOutputFormat,
} from 'mediabunny';

import { VideoConverter } from '../src/processors/video-converter.js';

const {
  mockInput,
  mockTarget,
  mockOutput,
  mockConversion,
  mockOutputOptions,
} = vi.hoisted(() => {
  const mockInput = {
    canRead: vi.fn(),
    getPrimaryVideoTrack: vi.fn(),
    dispose: vi.fn(),
  };

  const mockTarget = {
    buffer: new Uint8Array([1, 2, 3]).buffer as ArrayBuffer | null,
  };

  const mockOutput = {
    state: 'started' as
      | 'pending'
      | 'started'
      | 'canceled'
      | 'finalizing'
      | 'finalized',
    getMimeType: vi.fn(),
    cancel: vi.fn(),
  };

  const mockConversion = {
    isValid: true,
    init: vi.fn(),
    execute: vi.fn(),
    cancel: vi.fn(),
    onProgress: null as
      | ((progress: number, processedTime: number) => unknown)
      | null,
  };

  const mockOutputOptions: { value: unknown } = {
    value: undefined,
  };

  return {
    mockInput,
    mockTarget,
    mockOutput,
    mockConversion,
    mockOutputOptions,
  };
});

vi.mock('mediabunny', () => ({
  ALL_FORMATS: 'ALL_FORMATS',

  BlobSource: class MockBlobSource {
    constructor(_file: File) {}
  },

  Input: class MockInput {
    canRead = mockInput.canRead;
    getPrimaryVideoTrack = mockInput.getPrimaryVideoTrack;
    dispose = mockInput.dispose;

    constructor(_options: unknown) {}
  },

  BufferTarget: class MockBufferTarget {
    constructor() {
      return mockTarget;
    }
  },

  Mp4OutputFormat: class MockMp4OutputFormat {},

  WebMOutputFormat: class MockWebMOutputFormat {},

  Output: class MockOutput {
    get state() {
      return mockOutput.state;
    }

    getMimeType = mockOutput.getMimeType;
    cancel = mockOutput.cancel;

    constructor(options: unknown) {
      mockOutputOptions.value = options;
    }
  },

  Conversion: class MockConversion {
    static init = mockConversion.init;
  },
}));

function createContext(signal = new AbortController().signal) {
  const cleanups: Array<() => void | Promise<void>> = [];

  const context = {
    signal,
    onProgress: vi.fn(),
    onCleanup: vi.fn(
      (cleanup: () => void | Promise<void>) => {
        cleanups.push(cleanup);
      },
    ),
  };

  return { context, cleanups };
}

async function runCleanups(
  cleanups: Array<() => void | Promise<void>>,
) {
  for (const cleanup of [...cleanups].reverse()) {
    await cleanup();
  }
}

function createVideoFile() {
  return new File(
    ['video content'],
    'demo.mp4',
    { type: 'video/mp4' },
  );
}

describe('VideoConverter', () => {
  let converter: VideoConverter;

  beforeEach(() => {
    vi.clearAllMocks();

    converter = new VideoConverter();

    mockTarget.buffer = new Uint8Array([1, 2, 3]).buffer;
    mockOutput.state = 'started';
    mockOutputOptions.value = undefined;

    mockInput.dispose.mockResolvedValue(undefined);
    mockInput.canRead.mockResolvedValue(true);
    mockInput.getPrimaryVideoTrack.mockResolvedValue({});

    mockOutput.getMimeType.mockResolvedValue('video/mp4');

    mockOutput.cancel.mockImplementation(async () => {
      mockOutput.state = 'canceled';
    });

    mockConversion.isValid = true;
    mockConversion.onProgress = null;

    mockConversion.init.mockResolvedValue(mockConversion);

    mockConversion.execute.mockImplementation(async () => {
      mockConversion.onProgress?.(0.5, 5);
      mockOutput.state = 'finalized';
    });

    mockConversion.cancel.mockResolvedValue(undefined);
  });

  describe('格式转换', () => {
    it('应该生成 MP4 Blob', async () => {
      const { context, cleanups } = createContext();

      const result = await converter.convert(
        createVideoFile(),
        { format: 'mp4' },
        context,
      );

      expect(result).toBeInstanceOf(Blob);
      expect(result.type).toBe('video/mp4');
      expect(result.size).toBe(3);

      const options = mockOutputOptions.value as {
        format: unknown;
        target: unknown;
      };

      expect(options.format).toBeInstanceOf(Mp4OutputFormat);
      expect(mockConversion.init).toHaveBeenCalledWith(
        expect.objectContaining({
          tracks: 'primary',
        }),
      );

      await runCleanups(cleanups);
    });

    it('应该生成 WebM Blob', async () => {
      mockOutput.getMimeType.mockResolvedValue('video/webm');

      const { context, cleanups } = createContext();

      const result = await converter.convert(
        createVideoFile(),
        { format: 'webm' },
        context,
      );

      expect(result).toBeInstanceOf(Blob);
      expect(result.type).toBe('video/webm');

      const options = mockOutputOptions.value as {
        format: unknown;
      };

      expect(options.format).toBeInstanceOf(WebMOutputFormat);

      await runCleanups(cleanups);
    });

    it('应该报告转换进度', async () => {
      const { context, cleanups } = createContext();

      await converter.convert(
        createVideoFile(),
        { format: 'mp4' },
        context,
      );

      expect(context.onProgress).toHaveBeenCalledWith(50);

      await runCleanups(cleanups);
    });
  });

  describe('参数和输入校验', () => {
    it('不支持的格式应该抛出异常', async () => {
      const { context } = createContext();

      await expect(
        converter.convert(
          createVideoFile(),
          { format: 'avi' as 'mp4' },
          context,
        ),
      ).rejects.toThrow('不支持的视频输出格式');

      expect(mockInput.canRead).not.toHaveBeenCalled();
    });

    it('无法读取输入文件时应该抛出异常', async () => {
      mockInput.canRead.mockResolvedValue(false);

      const { context } = createContext();

      await expect(
        converter.convert(
          createVideoFile(),
          { format: 'mp4' },
          context,
        ),
      ).rejects.toThrow('无法读取该媒体文件');
    });

    it('没有视频轨道时应该抛出异常', async () => {
      mockInput.getPrimaryVideoTrack.mockResolvedValue(null);

      const { context } = createContext();

      await expect(
        converter.convert(
          createVideoFile(),
          { format: 'mp4' },
          context,
        ),
      ).rejects.toThrow('没有找到视频轨道');
    });

    it('转换无效时应该抛出异常', async () => {
      mockConversion.isValid = false;

      const { context } = createContext();

      await expect(
        converter.convert(
          createVideoFile(),
          { format: 'mp4' },
          context,
        ),
      ).rejects.toThrow('当前媒体轨道无法转换为目标格式');
    });

    it('没有生成输出文件时应该抛出异常', async () => {
      mockTarget.buffer = null;

      const { context } = createContext();

      await expect(
        converter.convert(
          createVideoFile(),
          { format: 'mp4' },
          context,
        ),
      ).rejects.toThrow('没有生成输出文件');
    });
  });

  describe('取消和资源清理', () => {
    it('任务开始前已取消时不应该初始化转换', async () => {
      const controller = new AbortController();
      controller.abort();

      const { context } = createContext(controller.signal);

      await expect(
        converter.convert(
          createVideoFile(),
          { format: 'mp4' },
          context,
        ),
      ).rejects.toThrow('任务已取消');

      expect(mockConversion.init).not.toHaveBeenCalled();
    });

    it('执行过程中取消时应该调用转换器取消方法', async () => {
      const controller = new AbortController();

      mockConversion.execute.mockImplementation(async () => {
        controller.abort();
        await Promise.resolve();
      });

      const { context, cleanups } = createContext(controller.signal);

      await expect(
        converter.convert(
          createVideoFile(),
          { format: 'mp4' },
          context,
        ),
      ).rejects.toThrow('任务已取消');

      expect(mockConversion.cancel).toHaveBeenCalledTimes(1);

      await runCleanups(cleanups);
    });
    
    it('底层取消方法同步抛错时仍然应该清理输入输出资源', async () => {
      const controller = new AbortController();

      mockConversion.execute.mockImplementation(async () => {
        controller.abort();
        await Promise.resolve();
      });

      mockConversion.cancel.mockImplementation(() => {
        throw new Error('同步取消失败');
      });

      const { context, cleanups } = createContext(controller.signal);

      await expect(
        converter.convert(
          createVideoFile(),
          { format: 'mp4' },
          context,
        ),
      ).rejects.toThrow();

      await runCleanups(cleanups);

      // 取消方法只调用一次
      expect(mockConversion.cancel).toHaveBeenCalledTimes(1);

      // 即使取消同步抛错，输出和输入资源仍应释放
      expect(mockOutput.cancel).toHaveBeenCalledTimes(1);
      expect(mockInput.dispose).toHaveBeenCalledTimes(1);
    });
    
    it('执行失败时应该清理输出资源', async () => {
      mockConversion.execute.mockRejectedValue(
        new Error('转换执行失败'),
      );

      const { context, cleanups } = createContext();

      await expect(
        converter.convert(
          createVideoFile(),
          { format: 'mp4' },
          context,
        ),
      ).rejects.toThrow('转换执行失败');

      await runCleanups(cleanups);

      expect(mockOutput.cancel).toHaveBeenCalled();
      expect(mockInput.dispose).toHaveBeenCalled();
    });

    it('转换成功后不应该取消已完成的输出', async () => {
      const { context, cleanups } = createContext();

      await converter.convert(
        createVideoFile(),
        { format: 'mp4' },
        context,
      );

      await runCleanups(cleanups);

      expect(mockOutput.cancel).not.toHaveBeenCalled();
      expect(mockInput.dispose).toHaveBeenCalled();
    });
    it('取消尚未完成时应该等待转换资源释放后再清理输入输出', async () => {
      const controller = new AbortController();
      const { context, cleanups } = createContext(controller.signal);

      let resolveCancel!: () => void;

      mockConversion.cancel.mockImplementation(
        () =>
          new Promise<void>((resolve) => {
            resolveCancel = () => {
              mockOutput.state = 'canceled';
              resolve();
            };
          }),
      );

      let resolveExecute!: () => void;

      mockConversion.execute.mockImplementation(
        () =>
          new Promise<void>((resolve) => {
            resolveExecute = resolve;
          }),
      );

      const convertPromise = converter.convert(
        createVideoFile(),
        { format: 'mp4' },
        context,
      );

      // 等待转换进入 execute 阶段
      await vi.waitFor(() => {
        expect(mockConversion.execute).toHaveBeenCalled();
      });

      controller.abort();

      // 等待取消方法被调用
      await vi.waitFor(() => {
        expect(mockConversion.cancel).toHaveBeenCalledTimes(1);
      });

      // 模拟底层转换结束
      resolveExecute();

      await expect(convertPromise).rejects.toMatchObject({
        name: 'AbortError',
      });

      // 开始执行任务清理，但取消 Promise 仍未完成
      const cleanupPromise = runCleanups(cleanups);

      await Promise.resolve();

      expect(mockOutput.cancel).not.toHaveBeenCalled();
      expect(mockInput.dispose).not.toHaveBeenCalled();

      // 允许底层取消完成
      resolveCancel();

      await cleanupPromise;

      expect(mockOutput.cancel).not.toHaveBeenCalled();
      expect(mockInput.dispose).toHaveBeenCalledTimes(1);
    });
  });
});
