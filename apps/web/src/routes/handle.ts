/** Static metadata a route can declare; read by the shell with `useMatches()`. */
export interface RouteHandle {
  /** Breadcrumb label for this level, e.g. "Inventory". */
  crumb?: string;
  /** The page filters its data by the workspace reporting period. */
  dateRange?: boolean;
}
