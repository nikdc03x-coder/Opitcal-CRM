import { useMemo, useState } from "react";
import type { LensProduct } from "../models/catalog";
import {
  filterLensesForRx,
  type ExplicitCategoryFilter,
  type FilteredLensesResult,
  type RxLike,
} from "../utils/lensFiltering";

export type UseFilteredLensesOptions = {
  lenses: LensProduct[];
  rx?: RxLike;
  selectedCatalogId?: string | null;
  preserveSavedSelection?: boolean;
};

export type UseFilteredLensesReturn = FilteredLensesResult & {
  explicitCategory: ExplicitCategoryFilter;
  setExplicitCategory: (next: ExplicitCategoryFilter) => void;
  showAllLenses: boolean;
  setShowAllLenses: (next: boolean) => void;
};

/**
 * Shared stateful hook for Smart Prescription-Aware Lens Filtering.
 * Keeps explicit category override and "Show all lens types" toggle
 * synchronized with live Rx analysis across all CRUD screens.
 */
export function useFilteredLenses({
  lenses,
  rx,
  selectedCatalogId = null,
  preserveSavedSelection = false,
}: UseFilteredLensesOptions): UseFilteredLensesReturn {
  const [explicitCategory, setExplicitCategory] = useState<ExplicitCategoryFilter>("AUTO");
  const [showAllLenses, setShowAllLenses] = useState(false);

  const result = useMemo(
    () =>
      filterLensesForRx(lenses, {
        rx,
        explicitCategory,
        showAllLenses,
        selectedCatalogId,
        preserveSavedSelection,
      }),
    [lenses, rx, explicitCategory, showAllLenses, selectedCatalogId, preserveSavedSelection],
  );

  return {
    ...result,
    explicitCategory,
    setExplicitCategory,
    showAllLenses,
    setShowAllLenses,
  };
}
