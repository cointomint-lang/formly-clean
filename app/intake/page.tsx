"use client";

import { useEffect, useRef, useState } from "react";
import { Send, Heart } from "lucide-react";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

const GREETING =
  "Hi, I'm here to help you find the right senior care option. To start, who are we looking " +
  "for care for, and what's going on that's bringing you here today?";

export default function IntakePage() {
  const [messages, setMessages] = useState<ChatMessage[]>([{ role: "assistant", content: GREETING }]);
  const [input, setInput] = useState("");
  const [leadId, setLeadId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function sendMessage(e: React.FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || sending || submitted) return;

    setMessages((prev) => [...prev, { role: "user", content: text }]);
    setInput("");
    setSending(true);
    setError(null);

    try {
      const res = await fetch("/api/intake", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ leadId, message: text }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Something went wrong.");
      }

      const data = await res.json();
      setLeadId(data.leadId);
      setMessages((prev) => [...prev, { role: "assistant", content: data.reply }]);
      if (data.status === "submitted") setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <header className="border-b bg-white px-4 py-4">
        <div className="max-w-3xl mx-auto flex items-center gap-2">
          <Heart className="w-5 h-5 text-teal-600" />
          <span className="font-semibold text-gray-900">CareCompass Care Advisor</span>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 py-6 flex flex-col">
        <div className="flex-1 space-y-4 mb-4">
          {messages.map((m, i) => (
            <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm whitespace-pre-wrap ${
                  m.role === "user"
                    ? "bg-teal-600 text-white rounded-br-sm"
                    : "bg-white border text-gray-800 rounded-bl-sm"
                }`}
              >
                {m.content}
              </div>
            </div>
          ))}
          {sending && (
            <div className="flex justify-start">
              <div className="bg-white border text-gray-400 rounded-2xl rounded-bl-sm px-4 py-3 text-sm">
                Typing…
              </div>
            </div>
          )}
          {submitted && (
            <div className="bg-teal-50 border border-teal-200 text-teal-800 rounded-xl px-4 py-3 text-sm">
              Thanks — we&apos;ve got everything we need. A care advisor from a matching provider
              will be in touch soon.
            </div>
          )}
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-sm">
              {error}
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <form onSubmit={sendMessage} className="flex gap-2 sticky bottom-4">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={sending || submitted}
            placeholder={submitted ? "Conversation complete" : "Type your message…"}
            maxLength={2000}
            className="flex-1 rounded-xl border border-gray-300 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-gray-100"
          />
          <button
            type="submit"
            disabled={sending || submitted || !input.trim()}
            className="rounded-xl bg-teal-600 text-white px-4 py-3 hover:bg-teal-700 disabled:opacity-50"
            aria-label="Send"
          >
            <Send className="w-5 h-5" />
          </button>
        </form>
        <p className="mt-3 text-xs text-gray-400 text-center">
          By continuing, you agree to our{" "}
          <a href="/privacy" className="underline">
            Privacy Policy
          </a>{" "}
          and{" "}
          <a href="/terms" className="underline">
            Terms of Service
          </a>
          .
        </p>
      </main>
    </div>
  );
}
