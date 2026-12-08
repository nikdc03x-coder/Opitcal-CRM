import { useEffect, useRef, useState, type Ref } from "react";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Chip,
  FormControlLabel,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import AutoAwesomeOutlined from "@mui/icons-material/AutoAwesomeOutlined";
import { Link } from "react-router";
import type { LensProduct } from "../../models/catalog";
import { useFilteredLenses } from "../../hooks/useFilteredLenses";
import {
  formatCategorySummary,
  formatLensOptionMeta,
  type ExplicitCategoryFilter,
  type RxLike,
} from "../../utils/lensFiltering";
import { lensLabel, lensSearchText, productSelection } from "../../utils/opticalForm";

const CATEGORY_CHIPS: { value: ExplicitCategoryFilter; label: string }[] = [
  { value: "AUTO", label: "Auto (Rx)" },
  { value: "SINGLE_VISION", label: "Single Vision" },
  { value: "BIFOCAL", label: "Bifocal" },
  { value: "PROGRESSIVE", label: "Progressive" },
];

export type SmartLensSelectorProps = {
  lenses: LensProduct[];
  rx?: RxLike;
  text: string;
  catalogId: string | null;
  label?: string;
  placeholder?: string;
  onChange: (text: string, catalogId: string) => void;
  onBlur?: () => void;
  inputRef?: Ref<HTMLInputElement>;
  disabled?: boolean;
  loading?: boolean;
  error?: string;
  /**
   * Automatically clear an incompatible catalog-linked lens when Rx or category changes.
   * Never clears manually typed custom free-text lenses (where catalogId is empty).
   */
  autoClearOnMismatch?: boolean;
  /**
   * In Edit mode, preserve previously saved legacy/inactive/mismatched catalog lenses
   * without silently wiping them on load.
   */
  preserveSavedSelection?: boolean;
  /**
   * Optional ID of the originally saved historical catalog lens (Edit mode) so only
   * the saved historical selection is exempted from auto-clear.
   */
  savedCatalogId?: string | null;
};

