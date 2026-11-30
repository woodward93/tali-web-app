import { ChevronLeft, ChevronRight } from './ui/icons';
import { Button } from './ui';

interface MobileDataControlsProps {
  totalItems: number;
  page: number;
  perPage: number;
  onPageChange: (page: number) => void;
  onPerPageChange: (perPage: number) => void;
}

export function MobileDataControls({
  totalItems,
  page,
  perPage,
  onPageChange,
  onPerPageChange,
}: MobileDataControlsProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / perPage));
  const startItem = totalItems === 0 ? 0 : (page - 1) * perPage + 1;
  const endItem = Math.min(page * perPage, totalItems);

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-gray-100 bg-white p-3 shadow-card sm:hidden">
      <div className="flex items-center justify-between gap-3">
        <select
          value={perPage}
          onChange={(e) => onPerPageChange(Number(e.target.value))}
          className="h-9 w-auto rounded-lg py-0 pl-3 pr-8 text-sm"
          aria-label="Items per page"
        >
          <option value={10}>10 per page</option>
          <option value={20}>20 per page</option>
          <option value={50}>50 per page</option>
          <option value={100}>100 per page</option>
        </select>
        <span className="text-sm text-gray-500">
          {startItem}–{endItem} of {totalItems}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" icon={ChevronLeft} onClick={() => onPageChange(page - 1)} disabled={page <= 1}>
          Previous
        </Button>
        <Button
          variant="secondary"
          iconRight={ChevronRight}
          onClick={() => onPageChange(page + 1)}
          disabled={page >= totalPages}
        >
          Next
        </Button>
      </div>
    </div>
  );
}
