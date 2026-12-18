import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { PencilIcon, PlusIcon, TagsIcon, Trash2Icon } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { DataTable, type Column } from '@/components/common/data-table';
import { SearchInput } from '@/components/common/filters';
import { FormError, FormField } from '@/components/common/form-field';
import { ListCard } from '@/components/common/list-card';
import { Pagination } from '@/components/common/pagination';
import { RowActions } from '@/components/common/row-actions';
import { EmptyState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/features/auth/auth-context';
import { useCategories, useDeleteCategory, useSaveCategory } from '@/features/inventory/api';
import { useListParams } from '@/hooks/use-list-params';
import { errorMessage } from '@/lib/api-client';
import { applyServerErrors, emptyToNull } from '@/lib/forms';
import { EMPTY, formatDate, formatNumber, pluralize } from '@/lib/format';
import type { Category } from '@/types/api';

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a category name').max(60, 'Keep the name under 60 characters'),
  description: z.string().max(300, 'Keep the description under 300 characters'),
});

type CategoryValues = z.infer<typeof schema>;

function CategoryDialog({
  open,
  onOpenChange,
  category,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  category: Category | null;
}) {
  const save = useSaveCategory(category?.id);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<CategoryValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', description: '' },
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (!open) return;
    form.reset({ name: category?.name ?? '', description: category?.description ?? '' });
    setFormError(null);
  }, [open, category, form]);

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      await save.mutateAsync({ name: values.name, description: emptyToNull(values.description) });
      toast.success(category ? `${values.name} saved` : `${values.name} added`);
      onOpenChange(false);
    } catch (error) {
      setFormError(applyServerErrors(error, form.setError, ['name', 'description']));
    }
  });

  return (
    <Dialog open={open} onOpenChange={(next) => !save.isPending && onOpenChange(next)}>
      <DialogContent>
        <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-5">
          <DialogHeader>
            <DialogTitle>{category ? 'Edit category' : 'Add category'}</DialogTitle>
            <DialogDescription>Categories group products in the catalog and in reports.</DialogDescription>
          </DialogHeader>
          <FormField label="Name" error={errors.name?.message}>
            <Input autoFocus placeholder="e.g. Apparel" {...form.register('name')} />
          </FormField>
          <FormField label="Description" optional error={errors.description?.message}>
            <Textarea rows={3} {...form.register('description')} />
          </FormField>
          <FormError message={formError} />
          <DialogFooter>
            <Button type="button" variant="outline" disabled={save.isPending} onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={save.isPending}>
              {category ? 'Save changes' : 'Add category'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function CategoriesTab() {
  const { can } = useAuth();
  const canManage = can('catalog.manage');
  const list = useListParams({ sort: 'name', order: 'asc' });
  const categories = useCategories(list.query);
  const remove = useDeleteCategory();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);

  const openDialog = (category: Category | null) => {
    setEditing(category);
    setDialogOpen(true);
  };

  const confirmDelete = () => {
    if (!deleting) return;
    remove.mutate(deleting.id, {
      onSuccess: () => {
        toast.success(`${deleting.name} deleted`);
        setDeleting(null);
      },
      onError: (error) => toast.error(errorMessage(error)),
    });
  };

  const productsLink = (category: Category) =>
    category.productCount > 0 ? (
      <Link
        to={`/inventory?categoryId=${category.id}`}
        className="font-medium text-primary outline-none hover:underline focus-visible:underline"
      >
        {formatNumber(category.productCount)}
      </Link>
    ) : (
      <span className="text-muted-foreground">0</span>
    );

  const actions = (category: Category) => (
    <RowActions
      label={`Actions for ${category.name}`}
      actions={[
        { label: 'Edit', icon: PencilIcon, onSelect: () => openDialog(category), hidden: !canManage },
        {
          label: 'Delete',
          icon: Trash2Icon,
          onSelect: () => setDeleting(category),
          destructive: true,
          hidden: !canManage,
        },
      ]}
    />
  );

  const columns: Column<Category>[] = [
    {
      id: 'name',
      header: 'Category',
      sortKey: 'name',
      cell: (category) => <span className="font-medium text-foreground">{category.name}</span>,
    },
    {
      id: 'description',
      header: 'Description',
      hideBelow: 'lg',
      cell: (category) => (
        <span className="line-clamp-1 max-w-md text-muted-foreground">{category.description ?? EMPTY}</span>
      ),
    },
    { id: 'products', header: 'Products', sortKey: 'productCount', align: 'right', cell: productsLink },
    {
      id: 'created',
      header: 'Created',
      sortKey: 'createdAt',
      hideBelow: 'lg',
      cell: (category) => formatDate(category.createdAt),
    },
    { id: 'actions', header: <span className="sr-only">Actions</span>, align: 'right', cell: actions },
  ];

  const addButton = canManage && (
    <Button onClick={() => openDialog(null)}>
      <PlusIcon />
      Add category
    </Button>
  );

  return (
    <>
      <ListCard
        title="Categories"
        description="The groups products are organised and reported by."
        action={addButton}
        toolbar={
          <SearchInput
            value={list.search}
            onChange={list.setSearch}
            placeholder="Search categories"
            className="md:max-w-xs"
          />
        }
      >
        <DataTable
          columns={columns}
          rows={categories.data?.data}
          rowKey={(category) => category.id}
          isLoading={categories.isLoading}
          isFetching={categories.isFetching}
          error={categories.error}
          onRetry={() => void categories.refetch()}
          sort={{ key: list.sort, order: list.order }}
          onSort={list.toggleSort}
          empty={
            list.isFiltered ? (
              <EmptyState
                icon={TagsIcon}
                title="No categories match"
                description="Try a different search."
                action={
                  <Button variant="outline" onClick={list.clearFilters}>
                    Clear search
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={TagsIcon}
                title="No categories yet"
                description="Create a category before adding products — every product belongs to one."
                action={addButton}
              />
            )
          }
          mobileCard={(category) => (
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-medium text-foreground">{category.name}</p>
                <p className="truncate text-[0.8125rem] text-muted-foreground">
                  {pluralize(category.productCount, 'product')}
                  {category.description ? ` · ${category.description}` : ''}
                </p>
              </div>
              <div className="-mr-2 shrink-0">{actions(category)}</div>
            </div>
          )}
        />
        <Pagination
          meta={categories.data?.meta}
          onPageChange={list.setPage}
          onPageSizeChange={list.setPageSize}
          noun="categories"
        />
      </ListCard>

      <CategoryDialog open={dialogOpen} onOpenChange={setDialogOpen} category={editing} />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete this category?"
        description={
          deleting && deleting.productCount > 0
            ? `${deleting.name} still has ${pluralize(deleting.productCount, 'product')}. Move them to another category first — a category in use cannot be deleted.`
            : `${deleting?.name ?? 'This category'} will be removed permanently.`
        }
        confirmLabel="Delete category"
        destructive
        loading={remove.isPending}
        onConfirm={confirmDelete}
      />
    </>
  );
}
