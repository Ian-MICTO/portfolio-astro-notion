import type { WorkItem } from '@/types/portfolio';

interface WorkCardProps {
  work: WorkItem;
}

export default function WorkCard({ work }: WorkCardProps) {
  return (
    <article className="group flex flex-col overflow-hidden rounded-lg border border-border bg-background transition-colors hover:border-foreground/30">
      <div className="aspect-square w-full overflow-hidden border-b border-border bg-muted">
        {work.imageUrl ? (
          <img
            src={work.imageUrl}
            alt={work.name}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-xs text-muted-foreground">
            No image
          </div>
        )}
      </div>

      <div className="p-3.5">
        <h3 className="truncate text-sm font-medium text-foreground">{work.name}</h3>
      </div>
    </article>
  );
}
