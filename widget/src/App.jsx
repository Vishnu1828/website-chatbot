import { useState, useRef, useEffect } from "react";

// Parse the SSE stream from POST /api/chat (fetch, not EventSource, since we POST).
async function streamChat(apiBase, siteId, history, message, onDelta) {
  const res = await fetch(`${apiBase}/api/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ siteId, history, message }),
  });
  if (!res.ok || !res.body) throw new Error(`chat failed: ${res.status}`);

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split("\n\n");
    buffer = events.pop() || ""; // keep incomplete trailing chunk
    for (const evt of events) {
      const line = evt.split("\n").find((l) => l.startsWith("data:"));
      if (!line) continue;
      const data = JSON.parse(line.slice(5).trim());
      if (data.type === "delta") onDelta(data.text);
      else if (data.type === "error") throw new Error(data.error);
    }
  }
}

export default function App({ apiBase, siteId, greeting, title }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([{ role: "assistant", content: greeting }]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const scrollRef = useRef(null);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, open]);

  async function send() {
    const text = input.trim();
    if (!text || busy) return;
    setInput("");
    setBusy(true);

    // History sent to the API = everything before this new message.
    const history = messages.map((m) => ({ role: m.role, content: m.content }));
    setMessages((m) => [...m, { role: "user", content: text }, { role: "assistant", content: "" }]);

    try {
      await streamChat(apiBase, siteId, history, text, (delta) => {
        setMessages((m) => {
          const copy = m.slice();
          copy[copy.length - 1] = {
            role: "assistant",
            content: copy[copy.length - 1].content + delta,
          };
          return copy;
        });
      });
    } catch (e) {
      setMessages((m) => {
        const copy = m.slice();
        copy[copy.length - 1] = {
          role: "assistant",
          content: "Sorry — I hit a problem. Please try again.",
        };
        return copy;
      });
    } finally {
      setBusy(false);
    }
  }

  function onKey(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  }

  const lastIsEmptyBot =
    busy && messages.length && messages[messages.length - 1].role === "assistant" &&
    messages[messages.length - 1].content === "";

  if (!open) {
    return (
      <button className="launcher" aria-label="Open chat" onClick={() => setOpen(true)}>
        💬
      </button>
    );
  }

  return (
    <div className="panel" role="dialog" aria-label={title}>
      <div className="header">
        <span>{title}</span>
        <button className="close" aria-label="Close chat" onClick={() => setOpen(false)}>
          ×
        </button>
      </div>

      <div className="messages" ref={scrollRef}>
        {messages.map((m, i) => {
          const isEmptyBot = m.role === "assistant" && m.content === "";
          if (isEmptyBot && i === messages.length - 1 && lastIsEmptyBot) {
            return (
              <div key={i} className="msg bot typing">
                <div className="bubble">
                  <span className="dot">●</span>
                  <span className="dot">●</span>
                  <span className="dot">●</span>
                </div>
              </div>
            );
          }
          if (isEmptyBot) return null;
          return (
            <div key={i} className={`msg ${m.role === "user" ? "user" : "bot"}`}>
              <div className="bubble">{m.content}</div>
            </div>
          );
        })}
      </div>

      <div className="composer">
        <input
          value={input}
          placeholder="Ask a question..."
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={onKey}
          disabled={busy}
        />
        <button onClick={send} disabled={busy || !input.trim()}>
          Send
        </button>
      </div>
    </div>
  );
}
