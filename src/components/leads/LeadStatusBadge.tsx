import { getStatusBadgeClasses } from '@/lib/utils';
import type { LeadStatus } from '@/types/database.types';

export function LeadStatusBadge({ status }: { status: LeadStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${getStatusBadgeClasses(
        status
      )}`}
    >
      {status}
    </span>
  );
}
