import { Button } from './Button';

export interface RowActionItem {
  label: string;
  variant: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  onClick: () => void;
}

/** Shared compact action button row for management and billing tables. */
export function RowActions({ items }: { items: readonly RowActionItem[] }) {
  return (
    <div className="flex flex-wrap justify-end gap-2">
      {items.map((item) => (
        <Button
          key={item.label}
          variant={item.variant}
          size="sm"
          disabled={item.disabled}
          onClick={item.onClick}
        >
          {item.label}
        </Button>
      ))}
    </div>
  );
}
