import { Skeleton } from "@/components/ui/skeleton";

export default function HomeLoading() {
  return (
    <div className="flex flex-col items-center gap-6 px-6 pt-24 pb-16">
      <Skeleton className="h-4 w-56" />
      <Skeleton className="h-16 w-full max-w-2xl" />
      <Skeleton className="h-16 w-full max-w-xl" />
      <Skeleton className="h-12 w-44" />
      <Skeleton className="mt-10 h-16 w-full max-w-4xl" />
    </div>
  );
}
