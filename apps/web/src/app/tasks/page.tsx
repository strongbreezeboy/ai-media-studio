
'use client';

import { useEffect, useRef, useState } from 'react';

import { useMediaTasks } from '@/hooks/use-media-tasks';
import { MediaTaskList } from '@/components/media-task-list';
import { RecentProjects } from '@/components/recent-projects';
import { TrimmedVideoResult } from '@/components/trimmed-video-result';

import { getProjectByTaskId } from '@/lib/project-storage';

type TaskFilter =
  | 'all'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'cancelled';

const filterOptions: { value: TaskFilter; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'processing', label: '处理中' },
  { value: 'completed', label: '已完成' },
  { value: 'failed', label: '失败' },
  { value: 'cancelled', label: '已取消' },
];

export default function TasksPage() {
  const {
    tasks,
    cancelTask,
    clearFinishedTasks,
  } = useMediaTasks();

  const [filter, setFilter] = useState<TaskFilter>('all');
  const [selectedResultUrl, setSelectedResultUrl] = useState('');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [resultError, setResultError] = useState('');
  const [loadingTaskId, setLoadingTaskId] = useState<string | null>(null);

  const requestIdRef = useRef(0);

  useEffect(() => {
    if (!selectedResultUrl) return;

    return () => {
      URL.revokeObjectURL(selectedResultUrl);
    };
  }, [selectedResultUrl]);

  async function handleViewResult(taskId: string) {
    const requestId = ++requestIdRef.current;

    setLoadingTaskId(taskId);
    setResultError('');

    try {
      const project = await getProjectByTaskId(taskId);

      if (requestId !== requestIdRef.current) return;

      if (!project?.outputBlob) {
        setResultError('没有找到该任务保存的视频结果');
        return;
      }

      const url = URL.createObjectURL(project.outputBlob);

      setSelectedResultUrl(url);
      setSelectedTaskId(taskId);
    } catch (error) {
      if (requestId !== requestIdRef.current) return;

      setResultError(
        error instanceof Error
          ? error.message
          : '读取视频结果失败',
      );
    } finally {
      if (requestId === requestIdRef.current) {
        setLoadingTaskId(null);
      }
    }
  }

  const processingCount = tasks.filter(
    (task) =>
      task.status === 'pending' || task.status === 'processing',
  ).length;

  const getFilterCount = (value: TaskFilter) => {
    switch (value) {
      case 'all':
        return tasks.length;
      case 'processing':
        return processingCount;
      default:
        return tasks.filter((task) => task.status === value).length;
    }
  };

  const filteredTasks = tasks.filter((task) => {
    if (filter === 'all') return true;

    if (filter === 'processing') {
      return task.status === 'pending' || task.status === 'processing';
    }

    return task.status === filter;
  });

  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-6">
      <header>
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-violet-400">
          AI MEDIA STUDIO
        </p>

        <h1 className="mt-2 text-2xl font-bold tracking-tight text-white">
          任务管理
        </h1>

        <p className="mt-2 text-sm text-slate-400">
          统一查看当前处理任务和历史项目
        </p>
      </header>

      <section className="rounded-xl border border-slate-800 bg-[#101827] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-white">
              当前任务
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              查看任务进度、状态和处理结果
            </p>
          </div>

          <div className="flex gap-3 text-xs text-slate-400">
            <span>{tasks.length} 个任务</span>
            <span>{processingCount} 个进行中</span>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          {filterOptions.map((option) => {
            const active = filter === option.value;

            return (
              <button
                key={option.value}
                type="button"
                onClick={() => setFilter(option.value)}
                className={`rounded-lg border px-4 py-2 text-sm transition-colors ${
                  active
                    ? 'border-violet-500 bg-violet-500/15 text-violet-300'
                    : 'border-slate-700 bg-slate-900 text-slate-400 hover:border-slate-500 hover:text-white'
                }`}
              >
                {option.label}
                <span className="ml-2 text-xs opacity-70">
                  {getFilterCount(option.value)}
                </span>
              </button>
            );
          })}
        </div>

        {filteredTasks.length > 0 ? (
          <MediaTaskList
            tasks={filteredTasks}
            onCancelTask={cancelTask}
            onViewResult={handleViewResult}
            onClearFinishedTasks={clearFinishedTasks}
          />
        ) : tasks.length === 0 ? (
          <div className="mt-5 rounded-lg border border-dashed border-slate-700 px-4 py-8 text-center">
            <p className="text-sm text-slate-400">
              暂无当前会话任务
            </p>
            <p className="mt-2 text-xs text-slate-600">
              前往视频工作台创建处理任务
            </p>
          </div>
        ) : (
          <div className="mt-5 rounded-lg border border-dashed border-slate-700 px-4 py-8 text-center">
            <p className="text-sm text-slate-400">
              当前分类下暂无任务
            </p>
            <button
              type="button"
              onClick={() => setFilter('all')}
              className="mt-3 text-sm text-violet-300 hover:text-violet-200"
            >
              查看全部任务
            </button>
          </div>
        )}

        {loadingTaskId && (
          <p className="mt-4 text-sm text-violet-300">
            正在加载任务 {loadingTaskId} 的视频结果...
          </p>
        )}

        {resultError && (
          <p className="mt-4 text-sm text-red-400">
            {resultError}
          </p>
        )}
      </section>

      {selectedResultUrl && (
        <section>
          <p className="mb-2 text-sm text-slate-400">
            当前查看：任务 {selectedTaskId}
          </p>
          <TrimmedVideoResult url={selectedResultUrl} />
        </section>
      )}

      <RecentProjects />
    </div>
  );
}
