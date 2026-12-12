// A data table in Rex's Diagnostics look, on nsh/base's DataTable (virtual
// rows, resizable columns, keyboard, copy): a 28 pt header with hairline
// column dividers, 24 pt striped rows, and skeleton bars when empty.

import { View } from "nsh";
import { DataTable, type DataTableColumn, type DataTableRef, type DataTableSort } from "nsh/base";

export type GridColumn = DataTableColumn;

export function DataGrid<T>(props: {
  columns: GridColumn[];
  rows: T[];
  label: string;
  /** Sorting shown on the titles (the app sorts `rows`). */
  sort?: DataTableSort | null;
  onSortChange?: (sort: DataTableSort | null) => void;
  ref?: (r: DataTableRef) => void;
  class?: string;
  testID?: string;
}) {
  return (
    <DataTable
      ref={props.ref}
      testID={props.testID}
      accessibilityLabel={props.label}
      columns={props.columns}
      data={props.rows}
      rowHeight={24}
      headerHeight={28}
      fontSize={12}
      stripe
      movableColumns={false}
      columnSelectable={false}
      sort={props.sort}
      onSortChange={(e) => props.onSortChange?.(e.sort)}
      class={`flex-1 ${props.class ?? ""}`}
      classes={{
        root: "rounded-(--radius-card) bg-card overflow-hidden",
        header: "bg-muted",
        headerCell: "px-2 border-r border-separator",
        headerContent: "text-[12px] font-medium text-foreground",
        resizeHandle: "bg-separator",
        row: "bg-card",
        rowOdd: "bg-secondary",
        rowHover: "bg-tab-hover",
        rowSelected: "bg-selection-row",
        cell: "px-2 text-[12px] text-foreground",
        sortIndicator: "text-fg-muted",
        empty: "bg-card",
      }}
      empty={<SkeletonRows />}
    />
  );
}

/** Rounded placeholder bars: a table with nothing recorded yet. */
export function SkeletonRows(props: { count?: number }) {
  const n = () => props.count ?? 6;
  return (
    <View class="gap-2 p-2.5">
      {Array.from({ length: n() }, (_, i) => (
        <View class="flex-row gap-3">
          <View class="h-2.5 rounded-full bg-secondary" style={{ width: 70 }} />
          <View class="h-2.5 rounded-full bg-secondary" style={{ width: `${30 + ((i * 37) % 40)}%` }} />
          <View class="h-2.5 rounded-full bg-secondary" style={{ width: 50 }} />
        </View>
      ))}
    </View>
  );
}
