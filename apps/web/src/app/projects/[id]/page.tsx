import { Suspense } from 'react';
import { ProjectDetail } from '@/components/project-detail';

interface ProjectPageProps {
  params: Promise<{ id: string }>;
}

async function ProjectPageContent({
  params,
}: ProjectPageProps) {
  const { id } = await params;

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 md:px-6 md:py-8">
      <ProjectDetail projectId={id} />
    </div>
  );
}

export default function ProjectPage({
  params,
}: ProjectPageProps) {
  return (
    <Suspense
      fallback={
        <div className="px-6 py-8 text-sm text-slate-400">
          正在加载项目...
        </div>
      }
    >
      <ProjectPageContent params={params} />
    </Suspense>
  );
}