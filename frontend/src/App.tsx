import type { FormEvent } from "react";

import { checkBackendHealth } from "./services/api";
import FileUploader from "./components/documents/FileUploader";
import DocumentLibrary from "./components/documents/DocumentLibrary";

import "./styles/global.css";
import { useState } from "react";
import { useCallback, useEffect, useMemo } from "react";

type ConnectionState = "checking" | "connected" | "disconnected";
type ActiveView = "chat" | "documents" | "analytics";

interface SourceCitation {
  filename: string;
  page_number: number;
  similarity_score: number;
}

interface ChatResponse {
  question: string;
  answer: string;
  sources: SourceCitation[];
  total_results: number;
  related_questions: string[];
}

interface Message {
  id: number;
  question: string;
  answer: string;
  sources: SourceCitation[];
  related_questions: string[];
}

interface Conversation {
  id: number;
  title: string;
  messages: Message[];
}

interface PinVerificationResponse {
  success: boolean;
  access_token: string;
  token_type: string;
  expires_in: number;
  message: string;
}

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";

const SUGGESTED_QUESTIONS = [
  "Where is Northstar Analytics headquartered?",
  "What is the maximum PDF upload size?",
  "What are the customer support hours?",
];

export default function App() {
  const [connection, setConnection] =
    useState<ConnectionState>("checking");

  // Restore the user only if a session token exists.
  const [userName, setUserName] = useState(() => {
    const token = sessionStorage.getItem("rag_access_token");

    return token
      ? sessionStorage.getItem("rag_user_name") || ""
      : "";
  });

  // Authentication state
  const [nameInput, setNameInput] = useState("");
  const [pendingName, setPendingName] = useState("");
  const [pinInput, setPinInput] = useState("");
  const [showPinStep, setShowPinStep] = useState(false);
  const [authError, setAuthError] = useState("");
  const [authenticating, setAuthenticating] = useState(false);

  const [activeView, setActiveView] = useState<ActiveView>("chat");
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] =
    useState<number | null>(null);

  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [regeneratingId, setRegeneratingId] = useState<number | null>(null);
  const [error, setError] = useState("");

  const [searchTerm, setSearchTerm] = useState("");
  const [copiedMessageId, setCopiedMessageId] = useState<number | null>(null);

  // --------------------------------------------------
  // Current conversation
  // --------------------------------------------------

  const activeConversation = useMemo(
    () =>
      conversations.find(
        (conversation) => conversation.id === activeConversationId
      ) ?? null,
    [conversations, activeConversationId]
  );

  const messages = activeConversation?.messages ?? [];

  const filteredConversations = conversations.filter((conversation) =>
    conversation.title.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // --------------------------------------------------
  // Backend health check
  // --------------------------------------------------

  useEffect(() => {
    let active = true;

    checkBackendHealth()
      .then(() => {
        if (active) setConnection("connected");
      })
      .catch(() => {
        if (active) setConnection("disconnected");
      });

    return () => {
      active = false;
    };
  }, []);

  // --------------------------------------------------
  // Step 1: Collect user's name
  // --------------------------------------------------

  const handleStartChat = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const trimmedName = nameInput.trim();

    if (!trimmedName) return;

    setPendingName(trimmedName);
    setNameInput("");
    setAuthError("");
    setShowPinStep(true);
  };

  // --------------------------------------------------
  // Step 2: Verify shared PIN with backend
  // --------------------------------------------------

  const handleVerifyPin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const trimmedPin = pinInput.trim();

    if (!trimmedPin || authenticating) return;

    setAuthenticating(true);
    setAuthError("");

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/v1/auth/verify-pin`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            pin: trimmedPin,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Incorrect access PIN.");
      }

      const result = data as PinVerificationResponse;

      if (!result.success || !result.access_token) {
        throw new Error("Authentication failed. Please try again.");
      }

      // Store the session token and user's name.
      sessionStorage.setItem("rag_access_token", result.access_token);
      sessionStorage.setItem("rag_user_name", pendingName);

      setUserName(pendingName);
      setPendingName("");
      setPinInput("");
      setShowPinStep(false);
      setActiveView("chat");
      setError("");
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : "Unable to verify PIN. Please try again."
      );
    } finally {
      setAuthenticating(false);
    }
  };

  // --------------------------------------------------
  // Return to name entry
  // --------------------------------------------------

  const handleBackToName = () => {
    setShowPinStep(false);
    setPinInput("");
    setAuthError("");
    setPendingName("");
  };

  // --------------------------------------------------
  // Document upload refresh
  // --------------------------------------------------

  const handleUploadSuccess = useCallback(() => {
    setRefreshTrigger((previous) => previous + 1);
  }, []);

  // --------------------------------------------------
  // Create a new conversation
  // --------------------------------------------------

  const handleNewChat = () => {
    setActiveConversationId(null);
    setActiveView("chat");
    setQuestion("");
    setError("");
  };

  const handleSelectConversation = (id: number) => {
    setActiveConversationId(id);
    setActiveView("chat");
    setQuestion("");
    setError("");
  };

  // --------------------------------------------------
  // Ask the backend
  // --------------------------------------------------

  const requestAnswer = async (
    userQuestion: string
  ): Promise<ChatResponse> => {
    const token = sessionStorage.getItem("rag_access_token");

    if (!token) {
      throw new Error("Your session is missing. Please sign in again.");
    }

    const response = await fetch(`${API_BASE_URL}/api/v1/chat/ask`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        question: userQuestion,
        top_k: 5,
      }),
    });

    const data = await response.json();

    if (response.status === 401) {
      sessionStorage.removeItem("rag_access_token");
      sessionStorage.removeItem("rag_user_name");

      setUserName("");
      setAuthError(
        "Your session has expired. Please enter your name and PIN again."
      );
      setShowPinStep(false);

      throw new Error("Your session has expired. Please authenticate again.");
    }

    if (!response.ok) {
      throw new Error(data.detail || "Unable to generate an answer.");
    }

    return data as ChatResponse;
  };

  // --------------------------------------------------
  // Submit question
  // Shared by chat composer and document topic questions
  // --------------------------------------------------

  const submitQuestion = async (userQuestion: string) => {
    const trimmedQuestion = userQuestion.trim();

    if (!trimmedQuestion || loading) return;

    setLoading(true);
    setError("");

    const conversationId = activeConversationId ?? Date.now();

    try {
      const result = await requestAnswer(trimmedQuestion);

      const newMessage: Message = {
        id: Date.now(),
        question: result.question,
        answer: result.answer,
        sources: result.sources ?? [],
        related_questions: result.related_questions ?? [],
      };

      setConversations((previous) => {
        const existing = previous.find(
          (conversation) => conversation.id === conversationId
        );

        if (existing) {
          return previous.map((conversation) =>
            conversation.id === conversationId
              ? {
                  ...conversation,
                  messages: [...conversation.messages, newMessage],
                }
              : conversation
          );
        }

        return [
          {
            id: conversationId,
            title:
              trimmedQuestion.length > 38
                ? `${trimmedQuestion.slice(0, 38)}...`
                : trimmedQuestion,
            messages: [newMessage],
          },
          ...previous,
        ];
      });

      setActiveConversationId(conversationId);
      setQuestion("");
      setActiveView("chat");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  // --------------------------------------------------
  // Submit question from chat composer
  // --------------------------------------------------

  const handleAskQuestion = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    await submitQuestion(question);
  };

  // --------------------------------------------------
  // NEW: Ask question from document topic explorer
  // --------------------------------------------------

  const handleAskQuestionFromTopic = async (
    selectedQuestion: string
  ) => {
    if (loading) return;

    setActiveView("chat");
    setError("");
    setQuestion(selectedQuestion);

    await submitQuestion(selectedQuestion);
  };

  // --------------------------------------------------
  // Regenerate an answer
  // --------------------------------------------------

  const handleRegenerate = async (message: Message) => {
    if (!activeConversationId || regeneratingId !== null) return;

    const conversationId = activeConversationId;

    setRegeneratingId(message.id);
    setError("");

    try {
      const result = await requestAnswer(message.question);

      setConversations((previous) =>
        previous.map((conversation) =>
          conversation.id === conversationId
            ? {
                ...conversation,
                messages: conversation.messages.map((item) =>
                  item.id === message.id
                    ? {
                        ...item,
                        answer: result.answer,
                        sources: result.sources ?? [],
                        related_questions: result.related_questions ?? [],
                      }
                    : item
                ),
              }
            : conversation
        )
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to regenerate the answer."
      );
    } finally {
      setRegeneratingId(null);
    }
  };

  // --------------------------------------------------
  // Copy answer
  // --------------------------------------------------

  const handleCopy = async (message: Message) => {
    try {
      await navigator.clipboard.writeText(message.answer);
      setCopiedMessageId(message.id);

      window.setTimeout(() => {
        setCopiedMessageId((current) =>
          current === message.id ? null : current
        );
      }, 1800);
    } catch {
      setError("Unable to copy the answer.");
    }
  };

  // --------------------------------------------------
  // Suggested questions
  // --------------------------------------------------

  const handleSuggestedQuestion = (suggestion: string) => {
    setQuestion(suggestion);
    setError("");
  };

  // --------------------------------------------------
  // Session statistics
  // --------------------------------------------------

  const totalQuestions = conversations.reduce(
    (total, conversation) => total + conversation.messages.length,
    0
  );

  const totalSources = conversations.reduce(
    (total, conversation) =>
      total +
      conversation.messages.reduce(
        (count, message) => count + message.sources.length,
        0
      ),
    0
  );

  // --------------------------------------------------
  // Main application
  // --------------------------------------------------

  return (
    <main className="app-shell">
      {/* LEFT NAVIGATION SIDEBAR */}

      <aside className="app-sidebar">
        <div className="sidebar-brand">
          <div className="brand-icon">✦</div>

          <div className="brand-text">
            <h2>Enterprise RAG</h2>
            <span>Knowledge Assistant</span>
          </div>
        </div>

        <button
          type="button"
          className="new-chat-button"
          onClick={handleNewChat}
        >
          <span>＋</span>
          New Chat
        </button>

        <div className="sidebar-search">
          <span>⌕</span>
          <input
            type="text"
            placeholder="Search chats..."
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
          />
        </div>

        <nav className="sidebar-navigation">
          <button
            type="button"
            className={`nav-item ${activeView === "chat" ? "active" : ""}`}
            onClick={() => setActiveView("chat")}
          >
            <span className="nav-icon">▢</span>
            Chat
          </button>

          <button
            type="button"
            className={`nav-item ${
              activeView === "documents" ? "active" : ""
            }`}
            onClick={() => setActiveView("documents")}
          >
            <span className="nav-icon">▱</span>
            Documents
          </button>

          <button
            type="button"
            className={`nav-item ${
              activeView === "analytics" ? "active" : ""
            }`}
            onClick={() => setActiveView("analytics")}
          >
            <span className="nav-icon">▥</span>
            Analytics
          </button>
        </nav>

        <div className="sidebar-divider" />

        <section className="recent-chats-section">
          <h3>◷ &nbsp; Recent Chats</h3>

          <div className="recent-chat-list">
            {filteredConversations.length === 0 ? (
              <p className="no-recent-chats">
                {searchTerm
                  ? "No matching conversations"
                  : "Your conversations will appear here"}
              </p>
            ) : (
              filteredConversations.map((conversation) => (
                <button
                  type="button"
                  key={conversation.id}
                  className={`recent-chat-item ${
                    activeConversationId === conversation.id &&
                    activeView === "chat"
                      ? "selected"
                      : ""
                  }`}
                  onClick={() =>
                    handleSelectConversation(conversation.id)
                  }
                  title={conversation.title}
                >
                  <span>◌</span>
                  <span className="recent-chat-title">
                    {conversation.title}
                  </span>
                </button>
              ))
            )}
          </div>
        </section>
      </aside>

      {/* MAIN CONTENT AREA */}

      <section
        className={`main-content ${
          !userName ? "onboarding-active" : ""
        }`}
      >
        {/* NAME AND PIN ONBOARDING */}

        {!userName && (
          <section className="name-onboarding">
            <div className="onboarding-icon">✦</div>

            {!showPinStep ? (
              <>
                <h1>Welcome to Enterprise RAG</h1>

                <p>
                  Your intelligent knowledge assistant is ready.
                  Before we get started, what should I call you?
                </p>

                <form
                  className="onboarding-form"
                  onSubmit={handleStartChat}
                >
                  <input
                    type="text"
                    value={nameInput}
                    onChange={(event) => setNameInput(event.target.value)}
                    placeholder="Enter your name..."
                    maxLength={50}
                    autoFocus
                    required
                  />

                  <button
                    type="submit"
                    disabled={!nameInput.trim()}
                  >
                    Continue →
                  </button>
                </form>

                <span className="onboarding-note">
                  Your name is remembered for this browser session.
                </span>
              </>
            ) : (
              <>
                <h1>Welcome, {pendingName}!</h1>

                <p>
                  Please enter the shared access PIN to continue
                  to the Knowledge Assistant.
                </p>

                <form
                  className="onboarding-form"
                  onSubmit={handleVerifyPin}
                >
                  <input
                    type="password"
                    value={pinInput}
                    onChange={(event) => {
                      setPinInput(event.target.value);
                      setAuthError("");
                    }}
                    placeholder="Enter access PIN..."
                    inputMode="numeric"
                    autoComplete="current-password"
                    maxLength={20}
                    autoFocus
                    required
                  />

                  <button
                    type="submit"
                    disabled={!pinInput.trim() || authenticating}
                  >
                    {authenticating
                      ? "Verifying..."
                      : "Verify & Continue →"}
                  </button>
                </form>

                {authError && (
                  <p className="chat-error" role="alert">
                    {authError}
                  </p>
                )}

                <button
                  type="button"
                  className="onboarding-back-button"
                  onClick={handleBackToName}
                  disabled={authenticating}
                >
                  ← Back
                </button>

                <span className="onboarding-note">
                  Your access PIN is verified securely by the backend.
                </span>
              </>
            )}
          </section>
        )}

        {/* TOP HEADER */}

        <header className="main-header">
          <div className="header-title">
            <span className="header-icon">▤</span>

            <span className="header-section-name">
              {activeView === "chat"
                ? "Chat"
                : activeView === "documents"
                ? "Documents"
                : "Analytics"}
            </span>

            {activeConversation && activeView === "chat" && (
              <>
                <span className="header-separator">/</span>
                <span className="header-conversation-title">
                  {activeConversation.title}
                </span>
              </>
            )}
          </div>

          <div className="header-actions">
            <div className={`header-status ${connection}`}>
              <span className="status-indicator" />
              {connection === "connected"
                ? "Connected"
                : connection === "checking"
                ? "Connecting"
                : "Offline"}
            </div>

            <div className="profile-avatar">
              {userName.slice(0, 2).toUpperCase() || "ER"}
            </div>

            <span className="profile-name">
              {userName || "Knowledge Assistant"}
            </span>
          </div>
        </header>

        {/* CHAT VIEW */}

        {activeView === "chat" && (
          <section className="chat-workspace">
            <div className="chat-messages">
              {messages.length === 0 && !loading && (
                <div className="chat-welcome">
                  <div className="welcome-icon">✦</div>

                  <h1>Hello, {userName}! 👋</h1>

                  <p className="welcome-subtitle">
                    How can I help you today?
                  </p>

                  <p>
                    Ask anything about your uploaded documents.
                    I'll find relevant information and provide
                    answers with source references.
                  </p>

                  <div className="suggestion-grid">
                    {SUGGESTED_QUESTIONS.map((suggestion) => (
                      <button
                        type="button"
                        className="suggestion-card"
                        key={suggestion}
                        onClick={() =>
                          handleSuggestedQuestion(suggestion)
                        }
                      >
                        <span>{suggestion}</span>
                        <span className="suggestion-arrow">↗</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((message) => (
                <article
                  className="chat-message-group"
                  key={message.id}
                >
                  <div className="user-message-row">
                    <div className="user-message-content">
                      {message.question}
                    </div>

                    <div className="user-avatar">
                      {userName.slice(0, 1).toUpperCase() || "U"}
                    </div>
                  </div>

                  <div className="assistant-message-row">
                    <div className="assistant-avatar">✦</div>

                    <div className="assistant-content">
                      <div className="assistant-answer">
                        {message.answer}
                      </div>

                      {message.sources.length > 0 && (
                        <div className="answer-sources">
                          <h4>
                            Sources ({message.sources.length})
                          </h4>

                          <div className="source-list">
                            {message.sources.map((source, index) => (
                              <div
                                className="source-chip"
                                key={`${message.id}-${source.filename}-${source.page_number}-${index}`}
                              >
                                <span className="source-pdf-icon">
                                  PDF
                                </span>

                                <span className="source-filename">
                                  {source.filename}
                                </span>

                                <span className="source-page">
                                  Page {source.page_number}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {message.related_questions?.length > 0 && (
                        <div className="related-questions-section">
                          <h4>✦ Related Questions</h4>
                          <p>You might also want to ask:</p>

                          <div className="related-questions-list">
                            {message.related_questions.map((suggestion, index) => (
                              <button
                                type="button"
                                key={`${message.id}-related-${index}`}
                                className="related-question-button"
                                disabled={loading}
                                onClick={() => submitQuestion(suggestion)}
                              >
                                <span>{suggestion}</span>
                                <span className="related-question-arrow">↗</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="message-actions">
                        <button
                          type="button"
                          title="Copy answer"
                          onClick={() => handleCopy(message)}
                        >
                          {copiedMessageId === message.id
                            ? "✓ Copied"
                            : "▢"}
                        </button>

                        <button
                          type="button"
                          title="Regenerate answer"
                          disabled={regeneratingId !== null}
                          onClick={() => handleRegenerate(message)}
                        >
                          {regeneratingId === message.id
                            ? "Generating..."
                            : "⟳ Regenerate"}
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              ))}

              {loading && (
                <div className="assistant-message-row">
                  <div className="assistant-avatar">✦</div>

                  <div className="loading-message">
                    <span className="loading-indicator" />
                    Searching documents and generating your answer...
                  </div>
                </div>
              )}
            </div>

            {error && (
              <div className="chat-error">
                {error}
              </div>
            )}

            <div className="chat-composer-container">
              <form
                className="chat-composer"
                onSubmit={handleAskQuestion}
              >
                <textarea
                  value={question}
                  onChange={(event) => setQuestion(event.target.value)}
                  placeholder="Ask anything about your uploaded documents..."
                  rows={1}
                  disabled={loading}
                  onKeyDown={(event) => {
                    if (
                      event.key === "Enter" &&
                      !event.shiftKey
                    ) {
                      event.preventDefault();
                      event.currentTarget.form?.requestSubmit();
                    }
                  }}
                />

                <button
                  type="submit"
                  className="send-message-button"
                  disabled={!question.trim() || loading}
                  title="Send message"
                >
                  {loading ? "…" : "➤"}
                </button>
              </form>

              <p className="composer-disclaimer">
                AI-generated answers are based on your uploaded documents.
                Please verify important information against the sources.
              </p>
            </div>
          </section>
        )}

        {/* DOCUMENTS VIEW */}

        {activeView === "documents" && (
          <section className="documents-workspace">
            <div className="page-heading">
              <div>
                <h1>Document Library</h1>
                <p>
                  Upload, manage and organize your knowledge documents.
                </p>
              </div>
            </div>

            <div className="documents-page-content">
              <section className="documents-upload-panel">
                <FileUploader
                  onUploadSuccess={handleUploadSuccess}
                />
              </section>

              <section className="documents-library-panel">
                <DocumentLibrary
                  refreshTrigger={refreshTrigger}
                  onAskQuestion={handleAskQuestionFromTopic}
                />
              </section>
            </div>
          </section>
        )}

        {/* ANALYTICS VIEW */}

        {activeView === "analytics" && (
          <section className="analytics-workspace">
            <div className="page-heading">
              <div>
                <h1>Analytics Overview</h1>
                <p>
                  A summary of your current chat session.
                </p>
              </div>
            </div>

            <div className="analytics-grid">
              <div className="analytics-card">
                <span>Total Conversations</span>
                <strong>{conversations.length}</strong>
                <p>Created in this session</p>
              </div>

              <div className="analytics-card">
                <span>Questions Asked</span>
                <strong>{totalQuestions}</strong>
                <p>Total questions submitted</p>
              </div>

              <div className="analytics-card">
                <span>Source References</span>
                <strong>{totalSources}</strong>
                <p>References returned in answers</p>
              </div>

              <div className="analytics-card">
                <span>Backend Status</span>
                <strong className={`analytics-status ${connection}`}>
                  {connection === "connected"
                    ? "Online"
                    : connection === "checking"
                    ? "Checking"
                    : "Offline"}
                </strong>
                <p>API connection status</p>
              </div>
            </div>

            <p className="analytics-note">
              These statistics are temporary session metrics.
              Persistent analytics and retrieval evaluation can
              be added separately.
            </p>
          </section>
        )}
      </section>
    </main>
  );
}