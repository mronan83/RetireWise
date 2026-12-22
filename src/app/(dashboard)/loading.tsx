import { Skeleton } from "@/components/ui/skeleton";

/**
 * What a page shows while the server works on it. Every page here is built on
 * the server for one household, so without this a tapped tab lit up and then
 * nothing moved until the whole page had arrived.
 */
export default function PageLoading() {
  return (
    <div className="space-y-6" role="status" aria-label="Loading">
      <div>
        <Skeleton className="h-9 w-48" />
        <Skeleton className="mt-2 h-4 w-64 max-w-full" />
      </div>
      <Skeleton className="h-[140px]" />
      <Skeleton className="h-[220px]" />
      <Skeleton className="h-[220px]" />
    </div>
  );
}
