"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { Department } from "@/lib/skills";
import { StopCircle, Sparkles, AlertCircle } from "lucide-react";
import Link from "next/link";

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
};

const SUGGESTION_CHIPS = [
  "Find me leads in SaaS",
  "Write a LinkedIn post about AI automation",
  "Deploy an SDR agent",
];

export default function ChatInterface({
  conversationId,
  department,
  onConversationCreated,
  onDepartmentChange,
}: ChatInterfaceProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [loading, setLoading] = useState(false);
  const [lowBalance, setLowBalance] = useState(false);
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
        throw new Error(errorMsg);
      }

      const newConversationId = response.headers.get("X-Conversation-Id");
      if (newConversationId && !conversationId && onConversationCreated) {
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
            <div className="ai-star" />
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
        <div className="max-w-2xl mx-auto space-y-6">
          {messages.map((msg) => {
            const isCreditError = msg.content.startsWith("__CREDIT_ERROR__");
            const creditErrorText = isCreditError ? msg.content.replace("__CREDIT_ERROR__", "") : "";

            if (isCreditError) {
              return (
                <div key={msg.id} className="flex justify-center">
                  <div className="flex items-start gap-3 p-4 rounded-xl bg-[rgba(255,159,10,0.08)] border border-[rgba(255,159,10,0.2)] max-w-[90%]">
                    <AlertCircle className="w-5 h-5 text-[#FF9F0A] flex-shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm text-white">{creditErrorText}</p>
                      <Link
                        href="/dashboard/settings"
                        className="text-sm text-[#FF9F0A] hover:text-[#FFB340] transition-colors mt-1 inline-block font-medium"
                      >
                        Add Credits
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
                {/* AI star avatar */}
                {msg.role === "assistant" && (
                  <div className="flex-shrink-0 mt-2">
                    <div className="ai-star-sm" />
                  </div>
                )}

                {/* Message bubble */}
                <div className={cn(
                  "message-bubble max-w-[85%]",
                  msg.role === "user" ? "order-first" : ""
                )}>
                  <div className="text-sm whitespace-pre-wrap break-words leading-relaxed text-white">
                    {msg.content || (
                      msg.status ? (
                        <span className="inline-flex items-center gap-2 text-[rgba(255,255,255,0.5)]">
                          <span className="w-3 h-3 border border-primary border-t-transparent rounded-full animate-spin" />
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
                </div>

                {/* User avatar */}
                {msg.role === "user" && (
                  <div className="w-8 h-8 rounded-full overflow-hidden flex-shrink-0 mt-2 border border-[rgba(255,255,255,0.1)]">
                    <div className="w-full h-full bg-gradient-to-br from-[#DA4E24] to-[#0098F3] flex items-center justify-center">
                      <span className="text-xs font-bold text-white">U</span>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          <div ref={messagesEndRef} />
        </div>
        )}
      </div>

      {/* Input bar */}
      <div className="px-6 pb-6 pt-2">
        <div className="max-w-2xl mx-auto">
          {/* Low balance warning banner */}
          {lowBalance && (
            <div className="mb-2 flex items-center gap-2 px-4 py-2 rounded-xl bg-[rgba(255,159,10,0.06)] border border-[rgba(255,159,10,0.15)]">
              <AlertCircle className="w-3.5 h-3.5 text-[#FF9F0A] flex-shrink-0" />
              <span className="text-xs text-[rgba(255,255,255,0.5)]">
                Credits running low.{" "}
                <Link href="/dashboard/settings" className="text-[#FF9F0A] hover:underline">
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

              {/* Bottom row: department pills + send */}
              <div className="flex items-center justify-between px-4 pb-3 pt-1">
                <div className="flex items-center gap-2">
                  {(["sales", "creates", "builds"] as Department[]).map((dept) => (
                    <button
                      key={dept}
                      type="button"
                      onClick={() => onDepartmentChange?.(dept)}
                      className={cn(
                        "px-3.5 py-1.5 rounded-full text-xs font-medium transition-all duration-200",
                        department === dept
                          ? "bg-[rgba(255,255,255,0.08)] text-white border border-[rgba(255,255,255,0.12)]"
                          : "text-[rgba(255,255,255,0.35)] hover:text-[rgba(255,255,255,0.6)] border border-transparent"
                      )}
                    >
                      {dept.charAt(0).toUpperCase() + dept.slice(1)}
                    </button>
                  ))}
                </div>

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
                    <div
                      className="ai-star-xs"
                      style={{
                        width: 14,
                        height: 14,
                        background: input.trim()
                          ? "linear-gradient(180deg, #fff 0%, rgba(255,255,255,0.6) 100%)"
                          : "linear-gradient(180deg, rgba(255,255,255,0.2) 0%, rgba(255,255,255,0.08) 100%)",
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
