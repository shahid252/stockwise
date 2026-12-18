import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { ArrowLeftRightIcon, CheckIcon, PlusIcon, SearchXIcon, XIcon } from 'lucide-react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { DataTable, type Column } from '@/components/common/data-table';
import { FilterChips, FilterSelect, SearchInput } from '@/components/common/filters';
import { ListCard } from '@/components/common/list-card';
import { PageHeader } from '@/components/common/page-header';
import { Pagination } from '@/components/common/pagination';
import { RowActions } from '@/components/common/row-actions';
import { StatCard, StatGrid } from '@/components/common/stat-card';
import { EmptyState, ErrorState } from '@/components/common/states';
import { QuantityDelta, StatusBadge } from '@/components/common/status-badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useAuth } from '@/features/auth/auth-context';
import { AdjustStockDialog } from '@/features/stock-adjustments/adjust-stock-dialog';
import {
  useAdjustments,
  useAdjustmentStats,
  useReviewAdjustment,
} from '@/features/stock-adjustments/api';
import { useDateRange } from '@/hooks/use-date-range';
import { useListParams } from '@/hooks/use-list-params';
import { errorMessage } from '@/lib/api-client';
import {
  EMPTY,
  formatDate,
  formatDateTime,
  formatNumber,
  formatRelativeDay,
  formatSignedQuantity,
  pluralize,
} from '@/lib/format';
import { ADJUSTMENT_REASON, ADJUSTMENT_STATUS } from '@/lib/status';
import type { AdjustmentReason, AdjustmentStatus, StockAdjustment } from '@/types/api';

type Decision = 'approve' | 'reject';

// Labels come from the shared status map so a chip and a badge never disagree.
const STATUS_FILTERS = [
  { value: '', label: 'All' },
  ...(['PENDING', 'APPROVED', 'REJECTED'] satisfies AdjustmentStatus[]).map((status) => ({
    value: status,
    label: ADJUSTMENT_STATUS[status].label,
  })),
];

const REASON_FILTERS = (Object.keys(ADJUSTMENT_REASON) as AdjustmentReason[]).map((reason) => ({
  value: reason,
  label: ADJUSTMENT_REASON[reason],
}));

/** An exact adjustment reference, as linked from a product's stock history. */
const REFERENCE = /^ADJ-\d+$/i;

/** Who closed the review and when; null while the adjustment is pending or was applied directly. */
function reviewLine(adjustment: StockAdjustment): string | null {
  if (adjustment.status === 'PENDING' || !adjustment.reviewedBy) return null;
  const verb = adjustment.status === 'APPROVED' ? 'Approved' : 'Rejected';
  const when = adjustment.reviewedAt ? ` · ${formatRelativeDay(adjustment.reviewedAt)}` : '';
  return `${verb} by ${adjustment.reviewedBy.name}${when}`;
}

function unitsPhrase(adjustment: StockAdjustment): string {
  const units = pluralize(Math.abs(adjustment.quantity), 'unit');
  return adjustment.quantity > 0
    ? `add ${units} to ${adjustment.product.name}`
    : `remove ${units} from ${adjustment.product.name}`;
}

