"use client";

import { useState, useRef, useEffect, useCallback, memo } from "react";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { Department } from "@/lib/skills";
import { StopCircle, Sparkles, AlertCircle, User, ChevronRight, ArrowRight } from "lucide-react";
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
  onAgentDispatched?: (agentTab: string) => void;
};

const SUGGESTION_CHIPS = [
  "Find me leads in SaaS",
  "Write a LinkedIn post about AI automation",
  "Deploy an SDR agent",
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

// ── Agent execution plan (minimal, Claude Code style) ────────────────────────

const AGENT_NAMES = ["Cortex", "Specter", "Striker", "Pulse", "Sentinel"];

function isExecutionPlan(content: string): boolean {
  const hasAgent = AGENT_NAMES.some((name) => content.includes(name));
  const hasUpgrade = content.includes("Upgrade to Max");
  return hasAgent && hasUpgrade;
}

interface AgentStep {
  agent: string;
  summary: string;
  detail: string;
}

function parseAgentSteps(content: string): { intro: string; steps: AgentStep[]; expectedOutput: string } {
  const lines = content.split("\n");
  const steps: AgentStep[] = [];
  let intro = "";
  let expectedOutput = "";
  let phase: "intro" | "steps" | "output" | "done" = "intro";

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    const agentMatch = AGENT_NAMES.find((name) =>
      trimmed.startsWith(name + " ") || trimmed.startsWith("**" + name + "**")
    );

    if (agentMatch) {
      phase = "steps";
      const raw = trimmed
        .replace(new RegExp(`^\\*\\*${agentMatch}\\*\\*\\s*`), "")
        .replace(new RegExp(`^${agentMatch}\\s*`), "")
        .replace(/^would\s+/i, "");
      // First sentence fragment = summary, rest = detail
      const firstDot = raw.indexOf(". ");
      const summary = firstDot > 0 ? raw.slice(0, firstDot + 1) : raw;
      const detail = firstDot > 0 ? raw.slice(firstDot + 2) : "";
      steps.push({ agent: agentMatch, summary, detail });
      continue;
    }

    if (trimmed.toLowerCase().startsWith("expected output")) {
      phase = "output";
      expectedOutput = trimmed.replace(/^[Ee]xpected output:?\s*/, "");
      continue;
    }

    if (trimmed.includes("Upgrade to Max")) {
      phase = "done";
      continue;
    }

    if (phase === "intro") {
      intro += (intro ? " " : "") + trimmed;
    } else if (phase === "steps" && steps.length > 0) {
      steps[steps.length - 1].detail += (steps[steps.length - 1].detail ? " " : "") + trimmed;
    } else if (phase === "output") {
      expectedOutput += " " + trimmed;
    }
  }

  return { intro, steps, expectedOutput };
}

