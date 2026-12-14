
import { useCallback, useEffect, useState } from "react";

import {
  getDocuments,
  getDocumentDetails,
  deleteDocument,
  type DocumentMetadata,
  type DocumentDetails,
} from "../../services/documentService";

interface DocumentLibraryProps {
  refreshTrigger?: number;
  onAskQuestion?: (question: string) => void;
}

const DocumentLibrary = ({
  refreshTrigger = 0,
  onAskQuestion,
}: DocumentLibraryProps) => {
  const [documents, setDocuments] = useState<DocumentMetadata[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [deletingDocumentId, setDeletingDocumentId] =
    useState<string | null>(null);

  const [selectedDocument, setSelectedDocument] =
    useState<DocumentDetails | null>(null);

  const [loadingTopics, setLoadingTopics] = useState(false);
  const [loadingDocumentId, setLoadingDocumentId] =
    useState<string | null>(null);

  const [topicError, setTopicError] = useState("");
  const [expandedTopicId, setExpandedTopicId] =
    useState<string | null>(null);

  // --------------------------------------------------
  // 1. Fetch all documents
  // --------------------------------------------------

  const fetchDocuments = useCallback(async () => {
    try {
      setError("");

      const response = await getDocuments();

      const sortedDocuments = [...response.documents].sort(
        (a, b) =>
          new Date(b.uploaded_at).getTime() -
          new Date(a.uploaded_at).getTime()
      );

      setDocuments(sortedDocuments);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load documents."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments, refreshTrigger]);

  // --------------------------------------------------
  // 2. Retrieve document topics
  // --------------------------------------------------

  const handleExploreTopics = async (
    document: DocumentMetadata
  ) => {
    // Close the explorer if the same document is clicked again.
    if (selectedDocument?.document_id === document.document_id) {
      setSelectedDocument(null);
      setTopicError("");
      setExpandedTopicId(null);
      return;
    }

    try {
      setLoadingTopics(true);
      setLoadingDocumentId(document.document_id);
      setTopicError("");
      setSelectedDocument(null);
      setExpandedTopicId(null);

      const details = await getDocumentDetails(
        document.document_id
      );

      setSelectedDocument(details);
    } catch (err) {
      setTopicError(
        err instanceof Error
          ? err.message
          : "Failed to retrieve document topics."
      );
    } finally {
      setLoadingTopics(false);
      setLoadingDocumentId(null);
    }
  };

  // --------------------------------------------------
  // 3. Delete a document
  // --------------------------------------------------

  const handleDeleteDocument = async (
    document: DocumentMetadata
  ) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${document.filename}"?\n\nThis will permanently remove the PDF and its associated data from your knowledge base.`
    );

    if (!confirmed) return;

    try {
      setDeletingDocumentId(document.document_id);
      setError("");

      await deleteDocument(document.document_id);

      setDocuments((previousDocuments) =>
        previousDocuments.filter(
          (item) => item.document_id !== document.document_id
        )
      );

      if (
        selectedDocument?.document_id === document.document_id
      ) {
        setSelectedDocument(null);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to delete document."
      );
    } finally {
      setDeletingDocumentId(null);
    }
  };

  // --------------------------------------------------
  // 4. Format file size
  // --------------------------------------------------

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;

    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(1)} KB`;
    }

    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  // --------------------------------------------------
  // 5. Format upload date
  // --------------------------------------------------

  const formatDate = (date: string) => {
    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
      return "Date unavailable";
    }

    return parsedDate.toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    });
  };

  // --------------------------------------------------
  // 6. Topic explorer
  // --------------------------------------------------

  const renderTopicExplorer = (details: DocumentDetails) => (
    <section className="document-topic-explorer">
      <div className="topic-explorer-header">
        <div>
          <span className="topic-section-label">
            AI DOCUMENT ANALYSIS
          </span>

          <h2>{details.filename}</h2>

          <p>
            {details.topics.length} topics discovered
          </p>
        </div>

        <button
          type="button"
          className="close-topic-explorer-btn"
          onClick={() => {
            setSelectedDocument(null);
            setExpandedTopicId(null);
            setTopicError("");
          }}
          aria-label="Close topic explorer"
        >
          ✕
        </button>
      </div>

      {/* DOCUMENT SUMMARY */}

      <div className="document-ai-summary">
        <h3>Document Overview</h3>

        <p>
          {details.document_summary ||
            "No document summary is available."}
        </p>
      </div>

      {/* DISCOVERED TOPICS */}

      <div className="discovered-topics-section">
        <div className="discovered-topics-heading">
          <h3>Available Information</h3>

          <span>{details.topics.length} topics</span>
        </div>

        {details.topics.length === 0 ? (
          <p className="document-library-message">
            No topics were discovered for this document.
            The document details were retrieved successfully,
            but the topic list is empty.
          </p>
        ) : (
          <div className="discovered-topic-cards">
            {details.topics.map((topic, index) => {
              const isExpanded =
                expandedTopicId === topic.topic_id;

              return (
                <article
                  className="discovered-topic-card"
                  key={topic.topic_id}
                >
                  <button
                    type="button"
                    className="discovered-topic-toggle"
                    onClick={() =>
                      setExpandedTopicId(
                        isExpanded ? null : topic.topic_id
                      )
                    }
                    aria-expanded={isExpanded}
                  >
                    <div className="discovered-topic-number">
                      {String(index + 1).padStart(2, "0")}
                    </div>

                    <div className="discovered-topic-info">
                      <h4>{topic.title}</h4>

                      <p>{topic.description}</p>

                      <span className="topic-page-reference">
                        Pages:{" "}
                        {topic.page_numbers.join(", ") ||
                          "Not specified"}
                      </span>
                    </div>

                    <span className="topic-expand-icon">
                      {isExpanded ? "−" : "+"}
                    </span>
                  </button>

                  {/* SUGGESTED QUESTIONS */}

                  {isExpanded && (
                    <div className="suggested-questions">
                      <h5>Suggested Questions</h5>

                      {topic.suggested_questions.length === 0 ? (
                        <p>
                          No suggested questions available.
                        </p>
                      ) : (
                        topic.suggested_questions.map(
                          (question, questionIndex) => (
                            <div
                              className="suggested-question-item"
                              key={`${topic.topic_id}-${questionIndex}`}
                            >
                              <span>↳</span>

                              <p>{question}</p>

                              {onAskQuestion && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onAskQuestion(question)
                                  }
                                  title="Ask the AI assistant"
                                >
                                  Ask AI →
                                </button>
                              )}
                            </div>
                          )
                        )
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );

  // --------------------------------------------------
  // 7. Component UI
  // --------------------------------------------------

  return (
    <section className="document-library">

      {/* HEADER */}

      <div className="document-library-header">
        <div>
          <h2>Document Library</h2>
          <p>
            Manage your uploaded knowledge-base documents.
          </p>
        </div>

        <button
          type="button"
          className="refresh-documents-btn"
          onClick={fetchDocuments}
          disabled={loading}
        >
          {loading ? "Refreshing..." : "↻ Refresh"}
        </button>
      </div>

      {/* DOCUMENT SUMMARY */}

      <div className="document-library-summary">
        <div className="document-count-card">
          <span>Total Documents</span>
          <strong>{documents.length}</strong>
        </div>
      </div>

      {/* LOADING STATE */}

      {loading && documents.length === 0 && (
        <div className="document-library-message">
          <span className="loading-indicator" />
          Loading your documents...
        </div>
      )}

      {/* ERROR STATE */}

      {error && (
        <div className="document-library-error">
          <p>{error}</p>

          <button type="button" onClick={fetchDocuments}>
            Try again
          </button>
        </div>
      )}

      {/* EMPTY STATE */}

      {!loading && !error && documents.length === 0 && (
        <div className="document-library-empty">
          <div className="empty-chat-icon">📂</div>

          <h3>No documents yet</h3>

          <p>
            Upload your first PDF to start building
            your AI knowledge base.
          </p>
        </div>
      )}

      {/* DOCUMENT CARDS */}

      {documents.length > 0 && (
        <div className="document-cards">
          {documents.map((document) => {
            const isDeleting =
              deletingDocumentId === document.document_id;

            const isSelected =
              selectedDocument?.document_id === document.document_id;

            const isLoadingThisDocument =
              loadingDocumentId === document.document_id;

            return (
              <article
                className="document-card"
                key={document.document_id}
              >
                {/* DOCUMENT IDENTITY */}

                <div className="document-card-header">
                  <div className="document-card-identity">
                    <span className="pdf-icon">PDF</span>

                    <div className="document-card-title">
                      <strong title={document.filename}>
                        {document.filename}
                      </strong>

                      <span>
                        {formatFileSize(document.file_size)}
                      </span>
                    </div>
                  </div>

                  <span
                    className={`document-status ${
                      document.extraction_status === "completed"
                        ? "status-completed"
                        : "status-warning"
                    }`}
                  >
                    <span className="status-indicator" />
                    {document.extraction_status}
                  </span>
                </div>

                {/* DOCUMENT METADATA */}

                <div className="document-card-metadata">
                  <div className="document-metadata-item">
                    <span>Pages</span>
                    <strong>{document.page_count}</strong>
                  </div>

                  <div className="document-metadata-item">
                    <span>Characters</span>
                    <strong>
                      {document.total_characters.toLocaleString()}
                    </strong>
                  </div>

                  <div className="document-metadata-item">
                    <span>AI Topics</span>
                    <strong>
                      {document.total_topics ?? "—"}
                    </strong>
                  </div>
                </div>

                {/* UPLOAD DATE */}

                <div className="document-card-footer">
                  <div>
                    <span>Uploaded</span>
                    <time dateTime={document.uploaded_at}>
                      {formatDate(document.uploaded_at)}
                    </time>
                  </div>

                  <button
                    type="button"
                    className="delete-document-btn"
                    onClick={() => handleDeleteDocument(document)}
                    disabled={deletingDocumentId !== null}
                    title={`Delete ${document.filename}`}
                  >
                    {isDeleting ? "Deleting..." : "Delete"}
                  </button>
                </div>

                {/* EXPLORE TOPICS */}

                <div className="document-explore-actions">
                  <button
                    type="button"
                    className="explore-topics-btn"
                    onClick={() => handleExploreTopics(document)}
                    disabled={loadingTopics || isDeleting}
                  >
                    {isLoadingThisDocument
                      ? "Loading topics..."
                      : isSelected
                      ? "Close Topics ↑"
                      : "✦ Explore Topics"}
                  </button>
                </div>

                {/* LOADING FOR THIS DOCUMENT */}

                {isLoadingThisDocument && (
                  <div className="document-library-message">
                    <span className="loading-indicator" />
                    Retrieving AI-discovered information...
                  </div>
                )}

                {/* TOPIC ERROR */}

                {isLoadingThisDocument === false &&
                  loadingDocumentId === null &&
                  topicError &&
                  !selectedDocument && (
                    <div className="document-library-error">
                      <p>{topicError}</p>
                    </div>
                  )}

                {/* TOPIC EXPLORER INSIDE SELECTED CARD */}

                {isSelected &&
                  selectedDocument &&
                  renderTopicExplorer(selectedDocument)}
              </article>
            );
          })}
        </div>
      )}

      {loading && documents.length > 0 && (
        <p className="document-library-message">
          Updating document list...
        </p>
      )}
    </section>
  );
};

export default DocumentLibrary;
