import {
  useEffect,
  useRef,
  useState,
} from 'react';

import type {
  Dispatch,
  SetStateAction,
} from 'react';

import type {
  VideoOutputFormat,
} from '@xinmark/media-engine';

import type {
  useMediaTasks,
} from './use-media-tasks';

import { saveProject } from '@/lib/project-storage';

type MediaEngineInstance = ReturnType<typeof useMediaTasks>['engine'];

interface UseVideoConvertTaskOptions {
  engine: MediaEngineInstance;
  file: File | null;
  format: VideoOutputFormat;
  setError: Dispatch<SetStateAction<string>>;
}

export function useVideoConvertTask({
  engine,
  file,
  format,
  setError,
}: UseVideoConvertTaskOptions) {
  const [convertedUrl, setConvertedUrl] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [currentTaskId, setCurrentTaskId] = useState<string | null>(null);
  const [saveWarning, setSaveWarning] = useState('');

  const isSubmittingRef = useRef(false);
  const activeTaskIdRef = useRef<string | null>(null);
  const requestIdRef = useRef(0);
  const mountedRef = useRef(true);

  // 清理预览 URL
  useEffect(() => {
    if (!convertedUrl) return;

    return () => {
      URL.revokeObjectURL(convertedUrl);
    };
  }, [convertedUrl]);

  // 组件卸载时取消任务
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
          console.error('组件卸载时取消转换任务失败:', error);
        }
      }

      activeTaskIdRef.current = null;
      isSubmittingRef.current = false;
    };
  }, [engine]);

  // 文件切换时取消旧任务
  useEffect(() => {
    return () => {
      if (!mountedRef.current) return;

      requestIdRef.current += 1;

      const taskId = activeTaskIdRef.current;

      if (taskId) {
        try {
          engine.cancelTask(taskId);
        } catch (error) {
          console.error('切换文件时取消转换任务失败:', error);
        }
      }

      activeTaskIdRef.current = null;
      isSubmittingRef.current = false;

      setCurrentTaskId(null);
      setIsProcessing(false);
      setConvertedUrl('');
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
      console.error('取消视频转换任务失败:', error);
    }
  }

  async function handleCreateTask() {
    if (!file || isSubmittingRef.current) return;

    if (!file.type.startsWith('video/')) {
      setError('目前只支持视频格式转换');
      return;
    }

    isSubmittingRef.current = true;

    const requestId = ++requestIdRef.current;

    setError('');
    setSaveWarning('');
    setConvertedUrl('');
    setIsProcessing(true);

    try {
      const execution = engine.convertVideo(file, { format });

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
      setConvertedUrl(url);

      const now = Date.now();

      try {
        await saveProject({
          id: crypto.randomUUID(),
          taskId,
          name: `${file.name} - ${format.toUpperCase()} 转换`,
          type: 'video-convert',
          sourceName: file.name,
          createdAt: now,
          updatedAt: now,
          status: 'completed',
          parameters: {
            format,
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
            '视频转换成功，但项目保存失败。请检查浏览器存储空间或权限。',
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
          err instanceof Error ? err.message : '视频格式转换失败',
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
    convertedUrl,
    isProcessing,
    currentTaskId,
    saveWarning,
    handleCreateTask,
    cancelCurrentTask,
  };
}