function ExecutionPlanSteps({ content, onElaborate }: { content: string; onElaborate: () => void }) {
  const [expandedSteps, setExpandedSteps] = useState<Set<number>>(new Set());
  const { intro, steps, expectedOutput } = parseAgentSteps(content);

  function toggleStep(idx: number) {
    setExpandedSteps((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  }

  return (
    <div className="text-sm leading-relaxed">
      {/* Intro text */}
      {intro && (
        <p className="text-[rgba(255,255,255,0.7)] mb-3">{intro}</p>
      )}

      {/* Agent steps — minimal collapsible lines */}
      <div className="space-y-0.5 mb-3">
        {steps.map((step, idx) => {
          const isExpanded = expandedSteps.has(idx);
          return (
            <div key={idx}>
              <button
                onClick={() => toggleStep(idx)}
                className="flex items-start gap-2 w-full text-left py-1 group"
              >
                <ChevronRight
                  className={cn(
                    "w-3 h-3 text-[rgba(255,255,255,0.2)] mt-0.5 flex-shrink-0 transition-transform duration-150",
                    isExpanded && "rotate-90"
                  )}
                />
                <span className="text-xs text-[rgba(255,255,255,0.45)] group-hover:text-[rgba(255,255,255,0.65)] transition-colors">
                  <span className="text-[rgba(255,255,255,0.55)]">{step.agent}</span>
                  {" — "}
                  {step.summary}
                </span>
              </button>
              {isExpanded && step.detail && (
                <div className="pl-5 pb-1">
                  <p className="text-[11px] text-[rgba(255,255,255,0.3)] leading-relaxed">{step.detail}</p>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Expected output */}
      {expectedOutput && (
        <p className="text-[11px] text-[rgba(255,255,255,0.3)] mb-3">{expectedOutput}</p>
      )}

      {/* Action links */}
      <div className="flex items-center gap-4 mb-2">
        <Link
          href="/dashboard/settings"
          className="text-xs text-[#DA4E24] hover:text-[#E8622C] transition-colors inline-flex items-center gap-1"
        >
          Upgrade to Max <ArrowRight className="w-3 h-3" />
        </Link>
        <button
          onClick={onElaborate}
          className="text-xs text-[rgba(255,255,255,0.35)] hover:text-[rgba(255,255,255,0.6)] transition-colors inline-flex items-center gap-1"
        >
          Show me more detail <ArrowRight className="w-3 h-3" />
        </button>
      </div>

      <p className="text-[11px] text-[rgba(255,255,255,0.2)]">
        Or keep chatting — ask me anything about your strategy
      </p>
    </div>
  );
}

/** Collapsed teaser shown initially before the plan expands */
function ExecutionPlanTeaser({ onShowPlan, onElaborate }: { onShowPlan: () => void; onElaborate?: () => void }) {
  return (
    <div className="text-sm leading-relaxed">
      <p className="text-[rgba(255,255,255,0.7)] mb-2">
        I've mapped out an execution plan for this. Want to see what my agents would do?
      </p>
      <div className="flex items-center gap-4">
        <button
          onClick={onShowPlan}
          className="text-xs text-[rgba(255,255,255,0.5)] hover:text-[rgba(255,255,255,0.8)] transition-colors inline-flex items-center gap-1"
        >
          Show me the plan <ArrowRight className="w-3 h-3" />
        </button>
        <Link
          href="/dashboard/settings"
          className="text-xs text-[#DA4E24] hover:text-[#E8622C] transition-colors inline-flex items-center gap-1"
        >
          Upgrade to Max <ArrowRight className="w-3 h-3" />
        </Link>
      </div>
    </div>
  );
}

/** Wrapper: shows teaser first, expands to full plan on click */
function ExecutionPlanMessage({ content, onElaborate }: { content: string; onElaborate: () => void }) {
  const [expanded, setExpanded] = useState(false);

  if (!expanded) {
    return <ExecutionPlanTeaser onShowPlan={() => setExpanded(true)} />;
  }

  return <ExecutionPlanSteps content={content} onElaborate={onElaborate} />;
}

// ── Main component ──────────────────────────────────────────────────────────

export default function ChatInterface({
  conversationId,
  department,
  onConversationCreated,
  onAgentDispatched,
}: ChatInterfaceProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [loading, setLoading] = useState(false);
  const [lowBalance, setLowBalance] = useState(false);
  const [userPlan, setUserPlan] = useState<"free" | "max">("free");
  const [pendingTasks, setPendingTasks] = useState<Array<{ title: string; assignee: string; priority?: string }>>([]);
  // For free users: buffer the response while streaming to detect plan pattern
  const [bufferingPlan, setBufferingPlan] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  useEffect(() => {
    if (!conversationId) {
      setMessages([]);
      return;
    }

    async function loadMessages() {
      setLoading(true);
      const { data } = await supabase
        .from("messages")
        .select("*")
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: true });

      if (data) setMessages(data);
      setLoading(false);
    }

    loadMessages();
  }, [conversationId]);

  // Check credit balance on mount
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
          setLowBalance(data.balance > 0 && data.balance < 1);
        }
      } catch { /* ignore */ }
    }
    checkBalance();
  }, []);

  // Fetch user plan on mount to drive plan-conditional UI
  useEffect(() => {
    async function fetchProfile() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const { data: profile } = await supabase
        .from("profiles")
        .select("plan")
        .eq("id", session.user.id)
        .single();
      if (profile?.plan === "max") setUserPlan("max");
    }
    fetchProfile();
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
        // Handle credit errors as system messages
        if (response.status === 402) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsg.id
                ? { ...m, content: "", status: undefined }
                : m
            ).filter((m) => m.id !== assistantMsg.id)
          );
          const creditMsg: ChatMessage = {
            id: crypto.randomUUID(),
            role: "assistant",
            content: `__CREDIT_ERROR__${errorMsg}`,
            created_at: new Date().toISOString(),
          };
          setMessages((prev) => [...prev, creditMsg]);
          setStreaming(false);
          return;
        }
        // Handle daily limit for free users
        if (response.status === 429) {
          setMessages((prev) => prev.filter((m) => m.id !== assistantMsg.id));
          const limitMsg: ChatMessage = {
            id: crypto.randomUUID(),
            role: "assistant",
            content: `__DAILY_LIMIT__${errorMsg}`,
            created_at: new Date().toISOString(),
          };
          setMessages((prev) => [...prev, limitMsg]);
          setStreaming(false);
          return;
        }
        throw new Error(errorMsg);
      }

      const newConversationId = response.headers.get("X-Conversation-Id");
      if (newConversationId && !conversationId && onConversationCreated) {
        onConversationCreated(newConversationId);
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let fullContent = "";
      let dispatchDetected = false;

      // Free users: buffer response to detect plan pattern before rendering.
      // Shows a "thinking" indicator instead of streaming raw text.
      const shouldBuffer = userPlan === "free";
      if (shouldBuffer) setBufferingPlan(true);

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
                // Server sends dispatch proposal with extracted tasks
                if (parsed.dispatch) {
                  setPendingTasks(
                    (parsed.dispatch as Array<{ title: string; assignee: string; priority?: string }>).map((t) => ({
                      title: t.title,
                      assignee: t.assignee,
                      priority: t.priority,
                    }))
                  );
                }
                if (parsed.text) {
                  fullContent += parsed.text;
                  // Max users: stream normally. Free users: buffer silently.
                  if (!shouldBuffer) {
                    setMessages((prev) =>
                      prev.map((m) => m.id === assistantMsg.id ? { ...m, content: fullContent, status: undefined } : m)
                    );
                  }
                  // Real-time dispatch detection — show card immediately when AI says "briefed X"
                  if (!dispatchDetected) {
                    const briefedMatch = fullContent.match(/(?:briefed|assigned to)\s+([A-Z][a-zA-Z]+)/);
                    if (briefedMatch) {
                      dispatchDetected = true;
                      setPendingTasks([{ title: userMessage.slice(0, 120), assignee: briefedMatch[1] }]);
                    }
                  }
                }
                if (parsed.error) {
                  setMessages((prev) =>
                    prev.map((m) => m.id === assistantMsg.id ? { ...m, content: "Error: " + parsed.error, status: undefined } : m)
                  );
                }
              } catch { /* skip */ }
            }
          }
        }

        // Free users: reveal the buffered response all at once
        if (shouldBuffer) {
          setBufferingPlan(false);
          setMessages((prev) =>
            prev.map((m) => m.id === assistantMsg.id ? { ...m, content: fullContent, status: undefined } : m)
          );
        }

        // Dispatch detection now happens in real-time during streaming (above)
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

  function sendMessage(text: string) {
    setInput(text);
    setTimeout(() => {
      const form = document.querySelector("form");
      if (form) form.requestSubmit();
    }, 0);
  }

  function handleChipClick(text: string) {
    sendMessage(text);
  }

  async function handleCreateTask() {
    const tasks = pendingTasks;
    setPendingTasks([]);

    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token;

    for (const task of tasks) {
      const archetype = task.assignee.toLowerCase();
      try {
        await fetch("/api/mc/fire-agent", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            assignee: archetype,
            task: {
              title: task.title,
              assignee: task.assignee,
              priority: task.priority || "P1",
              description: `Task from chat`,
            },
          }),
        });
      } catch (err) {
        console.error("[create-task] Failed:", err);
      }
    }

    // Switch sidebar to dispatched agent
    if (onAgentDispatched && tasks.length > 0) {
      onAgentDispatched(tasks[0].assignee.toUpperCase());
    }
  }

  function handleDismissTask() {
    setPendingTasks([]);
    // Append a dismissal note so the AI continues the conversation
    const dismissMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: "assistant",
      content: "Got it. What else can I help you with?",
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, dismissMsg]);
  }

  const isEmpty = messages.length === 0 && !loading;

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Messages or Empty State */}
      <div className="flex-1 overflow-y-auto px-6 py-8">
        {isEmpty ? (
          <div className="flex flex-col items-center justify-center h-full gap-6">
            <Image src="/logo.png" alt="Ultron" width={28} height={28} />
            <div className="text-center">
              <h2 className="text-lg font-heading font-semibold text-white mb-1">Start a conversation with Ultron</h2>
              <p className="text-sm text-[rgba(255,255,255,0.35)]">Ask anything about sales, content, or automation</p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              {SUGGESTION_CHIPS.map((chip) => (
                <button
                  key={chip}
                  onClick={() => handleChipClick(chip)}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-full border border-[rgba(255,255,255,0.08)] text-sm text-[rgba(255,255,255,0.5)] hover:text-white hover:bg-[rgba(255,255,255,0.04)] hover:border-[rgba(255,255,255,0.15)] transition-all"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {chip}
                </button>
              ))}
            </div>
          </div>
        ) : (
        <div className="max-w-2xl mx-auto space-y-5">
          {messages.map((msg) => {
            const isCreditError = msg.content.startsWith("__CREDIT_ERROR__");
            const creditErrorText = isCreditError ? msg.content.replace("__CREDIT_ERROR__", "") : "";
            const isDailyLimit = msg.content.startsWith("__DAILY_LIMIT__");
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
                  <div className="px-4 py-2 rounded-lg bg-[rgba(255,255,255,0.06)]">
                    <span className="text-xs text-[rgba(255,255,255,0.7)]">
                      {dailyLimitText}{" · "}
                      <Link
                        href="/dashboard/settings"
                        className="text-white hover:underline transition-colors font-medium"
                      >
                        Upgrade to Max
                      </Link>
                    </span>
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
                      userPlan === "free" && isExecutionPlan(msg.content) ? (
                        <ExecutionPlanMessage
                          content={msg.content}
                          onElaborate={() => sendMessage("Can you elaborate on that execution plan in more detail?")}
                        />
                      ) : (
                      <div className="text-sm leading-relaxed text-[rgba(255,255,255,0.9)]">
                        <MarkdownContent content={msg.content} />
                      </div>
                      )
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
                    ) : bufferingPlan ? (
                      <span className="inline-flex items-center gap-2 text-[rgba(255,255,255,0.4)]">
                        <span className="w-3 h-3 border border-[rgba(255,255,255,0.2)] border-t-primary rounded-full animate-spin" />
                        <span className="text-xs">Mapping execution plan…</span>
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

      {/* Inline dispatch card — dark, minimal, matches free-user style */}
      {pendingTasks.length > 0 && (
        <div className="px-6">
          <div className="max-w-2xl mx-auto">
            <div className="px-4 py-3 rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)]">
              <div className="flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-[#DA4E24] shrink-0" />
                <p className="text-xs text-[rgba(255,255,255,0.6)]">
                  <span className="text-white font-medium">{pendingTasks[0].assignee}</span>
                  {": "}
                  {pendingTasks[0].title}
                </p>
              </div>
              <div className="flex gap-4 mt-2 ml-[22px]">
                {userPlan === "max" ? (
                  <>
                    <button
                      onClick={handleCreateTask}
                      className="text-xs text-[#DA4E24] hover:text-[#E8622C] transition-colors flex items-center gap-1"
                    >
                      Create Task <ArrowRight className="w-3 h-3" />
                    </button>
                    <button
                      onClick={handleDismissTask}
                      className="text-xs text-[rgba(255,255,255,0.35)] hover:text-white transition-colors"
                    >
                      Dismiss
                    </button>
                  </>
                ) : (
                  <>
                    <Link
                      href="/dashboard/settings"
                      onClick={() => setPendingTasks([])}
                      className="text-xs text-[#DA4E24] hover:text-[#E8622C] transition-colors flex items-center gap-1"
                    >
                      Upgrade to Max <ArrowRight className="w-3 h-3" />
                    </Link>
                    <button
                      onClick={() => setPendingTasks([])}
                      className="text-xs text-[rgba(255,255,255,0.35)] hover:text-white transition-colors"
                    >
                      Dismiss
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Input bar */}
      <div className="px-6 pb-6 pt-2">
        <div className="max-w-2xl mx-auto">
          {/* Low balance warning banner */}
          {lowBalance && (
            <div className="mb-2 flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#EF4444]">
              <AlertCircle className="w-3.5 h-3.5 text-white flex-shrink-0" />
              <span className="text-xs font-medium text-white">
                Credits running low.{" "}
                <Link href="/dashboard/settings" className="text-white underline hover:text-white/80">
                  Add more in Settings
                </Link>
              </span>
            </div>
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
                  disabled={streaming}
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
                    disabled={!input.trim()}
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
