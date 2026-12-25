export function EmptyState({ title, description }: { title: string; description?: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-border py-16 text-center">
      <div className="text-sm font-medium text-foreground">{title}</div>
      {description ? (
        <div className="mt-1 max-w-sm text-xs text-muted-foreground">{description}</div>
      ) : null}
    </div>
  );
}
