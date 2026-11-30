
import {
  useEffect,
  useRef,
  useState,
} from 'react';

import type {
  Dispatch,
  SetStateAction,
} from 'react';

import type { useMediaTasks } from './use-media-tasks';

import { saveProject } from '@/lib/project-storage';

type MediaEngineInstance = ReturnType<typeof useMediaTasks>['engine'];

interface UseVideoTrimTaskOptions {
  engine: MediaEngineInstance;
  file: File | null;
  videoDuration: number;
  trimStart: string;
  trimEnd: string;
  setError: Dispatch<SetStateAction<string>>;
}

export function useVideoTrimTask({
  engine,
  file,
  videoDuration,
  trimStart,
  trimEnd,
  setError,
}: UseVideoTrimTaskOptions) {
  const [trimmedUrl, setTrimmedUrl] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [currentTaskId, setCurrentTaskId] = useState<string | null>(null);
  const [saveWarning, setSaveWarning] = useState('');

  const isSubmittingRef = useRef(false);
  const activeTaskIdRef = useRef<string | null>(null);
  const requestIdRef = useRef(0);
  const mountedRef = useRef(true);

  // 清理预览 URL
  useEffect(() => {
    if (!trimmedUrl) return;

    return () => {
      URL.revokeObjectURL(trimmedUrl);
    };
  }, [trimmedUrl]);

  // 组件生命周期：负责挂载状态和卸载清理
  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
      requestIdRef.current += 1;

      const taskId = activeTaskIdRef.current;

      if (taskId) {
        try {
          engine.cancelTask(taskId);
        } catch (error) {
          console.error('组件卸载时取消任务失败:', error);
        }
      }

      activeTaskIdRef.current = null;
      isSubmittingRef.current = false;
    };
  }, [engine]);

  // 文件切换：取消旧任务并重置旧文件的处理状态
  useEffect(() => {
    return () => {
      // 组件卸载时由上面的生命周期 Effect 负责清理
      if (!mountedRef.current) return;

      requestIdRef.current += 1;

      const taskId = activeTaskIdRef.current;

      if (taskId) {
        try {
          engine.cancelTask(taskId);
        } catch (error) {
          console.error('切换文件时取消任务失败:', error);
        }
      }

      activeTaskIdRef.current = null;
      isSubmittingRef.current = false;

      setCurrentTaskId(null);
      setIsProcessing(false);
      setTrimmedUrl('');
      setSaveWarning('');
    };
  }, [file, engine]);

  function cancelCurrentTask() {
    const taskId = activeTaskIdRef.current;

    if (!taskId) return;

    requestIdRef.current += 1;
    activeTaskIdRef.current = null;
    isSubmittingRef.current = false;

    setCurrentTaskId(null);
    setIsProcessing(false);

    try {
      engine.cancelTask(taskId);
    } catch (error) {
      console.error('取消视频裁剪任务失败:', error);
    }
  }

  async function handleCreateTask() {
    if (!file || isSubmittingRef.current) return;

    if (!file.type.startsWith('video/')) {
      setError('目前只支持视频裁剪');
      return;
    }

    if (trimStart.trim() === '' || trimEnd.trim() === '') {
      setError('请输入正确的裁剪起止时间');
      return;
    }

    const start = Number(trimStart);
    const end = Number(trimEnd);

    if (
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      start < 0 ||
      end <= start
    ) {
      setError('请输入正确的裁剪起止时间');
      return;
    }

    if (end > videoDuration) {
      setError(
        `结束时间不能超过视频总时长 ${videoDuration.toFixed(2)} 秒`,
      );
      return;
    }

    isSubmittingRef.current = true;

    const requestId = ++requestIdRef.current;

    setError('');
    setSaveWarning('');
    setTrimmedUrl('');
    setIsProcessing(true);

    try {
      const execution = engine.trimVideo(file, { start, end });

      const taskId = execution.task.id;

      activeTaskIdRef.current = taskId;
      setCurrentTaskId(taskId);

      const result = await execution.result;

      if (
        !mountedRef.current ||
        requestId !== requestIdRef.current
      ) {
        return;
      }

      const url = URL.createObjectURL(result);
      setTrimmedUrl(url);

      const now = Date.now();

      try {
        await saveProject({
          id: crypto.randomUUID(),
          taskId,
          name: `${file.name} - 裁剪`,
          type: 'video-trim',
          sourceName: file.name,
          createdAt: now,
          updatedAt: now,
          status: 'completed',
          parameters: {
            start,
            end,
          },
          outputBlob: result,
        });
      } catch (storageError) {
        console.error('项目保存失败:', storageError);

        if (
          mountedRef.current &&
          requestId === requestIdRef.current
        ) {
          setSaveWarning(
            '视频裁剪成功，但项目保存失败。请检查浏览器存储空间或权限。',
          );
        }
      }
    } catch (err) {
      if (
        err instanceof Error &&
        err.name === 'AbortError'
      ) {
        return;
      }

      if (
        mountedRef.current &&
        requestId === requestIdRef.current
      ) {
        setError(
          err instanceof Error ? err.message : '视频裁剪失败',
        );
      }
    } finally {
      if (requestId === requestIdRef.current) {
        activeTaskIdRef.current = null;
        isSubmittingRef.current = false;

        if (mountedRef.current) {
          setCurrentTaskId(null);
          setIsProcessing(false);
        }
      }
    }
  }

  return {
    trimmedUrl,
    isProcessing,
    currentTaskId,
    saveWarning,
    handleCreateTask,
    cancelCurrentTask,
  };
}