export default function SmartLensSelector({
  lenses,
  rx,
  text,
  catalogId,
  label = "Lens Type",
  placeholder = "Search or type lens",
  onChange,
  onBlur,
  inputRef,
  disabled = false,
  loading = false,
  error,
  autoClearOnMismatch = true,
  preserveSavedSelection = false,
  savedCatalogId = null,
}: SmartLensSelectorProps) {
  const cleanCatalogId = catalogId?.trim() || "";
  const isOriginalSavedSelection =
    preserveSavedSelection && Boolean(cleanCatalogId) && cleanCatalogId === (savedCatalogId ?? "");

  const {
    options,
    matchingActiveCount,
    totalActiveCount,
    analysis,
    effectiveCategories,
    selectedLens,
    isSelectionCompatible,
    preservedLegacyLens,
    preservedLegacyReason,
    explicitCategory,
    setExplicitCategory,
    showAllLenses,
    setShowAllLenses,
  } = useFilteredLenses({
    lenses,
    rx,
    selectedCatalogId: cleanCatalogId || null,
    preserveSavedSelection: isOriginalSavedSelection,
  });

  const [clearedNotice, setClearedNotice] = useState("");
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  // Safe category-switch behavior:
  // Only auto-clear catalog-linked lenses (cleanCatalogId != "") when incompatible,
  // never wipe custom free-text entries or preserved historical saved selections.
  useEffect(() => {
    if (
      !autoClearOnMismatch ||
      showAllLenses ||
      !cleanCatalogId ||
      !selectedLens ||
      isSelectionCompatible ||
      isOriginalSavedSelection
    ) {
      return;
    }

    const expectedLabel = formatCategorySummary(effectiveCategories);
    const previousName = selectedLens.lensName;
    const previousType = selectedLens.visionType;

    onChangeRef.current("", "");

    void Promise.resolve().then(() => {
      setClearedNotice(
        `Cleared "${previousName}" (${previousType}) because the active filter now expects ${expectedLabel}.`,
      );
    });
  }, [
    autoClearOnMismatch,
    showAllLenses,
    cleanCatalogId,
    selectedLens,
    isSelectionCompatible,
    isOriginalSavedSelection,
    effectiveCategories,
  ]);

  const activeCategoryLabel = formatCategorySummary(effectiveCategories);

  const helperText =
    error ??
    (cleanCatalogId
      ? isOriginalSavedSelection && preservedLegacyLens
        ? "Linked to historical catalog lens (saved name stays unchanged)"
        : "Selected from catalog"
      : showAllLenses
        ? `Showing all ${totalActiveCount} active lenses · or type a custom name`
        : `${analysis.helperLabel} (${matchingActiveCount} available)`);

  return (
    <Stack spacing={1}>
      {/* Smart Rx Detection Strip & Manual Override Toggle */}
      <Stack
        direction="row"
        spacing={1}
        useFlexGap
        sx={{
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
        }}
      >
        <Chip
          size="small"
          icon={<AutoAwesomeOutlined fontSize="small" />}
          label={
            showAllLenses
              ? "All Lens Types"
              : explicitCategory !== "AUTO"
                ? `Filter: ${activeCategoryLabel}`
                : `Rx: ${analysis.badgeLabel}`
          }
          color={
            showAllLenses
              ? "default"
              : analysis.mode === "MULTIFOCAL"
                ? "secondary"
                : analysis.mode === "SINGLE_VISION"
                  ? "primary"
                  : "default"
          }
          variant="outlined"
          sx={{ fontWeight: 600, maxWidth: "100%" }}
        />

        <FormControlLabel
          control={
            <Switch
              size="small"
              checked={showAllLenses}
              disabled={disabled}
              onChange={(event) => {
                setShowAllLenses(event.target.checked);
                if (event.target.checked) setClearedNotice("");
              }}
            />
          }
          label={
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
              Show all lens types
            </Typography>
          }
          sx={{ m: 0 }}
        />
      </Stack>

      {/* Quick Vision Category Refinement Chips */}
      <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: "wrap" }}>
        {CATEGORY_CHIPS.map((chip) => {
          const isSelected = !showAllLenses && explicitCategory === chip.value;
          return (
            <Chip
              key={chip.value}
              size="small"
              label={chip.label}
              disabled={disabled}
              color={isSelected ? "primary" : "default"}
              variant={isSelected ? "filled" : "outlined"}
              onClick={() => {
                setShowAllLenses(false);
                setExplicitCategory(chip.value);
                setClearedNotice("");
              }}
              sx={{ fontSize: "0.75rem", height: 24 }}
            />
          );
        })}
      </Stack>

      {/* Filtered Lens Combobox */}
      <Autocomplete<LensProduct, false, false, true>
        freeSolo
        fullWidth
        openOnFocus
        forcePopupIcon
        autoHighlight
        clearOnBlur={false}
        disabled={disabled}
        loading={loading}
        options={options}
        filterOptions={(items, state) => {
          const query = state.inputValue.toLowerCase().trim();
          if (!query) return items;
          return items.filter((item) => lensSearchText(item).toLowerCase().includes(query));
        }}
        getOptionLabel={(option) => (typeof option === "string" ? option : lensLabel(option))}
        isOptionEqualToValue={(option, value) =>
          typeof value !== "string" && option.id === value.id
        }
        value={options.find((item) => item.id === cleanCatalogId) ?? text}
        inputValue={text}
        onInputChange={(_, next, reason) => {
          if (reason === "input" || reason === "clear") {
            setClearedNotice("");
            onChange(next, "");
          }
        }}
        onChange={(_, selected) => {
          setClearedNotice("");
          const next = productSelection(selected, lensLabel);
          onChange(next.text, next.catalogId);
        }}
        onBlur={onBlur}
        noOptionsText={
          matchingActiveCount === 0 && effectiveCategories !== null ? (
            <Stack spacing={1} sx={{ py: 0.5 }}>
              <Typography variant="body2" color="text.secondary">
                No active {activeCategoryLabel} lenses found in catalog.
              </Typography>
              <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap" }}>
                <Button
                  size="small"
                  variant="outlined"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setShowAllLenses(true)}
                >
                  Show all lenses
                </Button>
                <Button
                  size="small"
                  variant="text"
                  component={Link}
                  to="/catalog"
                  target="_blank"
                  rel="noopener noreferrer"
                  onMouseDown={(e) => e.preventDefault()}
                >
                  Add in Catalog
                </Button>
              </Stack>
            </Stack>
          ) : (
            "No matching lenses — type a custom name"
          )
        }
        renderOption={(props, option) => {
          const { key, ...optionProps } = props;
          const meta = formatLensOptionMeta(option);
          return (
            <Box component="li" key={key} {...optionProps}>
              <Stack spacing={0.25} sx={{ width: "100%", py: 0.25 }}>
                <Stack
                  direction="row"
                  spacing={1}
                  sx={{ alignItems: "center", justifyContent: "space-between" }}
                >
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {meta.primary}
                  </Typography>
                  {!option.isActive && (
                    <Chip label="Inactive" size="small" color="warning" variant="outlined" />
                  )}
                </Stack>
                <Typography variant="caption" color="text.secondary">
                  {[meta.categoryLabel, meta.coating, meta.code].filter(Boolean).join(" · ")}
                </Typography>
              </Stack>
            </Box>
          );
        }}
        renderInput={(params) => (
          <TextField
            {...params}
            inputRef={inputRef}
            label={label}
            placeholder={placeholder}
            error={Boolean(error)}
            helperText={helperText}
          />
        )}
      />

      {/* Safe Category-Switch Notice */}
      {clearedNotice && (
        <Alert severity="info" onClose={() => setClearedNotice("")} sx={{ py: 0.25 }}>
          {clearedNotice}
        </Alert>
      )}

      {/* Edit-Mode Backward Compatibility Notice */}
      {preservedLegacyLens && preservedLegacyReason && (
        <Alert severity="warning" sx={{ py: 0.25 }}>
          {preservedLegacyReason === "inactive_and_mismatch"
            ? `Saved lens (${preservedLegacyLens.visionType}) is inactive and outside the detected ${activeCategoryLabel} Rx category. It is preserved until you choose a replacement.`
            : preservedLegacyReason === "inactive"
              ? "Saved lens is inactive in the catalog. It is preserved until you choose a replacement."
              : `Saved lens (${preservedLegacyLens.visionType}) differs from the detected ${activeCategoryLabel} Rx category. It is preserved until you choose a replacement.`}
        </Alert>
      )}
    </Stack>
  );
}
