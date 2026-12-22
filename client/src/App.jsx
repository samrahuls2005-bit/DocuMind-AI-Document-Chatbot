
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Bot,
  FileText,
  Send,
  Sparkles,
  UploadCloud,
  User,
  Trash2,
  Plus,
  CheckCircle2,
  X,
  MessageSquare,
  Clock3,
  FileUp,
  BookOpen,
  LoaderCircle,
  Database,
  ShieldCheck,
  RefreshCw,
  Wifi,
  WifiOff,
} from "lucide-react";

import "./style.css";

const API = "https://documind-ai-document-chatbot.onrender.com/api";

const MESSAGES_KEY = "documind-chat-history-v3";
const HISTORY_KEY = "documind-chat-history-list-v3";
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const REQUEST_TIMEOUT = 120000;

const START_MESSAGE = {
  id: "welcome",
  role: "assistant",
  content:
    "Welcome to **DocuMind**! Upload a PDF and I'll help you understand it, find information and answer your questions using the document.",
  time: new Date().toISOString(),
  sources: [],
};

const SUGGESTIONS = [
  "Summarise this document",
  "What are the key points?",
  "Explain the important details",
  "What are the main findings?",
];

function createId() {
  return crypto.randomUUID?.() ||
    `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function makeMessage(role, content, sources = []) {
  return {
    id: createId(),
    role,
    content,
    sources,
    time: new Date().toISOString(),
  };
}

function readStorage(key, fallback) {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || "null");
    return saved ?? fallback;
  } catch {
    return fallback;
  }
}

function formatTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatSize(bytes) {
  if (!bytes) return "0 KB";
  return `${(bytes / 1024).toFixed(1)} KB`;
}

async function fetchWithTimeout(url, options = {}, timeout = REQUEST_TIMEOUT) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);

  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

async function readResponse(response) {
  let data;

  try {
    data = await response.json();
  } catch {
    throw new Error("The server returned an invalid response.");
  }

  if (!response.ok) {
    throw new Error(
      data.error ||
      data.message ||
      `Request failed (${response.status}).`
    );
  }

  return data;
}

export default function App() {
  const picker = useRef(null);
  const chatEnd = useRef(null);
  const activeRequest = useRef(null);

  const [file, setFile] = useState(null);
  const [documentInfo, setDocumentInfo] = useState(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [question, setQuestion] = useState("");
  const [notice, setNotice] = useState(null);
  const [health, setHealth] = useState("checking");
  const [healthDetails, setHealthDetails] = useState(null);
  const [expandedSource, setExpandedSource] = useState(null);
  const [lastFailedQuestion, setLastFailedQuestion] = useState("");

  const [messages, setMessages] = useState(() =>
    readStorage(MESSAGES_KEY, [START_MESSAGE])
  );

  const [history, setHistory] = useState(() =>
    readStorage(HISTORY_KEY, [])
  );

  // Persist current conversation.
  useEffect(() => {
    try {
      localStorage.setItem(
        MESSAGES_KEY,
        JSON.stringify(messages.slice(-80))
      );
    } catch (error) {
      console.warn("Could not save messages:", error);
    }
  }, [messages]);

  // Persist recent conversations.
  useEffect(() => {
    try {
      localStorage.setItem(
        HISTORY_KEY,
        JSON.stringify(history.slice(0, 20))
      );
    } catch (error) {
      console.warn("Could not save history:", error);
    }
  }, [history]);

  // Backend connection check.
  useEffect(() => {
    let mounted = true;

    async function checkHealth() {
      try {
        const response = await fetchWithTimeout(
          `${API}/health`,
          {},
          8000
        );

        const data = await readResponse(response);

        if (mounted) {
          setHealth("online");
          setHealthDetails(data);
        }
      } catch {
        if (mounted) {
          setHealth("offline");
          setHealthDetails(null);
        }
      }
    }

    checkHealth();
    const interval = setInterval(checkHealth, 20000);

    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, []);

  // Scroll to the newest message.
  useEffect(() => {
    chatEnd.current?.scrollIntoView({
      behavior: "smooth",
      block: "end",
    });
  }, [messages, busy]);

  function saveConversation(conversationMessages) {
    if (!conversationMessages?.some((item) => item.role === "user")) {
      return;
    }

    const firstQuestion = conversationMessages.find(
      (item) => item.role === "user"
    );

    const conversation = {
      id: createId(),
      title:
        firstQuestion?.content?.slice(0, 48) ||
        "New conversation",
      updatedAt: new Date().toISOString(),
      messages: conversationMessages,
    };

    setHistory((previous) => {
      const withoutDuplicate = previous.filter(
        (item) => item.id !== conversation.id
      );

      return [conversation, ...withoutDuplicate].slice(0, 20);
    });
  }

  function startNewConversation() {
    if (busy || uploading) return;

    saveConversation(messages);

    setFile(null);
    setDocumentInfo(null);
    setReady(false);
    setQuestion("");
    setNotice(null);
    setExpandedSource(null);
    setLastFailedQuestion("");
    setMessages([START_MESSAGE]);
  }

  function openConversation(item) {
    if (busy || uploading) return;

    saveConversation(messages);

    setMessages(item.messages || [START_MESSAGE]);
    setFile(null);
    setDocumentInfo(null);
    setReady(false);
    setQuestion("");
    setExpandedSource(null);
    setLastFailedQuestion("");

    setNotice({
      type: "bad",
      text:
        "Previous conversation restored. Upload its PDF again before asking new document questions.",
    });
  }

  function clearChat() {
    if (busy) return;

    setMessages([START_MESSAGE]);
    setExpandedSource(null);
    setLastFailedQuestion("");
    setNotice(null);
  }

  async function upload(selected) {
    if (!selected || uploading || busy) return;

    const isPdf =
      selected.type === "application/pdf" ||
      selected.name.toLowerCase().endsWith(".pdf");

    if (!isPdf) {
      setNotice({
        type: "bad",
        text: "Please select a valid PDF file.",
      });
      return;
    }

    if (selected.size > MAX_FILE_SIZE) {
      setNotice({
        type: "bad",
        text: "File is too large. Maximum file size is 10 MB.",
      });
      return;
    }

    if (selected.size === 0) {
      setNotice({
        type: "bad",
        text: "The selected PDF is empty.",
      });
      return;
    }

    setUploading(true);
    setReady(false);
    setNotice({
      type: "good",
      text: "Uploading PDF and preparing document search...",
    });

    const formData = new FormData();
    formData.append("document", selected);

    try {
      const response = await fetchWithTimeout(
        `${API}/upload`,
        {
          method: "POST",
          body: formData,
        },
        REQUEST_TIMEOUT
      );

      const data = await readResponse(response);

      setFile(selected);
      setDocumentInfo(data);
      setReady(true);
      setExpandedSource(null);
      setLastFailedQuestion("");

      setMessages((previous) => [
        ...previous,
        makeMessage(
          "assistant",
          `**${data.fileName || selected.name}** has been uploaded and indexed successfully.

- Pages: ${data.pages ?? "Not available"}
- Text characters: ${
            typeof data.characters === "number"
              ? data.characters.toLocaleString()
              : "Not available"
          }
- Searchable chunks: ${data.chunks ?? "Not available"}

You can now ask questions about this document.`
        ),
      ]);

      setNotice({
        type: "good",
        text: "Document indexed successfully. You can start asking questions!",
      });
    } catch (error) {
      setReady(false);

      const message =
        error.name === "AbortError"
          ? "Upload took too long. Please try again."
          : error.message || "Could not upload the PDF.";

      setNotice({
        type: "bad",
        text: message,
      });
    } finally {
      setUploading(false);

      if (picker.current) {
        picker.current.value = "";
      }
    }
  }

  async function ask(event, suggestedQuestion) {
    event?.preventDefault();

    const currentQuestion = (
      suggestedQuestion ?? question
    ).trim();

    if (!currentQuestion || busy) return;

    if (!ready) {
      setNotice({
        type: "bad",
        text: "Upload a PDF document before asking questions.",
      });
      return;
    }

    const previousMessages = messages;

    setMessages((previous) => [
      ...previous,
      makeMessage("user", currentQuestion),
    ]);

    setQuestion("");
    setBusy(true);
    setNotice(null);
    setLastFailedQuestion("");

    try {
      // Send only recent conversation context.
      const conversationHistory = previousMessages
        .filter((item) =>
          ["user", "assistant"].includes(item.role)
        )
        .slice(-6)
        .map((item) => ({
          role: item.role,
          content: item.content.slice(0, 3000),
        }));

      const response = await fetchWithTimeout(
        `${API}/ask`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            question: currentQuestion,
            history: conversationHistory,
          }),
        }
      );

      const data = await readResponse(response);

      if (!data.answer) {
        throw new Error("The AI returned an empty answer.");
      }

      setMessages((previous) => [
        ...previous,
        makeMessage(
          "assistant",
          data.answer,
          Array.isArray(data.sources) ? data.sources : []
        ),
      ]);
    } catch (error) {
      const message =
        error.name === "AbortError"
          ? "The AI request timed out. Please try again."
          : error.message || "Unable to generate an answer.";

      setLastFailedQuestion(currentQuestion);

      setMessages((previous) => [
        ...previous,
        makeMessage(
          "assistant",
          `I couldn't complete that request.

**Error:** ${message}

You can retry your question using the retry button below.`
        ),
      ]);
    } finally {
      setBusy(false);
    }
  }

  function retryLastQuestion() {
    if (!lastFailedQuestion || busy || !ready) return;

    // Remove the failed response and retry the original question.
    setMessages((previous) => previous.slice(0, -1));
    ask(null, lastFailedQuestion);
  }

  function handleDrop(event) {
    event.preventDefault();
    setDragging(false);
    upload(event.dataTransfer.files?.[0]);
  }

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            <BookOpen size={19} />
          </div>
          <span>DocuMind</span>
        </div>

        <div className="side-caption">WORKSPACE</div>

        <button
          className="new-button"
          onClick={startNewConversation}
          disabled={busy || uploading}
        >
          <Plus size={16} />
          <span>New conversation</span>
        </button>

        <div className="sidebar-document">
          <div className="side-caption">CURRENT DOCUMENT</div>

          {documentInfo ? (
            <div className="side-file">
              <FileText size={19} />
              <div>
                <b title={documentInfo.fileName}>
                  {documentInfo.fileName}
                </b>
                <small>
                  {documentInfo.pages} pages · {documentInfo.chunks} chunks
                </small>
              </div>
              <CheckCircle2 className="side-check" size={16} />
            </div>
          ) : (
            <div className="side-empty">
              <FileUp size={17} />
              <span>No document uploaded</span>
            </div>
          )}
        </div>

        <div className="history-section">
          <div className="side-caption">RECENT CHATS</div>

          {history.length ? (
            history.slice(0, 8).map((item) => (
              <button
                className="history-item"
                key={item.id}
                onClick={() => openConversation(item)}
                title={item.title}
                disabled={busy || uploading}
              >
                <MessageSquare size={14} />
                <span>{item.title}</span>
              </button>
            ))
          ) : (
            <div className="history-empty">
              Your conversations will appear here.
            </div>
          )}
        </div>

        <div className="side-foot">
          <div>
            <span
              className={`online ${
                health === "offline" ? "offline" : ""
              }`}
            />
            {health === "online"
              ? "Backend connected"
              : health === "offline"
                ? "Backend offline"
                : "Checking connection"}
          </div>

          <p>AI-powered document intelligence.</p>

          <div className="sidebar-version">
            DOCUMIND · VERSION 3.0
          </div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="breadcrumb">
            <span>Workspace</span>
            <span className="breadcrumb-divider">/</span>
            <strong>Document assistant</strong>
          </div>

          <div className="ai-status">
            {health === "offline" ? (
              <WifiOff size={13} />
            ) : (
              <Wifi size={13} />
            )}

            <i className={health === "offline" ? "status-offline" : ""} />

            {health === "online"
              ? "AI system ready"
              : health === "offline"
                ? "Connection unavailable"
                : "Connecting..."}
          </div>
        </header>

        <div className="content">
          <section className="intro">
            <div className="eyebrow">
              <Sparkles size={13} />
              INTELLIGENT DOCUMENT ASSISTANT
            </div>

            <h1>
              Understand your documents.
              <br />
              <span>Ask anything.</span>
            </h1>

            <p>
              Upload your PDF and let AI find information,
              explain complex details and answer your questions.
            </p>
          </section>

          <div
            className={`upload ${ready ? "ready" : ""} ${
              dragging ? "dragging" : ""
            } ${uploading ? "uploading" : ""}`}
            onDragOver={(event) => {
              event.preventDefault();
              if (!uploading) setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            onClick={() => {
              if (!uploading) picker.current?.click();
            }}
            role="button"
            tabIndex={0}
            onKeyDown={(event) => {
              if (
                event.key === "Enter" ||
                event.key === " "
              ) {
                event.preventDefault();
                if (!uploading) picker.current?.click();
              }
            }}
          >
            <input
              ref={picker}
              type="file"
              accept=".pdf,application/pdf"
              hidden
              onChange={(event) =>
                upload(event.target.files?.[0])
              }
            />

            <div className="upload-icon">
              {uploading ? (
                <LoaderCircle className="spin" size={22} />
              ) : ready ? (
                <CheckCircle2 size={22} />
              ) : (
                <UploadCloud size={22} />
              )}
            </div>

            <div className="upload-text">
              <b>
                {uploading
                  ? "Processing your document..."
                  : ready
                    ? documentInfo.fileName
                    : "Drop your PDF here or browse"}
              </b>

              <small>
                {uploading
                  ? "Extracting text and creating searchable chunks"
                  : ready
                    ? `${formatSize(file?.size)} · Document indexed`
                    : "PDF files only · Maximum size 10 MB"}
              </small>
            </div>

            <button
              className="browse"
              type="button"
              disabled={uploading || busy}
              onClick={(event) => {
                event.stopPropagation();
                picker.current?.click();
              }}
            >
              {uploading
                ? "Processing"
                : ready
                  ? "Replace PDF"
                  : "Browse files"}
            </button>
          </div>

          {notice && (
            <div className={`notice ${notice.type}`}>
              {notice.type === "good" ? (
                <CheckCircle2 size={15} />
              ) : (
                <X size={15} />
              )}
              {notice.text}
            </div>
          )}

          {documentInfo && (
            <div className="document-details">
              <div className="detail-item">
                <FileText size={17} />
                <div>
                  <small>PAGES</small>
                  <b>{documentInfo.pages}</b>
                </div>
              </div>

              <div className="detail-item">
                <Database size={17} />
                <div>
                  <small>SEARCHABLE CHUNKS</small>
                  <b>{documentInfo.chunks}</b>
                </div>
              </div>

              <div className="detail-item">
                <ShieldCheck size={17} />
                <div>
                  <small>VECTOR DATABASE</small>
                  <b>{documentInfo.vectorDatabase || "Pinecone"}</b>
                </div>
              </div>
            </div>
          )}

          <div className="chat-head">
            <div>
              <b>Conversation</b>
              <small>
                Ask questions about your uploaded document
              </small>
            </div>

            <button
              className="clear"
              onClick={clearChat}
              disabled={busy}
            >
              <Trash2 size={13} />
              Clear chat
            </button>
          </div>

          <div className="chat">
            {messages.map((message) => (
              <div
                className={`message ${message.role}`}
                key={message.id}
              >
                <div className="avatar">
                  {message.role === "assistant" ? (
                    <Bot size={17} />
                  ) : (
                    <User size={16} />
                  )}
                </div>

                <div className="message-body">
                  <div className="message-meta">
                    <small>
                      {message.role === "assistant"
                        ? "DocuMind AI"
                        : "You"}
                    </small>

                    <span>
                      <Clock3 size={10} />
                      {formatTime(message.time)}
                    </span>
                  </div>

                  <div className="message-content">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {message.content}
                    </ReactMarkdown>
                  </div>

                  {message.sources?.length > 0 && (
                    <div className="source-panel">
                      <div className="source-title">
                        <BookOpen size={13} />
                        Sources used ({message.sources.length})
                      </div>

                      {message.sources.map((source, index) => {
                        const sourceId = `${message.id}-${index}`;

                        return (
                          <div className="source-item" key={sourceId}>
                            <button
                              onClick={() =>
                                setExpandedSource(
                                  expandedSource === sourceId
                                    ? null
                                    : sourceId
                                )
                              }
                            >
                              <FileText size={13} />

                              <span>
                                {source.fileName || "Uploaded document"}
                                {" · Chunk "}
                                {source.chunkIndex ?? index + 1}
                              </span>

                              <span>
                                {expandedSource === sourceId ? "−" : "+"}
                              </span>
                            </button>

                            {expandedSource === sourceId && (
                              <p>
                                {source.preview ||
                                  "Source preview is not available."}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            ))}

            {busy && (
              <div className="message assistant">
                <div className="avatar">
                  <Bot size={17} />
                </div>

                <div className="message-body">
                  <div className="message-meta">
                    <small>DocuMind AI</small>
                  </div>

                  <div className="typing-indicator">
                    <i />
                    <i />
                    <i />
                    <span>
                      Searching your document and generating an answer...
                    </span>
                  </div>
                </div>
              </div>
            )}

            {lastFailedQuestion && !busy && (
              <button
                className="retry-button"
                onClick={retryLastQuestion}
                disabled={!ready}
              >
                <RefreshCw size={13} />
                Retry last question
              </button>
            )}

            <div ref={chatEnd} />
          </div>

          {ready && !busy && (
            <div className="suggestions">
              <div className="suggestion-heading">
                TRY ASKING
              </div>

              <div className="suggestion-list">
                {SUGGESTIONS.map((item) => (
                  <button
                    className="suggestion-chip"
                    key={item}
                    onClick={() => ask(null, item)}
                  >
                    <Sparkles size={12} />
                    {item}
                  </button>
                ))}
              </div>
            </div>
          )}

          <form className="ask" onSubmit={ask}>
            <input
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder={
                ready
                  ? "Ask anything about your document..."
                  : "Upload a PDF to start asking questions..."
              }
              disabled={!ready || busy}
            />

            <button
              type="submit"
              disabled={!ready || busy || !question.trim()}
            >
              {busy ? (
                <LoaderCircle size={17} className="spin" />
              ) : (
                <Send size={17} />
              )}
            </button>
          </form>

          <div className="disclaimer">
            <ShieldCheck size={12} />
            AI-generated responses may need verification.
            Answers are grounded in retrieved document content.
          </div>
        </div>
      </main>
    </div>
  );
}
