import { LensSpinner } from "@/components/ui/LensSpinner";

export function PageLoading() {
  return (
    <div className="flex min-h-[50dvh] items-center justify-center">
      <LensSpinner size={40} label="Loading" className="text-magenta" />
    </div>
  );
}
