import { useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormControlLabel,
  Grid,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
  useTheme,
} from "@mui/material";
import CompareArrowsOutlined from "@mui/icons-material/CompareArrowsOutlined";
import PictureAsPdfOutlined from "@mui/icons-material/PictureAsPdfOutlined";
import PrintOutlined from "@mui/icons-material/PrintOutlined";
import VisibilityOutlined from "@mui/icons-material/VisibilityOutlined";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";

import ResponsiveDialog from "../../layout/ResponsiveDialog";
import type { CustomerDetails, CustomerRecord, Prescription } from "../../../models/customer";
import { measurementDifference } from "../../../utils/customerHistory";
import { receiptHtml } from "../../../utils/customerDocuments";
import { calculateAdd, classifyRx, formatCalendarDate, formatPower } from "./customerDetailHelpers";

export function ClinicalPrescriptionTable({
  prescription,
  compact = false,
}: {
  prescription: Prescription;
  compact?: boolean;
}) {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";

  const reAdd = calculateAdd(prescription.reNearSph, prescription.reDistSph);
  const leAdd = calculateAdd(prescription.leNearSph, prescription.leDistSph);

  const eyes = [
    {
      code: "OD",
      name: "Right Eye",
      color: isDark ? "primary.light" : "#1D4ED8",
      bgColor: isDark ? "rgba(59, 130, 246, 0.14)" : "#EFF6FF",
      borderColor: isDark ? "rgba(59, 130, 246, 0.35)" : "#BFDBFE",
      dist: {
        sph: prescription.reDistSph,
        cyl: prescription.reDistCyl,
        axis: prescription.reDistAxis,
      },
      near: {
        sph: prescription.reNearSph,
        cyl: prescription.reNearCyl,
        axis: prescription.reNearAxis,
        add: reAdd ?? "—",
      },
    },
    {
      code: "OS",
      name: "Left Eye",
      color: isDark ? "#A78BFA" : "#6D28D9",
      bgColor: isDark ? "rgba(139, 92, 246, 0.14)" : "#F5F3FF",
      borderColor: isDark ? "rgba(139, 92, 246, 0.35)" : "#DDD6FE",
      dist: {
        sph: prescription.leDistSph,
        cyl: prescription.leDistCyl,
        axis: prescription.leDistAxis,
      },
      near: {
        sph: prescription.leNearSph,
        cyl: prescription.leNearCyl,
        axis: prescription.leNearAxis,
        add: leAdd ?? "—",
      },
    },
  ];

  const rxType = classifyRx(prescription);

  return (
    <Box>
      <Stack
        direction="row"
        spacing={1}
        sx={{ mb: 1.5, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}
      >
        <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
          <VisibilityOutlined color="primary" fontSize="small" />
          <Typography variant="subtitle2" sx={{ fontWeight: 750 }}>
            Clinical Refraction Matrix
          </Typography>
        </Stack>
        <Chip size="small" label={rxType.label} color={rxType.color} variant="outlined" />
      </Stack>

      <Grid container spacing={1.5}>
        {eyes.map((eye) => (
          <Grid key={eye.code} size={{ xs: 12, md: compact ? 12 : 6 }}>
            <Paper
              variant="outlined"
              sx={{
                borderRadius: 2,
                borderColor: eye.borderColor,
                overflow: "hidden",
              }}
            >
              <Box
                sx={{
                  px: 1.5,
                  py: 0.9,
                  bgcolor: eye.bgColor,
                  borderBottom: "1px solid",
                  borderColor: eye.borderColor,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <Typography variant="subtitle2" sx={{ fontWeight: 800, color: eye.color }}>
                  {eye.name} ({eye.code})
                </Typography>
                {eye.near.add !== "—" && (
                  <Chip
                    size="small"
                    label={`ADD ${eye.near.add}`}
                    sx={{ height: 22, fontWeight: 700 }}
                  />
                )}
              </Box>
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ fontWeight: 700, fontSize: "0.75rem" }}>Vision</TableCell>
                      <TableCell align="center" sx={{ fontWeight: 700, fontSize: "0.75rem" }}>
                        SPH
                      </TableCell>
                      <TableCell align="center" sx={{ fontWeight: 700, fontSize: "0.75rem" }}>
                        CYL
                      </TableCell>
                      <TableCell align="center" sx={{ fontWeight: 700, fontSize: "0.75rem" }}>
                        AXIS
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    <TableRow>
                      <TableCell sx={{ fontWeight: 700, fontSize: "0.78rem" }}>Dist</TableCell>
                      <TableCell align="center" sx={{ fontWeight: 700 }}>
                        {formatPower(eye.dist.sph)}
                      </TableCell>
                      <TableCell align="center">{formatPower(eye.dist.cyl)}</TableCell>
                      <TableCell align="center">
                        {eye.dist.axis != null ? `${eye.dist.axis}°` : "—"}
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell sx={{ fontWeight: 700, fontSize: "0.78rem" }}>Near</TableCell>
                      <TableCell align="center" sx={{ fontWeight: 700 }}>
                        {formatPower(eye.near.sph)}
                      </TableCell>
                      <TableCell align="center">{formatPower(eye.near.cyl)}</TableCell>
                      <TableCell align="center">
                        {eye.near.axis != null ? `${eye.near.axis}°` : "—"}
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </TableContainer>
            </Paper>
          </Grid>
        ))}
      </Grid>
    </Box>
  );
}

export function PrescriptionComparison({ prescriptions }: { prescriptions: Prescription[] }) {
  const [firstId, setFirstId] = useState(prescriptions[0]?.id ?? "");
  const [secondId, setSecondId] = useState(prescriptions[1]?.id ?? "");

  if (prescriptions.length < 2) return null;

  const first = prescriptions.find((p) => p.id === firstId) ?? prescriptions[0];
  const second = prescriptions.find((p) => p.id === secondId) ?? prescriptions[1];

  const rows: Array<{
    label: string;
    a: string | number | null;
    b: string | number | null;
    isAxis?: boolean;
  }> = [
    { label: "RE Dist SPH", a: first.reDistSph, b: second.reDistSph },
    { label: "RE Dist CYL", a: first.reDistCyl, b: second.reDistCyl },
    { label: "RE Dist AXIS", a: first.reDistAxis, b: second.reDistAxis, isAxis: true },
    { label: "LE Dist SPH", a: first.leDistSph, b: second.leDistSph },
    { label: "LE Dist CYL", a: first.leDistCyl, b: second.leDistCyl },
    { label: "LE Dist AXIS", a: first.leDistAxis, b: second.leDistAxis, isAxis: true },
  ];

  return (
    <Card variant="outlined" sx={{ borderRadius: 2.5 }}>
      <CardContent sx={{ p: { xs: 1.75, sm: 2.5 } }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 2 }}>
          <CompareArrowsOutlined color="primary" />
          <Typography variant="subtitle1" sx={{ fontWeight: 750 }}>
            Compare Prescriptions
          </Typography>
        </Stack>

        <Grid container spacing={1.5} sx={{ mb: 2 }}>
          <Grid size={{ xs: 12, sm: 6 }}>
            <FormControl fullWidth size="small">
              <InputLabel>Newer / Primary Rx</InputLabel>
              <Select
                label="Newer / Primary Rx"
                value={first.id}
                onChange={(e) => setFirstId(e.target.value)}
              >
                {prescriptions.map((p, idx) => (
                  <MenuItem key={p.id} value={p.id}>
                    Rx #{prescriptions.length - idx} · {formatCalendarDate(p.createdAt)}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <FormControl fullWidth size="small">
              <InputLabel>Previous Rx</InputLabel>
              <Select
                label="Previous Rx"
                value={second.id}
                onChange={(e) => setSecondId(e.target.value)}
              >
                {prescriptions.map((p, idx) => (
                  <MenuItem key={p.id} value={p.id}>
                    Rx #{prescriptions.length - idx} · {formatCalendarDate(p.createdAt)}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
        </Grid>

        <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 2 }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={{ fontWeight: 700 }}>Measurement</TableCell>
                <TableCell align="center" sx={{ fontWeight: 700 }}>
                  {formatCalendarDate(first.createdAt)}
                </TableCell>
                <TableCell align="center" sx={{ fontWeight: 700 }}>
                  {formatCalendarDate(second.createdAt)}
                </TableCell>
                <TableCell align="center" sx={{ fontWeight: 700 }}>
                  Shift
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((r) => {
                const diff = measurementDifference(r.a, r.b);
                return (
                  <TableRow key={r.label}>
                    <TableCell sx={{ fontWeight: 650 }}>{r.label}</TableCell>
                    <TableCell align="center">
                      {r.isAxis ? (r.a != null ? `${r.a}°` : "—") : formatPower(r.a)}
                    </TableCell>
                    <TableCell align="center">
                      {r.isAxis ? (r.b != null ? `${r.b}°` : "—") : formatPower(r.b)}
                    </TableCell>
                    <TableCell align="center" sx={{ fontWeight: 700 }}>
                      {diff === null
                        ? "—"
                        : r.isAxis
                          ? `${diff > 0 ? "+" : ""}${diff}°`
                          : formatPower(diff)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      </CardContent>
    </Card>
  );
}

export function ReceiptPreviewDialog({
  customer,
  record,
  prescription,
  busy,
  message,
  onClose,
  onPrint,
  onDownloadPdf,
  onWhatsAppPdf,
}: {
  customer: CustomerDetails;
  record: CustomerRecord | null;
  prescription: Prescription | null;
  busy: boolean;
  message: string;
  onClose: () => void;
  onPrint: (html: string) => void;
  onDownloadPdf: (html: string, filename: string) => Promise<void>;
  onWhatsAppPdf: (html: string, filename: string) => Promise<void>;
}) {
  const [includePrescription, setIncludePrescription] = useState(Boolean(prescription));
  if (!record) return null;

  const html = receiptHtml(customer, record, includePrescription ? prescription : null);
  const filename = `${customer.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-receipt.pdf`;

  return (
    <ResponsiveDialog open fullWidth maxWidth="md" onClose={onClose}>
      <DialogTitle sx={{ fontWeight: 800 }}>Purchase Receipt Preview</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          {message && <Alert severity="info">{message}</Alert>}
          {prescription && (
            <FormControlLabel
              control={
                <Checkbox
                  checked={includePrescription}
                  onChange={(e) => setIncludePrescription(e.target.checked)}
                />
              }
              label="Include linked optical prescription on receipt"
            />
          )}
          <Paper
            variant="outlined"
            sx={{ p: 2, borderRadius: 2, overflowX: "auto", bgcolor: "#fff", color: "#111" }}
          >
            <div dangerouslySetInnerHTML={{ __html: html }} />
          </Paper>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ flexWrap: "wrap", gap: 1, p: 2 }}>
        <Button onClick={onClose}>Close</Button>
        <Button startIcon={<PrintOutlined />} onClick={() => onPrint(html)}>
          Print
        </Button>
        <Button
          variant="outlined"
          disabled={busy}
          startIcon={<PictureAsPdfOutlined />}
          onClick={() => void onDownloadPdf(html, filename)}
        >
          Download PDF
        </Button>
        <Button
          variant="contained"
          color="success"
          disabled={busy}
          startIcon={<WhatsAppIcon />}
          onClick={() => void onWhatsAppPdf(html, filename)}
        >
          Send via WhatsApp
        </Button>
      </DialogActions>
    </ResponsiveDialog>
  );
}
