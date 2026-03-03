"use client";

import { useState, useRef, useEffect, useCallback, memo } from "react";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { Department } from "@/lib/skills";
import { StopCircle, Sparkles, AlertCircle, User, Building2 } from "lucide-react";
import { MAINTENANCE_MODE } from "@/lib/constants";
import Image from "next/image";
import Link from "next/link";
import ReactMarkdown, { Components } from "react-markdown";

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  status?: string;
  created_at: string;
};

type ChatInterfaceProps = {
  conversationId: string | null;
  department: Department;
  onConversationCreated?: (id: string) => void;
  onDepartmentChange?: (department: Department) => void;
  onTaskConfirmed?: (agentName: string) => void;
};

const SUGGESTION_CHIPS = [
  "Audit my website and find what's broken in my GTM",
  "Find 5 companies in my ICP and draft cold outreach",
  "Triage my inbox and flag deal opportunities",
  "Research my top 3 competitors and find their weaknesses",
  "Write a week of LinkedIn posts based on my expertise",
  "Build a lead list from companies hiring in my space",
];

// ── Markdown renderer for assistant messages ────────────────────────────────

const mdComponents: Components = {
  p: ({ children }) => <p className="mb-3 last:mb-0">{children}</p>,
  strong: ({ children }) => <strong className="font-semibold text-white">{children}</strong>,
  em: ({ children }) => <em className="text-[rgba(255,255,255,0.7)] italic">{children}</em>,
  ul: ({ children }) => <ul className="mb-3 last:mb-0 space-y-1 pl-4">{children}</ul>,
  ol: ({ children }) => <ol className="mb-3 last:mb-0 space-y-1 pl-4 list-decimal">{children}</ol>,
  li: ({ children }) => <li className="text-sm leading-relaxed text-[rgba(255,255,255,0.85)] before:content-['•'] before:text-[rgba(255,255,255,0.25)] before:mr-2 list-none">{children}</li>,
  h1: ({ children }) => <p className="font-semibold text-white mb-2">{children}</p>,
  h2: ({ children }) => <p className="font-semibold text-white mb-2">{children}</p>,
  h3: ({ children }) => <p className="font-medium text-white mb-1.5">{children}</p>,
  h4: ({ children }) => <p className="font-medium text-[rgba(255,255,255,0.85)] mb-1">{children}</p>,
  h5: ({ children }) => <p className="font-medium text-[rgba(255,255,255,0.7)] mb-1">{children}</p>,
  h6: ({ children }) => <p className="font-medium text-[rgba(255,255,255,0.7)] mb-1">{children}</p>,
  hr: () => <div className="my-3 border-t border-[rgba(255,255,255,0.06)]" />,
  blockquote: ({ children }) => <blockquote className="border-l-2 border-[rgba(255,255,255,0.12)] pl-3 text-[rgba(255,255,255,0.6)] mb-3 last:mb-0">{children}</blockquote>,
  code: ({ children, className }) => {
    const isBlock = className?.includes("language-");
    if (isBlock) {
      return <code className="block bg-[rgba(255,255,255,0.04)] rounded-lg p-3 text-xs font-mono text-[rgba(255,255,255,0.8)] overflow-x-auto mb-3 last:mb-0">{children}</code>;
    }
    return <code className="bg-[rgba(255,255,255,0.06)] rounded px-1.5 py-0.5 text-xs font-mono text-[#DA4E24]">{children}</code>;
  },
  pre: ({ children }) => <pre className="mb-3 last:mb-0">{children}</pre>,
  a: ({ href, children }) => <a href={href} className="text-[#DA4E24] hover:underline" target="_blank" rel="noopener noreferrer">{children}</a>,
  table: ({ children }) => <div className="overflow-x-auto mb-3 last:mb-0"><table className="text-xs w-full">{children}</table></div>,
  th: ({ children }) => <th className="text-left font-medium text-[rgba(255,255,255,0.5)] pb-1.5 pr-4 border-b border-[rgba(255,255,255,0.06)]">{children}</th>,
  td: ({ children }) => <td className="py-1.5 pr-4 text-[rgba(255,255,255,0.8)] border-b border-[rgba(255,255,255,0.04)]">{children}</td>,
};

