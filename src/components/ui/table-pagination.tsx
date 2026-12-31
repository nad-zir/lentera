"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

export const PAGE_SIZE_OPTIONS = [20, 50, 100, 500] as const;

interface TablePaginationProps {
  totalItems: number;
  pageSize: number;
  currentPage: number;
  onPageSizeChange: (size: number) => void;
  onPageChange: (page: number) => void;
  label?: string;
}

export function TablePagination({
  totalItems,
  pageSize,
  currentPage,
  onPageSizeChange,
  onPageChange,
  label = "data",
}: TablePaginationProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIndex = Math.min(totalItems, safePage * pageSize);

  return (
    <div className="p-4 border-t border-[var(--pk-border)] bg-[var(--pk-background)]/60 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs">
      <div className="flex flex-wrap items-center gap-3 text-[var(--pk-muted)]">
        <label className="inline-flex items-center gap-2 font-semibold">
          <span>Tampilkan</span>
          <select
            aria-label={`Jumlah ${label} per halaman`}
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            className="px-2.5 py-1.5 rounded-lg border border-[var(--pk-border)] bg-[var(--pk-surface)] text-[var(--pk-text)] font-bold focus:outline-none focus:border-[var(--pk-primary)] cursor-pointer"
          >
            {PAGE_SIZE_OPTIONS.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
          <span>baris</span>
        </label>
        <span className="font-medium">
          Menampilkan <strong className="text-[var(--pk-text)]">{startIndex}</strong>–
          <strong className="text-[var(--pk-text)]">{endIndex}</strong> dari{" "}
          <strong className="text-[var(--pk-text)]">{totalItems}</strong> {label}
        </span>
      </div>

      <div className="flex items-center gap-2 self-end sm:self-auto">
        <button
          type="button"
          onClick={() => onPageChange(safePage - 1)}
          disabled={safePage <= 1}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--pk-border)] bg-[var(--pk-surface)] text-[var(--pk-text)] font-bold hover:border-[var(--pk-primary)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          Sebelumnya
        </button>
        <span className="px-2.5 py-1 font-bold text-[var(--pk-text)]">
          Hal {safePage} / {totalPages}
        </span>
        <button
          type="button"
          onClick={() => onPageChange(safePage + 1)}
          disabled={safePage >= totalPages}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--pk-border)] bg-[var(--pk-surface)] text-[var(--pk-text)] font-bold hover:border-[var(--pk-primary)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          Berikutnya
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
