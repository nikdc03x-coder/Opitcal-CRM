import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { Link, useSearchParams } from "react-router";
import {
  Box,
  Typography,
  Card,
  CardContent,
  Grid,
  Button,
  Chip,
  Tabs,
  Tab,
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
  Checkbox,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  MenuItem,
  Alert,
  Tooltip,
  Stack,
  Divider,
  LinearProgress,
  TablePagination,
  Snackbar,
} from "@mui/material";
import RefreshOutlined from "@mui/icons-material/RefreshOutlined";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import PlayArrowOutlined from "@mui/icons-material/PlayArrowOutlined";
import PauseOutlined from "@mui/icons-material/PauseOutlined";
import BlockOutlined from "@mui/icons-material/BlockOutlined";
import CheckCircleOutlined from "@mui/icons-material/CheckCircleOutlined";
import SendOutlined from "@mui/icons-material/SendOutlined";
import VisibilityOutlined from "@mui/icons-material/VisibilityOutlined";
import SettingsOutlined from "@mui/icons-material/SettingsOutlined";
import PersonSearchOutlined from "@mui/icons-material/PersonSearchOutlined";
import DeleteOutlined from "@mui/icons-material/DeleteOutlined";
import CalendarTodayOutlined from "@mui/icons-material/CalendarTodayOutlined";
import RestartAltOutlined from "@mui/icons-material/RestartAltOutlined";
import OpenInNewOutlined from "@mui/icons-material/OpenInNewOutlined";
import SkipNextOutlined from "@mui/icons-material/SkipNextOutlined";
import CloseOutlined from "@mui/icons-material/CloseOutlined";
import HistoryOutlined from "@mui/icons-material/HistoryOutlined";
import EventAvailableOutlined from "@mui/icons-material/EventAvailableOutlined";
import AccessTimeOutlined from "@mui/icons-material/AccessTimeOutlined";
import DoneAllOutlined from "@mui/icons-material/DoneAllOutlined";
import ErrorOutlineOutlined from "@mui/icons-material/ErrorOutlineOutlined";
import MessageOutlined from "@mui/icons-material/MessageOutlined";
import ContentCopyOutlined from "@mui/icons-material/ContentCopyOutlined";
import DashboardOutlined from "@mui/icons-material/DashboardOutlined";
import TaskAltOutlined from "@mui/icons-material/TaskAltOutlined";
import WhatsAppFormattedText from "../components/reminders/WhatsAppFormattedText";
import ShortLinksSettingsCard from "../components/reminders/ShortLinksSettingsCard";
import { theme as lightTheme } from "../theme/theme";

import {
  fetchReminderDashboard,
  fetchDueRemindersPage,
  fetchUpcomingReminders,
  fetchReminderHistory,
  fetchReminderSequences,
  syncReminders,
  confirmManualSend,
  sendMetaTestApi,
  sendDirectMetaTestApi,
  pauseReminderSequence,
  resumeReminderSequence,
  cancelReminderSequence,
  completeReminderSequence,
  bulkCancelReminderSequences,
  rescheduleReminderAttempt,
  updateReminderSettings,
  updateReminderTemplate,
  restoreDefaultTemplate,
  updateCustomerConsent,
  searchCustomersForReminder,
  sendEarlyReminder,
  fetchShortLinks,
  type DueReminderItem,
  type DueRemindersPageResponse,
  type ReminderHistoryItem,
  type ReminderSequenceItem,
  type ReminderDashboardData,
  type ShortLinkItem,
  type ShortLinksResponse,
} from "../services/reminderApi";
import { fetchSwr, getSwrData } from "../services/swrCache";

