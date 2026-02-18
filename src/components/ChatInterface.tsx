"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { Department } from "@/lib/skills";
import { StopCircle, ChevronDown, Globe } from "lucide-react";

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  created_at: string;
};

type ChatInterfaceProps = {
  conversationId: string | null;
  department: Department;
  onConversationCreated?: (id: string) => void;
  onDepartmentChange?: (department: Department) => void;
};

/* --- Demo messages shown before any real conversation --- */
const DEMO_MESSAGES: ChatMessage[] = [
  {
    id: "demo-1",
    role: "user",
    content: "Create CRM contacts from my last 50 emails",
    created_at: new Date().toISOString(),
  },
  {
    id: "demo-2",
    role: "assistant",
    content:
      "I'll scan your connected inbox and extract new contacts. Here's what I found:\n\n**12 new contacts identified**\n\n• Sarah Chen — VP of Marketing, Acme Corp\n• Marcus Rivera — CTO, Bloom Health\n• Priya Patel — Head of Partnerships, NovaTech\n• James O'Brien — Director of Sales, Meridian Labs\n• Aisha Johnson — CEO, Kite Dynamics\n• Thomas Weber — Engineering Lead, Stratos AI\n• Diana Flores — CMO, Vantage Media\n• Raj Gupta — Product Manager, Helios Cloud\n• Elena Kowalski — BD Manager, Pulse Analytics\n• Nathan Park — COO, Summit Robotics\n• Lisa Chang — VP Engineering, Orbit Systems\n• Omar Hassan — Growth Lead, Nexus Finance\n\nAll contacts have been enriched with LinkedIn data, company size, and estimated revenue. Want me to score them and add them to your pipeline?",
    created_at: new Date().toISOString(),
  },
  {
    id: "demo-3",
    role: "user",
    content: "Yes, score them and flag anyone above 80",
    created_at: new Date().toISOString(),
  },
  {
    id: "demo-4",
    role: "assistant",
    content:
      "Done. Here are your high-priority leads (score 80+):\n\n🔥 **Sarah Chen** — 94/100\nVP Marketing at Acme Corp (Series C, 200+ employees). Opened 3 of your emails. Strong ICP match.\n\n🔥 **Marcus Rivera** — 91/100\nCTO at Bloom Health (Series B, 85 employees). Engaged with your LinkedIn content twice this week.\n\n🔥 **Aisha Johnson** — 87/100\nCEO at Kite Dynamics (Seed, 30 employees). Replied to your cold email last month.\n\n🔥 **Diana Flores** — 83/100\nCMO at Vantage Media (Series A, 60 employees). Downloaded your whitepaper.\n\nAll 12 contacts are now in your CRM. These 4 have been flagged as hot leads. Want me to draft personalized outreach sequences for them?",
    created_at: new Date().toISOString(),
  },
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
  const [showDemo, setShowDemo] = useState(true);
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
      setShowDemo(true);
      return;
    }

    setShowDemo(false);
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

    if (showDemo) setShowDemo(false);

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

      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: userMessage, department, conversationId }),
        signal: abortControllerRef.current.signal,
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        if (errorData.upsell) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsg.id
                ? { ...m, content: errorData.error + "\n\n[Go to Settings to upgrade →](/dashboard/settings)" }
                : m
            )
          );
          setStreaming(false);
          return;
        }
        throw new Error(errorData.error || "Failed to send message");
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
                if (parsed.text) {
                  fullContent += parsed.text;
                  setMessages((prev) =>
                    prev.map((m) => m.id === assistantMsg.id ? { ...m, content: fullContent } : m)
                  );
                }
                if (parsed.error) {
                  setMessages((prev) =>
                    prev.map((m) => m.id === assistantMsg.id ? { ...m, content: "Error: " + parsed.error } : m)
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

  const displayMessages = showDemo && messages.length === 0 ? DEMO_MESSAGES : messages;

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-6 py-8">
        <div className="max-w-2xl mx-auto space-y-6">
          {displayMessages.map((msg) => (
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

              {/* Message bubble — outline only */}
              <div className={cn(
                "message-bubble max-w-[85%]",
                msg.role === "user" ? "order-first" : ""
              )}>
                <div className="text-sm whitespace-pre-wrap break-words leading-relaxed text-white">
                  {msg.content || (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 bg-primary rounded-full animate-pulse" />
                      <span className="w-1.5 h-1.5 bg-primary rounded-full animate-pulse [animation-delay:150ms]" />
                      <span className="w-1.5 h-1.5 bg-primary rounded-full animate-pulse [animation-delay:300ms]" />
                    </span>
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
          ))}
          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Input bar */}
      <div className="px-6 pb-6 pt-2">
        <div className="max-w-2xl mx-auto">
          {/* Input container */}
          <div className="border border-[rgba(255,255,255,0.08)] rounded-2xl overflow-hidden">
            {/* Top row: model selector + globe */}
            <div className="flex items-center gap-2 px-4 pt-3 pb-1">
              <button className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[rgba(255,255,255,0.08)] text-xs text-[rgba(255,255,255,0.5)] hover:border-[rgba(255,255,255,0.15)] transition-all">
                <div className="ai-star-xs" style={{ width: 10, height: 10 }} />
                <span>Opus 4.6</span>
                <ChevronDown className="w-3 h-3" />
              </button>
              <button className="p-1.5 rounded-full text-[rgba(255,255,255,0.3)] hover:text-[rgba(255,255,255,0.6)] transition-colors">
                <Globe className="w-4 h-4" />
              </button>
            </div>

            {/* Text input */}
            <form onSubmit={handleSubmit}>
              <div className="px-4 py-2">
                <textarea
                  ref={textareaRef}
                  value={input}
                  onChange={(e) => { setInput(e.target.value); autoResizeTextarea(); }}
                  onKeyDown={handleKeyDown}
                  placeholder="Create CRM contact from emails"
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