const MarkdownContent = memo(function MarkdownContent({ content }: { content: string }) {
  return (
    <ReactMarkdown components={mdComponents}>
      {content}
    </ReactMarkdown>
  );
});

// ── Main component ──────────────────────────────────────────────────────────

export default function ChatInterface({
  conversationId,
  department,
  onConversationCreated,
  onTaskConfirmed,
}: ChatInterfaceProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [loading, setLoading] = useState(false);
  const [creditBalance, setCreditBalance] = useState<number | null>(null);
  const [userPlan, setUserPlan] = useState<string | null>(null);
  const [profileIncomplete, setProfileIncomplete] = useState<boolean | null>(null);
  const [pendingTasks, setPendingTasks] = useState<Array<{ title: string; assignee: string; priority: string }> | null>(null);
  // "idle" → "firing" → "done" → back to "idle" after 2s
  const [fireLabel, setFireLabel] = useState<"idle" | "firing" | "done">("idle");
  const [confirmPersistFailed, setConfirmPersistFailed] = useState(false);
  // Warming-up banner shown after task creation — auto-dismisses after 45s
  const [warmupAgent, setWarmupAgent] = useState<string | null>(null);
  const warmupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fireCompleteRef = useRef(false);
  const fireTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // When set to true, the next conversationId change came from mid-stream conversation
  // creation (not a sidebar click / navigation restore). Skip DB reload in that case
  // to avoid wiping the optimistic streaming messages.
  const streamingNewConvRef = useRef(false);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  // Load messages from DB whenever conversationId changes, EXCEPT when the change
  // was triggered by onConversationCreated during streaming (streamingNewConvRef guard).
  useEffect(() => {
    if (!conversationId) {
      setMessages([]);
      return;
    }

    // New conversation just created mid-stream — messages are already in state via
    // streaming. Skip the DB reload that would wipe them.
    // NOTE: ref is cleared in handleSubmit's finally block, not here, so that any
    // parent re-renders triggered by loadConversations() during streaming are also skipped.
    if (streamingNewConvRef.current) {
      return;
    }

    let cancelled = false;

    async function loadMessages() {
      setLoading(true);
      const { data, error } = await supabase
        .from("messages")
        .select("*")
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: true });

      if (cancelled) return;
      if (error) console.error("[ChatInterface] Failed to load messages:", error.message);
      setMessages(data ?? []);
      setLoading(false);
    }

    loadMessages();
    return () => { cancelled = true; };
  }, [conversationId]);

  // Check credit balance and profile completeness on mount
  useEffect(() => {
    async function checkBalance() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) return;
      try {
        const res = await fetch("/api/credits/balance", {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (res.ok) {
          const data = await res.json();
          setCreditBalance(data.balance);
        }
      } catch { /* ignore */ }

      // Check if profile is missing business context + fetch plan
      try {
        const { data: profile } = await supabase
          .from("profiles")
          .select("business_description, website_url, plan")
          .eq("id", session.user.id)
          .single();
        setProfileIncomplete(!profile?.business_description || !profile?.website_url);
        setUserPlan(profile?.plan ?? "free");
      } catch { /* ignore */ }
    }
    checkBalance();
  }, []);

  function autoResizeTextarea() {
    const textarea = textareaRef.current;
    if (textarea) {
      textarea.style.height = "auto";
      textarea.style.height = Math.min(textarea.scrollHeight, 160) + "px";
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || streaming) return;

    const userMessage = input.trim();
    setInput("");
    setPendingTasks(null);
    setFireLabel("idle");
    setConfirmPersistFailed(false);
    setWarmupAgent(null);
    if (fireTimerRef.current) { clearTimeout(fireTimerRef.current); fireTimerRef.current = null; }
    if (warmupTimerRef.current) { clearTimeout(warmupTimerRef.current); warmupTimerRef.current = null; }
    if (textareaRef.current) textareaRef.current.style.height = "auto";

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: userMessage,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);

    const assistantMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: "assistant",
      content: "",
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, assistantMsg]);
    setStreaming(true);

    try {
      abortControllerRef.current = new AbortController();

      const { data: { session } } = await supabase.auth.getSession();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (session?.access_token) {
        headers["Authorization"] = `Bearer ${session.access_token}`;
      }

      const response = await fetch("/api/chat", {
        method: "POST",
        headers,
        body: JSON.stringify({ message: userMessage, department, conversationId }),
        signal: abortControllerRef.current.signal,
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => "");
        let errorMsg = "Failed to send message";
        try {
          const errorData = JSON.parse(errorText);
          errorMsg = errorData.error || errorMsg;
        } catch {
          errorMsg = errorText || errorMsg;
        }
        // Handle credit/limit errors as inline system messages
        if (response.status === 402 || response.status === 429) {
          setMessages((prev) =>
            prev.filter((m) => m.id !== assistantMsg.id)
          );
          const systemMsg: ChatMessage = {
            id: crypto.randomUUID(),
            role: "assistant",
            content: response.status === 429
              ? `__DAILY_LIMIT__${errorMsg}`
              : `__CREDIT_ERROR__${errorMsg}`,
            created_at: new Date().toISOString(),
          };
          setMessages((prev) => [...prev, systemMsg]);
          setStreaming(false);
          return;
        }
        throw new Error(errorMsg);
      }

      const newConversationId = response.headers.get("X-Conversation-Id");
      if (newConversationId && !conversationId && onConversationCreated) {
        // Flag that this conversationId change came from streaming — don't reload from DB.
        streamingNewConvRef.current = true;
        onConversationCreated(newConversationId);
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let fullContent = "";

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const chunk = decoder.decode(value, { stream: true });
          const lines = chunk.split("\n");
          for (const line of lines) {
            if (line.startsWith("data: ")) {
              const data = line.slice(6);
              if (data === "[DONE]") continue;
              try {
                const parsed = JSON.parse(data);
                if (parsed.status) {
                  setMessages((prev) =>
                    prev.map((m) => m.id === assistantMsg.id ? { ...m, status: parsed.status } : m)
                  );
                }
                if (parsed.text) {
                  fullContent += parsed.text;
                  setMessages((prev) =>
                    prev.map((m) => m.id === assistantMsg.id ? { ...m, content: fullContent, status: undefined } : m)
                  );
                }
                if (parsed.error) {
                  setMessages((prev) =>
                    prev.map((m) => m.id === assistantMsg.id ? { ...m, content: "Error: " + parsed.error, status: undefined } : m)
                  );
                }
                if (parsed.suggestedTasks && Array.isArray(parsed.suggestedTasks)) {
                  setPendingTasks(parsed.suggestedTasks);
                }
              } catch { /* skip */ }
            }
          }
        }
      }
    } catch (err) {
      if (err instanceof Error && err.name !== "AbortError") {
        const errorMessage = err instanceof Error ? err.message : "Failed to get response";
        setMessages((prev) =>
          prev.map((m) => m.id === assistantMsg.id ? { ...m, content: `Error: ${errorMessage}` } : m)
        );
      }
    } finally {
      setStreaming(false);
      abortControllerRef.current = null;
      streamingNewConvRef.current = false;
    }
  }

  async function handleConfirmTasks() {
    if (!pendingTasks || fireLabel !== "idle") return;

    const tasksSnapshot = pendingTasks; // capture before async
    fireCompleteRef.current = false;
    setFireLabel("firing");

    async function complete(success: boolean) {
      if (fireCompleteRef.current) return;
      fireCompleteRef.current = true;
      if (fireTimerRef.current) { clearTimeout(fireTimerRef.current); fireTimerRef.current = null; }

      if (success) {
        const agentNames = Array.from(new Set(tasksSnapshot.map((t) => t.assignee)));
        const firstAgent = agentNames[0];
        const confirmContent =
          tasksSnapshot.length === 1
            ? `Task created and assigned to ${firstAgent} — they'll pick this up on their next run.`
            : `${tasksSnapshot.length} tasks created for ${agentNames.join(", ")} — they'll pick these up shortly.`;

        const confirmMsg: ChatMessage = {
          id: crypto.randomUUID(),
          role: "assistant",
          content: confirmContent,
          created_at: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, confirmMsg]);

        // Persist confirmation to Supabase — retry once on failure
        const { data: { session } } = await supabase.auth.getSession();
        if (conversationId && session?.user?.id) {
          const payload = {
            conversation_id: conversationId,
            role: "assistant",
            content: confirmContent,
            channel: "web",
          };
          const { error: e1 } = await supabase.from("messages").insert(payload);
          if (e1) {
            const { error: e2 } = await supabase.from("messages").insert(payload);
            if (e2) setConfirmPersistFailed(true);
          }
        }

        if (onTaskConfirmed && firstAgent) onTaskConfirmed(firstAgent);

        // Show warming-up banner for 45s then auto-dismiss
        setWarmupAgent(firstAgent);
        if (warmupTimerRef.current) clearTimeout(warmupTimerRef.current);
        warmupTimerRef.current = setTimeout(() => {
          setWarmupAgent(null);
          warmupTimerRef.current = null;
        }, 45000);
      }

      if (success) {
        // Show "Task Created ✓" for 1.2s then clear the bar
        setFireLabel("done");
        fireTimerRef.current = setTimeout(() => {
          setPendingTasks(null);
          setFireLabel("idle");
        }, 1200);
      } else {
        // On failure, clear immediately without showing a misleading success label
        setPendingTasks(null);
        setFireLabel("idle");
      }
    }

    // 3s fallback — treat as failure so we don't show false success
    fireTimerRef.current = setTimeout(() => void complete(false), 3000);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) { void complete(false); return; }

      const res = await fetch("/api/chat/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ tasks: tasksSnapshot }),
      });

      await complete(res.ok);
    } catch {
      void complete(false);
    }
  }

  async function handleShowPlan() {
    if (!pendingTasks || streaming) return;
    setPendingTasks(null);

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: "Show me the plan",
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);

    const assistantMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: "assistant",
      content: "",
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, assistantMsg]);
    setStreaming(true);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (session?.access_token) headers["Authorization"] = `Bearer ${session.access_token}`;

      const response = await fetch("/api/chat", {
        method: "POST",
        headers,
        body: JSON.stringify({
          message: "Walk me through what you'd actually do — what each agent would research, what data they'd pull, what the deliverable would be. No tasks.",
          department,
          conversationId,
        }),
      });

      if (!response.ok) {
        setMessages((prev) => prev.filter((m) => m.id !== assistantMsg.id));
        setStreaming(false);
        return;
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let fullContent = "";

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const chunk = decoder.decode(value, { stream: true });
          for (const line of chunk.split("\n")) {
            if (line.startsWith("data: ")) {
              const data = line.slice(6);
              if (data === "[DONE]") continue;
              try {
                const parsed = JSON.parse(data);
                if (parsed.text) {
                  fullContent += parsed.text;
                  setMessages((prev) =>
                    prev.map((m) => m.id === assistantMsg.id ? { ...m, content: fullContent } : m)
                  );
                }
                // Ignore suggestedTasks — don't open a new task popup for plan requests
              } catch { /* skip */ }
            }
          }
        }
      }
    } catch { /* ignore */ } finally {
      setStreaming(false);
    }
  }

  function handleStop() {
    abortControllerRef.current?.abort();
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  }

  function handleChipClick(text: string) {
    setInput(text);
    // Auto-submit after setting input
    setTimeout(() => {
      const form = document.querySelector("form");
      if (form) form.requestSubmit();
    }, 0);
  }

  const isEmpty = messages.length === 0 && !loading;

  return (
    <div className="flex flex-col h-full">
      {/* Messages or Empty State */}
      <div className="flex-1 overflow-y-auto px-6 py-8">
        {loading ? (
          <div className="max-w-2xl mx-auto space-y-5">
            {/* Skeleton assistant message */}
            <div className="flex gap-3 justify-start">
              <div className="flex-shrink-0 mt-1.5 w-5 h-5 rounded-full bg-[rgba(255,255,255,0.06)] animate-pulse" />
              <div className="space-y-2 flex-1 max-w-[75%]">
                <div className="h-3 bg-[rgba(255,255,255,0.06)] rounded-full animate-pulse w-3/4" />
                <div className="h-3 bg-[rgba(255,255,255,0.06)] rounded-full animate-pulse w-full" />
                <div className="h-3 bg-[rgba(255,255,255,0.06)] rounded-full animate-pulse w-1/2" />
              </div>
            </div>
            {/* Skeleton user message */}
            <div className="flex gap-3 justify-end">
              <div className="h-8 bg-[rgba(255,255,255,0.05)] rounded-2xl animate-pulse w-48" />
              <div className="w-8 h-8 rounded-full bg-[rgba(255,255,255,0.06)] animate-pulse flex-shrink-0" />
            </div>
            {/* Skeleton assistant message */}
            <div className="flex gap-3 justify-start">
              <div className="flex-shrink-0 mt-1.5 w-5 h-5 rounded-full bg-[rgba(255,255,255,0.06)] animate-pulse" />
              <div className="space-y-2 flex-1 max-w-[65%]">
                <div className="h-3 bg-[rgba(255,255,255,0.06)] rounded-full animate-pulse w-full" />
                <div className="h-3 bg-[rgba(255,255,255,0.06)] rounded-full animate-pulse w-5/6" />
              </div>
            </div>
          </div>
        ) : isEmpty ? (
          <div className="flex flex-col items-center justify-center h-full gap-6 max-w-xl mx-auto w-full">
            <Image src="/logo.png" alt="Ultron" width={28} height={28} />
            <div className="text-center">
              <h2 className="text-lg font-heading font-semibold text-white mb-1">Start working with Ultron</h2>
              <p className="text-sm text-[rgba(255,255,255,0.35)]">The Growth Engine Behind Founder-Led Businesses.</p>
            </div>
            <div className="grid grid-cols-2 gap-2 w-full">
              {SUGGESTION_CHIPS.map((chip) => (
                <button
                  key={chip}
                  onClick={() => handleChipClick(chip)}
                  className="flex items-start gap-1.5 px-4 py-2.5 rounded-xl border border-[rgba(255,255,255,0.08)] text-xs text-left text-[rgba(255,255,255,0.5)] hover:text-white hover:bg-[rgba(255,255,255,0.04)] hover:border-[rgba(255,255,255,0.15)] transition-all leading-snug"
                >
                  <Sparkles className="w-3 h-3 flex-shrink-0 mt-0.5" />
                  {chip}
                </button>
              ))}
            </div>
            {/* Settings nudge — only shown when business context is missing */}
            {profileIncomplete && (
              <Link
                href="/dashboard/settings"
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[rgba(255,255,255,0.03)] border border-[rgba(255,255,255,0.06)] hover:bg-[rgba(255,255,255,0.05)] hover:border-[rgba(255,255,255,0.1)] transition-all w-full group"
              >
                <Building2 className="w-3.5 h-3.5 text-white flex-shrink-0" />
                <span className="text-xs text-[rgba(255,255,255,0.4)] group-hover:text-[rgba(255,255,255,0.6)] transition-colors">
                  Ultron works best when it knows your business
                </span>
                <span className="ml-auto text-xs text-[rgba(255,255,255,0.3)] group-hover:text-[rgba(255,255,255,0.5)] whitespace-nowrap transition-colors">
                  Complete your profile →
                </span>
              </Link>
            )}
          </div>
        ) : (
        <div className="max-w-2xl mx-auto space-y-5">
          {messages.map((msg) => {
            const isCreditError = msg.content.startsWith("__CREDIT_ERROR__");
            const isDailyLimit = msg.content.startsWith("__DAILY_LIMIT__");
            const creditErrorText = isCreditError ? msg.content.replace("__CREDIT_ERROR__", "") : "";
            const dailyLimitText = isDailyLimit ? msg.content.replace("__DAILY_LIMIT__", "") : "";

            if (isCreditError) {
              return (
                <div key={msg.id} className="flex justify-center">
                  <div className="flex items-start gap-3 px-4 py-3 rounded-xl bg-[#EF4444] max-w-[90%]">
                    <AlertCircle className="w-5 h-5 text-white flex-shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-medium text-white">{creditErrorText}</p>
                      <Link
                        href="/dashboard/settings"
                        className="text-sm text-white/80 hover:text-white transition-colors mt-1 inline-block font-medium underline"
                      >
                        Add Credits
                      </Link>
                    </div>
                  </div>
                </div>
              );
            }

            if (isDailyLimit) {
              return (
                <div key={msg.id} className="flex justify-center">
                  <div className="flex items-start gap-3 px-4 py-3 rounded-xl bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.08)] max-w-[90%]">
                    <AlertCircle className="w-5 h-5 text-[rgba(255,255,255,0.5)] flex-shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm text-[rgba(255,255,255,0.7)]">{dailyLimitText}</p>
                      <Link
                        href="/dashboard/settings"
                        className="text-sm text-[#DA4E24] hover:text-[#E8622C] transition-colors mt-1 inline-block font-medium"
                      >
                        Upgrade to Max →
                      </Link>
                    </div>
                  </div>
                </div>
              );
            }

            return (
              <div
                key={msg.id}
                className={cn("flex gap-3", msg.role === "user" ? "justify-end" : "justify-start")}
              >
                {/* AI avatar */}
                {msg.role === "assistant" && (
                  <div className="flex-shrink-0 mt-1.5">
                    <Image src="/logo.png" alt="Ultron" width={20} height={20} />
                  </div>
                )}

                {/* Message bubble */}
                <div className={cn(
                  "max-w-[85%]",
                  msg.role === "user"
                    ? "message-bubble order-first"
                    : ""
                )}>
                  {msg.content ? (
                    msg.role === "assistant" ? (
                      <div className="text-sm leading-relaxed text-[rgba(255,255,255,0.9)]">
                        <MarkdownContent content={msg.content} />
                      </div>
                    ) : (
                      <div className="text-sm whitespace-pre-wrap break-words leading-relaxed text-white">
                        {msg.content}
                      </div>
                    )
                  ) : (
                    msg.status ? (
                      <span className="inline-flex items-center gap-2 text-[rgba(255,255,255,0.4)]">
                        <span className="w-3 h-3 border border-[rgba(255,255,255,0.2)] border-t-primary rounded-full animate-spin" />
                        <span className="text-xs">{msg.status}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 bg-primary rounded-full animate-pulse" />
                        <span className="w-1.5 h-1.5 bg-primary rounded-full animate-pulse [animation-delay:150ms]" />
                        <span className="w-1.5 h-1.5 bg-primary rounded-full animate-pulse [animation-delay:300ms]" />
                      </span>
                    )
                  )}
                </div>

                {/* User avatar */}
                {msg.role === "user" && (
                  <div className="w-8 h-8 rounded-full overflow-hidden flex-shrink-0 mt-2 border border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.1)] flex items-center justify-center">
                    <User className="w-4 h-4 text-[rgba(255,255,255,0.6)]" />
                  </div>
                )}
              </div>
            );
          })}
          <div ref={messagesEndRef} />
        </div>
        )}
      </div>

      {/* Task confirmation bar */}
      {pendingTasks && (
        <div className="px-6 py-3 border-t border-[rgba(255,255,255,0.06)] bg-[rgba(255,255,255,0.02)]">
          <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
            <div className="text-xs text-[rgba(255,255,255,0.6)] flex-1 min-w-0 truncate">
              {pendingTasks.length === 1
                ? `Create task for ${pendingTasks[0].assignee}: "${pendingTasks[0].title.slice(0, 50)}${pendingTasks[0].title.length > 50 ? "..." : ""}"`
                : `Create ${pendingTasks.length} tasks for ${Array.from(new Set(pendingTasks.map((t) => t.assignee))).join(", ")}?`}
            </div>
            <div className="flex gap-2 flex-shrink-0">
              {userPlan === "free" ? (
                <>
                  <button
                    onClick={handleShowPlan}
                    className="text-xs px-3 py-1.5 rounded-lg border border-[rgba(255,255,255,0.08)] text-[rgba(255,255,255,0.4)] hover:text-white transition-colors"
                  >
                    Show me the plan
                  </button>
                  <Link
                    href="/dashboard/settings"
                    className="text-xs px-3 py-1.5 rounded-lg bg-[#DA4E24] text-white hover:bg-[#E8622C] transition-colors"
                  >
                    Upgrade to Max
                  </Link>
                </>
              ) : (
                <>
                  <button
                    onClick={() => setPendingTasks(null)}
                    className="text-xs px-3 py-1.5 rounded-lg border border-[rgba(255,255,255,0.08)] text-[rgba(255,255,255,0.4)] hover:text-white transition-colors"
                  >
                    Skip
                  </button>
                  <button
                    onClick={handleConfirmTasks}
                    disabled={fireLabel !== "idle" || MAINTENANCE_MODE}
                    className="text-xs px-3 py-1.5 rounded-lg bg-[#DA4E24] text-white hover:bg-[#E8622C] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {fireLabel === "firing" ? "Firing..." : fireLabel === "done" ? "Task Created ✓" : pendingTasks.length === 1 ? "Create Task" : `Create ${pendingTasks.length} Tasks`}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Agent warming-up banner */}
      {warmupAgent && !pendingTasks && (
        <div className="px-6 py-2.5 border-t border-[rgba(255,255,255,0.04)]">
          <div className="max-w-2xl mx-auto flex items-center gap-3">
            <span className="relative flex h-2 w-2 flex-shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#DA4E24] opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#DA4E24]" />
            </span>
            <span className="text-xs text-[rgba(255,255,255,0.4)]">
              <span className="text-[rgba(255,255,255,0.65)]">{warmupAgent}</span> is warming up — activity will appear in your dashboard in ~30 seconds
            </span>
            <button
              onClick={() => { setWarmupAgent(null); if (warmupTimerRef.current) { clearTimeout(warmupTimerRef.current); warmupTimerRef.current = null; } }}
              className="ml-auto text-[rgba(255,255,255,0.2)] hover:text-[rgba(255,255,255,0.5)] text-xs transition-colors flex-shrink-0"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Input bar */}
      <div className="px-6 pb-6 pt-2">
        <div className="max-w-2xl mx-auto">
          {/* Confirm persist failure warning */}
          {confirmPersistFailed && (
            <div className="mb-2 flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-400/15 border border-amber-400/20">
              <AlertCircle className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
              <span className="text-xs text-amber-300">Task created but the confirmation message couldn&apos;t be saved — it may not appear after reload.</span>
            </div>
          )}
          {/* Credit balance warning — Max users only */}
          {userPlan !== "free" && creditBalance !== null && creditBalance < 1 && (
            creditBalance <= 0 ? (
              <div className="mb-2 flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#EF4444]">
                <AlertCircle className="w-3.5 h-3.5 text-white flex-shrink-0" />
                <span className="text-xs font-medium text-white">
                  Credits depleted.{" "}
                  <Link href="/dashboard/settings" className="text-white underline hover:text-white/80">
                    Top up in Settings
                  </Link>{" "}
                  to continue.
                </span>
              </div>
            ) : (
              <div className="mb-2 flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-400/15 border border-amber-400/20">
                <AlertCircle className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                <span className="text-xs font-medium text-amber-300">
                  ⚡ Low credits: ${creditBalance.toFixed(2)} remaining.{" "}
                  <Link href="/dashboard/settings" className="underline hover:text-amber-200">
                    Top up in Settings
                  </Link>{" "}
                  to keep agents running.
                </span>
              </div>
            )
          )}
          <div className="border border-[rgba(255,255,255,0.08)] rounded-2xl overflow-hidden">
            <form onSubmit={handleSubmit}>
              <div className="px-4 pt-4 pb-2">
                <textarea
                  ref={textareaRef}
                  value={input}
                  onChange={(e) => { setInput(e.target.value); autoResizeTextarea(); }}
                  onKeyDown={handleKeyDown}
                  placeholder="Message Ultron..."
                  rows={1}
                  className="w-full bg-transparent text-white placeholder-[rgba(255,255,255,0.2)] resize-none text-sm outline-none min-h-[32px] max-h-[160px] leading-relaxed"
                  disabled={streaming || MAINTENANCE_MODE}
                />
              </div>

              {/* Bottom row: send button */}
              <div className="flex items-center justify-end px-4 pb-3 pt-1">
                {streaming ? (
                  <button type="button" onClick={handleStop} className="p-2 rounded-lg hover:bg-[rgba(255,255,255,0.04)] transition-colors">
                    <StopCircle className="w-5 h-5 text-danger" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!input.trim() || MAINTENANCE_MODE}
                    className={cn(
                      "w-8 h-8 rounded-lg flex items-center justify-center transition-all duration-200",
                      input.trim()
                        ? "bg-[#DA4E24] hover:bg-[#E8622C]"
                        : "bg-[rgba(255,255,255,0.04)]"
                    )}
                  >
                    <Image
                      src="/logo.png"
                      alt="Send"
                      width={14}
                      height={14}
                      style={{
                        opacity: input.trim() ? 1 : 0.3,
                      }}
                    />
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
