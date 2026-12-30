import Link from 'next/link';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Pagination,
  PaginationContent,
  PaginationItem,
} from '@/components/ui/pagination';

export function PagePagination({
  label,
  page,
  totalPages,
  previousHref,
  nextHref,
  previousLabel = 'Vorige pagina',
  nextLabel = 'Volgende pagina',
  linkDescription,
  showIcons = false,
}: {
  label: string;
  page: number;
  totalPages: number;
  previousHref?: string;
  nextHref?: string;
  previousLabel?: string;
  nextLabel?: string;
  linkDescription?: string;
  showIcons?: boolean;
}) {
  if (totalPages <= 1) {
    return null;
  }

  return (
    <Pagination aria-label={label}>
      <PaginationContent className="grid w-full grid-cols-3 items-center gap-2">
        <PaginationItem>
          {previousHref && (
            <Button asChild variant="outline" className="rounded-lg">
              <Link
                href={previousHref}
                aria-label={
                  linkDescription
                    ? `${previousLabel} ${linkDescription}`
                    : undefined
                }
              >
                {showIcons && <ArrowLeft size={16} aria-hidden="true" />}
                {previousLabel}
              </Link>
            </Button>
          )}
        </PaginationItem>
        <PaginationItem className="text-center font-mono text-sm text-muted-foreground">
          Pagina {page} van {totalPages}
        </PaginationItem>
        <PaginationItem className="justify-self-end">
          {nextHref && (
            <Button asChild variant="outline" className="rounded-lg">
              <Link
                href={nextHref}
                aria-label={
                  linkDescription
                    ? `${nextLabel} ${linkDescription}`
                    : undefined
                }
              >
                {nextLabel}
                {showIcons && <ArrowRight size={16} aria-hidden="true" />}
              </Link>
            </Button>
          )}
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );
}