export default function EyeCheckupRemindersPage() {
  const [searchParams] = useSearchParams();
  const urlSearchParam = searchParams.get("search") || "";

  // Tabs: 0: Overview, 1: Due, 2: Upcoming, 3: History, 4: Cancelled/Paused, 5: Templates, 6: Settings
  const [tabIndex, setTabIndex] = useState<number>(() => {
    const tabParam = searchParams.get("tab");
    if (tabParam === "due") return 1;
    if (tabParam === "upcoming") return 2;
    if (tabParam === "history") return 3;
    if (tabParam === "paused") return 4;
    if (tabParam === "templates") return 5;
    if (tabParam === "settings") return 6;
    return urlSearchParam ? 1 : 0;
  });

  const DUE_SERVER_LIMIT = 100;
  const initialDashboard = getSwrData<ReminderDashboardData>("reminders:dashboard")?.data ?? null;
  const initialDuePage = getSwrData<DueRemindersPageResponse>(
    `reminders:due:${urlSearchParam.trim()}:1`,
  )?.data;

  const [loading, setLoading] = useState(() => !initialDashboard);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(
    () => initialDashboard?.syncedAt ?? null,
  );

  // Dashboard Data (seeded from SWR cache for instant tab revisit)
  const [dashboard, setDashboard] = useState<ReminderDashboardData | null>(initialDashboard);
  const [dueList, setDueList] = useState<DueReminderItem[]>(() => initialDuePage?.data ?? []);
  const [dueTotalCount, setDueTotalCount] = useState<number>(() => initialDuePage?.totalCount ?? 0);
  const [dueTotalPages, setDueTotalPages] = useState<number>(() => initialDuePage?.totalPages ?? 1);
  const [dueServerPage, setDueServerPage] = useState<number>(1);
  const [upcomingList, setUpcomingList] = useState<DueReminderItem[]>(
    () => getSwrData<DueReminderItem[]>("reminders:upcoming:")?.data ?? [],
  );
  const [historyList, setHistoryList] = useState<ReminderHistoryItem[]>(
    () => getSwrData<ReminderHistoryItem[]>("reminders:history::")?.data ?? [],
  );
  const [sequences, setSequences] = useState<ReminderSequenceItem[]>(
    () => getSwrData<ReminderSequenceItem[]>("reminders:sequences:PAUSED:")?.data ?? [],
  );

  // Search & Filters per section
  const [dueSearchQuery, setDueSearchQuery] = useState(urlSearchParam);
  const [upcomingSearchQuery, setUpcomingSearchQuery] = useState("");
  const [historySearchQuery, setHistorySearchQuery] = useState("");
  const [historyStatusFilter, setHistoryStatusFilter] = useState("");
  const [sequenceStatusFilter, setSequenceStatusFilter] = useState("PAUSED");
  const [sequenceSearchQuery, setSequenceSearchQuery] = useState("");

  // Debounced search terms to avoid firing 6 API calls per keystroke
  const [debouncedSearch, setDebouncedSearch] = useState({
    due: urlSearchParam,
    upcoming: "",
    history: "",
    sequence: "",
  });

  // Pagination & multi-selection declared before effects that reset them on search change
  const [duePage, setDuePage] = useState(0);
  const [dueRowsPerPage, setDueRowsPerPage] = useState(10);
  const [historyPage, setHistoryPage] = useState(0);
  const [historyRowsPerPage, setHistoryRowsPerPage] = useState(10);
  const [selectedDueIds, setSelectedDueIds] = useState<string[]>([]);
  const prevDueSearchRef = useRef(urlSearchParam);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (prevDueSearchRef.current !== dueSearchQuery) {
        prevDueSearchRef.current = dueSearchQuery;
        setDueServerPage(1);
        setDuePage(0);
        setSelectedDueIds([]);
      }
      setDebouncedSearch({
        due: dueSearchQuery,
        upcoming: upcomingSearchQuery,
        history: historySearchQuery,
        sequence: sequenceSearchQuery,
      });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [dueSearchQuery, upcomingSearchQuery, historySearchQuery, sequenceSearchQuery]);

  // Queue Bucket & Step Filters
  const [dueBucketFilter, setDueBucketFilter] = useState<"ALL" | "OVERDUE" | "DUE_TODAY">("ALL");
  const [dueStepFilter, setDueStepFilter] = useState<"ALL" | 1 | 2 | 3>("ALL");
  const [upcomingWindowFilter, setUpcomingWindowFilter] = useState<"ALL" | "7D" | "30D">("ALL");

  // Short Links State
  const [shortLinks, setShortLinks] = useState<ShortLinkItem[]>([]);
  const [shortLinksLocalhost, setShortLinksLocalhost] = useState<boolean>(true);

  // Toast Notification State
  const [toast, setToast] = useState<{
    open: boolean;
    message: string;
    severity: "success" | "info" | "warning" | "error";
  }>({ open: false, message: "", severity: "success" });

  // Multi-selection for bulk manual sending / removal
  const [bulkQueue, setBulkQueue] = useState<DueReminderItem[]>([]);
  const [bulkQueueIndex, setBulkQueueIndex] = useState<number | null>(null);
  const bulkStatsRef = useRef<{ confirmed: number; skipped: number }>({ confirmed: 0, skipped: 0 });
  const [bulkActionBusy, setBulkActionBusy] = useState(false);
  const bulkActionBusyRef = useRef(false);

  // Preview & Custom Edit Dialog
  const [previewItem, setPreviewItem] = useState<DueReminderItem | null>(null);
  const [customMessageOverride, setCustomMessageOverride] = useState<string | null>(null);
  const [nextCheckupInput, setNextCheckupInput] = useState<string>("");
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [metaSendError, setMetaSendError] = useState<string | null>(null);
  const [metaSending, setMetaSending] = useState(false);
  const [previewViewMode, setPreviewViewMode] = useState<"preview" | "edit">("preview");
  const awaitingWhatsAppReturnRef = useRef(false);
  const [highlightConfirmBtn, setHighlightConfirmBtn] = useState(false);
  const confirmSentBtnRef = useRef<HTMLButtonElement>(null);

  // Live Mode Confirmation & Direct Test State
  const [liveConfirmTarget, setLiveConfirmTarget] = useState<{
    source: "switcher" | "settings";
  } | null>(null);
  const [directTestResult, setDirectTestResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);
  const [directTesting, setDirectTesting] = useState(false);

  // Reschedule Dialog
  const [rescheduleTarget, setRescheduleTarget] = useState<{
    attemptId: string;
    customerName: string;
    currentDate: string;
    newDate: string;
  } | null>(null);

  // Early Send Dialog
  const [earlySendOpen, setEarlySendOpen] = useState(false);
  const earlyInputRef = useRef<HTMLInputElement>(null);
  const earlyTriggerRef = useRef<HTMLButtonElement>(null);
  const pendingEarlyPreview = useRef<DueReminderItem | null>(null);
  const [earlyQuery, setEarlyQuery] = useState("");
  const [earlySearchResults, setEarlySearchResults] = useState<
    Array<{
      id: string;
      name: string;
      mobNumber: string | null;
      normalizedPhone?: string;
      isValidPhone: boolean;
      phoneError?: string;
      consentStatus: "OPTED_IN" | "OPTED_OUT" | "UNSPECIFIED";
      latestPurchaseDate: string | null;
      specsType: string | null;
    }>
  >([]);
  const [earlySearching, setEarlySearching] = useState(false);

  // Settings State
  const [selectedMode, setSelectedMode] = useState<string>("MANUAL_FREE");
  const [optOutKeywords, setOptOutKeywords] = useState<string>("STOP,UNSUBSCRIBE,CANCEL");

  // Template Editing State
  const [editingTemplate, setEditingTemplate] = useState<{
    id: string;
    stepNumber: number;
    title: string;
    bodyText: string;
  } | null>(null);
  const templateBodyInputRef = useRef<HTMLTextAreaElement>(null);

  const renderSampleTemplatePreview = (bodyText: string) =>
    bodyText
      .replace(/\{\{\s*customerName\s*\}\}/g, "Ramesh Kumar")
      .replace(/\{\{\s*purchaseDate\s*\}\}/g, "2026-04-15")
      .replace(/\{\{\s*specsType\s*\}\}/g, "Progressive Eyeglasses")
      .replace(/\{\{\s*shopName\s*\}\}/g, "Harshu Chasma Ghar")
      .replace(
        /\{\{\s*reviewLink\s*\}\}/g,
        dashboard?.shortLinksConfig?.reviewLink || "http://localhost:5000/r/review",
      )
      .replace(
        /\{\{\s*instaLink\s*\}\}/g,
        dashboard?.shortLinksConfig?.instaLink || "http://localhost:5000/r/insta",
      );

  const insertIntoEditingTemplate = (snippet: string, wrapPair?: [string, string]) => {
    if (!editingTemplate) return;
    const el = templateBodyInputRef.current;
    const text = editingTemplate.bodyText;
    if (!el) {
      const next = wrapPair ? `${text}${wrapPair[0]}text${wrapPair[1]}` : `${text}${snippet}`;
      setEditingTemplate({ ...editingTemplate, bodyText: next });
      return;
    }
    const start = el.selectionStart ?? text.length;
    const end = el.selectionEnd ?? text.length;
    const selected = text.slice(start, end);
    const inserted = wrapPair ? `${wrapPair[0]}${selected || "text"}${wrapPair[1]}` : snippet;
    const nextText = text.slice(0, start) + inserted + text.slice(end);
    setEditingTemplate({ ...editingTemplate, bodyText: nextText });
    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + inserted.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  // Consent Management Dialog
  const [consentDialog, setConsentDialog] = useState<{
    customerId: string;
    customerName: string;
    currentStatus: string;
  } | null>(null);
  const [newConsentStatus, setNewConsentStatus] = useState<
    "OPTED_IN" | "OPTED_OUT" | "UNSPECIFIED"
  >("UNSPECIFIED");

  // Fetch dashboard + active tab data lazily (using SWR cache across tab switches)
  const loadAll = useCallback(
    async (options?: { force?: boolean; includeAllTabs?: boolean }) => {
      const opts =
        options && typeof options === "object" && !("nativeEvent" in options) ? options : undefined;
      const force = Boolean(opts?.force);
      const includeAll = Boolean(opts?.includeAllTabs);
      try {
        const dashKey = "reminders:dashboard";
        const dueKey = `reminders:due:${debouncedSearch.due.trim()}:${dueServerPage}`;
        const upcomingKey = `reminders:upcoming:${debouncedSearch.upcoming.trim()}`;
        const historyKey = `reminders:history:${debouncedSearch.history.trim()}:${historyStatusFilter}`;
        const seqKey = `reminders:sequences:${sequenceStatusFilter}:${debouncedSearch.sequence.trim()}`;
        const shortKey = "reminders:shortlinks";

        if (!getSwrData(dashKey)) {
          setLoading(true);
        }
        setError(null);

        const needDue = includeAll || tabIndex === 1 || tabIndex === 0;
        const needUpcoming = includeAll || tabIndex === 2;
        const needHistory = includeAll || tabIndex === 3;
        const needSeq = includeAll || tabIndex === 4;
        const needShortLinks = includeAll || tabIndex === 6;

        const tasks: Array<{
          label: string;
          run: Promise<unknown>;
          apply: (val: unknown) => void;
        }> = [
          {
            label: "Dashboard stats",
            run: fetchSwr(dashKey, fetchReminderDashboard, { ttlMs: 20_000, force }),
            apply: (val) => {
              const dashData = val as ReminderDashboardData;
              setDashboard(dashData);
              setSelectedMode(dashData.mode);
              setOptOutKeywords(dashData.optOutKeywords);
            },
          },
        ];

        if (needDue) {
          const cachedDue = !force ? getSwrData<DueRemindersPageResponse>(dueKey) : null;
          if (cachedDue) {
            setDueList(cachedDue.data.data);
            setDueTotalCount(cachedDue.data.totalCount);
            setDueTotalPages(cachedDue.data.totalPages);
          }
          tasks.push({
            label: "Due reminders",
            run: fetchSwr(
              dueKey,
              () => fetchDueRemindersPage(debouncedSearch.due, dueServerPage, DUE_SERVER_LIMIT),
              { ttlMs: 20_000, force },
            ),
            apply: (val) => {
              const pageRes = val as DueRemindersPageResponse;
              setDueList(pageRes.data);
              setDueTotalCount(pageRes.totalCount);
              setDueTotalPages(pageRes.totalPages);
            },
          });
        }

        if (needUpcoming) {
          const cachedUpcoming = !force ? getSwrData<DueReminderItem[]>(upcomingKey) : null;
          if (cachedUpcoming) setUpcomingList(cachedUpcoming.data);
          tasks.push({
            label: "Upcoming reminders",
            run: fetchSwr(upcomingKey, () => fetchUpcomingReminders(debouncedSearch.upcoming), {
              ttlMs: 20_000,
              force,
            }),
            apply: (val) => setUpcomingList(val as DueReminderItem[]),
          });
        }

        if (needHistory) {
          const cachedHistory = !force ? getSwrData<ReminderHistoryItem[]>(historyKey) : null;
          if (cachedHistory) setHistoryList(cachedHistory.data);
          tasks.push({
            label: "Reminder history",
            run: fetchSwr(
              historyKey,
              () => fetchReminderHistory(debouncedSearch.history, historyStatusFilter),
              { ttlMs: 20_000, force },
            ),
            apply: (val) => setHistoryList(val as ReminderHistoryItem[]),
          });
        }

        if (needSeq) {
          const cachedSeq = !force ? getSwrData<ReminderSequenceItem[]>(seqKey) : null;
          if (cachedSeq) setSequences(cachedSeq.data);
          tasks.push({
            label: "Sequences",
            run: fetchSwr(
              seqKey,
              () => fetchReminderSequences(sequenceStatusFilter, debouncedSearch.sequence),
              { ttlMs: 20_000, force },
            ),
            apply: (val) => setSequences(val as ReminderSequenceItem[]),
          });
        }

        if (needShortLinks) {
          const cachedShort = !force ? getSwrData<ShortLinksResponse>(shortKey) : null;
          if (cachedShort) {
            setShortLinks(cachedShort.data.links);
            setShortLinksLocalhost(cachedShort.data.isLocalhost);
          }
          tasks.push({
            label: "Short links",
            run: fetchSwr(shortKey, fetchShortLinks, { ttlMs: 60_000, force }),
            apply: (val) => {
              const sl = val as ShortLinksResponse;
              setShortLinks(sl.links);
              setShortLinksLocalhost(sl.isLocalhost);
            },
          });
        }

        const results = await Promise.allSettled(tasks.map((t) => t.run));
        const failures: string[] = [];
        results.forEach((res, idx) => {
          if (res.status === "fulfilled") {
            tasks[idx].apply(res.value);
          } else {
            failures.push(res.reason instanceof Error ? res.reason.message : tasks[idx].label);
          }
        });

        if (failures.length < results.length) {
          setLastUpdatedAt(new Date().toISOString());
        }

        if (failures.length > 0) {
          setError(
            failures.length === 1
              ? `Failed to refresh section: ${failures[0]}`
              : `Some reminder sections could not load (${failures.length}). ${failures[0]}`,
          );
        }
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Failed to load reminder dashboard data");
      } finally {
        setLoading(false);
      }
    },
    [
      tabIndex,
      dueServerPage,
      debouncedSearch.due,
      debouncedSearch.upcoming,
      debouncedSearch.history,
      historyStatusFilter,
      sequenceStatusFilter,
      debouncedSearch.sequence,
    ],
  );

  // Lightweight refresh after queue mutations
  const refreshQueues = useCallback(async () => {
    const results = await Promise.allSettled([
      fetchSwr("reminders:dashboard", fetchReminderDashboard, { force: true }),
      fetchSwr(
        `reminders:due:${debouncedSearch.due.trim()}:${dueServerPage}`,
        () => fetchDueRemindersPage(debouncedSearch.due, dueServerPage, DUE_SERVER_LIMIT),
        { force: true },
      ),
      ...(tabIndex === 3
        ? [
            fetchSwr(
              `reminders:history:${debouncedSearch.history.trim()}:${historyStatusFilter}`,
              () => fetchReminderHistory(debouncedSearch.history, historyStatusFilter),
              { force: true },
            ),
          ]
        : []),
      ...(tabIndex === 4
        ? [
            fetchSwr(
              `reminders:sequences:${sequenceStatusFilter}:${debouncedSearch.sequence.trim()}`,
              () => fetchReminderSequences(sequenceStatusFilter, debouncedSearch.sequence),
              { force: true },
            ),
          ]
        : []),
    ]);
    if (results[0]?.status === "fulfilled") setDashboard(results[0].value as ReminderDashboardData);
    if (results[1]?.status === "fulfilled") {
      const pageRes = results[1].value as DueRemindersPageResponse;
      setDueList(pageRes.data);
      setDueTotalCount(pageRes.totalCount);
      setDueTotalPages(pageRes.totalPages);
    }
    if (tabIndex === 3 && results[2]?.status === "fulfilled") {
      setHistoryList(results[2].value as ReminderHistoryItem[]);
    }
    if (tabIndex === 4 && results[2]?.status === "fulfilled") {
      setSequences(results[2].value as ReminderSequenceItem[]);
    }
    setLastUpdatedAt(new Date().toISOString());
  }, [
    tabIndex,
    dueServerPage,
    debouncedSearch.due,
    debouncedSearch.history,
    historyStatusFilter,
    sequenceStatusFilter,
    debouncedSearch.sequence,
  ]);

  useEffect(() => {
    void Promise.resolve().then(() => {
      void loadAll();
    });
  }, [loadAll]);

  // Derived active message and dynamic wa.me URL
  const activeMessage =
    customMessageOverride !== null ? customMessageOverride : previewItem?.renderedMessage || "";

  const dynamicClickToChatUrl = useMemo(() => {
    if (!previewItem) return "";
    const phone =
      previewItem.normalizedPhone ||
      (previewItem.mobNumber ? previewItem.mobNumber.replace(/\D/g, "") : "");
    const encoded = encodeURIComponent(activeMessage);
    return `https://wa.me/${phone}?text=${encoded}`;
  }, [previewItem, activeMessage]);

  const showToast = useCallback(
    (message: string, severity: "success" | "info" | "warning" | "error" = "success") => {
      setToast({ open: true, message, severity });
    },
    [],
  );

  const getStepBadgeLabel = (stepNumber: number) => {
    if (stepNumber === 1) return "1st Reminder · Hinglish";
    if (stepNumber === 2) return "2nd Follow-up · Hindi";
    return "3rd Final Follow-up";
  };

  const openPreview = (item: DueReminderItem) => {
    setCustomMessageOverride(null);
    setNextCheckupInput("");
    setCopiedMsg(false);
    setMetaSendError(null);
    setPreviewViewMode("preview");
    awaitingWhatsAppReturnRef.current = false;
    setHighlightConfirmBtn(false);
    setPreviewItem(item);
  };

  const closePreview = () => {
    setPreviewItem(null);
    setCustomMessageOverride(null);
    setNextCheckupInput("");
    setCopiedMsg(false);
    setMetaSendError(null);
    awaitingWhatsAppReturnRef.current = false;
    setHighlightConfirmBtn(false);
  };

  const handleOpenWhatsAppLink = () => {
    if (!dynamicClickToChatUrl) return;
    awaitingWhatsAppReturnRef.current = true;
    setHighlightConfirmBtn(false);
    window.open(dynamicClickToChatUrl, "_blank", "noopener,noreferrer");
  };

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(activeMessage);
      setCopiedMsg(true);
      setTimeout(() => setCopiedMsg(false), 2000);
    } catch {
      setError("Failed to copy message to clipboard");
    }
  };

  // Sync Reminders Handler
  const handleSync = async () => {
    try {
      setSyncing(true);
      setError(null);
      const res = await syncReminders();
      setSuccessMsg(
        `Sync completed successfully: ${res.data.sequencesCreated} new sequences evaluated, ${res.data.dueRemindersCount} due reminders ready to send.`,
      );
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setSyncing(false);
    }
  };

  // Manual Click-To-Chat Confirm
  const handleConfirmSent = async (
    attemptId: string,
    customMessage?: string,
    nextCheckupDate?: string,
  ) => {
    if (bulkActionBusyRef.current) return;
    try {
      bulkActionBusyRef.current = true;
      setBulkActionBusy(true);
      const res = await confirmManualSend(attemptId, customMessage, nextCheckupDate || undefined);
      const nextStep = res.data?.nextStep;
      const nextDate = res.data?.nextScheduledFor
        ? new Date(res.data.nextScheduledFor).toLocaleDateString("en-GB")
        : null;
      const msg = nextCheckupDate
        ? `Marked as sent — Next checkup scheduled for ${new Date(nextCheckupDate).toLocaleDateString("en-GB")}`
        : nextStep && nextDate
          ? `Sent to ${previewItem?.customerName || "customer"}! Next follow-up: Step ${nextStep} on ${nextDate}`
          : `Sent to ${previewItem?.customerName || "customer"}! Sequence completed.`;
      setSuccessMsg(msg);
      showToast(msg, "success");
      setDueList((prev) => prev.filter((item) => item.attemptId !== attemptId));
      closePreview();
      void refreshQueues();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to confirm manual send");
    } finally {
      bulkActionBusyRef.current = false;
      setBulkActionBusy(false);
    }
  };

  const handleCompleteVisited = async (seqId: string, customerName?: string) => {
    try {
      await completeReminderSequence(seqId);
      const msg = customerName
        ? `Marked ${customerName} as Visited — follow-up sequence completed.`
        : "Customer marked as Visited — sequence completed.";
      setSuccessMsg(msg);
      showToast(msg, "success");
      setDueList((prev) => prev.filter((item) => item.sequenceId !== seqId));
      void refreshQueues();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to complete sequence");
    }
  };

  // Meta Cloud API Send (Test or Live)
  const handleSendMetaTest = async (attemptId: string, customMessage?: string) => {
    try {
      setMetaSending(true);
      setMetaSendError(null);
      const res = await sendMetaTestApi(attemptId, customMessage);
      if (res.success) {
        setSuccessMsg(
          `Meta Cloud API message accepted for ${res.data?.recipientPhone} (ID: ${res.data?.messageId || "queued"})!`,
        );
        closePreview();
        await loadAll();
      } else {
        const errText = res.data?.error || "Unknown Meta API error";
        setMetaSendError(errText);
        setError(`Meta Cloud API failed: ${errText}`);
        await loadAll();
      }
    } catch (err: unknown) {
      const errText = err instanceof Error ? err.message : "Meta API call failed";
      setMetaSendError(errText);
      setError(errText);
    } finally {
      setMetaSending(false);
    }
  };

  const handleFallbackToManual = async () => {
    try {
      await updateReminderSettings("MANUAL_FREE", optOutKeywords);
      setSelectedMode("MANUAL_FREE");
      setMetaSendError(null);
      setSuccessMsg("Switched to Manual Mode (₹0). You can now open WhatsApp and mark as sent.");
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to switch to Manual Mode");
    }
  };

  const handleModeSwitch = async (newMode: string, fromSettings = false) => {
    if (newMode === "META_LIVE") {
      setLiveConfirmTarget({ source: fromSettings ? "settings" : "switcher" });
      return;
    }
    try {
      await updateReminderSettings(newMode, optOutKeywords);
      setSelectedMode(newMode);
      setSuccessMsg(`Active WhatsApp mode switched to ${newMode}`);
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to update mode");
    }
  };

  const handleConfirmLiveMode = async () => {
    try {
      await updateReminderSettings("META_LIVE", optOutKeywords);
      setSelectedMode("META_LIVE");
      setLiveConfirmTarget(null);
      setSuccessMsg("META_LIVE mode enabled. Messages will be sent via Meta Cloud API.");
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to enable META_LIVE mode");
    }
  };

  const handleDirectMetaTest = async () => {
    try {
      setDirectTesting(true);
      setDirectTestResult(null);
      const res = await sendDirectMetaTestApi();
      if (res.success) {
        setDirectTestResult({
          success: true,
          message: `Test delivered to +${res.data?.recipientPhone} using template "${res.data?.templateUsed}" (wamid: ${res.data?.messageId || "ok"})`,
        });
      } else {
        setDirectTestResult({
          success: false,
          message: `Failed (${res.data?.errorCode ?? "ERR"}): ${res.data?.error || "Unknown error"}`,
        });
      }
    } catch (err: unknown) {
      setDirectTestResult({
        success: false,
        message: err instanceof Error ? err.message : "Direct test request failed",
      });
    } finally {
      setDirectTesting(false);
    }
  };

  // Sequence Controls
  const handlePause = async (seqId: string) => {
    try {
      await pauseReminderSequence(seqId);
      setSuccessMsg("Reminder sequence paused. No further steps will be scheduled while paused.");
      setDueList((prev) => prev.filter((item) => item.sequenceId !== seqId));
      void refreshQueues();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to pause sequence");
    }
  };

  const handleResume = async (seqId: string) => {
    try {
      await resumeReminderSequence(seqId);
      setSuccessMsg("Reminder sequence resumed successfully.");
      void refreshQueues();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to resume sequence");
    }
  };

  const handleCancel = async (seqId: string, customerName?: string) => {
    try {
      await cancelReminderSequence(seqId);
      setSuccessMsg(
        customerName
          ? `Cancelled sequence for ${customerName}.`
          : "Reminder sequence cancelled successfully.",
      );
      setDueList((prev) => prev.filter((item) => item.sequenceId !== seqId));
      void refreshQueues();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to cancel sequence");
    }
  };

  const handleBulkRemoveSelected = async () => {
    if (selectedDueIds.length === 0) return;
    try {
      setLoading(true);
      const itemsToCancel = dueList.filter((d) => selectedDueIds.includes(d.attemptId));
      const sequenceIds = Array.from(new Set(itemsToCancel.map((item) => item.sequenceId)));
      await bulkCancelReminderSequences(sequenceIds, "MANUALLY_CANCELLED");
      setSelectedDueIds([]);
      setDueList((prev) => prev.filter((item) => !sequenceIds.includes(item.sequenceId)));
      setSuccessMsg(`Cancelled reminders for ${itemsToCancel.length} selected customer(s).`);
      void refreshQueues();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to remove selected reminders");
    } finally {
      setLoading(false);
    }
  };

  // Reschedule Handler
  const handleSaveReschedule = async () => {
    if (!rescheduleTarget) return;
    try {
      await rescheduleReminderAttempt(rescheduleTarget.attemptId, rescheduleTarget.newDate);
      const msg = `Rescheduled reminder for ${rescheduleTarget.customerName} to ${new Date(rescheduleTarget.newDate).toLocaleDateString("en-GB")}.`;
      setSuccessMsg(msg);
      showToast(msg, "info");
      setRescheduleTarget(null);
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to reschedule reminder");
    }
  };

  // Bulk Sequential Workflow
  const handleStartBulkSequential = () => {
    const selectedItems = filteredDueList.filter((item) => selectedDueIds.includes(item.attemptId));
    if (selectedItems.length === 0) return;
    setBulkQueue(selectedItems);
    setBulkQueueIndex(0);
    bulkStatsRef.current = { confirmed: 0, skipped: 0 };
    openPreview(selectedItems[0]);
  };

  const handleBulkConfirmSentCurrent = async () => {
    if (bulkActionBusyRef.current) return;
    if (bulkQueueIndex === null || !bulkQueue[bulkQueueIndex]) return;
    const currentItem = bulkQueue[bulkQueueIndex];
    const currentPos = bulkQueueIndex + 1;
    const totalCount = bulkQueue.length;
    try {
      bulkActionBusyRef.current = true;
      setBulkActionBusy(true);
      const res = await confirmManualSend(
        currentItem.attemptId,
        activeMessage,
        nextCheckupInput || undefined,
      );
      bulkStatsRef.current = {
        confirmed: bulkStatsRef.current.confirmed + 1,
        skipped: bulkStatsRef.current.skipped,
      };
      const nextDate = res.data?.nextScheduledFor
        ? new Date(res.data.nextScheduledFor).toLocaleDateString("en-GB")
        : null;
      const nextStepNote =
        res.data?.nextStep && nextDate ? ` (Next: Step ${res.data.nextStep} on ${nextDate})` : "";
      const hasMore = currentPos < totalCount;
      showToast(
        `Sent to ${currentItem.customerName} (${currentPos} of ${totalCount})${nextStepNote}${hasMore ? " — Loading next customer..." : ""}`,
        "success",
      );
      advanceBulkQueue();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to confirm send in sequential mode");
    } finally {
      setTimeout(() => {
        bulkActionBusyRef.current = false;
        setBulkActionBusy(false);
      }, 220);
    }
  };

  const handleBulkSkipCurrent = () => {
    if (bulkActionBusyRef.current) return;
    if (bulkQueueIndex === null || !bulkQueue[bulkQueueIndex]) return;
    bulkActionBusyRef.current = true;
    setBulkActionBusy(true);
    const currentItem = bulkQueue[bulkQueueIndex];
    const currentPos = bulkQueueIndex + 1;
    const totalCount = bulkQueue.length;
    bulkStatsRef.current = {
      confirmed: bulkStatsRef.current.confirmed,
      skipped: bulkStatsRef.current.skipped + 1,
    };
    showToast(
      `Skipped ${currentItem.customerName} (${currentPos} of ${totalCount})${currentPos < totalCount ? " — Loading next customer..." : ""}`,
      "info",
    );
    advanceBulkQueue();
    setTimeout(() => {
      bulkActionBusyRef.current = false;
      setBulkActionBusy(false);
    }, 220);
  };

  const advanceBulkQueue = () => {
    if (bulkQueueIndex === null) return;
    const nextIndex = bulkQueueIndex + 1;
    if (nextIndex < bulkQueue.length) {
      setBulkQueueIndex(nextIndex);
      openPreview(bulkQueue[nextIndex]);
    } else {
      const { confirmed, skipped } = bulkStatsRef.current;
      setBulkQueueIndex(null);
      setBulkQueue([]);
      closePreview();
      setSelectedDueIds([]);
      const summary = `Bulk Queue Completed: ${confirmed} sent, ${skipped} skipped.`;
      setSuccessMsg(summary);
      showToast(summary, "success");
      void loadAll();
    }
  };

  const handleCancelBulkWorkflow = () => {
    setBulkQueueIndex(null);
    setBulkQueue([]);
    closePreview();
    showToast("Bulk queue paused. Remaining customers stay in your Due list.", "info");
    void loadAll();
  };

  // Smart tab-return highlight (visibilitychange) + keyboard shortcuts in Preview Dialog
  useEffect(() => {
    if (!previewItem) return;

    const handleVisibility = () => {
      if (document.visibilityState === "visible" && awaitingWhatsAppReturnRef.current) {
        awaitingWhatsAppReturnRef.current = false;
        setHighlightConfirmBtn(true);
        confirmSentBtnRef.current?.focus();
        setTimeout(() => setHighlightConfirmBtn(false), 4000);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && bulkQueueIndex !== null) {
        e.preventDefault();
        handleCancelBulkWorkflow();
        return;
      }
      if (dashboard?.mode !== "MANUAL_FREE") return;

      if (e.key === "Enter" && e.shiftKey) {
        e.preventDefault();
        if (bulkActionBusyRef.current) return;
        if (bulkQueueIndex !== null) {
          void handleBulkConfirmSentCurrent();
        } else {
          void handleConfirmSent(
            previewItem.attemptId,
            activeMessage,
            nextCheckupInput || undefined,
          );
        }
        return;
      }

      if (e.key === "Enter" && !e.shiftKey) {
        const tag = (document.activeElement?.tagName || "").toUpperCase();
        if (tag === "TEXTAREA" || tag === "INPUT" || tag === "BUTTON") return;
        e.preventDefault();
        handleOpenWhatsAppLink();
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("keydown", handleKeyDown);
    };
  });

  // Template Management
  const handleSaveTemplate = async () => {
    if (!editingTemplate) return;
    try {
      await updateReminderTemplate(editingTemplate.id, {
        title: editingTemplate.title,
        bodyText: editingTemplate.bodyText,
      });
      setEditingTemplate(null);
      setSuccessMsg(`Template for Step ${editingTemplate.stepNumber} updated successfully.`);
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to update template");
    }
  };

  const handleRestoreTemplate = async (templateId: string, stepNumber: number) => {
    try {
      await restoreDefaultTemplate(templateId);
      setSuccessMsg(`Restored default template text for Step ${stepNumber}.`);
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to restore default template");
    }
  };

  // Settings Management
  const handleSaveSettings = async () => {
    setError(null);
    if (selectedMode === "META_LIVE" && dashboard?.mode !== "META_LIVE") {
      setLiveConfirmTarget({ source: "settings" });
      return;
    }
    try {
      await updateReminderSettings(selectedMode, optOutKeywords);
      setSuccessMsg(`Settings saved successfully! Active WhatsApp mode: ${selectedMode}`);
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to update settings");
    }
  };

  // Consent Management
  const handleSaveConsent = async () => {
    if (!consentDialog) return;
    try {
      await updateCustomerConsent(consentDialog.customerId, newConsentStatus);
      setConsentDialog(null);
      setSuccessMsg(
        `Updated WhatsApp consent for ${consentDialog.customerName} to ${newConsentStatus}.`,
      );
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save consent");
    }
  };

  // Early Reminder Search & Selection
  const handleSearchEarly = async () => {
    if (!earlyQuery.trim()) return;
    setEarlySearching(true);
    try {
      const res = await searchCustomersForReminder(earlyQuery);
      setEarlySearchResults(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to search customers");
    } finally {
      setEarlySearching(false);
    }
  };

  const handleSelectCustomerForEarlySend = async (customerId: string) => {
    try {
      setLoading(true);
      const reminderItem = await sendEarlyReminder(customerId);
      pendingEarlyPreview.current = reminderItem;
      setEarlySendOpen(false);
      setSuccessMsg(`Prepared reminder for ${reminderItem.customerName}! You can review and send.`);
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to prepare early reminder");
    } finally {
      setLoading(false);
    }
  };

  // Selection helpers
  const handleToggleSelectDue = (id: string) => {
    setSelectedDueIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSelectAllDue = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedDueIds(filteredDueList.map((item) => item.attemptId));
    } else {
      setSelectedDueIds([]);
    }
  };

  // Navigating tabs directly via KPI cards
  const handleKpiCardClick = (targetTab: number, filter?: { type: string; value: string }) => {
    setTabIndex(targetTab);
    if (filter) {
      if (filter.type === "historyStatus") setHistoryStatusFilter(filter.value);
      if (filter.type === "seqStatus") setSequenceStatusFilter(filter.value);
    }
  };

  const getModeBadge = (mode: string) => {
    if (mode === "MANUAL_FREE") {
      return (
        <Tooltip title="Guaranteed ₹0 WhatsApp click-to-chat links. Zero API or message fees.">
          <Chip label="MANUAL MODE (₹0 Click-to-Chat)" color="success" size="small" />
        </Tooltip>
      );
    }
    if (mode === "META_TEST") {
      return (
        <Tooltip title="Meta Cloud API developer test allowlist recipients only.">
          <Chip label="META TEST (Sandbox)" color="warning" size="small" />
        </Tooltip>
      );
    }
    if (mode === "META_LIVE") {
      return (
        <Tooltip title="Meta Cloud API Live Production Mode.">
          <Chip label="META LIVE (Cloud API)" color="error" size="small" />
        </Tooltip>
      );
    }
    return (
      <Tooltip title="Messaging is disabled. Reminders are tracked in the database only.">
        <Chip label="DISABLED (No Messages Sent)" color="default" size="small" />
      </Tooltip>
    );
  };

  const hasDueSearch = Boolean(debouncedSearch.due.trim());
  const hasUpcomingSearch = Boolean(debouncedSearch.upcoming.trim());

  const overdueCount =
    !hasDueSearch && dashboard?.stats.overdue !== undefined
      ? dashboard.stats.overdue
      : dueList.filter((d) => d.bucket === "OVERDUE").length;
  const dueTodayCount =
    !hasDueSearch && dashboard?.stats.dueToday !== undefined
      ? dashboard.stats.dueToday
      : dueList.filter((d) => d.bucket === "DUE_TODAY" || !d.bucket).length;
  const step1Count =
    !hasDueSearch && dashboard?.stats.stepCounts !== undefined
      ? dashboard.stats.stepCounts.step1
      : dueList.filter((d) => d.stepNumber === 1).length;
  const step2Count =
    !hasDueSearch && dashboard?.stats.stepCounts !== undefined
      ? dashboard.stats.stepCounts.step2
      : dueList.filter((d) => d.stepNumber === 2).length;
  const step3Count =
    !hasDueSearch && dashboard?.stats.stepCounts !== undefined
      ? dashboard.stats.stepCounts.step3
      : dueList.filter((d) => d.stepNumber === 3).length;

  const filteredDueList = dueList.filter((d) => {
    if (dueBucketFilter === "OVERDUE" && d.bucket !== "OVERDUE") return false;
    if (dueBucketFilter === "DUE_TODAY" && d.bucket && d.bucket !== "DUE_TODAY") return false;
    if (dueStepFilter !== "ALL" && d.stepNumber !== dueStepFilter) return false;
    return true;
  });

  const upcoming7Count =
    !hasUpcomingSearch && dashboard?.stats.upcoming7d !== undefined
      ? dashboard.stats.upcoming7d
      : upcomingList.filter((u) => u.bucket === "UPCOMING_7D").length;
  const upcoming30Count =
    !hasUpcomingSearch && dashboard?.stats.upcoming30d !== undefined
      ? dashboard.stats.upcoming30d
      : upcomingList.filter((u) => u.bucket === "UPCOMING_7D" || u.bucket === "UPCOMING_30D")
          .length;
  const filteredUpcomingList =
    upcomingWindowFilter === "7D"
      ? upcomingList.filter((u) => u.bucket === "UPCOMING_7D")
      : upcomingWindowFilter === "30D"
        ? upcomingList.filter((u) => u.bucket === "UPCOMING_7D" || u.bucket === "UPCOMING_30D")
        : upcomingList;

  const dueStart = duePage * dueRowsPerPage;
  const paginatedDueList = filteredDueList.slice(dueStart, dueStart + dueRowsPerPage);

  const paginatedHistoryList = useMemo(() => {
    const start = historyPage * historyRowsPerPage;
    return historyList.slice(start, start + historyRowsPerPage);
  }, [historyList, historyPage, historyRowsPerPage]);

  return (
    <Box sx={{ p: { xs: 2, md: 3 }, maxWidth: 1400, mx: "auto" }}>
      {/* Modern Header Banner */}
      <Card
        variant="outlined"
        sx={{
          mb: 3,
          borderRadius: 3,
          bgcolor: "background.paper",
          borderColor: "divider",
          boxShadow: "0 1px 3px rgba(0,0,0,0.03)",
        }}
      >
        <CardContent sx={{ p: { xs: 2.5, md: 3 } }}>
          <Stack
            direction={{ xs: "column", md: "row" }}
            spacing={2}
            sx={{
              justifyContent: "space-between",
              alignItems: { xs: "flex-start", md: "center" },
            }}
          >
            <Box>
              <Stack
                direction="row"
                spacing={1.5}
                sx={{ alignItems: "center", flexWrap: "wrap", gap: 1 }}
              >
                <Typography variant="h5" sx={{ fontWeight: 800, letterSpacing: "-0.02em" }}>
                  Eye Checkup Reminders
                </Typography>
                <Chip
                  label="Harshu Chasma Ghar"
                  color="primary"
                  variant="outlined"
                  size="small"
                  sx={{ fontWeight: 700 }}
                />
                {dashboard && getModeBadge(dashboard.mode)}
              </Stack>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>
                6-Month Post-Purchase Vision Checkup Detection & 3-Step WhatsApp Care Reminders
              </Typography>
              <Stack
                direction="row"
                spacing={1}
                sx={{ mt: 1.5, alignItems: "center", flexWrap: "wrap", gap: 0.75 }}
              >
                <Typography variant="caption" sx={{ fontWeight: 700, color: "text.secondary" }}>
                  Mode:
                </Typography>
                {(
                  [
                    { value: "MANUAL_FREE", label: "Manual (₹0)", color: "success" },
                    { value: "META_TEST", label: "Meta Test", color: "warning" },
                    { value: "META_LIVE", label: "Meta Live", color: "error" },
                    { value: "DISABLED", label: "Disabled", color: "default" },
                  ] as const
                ).map((opt) => {
                  const active = (dashboard?.mode || "MANUAL_FREE") === opt.value;
                  return (
                    <Chip
                      key={opt.value}
                      label={opt.label}
                      size="small"
                      color={active ? opt.color : "default"}
                      variant={active ? "filled" : "outlined"}
                      onClick={() => {
                        if (!active) void handleModeSwitch(opt.value);
                      }}
                      sx={{
                        cursor: active ? "default" : "pointer",
                        fontWeight: active ? 700 : 500,
                      }}
                    />
                  );
                })}
                {dashboard?.metaConfig && (
                  <Chip
                    size="small"
                    variant="outlined"
                    label={
                      dashboard.metaConfig.isConfigured
                        ? `Meta ${dashboard.metaConfig.apiVersion} Ready`
                        : "Meta Token Not Set (Manual Ready)"
                    }
                    color={dashboard.metaConfig.isConfigured ? "info" : "default"}
                  />
                )}
                {lastUpdatedAt && (
                  <Tooltip title="Click to refresh live reminder counts">
                    <Chip
                      size="small"
                      variant="outlined"
                      color="success"
                      icon={<AccessTimeOutlined sx={{ fontSize: 14 }} />}
                      label={`Live · Updated ${new Date(lastUpdatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`}
                      onClick={() => void loadAll()}
                      sx={{ cursor: "pointer", fontWeight: 600 }}
                    />
                  </Tooltip>
                )}
              </Stack>
            </Box>

            <Stack direction="row" spacing={1.5} sx={{ flexWrap: "wrap", gap: 1 }}>
              <Button
                variant="contained"
                color="primary"
                startIcon={<PersonSearchOutlined />}
                onClick={(event) => {
                  earlyTriggerRef.current = event.currentTarget;
                  setEarlySendOpen(true);
                  setEarlyQuery("");
                  setEarlySearchResults([]);
                }}
              >
                Send Reminder Early
              </Button>

              <Button
                variant="outlined"
                startIcon={<RefreshOutlined />}
                onClick={handleSync}
                disabled={syncing || loading}
              >
                {syncing ? "Evaluating..." : "Sync Due Eligibility"}
              </Button>

              <Button
                variant="outlined"
                startIcon={<SettingsOutlined />}
                onClick={() => setTabIndex(6)}
              >
                Settings
              </Button>
            </Stack>
          </Stack>
        </CardContent>
      </Card>

      {/* Alerts */}
      {error && (
        <Alert
          severity="error"
          onClose={() => setError(null)}
          action={
            <Button color="inherit" size="small" onClick={() => void loadAll()} disabled={loading}>
              Retry
            </Button>
          }
          sx={{ mb: 2, borderRadius: 2 }}
        >
          {error}
        </Alert>
      )}
      {successMsg && (
        <Alert
          severity="success"
          onClose={() => setSuccessMsg(null)}
          sx={{ mb: 2, borderRadius: 2 }}
        >
          {successMsg}
        </Alert>
      )}

      {/* 8 Real Database KPI Metric Cards */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        {[
          {
            title: "Total Eligible",
            subtitle: "Qualifying 6-mo+ customers",
            count: dashboard?.stats.totalEligible ?? 0,
            color: "text.primary",
            bgColor: "#F8FAFC",
            borderColor: "#CBD5E1",
            icon: <EventAvailableOutlined sx={{ fontSize: 28, color: "primary.main" }} />,
            onClick: () => handleKpiCardClick(1),
          },
          {
            title: "Due Today",
            subtitle: "Ready for sending",
            count: dashboard?.stats.due ?? 0,
            color: "error.main",
            bgColor: "#FEF2F2",
            borderColor: "#FECACA",
            icon: <AccessTimeOutlined sx={{ fontSize: 28, color: "error.main" }} />,
            onClick: () => handleKpiCardClick(1),
          },
          {
            title: "Upcoming",
            subtitle: "Future scheduled follow-ups",
            count: dashboard?.stats.upcoming ?? 0,
            color: "primary.main",
            bgColor: "#EFF6FF",
            borderColor: "#BFDBFE",
            icon: <CalendarTodayOutlined sx={{ fontSize: 28, color: "primary.main" }} />,
            onClick: () => handleKpiCardClick(2),
          },
          {
            title: "Confirmed Sent",
            subtitle: "Sent via WhatsApp",
            count: dashboard?.stats.confirmedSent ?? 0,
            color: "success.main",
            bgColor: "#F0FDF4",
            borderColor: "#BBF7D0",
            icon: <DoneAllOutlined sx={{ fontSize: 28, color: "success.main" }} />,
            onClick: () => handleKpiCardClick(3, { type: "historyStatus", value: "SENT" }),
          },
          {
            title: "Paused",
            subtitle: "Temporarily held",
            count: dashboard?.stats.paused ?? 0,
            color: "warning.main",
            bgColor: "#FFFBEB",
            borderColor: "#FDE68A",
            icon: <PauseOutlined sx={{ fontSize: 28, color: "warning.main" }} />,
            onClick: () => handleKpiCardClick(4, { type: "seqStatus", value: "PAUSED" }),
          },
          {
            title: "Cancelled",
            subtitle: "Opt-outs & removed",
            count: dashboard?.stats.cancelled ?? 0,
            color: "text.secondary",
            bgColor: "#F1F5F9",
            borderColor: "#E2E8F0",
            icon: <BlockOutlined sx={{ fontSize: 28, color: "text.secondary" }} />,
            onClick: () => handleKpiCardClick(4, { type: "seqStatus", value: "CANCELLED" }),
          },
          {
            title: "Completed",
            subtitle: "Finished all 3 steps",
            count: dashboard?.stats.completed ?? 0,
            color: "info.main",
            bgColor: "#F0F9FF",
            borderColor: "#BAE6FD",
            icon: <CheckCircleOutlined sx={{ fontSize: 28, color: "info.main" }} />,
            onClick: () => handleKpiCardClick(4, { type: "seqStatus", value: "COMPLETED" }),
          },
          {
            title: "Failed / Unresolved",
            subtitle: "Messaging errors",
            count: dashboard?.stats.failedOrUnresolved ?? 0,
            color: "error.main",
            bgColor: "#FFF1F2",
            borderColor: "#FECDD3",
            icon: <ErrorOutlineOutlined sx={{ fontSize: 28, color: "error.main" }} />,
            onClick: () => handleKpiCardClick(3, { type: "historyStatus", value: "FAILED" }),
          },
        ].map((stat, idx) => (
          <Grid key={idx} size={{ xs: 6, sm: 3, md: 1.5 }}>
            <Card
              variant="outlined"
              onClick={stat.onClick}
              sx={{
                borderRadius: 2.5,
                bgcolor: stat.bgColor,
                // These cards intentionally keep their existing pastel backgrounds.
                "& .MuiTypography-root, & .MuiSvgIcon-root": {
                  color: (theme) =>
                    theme.palette.mode === "dark" ? lightTheme.palette.text.primary : undefined,
                },
                borderColor: stat.borderColor,
                cursor: "pointer",
                transition: "all 0.15s ease",
                "&:hover": {
                  transform: "translateY(-2px)",
                  boxShadow: "0 4px 12px rgba(0,0,0,0.06)",
                },
              }}
            >
              <CardContent sx={{ p: 1.75, textAlign: "center" }}>
                <Box sx={{ mb: 0.5, display: "flex", justifyContent: "center" }}>{stat.icon}</Box>
                <Typography
                  variant="h5"
                  sx={{ fontWeight: 800, color: stat.color, lineHeight: 1.2 }}
                >
                  {stat.count}
                </Typography>
                <Typography
                  variant="caption"
                  sx={{ fontWeight: 700, display: "block", color: "text.primary", mt: 0.5 }}
                >
                  {stat.title}
                </Typography>
                <Typography variant="caption" sx={{ fontSize: "0.68rem", color: "text.secondary" }}>
                  {stat.subtitle}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>

      {/* Tabs Navigation */}
      <Box sx={{ borderBottom: 1, borderColor: "divider", mb: 3 }}>
        <Tabs
          value={tabIndex}
          onChange={(_, val) => setTabIndex(val)}
          variant="scrollable"
          scrollButtons="auto"
          sx={{
            "& .MuiTab-root": {
              fontWeight: 700,
              textTransform: "none",
              fontSize: "0.92rem",
              minHeight: 48,
            },
          }}
        >
          <Tab
            icon={<DashboardOutlined sx={{ fontSize: 18 }} />}
            iconPosition="start"
            label="Overview"
          />
          <Tab
            icon={<AccessTimeOutlined sx={{ fontSize: 18 }} />}
            iconPosition="start"
            label={`Due Reminders (${dueList.length})`}
          />
          <Tab
            icon={<CalendarTodayOutlined sx={{ fontSize: 18 }} />}
            iconPosition="start"
            label={`Upcoming (${upcomingList.length})`}
          />
          <Tab
            icon={<HistoryOutlined sx={{ fontSize: 18 }} />}
            iconPosition="start"
            label={`Reminder History (${historyList.length})`}
          />
          <Tab
            icon={<BlockOutlined sx={{ fontSize: 18 }} />}
            iconPosition="start"
            label={`Cancelled / Paused (${sequences.length})`}
          />
          <Tab
            icon={<MessageOutlined sx={{ fontSize: 18 }} />}
            iconPosition="start"
            label="Message Templates"
          />
          <Tab
            icon={<SettingsOutlined sx={{ fontSize: 18 }} />}
            iconPosition="start"
            label="Settings"
          />
        </Tabs>
      </Box>

      {/* TAB 0: OVERVIEW */}
      {tabIndex === 0 && (
        <Stack spacing={3}>
          <Grid container spacing={2.5}>
            <Grid size={{ xs: 12, md: 7 }}>
              <Card variant="outlined" sx={{ borderRadius: 3, p: 3, height: "100%" }}>
                <Typography variant="h6" sx={{ fontWeight: 700, mb: 1.5 }}>
                  How Harshu Chasma Ghar Reminders Work
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  Our automated 3-step reminder system guarantees high customer retention while
                  adhering strictly to zero-cost messaging policies.
                </Typography>

                <Stack spacing={2}>
                  <Box sx={{ display: "flex", gap: 1.5 }}>
                    <Chip
                      label="1"
                      color="primary"
                      size="small"
                      sx={{ fontWeight: 800, height: 24, width: 24 }}
                    />
                    <Box>
                      <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                        Automatic 6-Month Detection
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Identifies customers whose last purchase was exactly 6 calendar months ago.
                        Mid-month and month-end dates are accurately clamped.
                      </Typography>
                    </Box>
                  </Box>

                  <Box sx={{ display: "flex", gap: 1.5 }}>
                    <Chip
                      label="2"
                      color="warning"
                      size="small"
                      sx={{ fontWeight: 800, height: 24, width: 24 }}
                    />
                    <Box>
                      <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                        3-Day Step Sequence
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Step 1 is the 6-month checkup reminder. After staff confirms sending, Step 2
                        is scheduled for 3 days later, followed by Step 3 (final follow-up).
                      </Typography>
                    </Box>
                  </Box>

                  <Box sx={{ display: "flex", gap: 1.5 }}>
                    <Chip
                      label="3"
                      color="success"
                      size="small"
                      sx={{ fontWeight: 800, height: 24, width: 24 }}
                    />
                    <Box>
                      <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                        Zero Cost Guaranteed (MANUAL_FREE)
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Opens official WhatsApp click-to-chat links prefilled with personalized
                        customer messages. Never incurs API fees or per-conversation charges.
                      </Typography>
                    </Box>
                  </Box>
                </Stack>
              </Card>
            </Grid>

            <Grid size={{ xs: 12, md: 5 }}>
              <Card variant="outlined" sx={{ borderRadius: 3, p: 3, height: "100%" }}>
                <Typography variant="h6" sx={{ fontWeight: 700, mb: 1.5 }}>
                  Quick Staff Actions
                </Typography>
                <Stack spacing={1.5}>
                  <Button
                    variant="contained"
                    fullWidth
                    color="primary"
                    startIcon={<PersonSearchOutlined />}
                    onClick={(event) => {
                      earlyTriggerRef.current = event.currentTarget;
                      setEarlySendOpen(true);
                      setEarlyQuery("");
                      setEarlySearchResults([]);
                    }}
                  >
                    Send Early Reminder to Any Customer
                  </Button>

                  <Button
                    variant="outlined"
                    fullWidth
                    color="success"
                    startIcon={<SendOutlined />}
                    onClick={() => setTabIndex(1)}
                  >
                    View Due Reminders Ready to Send ({dueList.length})
                  </Button>

                  <Button
                    variant="outlined"
                    fullWidth
                    startIcon={<RefreshOutlined />}
                    onClick={handleSync}
                    disabled={syncing || loading}
                  >
                    {syncing ? "Evaluating..." : "Run Eligibility Sync"}
                  </Button>

                  <Button
                    variant="outlined"
                    fullWidth
                    startIcon={<MessageOutlined />}
                    onClick={() => setTabIndex(5)}
                  >
                    Customize Message Templates
                  </Button>
                </Stack>
              </Card>
            </Grid>
          </Grid>
        </Stack>
      )}

      {/* TAB 1: DUE REMINDERS */}
      {tabIndex === 1 && (
        <Box>
          <Box
            sx={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              mb: 2,
              flexWrap: "wrap",
              gap: 1.5,
            }}
          >
            <Stack
              direction="row"
              spacing={1.5}
              sx={{ alignItems: "center", flexWrap: "wrap", gap: 1 }}
            >
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                Due Reminders Ready to Send ({filteredDueList.length}
                {dueTotalCount > dueList.length ? ` of ${dueTotalCount}` : ""})
              </Typography>
              <Stack direction="row" spacing={0.75}>
                <Chip
                  label={`All (${dueList.length})`}
                  size="small"
                  color={dueBucketFilter === "ALL" ? "primary" : "default"}
                  variant={dueBucketFilter === "ALL" ? "filled" : "outlined"}
                  onClick={() => {
                    setDueBucketFilter("ALL");
                    setDuePage(0);
                  }}
                />
                <Chip
                  label={`Overdue (${overdueCount})`}
                  size="small"
                  color={dueBucketFilter === "OVERDUE" ? "error" : "default"}
                  variant={dueBucketFilter === "OVERDUE" ? "filled" : "outlined"}
                  onClick={() => {
                    setDueBucketFilter("OVERDUE");
                    setDuePage(0);
                  }}
                />
                <Chip
                  label={`Due Today (${dueTodayCount})`}
                  size="small"
                  color={dueBucketFilter === "DUE_TODAY" ? "warning" : "default"}
                  variant={dueBucketFilter === "DUE_TODAY" ? "filled" : "outlined"}
                  onClick={() => {
                    setDueBucketFilter("DUE_TODAY");
                    setDuePage(0);
                  }}
                />
              </Stack>
              <Stack direction="row" spacing={0.75} sx={{ flexWrap: "wrap", gap: 0.5 }}>
                {(
                  [
                    { value: "ALL", label: `All Steps (${dueList.length})` },
                    { value: 1, label: `Step 1 · Initial (${step1Count})` },
                    { value: 2, label: `Step 2 · Follow-up (${step2Count})` },
                    { value: 3, label: `Step 3 · Final (${step3Count})` },
                  ] as const
                ).map((s) => (
                  <Chip
                    key={String(s.value)}
                    label={s.label}
                    size="small"
                    color={dueStepFilter === s.value ? "secondary" : "default"}
                    variant={dueStepFilter === s.value ? "filled" : "outlined"}
                    onClick={() => {
                      setDueStepFilter(s.value);
                      setDuePage(0);
                    }}
                  />
                ))}
              </Stack>
              <TextField
                size="small"
                placeholder="Search by customer name or phone..."
                value={dueSearchQuery}
                onChange={(e) => setDueSearchQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && void loadAll()}
                sx={{ width: 260 }}
              />
              <Button variant="outlined" size="small" onClick={() => void loadAll({ force: true })}>
                Search
              </Button>
            </Stack>

            <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap" }}>
              {selectedDueIds.length > 0 && (
                <>
                  <Chip
                    size="small"
                    color="primary"
                    variant="outlined"
                    label={`Selected ${selectedDueIds.length} of ${filteredDueList.length} on page ${dueServerPage}`}
                  />
                  <Button
                    variant="contained"
                    color="success"
                    startIcon={<SendOutlined />}
                    onClick={handleStartBulkSequential}
                    disabled={dashboard?.mode === "DISABLED"}
                  >
                    Sequential Send ({selectedDueIds.length})
                  </Button>
                  <Button
                    variant="outlined"
                    color="error"
                    startIcon={<DeleteOutlined />}
                    onClick={() => void handleBulkRemoveSelected()}
                  >
                    Cancel Selected ({selectedDueIds.length})
                  </Button>
                </>
              )}
            </Stack>
          </Box>

          {dueList.length === 0 ? (
            <Card variant="outlined" sx={{ p: 5, textAlign: "center", borderRadius: 3 }}>
              <Typography variant="body1" color="text.secondary">
                No reminders are due today. Click "Sync Due Eligibility" to check for newly eligible
                customers or "Send Reminder Early" to trigger one immediately.
              </Typography>
            </Card>
          ) : (
            <Card variant="outlined" sx={{ borderRadius: 3, overflowX: "auto" }}>
              <Table size="small">
                <TableHead>
                  <TableRow sx={{ bgcolor: "action.hover" }}>
                    <TableCell padding="checkbox">
                      <Checkbox
                        indeterminate={
                          selectedDueIds.length > 0 &&
                          selectedDueIds.length < filteredDueList.length
                        }
                        checked={
                          filteredDueList.length > 0 &&
                          selectedDueIds.length === filteredDueList.length
                        }
                        onChange={handleSelectAllDue}
                      />
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Customer Name</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Mobile Number</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Stage</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Last Purchase</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>WhatsApp Consent</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700 }}>
                      Actions
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {paginatedDueList.map((item) => {
                    const isSelected = selectedDueIds.includes(item.attemptId);
                    return (
                      <TableRow key={item.attemptId} hover selected={isSelected}>
                        <TableCell padding="checkbox">
                          <Checkbox
                            checked={isSelected}
                            onChange={() => handleToggleSelectDue(item.attemptId)}
                          />
                        </TableCell>
                        <TableCell>
                          <Typography
                            component={Link}
                            to={`/customers/${item.customerId}`}
                            variant="body2"
                            sx={{
                              fontWeight: 700,
                              color: (theme) =>
                                theme.palette.mode === "dark" ? "primary.light" : "primary.main",
                              textDecoration: "none",
                              "&:hover": { textDecoration: "underline" },
                            }}
                          >
                            {item.customerName}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2" sx={{ fontFamily: "monospace" }}>
                            {item.mobNumber || "—"}
                          </Typography>
                          {!item.isValidPhone && (
                            <Typography variant="caption" color="error" sx={{ display: "block" }}>
                              {item.phoneError}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell>
                          <Stack direction="row" spacing={0.75} sx={{ alignItems: "center" }}>
                            <Chip
                              label={getStepBadgeLabel(item.stepNumber)}
                              size="small"
                              color={
                                item.stepNumber === 1
                                  ? "primary"
                                  : item.stepNumber === 2
                                    ? "warning"
                                    : "error"
                              }
                              variant="outlined"
                            />
                            {item.bucket === "OVERDUE" ? (
                              <Chip label="Overdue" size="small" color="error" />
                            ) : (
                              <Chip label="Due Today" size="small" color="warning" />
                            )}
                          </Stack>
                        </TableCell>
                        <TableCell>
                          {item.purchaseDate
                            ? new Date(item.purchaseDate).toLocaleDateString("en-GB")
                            : "—"}
                        </TableCell>
                        <TableCell>
                          <Chip
                            label={item.consentStatus}
                            size="small"
                            color={
                              item.consentStatus === "OPTED_IN"
                                ? "success"
                                : item.consentStatus === "OPTED_OUT"
                                  ? "error"
                                  : "default"
                            }
                            onClick={() =>
                              setConsentDialog({
                                customerId: item.customerId,
                                customerName: item.customerName,
                                currentStatus: item.consentStatus,
                              })
                            }
                            sx={{ cursor: "pointer" }}
                          />
                        </TableCell>
                        <TableCell align="right">
                          <Stack direction="row" spacing={0.75} sx={{ justifyContent: "flex-end" }}>
                            <Tooltip title="Preview & Customize Message">
                              <IconButton
                                color="primary"
                                size="small"
                                onClick={() => openPreview(item)}
                              >
                                <VisibilityOutlined fontSize="small" />
                              </IconButton>
                            </Tooltip>

                            <Button
                              variant="contained"
                              size="small"
                              color="success"
                              startIcon={<WhatsAppIcon />}
                              onClick={() => openPreview(item)}
                              disabled={dashboard?.mode === "DISABLED" || !item.isValidPhone}
                              sx={{ fontWeight: 600 }}
                            >
                              Send
                            </Button>

                            <Tooltip title="Reschedule Date">
                              <IconButton
                                size="small"
                                color="info"
                                onClick={() =>
                                  setRescheduleTarget({
                                    attemptId: item.attemptId,
                                    customerName: item.customerName,
                                    currentDate: item.scheduledFor,
                                    newDate: new Date().toISOString().slice(0, 10),
                                  })
                                }
                              >
                                <CalendarTodayOutlined fontSize="small" />
                              </IconButton>
                            </Tooltip>

                            <Tooltip title="Customer Visited / Complete Sequence">
                              <IconButton
                                size="small"
                                color="success"
                                onClick={() =>
                                  void handleCompleteVisited(item.sequenceId, item.customerName)
                                }
                              >
                                <TaskAltOutlined fontSize="small" />
                              </IconButton>
                            </Tooltip>

                            <Tooltip title="Cancel from Reminder List">
                              <IconButton
                                color="error"
                                size="small"
                                onClick={() =>
                                  void handleCancel(item.sequenceId, item.customerName)
                                }
                              >
                                <DeleteOutlined fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          </Stack>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>

              <Stack
                direction={{ xs: "column", sm: "row" }}
                spacing={1}
                sx={{
                  px: 2,
                  py: 1,
                  alignItems: { sm: "center" },
                  justifyContent: "space-between",
                  borderTop: "1px solid",
                  borderColor: "divider",
                }}
              >
                {dueTotalPages > 1 ? (
                  <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                    <Button
                      size="small"
                      variant="outlined"
                      disabled={dueServerPage <= 1}
                      onClick={() => {
                        setDueServerPage((p) => Math.max(1, p - 1));
                        setDuePage(0);
                        setSelectedDueIds([]);
                      }}
                    >
                      Prev 100
                    </Button>
                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                      Server Page {dueServerPage} of {dueTotalPages} ({dueTotalCount} total due)
                    </Typography>
                    <Button
                      size="small"
                      variant="outlined"
                      disabled={dueServerPage >= dueTotalPages}
                      onClick={() => {
                        setDueServerPage((p) => Math.min(dueTotalPages, p + 1));
                        setDuePage(0);
                        setSelectedDueIds([]);
                      }}
                    >
                      Next 100
                    </Button>
                  </Stack>
                ) : (
                  <Typography variant="caption" color="text.secondary">
                    Showing {filteredDueList.length} of {dueTotalCount || dueList.length} due
                  </Typography>
                )}
                <TablePagination
                  rowsPerPageOptions={[10, 25, 50, 100]}
                  component="div"
                  count={filteredDueList.length}
                  rowsPerPage={dueRowsPerPage}
                  page={duePage}
                  onPageChange={(_, p) => setDuePage(p)}
                  onRowsPerPageChange={(e) => {
                    setDueRowsPerPage(parseInt(e.target.value, 10));
                    setDuePage(0);
                  }}
                />
              </Stack>
            </Card>
          )}
        </Box>
      )}

      {/* TAB 2: UPCOMING REMINDERS */}
      {tabIndex === 2 && (
        <Box>
          <Box
            sx={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              mb: 2,
              flexWrap: "wrap",
              gap: 1.5,
            }}
          >
            <Stack
              direction="row"
              spacing={1.5}
              sx={{ alignItems: "center", flexWrap: "wrap", gap: 1 }}
            >
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                Upcoming Scheduled Reminders ({filteredUpcomingList.length})
              </Typography>
              <Stack direction="row" spacing={0.75}>
                <Chip
                  label={`All (${upcomingList.length})`}
                  size="small"
                  color={upcomingWindowFilter === "ALL" ? "primary" : "default"}
                  variant={upcomingWindowFilter === "ALL" ? "filled" : "outlined"}
                  onClick={() => setUpcomingWindowFilter("ALL")}
                />
                <Chip
                  label={`Next 7 Days (${upcoming7Count})`}
                  size="small"
                  color={upcomingWindowFilter === "7D" ? "info" : "default"}
                  variant={upcomingWindowFilter === "7D" ? "filled" : "outlined"}
                  onClick={() => setUpcomingWindowFilter("7D")}
                />
                <Chip
                  label={`Next 30 Days (${upcoming30Count})`}
                  size="small"
                  color={upcomingWindowFilter === "30D" ? "info" : "default"}
                  variant={upcomingWindowFilter === "30D" ? "filled" : "outlined"}
                  onClick={() => setUpcomingWindowFilter("30D")}
                />
              </Stack>
              <TextField
                size="small"
                placeholder="Search upcoming customer name or phone..."
                value={upcomingSearchQuery}
                onChange={(e) => setUpcomingSearchQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && void loadAll()}
                sx={{ width: 280 }}
              />
              <Button variant="outlined" size="small" onClick={() => void loadAll()}>
                Search
              </Button>
            </Stack>
          </Box>

          {upcomingList.length === 0 ? (
            <Card variant="outlined" sx={{ p: 5, textAlign: "center", borderRadius: 3 }}>
              <Typography variant="body1" color="text.secondary">
                No upcoming future reminders found matching filter.
              </Typography>
            </Card>
          ) : (
            <Card variant="outlined" sx={{ borderRadius: 3, overflowX: "auto" }}>
              <Table size="small">
                <TableHead>
                  <TableRow sx={{ bgcolor: "action.hover" }}>
                    <TableCell sx={{ fontWeight: 700 }}>Customer Name</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Mobile Number</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Stage</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Scheduled For</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Last Purchase</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700 }}>
                      Actions
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredUpcomingList.map((item) => (
                    <TableRow key={item.attemptId} hover>
                      <TableCell>
                        <Typography
                          component={Link}
                          to={`/customers/${item.customerId}`}
                          variant="body2"
                          sx={{
                            fontWeight: 700,
                            color: (theme) =>
                              theme.palette.mode === "dark" ? "primary.light" : "primary.main",
                            textDecoration: "none",
                            "&:hover": { textDecoration: "underline" },
                          }}
                        >
                          {item.customerName}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" sx={{ fontFamily: "monospace" }}>
                          {item.mobNumber || "—"}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={getStepBadgeLabel(item.stepNumber)}
                          size="small"
                          color={
                            item.stepNumber === 1
                              ? "primary"
                              : item.stepNumber === 2
                                ? "warning"
                                : "error"
                          }
                          variant="outlined"
                        />
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                          {new Date(item.scheduledFor).toLocaleDateString("en-GB")}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        {item.purchaseDate
                          ? new Date(item.purchaseDate).toLocaleDateString("en-GB")
                          : "—"}
                      </TableCell>
                      <TableCell align="right">
                        <Stack direction="row" spacing={1} sx={{ justifyContent: "flex-end" }}>
                          <Button
                            size="small"
                            variant="outlined"
                            startIcon={<CalendarTodayOutlined />}
                            onClick={() =>
                              setRescheduleTarget({
                                attemptId: item.attemptId,
                                customerName: item.customerName,
                                currentDate: item.scheduledFor,
                                newDate: new Date().toISOString().slice(0, 10),
                              })
                            }
                          >
                            Reschedule
                          </Button>
                          <Button
                            size="small"
                            variant="outlined"
                            color="success"
                            startIcon={<SendOutlined />}
                            onClick={() => openPreview(item)}
                          >
                            Send Early
                          </Button>
                        </Stack>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}
        </Box>
      )}

      {/* TAB 3: REMINDER HISTORY */}
      {tabIndex === 3 && (
        <Box>
          <Box sx={{ display: "flex", gap: 1.5, mb: 2, flexWrap: "wrap", alignItems: "center" }}>
            <TextField
              size="small"
              placeholder="Search history by name or phone..."
              value={historySearchQuery}
              onChange={(e) => setHistorySearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && void loadAll()}
              sx={{ width: 260 }}
            />
            <TextField
              select
              size="small"
              label="Status"
              value={historyStatusFilter}
              onChange={(e) => setHistoryStatusFilter(e.target.value)}
              sx={{ width: 160 }}
            >
              <MenuItem value="">All Statuses</MenuItem>
              <MenuItem value="ACCEPTED">Accepted (Meta API)</MenuItem>
              <MenuItem value="SENT">Sent</MenuItem>
              <MenuItem value="DELIVERED">Delivered</MenuItem>
              <MenuItem value="FAILED">Failed</MenuItem>
              <MenuItem value="CANCELLED">Cancelled</MenuItem>
            </TextField>
            <Button variant="outlined" size="small" onClick={() => void loadAll()}>
              Filter
            </Button>
          </Box>

          {historyList.length === 0 ? (
            <Card variant="outlined" sx={{ p: 5, textAlign: "center", borderRadius: 3 }}>
              <Typography variant="body1" color="text.secondary">
                No reminder attempts recorded yet.
              </Typography>
            </Card>
          ) : (
            <Card variant="outlined" sx={{ borderRadius: 3, overflowX: "auto" }}>
              <Table size="small">
                <TableHead>
                  <TableRow sx={{ bgcolor: "action.hover" }}>
                    <TableCell sx={{ fontWeight: 700 }}>Customer</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Stage</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Status</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Channel</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Confirmed By</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Date</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Message</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {paginatedHistoryList.map((item) => (
                    <TableRow key={item.id} hover>
                      <TableCell>
                        <Typography
                          component={Link}
                          to={`/customers/${item.customer.id}`}
                          variant="body2"
                          sx={{
                            fontWeight: 700,
                            color: (theme) =>
                              theme.palette.mode === "dark" ? "primary.light" : "primary.main",
                            textDecoration: "none",
                            "&:hover": { textDecoration: "underline" },
                          }}
                        >
                          {item.customer.name}
                        </Typography>
                        <Typography
                          variant="caption"
                          sx={{ fontFamily: "monospace", display: "block" }}
                        >
                          {item.recipientPhone}
                        </Typography>
                      </TableCell>
                      <TableCell>Step {item.stepNumber} of 3</TableCell>
                      <TableCell>
                        <Chip
                          label={item.status}
                          size="small"
                          color={
                            item.status === "SENT" ||
                            item.status === "DELIVERED" ||
                            item.status === "ACCEPTED"
                              ? "success"
                              : item.status === "FAILED"
                                ? "error"
                                : "default"
                          }
                        />
                        {item.failureReason && (
                          <Typography
                            variant="caption"
                            color="error"
                            sx={{ display: "block", mt: 0.5, maxWidth: 220 }}
                          >
                            {item.failureReason}
                          </Typography>
                        )}
                        {item.nextCheckupDate && (
                          <Typography
                            variant="caption"
                            color="info.main"
                            sx={{ display: "block", mt: 0.25 }}
                          >
                            Next: {new Date(item.nextCheckupDate).toLocaleDateString("en-GB")}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={item.mode || "MANUAL"}
                          size="small"
                          variant="outlined"
                          color={
                            item.mode === "META_LIVE"
                              ? "error"
                              : item.mode === "META_TEST"
                                ? "warning"
                                : "success"
                          }
                        />
                      </TableCell>
                      <TableCell>
                        <Typography variant="caption" sx={{ fontWeight: 600 }}>
                          {item.manualConfirmedBy || "staff"}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="caption">
                          {item.sentAt
                            ? new Date(item.sentAt).toLocaleDateString("en-GB")
                            : new Date(item.scheduledFor).toLocaleDateString("en-GB")}
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ maxWidth: 260 }}>
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{
                            display: "-webkit-box",
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: "vertical",
                            overflow: "hidden",
                          }}
                        >
                          {item.messageContent}
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <TablePagination
                rowsPerPageOptions={[5, 10, 25]}
                component="div"
                count={historyList.length}
                rowsPerPage={historyRowsPerPage}
                page={historyPage}
                onPageChange={(_, p) => setHistoryPage(p)}
                onRowsPerPageChange={(e) => {
                  setHistoryRowsPerPage(parseInt(e.target.value, 10));
                  setHistoryPage(0);
                }}
              />
            </Card>
          )}
        </Box>
      )}

      {/* TAB 4: CANCELLED / PAUSED */}
      {tabIndex === 4 && (
        <Box>
          <Box sx={{ display: "flex", gap: 1.5, mb: 2, flexWrap: "wrap", alignItems: "center" }}>
            <TextField
              size="small"
              placeholder="Search customer name or phone..."
              value={sequenceSearchQuery}
              onChange={(e) => setSequenceSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && void loadAll()}
              sx={{ width: 260 }}
            />
            <TextField
              select
              size="small"
              label="Status"
              value={sequenceStatusFilter}
              onChange={(e) => setSequenceStatusFilter(e.target.value)}
              sx={{ width: 160 }}
            >
              <MenuItem value="">All Statuses</MenuItem>
              <MenuItem value="PAUSED">Paused</MenuItem>
              <MenuItem value="CANCELLED">Cancelled</MenuItem>
              <MenuItem value="COMPLETED">Completed</MenuItem>
            </TextField>
            <Button variant="outlined" size="small" onClick={() => void loadAll()}>
              Filter
            </Button>
          </Box>

          <Card variant="outlined" sx={{ borderRadius: 3, overflowX: "auto" }}>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ bgcolor: "action.hover" }}>
                  <TableCell sx={{ fontWeight: 700 }}>Customer Name</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Status</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Current Step</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Eligibility Date</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Reason / Note</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 700 }}>
                    Actions
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {sequences.map((seq) => (
                  <TableRow key={seq.id} hover>
                    <TableCell>
                      <Typography
                        component={Link}
                        to={`/customers/${seq.customer.id}`}
                        variant="body2"
                        sx={{
                          fontWeight: 700,
                          color: (theme) =>
                            theme.palette.mode === "dark" ? "primary.light" : "primary.main",
                          textDecoration: "none",
                          "&:hover": { textDecoration: "underline" },
                        }}
                      >
                        {seq.customer.name}
                      </Typography>
                      <Typography
                        variant="caption"
                        sx={{ fontFamily: "monospace", display: "block" }}
                      >
                        {seq.customer.mobNumber || "No phone"}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={seq.status}
                        size="small"
                        color={
                          seq.status === "PAUSED"
                            ? "warning"
                            : seq.status === "COMPLETED"
                              ? "success"
                              : seq.status === "CANCELLED"
                                ? "error"
                                : "default"
                        }
                      />
                    </TableCell>
                    <TableCell>Step {seq.currentStep} of 3</TableCell>
                    <TableCell>
                      {new Date(seq.eligibilityDate).toLocaleDateString("en-GB")}
                    </TableCell>
                    <TableCell>
                      <Typography variant="caption" color="text.secondary">
                        {seq.cancellationReason || "—"}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">
                      <Stack direction="row" spacing={1} sx={{ justifyContent: "flex-end" }}>
                        {seq.status === "PAUSED" && (
                          <Tooltip title="Resume Sequence">
                            <Button
                              size="small"
                              variant="outlined"
                              color="success"
                              startIcon={<PlayArrowOutlined />}
                              onClick={() => void handleResume(seq.id)}
                            >
                              Resume
                            </Button>
                          </Tooltip>
                        )}

                        {seq.status === "SCHEDULED" || seq.status === "IN_PROGRESS" ? (
                          <Tooltip title="Pause Sequence">
                            <Button
                              size="small"
                              variant="outlined"
                              color="warning"
                              startIcon={<PauseOutlined />}
                              onClick={() => void handlePause(seq.id)}
                            >
                              Pause
                            </Button>
                          </Tooltip>
                        ) : null}

                        {seq.status !== "CANCELLED" && (
                          <Tooltip title="Cancel Sequence">
                            <Button
                              size="small"
                              variant="outlined"
                              color="error"
                              startIcon={<BlockOutlined />}
                              onClick={() => void handleCancel(seq.id, seq.customer.name)}
                            >
                              Cancel
                            </Button>
                          </Tooltip>
                        )}
                      </Stack>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </Box>
      )}

      {/* TAB 5: MESSAGE TEMPLATES */}
      {tabIndex === 5 && (
        <Stack spacing={3}>
          <Box>
            <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
              Eye Checkup Reminder Templates
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Personalized variables available: <code>{"{{customerName}}"}</code>,{" "}
              <code>{"{{purchaseDate}}"}</code>, <code>{"{{specsType}}"}</code>. You can write your
              custom greeting, message, or shop name directly in the template.
            </Typography>
          </Box>

          <Grid container spacing={2.5}>
            {dashboard?.templates.map((tpl) => (
              <Grid key={tpl.id} size={{ xs: 12, md: 4 }}>
                <Card
                  variant="outlined"
                  sx={{
                    borderRadius: 3,
                    p: 2.5,
                    height: "100%",
                    display: "flex",
                    flexDirection: "column",
                  }}
                >
                  <Box
                    sx={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      mb: 1.5,
                    }}
                  >
                    <Chip
                      label={`Step ${tpl.stepNumber}`}
                      color={
                        tpl.stepNumber === 1
                          ? "primary"
                          : tpl.stepNumber === 2
                            ? "warning"
                            : "error"
                      }
                      size="small"
                      sx={{ fontWeight: 700 }}
                    />
                    <Stack direction="row" spacing={0.5}>
                      <Tooltip title="Restore Factory Default">
                        <IconButton
                          size="small"
                          color="info"
                          onClick={() => void handleRestoreTemplate(tpl.id, tpl.stepNumber)}
                        >
                          <RestartAltOutlined fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Button
                        size="small"
                        variant="outlined"
                        onClick={() =>
                          setEditingTemplate({
                            id: tpl.id,
                            stepNumber: tpl.stepNumber,
                            title: tpl.title,
                            bodyText: tpl.bodyText,
                          })
                        }
                      >
                        Edit
                      </Button>
                    </Stack>
                  </Box>

                  <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>
                    {tpl.title}
                  </Typography>

                  <Box
                    sx={{
                      bgcolor: "grey.50",
                      color: (theme) =>
                        theme.palette.mode === "dark" ? lightTheme.palette.text.primary : undefined,
                      p: 1.5,
                      borderRadius: 2,
                      border: "1px solid",
                      borderColor: "divider",
                      fontFamily: "monospace",
                      fontSize: "0.82rem",
                      whiteSpace: "pre-wrap",
                      flex: 1,
                      mb: 2,
                    }}
                  >
                    {tpl.bodyText}
                  </Box>

                  <Typography variant="caption" color="text.secondary">
                    Personalized Live Preview (Sample Customer):
                  </Typography>
                  <Box
                    sx={{
                      bgcolor: "#F0FDF4",
                      color: (theme) =>
                        theme.palette.mode === "dark" ? lightTheme.palette.text.primary : undefined,
                      p: 1.5,
                      borderRadius: 2,
                      border: "1px solid #BBF7D0",
                      fontSize: "0.82rem",
                      mt: 0.5,
                    }}
                  >
                    <WhatsAppFormattedText text={renderSampleTemplatePreview(tpl.bodyText)} />
                  </Box>
                </Card>
              </Grid>
            ))}
          </Grid>
        </Stack>
      )}

      {/* TAB 6: SETTINGS */}
      {tabIndex === 6 && (
        <Card variant="outlined" sx={{ borderRadius: 3, p: 3, maxWidth: 800 }}>
          <Stack spacing={3}>
            <Box>
              <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.5 }}>
                WhatsApp Reminder Configuration
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Manage sending mode, opt-out keywords, and test sandbox allowlists.
              </Typography>
            </Box>

            <Box>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>
                Operation Mode (Zero Messaging Cost Policy)
              </Typography>
              <TextField
                select
                fullWidth
                value={selectedMode}
                onChange={(e) => setSelectedMode(e.target.value)}
                helperText="MANUAL_FREE is 100% ₹0 with zero API charges. META_TEST uses sandbox allowlist. META_LIVE sends real messages via Meta Cloud API."
              >
                <MenuItem value="DISABLED">
                  DISABLED — No messages sent (Database & queue only)
                </MenuItem>
                <MenuItem value="MANUAL_FREE">
                  MANUAL_FREE — Click-to-chat links (₹0 Guaranteed, zero API fees)
                </MenuItem>
                <MenuItem value="META_TEST">
                  META_TEST — Meta Cloud API developer test allowlist
                </MenuItem>
                <MenuItem value="META_LIVE">
                  META_LIVE — Meta Cloud API Live Production Mode
                </MenuItem>
              </TextField>
            </Box>

            <Box>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>
                Opt-Out Keywords
              </Typography>
              <TextField
                fullWidth
                size="small"
                label="Keywords (comma-separated)"
                value={optOutKeywords}
                onChange={(e) => setOptOutKeywords(e.target.value)}
                helperText="If an inbound WhatsApp message contains any of these words, the customer is immediately opted out."
              />
            </Box>

            <Box>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>
                Registered Meta Cloud API Test Recipients
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                {dashboard?.allowedTestRecipients.join(", ") ||
                  "None configured (set META_WA_TEST_RECIPIENT in server/.env)"}
              </Typography>
              <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", flexWrap: "wrap" }}>
                <Button
                  variant="outlined"
                  color="warning"
                  size="small"
                  startIcon={<SendOutlined />}
                  disabled={directTesting}
                  onClick={() => void handleDirectMetaTest()}
                >
                  {directTesting ? "Sending Test..." : "Send Test Reminder"}
                </Button>
                <Typography variant="caption" color="text.secondary">
                  API {dashboard?.metaConfig?.apiVersion || "v26.0"} ·{" "}
                  {dashboard?.metaConfig?.isConfigured ? "Token Configured" : "Token Missing"}
                </Typography>
              </Stack>
              {directTestResult && (
                <Alert
                  severity={directTestResult.success ? "success" : "error"}
                  sx={{ mt: 1.5 }}
                  onClose={() => setDirectTestResult(null)}
                >
                  {directTestResult.message}
                </Alert>
              )}
            </Box>

            <Divider />

            <Stack direction="row" spacing={2} sx={{ justifyContent: "flex-end" }}>
              <Button variant="contained" color="primary" onClick={() => void handleSaveSettings()}>
                Save Settings
              </Button>
            </Stack>
          </Stack>
        </Card>
      )}

      {tabIndex === 6 && (
        <ShortLinksSettingsCard
          links={shortLinks}
          isLocalhost={shortLinksLocalhost}
          onUpdated={(msg) => {
            showToast(msg, "success");
            void loadAll();
          }}
          onError={(msg) => setError(msg)}
        />
      )}

      {/* PREVIEW & EDIT DIALOG (SINGLE & SEQUENTIAL BULK SENDING) */}
      <Dialog
        open={!!previewItem}
        closeAfterTransition={false}
        onClose={closePreview}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            py: 1.5,
          }}
        >
          <Box sx={{ flex: 1, mr: 2 }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap" }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>
                {bulkQueueIndex !== null
                  ? `Bulk Queue: ${bulkQueueIndex + 1} / ${bulkQueue.length}`
                  : "Reminder Preview"}
              </Typography>
              {previewItem && (
                <Chip
                  label={getStepBadgeLabel(previewItem.stepNumber)}
                  size="small"
                  color={
                    previewItem.stepNumber === 1
                      ? "primary"
                      : previewItem.stepNumber === 2
                        ? "warning"
                        : "error"
                  }
                  variant="outlined"
                />
              )}
            </Stack>
            {bulkQueueIndex !== null && (
              <LinearProgress
                variant="determinate"
                value={((bulkQueueIndex + 1) / bulkQueue.length) * 100}
                sx={{
                  mt: 0.75,
                  height: 6,
                  borderRadius: 3,
                  transition: "all 0.3s ease",
                }}
              />
            )}
          </Box>
          <Chip label={dashboard?.mode || "MANUAL_FREE"} size="small" />
        </DialogTitle>
        <DialogContent dividers sx={{ py: 2 }}>
          {previewItem && (
            <Stack
              key={previewItem.attemptId}
              spacing={1.75}
              sx={{
                "@keyframes bulkSlidePulse": {
                  "0%": {
                    opacity: 0.4,
                    transform: "translateX(18px)",
                    boxShadow: "0 0 0 2px rgba(34,197,94,0.5)",
                  },
                  "60%": {
                    opacity: 1,
                    transform: "translateX(0)",
                    boxShadow: "0 0 0 3px rgba(34,197,94,0.28)",
                  },
                  "100%": {
                    opacity: 1,
                    transform: "translateX(0)",
                    boxShadow: "0 0 0 0 rgba(34,197,94,0)",
                  },
                },
                animation: "bulkSlidePulse 0.42s ease-out",
                borderRadius: 2,
              }}
            >
              <Box
                sx={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 1,
                }}
              >
                <Box>
                  <Typography
                    component={Link}
                    to={`/customers/${previewItem.customerId}`}
                    variant="subtitle1"
                    sx={{
                      fontWeight: 800,
                      color: (theme) =>
                        theme.palette.mode === "dark" ? "primary.light" : "primary.main",
                      textDecoration: "none",
                      display: "flex",
                      alignItems: "center",
                      gap: 0.5,
                    }}
                  >
                    {previewItem.customerName}
                    <OpenInNewOutlined sx={{ fontSize: 15 }} />
                  </Typography>
                  {previewItem.normalizedPhone && (
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ fontFamily: "monospace" }}
                    >
                      WhatsApp: +{previewItem.normalizedPhone}
                    </Typography>
                  )}
                </Box>

                <Stack direction="row" spacing={0.75} sx={{ alignItems: "center" }}>
                  <Chip
                    label={previewViewMode === "preview" ? "WhatsApp Preview" : "Editing Text"}
                    size="small"
                    color="primary"
                    variant={previewViewMode === "preview" ? "filled" : "outlined"}
                    onClick={() =>
                      setPreviewViewMode((m) => (m === "preview" ? "edit" : "preview"))
                    }
                    sx={{ cursor: "pointer" }}
                  />
                  <Button
                    size="small"
                    variant="text"
                    onClick={() =>
                      setPreviewViewMode((m) => (m === "preview" ? "edit" : "preview"))
                    }
                    sx={{ textTransform: "none", minWidth: 0, px: 1 }}
                  >
                    {previewViewMode === "preview" ? "Edit Message" : "Show Preview"}
                  </Button>
                </Stack>
              </Box>

              {shortLinksLocalhost &&
                (activeMessage.includes("/r/") || activeMessage.includes("localhost")) && (
                  <Alert severity="warning" sx={{ py: 0.5 }}>
                    <strong>Localhost Short Link Detected:</strong> Set <code>PUBLIC_APP_URL</code>{" "}
                    in <code>server/.env</code> to your live domain before sending short links to
                    real customers.
                  </Alert>
                )}

              {previewViewMode === "preview" ? (
                <Box
                  sx={{
                    bgcolor: "#F0FDF4",
                    color: (theme) =>
                      theme.palette.mode === "dark" ? lightTheme.palette.text.primary : undefined,
                    p: 1.5,
                    borderRadius: 2,
                    border: "1px solid #86EFAC",
                    fontSize: "0.85rem",
                    maxHeight: 220,
                    overflowY: "auto",
                  }}
                >
                  <WhatsAppFormattedText text={activeMessage} />
                </Box>
              ) : (
                <Box>
                  <Stack
                    direction="row"
                    sx={{ justifyContent: "space-between", alignItems: "center", mb: 0.5 }}
                  >
                    <Typography variant="caption" sx={{ fontWeight: 700, color: "text.secondary" }}>
                      Edit Message Before Sending
                    </Typography>
                    {customMessageOverride !== null &&
                      customMessageOverride !== previewItem.renderedMessage && (
                        <Button
                          size="small"
                          variant="text"
                          color="primary"
                          sx={{ fontSize: "0.75rem", py: 0, textTransform: "none" }}
                          onClick={() => setCustomMessageOverride(null)}
                        >
                          Reset to Default
                        </Button>
                      )}
                  </Stack>
                  <TextField
                    fullWidth
                    multiline
                    minRows={5}
                    maxRows={9}
                    value={activeMessage}
                    onChange={(e) => setCustomMessageOverride(e.target.value)}
                    placeholder="Type WhatsApp reminder message..."
                    helperText={`${activeMessage.length} chars · Exact spacing & *bold* preserved`}
                    sx={{
                      bgcolor: "#F0FDF4",
                      "& .MuiInputBase-input": {
                        fontFamily: "monospace",
                        fontSize: "0.84rem",
                        color: (theme) =>
                          theme.palette.mode === "dark"
                            ? lightTheme.palette.text.primary
                            : undefined,
                      },
                    }}
                  />
                </Box>
              )}

              {previewItem && dashboard?.mode === "MANUAL_FREE" && (
                <Stack
                  direction={{ xs: "column", sm: "row" }}
                  spacing={1}
                  sx={{ alignItems: { sm: "center" }, justifyContent: "space-between" }}
                >
                  <TextField
                    type="date"
                    size="small"
                    label="Reschedule Next Checkup (Optional)"
                    value={nextCheckupInput}
                    onChange={(e) => setNextCheckupInput(e.target.value)}
                    slotProps={{ inputLabel: { shrink: true } }}
                    sx={{ flex: 1 }}
                  />
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ whiteSpace: "nowrap" }}
                  >
                    Shortcuts: <code>Enter</code> WhatsApp · <code>Shift+Enter</code> Sent
                    {bulkQueueIndex !== null ? " · Esc Pause" : ""}
                  </Typography>
                </Stack>
              )}

              {metaSendError && (
                <Alert
                  severity="error"
                  action={
                    <Button
                      color="inherit"
                      size="small"
                      sx={{ fontWeight: 700 }}
                      onClick={() => void handleFallbackToManual()}
                    >
                      Switch to Manual Mode
                    </Button>
                  }
                >
                  Meta API Error: {metaSendError}
                </Alert>
              )}
            </Stack>
          )}
        </DialogContent>
        <DialogActions
          sx={{ justifyContent: "space-between", flexWrap: "wrap", gap: 1, px: 2.5, py: 1.5 }}
        >
          <Stack direction="row" spacing={1}>
            {bulkQueueIndex !== null ? (
              <Button
                color="inherit"
                size="small"
                onClick={handleCancelBulkWorkflow}
                startIcon={<CloseOutlined />}
              >
                Pause Queue
              </Button>
            ) : (
              previewItem && (
                <Button
                  color="success"
                  variant="outlined"
                  size="small"
                  startIcon={<TaskAltOutlined />}
                  onClick={() => {
                    void handleCompleteVisited(previewItem.sequenceId, previewItem.customerName);
                    closePreview();
                  }}
                >
                  Customer Visited
                </Button>
              )
            )}
          </Stack>

          <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", gap: 0.75 }}>
            {bulkQueueIndex !== null && (
              <Button
                variant="outlined"
                color="inherit"
                size="small"
                disabled={bulkActionBusy}
                startIcon={<SkipNextOutlined />}
                onClick={handleBulkSkipCurrent}
              >
                Skip
              </Button>
            )}

            {previewItem && (
              <Button
                variant="outlined"
                color="inherit"
                size="small"
                startIcon={<ContentCopyOutlined />}
                onClick={() => void handleCopyMessage()}
              >
                {copiedMsg ? "Copied!" : "Copy"}
              </Button>
            )}

            {previewItem && dashboard?.mode === "MANUAL_FREE" && (
              <>
                <Button
                  variant="outlined"
                  color="success"
                  size="small"
                  startIcon={<WhatsAppIcon />}
                  onClick={handleOpenWhatsAppLink}
                >
                  Open WhatsApp
                </Button>
                <Button
                  ref={confirmSentBtnRef}
                  variant="contained"
                  color={highlightConfirmBtn ? "success" : "primary"}
                  size="small"
                  disabled={bulkActionBusy}
                  startIcon={<CheckCircleOutlined />}
                  onClick={() => {
                    if (bulkQueueIndex !== null) {
                      void handleBulkConfirmSentCurrent();
                    } else {
                      void handleConfirmSent(
                        previewItem.attemptId,
                        activeMessage,
                        nextCheckupInput || undefined,
                      );
                    }
                  }}
                  sx={
                    highlightConfirmBtn
                      ? {
                          "@keyframes confirmPulse": {
                            "0%": { boxShadow: "0 0 0 0 rgba(34,197,94,0.75)" },
                            "70%": { boxShadow: "0 0 0 10px rgba(34,197,94,0)" },
                            "100%": { boxShadow: "0 0 0 0 rgba(34,197,94,0)" },
                          },
                          animation: "confirmPulse 1.1s infinite",
                          fontWeight: 700,
                        }
                      : undefined
                  }
                >
                  {bulkActionBusy ? "Saving..." : "Mark as Sent"}
                </Button>
              </>
            )}

            {previewItem &&
              (dashboard?.mode === "META_TEST" || dashboard?.mode === "META_LIVE") && (
                <Button
                  variant="contained"
                  color={dashboard.mode === "META_LIVE" ? "error" : "warning"}
                  startIcon={<SendOutlined />}
                  disabled={metaSending}
                  onClick={() => void handleSendMetaTest(previewItem.attemptId, activeMessage)}
                >
                  {metaSending
                    ? "Sending..."
                    : dashboard.mode === "META_LIVE"
                      ? "Send via Meta Live"
                      : "Send Meta Test API"}
                </Button>
              )}

            {bulkQueueIndex === null && <Button onClick={closePreview}>Close</Button>}
          </Stack>
        </DialogActions>
      </Dialog>

      {/* RESCHEDULE DIALOG */}
      <Dialog
        open={!!rescheduleTarget}
        onClose={() => setRescheduleTarget(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>Reschedule Reminder</DialogTitle>
        <DialogContent dividers>
          {rescheduleTarget && (
            <Stack spacing={2}>
              <Typography variant="body2">
                Reschedule next checkup reminder for{" "}
                <strong>{rescheduleTarget.customerName}</strong>.
              </Typography>
              <TextField
                fullWidth
                label="New Reminder Date"
                type="date"
                value={rescheduleTarget.newDate}
                onChange={(e) =>
                  setRescheduleTarget({ ...rescheduleTarget, newDate: e.target.value })
                }
                slotProps={{ inputLabel: { shrink: true } }}
                helperText="Selecting today makes it due immediately. Future dates will be scheduled accordingly."
              />
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRescheduleTarget(null)}>Cancel</Button>
          <Button variant="contained" onClick={() => void handleSaveReschedule()}>
            Confirm Reschedule
          </Button>
        </DialogActions>
      </Dialog>

      {/* TEMPLATE EDIT DIALOG */}
      <Dialog
        open={!!editingTemplate}
        onClose={() => setEditingTemplate(null)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>Edit Template — Step {editingTemplate?.stepNumber}</DialogTitle>
        <DialogContent dividers>
          {editingTemplate && (
            <Stack spacing={2}>
              <TextField
                fullWidth
                label="Template Title"
                value={editingTemplate.title}
                onChange={(e) => setEditingTemplate({ ...editingTemplate, title: e.target.value })}
              />
              <Box>
                <Typography
                  variant="caption"
                  sx={{ fontWeight: 700, color: "text.secondary", display: "block", mb: 0.75 }}
                >
                  Insert Auto-Fetched Variable or WhatsApp Formatting:
                </Typography>
                <Stack direction="row" spacing={0.75} sx={{ flexWrap: "wrap", gap: 0.75 }}>
                  {[
                    { label: "+ Customer Name", val: "{{customerName}}" },
                    { label: "+ Purchase Date", val: "{{purchaseDate}}" },
                    { label: "+ Specs Type", val: "{{specsType}}" },
                    { label: "+ Shop Name", val: "{{shopName}}" },
                    { label: "+ Review Link", val: "{{reviewLink}}" },
                    { label: "+ Insta Link", val: "{{instaLink}}" },
                  ].map((v) => (
                    <Chip
                      key={v.val}
                      label={v.label}
                      size="small"
                      variant="outlined"
                      color="primary"
                      onClick={() => insertIntoEditingTemplate(v.val)}
                      sx={{ cursor: "pointer" }}
                    />
                  ))}
                  <Chip
                    label="*Bold*"
                    size="small"
                    variant="outlined"
                    onClick={() => insertIntoEditingTemplate("", ["*", "*"])}
                    sx={{ cursor: "pointer", fontWeight: 700 }}
                  />
                  <Chip
                    label="_Italic_"
                    size="small"
                    variant="outlined"
                    onClick={() => insertIntoEditingTemplate("", ["_", "_"])}
                    sx={{ cursor: "pointer", fontStyle: "italic" }}
                  />
                </Stack>
              </Box>

              <TextField
                fullWidth
                multiline
                minRows={7}
                maxRows={14}
                inputRef={templateBodyInputRef}
                label="Template Message (Exact Spacing & Line Breaks Preserved)"
                value={editingTemplate.bodyText}
                onChange={(e) =>
                  setEditingTemplate({ ...editingTemplate, bodyText: e.target.value })
                }
                helperText="Every line break, blank line, space, and *bold* marker is sent 1:1 to WhatsApp."
                sx={{ "& textarea": { fontFamily: "monospace", fontSize: "0.85rem" } }}
              />

              <Box>
                <Typography variant="caption" sx={{ fontWeight: 700, color: "text.secondary" }}>
                  Live WhatsApp Preview (Sample Customer):
                </Typography>
                <Box
                  sx={{
                    bgcolor: "#F0FDF4",
                    color: (theme) =>
                      theme.palette.mode === "dark" ? lightTheme.palette.text.primary : undefined,
                    p: 1.5,
                    borderRadius: 2,
                    border: "1px solid #BBF7D0",
                    fontSize: "0.84rem",
                    mt: 0.5,
                  }}
                >
                  <WhatsAppFormattedText
                    text={renderSampleTemplatePreview(editingTemplate.bodyText)}
                  />
                </Box>
              </Box>
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditingTemplate(null)}>Cancel</Button>
          <Button variant="contained" onClick={() => void handleSaveTemplate()}>
            Update Template
          </Button>
        </DialogActions>
      </Dialog>

      {/* CUSTOMER CONSENT DIALOG */}
      <Dialog open={!!consentDialog} onClose={() => setConsentDialog(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Customer WhatsApp Consent</DialogTitle>
        <DialogContent dividers>
          {consentDialog && (
            <Stack spacing={2}>
              <Typography variant="body2">
                Update communication consent for <strong>{consentDialog.customerName}</strong>:
              </Typography>
              <TextField
                select
                fullWidth
                label="Consent Status"
                value={newConsentStatus}
                onChange={(e) =>
                  setNewConsentStatus(e.target.value as "OPTED_IN" | "OPTED_OUT" | "UNSPECIFIED")
                }
              >
                <MenuItem value="OPTED_IN">OPTED_IN (Allow Reminders)</MenuItem>
                <MenuItem value="OPTED_OUT">OPTED_OUT (Stop & Cancel Reminders)</MenuItem>
                <MenuItem value="UNSPECIFIED">UNSPECIFIED (Default)</MenuItem>
              </TextField>
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConsentDialog(null)}>Cancel</Button>
          <Button variant="contained" onClick={() => void handleSaveConsent()}>
            Save Consent
          </Button>
        </DialogActions>
      </Dialog>

      {/* EARLY SEND SEARCH CUSTOMER DIALOG */}
      <Dialog
        open={earlySendOpen}
        closeAfterTransition={false}
        onClose={() => setEarlySendOpen(false)}
        maxWidth="sm"
        fullWidth
        slotProps={{
          transition: {
            onEntered: () => earlyInputRef.current?.focus(),
            onExited: () => {
              // Release this modal and restore its trigger before the preview captures focus.
              earlyTriggerRef.current?.focus();
              const item = pendingEarlyPreview.current;
              pendingEarlyPreview.current = null;
              if (item) openPreview(item);
            },
          },
        }}
      >
        <DialogTitle>Send Reminder Early (Search Any Customer)</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <Typography variant="body2" color="text.secondary">
              Search any active customer by name or mobile number to send an immediate eye checkup
              reminder for Harshu Chasma Ghar, even if 6 months hasn't elapsed.
            </Typography>

            <Stack direction="row" spacing={1}>
              <TextField
                fullWidth
                size="small"
                inputRef={earlyInputRef}
                placeholder="Type customer name or mobile number..."
                value={earlyQuery}
                onChange={(e) => setEarlyQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && void handleSearchEarly()}
              />
              <Button
                variant="contained"
                onClick={() => void handleSearchEarly()}
                disabled={earlySearching || !earlyQuery.trim()}
              >
                {earlySearching ? "Searching..." : "Search"}
              </Button>
            </Stack>

            {earlySearchResults.length > 0 && (
              <Card variant="outlined" sx={{ mt: 1, maxHeight: 320, overflowY: "auto" }}>
                <Table size="small">
                  <TableHead>
                    <TableRow sx={{ bgcolor: "action.hover" }}>
                      <TableCell sx={{ fontWeight: 700 }}>Customer</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Phone</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Last Purchase</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700 }}>
                        Action
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {earlySearchResults.map((cust) => (
                      <TableRow key={cust.id} hover>
                        <TableCell>
                          <Typography variant="body2" sx={{ fontWeight: 700 }}>
                            {cust.name}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2" sx={{ fontFamily: "monospace" }}>
                            {cust.mobNumber || "No Phone"}
                          </Typography>
                          {!cust.isValidPhone && (
                            <Typography
                              variant="caption"
                              sx={{ color: "error.main", display: "block" }}
                            >
                              {cust.phoneError}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell>
                          {cust.latestPurchaseDate
                            ? new Date(cust.latestPurchaseDate).toLocaleDateString("en-GB")
                            : "No purchases"}
                        </TableCell>
                        <TableCell align="right">
                          <Button
                            size="small"
                            variant="contained"
                            color="success"
                            startIcon={<WhatsAppIcon />}
                            disabled={!cust.isValidPhone || cust.consentStatus === "OPTED_OUT"}
                            onClick={() => void handleSelectCustomerForEarlySend(cust.id)}
                          >
                            Send
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Card>
            )}

            {earlySearchResults.length === 0 && earlyQuery.trim() && !earlySearching && (
              <Alert severity="info">No matching customers found for "{earlyQuery}".</Alert>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEarlySendOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>

      {/* CONFIRM META_LIVE MODE DIALOG */}
      <Dialog
        open={!!liveConfirmTarget}
        onClose={() => setLiveConfirmTarget(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 700, color: "error.main" }}>
          Enable Meta Live Mode?
        </DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2" sx={{ mb: 1.5 }}>
            Switching to <strong>META_LIVE</strong> allows sending real WhatsApp messages to
            customer phone numbers via the Meta Cloud API.
          </Typography>
          <Alert severity="warning">
            Ensure your Meta Access Token, Phone Number ID, and approved Utility template are
            configured in <code>server/.env</code>. Outside Meta&apos;s free tier, utility
            conversations may incur charges.
          </Alert>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setLiveConfirmTarget(null)}>Cancel</Button>
          <Button variant="contained" color="error" onClick={() => void handleConfirmLiveMode()}>
            Yes, Enable Meta Live
          </Button>
        </DialogActions>
      </Dialog>

      {/* CRISP PER-ACTION TOAST NOTIFICATION */}
      <Snackbar
        open={toast.open}
        autoHideDuration={3500}
        onClose={() => setToast((t) => ({ ...t, open: false }))}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert
          severity={toast.severity}
          variant="filled"
          onClose={() => setToast((t) => ({ ...t, open: false }))}
          sx={{ width: "100%", fontWeight: 600 }}
        >
          {toast.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
