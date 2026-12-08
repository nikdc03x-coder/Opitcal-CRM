import React, { useState } from "react";
import {
  Autocomplete,
  Box,
  Card,
  CardContent,
  Chip,
  Grid,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import VisibilityOutlined from "@mui/icons-material/VisibilityOutlined";
import {
  eyes,
  sphOptions,
  cylOptions,
  axisOptions,
  filterOpticalOptions,
  isZeroOrEmptyCyl,
  type EyeFieldName,
  type EyeMeasure,
} from "../../utils/opticalForm";

export function PrescriptionMeasurementInput({
  value,
  onChange,
  onBlur,
  inputRef,
  measure,
  options,
  cylValue,
  disabled,
  error,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  inputRef?: React.Ref<HTMLInputElement>;
  measure: EyeMeasure;
  options?: string[];
  /** Pass the same eye's CYL string to enable No-Cylindrical Intelligence on AXIS. */
  cylValue?: string;
  disabled?: boolean;
  error?: string;
  label: string;
}) {
  const isAxis = measure === "axis";
  const resolvedOptions =
    options && options.length > 0
      ? options
      : measure === "sph"
        ? sphOptions
        : measure === "cyl"
          ? cylOptions
          : axisOptions;

  // No-Cylindrical Intelligence: de-emphasize AXIS and skip it in Tab order when CYL is empty/0,
  // while still allowing direct click/tap manual override.
  const noCyl = isAxis && cylValue !== undefined && isZeroOrEmptyCyl(cylValue) && !value.trim();

  return (
    <Autocomplete<string, false, false, true>
      freeSolo
      fullWidth
      size="small"
      openOnFocus
      autoHighlight
      forcePopupIcon
      selectOnFocus
      clearOnBlur={false}
      options={resolvedOptions}
      filterOptions={(opts, state) => filterOpticalOptions(opts, state.inputValue, measure)}
      value={value}
      inputValue={value}
      disabled={disabled}
      onInputChange={(_, next, reason) => {
        if (reason === "input" || reason === "clear") {
          onChange(isAxis ? next.replace(/\D/g, "").slice(0, 3) : next);
        }
      }}
      onChange={(_, next) => {
        const clean = next ?? "";
        onChange(isAxis ? clean.replace(/\D/g, "").slice(0, 3) : clean);
      }}
      onBlur={onBlur}
      sx={{
        opacity: noCyl ? 0.58 : 1,
        transition: "opacity 150ms ease",
        "&:focus-within": { opacity: 1 },
        "& .MuiInputBase-root": {
          fontSize: { xs: "0.85rem", sm: "0.9rem" },
          px: { xs: 0.5, sm: 1 },
          pr: { xs: "24px !important", sm: "28px !important" },
        },
        "& .MuiInputLabel-root": {
          fontSize: { xs: "0.75rem", sm: "0.85rem" },
        },
        "& .MuiAutocomplete-endAdornment": {
          right: { xs: 0, sm: 4 },
        },
        "& .MuiIconButton-root": {
          p: { xs: 0.25, sm: 0.5 },
        },
      }}
      renderInput={(params) => (
        <TextField
          {...params}
          inputRef={inputRef}
          label={measure.toUpperCase()}
          placeholder={isAxis ? (noCyl ? "No CYL" : "0–180") : "±0.00"}
          error={Boolean(error)}
          helperText={error}
          slotProps={{
            ...params.slotProps,
            htmlInput: {
              ...params.slotProps.htmlInput,
              inputMode: isAxis ? "numeric" : "decimal",
              pattern: isAxis ? "[0-9]*" : undefined,
              tabIndex: noCyl ? -1 : undefined,
              "aria-label": label,
              style: { textAlign: "center" },
            },
          }}
        />
      )}
    />
  );
}

export default function OpticalPrescriptionFields({
  renderField,
}: {
  renderField: (
    name: EyeFieldName,
    measure: EyeMeasure,
    options: string[],
    label: string,
  ) => React.ReactNode;
}) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));
  const [mobileFilter, setMobileFilter] = useState<"dist" | "near" | "all">("dist");

  const displayedMobileEyes = eyes.filter((eye) => {
    if (mobileFilter === "dist") return eye.prefix.endsWith("dist");
    if (mobileFilter === "near") return eye.prefix.endsWith("near");
    return true;
  });

  return (
    <Card variant="outlined" sx={{ borderRadius: 3 }}>
      <CardContent sx={{ p: { xs: 1.5, sm: 2.5 } }}>
        <Stack
          direction="row"
          spacing={1}
          useFlexGap
          sx={{ alignItems: "center", mb: 0.75, flexWrap: "wrap" }}
        >
          <VisibilityOutlined color="primary" />
          <Typography
            variant="h6"
            sx={{ fontWeight: 700, fontSize: { xs: "1rem", sm: "1.15rem" } }}
          >
            Optical Prescription (Rx)
          </Typography>
          <Chip label="Smart Combobox" size="small" color="primary" variant="outlined" />
        </Stack>

        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1.5 }}>
          Type any number (e.g. 1.25 or -1) for instant ± auto-suggest. AXIS auto-skips when CYL is
          empty.
        </Typography>

        {isMobile ? (
          /* ----------------------------------------------------
              COMPACT MOBILE VIEW (Fits RE + LE on one screen)
          ---------------------------------------------------- */
          <Box>
            <Box sx={{ mb: 1.5 }}>
              <ToggleButtonGroup
                value={mobileFilter}
                exclusive
                onChange={(_e, val) => {
                  if (val) setMobileFilter(val as "dist" | "near" | "all");
                }}
                size="small"
                fullWidth
                sx={{ bgcolor: "background.paper" }}
              >
                <ToggleButton value="dist" sx={{ fontWeight: 700, py: 0.75, fontSize: "0.78rem" }}>
                  Distance (RE+LE)
                </ToggleButton>
                <ToggleButton value="near" sx={{ fontWeight: 700, py: 0.75, fontSize: "0.78rem" }}>
                  Near (RE+LE)
                </ToggleButton>
                <ToggleButton value="all" sx={{ fontWeight: 700, py: 0.75, fontSize: "0.78rem" }}>
                  All (4)
                </ToggleButton>
              </ToggleButtonGroup>
            </Box>

            <Stack spacing={1.25}>
              {displayedMobileEyes.map((eye) => (
                <Box
                  key={eye.prefix}
                  sx={{
                    p: 1.25,
                    borderRadius: 2,
                    border: 1,
                    borderColor: "divider",
                    bgcolor: (th) =>
                      th.palette.mode === "dark" ? "action.hover" : "background.default",
                  }}
                >
                  <Stack
                    direction="row"
                    spacing={1}
                    sx={{ alignItems: "center", justifyContent: "space-between", mb: 1 }}
                  >
                    <Stack direction="row" spacing={0.75} sx={{ alignItems: "center" }}>
                      <Chip
                        label={eye.label}
                        size="small"
                        color={eye.prefix.startsWith("re") ? "primary" : "secondary"}
                        sx={{ fontWeight: 700, fontSize: "0.7rem", height: 22 }}
                      />
                      <Typography variant="body2" sx={{ fontWeight: 700, fontSize: "0.82rem" }}>
                        {eye.description}
                      </Typography>
                    </Stack>
                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                      {eye.prefix.startsWith("re") ? "OD" : "OS"}
                    </Typography>
                  </Stack>

                  <Grid container spacing={0.75}>
                    <Grid size={{ xs: 4 }}>
                      {renderField(
                        `${eye.prefix}_sph`,
                        "sph",
                        sphOptions,
                        `${eye.description} SPH`,
                      )}
                    </Grid>
                    <Grid size={{ xs: 4 }}>
                      {renderField(
                        `${eye.prefix}_cyl`,
                        "cyl",
                        cylOptions,
                        `${eye.description} CYL`,
                      )}
                    </Grid>
                    <Grid size={{ xs: 4 }}>
                      {renderField(
                        `${eye.prefix}_axis`,
                        "axis",
                        axisOptions,
                        `${eye.description} AXIS`,
                      )}
                    </Grid>
                  </Grid>
                </Box>
              ))}
            </Stack>
          </Box>
        ) : (
          /* ----------------------------------------------------
              DESKTOP / TABLET VIEW (Clean Table)
          ---------------------------------------------------- */
          <Box>
            <TableContainer
              component={Paper}
              tabIndex={0}
              role="region"
              aria-label="Optical prescription fields table"
              variant="outlined"
              sx={{ borderRadius: 2, overflowX: "auto" }}
            >
              <Table
                size="small"
                sx={{
                  minWidth: 640,
                  "& .MuiTableCell-root": { px: 1.5, py: 1.25, verticalAlign: "middle" },
                }}
              >
                <TableHead>
                  <TableRow sx={{ bgcolor: "background.default" }}>
                    {["Eye / Vision", "SPH", "CYL", "AXIS"].map((label) => (
                      <TableCell key={label} sx={{ fontWeight: 700 }}>
                        {label}
                      </TableCell>
                    ))}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {eyes.map((eye) => (
                    <TableRow key={eye.prefix} hover>
                      <TableCell sx={{ minWidth: 150 }}>
                        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                          {eye.label}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {eye.description}
                        </Typography>
                      </TableCell>
                      {(["sph", "cyl", "axis"] as const).map((measure) => (
                        <TableCell key={measure} sx={{ minWidth: measure === "axis" ? 135 : 165 }}>
                          {renderField(
                            `${eye.prefix}_${measure}`,
                            measure,
                            measure === "sph"
                              ? sphOptions
                              : measure === "cyl"
                                ? cylOptions
                                : axisOptions,
                            `${eye.description} (${eye.prefix.startsWith("re") ? "OD" : "OS"}) ${measure.toUpperCase()}`,
                          )}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Box>
        )}

        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1.25 }}>
          SPH: −20.00 to +20.00 (0.25 steps) · CYL: −10.00 to +10.00 · AXIS: 0–180
        </Typography>
      </CardContent>
    </Card>
  );
}
