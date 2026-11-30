
'use client';

import {
  createContext,
  useContext,
  useEffect,
  useState,
} from 'react';

import type { ReactNode } from 'react';
import type { MediaTask } from '@xinmark/media-core';
import { MediaEngine } from '@xinmark/media-engine';

interface MediaTaskContextValue {
  engine: MediaEngine;
  tasks: MediaTask[];
  cancelTask: (taskId: string) => void;
  clearFinishedTasks: () => number;
}

const MediaTaskContext =
  createContext<MediaTaskContextValue | null>(null);

export function MediaTaskProvider({
  children,
}: {
  children: ReactNode;
}) {
  // 整个应用只创建一个媒体引擎实例
  const [engine] = useState(() => new MediaEngine());

  const [tasks, setTasks] = useState<MediaTask[]>([]);

  useEffect(() => {
    const unsubscribe = engine.subscribe((nextTasks) => {
      setTasks(nextTasks);
    });

    return unsubscribe;
  }, [engine]);

  function cancelTask(taskId: string) {
    engine.cancelTask(taskId);
  }

  function clearFinishedTasks() {
    return engine.clearFinishedTasks();
  }
  return (
    <MediaTaskContext.Provider
      value={{
        engine,
        tasks,
        cancelTask,
        clearFinishedTasks,
      }}
    >
      {children}
    </MediaTaskContext.Provider>
  );
}

export function useMediaTasks() {
  const context = useContext(MediaTaskContext);

  if (!context) {
    throw new Error(
      'useMediaTasks 必须在 MediaTaskProvider 内部使用',
    );
  }

  return context;
}
