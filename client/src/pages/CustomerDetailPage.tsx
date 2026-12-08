import { useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  DialogActions,
  DialogContent,
  DialogTitle,
  Skeleton,
  Stack,
  Tab,
  Tabs,
  Typography,
} from "@mui/material";
import ArrowBackOutlined from "@mui/icons-material/ArrowBackOutlined";
import ReceiptLongOutlined from "@mui/icons-material/ReceiptLongOutlined";
import StickyNote2Outlined from "@mui/icons-material/StickyNote2Outlined";
import TimelineOutlined from "@mui/icons-material/TimelineOutlined";
import VisibilityOutlined from "@mui/icons-material/VisibilityOutlined";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";

import { deleteCustomer, deletePurchase, getCustomer } from "../services/customerApi";
import type { CustomerDetails, CustomerRecord } from "../models/customer";
import { sortPrescriptions, sortPurchases } from "../utils/customerHistory";
import {
  openCustomerWhatsApp,
  printDocument,
  shareOrDownloadPdf,
} from "../utils/customerDocuments";
import AddPurchaseDialog from "../components/customers/AddPurchaseDialog";
import ResponsiveDialog from "../components/layout/ResponsiveDialog";
import SectionErrorBoundary from "../components/common/SectionErrorBoundary";
import CustomerLookupBar from "../components/customers/detail/CustomerLookupBar";
import CustomerProfileHeader from "../components/customers/detail/CustomerProfileHeader";
import CustomerKpiStrip from "../components/customers/detail/CustomerKpiStrip";
import CustomerTimelineTab from "../components/customers/detail/CustomerTimelineTab";
import CustomerOrdersTab from "../components/customers/detail/CustomerOrdersTab";
import CustomerPrescriptionsTab from "../components/customers/detail/CustomerPrescriptionsTab";
import CustomerNotesTab from "../components/customers/detail/CustomerNotesTab";
import {
  ClinicalPrescriptionTable,
  ReceiptPreviewDialog,
} from "../components/customers/detail/ClinicalRxView";

function CustomerDetailsSkeleton() {
  return (
    <Stack spacing={2.5} sx={{ maxWidth: 1320, mx: "auto" }}>
      <Skeleton variant="rounded" height={42} />
      <Skeleton variant="rounded" height={110} sx={{ borderRadius: 3 }} />
      <Skeleton variant="rounded" height={96} sx={{ borderRadius: 2.5 }} />
      <Skeleton variant="rounded" height={320} sx={{ borderRadius: 2.5 }} />
    </Stack>
  );
}

