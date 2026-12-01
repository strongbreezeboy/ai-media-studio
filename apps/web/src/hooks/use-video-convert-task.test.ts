import type { Dispatch, SetStateAction } from 'react';
import type { Mock } from 'vitest';
import type { MediaEngine, MediaTaskExecution } from '@xinmark/media-engine';
import { act, renderHook } from '@testing-library/react';
import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { useVideoConvertTask } from './use-video-convert-task';

import { saveProject } from '@/lib/project-storage';

// Mock 项目存储，避免测试真实 IndexedDB
vi.mock('@/lib/project-storage', () => ({
  saveProject: vi.fn(),
}));

type MockEngine = MediaEngine & {
  convertVideo: Mock<MediaEngine['convertVideo']>;
  cancelTask: Mock<MediaEngine['cancelTask']>;
};

function createMockEngine(): MockEngine {
  return {
    convertVideo: vi.fn<MediaEngine['convertVideo']>(),
    cancelTask: vi.fn<MediaEngine['cancelTask']>(),
  } as unknown as MockEngine;
}

function createExecution(
  result: Promise<Blob>,
  taskId = 'task-001',
): MediaTaskExecution<Blob> {
  const now = Date.now();

  return {
    task: {
      id: taskId,
      type: 'video-convert',
      status: 'processing',
      progress: 0,
      createdAt: now,
      updatedAt: now,
    },
    result,
  };
}

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;

  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return {
    promise,
    resolve,
    reject,
  };
}


