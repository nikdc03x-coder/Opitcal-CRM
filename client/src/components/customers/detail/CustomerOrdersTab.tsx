import { useMemo, useState } from "react";
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Collapse,
  Divider,
  FormControl,
  Grid,
  InputAdornment,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import AddOutlined from "@mui/icons-material/AddOutlined";
import DeleteOutlined from "@mui/icons-material/DeleteOutlined";
import EditOutlined from "@mui/icons-material/EditOutlined";
import ExpandMoreOutlined from "@mui/icons-material/ExpandMoreOutlined";
import ReceiptLongOutlined from "@mui/icons-material/ReceiptLongOutlined";
import SearchOutlined from "@mui/icons-material/SearchOutlined";
import ShoppingBagOutlined from "@mui/icons-material/ShoppingBagOutlined";
import { Link } from "react-router";

import type { CustomerRecord, Prescription } from "../../../models/customer";
import { getPurchaseFlag, sortPurchases, type PurchaseFlag } from "../../../utils/customerHistory";
import { ClinicalPrescriptionTable } from "./ClinicalRxView";
import {
  countItemsInRecord,
  formatCalendarDate,
  formatMoney,
  purchaseFlagInfo,
} from "./customerDetailHelpers";

export default function CustomerOrdersTab({
  customerId,
  records,
  prescriptions,
  editUrl,
  onAddPurchase,
  onOpenReceipt,
  onDeleteRecord,
}: {
  customerId: string;
  records: CustomerRecord[];
  prescriptions: Prescription[];
  editUrl: string;
  onAddPurchase: () => void;
  onOpenReceipt: (record: CustomerRecord) => void;
  onDeleteRecord: (record: CustomerRecord) => void;
}) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"ALL" | PurchaseFlag>("ALL");
  const [sortOrder, setSortOrder] = useState<"NEWEST" | "OLDEST">("NEWEST");
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

  const filtered = useMemo(() => {
    let list = sortPurchases(records);
    if (sortOrder === "OLDEST") list = [...list].reverse();
    if (filter !== "ALL") list = list.filter((r) => getPurchaseFlag(r) === filter);
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter((r) => {
        const specs = (r.specsType ?? "").toLowerCase();
        const lens = (r.lensType ?? "").toLowerCase();
        const mrp = (r.mrp ?? "").toString();
        const date = formatCalendarDate(r.purchaseDate).toLowerCase();
        const orderNo = (r.order?.orderNumber ?? "").toLowerCase();
        return (
          specs.includes(q) ||
          lens.includes(q) ||
          mrp.includes(q) ||
          date.includes(q) ||
          orderNo.includes(q)
        );
      });
    }
    return list;
  }, [records, sortOrder, filter, search]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <Stack spacing={2}>
      <Card variant="outlined" sx={{ borderRadius: 2.5 }}>
        <CardContent sx={{ p: { xs: 1.5, sm: 2 }, "&:last-child": { pb: { xs: 1.5, sm: 2 } } }}>
          <Stack
            direction={{ xs: "column", md: "row" }}
            spacing={1.25}
            sx={{ alignItems: { md: "center" } }}
          >
            <TextField
              fullWidth
              size="small"
              placeholder="Search frame, lens, order #, amount, or date..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchOutlined fontSize="small" color="action" />
                    </InputAdornment>
                  ),
                },
              }}
            />

            <Stack direction="row" spacing={1} sx={{ flexShrink: 0 }}>
              <FormControl size="small" sx={{ minWidth: 140 }}>
                <InputLabel>Product Type</InputLabel>
                <Select
                  label="Product Type"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value as "ALL" | PurchaseFlag)}
                >
                  <MenuItem value="ALL">All Types</MenuItem>
                  <MenuItem value="FRAME_AND_LENS">Frame + Lens</MenuItem>
                  <MenuItem value="FRAME_ONLY">Frame Only</MenuItem>
                  <MenuItem value="LENS_ONLY">Lens Only</MenuItem>
                </Select>
              </FormControl>

              <FormControl size="small" sx={{ minWidth: 120 }}>
                <InputLabel>Sort</InputLabel>
                <Select
                  label="Sort"
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value as "NEWEST" | "OLDEST")}
                >
                  <MenuItem value="NEWEST">Newest</MenuItem>
                  <MenuItem value="OLDEST">Oldest</MenuItem>
                </Select>
              </FormControl>
            </Stack>
          </Stack>
        </CardContent>
      </Card>

      {filtered.length === 0 ? (
        <Card variant="outlined" sx={{ borderRadius: 2.5 }}>
          <CardContent sx={{ py: 4, textAlign: "center" }}>
            <ShoppingBagOutlined color="disabled" sx={{ fontSize: 40, mb: 1 }} />
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              {records.length === 0
                ? "No orders or purchases recorded yet."
                : "No purchases match your current search or filter."}
            </Typography>
            <Button variant="contained" startIcon={<AddOutlined />} onClick={onAddPurchase}>
              Add First Purchase
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Stack spacing={1.5}>
          {filtered.map((record, index) => {
            const flag = purchaseFlagInfo[getPurchaseFlag(record)];
            const expanded = expandedIds.has(record.id) || index === 0;
            const linkedRx = record.prescriptionId
              ? (prescriptions.find((p) => p.id === record.prescriptionId) ?? null)
              : null;
            const itemsCount = countItemsInRecord(record);

            return (
              <Card
                key={record.id}
                variant="outlined"
                sx={{
                  borderRadius: 2.5,
                  borderColor: index === 0 ? "primary.main" : "divider",
                }}
              >
                <CardContent sx={{ p: { xs: 1.5, sm: 2.25 } }}>
                  <Stack
                    direction={{ xs: "column", sm: "row" }}
                    spacing={1.25}
                    onClick={() => toggleExpand(record.id)}
                    sx={{
                      justifyContent: "space-between",
                      alignItems: { sm: "center" },
                      cursor: "pointer",
                    }}
                  >
                    <Box sx={{ minWidth: 0 }}>
                      <Stack
                        direction="row"
                        spacing={0.75}
                        sx={{ alignItems: "center", flexWrap: "wrap", gap: 0.5 }}
                      >
                        <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>
                          {formatCalendarDate(record.purchaseDate ?? record.createdAt)}
                        </Typography>
                        {index === 0 && (
                          <Chip
                            size="small"
                            label="Latest"
                            color="primary"
                            sx={{ height: 22, fontWeight: 700 }}
                          />
                        )}
                        <Chip
                          size="small"
                          label={flag.label}
                          color={flag.color}
                          variant="outlined"
                          sx={{ height: 22 }}
                        />
                        {record.order && (
                          <Chip
                            size="small"
                            label={`Order #${record.order.orderNumber} · ${record.order.status}`}
                            color="info"
                            variant="outlined"
                            sx={{ height: 22 }}
                          />
                        )}
                      </Stack>
                      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                        {[record.specsType, record.lensType].filter(Boolean).join(" + ") ||
                          "No frame or lens description"}
                        {" · "}
                        {itemsCount} {itemsCount === 1 ? "item" : "items"}
                      </Typography>
                    </Box>

                    <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexShrink: 0 }}>
                      <Typography variant="h6" sx={{ fontWeight: 800 }}>
                        {formatMoney(record.mrp)}
                      </Typography>
                      <ExpandMoreOutlined
                        sx={{
                          transform: expanded ? "rotate(180deg)" : "rotate(0deg)",
                          transition: "transform 150ms",
                        }}
                      />
                    </Stack>
                  </Stack>

                  <Collapse in={expanded} unmountOnExit>
                    <Divider sx={{ my: 1.75 }} />
                    <Grid container spacing={2}>
                      <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{ fontWeight: 650 }}
                        >
                          Frame / Specs
                        </Typography>
                        <Typography variant="body2" sx={{ fontWeight: 650 }}>
                          {record.specsType || "Not recorded"}
                        </Typography>
                      </Grid>
                      <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{ fontWeight: 650 }}
                        >
                          Lens Type
                        </Typography>
                        <Typography variant="body2" sx={{ fontWeight: 650 }}>
                          {record.lensType || "Not recorded"}
                        </Typography>
                      </Grid>
                      <Grid size={{ xs: 6, sm: 4, md: 2 }}>
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{ fontWeight: 650 }}
                        >
                          Pricing Mode
                        </Typography>
                        <Typography variant="body2" sx={{ fontWeight: 650 }}>
                          {record.pricingMode === "SPLIT" ? "Split Rates" : "Total MRP"}
                        </Typography>
                      </Grid>
                      <Grid size={{ xs: 6, sm: 4, md: 2 }}>
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{ fontWeight: 650 }}
                        >
                          Frame / Lens Rate
                        </Typography>
                        <Typography variant="body2" sx={{ fontWeight: 650 }}>
                          {record.pricingMode === "SPLIT"
                            ? `${formatMoney(record.frameRate)} / ${formatMoney(record.lensRate)}`
                            : "Included in MRP"}
                        </Typography>
                      </Grid>
                      <Grid size={{ xs: 12, sm: 4, md: 2 }}>
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{ fontWeight: 650 }}
                        >
                          Total MRP
                        </Typography>
                        <Typography variant="body2" sx={{ fontWeight: 800 }}>
                          {formatMoney(record.mrp)}
                        </Typography>
                      </Grid>
                    </Grid>

                    {linkedRx && (
                      <Paper variant="outlined" sx={{ mt: 2, p: 1.5, borderRadius: 2 }}>
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{ fontWeight: 700, display: "block", mb: 1 }}
                        >
                          Linked Prescription ({formatCalendarDate(linkedRx.createdAt)})
                        </Typography>
                        <ClinicalPrescriptionTable prescription={linkedRx} compact />
                      </Paper>
                    )}

                    <Stack direction="row" spacing={1} sx={{ mt: 2, flexWrap: "wrap", gap: 1 }}>
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<ReceiptLongOutlined />}
                        onClick={() => onOpenReceipt(record)}
                      >
                        Receipt / Share PDF
                      </Button>
                      <Button
                        size="small"
                        variant="outlined"
                        component={Link}
                        to={`${editUrl}${editUrl.includes("?") ? "&" : "?"}tab=purchase&recordId=${record.id}`}
                        startIcon={<EditOutlined />}
                      >
                        Edit Purchase
                      </Button>
                      <Button
                        size="small"
                        color="error"
                        startIcon={<DeleteOutlined />}
                        onClick={() => onDeleteRecord(record)}
                        data-customer-id={customerId}
                      >
                        Trash
                      </Button>
                    </Stack>
                  </Collapse>
                </CardContent>
              </Card>
            );
          })}
        </Stack>
      )}
    </Stack>
  );
}