export default function CustomerDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();

  const [customer, setCustomer] = useState<CustomerDetails | null>(null);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState(0);

  const [purchaseMessage, setPurchaseMessage] = useState("");
  const [documentMessage, setDocumentMessage] = useState("");
  const [documentBusy, setDocumentBusy] = useState(false);

  const [selectedRecord, setSelectedRecord] = useState<CustomerRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CustomerRecord | "customer" | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const purchaseDialogOpen = params.get("newPurchase") === "1";
  const searchTerm = params.get("search") ?? "";
  const backUrl = searchTerm ? `/customers?search=${encodeURIComponent(searchTerm)}` : "/customers";

  function setPurchaseDialogOpen(open: boolean) {
    const next = new URLSearchParams(params);
    if (open) next.set("newPurchase", "1");
    else next.delete("newPurchase");
    setParams(next, { replace: true });
  }

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();

    getCustomer(id, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setError("");
          setCustomer(data);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setCustomer(null);
          setError(err instanceof Error ? err.message : "Unable to load customer details.");
        }
      });

    return () => controller.abort();
  }, [id]);

  async function refreshCustomer() {
    if (!id) return;
    try {
      const data = await getCustomer(id);
      setCustomer(data);
    } catch {
      // Keep current view if background refresh fails.
    }
  }

  async function handleDownloadPdf(
    content: string,
    filename: string,
    type: "receipt" | "prescription" = "receipt",
  ) {
    if (documentBusy) return;
    setDocumentBusy(true);
    setDocumentMessage("");
    try {
      const result = await shareOrDownloadPdf(content, filename, type);
      setDocumentMessage(
        result === "shared" ? "Device share completed." : "PDF downloaded successfully.",
      );
    } catch (err) {
      setDocumentMessage(err instanceof Error ? err.message : "Unable to prepare PDF.");
    } finally {
      setDocumentBusy(false);
    }
  }

  async function handleWhatsAppPdf(content: string, filename: string) {
    if (!customer || documentBusy) return;
    setDocumentBusy(true);
    setDocumentMessage("");
    try {
      const result = await shareOrDownloadPdf(content, filename, "receipt");
      if (result === "shared") {
        setDocumentMessage("PDF handed to device share menu. Select WhatsApp and send.");
        return;
      }
      try {
        openCustomerWhatsApp(customer.mobNumber, "");
        setDocumentMessage("PDF downloaded. Attach it in WhatsApp and press Send.");
      } catch (chatErr) {
        setDocumentMessage(
          chatErr instanceof Error
            ? `PDF downloaded, but WhatsApp could not open: ${chatErr.message}`
            : "PDF downloaded. Open WhatsApp manually and attach it.",
        );
      }
    } catch (err) {
      setDocumentMessage(err instanceof Error ? err.message : "Could not prepare WhatsApp PDF.");
    } finally {
      setDocumentBusy(false);
    }
  }

  async function confirmDelete() {
    if (!customer || !deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError("");
    try {
      if (deleteTarget === "customer") {
        await deleteCustomer(customer.id);
        navigate(backUrl, { replace: true });
      } else {
        await deletePurchase(customer.id, deleteTarget.id);
        setDeleteTarget(null);
        setPurchaseMessage("Purchase moved to Trash.");
        await refreshCustomer();
      }
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Unable to delete.");
    } finally {
      setDeleting(false);
    }
  }

  const loading = Boolean(id) && !error && (!customer || customer.id !== id);
  if (loading) {
    return <CustomerDetailsSkeleton />;
  }

  if (!customer) {
    return (
      <Stack spacing={2} sx={{ maxWidth: 800, mx: "auto", mt: 4 }}>
        <Alert severity="error">{error || "Customer not found."}</Alert>
        <Button
          component={Link}
          to={backUrl}
          startIcon={<ArrowBackOutlined />}
          sx={{ width: "fit-content" }}
        >
          Back to Customers
        </Button>
      </Stack>
    );
  }

  const editUrl = searchTerm
    ? `/customers/${customer.id}/edit?search=${encodeURIComponent(searchTerm)}`
    : `/customers/${customer.id}/edit`;

  const sortedRecords = sortPurchases(customer.records);
  const sortedPrescriptions = sortPrescriptions(customer.prescriptions);
  const totalSpend = customer.records.reduce((sum, item) => sum + (Number(item.mrp) || 0), 0);
  const lastVisitDate = sortedRecords[0]?.purchaseDate ?? sortedRecords[0]?.createdAt ?? null;

  return (
    <Box sx={{ width: "100%", minWidth: 0, maxWidth: 1320, mx: "auto", pb: 6 }}>
      <Stack spacing={2}>
        <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center" }}>
          <Button
            component={Link}
            to={backUrl}
            size="small"
            startIcon={<ArrowBackOutlined />}
            sx={{ fontWeight: 650, color: "text.secondary" }}
          >
            Back to Customers
          </Button>
        </Stack>

        <CustomerLookupBar currentCustomerId={customer.id} currentPhone={customer.mobNumber} />

        {purchaseMessage && (
          <Alert severity="success" onClose={() => setPurchaseMessage("")}>
            {purchaseMessage}
          </Alert>
        )}

        <CustomerProfileHeader
          customer={customer}
          totalSpend={totalSpend}
          lastVisitDate={lastVisitDate}
          editUrl={editUrl}
          onAddPurchase={() => setPurchaseDialogOpen(true)}
          onDeleteCustomer={() => {
            setDeleteError("");
            setDeleteTarget("customer");
          }}
        />

        <CustomerKpiStrip
          customer={customer}
          sortedRecords={sortedRecords}
          totalSpend={totalSpend}
        />

        <Box sx={{ borderBottom: 1, borderColor: "divider" }}>
          <Tabs
            value={activeTab}
            onChange={(_, next: number) => setActiveTab(next)}
            variant="scrollable"
            scrollButtons="auto"
            allowScrollButtonsMobile
            aria-label="Customer details workspace tabs"
            sx={{ minHeight: 44 }}
          >
            <Tab
              icon={<TimelineOutlined fontSize="small" />}
              iconPosition="start"
              label="Overview"
              sx={{ minHeight: 44, textTransform: "none", fontWeight: 700 }}
            />
            <Tab
              icon={<ReceiptLongOutlined fontSize="small" />}
              iconPosition="start"
              label={`Orders & Products (${sortedRecords.length})`}
              sx={{ minHeight: 44, textTransform: "none", fontWeight: 700 }}
            />
            <Tab
              icon={<VisibilityOutlined fontSize="small" />}
              iconPosition="start"
              label={`Prescriptions (${sortedPrescriptions.length})`}
              sx={{ minHeight: 44, textTransform: "none", fontWeight: 700 }}
            />
            <Tab
              icon={<StickyNote2Outlined fontSize="small" />}
              iconPosition="start"
              label="Notes & Reminders"
              sx={{ minHeight: 44, textTransform: "none", fontWeight: 700 }}
            />
          </Tabs>
        </Box>

        <SectionErrorBoundary title="Customer workspace">
          {activeTab === 0 && (
            <CustomerTimelineTab
              customer={customer}
              sortedRecords={sortedRecords}
              sortedPrescriptions={sortedPrescriptions}
              onSelectPurchaseTab={() => setActiveTab(1)}
              onSelectRxTab={() => setActiveTab(2)}
            />
          )}

          {activeTab === 1 && (
            <CustomerOrdersTab
              customerId={customer.id}
              records={sortedRecords}
              prescriptions={sortedPrescriptions}
              editUrl={editUrl}
              onAddPurchase={() => setPurchaseDialogOpen(true)}
              onOpenReceipt={(record) => {
                setDocumentMessage("");
                setSelectedRecord(record);
              }}
              onDeleteRecord={(record) => {
                setDeleteError("");
                setDeleteTarget(record);
              }}
            />
          )}

          {activeTab === 2 && (
            <CustomerPrescriptionsTab
              customer={customer}
              prescriptions={sortedPrescriptions}
              editUrl={editUrl}
              busy={documentBusy}
              documentMessage={documentMessage}
              onPrint={(html) => printDocument(html, `${customer.name} — Prescription`)}
              onDownloadPdf={(html, filename) => handleDownloadPdf(html, filename, "prescription")}
              onWhatsAppPdf={handleWhatsAppPdf}
            />
          )}

          {activeTab === 3 && <CustomerNotesTab customer={customer} editUrl={editUrl} />}
        </SectionErrorBoundary>
      </Stack>

      {purchaseDialogOpen && (
        <AddPurchaseDialog
          customer={customer}
          onClose={() => setPurchaseDialogOpen(false)}
          onSuccess={() => {
            setPurchaseMessage("New purchase saved.");
            void refreshCustomer();
          }}
          renderPrescriptionPreview={(rx) => (
            <ClinicalPrescriptionTable prescription={rx} compact />
          )}
        />
      )}

      <ReceiptPreviewDialog
        customer={customer}
        record={selectedRecord}
        prescription={
          selectedRecord?.prescriptionId
            ? (sortedPrescriptions.find((p) => p.id === selectedRecord.prescriptionId) ?? null)
            : null
        }
        busy={documentBusy}
        message={documentMessage}
        onClose={() => setSelectedRecord(null)}
        onPrint={(html) => printDocument(html, `${customer.name} — Receipt`)}
        onDownloadPdf={(html, filename) => handleDownloadPdf(html, filename, "receipt")}
        onWhatsAppPdf={handleWhatsAppPdf}
      />

      <ResponsiveDialog
        open={deleteTarget !== null}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      >
        <DialogTitle sx={{ fontWeight: 800 }}>
          {deleteTarget === "customer" ? "Move Customer to Trash?" : "Move Purchase to Trash?"}
        </DialogTitle>
        <DialogContent>
          {deleteError && (
            <Alert severity="error" sx={{ mb: 1.5 }}>
              {deleteError}
            </Alert>
          )}
          <Typography variant="body2">
            {deleteTarget === "customer"
              ? `This will move ${customer.name} and their history to Trash. You can restore them later from Trash.`
              : "This purchase record will be moved to Trash and excluded from active analytics."}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button disabled={deleting} onClick={() => setDeleteTarget(null)}>
            Cancel
          </Button>
          <Button
            variant="contained"
            color="error"
            disabled={deleting}
            onClick={() => void confirmDelete()}
          >
            {deleting ? "Moving..." : "Move to Trash"}
          </Button>
        </DialogActions>
      </ResponsiveDialog>
    </Box>
  );
}