export default function StockAdjustmentsPage() {
  const { can } = useAuth();
  const canReview = can('adjustments.review');
  const { range, label: periodLabel } = useDateRange();

  const list = useListParams({
    sort: 'createdAt',
    order: 'desc',
    filters: { status: '', reason: '' },
  });

  // A reference lookup (e.g. arriving from a product's history) must find the adjustment
  // whatever period is selected, so the date range is left out for an exact reference.
  const referenceLookup = REFERENCE.test(list.search.trim());
  const adjustments = useAdjustments(
    referenceLookup ? list.query : { ...list.query, from: range.from, to: range.to },
  );
  const stats = useAdjustmentStats(range);
  const review = useReviewAdjustment();

  const [recordOpen, setRecordOpen] = useState(false);
  const [reviewing, setReviewing] = useState<{ adjustment: StockAdjustment; decision: Decision } | null>(
    null,
  );

  const confirmReview = () => {
    if (!reviewing) return;
    const { adjustment, decision } = reviewing;
    review.mutate(
      { id: adjustment.id, decision },
      {
        onSuccess: () => {
          toast.success(
            decision === 'approve'
              ? `${adjustment.code} approved — ${adjustment.product.name} updated`
              : `${adjustment.code} rejected — stock unchanged`,
          );
          setReviewing(null);
        },
        // Approval is refused when it would take stock below zero; the server says why.
        onError: (error) => toast.error(errorMessage(error)),
      },
    );
  };

  const canAct = (adjustment: StockAdjustment) => canReview && adjustment.status === 'PENDING';

  const productLink = (adjustment: StockAdjustment) => (
    <Link
      to={`/inventory/${adjustment.product.id}`}
      className="font-medium text-foreground outline-none hover:text-primary focus-visible:underline"
    >
      {adjustment.product.name}
    </Link>
  );

  const columns: Column<StockAdjustment>[] = [
    {
      id: 'reference',
      header: 'Reference',
      sortKey: 'number',
      cell: (adjustment) => (
        <span className="font-medium whitespace-nowrap text-foreground tabular-nums">{adjustment.code}</span>
      ),
    },
    {
      id: 'product',
      header: 'Product',
      cell: (adjustment) => (
        <div className="min-w-0">
          <p className="truncate">{productLink(adjustment)}</p>
          <p className="truncate text-[0.8125rem] text-muted-foreground">{adjustment.product.sku}</p>
        </div>
      ),
    },
    {
      id: 'reason',
      header: 'Reason',
      cell: (adjustment) => (
        <div className="max-w-64 min-w-0">
          <p className="truncate">{ADJUSTMENT_REASON[adjustment.reason]}</p>
          {adjustment.note && (
            <p className="truncate text-[0.8125rem] text-muted-foreground" title={adjustment.note}>
              {adjustment.note}
            </p>
          )}
        </div>
      ),
    },
    {
      id: 'changedBy',
      header: 'Changed by',
      hideBelow: 'lg',
      cell: (adjustment) => {
        const reviewed = reviewLine(adjustment);
        return (
          <div className="min-w-0">
            <p className="truncate">{adjustment.createdBy?.name ?? EMPTY}</p>
            {reviewed && <p className="truncate text-[0.8125rem] text-muted-foreground">{reviewed}</p>}
          </div>
        );
      },
    },
    {
      id: 'date',
      header: 'Date',
      sortKey: 'createdAt',
      hideBelow: 'xl',
      cell: (adjustment) => (
        <time dateTime={adjustment.createdAt} className="whitespace-nowrap">
          {formatDate(adjustment.createdAt)}
          <span className="block text-[0.8125rem] text-muted-foreground">
            {format(parseISO(adjustment.createdAt), 'h:mm a')}
          </span>
        </time>
      ),
    },
    {
      id: 'quantity',
      header: 'Quantity',
      sortKey: 'quantity',
      align: 'right',
      cell: (adjustment) => <QuantityDelta value={adjustment.quantity} />,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (adjustment) => <StatusBadge meta={ADJUSTMENT_STATUS[adjustment.status]} />,
    },
    // Only reviewers get the actions column, so nobody sees an empty one.
    ...(canReview
      ? [
          {
            id: 'actions',
            header: <span className="sr-only">Actions</span>,
            align: 'right' as const,
            cell: (adjustment: StockAdjustment) => (
              <RowActions
                label={`Review ${adjustment.code}`}
                actions={[
                  {
                    label: 'Approve',
                    icon: CheckIcon,
                    onSelect: () => setReviewing({ adjustment, decision: 'approve' }),
                    hidden: !canAct(adjustment),
                  },
                  {
                    label: 'Reject',
                    icon: XIcon,
                    onSelect: () => setReviewing({ adjustment, decision: 'reject' }),
                    destructive: true,
                    hidden: !canAct(adjustment),
                  },
                ]}
              />
            ),
          },
        ]
      : []),
  ];

  const recordButton = (
    <Button onClick={() => setRecordOpen(true)}>
      <PlusIcon />
      Record adjustment
    </Button>
  );

  const data = stats.data;
  const reviewed = reviewing?.adjustment;

  return (
    <div className="space-y-6 lg:space-y-8">
      <PageHeader
        title="Stock adjustments"
        description="Manual stock changes, each with a reason and the person who recorded it."
        actions={recordButton}
      />

      {stats.isError && !data ? (
        <Card>
          <ErrorState error={stats.error} onRetry={() => void stats.refetch()} />
        </Card>
      ) : (
        <StatGrid>
          <StatCard
            lead
            label="Adjustments today"
            loading={stats.isLoading}
            value={data && formatNumber(data.today)}
            hint="Recorded since midnight"
          />
          <StatCard
            label="Units added"
            loading={stats.isLoading}
            value={data && formatSignedQuantity(Math.abs(data.unitsAdded))}
            hint={periodLabel}
          />
          <StatCard
            label="Units removed"
            loading={stats.isLoading}
            value={data && formatSignedQuantity(-Math.abs(data.unitsRemoved))}
            hint={periodLabel}
          />
          <StatCard
            label="Awaiting review"
            to="/stock-adjustments?status=PENDING"
            loading={stats.isLoading}
            value={data && formatNumber(data.awaitingReview)}
            hint={data && (data.awaitingReview > 0 ? 'Needs approval' : 'Nothing waiting')}
          />
        </StatGrid>
      )}

      <ListCard
        title="Adjustment log"
        description={
          referenceLookup
            ? `Showing ${list.search.trim().toUpperCase()} from any date.`
            : `Adjustments recorded ${range.from === range.to ? 'on' : 'in'} ${periodLabel}.`
        }
        toolbar={
          <div className="flex w-full min-w-0 flex-col gap-3">
            <div className="flex flex-col gap-2 md:flex-row md:items-center">
              <SearchInput
                value={list.search}
                onChange={list.setSearch}
                placeholder="Search by reference or product"
                className="md:max-w-xs md:flex-1"
              />
              <FilterSelect
                label="Reason"
                allLabel="All reasons"
                options={REASON_FILTERS}
                value={list.filters.reason}
                onChange={(value) => list.setFilter('reason', value)}
                className="md:ml-auto md:w-48"
              />
            </div>
            <FilterChips
              label="Review status"
              options={STATUS_FILTERS}
              value={list.filters.status}
              onChange={(value) => list.setFilter('status', value)}
            />
          </div>
        }
      >
        <DataTable
          columns={columns}
          rows={adjustments.data?.data}
          rowKey={(adjustment) => adjustment.id}
          isLoading={adjustments.isLoading}
          isFetching={adjustments.isFetching}
          error={adjustments.error}
          onRetry={() => void adjustments.refetch()}
          sort={{ key: list.sort, order: list.order }}
          onSort={list.toggleSort}
          empty={
            list.isFiltered ? (
              <EmptyState
                icon={SearchXIcon}
                title="No adjustments match"
                description={
                  referenceLookup
                    ? 'No adjustment has that reference. Check the number, or clear the search.'
                    : `Nothing matches in ${periodLabel}. Try a different search, clear the filters, or choose a longer period.`
                }
                action={
                  <Button variant="outline" onClick={list.clearFilters}>
                    Clear filters
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={ArrowLeftRightIcon}
                title="No adjustments in this period"
                description="Record a change that did not come from an order or a purchase order — damaged goods, a count correction, a return — or choose a longer period."
                action={recordButton}
              />
            )
          }
          mobileCard={(adjustment) => {
            const reviewedBy = reviewLine(adjustment);
            return (
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate">{productLink(adjustment)}</p>
                    <p className="truncate text-[0.8125rem] text-muted-foreground">
                      {adjustment.code} · {ADJUSTMENT_REASON[adjustment.reason]}
                    </p>
                  </div>
                  <p className="shrink-0 text-sm">
                    <QuantityDelta value={adjustment.quantity} />{' '}
                    <span className="text-muted-foreground">
                      {Math.abs(adjustment.quantity) === 1 ? 'unit' : 'units'}
                    </span>
                  </p>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <p className="min-w-0 truncate text-[0.8125rem] text-muted-foreground">
                    {adjustment.createdBy?.name ?? 'Unknown'} ·{' '}
                    <time dateTime={adjustment.createdAt} title={formatDateTime(adjustment.createdAt)}>
                      {formatRelativeDay(adjustment.createdAt)}
                    </time>
                  </p>
                  <StatusBadge meta={ADJUSTMENT_STATUS[adjustment.status]} className="shrink-0" />
                </div>
                {adjustment.note && (
                  <p className="line-clamp-2 text-[0.8125rem] text-pretty text-muted-foreground">
                    Note: {adjustment.note}
                  </p>
                )}
                {reviewedBy && <p className="text-[0.8125rem] text-muted-foreground">{reviewedBy}</p>}
                {canAct(adjustment) && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <Button
                      variant="destructive-outline"
                      size="sm"
                      onClick={() => setReviewing({ adjustment, decision: 'reject' })}
                    >
                      <XIcon />
                      Reject
                    </Button>
                    <Button size="sm" onClick={() => setReviewing({ adjustment, decision: 'approve' })}>
                      <CheckIcon />
                      Approve
                    </Button>
                  </div>
                )}
              </div>
            );
          }}
        />
        <Pagination
          meta={adjustments.data?.meta}
          onPageChange={list.setPage}
          onPageSizeChange={list.setPageSize}
          noun="adjustments"
        />
      </ListCard>

      <AdjustStockDialog open={recordOpen} onOpenChange={setRecordOpen} />

      <ConfirmDialog
        open={reviewing !== null}
        onOpenChange={(open) => !open && setReviewing(null)}
        title={reviewing?.decision === 'reject' ? 'Reject this adjustment?' : 'Approve this adjustment?'}
        description={
          !reviewed ? (
            ''
          ) : reviewing.decision === 'approve' ? (
            <>
              {reviewed.code} will {unitsPhrase(reviewed)} right away
              {reviewed.createdBy ? `, as recorded by ${reviewed.createdBy.name}` : ''}. To reverse it
              later, record another adjustment.
              {reviewed.note && <span className="mt-2 block">Note: {reviewed.note}</span>}
            </>
          ) : (
            <>
              {reviewed.code} will be closed without changing stock. This cannot be undone
              {reviewed.createdBy ? ` — ${reviewed.createdBy.name} can record it again if needed` : ''}.
              {reviewed.note && <span className="mt-2 block">Note: {reviewed.note}</span>}
            </>
          )
        }
        confirmLabel={reviewing?.decision === 'reject' ? 'Reject adjustment' : 'Approve adjustment'}
        destructive={reviewing?.decision === 'reject'}
        loading={review.isPending}
        onConfirm={confirmReview}
      />
    </div>
  );
}