describe('useVideoConvertTask', () => {
  const mockFile = new File(
    ['video-content'],
    'demo.mp4',
    { type: 'video/mp4' },
  );

  let engine: MockEngine;
  let setError: Dispatch<SetStateAction<string>>;

  beforeEach(() => {
    vi.clearAllMocks();

    engine = createMockEngine();
    setError = vi.fn();

    vi.mocked(saveProject).mockResolvedValue();
  });

  it('转换成功后应该生成预览 URL 并保存项目', async () => {
    const result = new Blob(['converted-video'], {
      type: 'video/mp4',
    });
    const resultUrl = 'blob:converted-video';

    const createObjectURL = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue(resultUrl);

    const revokeObjectURL = vi
      .spyOn(URL, 'revokeObjectURL')
      .mockImplementation(() => {});

    engine.convertVideo.mockReturnValue(
      createExecution(Promise.resolve(result)),
    );

    const { result: hook, unmount } = renderHook(() =>
      useVideoConvertTask({
        engine,
        file: mockFile,
        format: 'mp4',
        setError,
      }),
    );

    await act(async () => {
      await hook.current.handleCreateTask();
    });

    expect(engine.convertVideo).toHaveBeenCalledWith(
      mockFile,
      { format: 'mp4' },
    );

    expect(createObjectURL).toHaveBeenCalledWith(result);
    expect(hook.current.convertedUrl).toBe(resultUrl);
    expect(hook.current.isProcessing).toBe(false);
    expect(hook.current.currentTaskId).toBeNull();

    expect(saveProject).toHaveBeenCalledWith(
      expect.objectContaining({
        taskId: 'task-001',
        name: 'demo.mp4 - MP4 转换',
        type: 'video-convert',
        sourceName: 'demo.mp4',
        status: 'completed',
        parameters: { format: 'mp4' },
        outputBlob: result,
      }),
    );

    expect(setError).toHaveBeenCalledWith('');

    unmount();

    expect(revokeObjectURL).toHaveBeenCalledWith(resultUrl);
  });

  it('转换失败时应该显示错误信息', async () => {
    engine.convertVideo.mockReturnValue(
      createExecution(
        Promise.reject(new Error('视频转换失败')),
      ),
    );

    const { result: hook } = renderHook(() =>
      useVideoConvertTask({
        engine,
        file: mockFile,
        format: 'webm',
        setError,
      }),
    );

    await act(async () => {
      await hook.current.handleCreateTask();
    });

    expect(setError).toHaveBeenCalledWith('视频转换失败');
    expect(hook.current.isProcessing).toBe(false);
    expect(hook.current.currentTaskId).toBeNull();
  });

  it('项目保存失败时应该保留转换结果并显示警告', async () => {
    const result = new Blob(['converted-video'], {
      type: 'video/webm',
    });

    vi.spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:converted-video');

    vi.spyOn(console, 'error')
      .mockImplementation(() => {});

    engine.convertVideo.mockReturnValue(
      createExecution(Promise.resolve(result)),
    );

    vi.mocked(saveProject).mockRejectedValue(
      new Error('IndexedDB 保存失败'),
    );

    const { result: hook } = renderHook(() =>
      useVideoConvertTask({
        engine,
        file: mockFile,
        format: 'webm',
        setError,
      }),
    );

    await act(async () => {
      await hook.current.handleCreateTask();
    });

    expect(hook.current.convertedUrl).toBe(
      'blob:converted-video',
    );

    expect(hook.current.saveWarning).toContain(
      '视频转换成功，但项目保存失败',
    );

    expect(setError).not.toHaveBeenCalledWith(
      'IndexedDB 保存失败',
    );
  });

  it('非视频文件应该拒绝提交', async () => {
    const imageFile = new File(
      ['image-content'],
      'demo.png',
      { type: 'image/png' },
    );

    const { result: hook } = renderHook(() =>
      useVideoConvertTask({
        engine,
        file: imageFile,
        format: 'mp4',
        setError,
      }),
    );

    await act(async () => {
      await hook.current.handleCreateTask();
    });

    expect(setError).toHaveBeenCalledWith(
      '目前只支持视频格式转换',
    );

    expect(engine.convertVideo).not.toHaveBeenCalled();
  });

  it('任务执行期间重复提交不应该创建第二个任务', async () => {
    const deferred = createDeferred<Blob>();

    engine.convertVideo.mockReturnValue(
      createExecution(deferred.promise),
    );

    const { result: hook } = renderHook(() =>
      useVideoConvertTask({
        engine,
        file: mockFile,
        format: 'mp4',
        setError,
      }),
    );

    await act(async () => {
      void hook.current.handleCreateTask();
    });

    expect(engine.convertVideo).toHaveBeenCalledTimes(1);
    expect(hook.current.isProcessing).toBe(true);
    expect(hook.current.currentTaskId).toBe('task-001');

    await act(async () => {
      await hook.current.handleCreateTask();
    });

    expect(engine.convertVideo).toHaveBeenCalledTimes(1);

    await act(async () => {
      deferred.resolve(
        new Blob(['converted-video'], {
          type: 'video/mp4',
        }),
      );
    });
  });

  it('转换过程中取消任务应该停止处理并忽略取消错误', async () => {
    const deferred = createDeferred<Blob>();

    engine.convertVideo.mockReturnValue(
      createExecution(deferred.promise),
    );

    const { result: hook } = renderHook(() =>
      useVideoConvertTask({
        engine,
        file: mockFile,
        format: 'mp4',
        setError,
      }),
    );

    let taskPromise!: Promise<void>;

    act(() => {
      taskPromise = hook.current.handleCreateTask();
    });

    expect(hook.current.isProcessing).toBe(true);
    expect(hook.current.currentTaskId).toBe('task-001');

    act(() => {
      hook.current.cancelCurrentTask();
    });

    expect(engine.cancelTask).toHaveBeenCalledWith('task-001');
    expect(hook.current.isProcessing).toBe(false);
    expect(hook.current.currentTaskId).toBeNull();

    deferred.reject(
      new DOMException('任务已取消', 'AbortError'),
    );

    await act(async () => {
      await taskPromise;
    });

    expect(setError).not.toHaveBeenCalledWith('任务已取消');
  });

  it('转换过程中更换文件应该取消旧任务并忽略旧结果', async () => {
    const deferred = createDeferred<Blob>();
    const createObjectURL = vi.spyOn(URL, 'createObjectURL');

    engine.convertVideo.mockReturnValue(
      createExecution(deferred.promise),
    );

    const newFile = new File(
      ['new-video'],
      'new-demo.mp4',
      { type: 'video/mp4' },
    );

    const { result: hook, rerender } = renderHook(
      ({ file }) =>
        useVideoConvertTask({
          engine,
          file,
          format: 'mp4',
          setError,
        }),
      {
        initialProps: { file: mockFile },
      },
    );

    let taskPromise!: Promise<void>;

    act(() => {
      taskPromise = hook.current.handleCreateTask();
    });

    expect(hook.current.isProcessing).toBe(true);

    rerender({ file: newFile });

    expect(engine.cancelTask).toHaveBeenCalledWith('task-001');
    expect(hook.current.isProcessing).toBe(false);
    expect(hook.current.currentTaskId).toBeNull();

    deferred.resolve(
      new Blob(['old-converted-video'], {
        type: 'video/mp4',
      }),
    );

    await act(async () => {
      await taskPromise;
    });

    expect(createObjectURL).not.toHaveBeenCalled();
    expect(saveProject).not.toHaveBeenCalled();
  });

  it('组件卸载时应该取消任务并忽略后续结果', async () => {
    const deferred = createDeferred<Blob>();
    const createObjectURL = vi.spyOn(URL, 'createObjectURL');

    engine.convertVideo.mockReturnValue(
      createExecution(deferred.promise),
    );

    const { result: hook, unmount } = renderHook(() =>
      useVideoConvertTask({
        engine,
        file: mockFile,
        format: 'mp4',
        setError,
      }),
    );

    let taskPromise!: Promise<void>;

    act(() => {
      taskPromise = hook.current.handleCreateTask();
    });

    expect(hook.current.isProcessing).toBe(true);

    unmount();

    expect(engine.cancelTask).toHaveBeenCalledWith('task-001');

    deferred.resolve(
      new Blob(['converted-video'], {
        type: 'video/mp4',
      }),
    );

    await act(async () => {
      await taskPromise;
    });

    expect(createObjectURL).not.toHaveBeenCalled();
    expect(saveProject).not.toHaveBeenCalled();
  });
});
